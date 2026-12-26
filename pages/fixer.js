/* ============================================================
   Project-Atlas — Fix Planner Page
   ============================================================ */

function renderFixer() {
  if (!AppState.currentRepo) return renderNoRepo('Fix Planner', 'Select an issue first to generate a fix plan.');

  const issue = AppState.selectedIssue;
  const plan = AppState.issuePlan;

  if (!issue) {
    return `
<div class="page-header">
  <div><h1 class="page-title">Fix Planner</h1><p class="page-subtitle">AI-generated step-by-step implementation plan</p></div>
</div>
<div class="page-body">
  <div class="empty-state">
    <div class="empty-state-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg></div>
    <p class="empty-state-title">No issue selected</p>
    <p class="empty-state-subtitle">Go to the Issues or Opportunities page and select an issue to generate a fix plan.</p>
    <button class="btn-primary" style="margin-top:12px" onclick="renderPage('issues')">Browse Issues</button>
  </div>
</div>`;
  }

  return `
<div class="page-header">
  <div>
    <h1 class="page-title">Fix Planner</h1>
    <p class="page-subtitle">${issue.number ? `Issue #${issue.number}: ` : 'Finding: '}${esc(Format.truncate(issue.title, 60))}</p>
  </div>
  <div class="page-actions">
    <button class="btn-secondary" onclick="renderPage('issues')">← Back to Issues</button>
    ${plan ? `<button class="btn-primary" onclick="renderPage('prgenerator')">
      Draft PR →
    </button>` : ''}
  </div>
</div>
<div class="page-body">
  <!-- Issue context -->
  <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-md);padding:16px 18px;margin-bottom:20px">
    <div style="display:flex;align-items:flex-start;gap:10px">
      <svg style="color:var(--success);flex-shrink:0;margin-top:2px" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      <div>
        <div style="font-size:14px;font-weight:600;color:var(--text-primary)">${issue.number ? `Issue #${issue.number}: ` : 'Finding: '}${esc(issue.title)}</div>
        <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
          ${(issue.labels||[]).map(l => `<span class="issue-label ${Format.labelClass(l.name)}">${esc(l.name)}</span>`).join('')}
          ${issue._aiAnalysis?.difficulty ? `<span class="badge-${issue._aiAnalysis.difficulty==='Easy'?'easy':issue._aiAnalysis.difficulty==='Hard'?'hard':'medium-d'}">${issue._aiAnalysis.difficulty}</span>` : ''}
        </div>
      </div>
      ${issue.html_url ? `<a href="${esc(issue.html_url)}" target="_blank" class="btn-ghost" style="margin-left:auto;flex-shrink:0;font-size:11px">GitHub ↗</a>` : ''}
    </div>
  </div>

  ${plan ? renderFixPlan(plan) : renderFixPlanEmpty(issue)}

  <!-- Loading -->
  <div id="fixer-loading" style="display:none">
    <div class="analysis-progress" style="max-width:500px;margin:0 auto">
      <div class="analysis-progress-icon">
        <div class="spinner spinner-lg"></div>
      </div>
      <p style="font-size:14px;font-weight:600;color:var(--text-primary);margin-bottom:6px">Generating Fix Plan…</p>
      <p style="font-size:12px;color:var(--text-muted)">AI is analyzing relevant source files and creating a step-by-step implementation plan.</p>
    </div>
  </div>
</div>`;
}

function renderFixPlanEmpty(issue) {
  return `
<div style="text-align:center;padding:40px 20px" id="fixer-empty">
  <div style="width:56px;height:56px;background:var(--primary-bg);border:2px solid var(--primary);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 16px;color:var(--primary)">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>
  </div>
  <h2 style="font-size:16px;font-weight:700;color:var(--text-primary);margin-bottom:8px">Generate Implementation Plan</h2>
  <p style="font-size:13px;color:var(--text-muted);margin-bottom:20px;max-width:420px;margin-left:auto;margin-right:auto">
    The AI will analyze relevant source files and create a step-by-step plan to implement a fix for this issue.
  </p>
  <button class="btn-primary" onclick="generatePlan()" style="font-size:14px;padding:12px 24px">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
    Generate Fix Plan
  </button>
</div>`;
}

function renderFixPlan(plan) {
  return `
