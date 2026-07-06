/* ============================================================
   OSS-Guru — Full Report Page
   ============================================================ */

function formatMarkdownToHTML(md) {
  if (!md) return '';
  return md
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/^### (.*$)/gim, '<h4 style="font-size:14px;font-weight:700;color:var(--text-primary);margin-top:16px;margin-bottom:8px">$1</h4>')
    .replace(/^## (.*$)/gim, '<h3 style="font-size:16px;font-weight:700;color:var(--text-primary);margin-top:24px;border-bottom:1px solid var(--border);padding-bottom:6px;margin-bottom:12px">$1</h3>')
    .replace(/^# (.*$)/gim, '<h2 style="font-size:18px;font-weight:800;color:var(--primary);margin-top:28px;margin-bottom:16px">$1</h2>')
    .replace(/^\* (.*$)/gim, '<li style="margin-left:20px;font-size:13px;color:var(--text-secondary);line-height:1.6;margin-bottom:4px">$1</li>')
    .replace(/^- (.*$)/gim, '<li style="margin-left:20px;font-size:13px;color:var(--text-secondary);line-height:1.6;margin-bottom:4px">$1</li>')
    .replace(/\*\*(.*?)\*\*/g, '<strong style="color:var(--text-primary)">$1</strong>')
    .replace(/`(.*?)`/g, '<code style="font-family:var(--font-mono);font-size:11px;background:var(--bg-surface);padding:2px 6px;border-radius:4px;border:1px solid var(--border)">$1</code>')
    .replace(/\n\n/g, '<p style="margin-bottom:12px;font-size:13px;color:var(--text-secondary);line-height:1.6"></p>')
    .replace(/\n/g, '<br/>');
}

function renderReport() {
  if (!AppState.currentRepo) return renderNoRepo('Full Report', 'Analyze a repository to view a full consolidated report.');

  const { owner, repo } = AppState.currentRepo;
  const data = AppState.repoData;
  const stats = Ingestion.buildRepoSummary(owner, repo).stats;
  const findings = AppState.findings;
  const opportunities = Ingestion.rankContributionOpportunities(AppState.repoIssues || [], stats);

  const finalReportFile = AppState.virtualFS['reports/final_report.md'];
  const hasSynthesized = !!(finalReportFile && finalReportFile.content);

  return `
<div class="page-header">
  <div>
    <h1 class="page-title">Full Analysis Report</h1>
    <p class="page-subtitle">${esc(owner)}/${esc(repo)} — Consolidated details and opportunities</p>
  </div>
  <div class="page-actions">
    <button class="btn-secondary" onclick="copyReportToClipboard()">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
      Copy Markdown
    </button>
    <button class="btn-primary" onclick="downloadReportAsMarkdown()">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2-2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      Export Markdown
    </button>
  </div>
</div>
<div class="page-body">
  <!-- 1. Overview Section -->
  <div class="report-section mb-20">
    <div class="report-section-header">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      Repository Overview
    </div>
    <div class="report-section-body">
      <div class="grid-2" style="gap:16px;grid-template-columns:1.2fr 0.8fr">
        <div>
          <h3 style="font-size:16px;font-weight:700;color:var(--text-primary);margin-bottom:6px">${esc(owner)}/${esc(repo)}</h3>
          <p style="font-size:13px;color:var(--text-secondary);margin-bottom:14px;line-height:1.6">${esc(data?.description || 'No description provided.')}</p>
          <div style="display:flex;gap:12px;flex-wrap:wrap">
            <span style="font-size:12px;color:var(--text-muted)">★ ${Format.number(data?.stargazers_count || 0)} stars</span>
            <span style="font-size:12px;color:var(--text-muted)">⑂ ${Format.number(data?.forks_count || 0)} forks</span>
            <span style="font-size:12px;color:var(--text-muted)">License: ${esc(data?.license?.name || 'None')}</span>
            <span style="font-size:12px;color:var(--text-muted)">Primary: ${esc(data?.language || 'Unknown')}</span>
          </div>
        </div>
        <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-sm);padding:14px">
          <div style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:8px">Codebase Stats</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div>
              <div style="font-size:16px;font-weight:700;color:var(--text-primary)">${stats.sourceFiles}</div>
              <div style="font-size:10px;color:var(--text-muted)">Source Files</div>
            </div>
            <div>
              <div style="font-size:16px;font-weight:700;color:var(--text-primary)">${stats.testFiles}</div>
              <div style="font-size:10px;color:var(--text-muted)">Test Files</div>
            </div>
            <div>
              <div style="font-size:16px;font-weight:700;color:var(--text-primary)">${stats.openIssues}</div>
              <div style="font-size:10px;color:var(--text-muted)">Open Issues</div>
            </div>
            <div>
              <div style="font-size:16px;font-weight:700;color:var(--text-primary)">${Format.bytes((data?.size || 0) * 1024)}</div>
              <div style="font-size:10px;color:var(--text-muted)">Size</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  ${hasSynthesized ? `
    <!-- Lead AI Synthesized Report -->
    <div class="report-section">
      <div class="report-section-header">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
        Lead AI Synthesized Report (Gemini-Consolidated)
      </div>
      <div class="report-section-body" style="padding:20px;background:rgba(0,200,150,.01)">
        <div class="synthesized-report-content" style="color:var(--text-secondary)">
          ${formatMarkdownToHTML(finalReportFile.content)}
        </div>
      </div>
    </div>
  ` : `
    <!-- 2. Contribution Opportunities Section (Legacy fallback) -->
    <div class="report-section mb-20">
      <div class="report-section-header">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
        Top Contribution Opportunities
      </div>
      <div class="report-section-body">
        ${opportunities.length === 0 ? `
          <p style="font-size:12px;color:var(--text-muted)">No contribution opportunities identified.</p>` : `
          <div style="display:flex;flex-direction:column;gap:12px">
            ${opportunities.slice(0, 5).map((opp, idx) => `
              <div style="border-bottom:1px solid var(--border);padding-bottom:10px;display:flex;justify-content:space-between;align-items:flex-start">
                <div>
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
                    <span style="background:var(--primary-bg);color:var(--primary);font-size:11px;font-weight:600;padding:2px 8px;border-radius:4px">${esc(opp.type)}</span>
                    <span style="font-size:13px;font-weight:600;color:var(--text-primary)">${esc(opp.title)}</span>
                  </div>
                  <div style="font-size:11px;color:var(--text-muted)">Difficulty: ${esc(opp.difficulty)} | Est. Time: ${esc(opp.estimatedTime)}</div>
                </div>
                ${opp.number ? `
                  <button class="btn-ghost" style="font-size:11px;padding:3px 9px" onclick="selectAndFixIssue(${opp.number})">
                    Fix with AI →
                  </button>` : ''}
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>

    <!-- 3. AI Findings Section (Legacy fallback) -->
    <div class="report-section">
      <div class="report-section-header">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
        AI Code Findings
      </div>
      <div class="report-section-body">
        ${!findings ? `
          <div style="text-align:center;padding:20px 0">
            <p style="font-size:13px;color:var(--text-muted);margin-bottom:12px">AI findings have not been generated for this repository yet.</p>
            <button class="btn-primary" onclick="renderPage('findings')">Go to Findings & Analyze</button>
          </div>` : `
          <div style="display:flex;flex-direction:column;gap:12px">
            <div style="font-size:12px;color:var(--text-secondary);margin-bottom:6px">Consolidated list of all AI-detected code issues:</div>
            ${(findings.findings || []).map(f => {
              const badgeClass = 'badge-' + Format.severityClass(f.severity);
              const catIcon = { bug: '🐛', security: '🔒', performance: '⚡', code_quality: '🧹' }[f.category] || '⚠';
              return `
                <div style="border-bottom:1px solid var(--border);padding-bottom:10px">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                    <span style="font-size:13px;font-weight:600;color:var(--text-primary)">${catIcon} ${esc(f.title)}</span>
                    <span class="badge-severity ${badgeClass}">${esc(f.severity)}</span>
                  </div>
                  <div style="font-size:11px;color:var(--text-muted);font-family:var(--font-mono);margin-bottom:4px">File: ${esc(f.file || 'unknown')} ${f.function ? `| Function: ${esc(f.function)}` : ''}</div>
                  <p style="font-size:12px;color:var(--text-secondary);line-height:1.5">${esc(f.description)}</p>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `}
</div>`;
}

function generateMarkdownReport() {
  const { owner, repo } = AppState.currentRepo || {};
  if (!owner) return '';

  const finalReportFile = AppState.virtualFS['reports/final_report.md'];
  if (finalReportFile && finalReportFile.content) {
    return finalReportFile.content;
  }

  const data = AppState.repoData;
  const stats = Ingestion.buildRepoSummary(owner, repo).stats;
  const findingsList = AppState.findings?.findings || [];
  const opportunitiesList = Ingestion.rankContributionOpportunities(AppState.repoIssues || [], stats);

  let md = `# Project-Atlas Analysis Report: ${owner}/${repo}\n\n`;
  md += `## Repository Overview\n`;
  md += `- **URL**: https://github.com/${owner}/${repo}\n`;
  md += `- **Description**: ${data?.description || 'No description'}\n`;
  md += `- **Stars**: ${data?.stargazers_count || 0} | **Forks**: ${data?.forks_count || 0}\n`;
  md += `- **Languages**: ${data?.language || 'Unknown'}\n`;
  md += `- **License**: ${data?.license?.name || 'None'}\n\n`;

  md += `## Codebase Statistics\n`;
  md += `- **Source Files**: ${stats.sourceFiles}\n`;
  md += `- **Test Files**: ${stats.testFiles}\n`;
  md += `- **Open Issues**: ${stats.openIssues}\n\n`;

  md += `## Top Contribution Opportunities\n`;
  if (opportunitiesList.length === 0) {
    md += `No specific opportunities identified.\n\n`;
  } else {
    opportunitiesList.slice(0, 5).forEach((opp, idx) => {
      md += `### ${idx + 1}. ${opp.title}\n`;
      md += `- **Type**: ${opp.type}\n`;
      md += `- **Difficulty**: ${opp.difficulty}\n`;
      md += `- **Estimated Time**: ${opp.estimatedTime}\n`;
      if (opp.url) md += `- **GitHub Issue**: ${opp.url}\n`;
      md += `\n`;
    });
  }

  md += `## AI Findings & Potential Issues\n`;
  if (findingsList.length === 0) {
    md += `*No AI findings available. Run AI analysis to populate this section.*\n\n`;
  } else {
    findingsList.forEach((finding, idx) => {
      md += `### ${idx + 1}. [${finding.severity}] ${finding.title}\n`;
      md += `- **Category**: ${finding.category}\n`;
      md += `- **File**: \`${finding.file}\` ${finding.function ? `| **Function**: \`${finding.function}\`` : ''}\n`;
      md += `- **Confidence**: ${finding.confidence}%\n`;
      md += `- **Description**: ${finding.description}\n`;
      if (finding.reasoning) md += `- **Reasoning**: ${finding.reasoning}\n`;
      if (finding.suggestedInvestigation) md += `- **Suggested Investigation**: ${finding.suggestedInvestigation}\n`;
      md += `\n`;
    });
  }

  md += `\n---\n*Report generated by Project-Atlas Contribution Assistant on ${new Date().toLocaleDateString()}*`;
  return md;
}

function copyReportToClipboard() {
  const md = generateMarkdownReport();
  if (!md) { Toast.show('No report data to copy', 'warning'); return; }
  copyToClipboard(md, 'Report Markdown');
}

function downloadReportAsMarkdown() {
  const md = generateMarkdownReport();
  if (!md) { Toast.show('No report data to download', 'warning'); return; }
  const { owner, repo } = AppState.currentRepo;
  const blob = new Blob([md], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `project-atlas-report-${owner}-${repo}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  Toast.show('Report downloaded as Markdown!', 'success');
}

window.renderReport = renderReport;
window.copyReportToClipboard = copyReportToClipboard;
window.downloadReportAsMarkdown = downloadReportAsMarkdown;
