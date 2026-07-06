/* ============================================================
   OSS-Guru Backend — REST & SSE Streaming API Routes
   ============================================================ */

const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();

const { getLibrary, addOrUpdateRepo, removeRepo, getRepoMeta } = require('../services/repoLibrary');
const { syncRepo, isRepoCloned, getRepoStatus, readFile } = require('../services/gitManager');
const { startAnalysis } = require('../services/orchestrator');
const { listJobs, getJob, cancelJob, subscribeToJob, subscribeToAllJobs } = require('../services/jobQueue');
const { getGraph, getContextMarkdown } = require('../services/knowledgeGraph');
const { startIssueStream, getCachedIssues, subscribeToIssues } = require('../services/issueStreamer');
const { getReportPath } = require('../agents/synthesizer');
const fixPlanner = require('../agents/fixPlanner');
const prGenerator = require('../agents/prGenerator');
const { MODEL_MAPPING } = require('../config/models');

// --- 1. Repository Library Endpoints ---
router.get('/library', (req, res) => {
  res.json({ success: true, repos: getLibrary() });
});

router.post('/library/sync', async (req, res) => {
  const { owner, repo, url } = req.body;
  if (!owner || !repo) {
    return res.status(400).json({ success: false, error: 'owner and repo are required' });
  }

  try {
    const status = await syncRepo(owner, repo, url);
    const updatedMeta = addOrUpdateRepo(owner, repo, {
      sha: status.newSha,
      branch: status.branch,
      lastSync: new Date().toISOString()
    });
    res.json({ success: true, status, meta: updatedMeta });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/library/:owner/:repo', (req, res) => {
  const { owner, repo } = req.params;
  removeRepo(owner, repo);
  res.json({ success: true, message: `Removed ${owner}/${repo} from workspace.` });
});

// --- 2. Workflow Orchestrator & Jobs Endpoints ---
router.post('/analyze/start', async (req, res) => {
  const { owner, repo, url } = req.body;
  if (!owner || !repo) {
    return res.status(400).json({ success: false, error: 'owner and repo are required' });
  }

  try {
    const job = await startAnalysis(owner, repo, { url });
    res.json({ success: true, job });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/jobs', (req, res) => {
  res.json({ success: true, jobs: listJobs() });
});

router.get('/jobs/:id', (req, res) => {
  const job = getJob(req.params.id);
  if (!job) return res.status(404).json({ success: false, error: 'Job not found' });
  res.json({ success: true, job });
});

router.post('/jobs/:id/cancel', (req, res) => {
  const job = cancelJob(req.params.id);
  if (!job) return res.status(404).json({ success: false, error: 'Job not found' });
  res.json({ success: true, job });
});

// Server-Sent Events (SSE) for Job Logs & Progress
router.get('/jobs/stream/:id', (req, res) => {
  const jobId = req.params.id;
  const job = getJob(jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // Send initial state
  res.write(`data: ${JSON.stringify({ type: 'init', job })}\n\n`);

  const unsubscribe = subscribeToJob(jobId, (update) => {
    res.write(`data: ${JSON.stringify({ type: 'log', ...update })}\n\n`);
  });

  req.on('close', () => {
    unsubscribe();
  });
});

// --- 3. Reports & Knowledge Graph Endpoints ---
router.get('/reports/:owner/:repo', (req, res) => {
  const { owner, repo } = req.params;
  const rDir = getReportPath(owner, repo);
  const latestPath = path.join(rDir, 'latest_report.json');

  if (!fs.existsSync(latestPath)) {
    return res.json({ success: true, report: null, message: 'No report generated yet.' });
  }

  try {
    const report = JSON.parse(fs.readFileSync(latestPath, 'utf8'));
    res.json({ success: true, report });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/graph/:owner/:repo', (req, res) => {
  const { owner, repo } = req.params;
  const graph = getGraph(owner, repo);
  res.json({ success: true, graph });
});

// --- 4. Background Issue Streaming Endpoints ---
router.get('/issues/:owner/:repo', async (req, res) => {
  const { owner, repo } = req.params;
  const cached = await startIssueStream(owner, repo);
  res.json({ success: true, issues: cached.issues, total: cached.total, done: cached.done, active: cached.active });
});

router.get('/issues/stream/:owner/:repo', async (req, res) => {
  const { owner, repo } = req.params;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const cached = await startIssueStream(owner, repo);
  res.write(`data: ${JSON.stringify({ type: 'init', total: cached.total, issuesLoaded: cached.issues.length, done: cached.done })}\n\n`);

  const unsubscribe = subscribeToIssues(owner, repo, (update) => {
    res.write(`data: ${JSON.stringify({ type: 'page', ...update })}\n\n`);
  });

  req.on('close', () => {
    unsubscribe();
  });
});

// --- 5. Fix Planner & PR Generator Endpoints (Stages 10 & 11) ---
router.post('/fix/plan', async (req, res) => {
  const { owner, repo, item } = req.body;
  if (!owner || !repo || !item) {
    return res.status(400).json({ success: false, error: 'owner, repo, and item are required' });
  }

  try {
    const plan = await fixPlanner.run({ owner, repo, item });
    res.json({ success: true, plan });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/pr/generate', async (req, res) => {
  const { owner, repo, fixPlan, item } = req.body;
  if (!owner || !repo || !fixPlan) {
    return res.status(400).json({ success: false, error: 'owner, repo, and fixPlan are required' });
  }

  try {
    const prDraft = await prGenerator.run({ owner, repo, fixPlan, item });
    res.json({ success: true, prDraft });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- 6. Configuration Endpoint ---
router.get('/config', (req, res) => {
  res.json({
    success: true,
    models: MODEL_MAPPING,
    providers: {
      groq: !!(process.env.GROQ_KEY || process.env.GROQ_API_KEY),
      gemini: !!(process.env.GEMINI_KEY || process.env.GEMINI_API_KEY),
      openrouter: !!process.env.OPENROUTER_KEY,
      deepseek: !!process.env.DEEPSEEK_KEY,
      githubToken: !!process.env.GITHUB_TOKEN
    }
  });
});

module.exports = router;
