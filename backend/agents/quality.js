/* ============================================================
   OSS-Guru Backend Agent — Code Quality Reviewer
   ============================================================ */

const { callModel } = require('../config/models');
const { readFile } = require('../services/gitManager');
const { addNode, addEdge } = require('../services/knowledgeGraph');

/**
 * Code Quality Reviewer Agent: scans assigned target files for maintainability issues,
 * code smells, high cyclomatic complexity, architectural anti-patterns, and duplication.
 * Includes structured `evidenceChain` for the "Explain Why" UI feature.
 */
async function run(context) {
  const { owner, repo, task, onLog = () => {} } = context;
  const targetFile = task.targetFile;

  onLog(`[Quality Reviewer] Reviewing ${targetFile} for code quality and maintainability...`);
  const content = readFile(owner, repo, targetFile);
  if (!content) {
    onLog(`[Quality Reviewer] Could not read file ${targetFile}. Skipping.`);
    return [];
  }

  const systemPrompt = `You are a Principal Code Quality Auditor & Technical Debt Reviewer.
Review the provided source code for architectural code smells, excessive cyclomatic complexity, tight coupling, missing abstractions, or maintainability hazards.
For each finding, construct a logical step-by-step "evidenceChain" (3 to 6 statements) explaining why this pattern damages maintainability or invites bugs over time.
Output ONLY a JSON object:
{
  "findings": [
    {
      "title": "Monolithic handler function with excessive cyclomatic complexity",
      "severity": "Medium" | "Low",
      "confidence": 80,
      "file": "${targetFile}",
      "lineHint": "Function parseAndExecuteWorkflow()",
      "description": "Function is over 150 lines long with 12 nested conditionals, making unit testing and maintenance difficult.",
      "evidenceChain": [
        "Function parseAndExecuteWorkflow() mixes input parsing, validation, database queries, and error response formatting in a single block",
        "Contains 12 nested if/else branches and switch statements without helper abstraction",
        "Any change to validation logic requires re-testing the entire transaction lifecycle",
        "Splitting into distinct SRP (Single Responsibility Principle) helpers will reduce complexity and improve testability"
      ]
    }
  ]
}`;

  const userPrompt = `File: ${targetFile}
Task Instructions: ${task.instructions || 'Review code quality and maintainability'}

Code:
\`\`\`
${content}
\`\`\``;

  try {
    const res = await callModel('qualityReviewer', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { temperature: 0.3, jsonMode: true });

    const findings = (res.findings || []).map((f, i) => ({
      ...f,
      id: `qual_${Date.now()}_${Math.random().toString(36).substring(2, 6)}_${i}`,
      type: 'quality',
      agent: 'Quality Reviewer',
      verified: false
    }));

    onLog(`[Quality Reviewer] Found ${findings.length} maintainability notes in ${targetFile}.`);
    return findings;
  } catch (err) {
    onLog(`[Quality Reviewer] Error reviewing ${targetFile}: ${err.message}`);
    return [];
  }
}

module.exports = { run };
