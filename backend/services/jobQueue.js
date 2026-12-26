/* ============================================================
   Project-Atlas — Job tracking

   Jobs are saved to disk. Every change is sent to subscribers as one event
   type, so the browser always sees the final state, including failures.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');
const { WORKSPACE_DIR } = require('./gitManager');

const JOBS_DIR = path.join(WORKSPACE_DIR, 'jobs');
const events = new EventEmitter();
events.setMaxListeners(0);

const jobs = new Map();
const FINAL = new Set(['completed', 'failed', 'cancelled']);
const isFinal = job => FINAL.has(job.status);

function save(job) {
  fs.writeFileSync(path.join(JOBS_DIR, `${job.id}.json`), JSON.stringify(job, null, 2));
}

// Load earlier jobs. Anything still "running" was cut off by a restart.
for (const file of fs.readdirSync(JOBS_DIR).filter(f => f.endsWith('.json'))) {
  try {
    const job = JSON.parse(fs.readFileSync(path.join(JOBS_DIR, file), 'utf8'));
    job.steps = job.steps || {};
    if (!isFinal(job)) {
      Object.assign(job, { status: 'failed', error: 'The server stopped during this job.', finishedAt: new Date().toISOString() });
      save(job);
    }
    jobs.set(job.id, job);
  } catch { /* unreadable file: skip it */ }
}

function createJob(owner, repo) {
  const job = {
    id: `job_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    owner, repo, status: 'running', progress: 0, error: null,
    startedAt: new Date().toISOString(), finishedAt: null, steps: {}, logs: []
  };
  jobs.set(job.id, job);
  save(job);
  return job;
}

const getJob = id => jobs.get(id) || null;
const listJobs = () => [...jobs.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
const runningJobs = () => listJobs().filter(j => !isFinal(j));

function publish(job, log = null) {
  save(job);
  const { id, status, progress, steps, error } = job;
  events.emit(id, { id, status, progress, steps, error, log });
}

function updateJob(id, changes) {
  const job = getJob(id);
  if (!job || isFinal(job)) return job; // a finished or cancelled job never changes again
  Object.assign(job, changes);
  if (isFinal(job)) job.finishedAt = new Date().toISOString();
  publish(job);
  return job;
}

function setStep(id, step, state, detail = '', percent = null) {
  const job = getJob(id);
  if (!job || isFinal(job)) return;
  job.steps[step] = { state, detail, percent };
  publish(job);
}

function addLog(id, message, kind = 'info') {
  const job = getJob(id);
  if (!job || isFinal(job)) return;
  const log = { timestamp: new Date().toISOString(), kind, message };
  job.logs.push(log);
  if (job.logs.length > 500) job.logs.shift();
  publish(job, log);
}

const cancelJob = id => updateJob(id, { status: 'cancelled', error: 'Cancelled by user.' });

function subscribe(id, callback) {
  events.on(id, callback);
  return () => events.off(id, callback);
}

module.exports = { createJob, getJob, listJobs, runningJobs, updateJob, setStep, addLog, cancelJob, subscribe, isFinal };
