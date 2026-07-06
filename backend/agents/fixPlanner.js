/* ============================================================
   OSS-Guru Backend Agent — Stage 10: Fix Planner
   ============================================================ */

const { callModel } = require('../config/models');
const { readFile } = require('../services/gitManager');
const { getNeighbors } = require('../services/knowledgeGraph');

/**
 * Fix Planner Agent: generates a step-by-step technical implementation plan,
 * affected files list, testing plan, and rollback considerations for a specific issue or finding.
 */
async function run(context) {
  const { owner, repo, item, onLog = () => {} } = context;

  onLog(`Fix Planner generating implementation plan for "${item.title || item.id}"...`);

  const targetFile = item.file || item.path || '';
  const fileContent = targetFile ? readFile(owner, repo, targetFile, 6000) : null;
  const neighbors = targetFile ? getNeighbors(owner, repo, targetFile) : { nodes: [], edges: [] };

  const systemPrompt = `You are a Principal Software Architect & Lead Fix Planner.
Generate a rigorous, production-ready implementation plan to fix the specified bug, security vulnerability, or GitHub issue.
Output ONLY a JSON object:
{
  "title": "Fix plan title",
  "rootCauseAnalysis": "Explanation of the technical root cause based on evidence and dependencies.",
  "implementationSteps": [
    {
      "step": 1,
      "action": "Modify src/user.js",
      "details": "Add null check around parseUser() return value before accessing user properties."
    }
  ],
  "affectedFiles": [
    { "file": "${targetFile || 'src/example.js'}", "changeType": "MODIFY", "description": "Add null guard" }
  ],
  "testingPlan": [
    "Run unit tests in test/user.spec.js with null user payload",
    "Verify no TypeError is thrown and HTTP 400 is returned"
  ],
  "rollbackConsiderations": "Revert commit if downstream services expect null propagation."
}`;

  const userPrompt = `Repository: ${owner}/${repo}
Item to fix:
${JSON.stringify(item, null, 2)}

Target File Content Snippet:
\`\`\`
${fileContent || 'No code snippet available'}
\`\`\`

Connected Dependency Graph Nodes:
${neighbors.nodes.map(n => `${n.type}: ${n.id} (${n.file})`).join(', ')}`;

  try {
    const plan = await callModel('fixPlanner', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { temperature: 0.2, jsonMode: true });

    onLog(`Fix Planner complete: Generated ${plan.implementationSteps?.length || 0}-step plan.`);
    return plan;
  } catch (err) {
    onLog(`Fix Planner error: ${err.message}. Creating fallback plan.`);
    return {
      title: `Remediation Plan for ${item.title || 'Issue'}`,
      rootCauseAnalysis: `Requires manual inspection of ${targetFile}.`,
      implementationSteps: [{ step: 1, action: 'Inspect and patch code', details: item.description || '' }],
      affectedFiles: [{ file: targetFile || 'unknown', changeType: 'MODIFY', description: 'Apply fix' }],
      testingPlan: ['Run existing regression test suite'],
      rollbackConsiderations: 'Standard git revert.'
    };
  }
}

module.exports = { run };
