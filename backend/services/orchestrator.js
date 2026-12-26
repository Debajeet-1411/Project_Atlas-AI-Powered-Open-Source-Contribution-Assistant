/* ============================================================
   Project-Atlas — Analysis pipeline

   sync → import graph → rank files → plan → scan (4 agents)
        → quote check → second review → report
   ============================================================ */

const { syncRepo, getChangedFiles, listFiles, readFile } = require('./gitManager');
const { buildGraph, rankFiles } = require('./importGraph');
const jobs = require('./jobQueue');
const store = require('./store');
const { addOrUpdateRepo } = require('./repoLibrary');
const { SCANNERS, scan } = require('../agents/scanners');
const planner = require('../agents/planner');
const verifier = require('../agents/verification');
const report = require('../agents/synthesizer');

const PARALLEL_SCANS = 3;
class Cancelled extends Error {}

async function inParallel(items, limit, worker) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) await worker(queue.shift());
  }));
}

/** Clone or update the repository, then build and save its import graph. */
async function indexRepo(owner, repo, onProgress = () => {}) {
  const sync = await syncRepo(owner, repo, onProgress);
  const files = listFiles(owner, repo);
  const graph = { sha: sync.newSha, ...buildGraph(files, f => readFile(owner, repo, f)) };
  store.saveGraph(owner, repo, graph);
  return { sync, files, graph };
}

function startAnalysis(owner, repo) {
  const same = jobs.runningJobs().find(j => j.owner.toLowerCase() === owner.toLowerCase() && j.repo.toLowerCase() === repo.toLowerCase());
  if (same) return same; // a double click joins the running job

  const job = jobs.createJob(owner, repo);
  run(job.id, owner, repo).catch(err => {
    if (err instanceof Cancelled) return;
    console.error(`[Job ${job.id}]`, err.message);
    jobs.addLog(job.id, `Analysis stopped: ${err.message}`, 'error');
    jobs.updateJob(job.id, { status: 'failed', error: err.message });
  });
  return job;
}

