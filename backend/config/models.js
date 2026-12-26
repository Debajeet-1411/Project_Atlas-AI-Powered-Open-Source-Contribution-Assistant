/* ============================================================
   Project-Atlas — AI providers, model routing, rate limits

   Every AI call goes through callModel(). It:
   1. picks the model configured for the agent
   2. waits its turn, so parallel agents never burst past a rate limit
   3. retries on 429, or moves to the other provider if the wait is long
   ============================================================ */

require('dotenv').config({ quiet: true });
const { AsyncLocalStorage } = require('async_hooks');

const GROQ_DEFAULT = 'groq:openai/gpt-oss-120b';
const GEMINI_DEFAULT = 'gemini:gemini-3.8-flash';

// Models that providers have shut down (or closed to new users), mapped to
// a working one, so an old .env keeps running.
const RETIRED = {
  'groq:llama-3.3-70b-versatile': GROQ_DEFAULT,
  'groq:llama-3.1-8b-instant': 'groq:openai/gpt-oss-20b',
  'gemini:gemini-2.5-flash': GEMINI_DEFAULT
};

function configured(envName, fallback) {
  const value = process.env[envName] || fallback;
  return RETIRED[value] || value;
}

const MODEL_MAPPING = {
  planning: configured('MODEL_PLANNING', GROQ_DEFAULT),
  bugHunter: configured('MODEL_BUG_HUNTER', GROQ_DEFAULT),
  securityAuditor: configured('MODEL_SECURITY', GROQ_DEFAULT),
  qualityReviewer: configured('MODEL_QUALITY', GROQ_DEFAULT),
  contributionFinder: configured('MODEL_CONTRIBUTION', GROQ_DEFAULT),
  verification: configured('MODEL_VERIFICATION', GROQ_DEFAULT),
  issueExplainer: configured('MODEL_ISSUE_EXPLAINER', GROQ_DEFAULT),
  reportSynthesizer: configured('MODEL_SYNTHESIZER', GEMINI_DEFAULT),
  fixPlanner: configured('MODEL_FIX_PLANNER', GEMINI_DEFAULT),
  prGenerator: configured('MODEL_PR_GENERATOR', GEMINI_DEFAULT)
};

// ── API keys ─────────────────────────────────────────────────
// A visitor's own keys (sent with the request) win over the server's.
// AsyncLocalStorage carries them through the whole background job without
// ever writing them to disk or to a log.
const keyStore = new AsyncLocalStorage();

function keysFromRequest(req) {
  return {
    groq: req.get('x-groq-key') || '',
    gemini: req.get('x-gemini-key') || '',
    github: req.get('x-github-token') || ''
  };
}

function getKey(name) {
  const own = keyStore.getStore()?.[name];
  if (own) return own;
  switch (name) {
    case 'groq': return process.env.GROQ_KEY || process.env.GROQ_API_KEY || '';
    case 'gemini': return process.env.GEMINI_KEY || process.env.GEMINI_API_KEY || '';
    case 'openrouter': return process.env.OPENROUTER_KEY || '';
    case 'deepseek': return process.env.DEEPSEEK_KEY || '';
    case 'github': return process.env.GITHUB_TOKEN || '';
    default: return '';
  }
}

