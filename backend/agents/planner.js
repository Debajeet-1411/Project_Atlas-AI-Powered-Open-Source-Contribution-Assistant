/* ============================================================
   OSS-Guru Backend Agent — Stage 4: Planning Agent
   ============================================================ */

const { callModel } = require('../config/models');
const { saveContextMarkdown } = require('../services/knowledgeGraph');

/**
 * Planning Agent: runs before specialized scan agents.
 * Decides analysis strategy, which files require deep inspection, and assigns tasks.
 * No report generation — planning only.
 */
async function run(context) {
  const { owner, repo, prioritizedFiles = [], isIncremental = false, changedFiles = [], onLog = () => {} } = context;

  onLog('Planning Agent formulating analysis strategy and worker tasks...');

  const filesToConsider = isIncremental && changedFiles.length > 0 
    ? prioritizedFiles.filter(f => changedFiles.includes(f.path))
    : prioritizedFiles.slice(0, 35); // Take top 35 prioritized files for deep scan

  const systemPrompt = `You are the Lead Architecture & Planning Agent for an open-source codebase audit (${owner}/${repo}).
Your goal is to inspect the ranked list of repository files and create an execution plan for concurrent worker agents.
Do NOT generate bug findings or summaries. Your output must be ONLY a JSON object with the following structure:
{
  "strategy": "Brief 2-3 sentence summary of the scan strategy",
  "focusAreas": ["area 1", "area 2"],
  "workerTasks": [
    {
      "taskId": "task_1",
      "targetFile": "src/auth.js",
      "agentTypes": ["bugHunter", "securityAuditor"],
      "instructions": "Inspect authentication tokens and session lifecycle"
    }
  ]
}`;

  const userPrompt = `Repository: ${owner}/${repo}
Mode: ${isIncremental ? 'Incremental (Only changed files)' : 'Full Scan'}
Top Prioritized Files:
${filesToConsider.map((f, i) => `${i + 1}. ${f.path} (size: ${f.size} bytes)`).join('\n')}

Generate the optimal worker tasks for our Bug Hunter, Security Auditor, Code Quality Reviewer, and Contribution Finder agents. Create between 5 and 15 targeted worker tasks based on these files.`;

  try {
    const plan = await callModel('planning', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { temperature: 0.2, jsonMode: true });

    const strategyText = `# Analysis Strategy Plan — ${owner}/${repo}\n\n**Strategy**: ${plan.strategy || 'Standard Multi-Agent Scan'}\n\n**Focus Areas**:\n${(plan.focusAreas || []).map(a => `- ${a}`).join('\n')}\n\n**Worker Tasks Assigned**: ${plan.workerTasks?.length || 0}\n`;
    saveContextMarkdown(owner, repo, 'execution_plan.md', strategyText);

    onLog(`Planning complete: created ${plan.workerTasks?.length || 0} worker tasks across ${plan.focusAreas?.length || 0} focus areas.`);
    return plan;
  } catch (err) {
    onLog(`Planning Agent error: ${err.message}. Falling back to default file assignment.`);
    const defaultTasks = filesToConsider.slice(0, 10).map((f, idx) => ({
      taskId: `task_${idx + 1}`,
      targetFile: f.path,
      agentTypes: ['bugHunter', 'securityAuditor', 'qualityReviewer'],
      instructions: `Deep scan of ${f.path}`
    }));
    return {
      strategy: 'Fallback heuristic execution plan',
      focusAreas: ['Core source code', 'Error handling', 'Security'],
      workerTasks: defaultTasks
    };
  }
}

module.exports = { run };
