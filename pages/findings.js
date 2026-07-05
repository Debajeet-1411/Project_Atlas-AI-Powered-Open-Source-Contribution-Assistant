/* ============================================================
   OSS-Guru — AI Findings Page
   (Potential bugs, security, performance, code quality)
   ============================================================ */

function renderFindings() {
  if (!AppState.currentRepo) return renderNoRepo('AI Findings', 'Analyze a repository to surface potential issues.');

  const { owner, repo } = AppState.currentRepo;
  const findings = AppState.findings;

  if (!findings) {
    return renderFindingsEmpty(owner, repo);
  }

  const all = findings.findings || [];
  const bugs = all.filter(f => f.category === 'bug');
  const security = all.filter(f => f.category === 'security');
  const performance = all.filter(f => f.category === 'performance');
  const quality = all.filter(f => f.category === 'code_quality');

  return `
<div class="page-header">
  <div>
    <h1 class="page-title">AI Findings</h1>
    <p class="page-subtitle">Potential issues detected in ${esc(owner)}/${esc(repo)} — All findings are probabilistic, not confirmed</p>
  </div>
  <div class="page-actions">
    <button class="btn-secondary" onclick="runFindingsAnalysis()">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 102.13-9.36L1 10"/></svg>
      Re-analyze
    </button>
  </div>
</div>
<div class="page-body">
  <!-- Summary stats -->
  <div class="stats-grid mb-20" style="grid-template-columns:repeat(5,1fr)">
    ${[
      { label: 'Total Findings', value: all.length, color: 'var(--text-primary)' },
      { label: 'Critical/High', value: all.filter(f=>['Critical','High'].includes(f.severity)).length, color: 'var(--danger)' },
      { label: 'Medium', value: all.filter(f=>f.severity==='Medium').length, color: 'var(--warning)' },
      { label: 'Low/Info', value: all.filter(f=>['Low','Info'].includes(f.severity)).length, color: 'var(--success)' },
      { label: 'Top Risk', value: findings.summary?.topRisk ? '⚠' : '—', color: 'var(--warning)' },
    ].map(s => `
      <div class="stat-card">
        <span class="stat-label">${s.label}</span>
        <span class="stat-value" style="font-size:22px;color:${s.color}">${s.value}</span>
      </div>`).join('')}
  </div>

  ${findings.summary?.topRisk ? `
  <div style="background:var(--warning-bg);border:1px solid rgba(240,165,0,.2);border-radius:var(--radius-md);padding:14px 18px;margin-bottom:20px;display:flex;align-items:center;gap:10px">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--warning)" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
    <div>
      <div style="font-size:11px;font-weight:700;color:var(--warning);text-transform:uppercase;letter-spacing:.05em">Highest Risk Area</div>
      <div style="font-size:13px;color:var(--text-secondary)">${esc(findings.summary.topRisk)}</div>
    </div>
  </div>` : ''}

  <!-- Category filter -->
  <div class="tabs mb-20" id="findings-tabs">
    <button class="tab active" onclick="showFindingsCategory('all', this)">All (${all.length})</button>
    <button class="tab" onclick="showFindingsCategory('bug', this)">🐛 Potential Bugs (${bugs.length})</button>
    <button class="tab" onclick="showFindingsCategory('security', this)">🔒 Security (${security.length})</button>
    <button class="tab" onclick="showFindingsCategory('performance', this)">⚡ Performance (${performance.length})</button>
    <button class="tab" onclick="showFindingsCategory('code_quality', this)">🧹 Code Quality (${quality.length})</button>
  </div>

  <!-- Finding Cards -->
  <div id="findings-list" style="display:flex;flex-direction:column;gap:10px">
    ${all.map(f => renderFindingCard(f)).join('')}
  </div>
</div>`;
}