// ── Errors ───────────────────────────────────────────────────
class ProviderError extends Error {
  constructor(provider, status, message, retryAfterMs = 0) {
    super(`${provider} error (${status}): ${message}`);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

async function readError(provider, res) {
  const body = await res.json().catch(() => ({}));
  const message = body.error?.message || res.statusText || 'request failed';
  let waitMs = Number(res.headers.get('retry-after')) * 1000 || 0;
  if (!waitMs) {
    const hint = /(?:retry|try again) in ([\d.]+)\s*s/i.exec(message); // Gemini puts it in the text
    if (hint) waitMs = Number(hint[1]) * 1000;
  }
  return new ProviderError(provider, res.status, message, waitMs);
}

// ── Providers ────────────────────────────────────────────────
const TIMEOUT_MS = 90000;

async function openAiStyle(name, url, messages, model, temperature, extra = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getKey(name)}` },
    body: JSON.stringify({ model, messages, temperature, response_format: { type: 'json_object' }, ...extra }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!res.ok) throw await readError(name, res);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

const Providers = {
  groq: (messages, model, temperature) => openAiStyle(
    'groq', 'https://api.groq.com/openai/v1/chat/completions', messages, model, temperature,
    { max_completion_tokens: 2500, ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}) }
  ),
  openrouter: (messages, model, temperature) =>
    openAiStyle('openrouter', 'https://openrouter.ai/api/v1/chat/completions', messages, model, temperature),
  deepseek: (messages, model, temperature) =>
    openAiStyle('deepseek', 'https://api.deepseek.com/v1/chat/completions', messages, model, temperature),

  async gemini(messages, model, temperature) {
    const system = messages.find(m => m.role === 'system');
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      // The key goes in a header, not the URL, so it can't end up in logs.
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': getKey('gemini') },
      body: JSON.stringify({
        contents: messages.filter(m => m.role !== 'system').map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }]
        })),
        ...(system ? { system_instruction: { parts: [{ text: system.content }] } } : {}),
        generationConfig: { temperature, maxOutputTokens: 8192, responseMimeType: 'application/json' }
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!res.ok) throw await readError('gemini', res);
    const data = await res.json();
    return (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
  }
};

function parseJson(text) {
  const clean = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const value = JSON.parse(clean);
  if (!value || typeof value !== 'object') throw new SyntaxError('not a JSON object');
  return value;
}

// ── Queue: one call at a time per provider and key ───────────
const queues = new Map();
function enqueue(id, fn) {
  const previous = queues.get(id) || Promise.resolve();
  const run = previous.then(fn, fn);
  const tail = run.catch(() => {});
  queues.set(id, tail);
  tail.then(() => { if (queues.get(id) === tail) queues.delete(id); });
  return run;
}

// When a provider says "slow down", every agent using that key waits, not just
// the one that got the message.
const pausedUntil = new Map();
const pauseLeft = id => Math.max(0, (pausedUntil.get(id) || 0) - Date.now());

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const MAX_ATTEMPTS = 4;
const SWITCH_IF_WAIT_OVER_MS = 12000;
const MAX_WAIT_MS = 75000;

function split(config) {
  const i = config.indexOf(':');
  return { provider: config.slice(0, i).toLowerCase(), model: config.slice(i + 1) };
}

/** Models to try, in order, limited to providers we have a key for. */
function candidates(agentKey) {
  return [...new Set([MODEL_MAPPING[agentKey] || GROQ_DEFAULT, GROQ_DEFAULT, GEMINI_DEFAULT])]
    .map(split)
    .filter(c => Providers[c.provider] && getKey(c.provider));
}

/**
 * Ask a model for JSON.
 * @returns {Promise<Object>} the parsed reply. Throws if every option failed,
 *   so callers can report the failure instead of showing invented results.
 */
async function callModel(agentKey, messages, { temperature = 0.2, onWait = () => {} } = {}) {
  const options = candidates(agentKey);
  if (options.length === 0) {
    throw new Error('No AI key found. Add a Groq or Gemini key in API Settings, or in the .env file.');
  }

  let index = 0;
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const idOf = i => `${options[i].provider}:${getKey(options[i].provider)}`;
    const next = options.length > 1 ? (index + 1) % options.length : index;
    if (pauseLeft(idOf(index)) > SWITCH_IF_WAIT_OVER_MS && pauseLeft(idOf(next)) === 0) index = next;

    const { provider, model } = options[index];
    const id = idOf(index);
    try {
      return await enqueue(id, async () => {
        await sleep(pauseLeft(id));
        return parseJson(await Providers[provider](messages, model, temperature));
      });
    } catch (err) {
      lastError = err;
      const other = options.length > 1 ? (index + 1) % options.length : index;

      if (err.status === 429) {
        const wait = err.retryAfterMs || 15000 * attempt;
        pausedUntil.set(id, Date.now() + Math.min(wait, MAX_WAIT_MS) + 500);
        if (other !== index && wait > SWITCH_IF_WAIT_OVER_MS && attempt < MAX_ATTEMPTS) {
          onWait(`${provider} is rate limited, switching to ${options[other].provider}.`);
          index = other;
        } else if (wait <= MAX_WAIT_MS && attempt < MAX_ATTEMPTS) {
          onWait(`${provider} is rate limited, waiting ${Math.ceil(wait / 1000)}s.`);
        } else {
          break;
        }
      } else if (err.status === 413 && other !== index) {
        index = other; // too big for this provider's per-minute allowance
      } else if (err instanceof SyntaxError || err.status >= 500 || err.name === 'TimeoutError' || err.name === 'TypeError') {
        await sleep(1000 * attempt); // malformed reply or a passing network/server fault
        index = other;
      } else if (other !== index) {
        onWait(`${err.message}. Switching to ${options[other].provider}.`);
        options.splice(index, 1); // bad key or missing model: don't come back to it
        index = 0;
      } else {
        break;
      }
    }
  }
  if (lastError instanceof SyntaxError) throw new Error('The AI returned a reply that was not valid JSON.');
  throw lastError;
}

module.exports = { callModel, MODEL_MAPPING, keyStore, keysFromRequest, getKey };
