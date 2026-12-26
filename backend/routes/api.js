/* ============================================================
   Project-Atlas — REST and live-progress (SSE) routes
   ============================================================ */

const express = require('express');
const router = express.Router();

const { MODEL_MAPPING, keyStore, keysFromRequest, getKey } = require('../config/models');
const { isValidName } = require('../services/gitManager');
const { getLibrary, addOrUpdateRepo, removeRepo } = require('../services/repoLibrary');
const { startAnalysis, indexRepo } = require('../services/orchestrator');
const { folderDiagram } = require('../services/importGraph');
const jobs = require('../services/jobQueue');
const store = require('../services/store');
const { startIssueStream, subscribeToIssues } = require('../services/issueStreamer');
const contributor = require('../agents/contributor');

// PUBLIC_MODE is for a shared, hosted copy: visitors can't delete repositories,
// and the number of analyses running at once is limited.
const PUBLIC_MODE = process.env.PUBLIC_MODE === 'true';
const MAX_RUNNING = Number(process.env.MAX_RUNNING_JOBS) || (PUBLIC_MODE ? 2 : 4);

router.use((req, res, next) => keyStore.run(keysFromRequest(req), next));

// Reject bad names before any route can turn them into a path or a git command
router.param('owner', (req, res, next) => {
  if (isValidName(req.params.owner, req.params.repo)) return next();
  res.status(400).json({ success: false, error: 'Not a valid GitHub owner/repository name.' });
});
function repoInBody(req, res, next) {
  if (isValidName(req.body?.owner, req.body?.repo)) return next();
  res.status(400).json({ success: false, error: 'Not a valid GitHub owner/repository name.' });
}
const wrap = fn => async (req, res) => {
  try { await fn(req, res); }
  catch (err) {
    console.error(`[API] ${req.method} ${req.path}: ${err.message}`);
    if (!res.headersSent) res.status(500).json({ success: false, error: err.message });
  }
};

function openStream(req, res) {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  const ping = setInterval(() => res.write(': ping\n\n'), 20000); // keeps proxies from closing it
  req.on('close', () => clearInterval(ping));
  return data => res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// ── Settings ─────────────────────────────────────────────────
router.get('/config', (req, res) => {
  // Yes/no only. Keys never leave the server.
  res.json({ success: true, publicMode: PUBLIC_MODE, models: MODEL_MAPPING, keys: { groq: !!getKey('groq'), gemini: !!getKey('gemini'), github: !!getKey('github') } });
});
router.get('/health', (req, res) => res.json({ ok: true }));

// ── Library ──────────────────────────────────────────────────
router.get('/library', (req, res) => res.json({ success: true, repos: getLibrary() }));
router.post('/library/sync', repoInBody, wrap(async (req, res) => {
  const { owner, repo } = req.body;
  const { sync } = await indexRepo(owner, repo);
  res.json({ success: true, meta: addOrUpdateRepo(owner, repo, { sha: sync.newSha, branch: sync.branch, lastSync: new Date().toISOString() }) });
}));
router.delete('/library/:owner/:repo', wrap(async (req, res) => {
  if (PUBLIC_MODE) return res.status(403).json({ success: false, error: 'Deleting is turned off on the shared site.' });
  removeRepo(req.params.owner, req.params.repo);
  res.json({ success: true });
}));

// ── Analysis jobs ────────────────────────────────────────────
router.post('/analyze/start', repoInBody, wrap(async (req, res) => {
  if (!getKey('groq') && !getKey('gemini')) {
    return res.status(400).json({ success: false, error: 'Add a Groq or Gemini API key in API Settings first.' });
  }
  if (jobs.runningJobs().length >= MAX_RUNNING) {
    return res.status(429).json({ success: false, error: 'Too many analyses are running. Try again in a few minutes.' });
  }
  res.json({ success: true, job: startAnalysis(req.body.owner, req.body.repo) });
}));
router.get('/jobs', (req, res) => res.json({ success: true, jobs: jobs.listJobs().slice(0, 50).map(({ logs, ...job }) => job) }));
router.get('/jobs/:id', (req, res) => {
  const job = jobs.getJob(req.params.id);
  if (!job) return res.status(404).json({ success: false, error: 'Job not found' });
  res.json({ success: true, job });
});
router.post('/jobs/:id/cancel', (req, res) => {
  const job = jobs.cancelJob(req.params.id);
  if (!job) return res.status(404).json({ success: false, error: 'Job not found' });
  res.json({ success: true, job });
});
router.get('/jobs/stream/:id', (req, res) => {
  const job = jobs.getJob(req.params.id);
  if (!job) return res.status(404).json({ success: false, error: 'Job not found' });
  const send = openStream(req, res);
  send({ type: 'init', job }); // includes earlier logs, so nothing is missed
  if (jobs.isFinal(job)) return res.end();
  const stop = jobs.subscribe(job.id, update => {
    send({ type: 'update', ...update });
    if (jobs.isFinal(update)) { stop(); res.end(); }
  });
  req.on('close', stop);
});

// ── Results ──────────────────────────────────────────────────
router.get('/reports/:owner/:repo', (req, res) => res.json({ success: true, report: store.getReport(req.params.owner, req.params.repo) }));
router.get('/files/:owner/:repo', (req, res) => res.json({ success: true, files: store.listOutputs(req.params.owner, req.params.repo) }));
router.get('/diagram/:owner/:repo', wrap(async (req, res) => {
  const { owner, repo } = req.params;
  const graph = store.getGraph(owner, repo) || (await indexRepo(owner, repo)).graph;
  res.json({ success: true, diagram: folderDiagram(graph) });
}));

// ── Issues ───────────────────────────────────────────────────
router.get('/issues/:owner/:repo', wrap(async (req, res) => {
  const { issues, total, done, active, error } = await startIssueStream(req.params.owner, req.params.repo);
  res.json({ success: true, issues, total, done, active, error });
}));
router.get('/issues/stream/:owner/:repo', wrap(async (req, res) => {
  const { owner, repo } = req.params;
  const send = openStream(req, res);
  const stop = subscribeToIssues(owner, repo, update => send({ type: 'page', ...update }));
  req.on('close', stop);
  const cached = await startIssueStream(owner, repo);
  send({ type: 'init', total: cached.total, issuesLoaded: cached.issues.length, done: cached.done });
}));

// ── Help for contributors ────────────────────────────────────
const need = (value, name) => { if (!value || typeof value !== 'object') throw new Error(`${name} is required`); return value; };
router.post('/issue/explain', repoInBody, wrap(async (req, res) => {
  const { owner, repo, issue } = req.body;
  res.json({ success: true, analysis: await contributor.explainIssue({ owner, repo, issue: need(issue, 'issue') }) });
}));
router.post('/fix/plan', repoInBody, wrap(async (req, res) => {
  const { owner, repo, item } = req.body;
  res.json({ success: true, plan: await contributor.planFix({ owner, repo, item: need(item, 'item') }) });
}));
router.post('/pr/generate', repoInBody, wrap(async (req, res) => {
  const { owner, repo, fixPlan, item } = req.body;
  res.json({ success: true, draft: await contributor.draftPr({ owner, repo, fixPlan: need(fixPlan, 'fixPlan'), item: need(item, 'item') }) });
}));

module.exports = router;