function renderFindingsEmpty(owner, repo) {
  return `
<div class="page-header">
  <div>
    <h1 class="page-title">AI Findings</h1>
    <p class="page-subtitle">Potential bugs, security risks, performance issues, and code quality problems</p>
  </div>
</div>
<div class="page-body">
  <div style="max-width:500px;margin:40px auto;text-align:center">
    <div style="width:64px;height:64px;background:var(--warning-bg);border:2px solid var(--warning);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 20px;color:var(--warning)">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
    </div>
    <h2 style="font-size:18px;font-weight:700;color:var(--text-primary);margin-bottom:8px">Run AI Findings Analysis</h2>
    <p style="font-size:13px;color:var(--text-muted);margin-bottom:8px">The AI will analyze source files and detect potential bugs, security risks, performance issues, and code quality problems.</p>
    <p style="font-size:11px;color:var(--text-muted);margin-bottom:20px;padding:8px;background:var(--bg-card);border-radius:var(--radius-sm);border:1px solid var(--border)">
      ⚠ All findings are <strong>potential issues</strong> with confidence scores — not confirmed bugs.
    </p>
    <button class="btn-primary" onclick="runFindingsAnalysis()" id="run-findings-btn" style="font-size:14px;padding:12px 24px">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
      Run AI Analysis
    </button>
    <div id="findings-loading" style="display:none;margin-top:20px">
      <div class="analysis-progress">
        <div class="analysis-progress-icon">
          <div class="spinner spinner-lg"></div>
        </div>
        <p style="font-size:14px;font-weight:600;color:var(--text-primary)">Analyzing codebase…</p>
        <p style="font-size:12px;color:var(--text-muted);margin-top:4px">Orchestrating multi-agent analysis timeline</p>
        
        <div class="analysis-steps" id="findings-steps" style="margin-top:16px;text-align:left">
          <div class="analysis-step pending" id="step-indexer">
            <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
            <span>Repository Indexed</span>
          </div>
          <div class="analysis-step pending" id="step-dependencies">
            <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
            <span>Dependencies Parsed</span>
          </div>
          <div class="analysis-step pending" id="step-prioritizer">
            <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
            <span>Files Prioritized</span>
          </div>
          <div class="analysis-step pending" id="step-summaries">
            <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
            <span>Summaries Generated</span>
          </div>
          <div class="analysis-step pending" id="step-bugs">
            <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
            <span>Bug Analysis Complete</span>
          </div>
          <div class="analysis-step pending" id="step-contributions">
            <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
            <span>Contribution Analysis Complete</span>
          </div>
          <div class="analysis-step pending" id="step-security">
            <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
            <span>Security Analysis Complete</span>
          </div>
          <div class="analysis-step pending" id="step-quality">
            <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
            <span>Quality Analysis Complete</span>
          </div>
          <div class="analysis-step pending" id="step-report">
            <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
            <span>Report Generated</span>
          </div>
        </div>

        <!-- Live Preview Container -->
        <div id="live-findings-preview" style="margin-top:20px; border-top:1px dashed var(--border); padding-top:16px; text-align:left; display:none">
          <h4 style="font-size:12px; font-weight:700; color:var(--text-primary); margin-bottom:8px">Live Findings Detected:</h4>
          <div id="live-findings-list" style="display:flex; flex-direction:column; gap:6px; max-height:180px; overflow-y:auto; padding-right:4px">
          </div>
        </div>
      </div>
    </div>
  </div>
</div>`;
}

function updateStepUI(stepId, status, details = '') {
  const el = document.getElementById('step-' + stepId);
  if (!el) return;
  
  el.className = `analysis-step ${status}`;
  const iconEl = el.querySelector('.analysis-step-icon');
  
  let iconHtml = '';
  if (status === 'active') {
    iconHtml = `<div class="spinner" style="width:14px;height:14px"></div>`;
  } else if (status === 'done') {
    iconHtml = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#00c896" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
  } else if (status === 'error') {
    iconHtml = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;
  } else {
    iconHtml = `<div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div>`;
  }
  
  if (iconEl) iconEl.innerHTML = iconHtml;
  
  if (details) {
    let detailEl = el.querySelector('.step-details');
    if (!detailEl) {
      detailEl = document.createElement('span');
      detailEl.className = 'step-details';
      detailEl.style.fontSize = '11px';
      detailEl.style.color = 'var(--text-muted)';
      detailEl.style.marginLeft = '8px';
      el.appendChild(detailEl);
    }
    detailEl.textContent = details;
  }
}

