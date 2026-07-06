/* ============================================================
   OSS-Guru Backend — Persistent Job Queue & Event Emitter
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { WORKSPACE_DIR } = require('./gitManager');
const EventEmitter = require('events');

const JOBS_DIR = path.join(WORKSPACE_DIR, 'jobs');
const jobEvents = new EventEmitter();
jobEvents.setMaxListeners(100);

function ensureJobsDir() {
  if (!fs.existsSync(JOBS_DIR)) {
    fs.mkdirSync(JOBS_DIR, { recursive: true });
  }
}

function getJobPath(jobId) {
  return path.join(JOBS_DIR, `${jobId}.json`);
}

function createJob(owner, repo, type = 'analysis') {
  ensureJobsDir();
  const timestamp = Date.now();
  const jobId = `job_${timestamp}_${owner}_${repo}`.replace(/[^a-zA-Z0-9_]/g, '_');

  const job = {
    id: jobId,
    type,
    repo: `${owner}/${repo}`,
    owner,
    repoName: repo,
    status: 'running', // running, paused, completed, failed, cancelled
    stage: 'Stage 1: Repository Initialization',
    progress: 0,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    error: null,
    logs: []
  };

  fs.writeFileSync(getJobPath(jobId), JSON.stringify(job, null, 2), 'utf8');
  jobEvents.emit('created', job);
  return job;
}

function getJob(jobId) {
  const filePath = getJobPath(jobId);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function listJobs() {
  ensureJobsDir();
  const files = fs.readdirSync(JOBS_DIR).filter(f => f.endsWith('.json'));
  const jobs = [];
  for (const file of files) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(JOBS_DIR, file), 'utf8'));
      jobs.push(data);
    } catch {}
  }
  return jobs.sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
}

function updateJob(jobId, updates = {}) {
  const job = getJob(jobId);
  if (!job) return null;

  const updated = { ...job, ...updates };
  if (updates.status && ['completed', 'failed', 'cancelled'].includes(updates.status)) {
    updated.finishedAt = new Date().toISOString();
  }

  fs.writeFileSync(getJobPath(jobId), JSON.stringify(updated, null, 2), 'utf8');
  jobEvents.emit(`update:${jobId}`, updated);
  jobEvents.emit('update', updated);
  return updated;
}

function addJobLog(jobId, message, stage = null) {
  const job = getJob(jobId);
  if (!job) return null;

  const logEntry = {
    timestamp: new Date().toISOString(),
    stage: stage || job.stage,
    message
  };

  job.logs.push(logEntry);
  if (job.logs.length > 500) {
    job.logs = job.logs.slice(-500); // Keep last 500 logs
  }
  if (stage) {
    job.stage = stage;
  }

  fs.writeFileSync(getJobPath(jobId), JSON.stringify(job, null, 2), 'utf8');
  jobEvents.emit(`log:${jobId}`, { jobId, log: logEntry, progress: job.progress, stage: job.stage, status: job.status });
  return job;
}

function subscribeToJob(jobId, callback) {
  const eventName = `log:${jobId}`;
  jobEvents.on(eventName, callback);
  return () => jobEvents.off(eventName, callback);
}

function subscribeToAllJobs(callback) {
  jobEvents.on('update', callback);
  return () => jobEvents.off('update', callback);
}

function cancelJob(jobId) {
  return updateJob(jobId, { status: 'cancelled', error: 'Cancelled by user.' });
}

module.exports = {
  createJob,
  getJob,
  listJobs,
  updateJob,
  addJobLog,
  subscribeToJob,
  subscribeToAllJobs,
  cancelJob,
  jobEvents
};
