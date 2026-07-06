/* ============================================================
   OSS-Guru Backend — 11-Stage Workflow Orchestrator
   ============================================================ */

const path = require('path');
const { syncRepo, getChangedFiles, listFiles, readFile } = require('./gitManager');
const { addOrUpdateRepo, getRepoMeta } = require('./repoLibrary');
const { createJob, updateJob, addJobLog, getJob } = require('./jobQueue');
const { getGraph, saveGraph, addNode, addEdge, saveContextMarkdown } = require('./knowledgeGraph');

// Import modular agents
const planner = require('../agents/planner');
const bugHunter = require('../agents/bugHunter');
const securityAuditor = require('../agents/security');
const qualityReviewer = require('../agents/quality');
const contributionFinder = require('../agents/contribution');
const verification = require('../agents/verification');
const synthesizer = require('../agents/synthesizer');

const activeOrchestrators = new Map(); // jobId -> abortController/status

/**
 * Execute a task with concurrency limit
 */
async function runConcurrentQueue(tasks, limit, workerFn) {
  const results = [];
  const executing = [];

  for (const task of tasks) {
    const p = Promise.resolve().then(() => workerFn(task));
    results.push(p);

    if (limit <= tasks.length) {
      const e = p.then(() => executing.splice(executing.indexOf(e), 1));
      executing.push(e);
      if (executing.length >= limit) {
        await Promise.race(executing);
      }
    }
  }

  return Promise.all(results);
}

/**
 * Stage 2: Indexer — builds architecture summary and initial JSON knowledge graph
 */
