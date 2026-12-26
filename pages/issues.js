/* ============================================================
   Project-Atlas — Open Issues Page
   ============================================================ */

let _issueFilter = { search: '', label: '', difficulty: '' };

function renderIssues() {
  if (!AppState.currentRepo) return renderNoRepo('Open Issues', 'Analyze a repository to browse its issues.');

  const { owner, repo } = AppState.currentRepo;
  const issues = AppState.repoIssues || [];

  const labels = [...new Set(issues.flatMap(i => (i.labels || []).map(l => l.name)))].sort();
  const filtered = filterIssues(issues, _issueFilter);

  return `
<div class="page-header">
  <div>
    <h1 class="page-title">Open Issues</h1>
    <p class="page-subtitle">${issues.length} loaded (of ${AppState.repoIssuesTotal && AppState.repoIssuesTotal > issues.length ? `${AppState.repoIssuesTotal} total on GitHub — background streaming active ⚡` : `${issues.length} open in ${esc(owner)}/${esc(repo)}`})</p>
  </div>
  <div class="page-actions">
    <a href="https://github.com/${esc(owner)}/${esc(repo)}/issues" target="_blank" class="btn-secondary">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
      View on GitHub
    </a>
  </div>
</div>
<div class="page-body">
  <!-- Quick stats -->
  <div class="stats-grid mb-16" style="grid-template-columns:repeat(4,1fr)">
    ${[
      { label: 'Total Open', value: AppState.repoIssuesTotal || issues.length, color: 'var(--text-primary)' },
      { label: 'Good First Issue', value: issues.filter(i=>i.labels?.some(l=>/good.first|beginner|starter|easy/i.test(l.name))).length, color: 'var(--success)' },
      { label: 'Bugs', value: issues.filter(i=>i.labels?.some(l=>/bug/i.test(l.name))).length, color: 'var(--danger)' },
      { label: 'Enhancements', value: issues.filter(i=>i.labels?.some(l=>/enhancement|feature/i.test(l.name))).length, color: 'var(--info)' },
    ].map(s => `
      <div class="stat-card">
        <span class="stat-label">${s.label}</span>
        <span class="stat-value" style="color:${s.color}">${s.value}</span>
      </div>`).join('')}
  </div>

  <!-- Issue layout: list + detail -->
  <div class="issue-layout">
    <!-- Issue List -->
    <div class="issue-list-panel">
      <div class="issue-list-header">
        <span style="font-size:12px;font-weight:600;color:var(--text-primary)">${filtered.length} shown ${AppState.repoIssuesTotal && AppState.repoIssuesTotal > issues.length ? `(streaming ${issues.length}/${AppState.repoIssuesTotal})` : ''}</span>
        <select class="filter-select" id="label-filter" style="padding:4px 8px;font-size:11px" onchange="applyIssueFilter()">
          <option value="">All Labels</option>
          ${labels.map(l => `<option value="${esc(l)}" ${_issueFilter.label === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}
        </select>
      </div>
      <div style="padding:6px;border-bottom:1px solid var(--border)">
        <div class="search-box" style="padding:6px 10px">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" id="issue-search" placeholder="Search issues…" value="${esc(_issueFilter.search)}" 
            oninput="debounce(applyIssueFilter, 300)()" style="font-size:12px" />
        </div>
      </div>
      <div class="issue-list-scroll" id="issue-list-scroll">
        ${filtered.length === 0 ?
          '<div class="empty-state" style="padding:30px"><p class="empty-state-subtitle">No matching issues</p></div>' :
          filtered.map(issue => renderIssueListItem(issue)).join('')}
      </div>
    </div>

    <!-- Issue Detail -->
    <div class="issue-detail-panel" id="issue-detail-panel">
      ${AppState.selectedIssue ? renderIssueDetail(AppState.selectedIssue) : renderIssueDetailEmpty()}
    </div>
  </div>
</div>`;
}

function renderIssueListItem(issue) {
  const isSelected = AppState.selectedIssue?.number === issue.number;
  const hasGoodFirst = issue.labels?.some(l => /good.first|beginner|starter|easy/i.test(l.name));
  return `
<div class="issue-card ${isSelected ? 'selected' : ''}" id="issue-${issue.number}" onclick="selectIssue(${issue.number})">
  <div class="issue-card-header">
    <svg class="issue-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
    <span class="issue-title">${esc(Format.truncate(issue.title, 70))}</span>
    <span class="issue-number">#${issue.number}</span>
  </div>
  ${issue.labels?.length ? `<div class="issue-labels">
    ${hasGoodFirst ? '<span class="issue-label good-first">✓ Good First Issue</span>' : ''}
    ${issue.labels.slice(0, 3).map(l => `<span class="issue-label ${Format.labelClass(l.name)}">${esc(l.name)}</span>`).join('')}
  </div>` : ''}
  <div class="issue-meta">
    <div class="issue-meta-item"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>${Format.date(issue.created_at)}</div>
    ${issue.comments > 0 ? `<div class="issue-meta-item"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>${issue.comments}</div>` : ''}
  </div>
</div>`;
}

function renderIssueDetailEmpty() {
  return `<div class="empty-state" style="height:100%">
    <div class="empty-state-icon">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
    </div>
    <p class="empty-state-title">Select an issue</p>
    <p class="empty-state-subtitle">Click any issue on the left to see AI analysis, relevant files, and an investigation plan.</p>
  </div>`;
}

function renderIssueDetail(issue) {
  const analysis = issue._aiAnalysis;
  return `
<div class="issue-detail-header">
  <div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:10px">
    <svg style="color:var(--success);flex-shrink:0;margin-top:3px" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
    <div>
      <h2 style="font-size:15px;font-weight:700;color:var(--text-primary);line-height:1.4">${esc(issue.title)}</h2>
      <div style="display:flex;gap:10px;margin-top:5px;align-items:center">
        <span style="font-size:11px;color:var(--text-muted)">#${issue.number}</span>
        <span style="font-size:11px;color:var(--text-muted)">${Format.date(issue.created_at)}</span>
        ${issue.user ? `<span style="font-size:11px;color:var(--text-muted)">by ${esc(issue.user.login)}</span>` : ''}
      </div>
    </div>
  </div>
  ${issue.labels?.length ? `<div class="issue-labels">${issue.labels.map(l => `<span class="issue-label ${Format.labelClass(l.name)}">${esc(l.name)}</span>`).join('')}</div>` : ''}
  <div class="issue-detail-tabs">
    <div class="tabs">
      <button class="tab active" onclick="switchIssueTab('description', this)">Description</button>
      <button class="tab" onclick="switchIssueTab('ai-analysis', this)">AI Analysis</button>
      <button class="tab" onclick="switchIssueTab('files', this)">Files</button>
    </div>
  </div>
</div>

<div class="issue-detail-body">
  <!-- Description Tab -->
  <div id="tab-description">
    <div style="font-size:13px;color:var(--text-secondary);line-height:1.7;white-space:pre-wrap;word-break:break-word">
      ${esc(issue.body || 'No description provided.').slice(0, 3000)}
    </div>
    <div style="margin-top:16px;display:flex;gap:8px">
      <a href="${esc(issue.html_url)}" target="_blank" class="btn-secondary" style="font-size:12px;padding:7px 14px">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/></svg>
        View on GitHub
      </a>
      <button class="btn-primary" style="font-size:12px;padding:7px 14px" onclick="analyzeSelectedIssue()">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>
        Analyze with AI
      </button>
      <button class="btn-secondary" style="font-size:12px;padding:7px 14px" onclick="goToFixPlanner()">
        Fix Planner →
      </button>
    </div>
  </div>

  <!-- AI Analysis Tab -->
  <div id="tab-ai-analysis" style="display:none">
    ${analysis ? renderIssueAnalysis(analysis) : `
    <div style="text-align:center;padding:30px">
      <p style="font-size:13px;color:var(--text-muted);margin-bottom:14px">AI analysis not yet run for this issue.</p>
      <button class="btn-primary" onclick="analyzeSelectedIssue()">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        Run AI Analysis
      </button>
    </div>`}
    <div id="issue-ai-loading" style="display:none;text-align:center;padding:30px">
      <div class="spinner spinner-lg" style="margin:0 auto 12px"></div>
      <p style="font-size:13px;color:var(--text-muted)">Analyzing issue with AI…</p>
    </div>
  </div>

  <!-- Files Tab -->
  <div id="tab-files" style="display:none">
    ${analysis?.filesToModify ? renderSuggestedFiles(analysis.filesToModify) : `
    <div style="text-align:center;padding:30px">
      <p style="font-size:13px;color:var(--text-muted)">Run AI Analysis to get file suggestions.</p>
    </div>`}
  </div>
</div>`;
}

function renderIssueAnalysis(analysis) {
  return `
<div class="ai-panel mb-16">
  <div class="ai-panel-header">
    <div class="ai-badge"><div class="pulse-dot"></div>AI Analysis</div>
    <span class="ai-panel-title">Issue Intelligence</span>
  </div>
  <div class="ai-panel-body">
    <div style="margin-bottom:14px">
      <p class="ai-text">${esc(analysis.explanation || '')}</p>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px">
      ${[
        { label: 'Difficulty', value: analysis.difficulty || 'Unknown', badge: true },
        { label: 'Est. Time', value: analysis.estimatedTime || 'Unknown' },
        { label: 'Good First Issue', value: analysis.isGoodFirstIssue ? 'Yes ✓' : 'No' },
        { label: 'Skills Required', value: (analysis.skillsRequired || []).slice(0,3).join(', ') || 'Unknown' },
      ].map(s => `
        <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-sm);padding:10px">
          <div style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">${s.label}</div>
          <div style="font-size:13px;font-weight:600;color:${s.value==='Easy'?'var(--success)':s.value==='Hard'?'var(--danger)':'var(--text-primary)'}">${esc(s.value)}</div>
        </div>`).join('')}
    </div>
  </div>
</div>

${analysis.investigationSteps?.length ? `
<div style="margin-bottom:16px">
  <h3 style="font-size:13px;font-weight:600;color:var(--text-secondary);margin-bottom:10px">Investigation Steps</h3>
  <div style="display:flex;flex-direction:column;gap:6px">
    ${analysis.investigationSteps.map((step, i) => `
      <div style="display:flex;gap:8px;align-items:flex-start;padding:8px;background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-sm)">
        <span style="background:var(--primary-bg);color:var(--primary);border:1px solid rgba(0,200,150,.3);width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;flex-shrink:0">${i+1}</span>
        <span style="font-size:12px;color:var(--text-secondary)">${esc(step)}</span>
      </div>`).join('')}
  </div>
</div>` : ''}

${analysis.pitfalls?.length ? `
<div style="background:var(--warning-bg);border:1px solid rgba(240,165,0,.2);border-radius:var(--radius-sm);padding:12px;margin-bottom:12px">
  <div style="font-size:11px;font-weight:600;color:var(--warning);margin-bottom:6px">⚠ Potential Pitfalls</div>
  ${analysis.pitfalls.map(p => `<div style="font-size:12px;color:var(--text-secondary);margin-bottom:4px">• ${esc(p)}</div>`).join('')}
</div>` : ''}

${analysis.testingApproach ? `
<div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-sm);padding:12px;margin-bottom:12px">
  <div style="font-size:11px;font-weight:600;color:var(--primary);margin-bottom:6px">🧪 Recommended Testing Approach</div>
  <p style="font-size:12px;color:var(--text-secondary);line-height:1.5">${esc(analysis.testingApproach)}</p>
</div>` : ''}

<div style="margin-top:16px;display:flex;gap:8px">
  <button class="btn-primary" style="font-size:12px;padding:7px 14px" onclick="goToFixPlanner()">
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>
    Generate Fix Plan
  </button>
</div>`;
}

function renderSuggestedFiles(files) {
  if (!files?.length) return '<p style="font-size:12px;color:var(--text-muted)">No file suggestions available.</p>';
  return `
<div style="margin-bottom:10px;font-size:12px;color:var(--text-secondary)">AI-suggested files to look at for this issue:</div>
${files.map(f => `
  <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-sm);padding:10px 12px;margin-bottom:6px">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
      <span style="font-family:var(--font-mono);font-size:12px;color:var(--primary)">${esc(f.path || f)}</span>
      ${f.confidence ? `<span style="font-size:10px;color:var(--text-muted)">${f.confidence}% confidence</span>` : ''}
    </div>
    ${f.reason ? `<p style="font-size:11px;color:var(--text-secondary)">${esc(f.reason)}</p>` : ''}
  </div>`).join('')}`;
}

function filterIssues(issues, filter) {
  return issues.filter(i => {
    if (filter.search && !i.title.toLowerCase().includes(filter.search.toLowerCase())) return false;
    if (filter.label && !i.labels?.some(l => l.name === filter.label)) return false;
    return true;
  });
}

function applyIssueFilter() {
  _issueFilter.search = document.getElementById('issue-search')?.value || '';
  _issueFilter.label = document.getElementById('label-filter')?.value || '';
  const issues = AppState.repoIssues || [];
  const filtered = filterIssues(issues, _issueFilter);
  const container = document.getElementById('issue-list-scroll');
  if (container) {
    container.innerHTML = filtered.length === 0 ?
      '<div class="empty-state" style="padding:30px"><p class="empty-state-subtitle">No matching issues</p></div>' :
      filtered.map(renderIssueListItem).join('');
  }
}

// A plan and PR draft belong to one issue, so drop them when it changes
function setSelectedIssue(issue) {
  if (AppState.selectedIssue?.number !== issue?.number || !issue?.number) {
    AppState.issuePlan = null;
    AppState.prDraft = null;
  }
  AppState.selectedIssue = issue;
}

function selectIssue(number) {
  const issue = (AppState.repoIssues || []).find(i => i.number === number);
  if (!issue) return;
  setSelectedIssue(issue);

  // Update list highlight
  document.querySelectorAll('.issue-card').forEach(c => c.classList.remove('selected'));
  document.getElementById('issue-' + number)?.classList.add('selected');

  // Update detail panel
  const detail = document.getElementById('issue-detail-panel');
  if (detail) { detail.innerHTML = renderIssueDetail(issue); }

  // Navigate workflow
  setWorkflowStep(3);
}

function switchIssueTab(tab, btn) {
  ['description', 'ai-analysis', 'files'].forEach(t => {
    const el = document.getElementById('tab-' + t);
    if (el) el.style.display = t === tab ? '' : 'none';
  });
  document.querySelectorAll('.issue-detail-tabs .tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

async function analyzeSelectedIssue() {
  if (!AppState.selectedIssue) return;
  if (!Keys.hasAny()) { showSettingsModal(); return; }

  const issue = AppState.selectedIssue;
  const loadingEl = document.getElementById('issue-ai-loading');
  const tabEl = document.getElementById('tab-ai-analysis');

  // Switch to AI tab
  switchIssueTab('ai-analysis', document.querySelector('.issue-detail-tabs .tab:nth-child(2)'));

  if (loadingEl) loadingEl.style.display = '';

  try {
    const analysis = await ApiClient.explainIssue(AppState.currentRepo.owner, AppState.currentRepo.repo, issue);
    issue._aiAnalysis = analysis;
    AppState.selectedIssue = issue;

    if (tabEl) {
      if (loadingEl) loadingEl.style.display = 'none';
      tabEl.innerHTML = renderIssueAnalysis(analysis);
    }
    // Update files tab
    const filesTab = document.getElementById('tab-files');
    if (filesTab) filesTab.innerHTML = renderSuggestedFiles(analysis.filesToModify);

    Toast.show('Issue analyzed!', 'success');
    setWorkflowStep(3);
  } catch (err) {
    if (loadingEl) loadingEl.style.display = 'none';
    Toast.show(err.message, 'error');
  }
}

function goToFixPlanner() {
  renderPage('fixer');
}

window.selectIssue = selectIssue;
window.switchIssueTab = switchIssueTab;
window.analyzeSelectedIssue = analyzeSelectedIssue;
window.applyIssueFilter = applyIssueFilter;
window.goToFixPlanner = goToFixPlanner;
