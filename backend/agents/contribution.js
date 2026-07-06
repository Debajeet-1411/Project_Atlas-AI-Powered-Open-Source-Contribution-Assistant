/* ============================================================
   OSS-Guru Backend Agent — Contribution Finder
   ============================================================ */

const { callModel } = require('../config/models');
const { readFile } = require('../services/gitManager');

/**
 * Contribution Finder Agent: scans assigned target files for low-hanging fruit,
 * missing unit tests, documentation gaps, TODO/FIXME comments, and good first issue candidates.
 */
async function run(context) {
  const { owner, repo, task, onLog = () => {} } = context;
  const targetFile = task.targetFile;

  onLog(`[Contribution Finder] Scanning ${targetFile} for contributor opportunities...`);
  const content = readFile(owner, repo, targetFile);
  if (!content) {
    onLog(`[Contribution Finder] Could not read file ${targetFile}. Skipping.`);
    return [];
  }

  const systemPrompt = `You are an Open-Source Mentor & Contribution Architect.
Scan the provided code for actionable contributor opportunities such as:
1. Missing unit or integration tests for critical functions
2. Outdated, missing, or confusing JSDoc / docstrings
3. Unaddressed TODO, FIXME, or HACK comments
4. Refactoring opportunities suitable for junior or mid-level contributors
Output ONLY a JSON object:
{
  "findings": [
    {
      "title": "Add unit test suite for token expiration validator",
      "severity": "Low",
      "confidence": 95,
      "file": "${targetFile}",
      "lineHint": "Function isTokenExpired()",
      "description": "Function contains branching logic for timezone handling but currently lacks dedicated unit test coverage.",
      "evidenceChain": [
        "Function isTokenExpired() contains complex date arithmetic across UTC and local epochs",
        "No accompanying test file exists in test/ or spec/ directories",
        "Adding edge-case tests for leap years and boundary timestamps would prevent regression"
      ]
    }
  ]
}`;

  const userPrompt = `File: ${targetFile}
Task Instructions: ${task.instructions || 'Find contributor opportunities'}

Code:
\`\`\`
${content}
\`\`\``;

  try {
    const res = await callModel('contributionFinder', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { temperature: 0.3, jsonMode: true });

    const findings = (res.findings || []).map((f, i) => ({
      ...f,
      id: `contrib_${Date.now()}_${Math.random().toString(36).substring(2, 6)}_${i}`,
      type: 'contribution',
      agent: 'Contribution Finder',
      verified: true // Contribution opportunities are inherently suggestions
    }));

    onLog(`[Contribution Finder] Found ${findings.length} opportunities in ${targetFile}.`);
    return findings;
  } catch (err) {
    onLog(`[Contribution Finder] Error scanning ${targetFile}: ${err.message}`);
    return [];
  }
}

module.exports = { run };
