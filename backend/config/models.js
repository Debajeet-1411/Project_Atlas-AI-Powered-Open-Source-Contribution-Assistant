/* ============================================================
   OSS-Guru Backend — AI Provider & Model Configuration
   ============================================================ */

require('dotenv').config();

const MODEL_MAPPING = {
  planning: process.env.MODEL_PLANNING || 'groq:llama-3.3-70b-versatile',
  bugHunter: process.env.MODEL_BUG_HUNTER || 'groq:llama-3.3-70b-versatile',
  securityAuditor: process.env.MODEL_SECURITY || 'groq:llama-3.3-70b-versatile',
  qualityReviewer: process.env.MODEL_QUALITY || 'groq:llama-3.3-70b-versatile',
  contributionFinder: process.env.MODEL_CONTRIBUTION || 'groq:llama-3.3-70b-versatile',
  verification: process.env.MODEL_VERIFICATION || 'groq:llama-3.3-70b-versatile',
  reportSynthesizer: process.env.MODEL_SYNTHESIZER || 'gemini:gemini-2.5-flash',
  fixPlanner: process.env.MODEL_FIX_PLANNER || 'gemini:gemini-2.5-flash',
  prGenerator: process.env.MODEL_PR_GENERATOR || 'gemini:gemini-2.5-flash',
  issueExplainer: process.env.MODEL_ISSUE_EXPLAINER || 'groq:llama-3.3-70b-versatile',
  fileSummarizer: process.env.MODEL_FILE_SUMMARIZER || 'groq:llama-3.3-70b-versatile'
};

const Providers = {
  async groq(messages, model, temperature = 0.3, jsonMode = true) {
    const key = process.env.GROQ_KEY || process.env.GROQ_API_KEY;
    if (!key) throw new Error('Groq API key not configured in environment.');

    const body = {
      model: model,
      messages: messages,
      temperature: temperature
    };
    if (jsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify(body)
    });

    if (res.status === 429) throw new Error('Groq rate limit exceeded. Please wait a moment.');
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`Groq error (${res.status}): ${err.error?.message || res.statusText}`);
    }

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content || '{}';
    if (jsonMode) {
      try { return JSON.parse(text); }
      catch { return { raw: text }; }
    }
    return text;
  },

  async gemini(messages, model, temperature = 0.3, jsonMode = true) {
    const key = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
    if (!key) throw new Error('Gemini API key not configured in environment.');

    const systemMessage = messages.find(m => m.role === 'system');
    const userMessages = messages.filter(m => m.role !== 'system');

    const contents = userMessages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));

    const body = {
      contents: contents,
      generationConfig: {
        temperature: temperature,
        maxOutputTokens: 8192
      }
    };

    if (systemMessage) {
      body.system_instruction = { parts: [{ text: systemMessage.content }] };
    }

    if (jsonMode) {
      body.generationConfig.responseMimeType = 'application/json';
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (res.status === 429) throw new Error('Gemini rate limit exceeded. Please wait a moment.');
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`Gemini error (${res.status}): ${err.error?.message || res.statusText}`);
    }

    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    if (jsonMode) {
      try { return JSON.parse(text); }
      catch { return { raw: text }; }
    }
    return text;
  },

  async openrouter(messages, model, temperature = 0.3, jsonMode = true) {
    const key = process.env.OPENROUTER_KEY;
    if (!key) throw new Error('OpenRouter API key not configured in environment.');

    const body = {
      model: model,
      messages: messages,
      temperature: temperature
    };
    if (jsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`OpenRouter error (${res.status}): ${err.error?.message || res.statusText}`);
    }

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content || '{}';
    if (jsonMode) {
      try { return JSON.parse(text); }
      catch { return { raw: text }; }
    }
    return text;
  },

  async deepseek(messages, model, temperature = 0.3, jsonMode = true) {
    const key = process.env.DEEPSEEK_KEY;
    if (!key) throw new Error('DeepSeek API key not configured in environment.');

    const body = {
      model: model,
      messages: messages,
      temperature: temperature
    };
    if (jsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`DeepSeek error (${res.status}): ${err.error?.message || res.statusText}`);
    }

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content || '{}';
    if (jsonMode) {
      try { return JSON.parse(text); }
      catch { return { raw: text }; }
    }
    return text;
  }
};

/**
 * Route model call to configured provider
 * @param {string} agentKey - e.g. 'bugHunter', 'reportSynthesizer'
 * @param {Array} messages - [{role, content}]
 * @param {Object} options - {temperature, jsonMode}
 */
async function callModel(agentKey, messages, options = {}) {
  const configStr = MODEL_MAPPING[agentKey] || MODEL_MAPPING.bugHunter;
  let provider = 'groq';
  let model = configStr;

  if (configStr.includes(':')) {
    const parts = configStr.split(':');
    provider = parts[0].toLowerCase();
    model = parts.slice(1).join(':');
  } else if (configStr.toLowerCase().includes('gemini')) {
    provider = 'gemini';
  }

  const providerFn = Providers[provider];
  if (!providerFn) {
    throw new Error(`Unsupported AI provider "${provider}" configured for agent "${agentKey}"`);
  }

  const temperature = options.temperature !== undefined ? options.temperature : 0.3;
  const jsonMode = options.jsonMode !== undefined ? options.jsonMode : true;

  return providerFn(messages, model, temperature, jsonMode);
}

module.exports = {
  callModel,
  MODEL_MAPPING,
  Providers
};