async function run(id, owner, repo) {
  const log = (message, kind) => jobs.addLog(id, message, kind);
  const step = (name, state, detail, percent) => {
    if (jobs.getJob(id).status === 'cancelled') throw new Cancelled();
    jobs.setStep(id, name, state, detail, percent);
  };
  const progress = value => jobs.updateJob(id, { progress: value });
  const onWait = message => log(message, 'wait');

  // 1-2. Sync and import graph
  step('indexer', 'active', 'Syncing the repository');
  const previous = store.getReport(owner, repo);
  const { sync, files, graph } = await indexRepo(owner, repo, m => log(m, 'git'));
  step('indexer', 'done', `Commit ${sync.newSha.slice(0, 7)}${sync.stale ? ' (saved copy)' : ''}`);
  step('dependencies', 'done', `${files.length} files, ${graph.edges.length} imports linked`);
  log(`Indexed ${files.length} files and linked ${graph.edges.length} imports.`, 'index');
  progress(20);

  // 3. Rank. After an update, only changed files need a new scan.
  const ranked = rankFiles(graph);
  if (ranked.length === 0) throw new Error('No source code found in a language Project-Atlas supports.');
  let pool = ranked.slice(0, 30);
  let carried = [];
  if (previous?.sha && previous.sha !== sync.newSha && Array.isArray(previous.findings)) {
    const changed = await getChangedFiles(owner, repo, previous.sha, sync.newSha);
    if (changed) {
      const changedSet = new Set(changed);
      const changedRanked = ranked.filter(f => changedSet.has(f.path)).slice(0, 30);
      if (changedRanked.length) {
        pool = changedRanked;
        carried = verifier.quoteCheck({ owner, repo, findings: previous.findings.filter(f => !changedSet.has(f.file)) }).kept;
        log(`${changed.length} files changed since the last report. Scanning those and keeping ${carried.length} earlier findings.`, 'index');
      }
    }
  }
  store.saveNote(owner, repo, 'file_ranking.md', `# Most important files\n\n${ranked.slice(0, 30).map((f, i) => `${i + 1}. \`${f.path}\`, used by ${f.dependents} files`).join('\n')}\n`);
  step('prioritizer', 'done', `Top file: ${pool[0].path}`);
  log(`Top file: ${pool[0].path} (used by ${pool[0].dependents} files).`, 'index');
  progress(25);

  // 4. Plan
  step('summaries', 'active', 'Choosing files for each agent');
  let plan;
  try {
    plan = await planner.plan({ owner, repo, files: pool, onWait });
  } catch (err) {
    log(`AI planning failed (${err.message}). Using the default plan.`, 'error');
    plan = planner.defaultPlan(pool);
  }
  store.saveNote(owner, repo, 'execution_plan.md', `# Plan\n\n${plan.strategy}\n\n${plan.tasks.map(t => `- **${SCANNERS[t.agent].name}**: \`${t.file}\` ${t.instructions}`).join('\n')}\n`);
  step('summaries', 'done', `${plan.tasks.length} scans planned`);
  log(`Planned ${plan.tasks.length} scans. ${plan.strategy}`, 'plan');
  progress(30);

  // 5-8. Scan
  const tally = {};
  for (const [key, agent] of Object.entries(SCANNERS)) {
    tally[key] = { total: plan.tasks.filter(t => t.agent === key).length, done: 0, failed: 0, found: 0 };
    if (!tally[key].total) step(agent.step, 'skipped', 'Not needed for these files');
  }
  const raw = [];
  const errors = [];
  let finished = 0;
  await inParallel(plan.tasks, PARALLEL_SCANS, async task => {
    const agent = SCANNERS[task.agent];
    const t = tally[task.agent];
    step(agent.step, 'active', `Reading ${task.file}`, Math.round(((t.done + 0.5) / t.total) * 100));
    try {
      const result = await scan(task.agent, { owner, repo, file: task.file, instructions: task.instructions, onWait });
      raw.push(...result.findings);
      t.found += result.findings.length;
      const partial = result.linesRead < result.linesTotal ? ` (first ${result.linesRead} of ${result.linesTotal} lines)` : '';
      log(`${agent.name}: ${result.findings.length} possible findings in ${task.file}${partial}.`, agent.step);
    } catch (err) {
      t.failed++;
      errors.push(`${agent.name} on ${task.file}: ${err.message}`);
      log(`${agent.name} could not scan ${task.file}: ${err.message}`, 'error');
    }
    t.done++;
    progress(30 + Math.round((++finished / plan.tasks.length) * 45));
    if (t.done === t.total) {
      step(agent.step, t.failed === t.total ? 'error' : 'done', `${t.found} found${t.failed ? `, ${t.failed} of ${t.total} scans failed` : ''}`);
    }
  });
  if (errors.length === plan.tasks.length) {
    throw new Error(`Every AI scan failed. First error: ${errors[0]}`);
  }

  // 9. Verify
  raw.forEach((f, i) => { f.id = `f${i + 1}`; });
  step('report', 'active', 'Checking quoted code', 30);
  const quoted = verifier.quoteCheck({ owner, repo, findings: raw });
  log(`Quote check: ${quoted.kept.length} of ${raw.length} findings point at code that exists.`, 'verify');
  step('report', 'active', 'Second review', 55);
  const reviewed = await verifier.review({
    owner, repo, graph, findings: quoted.kept, onWait,
    onError: err => log(`Second review failed: ${err.message}. Those findings are marked "not reviewed".`, 'error')
  });
  const rejected = [...quoted.rejected, ...reviewed.rejected];
  log(`Second review: kept ${reviewed.kept.length}, rejected ${reviewed.rejected.length}.`, 'verify');
  progress(88);

  // 10. Report
  const order = { High: 0, Medium: 1, Low: 2 };
  const findings = [...reviewed.kept, ...carried.map((f, i) => ({ ...f, id: `c${i + 1}`, carriedOver: true }))]
    .sort((a, b) => order[a.severity] - order[b.severity] || b.confidence - a.confidence);
  const coverage = {
    planned: plan.tasks.length, succeeded: plan.tasks.length - errors.length, errors,
    filesScanned: new Set(plan.tasks.map(t => t.file)).size, sourceFiles: graph.nodes.filter(n => !n.test).length
  };
  step('report', 'active', 'Writing the report', 80);
  let summary = { executiveSummary: 'The AI summary could not be written. The findings below are complete.', keyRisks: [], suggestedRoadmap: [] };
  try { summary = await report.writeSummary({ owner, repo, findings, topFiles: ranked, onWait }); }
  catch (err) { log(`Summary failed: ${err.message}`, 'error'); }

  const final = {
    owner, repo, sha: sync.newSha, generatedAt: new Date().toISOString(),
    healthScore: report.healthScore(findings, coverage), coverage, ...summary, findings, rejected
  };
  if (jobs.getJob(id).status === 'cancelled') throw new Cancelled();
  store.saveReport(owner, repo, final, report.toMarkdown(final));
  addOrUpdateRepo(owner, repo, { sha: sync.newSha, branch: sync.branch, lastSync: final.generatedAt, lastAnalyzed: final.generatedAt, healthScore: final.healthScore, findingsCount: findings.length });

  step('report', 'done', `${findings.length} findings kept, ${rejected.length} rejected`);
  log(`Done: ${findings.length} findings kept, ${rejected.length} rejected, ${coverage.succeeded} of ${coverage.planned} scans finished.`, 'done');
  jobs.updateJob(id, { status: 'completed', progress: 100 });
}

module.exports = { startAnalysis, indexRepo };