async function runStage2Indexer(owner, repo, files, onLog) {
  onLog('Stage 2: Indexer scanning project structure and building import graph...');
  const graph = getGraph(owner, repo);

  const entryPoints = files.filter(f => /^(index|main|app|server|cli|mod|init)\.(js|ts|py|go|rb|java|rs)$/i.test(path.basename(f.path)));
  const testFiles = files.filter(f => /(test|spec|_test|\.test|\.spec)\./i.test(f.path));

  for (const f of files.slice(0, 100)) {
    const ext = path.extname(f.path).toLowerCase();
    let type = 'module';
    if (ext === '.json' || ext === '.yml' || ext === '.yaml') type = 'config';
    else if (testFiles.includes(f)) type = 'test';
    else if (entryPoints.includes(f)) type = 'entry_point';

    addNode(owner, repo, { id: f.path, type, file: f.path, size: f.size });
  }

  // Simple import/require heuristic on top files
  for (const f of files.slice(0, 30)) {
    const content = readFile(owner, repo, f.path, 4000);
    if (!content) continue;

    const importRegex = /(?:import|require)\s*\([\'\"]([^\'\"]+)[\'\"]\)|(?:import|from)\s+[\'\"]([^\'\"]+)[\'\"]/g;
    let match;
    while ((match = importRegex.exec(content)) !== null) {
      const target = match[1] || match[2];
      if (target && !target.startsWith('http')) {
        addEdge(owner, repo, { from: f.path, to: target, relation: 'imports' });
      }
    }
  }

  const archSummary = `# Repository Architecture — ${owner}/${repo}

**Total Source Files Indexed**: ${files.length}
**Entry Points Identified**: ${entryPoints.length}
**Test Suites Found**: ${testFiles.length}

## Top Entry Points
${entryPoints.slice(0, 10).map(f => `- \`${f.path}\` (${f.size} bytes)`).join('\n')}
`;

  saveContextMarkdown(owner, repo, 'architecture.md', archSummary);
  onLog(`Stage 2 Indexer complete: Indexed ${files.length} files into knowledge graph.`);
  return { entryPoints, testFiles };
}

/**
 * Stage 3: File Prioritizer — ranks files by architectural importance
 */
function runStage3Prioritizer(files, indexData, onLog) {
  onLog('Stage 3: File Prioritizer ranking files by dependency graph and commit metrics...');
  const { entryPoints, testFiles } = indexData;

  const ranked = [...files].sort((a, b) => {
    let scoreA = a.size;
    let scoreB = b.size;

    if (entryPoints.includes(a)) scoreA += 500000;
    if (entryPoints.includes(b)) scoreB += 500000;
    if (testFiles.includes(a)) scoreA -= 50000; // Deprioritize tests for initial bug hunt
    if (testFiles.includes(b)) scoreB -= 50000;
    if (/auth|login|security|crypto|session|token|user|sql|db|api|router|config/i.test(a.path)) scoreA += 200000;
    if (/auth|login|security|crypto|session|token|user|sql|db|api|router|config/i.test(b.path)) scoreB += 200000;

    return scoreB - scoreA;
  });

  onLog(`Stage 3 Prioritizer complete: Top priority file is ${ranked[0]?.path || 'none'}.`);
  return ranked;
}

/**
 * Main entry point: Start the 11-Stage Workflow Orchestrator
 */
async function startAnalysis(owner, repo, options = {}) {
  const job = createJob(owner, repo, 'analysis');
  const jobId = job.id;

  const onLog = (msg, stage = null) => {
    addJobLog(jobId, msg, stage);
  };

  // Run in background asynchronously
  (async () => {
    try {
      // Stage 1: Repository Manager
      onLog('Stage 1: Repository Manager syncing local git workspace...', 'Stage 1: Repository Manager');
      updateJob(jobId, { progress: 5 });

      const syncRes = await syncRepo(owner, repo, options.url, (prog) => {
        onLog(prog.message);
      });

      let isIncremental = false;
      let changedFiles = [];
      if (syncRes.oldSha && syncRes.oldSha !== syncRes.newSha) {
        isIncremental = true;
        changedFiles = await getChangedFiles(owner, repo, syncRes.oldSha, syncRes.newSha);
        onLog(`[Git Diff] Detected ${changedFiles.length} modified files since last analysis (${syncRes.oldSha.slice(0, 7)}..${syncRes.newSha.slice(0, 7)}). Using incremental analysis!`);
      } else if (syncRes.oldSha === syncRes.newSha) {
        onLog(`[Git Sync] Repository is at commit ${syncRes.newSha.slice(0, 7)}. Performing re-scan.`);
      }

      updateJob(jobId, { progress: 15 });

      // Stage 2: Indexer
      const files = listFiles(owner, repo);
      if (files.length === 0) {
        throw new Error('No valid source files found in repository workspace.');
      }
      const indexData = await runStage2Indexer(owner, repo, files, onLog);
      updateJob(jobId, { progress: 25 });

      // Stage 3: File Prioritizer
      const prioritizedFiles = runStage3Prioritizer(files, indexData, onLog);
      updateJob(jobId, { progress: 35 });

      // Stage 4: Planning Agent
      onLog('Stage 4: Planning Agent developing execution strategy...', 'Stage 4: Planning Agent');
      const plan = await planner.run({
        owner,
        repo,
        prioritizedFiles,
        isIncremental,
        changedFiles,
        onLog
      });
      updateJob(jobId, { progress: 45 });

      // Stage 5 & 7: Worker Queue & Specialized Agents
      onLog(`Stage 5 & 7: Executing ${plan.workerTasks?.length || 0} concurrent worker tasks across Groq specialized agents...`, 'Stage 5 & 7: Worker Queue & Specialized Agents');
      
      const rawFindings = [];
      const workerTasks = plan.workerTasks || [];

      // Concurrency limit = 3 to avoid API rate limits
      await runConcurrentQueue(workerTasks, 3, async (task) => {
        const currentJob = getJob(jobId);
        if (currentJob && currentJob.status === 'cancelled') return;

        const types = task.agentTypes || ['bugHunter', 'securityAuditor'];
        for (const t of types) {
          if (t === 'bugHunter') {
            onLog(`[Worker: Bug Hunter] Deep scanning ${task.targetFile} with Groq Llama-3.3-70B...`, 'Stage 5: Bug Hunter');
            const res = await bugHunter.run({ owner, repo, task, onLog });
            rawFindings.push(...res);
            onLog(`[Worker: Bug Hunter] Completed analysis of ${task.targetFile}. Generated ${res.length} bug findings with evidence chains.`, 'Stage 5: Bug Hunter');
          } else if (t === 'securityAuditor') {
            onLog(`[Worker: Security] Auditing ${task.targetFile} for vulnerabilities...`, 'Stage 6: Security Auditor');
            const res = await securityAuditor.run({ owner, repo, task, onLog });
            rawFindings.push(...res);
            onLog(`[Worker: Security] Completed security audit of ${task.targetFile}. Flagged ${res.length} risks.`, 'Stage 6: Security Auditor');
          } else if (t === 'qualityReviewer') {
            onLog(`[Worker: Quality] Reviewing maintainability of ${task.targetFile}...`, 'Stage 7: Quality Reviewer');
            const res = await qualityReviewer.run({ owner, repo, task, onLog });
            rawFindings.push(...res);
            onLog(`[Worker: Quality] Completed quality review of ${task.targetFile}. Found ${res.length} improvements.`, 'Stage 7: Quality Reviewer');
          } else if (t === 'contributionFinder') {
            onLog(`[Worker: Contribution] Analyzing ${task.targetFile} for beginner-friendly tasks...`, 'Stage 8: Contribution Finder');
            const res = await contributionFinder.run({ owner, repo, task, onLog });
            rawFindings.push(...res);
            onLog(`[Worker: Contribution] Completed contribution check of ${task.targetFile}. Generated ${res.length} opportunities.`, 'Stage 8: Contribution Finder');
          }
        }
      });

      updateJob(jobId, { progress: 70 });

      // Stage 6: Shared Memory Update
      onLog('Stage 6: Writing worker findings into persistent shared memory corpus...', 'Stage 6: Shared Memory');
      const memorySummary = `# Repository Shared Memory — ${owner}/${repo}\n\n**Total Raw Findings Collected**: ${rawFindings.length}\n\n## Findings Summary by Agent\n- Bugs: ${rawFindings.filter(f => f.type === 'bug').length}\n- Security: ${rawFindings.filter(f => f.type === 'security').length}\n- Maintainability: ${rawFindings.filter(f => f.type === 'quality').length}\n- Contributions: ${rawFindings.filter(f => f.type === 'contribution').length}\n`;
      saveContextMarkdown(owner, repo, 'repo_summary.md', memorySummary);
      updateJob(jobId, { progress: 80 });

      // Stage 8: Verification Agent
      onLog('Stage 8: Verification Agent validating findings against knowledge graph to eliminate hallucinations...', 'Stage 8: Verification Agent');
      const verifiedFindings = await verification.run({ owner, repo, rawFindings, onLog });
      updateJob(jobId, { progress: 90 });

      // Stage 9: Gemini Synthesizer
      onLog('Stage 9: Gemini Synthesizer generating executive report and health metrics...', 'Stage 9: Gemini Synthesizer');
      const finalReport = await synthesizer.run({ owner, repo, verifiedFindings, onLog });
      updateJob(jobId, { progress: 98 });

      // Update Library Cache
      addOrUpdateRepo(owner, repo, {
        sha: syncRes.newSha,
        branch: syncRes.branch,
        lastAnalyzed: new Date().toISOString(),
        healthScore: finalReport.healthScore || null,
        findingsCount: verifiedFindings.length
      });

      onLog(`🎉 Analysis complete! Verified ${verifiedFindings.length} items. Health Score: ${finalReport.healthScore}/100.`, 'Completed');
      updateJob(jobId, { status: 'completed', progress: 100, stage: 'Completed' });

    } catch (err) {
      console.error(`[Orchestrator] Job ${jobId} failed:`, err);
      onLog(`Error during analysis: ${err.message}`, 'Failed');
      updateJob(jobId, { status: 'failed', error: err.message });
    }
  })();

  return job;
}

module.exports = {
  startAnalysis
};
