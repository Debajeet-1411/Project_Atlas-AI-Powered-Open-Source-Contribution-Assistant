/* ============================================================
   OSS-Guru Backend Agent — Security Auditor
   ============================================================ */

const { callModel } = require('../config/models');
const { readFile } = require('../services/gitManager');
const { addNode, addEdge } = require('../services/knowledgeGraph');

/**
 * Security Auditor Agent: scans assigned target files for security vulnerabilities,
 * injection risks, insecure authentication, XSS, SSRF, data leaks, and hardcoded secrets.
 * Includes structured `evidenceChain` for the "Explain Why" UI feature.
 */
async function run(context) {
  const { owner, repo, task, onLog = () => {} } = context;
  const targetFile = task.targetFile;

  onLog(`[Security Auditor] Auditing ${targetFile} for security risks and vulnerabilities...`);
  const content = readFile(owner, repo, targetFile);
  if (!content) {
    onLog(`[Security Auditor] Could not read file ${targetFile}. Skipping.`);
    return [];
  }

  const systemPrompt = `You are a Principal Application Security Architect & Penetration Tester.
Audit the provided source code for security vulnerabilities such as SQL/NoSQL injection, XSS, SSRF, Path Traversal, Insecure Deserialization, Broken Auth, Missing Rate Limiting, or Hardcoded Secrets.
For each finding, construct a logical step-by-step "evidenceChain" (3 to 6 statements) tracing how an attacker could exploit the vulnerability from untrusted input to sensitive impact.
Output ONLY a JSON object:
{
  "findings": [
    {
      "title": "SQL Injection vulnerability in user query builder",
      "severity": "High" | "Medium" | "Low",
      "confidence": 90,
      "file": "${targetFile}",
      "lineHint": "Function getUserById()",
      "description": "Untrusted request parameter is interpolated directly into raw query string.",
      "evidenceChain": [
        "HTTP request handler receives req.query.id from untrusted client",
        "req.query.id is passed directly into getUserById() without sanitization or parameterized binding",
        "String template literal \`SELECT * FROM users WHERE id = '\${id}'\` constructs SQL query",
        "An attacker can supply ' OR '1'='1 to dump all user records or execute malicious SQL commands"
      ]
    }
  ],
  "graphNodes": [
    { "id": "getUserById", "type": "function", "file": "${targetFile}" }
  ],
  "graphEdges": [
    { "from": "req.query.id", "to": "getUserById", "relation": "untrusted_input_flow" }
  ]
}`;

  const userPrompt = `File: ${targetFile}
Task Instructions: ${task.instructions || 'Audit security risks'}

Code:
\`\`\`
${content}
\`\`\``;

  try {
    const res = await callModel('securityAuditor', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { temperature: 0.2, jsonMode: true });

    const findings = (res.findings || []).map((f, i) => ({
      ...f,
      id: `sec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}_${i}`,
      type: 'security',
      agent: 'Security Auditor',
      verified: false
    }));

    if (res.graphNodes && Array.isArray(res.graphNodes)) {
      res.graphNodes.forEach(n => addNode(owner, repo, n));
    }
    if (res.graphEdges && Array.isArray(res.graphEdges)) {
      res.graphEdges.forEach(e => addEdge(owner, repo, e));
    }

    onLog(`[Security Auditor] Identified ${findings.length} security risks in ${targetFile}.`);
    return findings;
  } catch (err) {
    onLog(`[Security Auditor] Error auditing ${targetFile}: ${err.message}`);
    return [];
  }
}

module.exports = { run };