function showLiveFindings(findings, category) {
  const previewContainer = document.getElementById('live-findings-preview');
  const previewList = document.getElementById('live-findings-list');
  if (!previewContainer || !previewList) return;
  
  previewContainer.style.display = 'block';
  const catIcon = { bug: '🐛', security: '🔒', code_quality: '🧹', performance: '⚡' }[category] || '⚠';
  
  findings.forEach(f => {
    const item = document.createElement('div');
    item.style.fontSize = '11px';
    item.style.padding = '6px 8px';
    item.style.background = 'var(--bg-card)';
    item.style.border = '1px solid var(--border)';
    item.style.borderRadius = '4px';
    item.style.display = 'flex';
    item.style.alignItems = 'center';
    item.style.justifyContent = 'space-between';
    item.style.gap = '8px';
    
    item.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
        <span>${catIcon}</span>
        <strong style="color:var(--text-primary)">${esc(f.title)}</strong>
        <span style="color:var(--text-muted);font-size:9px">(${esc(f.file?.split('/').pop())})</span>
      </div>
      <span class="badge-severity badge-${Format.severityClass(f.severity)}" style="font-size:8px;padding:1px 6px">${esc(f.severity)}</span>
    `;
    previewList.appendChild(item);
  });
}

function renderFindingCard(finding) {
  const sevClass = 'sev-' + Format.severityClass(finding.severity);
  const badgeClass = 'badge-' + Format.severityClass(finding.severity);
  const confidence = finding.confidence || 70;
  const confClass = confidence >= 80 ? '' : confidence >= 60 ? 'mid' : 'low';

  const categoryIcon = {
    bug: '🐛', security: '🔒', performance: '⚡', code_quality: '🧹'
  }[finding.category] || '⚠';

  return `
<div class="finding-card ${sevClass}" id="finding-${esc(finding.id)}" data-category="${esc(finding.category)}">
  <div class="finding-card-header">
    <div class="finding-title">${categoryIcon} ${esc(finding.title)}</div>
    <div class="finding-badges">
      <span class="badge-severity ${badgeClass}">${esc(finding.severity)}</span>
    </div>
  </div>

  <div class="finding-meta">
    <div class="finding-meta-item">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/></svg>
      <span class="finding-meta-label">File:</span>
      <span class="finding-meta-value" style="font-family:var(--font-mono);font-size:10px">${esc(finding.file || 'Unknown')}</span>
    </div>
    ${finding.function ? `<div class="finding-meta-item">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
      <span class="finding-meta-label">Function:</span>
      <span class="finding-meta-value" style="font-family:var(--font-mono);font-size:10px">${esc(finding.function)}</span>
    </div>` : ''}
  </div>

  <p class="finding-description">
    <span style="color:var(--warning);font-weight:600;font-size:10px;text-transform:uppercase;letter-spacing:.04em">Potential Issue: </span>
    ${esc(finding.description || '')}
  </p>

  ${finding.evidence ? `
  <div style="margin-bottom:10px">
    <div style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px">Evidence</div>
    <div class="code-block" style="font-size:11px;padding:8px 10px">${esc(finding.evidence)}</div>
  </div>` : ''}

  ${finding.reasoning ? `
  <div style="margin-bottom:10px">
    <div style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px">Reasoning</div>
    <p style="font-size:12px;color:var(--text-secondary);line-height:1.6">${esc(finding.reasoning)}</p>
  </div>` : ''}

  <div class="confidence-bar">
    <span class="confidence-label">Confidence</span>
    <div class="confidence-track">
      <div class="confidence-fill ${confClass}" style="width:${confidence}%"></div>
    </div>
    <span class="confidence-pct">${confidence}%</span>
  </div>

  ${finding.suggestedInvestigation ? `
  <div class="finding-action">
    <div class="finding-action-label">Suggested Investigation</div>
    ${esc(finding.suggestedInvestigation)}
  </div>` : ''}
</div>`;
}

function showFindingsCategory(category, btn) {
  document.querySelectorAll('#findings-tabs .tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');

  document.querySelectorAll('.finding-card').forEach(card => {
    if (category === 'all' || card.dataset.category === category) {
      card.style.display = '';
    } else {
      card.style.display = 'none';
    }
  });
}

async function runFindingsAnalysis() {
  if (!AppState.currentRepo) { Toast.show('No repository loaded', 'warning'); return; }
  if (!Keys.hasGemini() || !Keys.hasGroq()) { showSettingsModal(); return; }

  const btn = document.getElementById('run-findings-btn');
  const loading = document.getElementById('findings-loading');

  if (btn) btn.style.display = 'none';
  if (loading) loading.style.display = '';

  // Initialize fresh findings and opportunities structures
  AppState.findings = {
    findings: [],
    summary: {
      totalFindings: 0,
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      topRisk: ''
    }
  };
  AppState.opportunitiesAI = null;
  AppState.virtualFS = {};

  try {
    const { owner, repo } = AppState.currentRepo;

    // Stage 0.1: Indexer
    updateStepUI('indexer', 'active');
    await Analysis.runIndexer(owner, repo);
    updateStepUI('indexer', 'done');

    // Stage 0.2: Dependency Parser
    updateStepUI('dependencies', 'active');
    // Simulated as dependencies are extracted during Indexing
    await new Promise(r => setTimeout(r, 600));
    updateStepUI('dependencies', 'done');

    // Stage 0.3: Prioritizer
    updateStepUI('prioritizer', 'active');
    const prioritized = Analysis.runPrioritizer(owner, repo);
    updateStepUI('prioritizer', 'done', `${prioritized.length} key files selected`);

    // Stage 0.4: File Summarizer
    updateStepUI('summaries', 'active');
    await Analysis.runFileSummarizer(owner, repo, (file, cur, tot) => {
      updateStepUI('summaries', 'active', `Summarizing file ${cur}/${tot}: ${file.split('/').pop()}`);
    });
    updateStepUI('summaries', 'done');

    // STAGE 1: Parallel Bug Hunting + Contribution Finding
    updateStepUI('bugs', 'active');
    updateStepUI('contributions', 'active');

    await Promise.all([
      Analysis.runBugHunter(owner, repo).then(bugs => {
        updateStepUI('bugs', 'done', `${bugs.length} potential bugs found`);
        AppState.findings.findings.push(...bugs);
        showLiveFindings(bugs, 'bug');
      }).catch(err => {
        updateStepUI('bugs', 'error', err.message);
      }),
      Analysis.runContributionFinder(owner, repo).then(opps => {
        updateStepUI('contributions', 'done', 'AI Insights parsed');
        AppState.opportunitiesAI = opps;
      }).catch(err => {
        updateStepUI('contributions', 'error', err.message);
      })
    ]);

    // STAGE 2: Parallel Security Audit + Code Quality Review
    updateStepUI('security', 'active');
    updateStepUI('quality', 'active');

    await Promise.all([
      Analysis.runSecurityAuditor(owner, repo).then(security => {
        updateStepUI('security', 'done', `${security.length} warnings`);
        AppState.findings.findings.push(...security);
        showLiveFindings(security, 'security');
      }).catch(err => {
        updateStepUI('security', 'error', err.message);
      }),
      Analysis.runQualityReviewer(owner, repo).then(quality => {
        const perf = quality.filter(q => q.category === 'performance');
        const qCount = quality.length - perf.length;
        updateStepUI('quality', 'done', `${qCount} smells, ${perf.length} perf alerts`);
        AppState.findings.findings.push(...quality);
        showLiveFindings(quality, 'quality');
      }).catch(err => {
        updateStepUI('quality', 'error', err.message);
      })
    ]);

    // STAGE 3: Report Synthesis (Gemini Lead Agent)
    updateStepUI('report', 'active');
    await Analysis.runReportSynthesizer(owner, repo);
    updateStepUI('report', 'done');

    // Finalize finding summary counts
    const all = AppState.findings.findings;
    AppState.findings.summary.totalFindings = all.length;
    AppState.findings.summary.critical = all.filter(f => f.severity === 'Critical').length;
    AppState.findings.summary.high = all.filter(f => f.severity === 'High').length;
    AppState.findings.summary.medium = all.filter(f => f.severity === 'Medium').length;
    AppState.findings.summary.low = all.filter(f => ['Low', 'Info'].includes(f.severity)).length;
    
    const highRisk = all.filter(f => ['Critical', 'High'].includes(f.severity));
    AppState.findings.summary.topRisk = highRisk.length > 0 ? highRisk[0].description : (all[0] ? all[0].description : 'No critical risks identified.');

    Toast.show(`Multi-agent codebase analysis completed!`, 'success');
    setWorkflowStep(3);
    renderPage('findings');
  } catch (err) {
    Toast.show(err.message, 'error');
    if (btn) btn.style.display = '';
    if (loading) loading.style.display = 'none';
  }
}

window.showFindingsCategory = showFindingsCategory;
window.runFindingsAnalysis = runFindingsAnalysis;
