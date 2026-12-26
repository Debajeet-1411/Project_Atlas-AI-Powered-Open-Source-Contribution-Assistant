/* ============================================================
   Project-Atlas — Report
   Numbers come from code. The AI only writes the summary text.
   ============================================================ */

const { callModel } = require('../config/models');

/**
 * Score for the scanned files only: 100 minus a penalty per finding,
 * scaled by confidence. Returns null if fewer than half the scans worked,
 * because a score from missing data would mislead.
 */
function healthScore(findings, coverage) {
  if (!coverage.planned || coverage.succeeded * 2 < coverage.planned) return null;
  const weight = { High: 12, Medium: 5, Low: 1 };
  const penalty = findings.filter(f => f.type !== 'contribution')
    .reduce((sum, f) => sum + weight[f.severity] * (f.confidence / 100), 0);
  return Math.max(0, Math.round(100 - penalty));
}

async function writeSummary({ owner, repo, findings, topFiles, onWait }) {
  const reply = await callModel('reportSynthesizer', [
    { role: 'system', content: `You summarize a code review for someone new to the project. Use only the facts given. Don't invent files, numbers or test results.
Reply with JSON only: {"executiveSummary":"2 short paragraphs","keyRisks":["..."],"suggestedRoadmap":["first step","second step"]}` },
    { role: 'user', content: JSON.stringify({
      repository: `${owner}/${repo}`,
      mostUsedFiles: topFiles.slice(0, 8).map(f => ({ path: f.path, usedBy: f.dependents })),
      findings: findings.slice(0, 15).map(({ title, severity, type, file, line, description }) => ({ title, severity, type, file, line, description }))
    }) }
  ], { onWait });
  const strings = v => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string');
  return {
    executiveSummary: String(reply.executiveSummary || ''),
    keyRisks: strings(reply.keyRisks),
    suggestedRoadmap: strings(reply.suggestedRoadmap)
  };
}

function toMarkdown(r) {
  const list = (items, empty) => items.length ? items.map(i => `- ${i}`).join('\n') : empty;
  const finding = f => `### [${f.severity}] ${f.title}
- **Where**: \`${f.file}:${f.line}\`
- **Checked**: ${f.verification === 'reviewed' ? 'quote found, second review agreed' : 'quote found, second review did not run'}
- **Confidence**: ${f.confidence}%

${f.description}`;
  const c = r.coverage;
  return `# Project-Atlas Report: ${r.owner}/${r.repo}

**Commit**: \`${r.sha.slice(0, 7)}\`
**Score for scanned files**: ${r.healthScore === null ? 'not available (too many scans failed)' : `${r.healthScore}/100`}
**Coverage**: ${c.succeeded} of ${c.planned} scans finished, covering ${c.filesScanned} of ${c.sourceFiles} source files

## Summary

${r.executiveSummary}

## Key Risks

${list(r.keyRisks, 'None listed.')}

## Suggested Next Steps

${list(r.suggestedRoadmap, 'None listed.')}

## Findings

${r.findings.length ? r.findings.map(finding).join('\n\n') : 'No findings survived checking.'}
${c.errors.length ? `\n## Scans That Failed\n\n${list(c.errors, '')}\n` : ''}
---
*AI-assisted review. Confirm each finding before you open an issue or pull request.*
`;
}

module.exports = { healthScore, writeSummary, toMarkdown };
