/* ============================================================
   OSS-Guru Backend Agent — Bug Hunter (with Evidence Chain)
   ============================================================ */

const { callModel } = require('../config/models');
const { readFile } = require('../services/gitManager');
const { addNode, addEdge } = require('../services/knowledgeGraph');

/**
 * Bug Hunter Agent: scans assigned target files for potential runtime errors,
 * logical bugs, unhandled exceptions, null pointer dereferences, and race conditions.
 * Includes a structured step-by-step `evidenceChain` for the "Explain Why" UI feature.
 */
async function run(context) {
  const { owner, repo, task, onLog = () => {} } = context;
  const targetFile = task.targetFile;

  onLog(`[Bug Hunter] Scanning ${targetFile} for runtime bugs and logic flaws...`);
  const content = readFile(owner, repo, targetFile);
  if (!content) {
    onLog(`[Bug Hunter] Could not read file ${targetFile}. Skipping.`);
    return [];
  }

  const systemPrompt = `You are an Expert Open-Source Bug Hunter & Senior Systems Architect.
Scan the provided source code for real runtime errors, unhandled exceptions, null/undefined dereferences, memory leaks, concurrency issues, or logical flaws.
CRITICAL: Do NOT report trivial stylistic warnings or vague suggestions. Only report actionable, realistic bugs.
For each finding, you MUST construct a logical step-by-step "evidenceChain" (3 to 6 statements) explaining exactly how the bug is triggered during execution.
Output ONLY a JSON object:
{
  "findings": [
    {
      "title": "Short descriptive bug title",
      "severity": "High" | "Medium" | "Low",
      "confidence": 85,
      "file": "${targetFile}",
      "lineHint": "Line 42 or function processData()",
      "description": "Detailed explanation of what goes wrong and the potential impact.",
      "evidenceChain": [
        "Function processData() is invoked with user payload",
        "Payload item.config is parsed without checking if item exists",
        "If item is null or undefined, item.config throws TypeError",
        "No try-catch block surrounds this call, crashing the handler"
      ]
    }
  ],
  "graphNodes": [
    { "id": "processData", "type": "function", "file": "${targetFile}" }
  ],
  "graphEdges": [
    { "from": "processData", "to": "item.config", "relation": "accesses_unsafe" }
  ]
}`;

  const userPrompt = `File: ${targetFile}
Task Instructions: ${task.instructions || 'Find runtime bugs'}

Code:
\`\`\`
${content}
\`\`\``;

  try {
    const res = await callModel('bugHunter', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { temperature: 0.25, jsonMode: true });

    const findings = (res.findings || []).map((f, i) => ({
      ...f,
      id: `bug_${Date.now()}_${Math.random().toString(36).substring(2, 6)}_${i}`,
      type: 'bug',
      agent: 'Bug Hunter',
      verified: false
    }));

    // Update relationship knowledge graph
    if (res.graphNodes && Array.isArray(res.graphNodes)) {
      res.graphNodes.forEach(n => addNode(owner, repo, n));
    }
    if (res.graphEdges && Array.isArray(res.graphEdges)) {
      res.graphEdges.forEach(e => addEdge(owner, repo, e));
    }

    onLog(`[Bug Hunter] Found ${findings.length} potential bugs in ${targetFile}.`);
    return findings;
  } catch (err) {
    onLog(`[Bug Hunter] Error scanning ${targetFile}: ${err.message}`);
    return [];
  }
}

module.exports = { run };
