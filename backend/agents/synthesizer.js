/* ============================================================
   OSS-Guru Backend Agent — Stage 9: Gemini Synthesizer
   ============================================================ */

const { callModel } = require('../config/models');
const fs = require('fs');
const path = require('path');
const { WORKSPACE_DIR } = require('../services/gitManager');
const { getContextMarkdown, getGraph } = require('../services/knowledgeGraph');

const REPORTS_DIR = path.join(WORKSPACE_DIR, 'reports');

function getReportPath(owner, repo) {
  const folder = `${owner}_${repo}`.replace(/[^a-zA-Z0-9_]/g, '_');
  const fullPath = path.join(REPORTS_DIR, folder);
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(fullPath, { recursive: true });
  }
  return fullPath;
}

/**
 * Gemini Synthesizer Agent: consolidates verified findings and persistent shared memory
 * into an Executive Report, Repository Health assessment, and Contribution Roadmap.
 */
async function run(context) {
  const { owner, repo, verifiedFindings = [], onLog = () => {} } = context;

  onLog('Gemini Synthesizer generating executive report and health metrics from verified corpus...');

  const archSummary = getContextMarkdown(owner, repo, 'architecture.md') || '';
  const graph = getGraph(owner, repo);

  const bugCount = verifiedFindings.filter(f => f.type === 'bug').length;
  const secCount = verifiedFindings.filter(f => f.type === 'security').length;
  const qualCount = verifiedFindings.filter(f => f.type === 'quality').length;
  const contribCount = verifiedFindings.filter(f => f.type === 'contribution').length;

  const systemPrompt = `You are the Chief Technology Officer & Principal AI Synthesizer for ${owner}/${repo}.
Synthesize the verified technical audit findings, architecture memory, and relationship graph into a comprehensive executive assessment.
Output ONLY a JSON object:
{
  "executiveSummary": "A rich 3-4 paragraph technical overview of the repository structure, code quality, and core risks.",
  "healthScore": 82,
  "healthBreakdown": {
    "architecture": 85,
    "security": 78,
    "maintainability": 80,
    "testCoverage": 75
  },
  "keyRisks": [
    "Risk description 1",
    "Risk description 2"
  ],
  "suggestedRoadmap": [
    { "phase": "Phase 1: Immediate Remediation", "items": ["Fix high severity SQLi", "Patch null pointer dereference"] },
    { "phase": "Phase 2: Architectural Strengthening", "items": ["Refactor monolithic handler", "Add unit tests for auth"] }
  ],
  "contributionRoadmap": [
    { "difficulty": "Good First Issue", "task": "Add JSDoc comments to validation utils", "impact": "Improves developer onboarding" },
    { "difficulty": "Intermediate", "task": "Implement unit tests for session lifecycle", "impact": "Prevents authentication regressions" }
  ]
}`;

  const userPrompt = `Repository: ${owner}/${repo}
Graph Size: ${graph.nodes?.length || 0} nodes, ${graph.edges?.length || 0} edges
Verified Findings Breakdown:
- Bugs: ${bugCount}
- Security Vulnerabilities: ${secCount}
- Maintainability Issues: ${qualCount}
- Contributor Opportunities: ${contribCount}

Top Verified Findings:
${JSON.stringify(verifiedFindings.slice(0, 15), null, 2)}

Architecture Summary snippet:
${archSummary.slice(0, 1500)}`;

  try {
    const report = await callModel('reportSynthesizer', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { temperature: 0.3, jsonMode: true });

    const finalReport = {
      ...report,
      owner,
      repo,
      generatedAt: new Date().toISOString(),
      stats: { bugCount, secCount, qualCount, contribCount, totalVerified: verifiedFindings.length },
      findings: verifiedFindings
    };

    // Save report JSON to disk
    const rDir = getReportPath(owner, repo);
    fs.writeFileSync(path.join(rDir, 'latest_report.json'), JSON.stringify(finalReport, null, 2), 'utf8');

    // Also generate markdown executive report
    const md = `# Executive Audit Report — ${owner}/${repo}\n\n**Health Score**: ${finalReport.healthScore}/100\n\n## Executive Summary\n\n${finalReport.executiveSummary}\n\n## Key Technical Risks\n\n${(finalReport.keyRisks || []).map(r => `- ${r}`).join('\n')}\n`;
    fs.writeFileSync(path.join(rDir, 'executive_report.md'), md, 'utf8');

    onLog(`Gemini Synthesizer complete: Health Score ${finalReport.healthScore}/100. Report saved to workspace.`);
    return finalReport;
  } catch (err) {
    onLog(`Gemini Synthesizer error: ${err.message}. Creating default summary.`);
    const fallback = {
      executiveSummary: `Audit completed for ${owner}/${repo}. Found ${verifiedFindings.length} verified items.`,
      healthScore: 75,
      healthBreakdown: { architecture: 75, security: 75, maintainability: 75, testCoverage: 75 },
      keyRisks: ['Review verified findings for details.'],
      suggestedRoadmap: [],
      contributionRoadmap: [],
      stats: { bugCount, secCount, qualCount, contribCount, totalVerified: verifiedFindings.length },
      findings: verifiedFindings
    };
    const rDir = getReportPath(owner, repo);
    fs.writeFileSync(path.join(rDir, 'latest_report.json'), JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

module.exports = { run, getReportPath };