<div class="grid-2" style="gap:20px">
  <!-- Plan Steps -->
  <div>
    <div class="section-header">
      <span class="section-title">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>
        Implementation Steps
      </span>
      <button class="btn-ghost" onclick="generatePlan()" style="font-size:11px">Regenerate</button>
    </div>

    <div class="ai-panel mb-16">
      <div class="ai-panel-header">
        <div class="ai-badge"><div class="pulse-dot"></div>AI Plan</div>
        <span class="ai-panel-title">${esc(plan.title || 'Implementation Plan')}</span>
      </div>
      <div class="ai-panel-body">
        <p class="ai-text mb-12">${esc(plan.overview || '')}</p>

        <div class="plan-steps">
          ${(plan.steps || []).map((step, i) => `
          <div class="plan-step">
            <div class="step-number">${step.number || i + 1}</div>
            <div class="step-content">
              <div class="step-title">${esc(step.title)}</div>
              <div class="step-desc">${esc(step.description)}</div>
              ${step.files?.length ? `<div class="step-files">${step.files.map(f => `<span class="step-file">${esc(f)}</span>`).join('')}</div>` : ''}
              ${step.codeHint ? `<div class="code-block" style="margin-top:8px;font-size:11px">${esc(step.codeHint)}</div>` : ''}
            </div>
          </div>`).join('')}
        </div>
      </div>
    </div>
  </div>

  <!-- Side panel: files & testing -->
  <div>
    <div class="section-header"><span class="section-title">Files to Modify</span></div>
    <div class="card mb-16">
      <div class="card-body">
        ${(plan.filesToModify || []).length === 0 ?
          '<p style="font-size:12px;color:var(--text-muted)">No specific files identified</p>' :
          (plan.filesToModify || []).map(f => `
          <div style="display:flex;align-items:center;gap:7px;padding:6px 0;border-bottom:1px solid var(--border)">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--warning)" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            <span style="font-family:var(--font-mono);font-size:12px;color:var(--text-secondary)">${esc(f)}</span>
          </div>`).join('')}
        ${(plan.filesToCreate || []).map(f => `
          <div style="display:flex;align-items:center;gap:7px;padding:6px 0;border-bottom:1px solid var(--border)">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--success)" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            <span style="font-family:var(--font-mono);font-size:12px;color:var(--success)">${esc(f)} <span style="font-size:10px;color:var(--text-muted)">(new)</span></span>
          </div>`).join('')}
      </div>
    </div>

    <div class="section-header"><span class="section-title">Testing Plan</span></div>
    <div class="card mb-16">
      <div class="card-body">
        ${(plan.testingPlan || []).map((t, i) => `
          <div style="display:flex;gap:8px;padding:6px 0;border-bottom:1px solid var(--border)">
            <span style="color:var(--primary);font-size:11px;font-weight:700;min-width:16px">${i+1}.</span>
            <span style="font-size:12px;color:var(--text-secondary)">${esc(t)}</span>
          </div>`).join('') || '<p style="font-size:12px;color:var(--text-muted)">No testing plan available</p>'}
      </div>
    </div>

    ${plan.prerequisites?.length ? `
    <div class="section-header"><span class="section-title">Prerequisites</span></div>
    <div class="card mb-16">
      <div class="card-body">
        ${plan.prerequisites.map(p => `
          <div style="display:flex;gap:7px;padding:5px 0;border-bottom:1px solid var(--border);font-size:12px;color:var(--text-secondary)">
            <span style="color:var(--info)">→</span> ${esc(p)}
          </div>`).join('')}
      </div>
    </div>` : ''}

    <div style="display:flex;gap:8px">
      <button class="btn-primary" style="flex:1" onclick="renderPage('prgenerator')">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 012 2v7"/><line x1="6" y1="9" x2="6" y2="21"/></svg>
        Draft Pull Request
      </button>
      <button class="btn-secondary" onclick="copyToClipboard(JSON.stringify(AppState.issuePlan, null, 2), 'Plan')">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
        Export
      </button>
    </div>
  </div>
</div>`;
}

async function generatePlan() {
  if (!AppState.currentRepo || !AppState.selectedIssue) return;
  if (!Keys.hasAny()) { showSettingsModal(); return; }

  const emptyEl = document.getElementById('fixer-empty');
  const loadingEl = document.getElementById('fixer-loading');
  if (emptyEl) emptyEl.style.display = 'none';
  if (loadingEl) loadingEl.style.display = '';

  try {
    const { owner, repo } = AppState.currentRepo;
    const issue = AppState.selectedIssue;

    Toast.show('Reading the related files and writing a plan...', 'info');
    const plan = await ApiClient.generateFixPlan(owner, repo, issue);
    AppState.issuePlan = plan;
    AppState.prDraft = null;

    setWorkflowStep(4);
    Toast.show('Fix plan generated!', 'success');
    renderPage('fixer');
  } catch (err) {
    Toast.show(`Backend fix planner failed: ${err.message}`, 'error');
    if (loadingEl) loadingEl.style.display = 'none';
    const emptyEl2 = document.getElementById('fixer-empty');
    if (emptyEl2) emptyEl2.style.display = '';
  }
}

window.generatePlan = generatePlan;
