/* ============================================================
   OSS-Guru — Dashboard Page
   ============================================================ */

function renderDashboard() {
  const recent = RecentRepos.get();
  const hasRepo = !!AppState.currentRepo;
  const findings = AppState.findings;

  let totalFindings = 0, goodFirstCount = 0;
  if (findings?.summary) totalFindings = findings.summary.totalFindings || 0;
  if (AppState.repoIssues) {
    goodFirstCount = AppState.repoIssues.filter(i =>
      i.labels?.some(l => /good.first|beginner|starter|easy/i.test(l.name))
    ).length;
  }

  return `
<div class="page-header">
  <div>
    <h1 class="page-title">Dashboard</h1>
    <p class="page-subtitle">AI-powered open source contribution assistant</p>
  </div>
  <div class="page-actions">
    <button class="btn-primary" id="new-analysis-btn" onclick="showAnalyzerInput()">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      New Analysis
    </button>
  </div>
</div>

<!-- Workflow overview -->
<div style="padding:0 28px 0">
  <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-md);padding:16px 20px;margin-bottom:20px">
    <p style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:10px;font-weight:600">How Project-Atlas Works</p>
    <div style="display:flex;gap:0;align-items:center;flex-wrap:wrap;gap:4px">
      ${['1. Enter GitHub URL','2. Explore Codebase','3. Find Issues','4. Plan & Implement','5. Draft PR'].map((s, i) => `
        <div style="display:flex;align-items:center;gap:4px">
          <span style="background:var(--primary-bg);border:1px solid rgba(0,200,150,.2);border-radius:4px;padding:4px 10px;font-size:11px;color:var(--primary);font-weight:600">${s}</span>
          ${i < 4 ? '<span style="color:var(--text-muted);font-size:12px;padding:0 2px">→</span>' : ''}
        </div>`).join('')}
    </div>
  </div>
</div>

<div class="page-body" style="padding-top:4px">
  <!-- Stats -->
  <div class="stats-grid mb-20">
    <div class="stat-card">
      <span class="stat-label">Repos Analyzed</span>
      <span class="stat-value">${recent.length}</span>
      <div class="stat-sub">This session</div>
      <div class="stat-chart"><canvas id="spark-repos" width="120" height="30" class="sparkline-canvas"></canvas></div>
    </div>
    <div class="stat-card">
      <span class="stat-label">Open Issues Found</span>
      <span class="stat-value">${AppState.repoIssues.length || 0}</span>
      <div class="stat-sub">
        ${goodFirstCount > 0 ? `<span class="badge badge-low">${goodFirstCount} Good First Issue</span>` : 'In current repo'}
      </div>
      <div class="stat-chart"><canvas id="spark-issues" width="120" height="30" class="sparkline-canvas"></canvas></div>
    </div>
    <div class="stat-card">
      <span class="stat-label">AI Findings</span>
      <span class="stat-value">${totalFindings}</span>
      <div class="stat-sub">Potential issues detected</div>
      <div class="stat-chart"><canvas id="spark-findings" width="120" height="30" class="sparkline-canvas"></canvas></div>
    </div>
  </div>

  <!-- New Analysis Input (shown when no recent repos or user wants new one) -->
  ${!hasRepo || recent.length === 0 ? `
  <div style="background:var(--bg-card);border:1px solid var(--border-bright);border-radius:var(--radius-md);padding:28px;margin-bottom:20px;text-align:center" id="getting-started-card">
    <div style="width:52px;height:52px;background:var(--primary-bg);border:2px solid var(--primary);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;color:var(--primary)">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
    </div>
    <h2 style="font-size:16px;font-weight:700;color:var(--text-primary);margin-bottom:6px">Analyze Your First Repository</h2>
    <p style="font-size:13px;color:var(--text-muted);margin-bottom:20px;max-width:380px;margin-left:auto;margin-right:auto">Paste any public GitHub URL to discover contribution opportunities, find issues, and generate implementation plans.</p>
    <div class="repo-input-bar" style="max-width:520px;margin:0 auto 14px;border-color:var(--primary)">
      <svg class="repo-input-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22"/></svg>
      <input type="url" id="dashboard-repo-url" class="repo-url-input" placeholder="https://github.com/owner/repository" />
      <button class="btn-primary" onclick="startAnalysisFromDashboard()" style="flex-shrink:0">Analyze</button>
    </div>
    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
      ${['fossasia/visdom','facebook/react','microsoft/vscode','torvalds/linux'].map(r =>
        `<button onclick="document.getElementById('dashboard-repo-url').value='https://github.com/${r}'" 
          style="font-size:11px;color:var(--text-muted);background:var(--bg-surface);border:1px solid var(--border);padding:4px 10px;border-radius:20px;cursor:pointer;transition:all .2s"
          onmouseover="this.style.borderColor='var(--primary)';this.style.color='var(--primary)'"
          onmouseout="this.style.borderColor='var(--border)';this.style.color='var(--text-muted)'">${r}</button>`
      ).join('')}
    </div>
  </div>` : ''}

  <div class="grid-2" style="gap:16px">
    <!-- Recent Repositories -->
    <div>
      <div class="section-header">
        <span class="section-title">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          Recent Repositories
        </span>
        ${recent.length > 0 ? `<button class="btn-ghost" onclick="RecentRepos.clear();renderPage('dashboard')">Clear</button>` : ''}
      </div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${recent.length === 0 ? `
          <div class="empty-state" style="padding:30px">
            <div class="empty-state-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></div>
            <p class="empty-state-title">No recent repos</p>
            <p class="empty-state-subtitle">Analyze a repository to see it here</p>
          </div>` :
          recent.map(r => `
            <div class="repo-row" onclick="loadAndNavigate('${r.owner}', '${r.repo}')">
              <div class="repo-row-left">
                <svg class="repo-row-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22"/></svg>
                <div>
                  <div class="repo-row-name">${esc(r.owner)}/${esc(r.repo)}</div>
                  <div class="repo-row-time">Analyzed ${Format.date(r.timestamp)}</div>
                </div>
              </div>
              <div style="display:flex;gap:6px;align-items:center">
                ${r.stars ? `<span class="repo-row-badge">★ ${Format.number(r.stars)}</span>` : ''}
                ${r.language ? `<span class="repo-row-badge">${esc(r.language)}</span>` : ''}
              </div>
            </div>`).join('')}
      </div>
    </div>

    <!-- Activity Stream -->
    <div>
      <div class="section-header">
        <span class="section-title">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          Activity Stream
        </span>
      </div>
      <div class="card">
        <div class="card-body">
          <div class="activity-list" id="activity-list">
            ${generateActivityStream(recent)}
          </div>
        </div>
      </div>

      <!-- Contribution tips -->
      <div style="margin-top:14px;background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-md);padding:16px">
        <p style="font-size:12px;font-weight:600;color:var(--primary);margin-bottom:10px;display:flex;align-items:center;gap:6px">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
          Contribution Tips
        </p>
        ${[
          'Start with "good first issue" labeled issues',
          'Read CONTRIBUTING.md before opening a PR',
          'Reference the issue number in your PR title',
          'Write tests for any code you change',
          'Keep PRs small and focused on one thing'
        ].map((tip, i) => `
          <div style="display:flex;gap:8px;margin-bottom:7px;align-items:flex-start">
            <span style="color:var(--primary);font-size:10px;font-weight:700;min-width:16px;margin-top:2px">${i+1}.</span>
            <span style="font-size:12px;color:var(--text-secondary)">${tip}</span>
          </div>`).join('')}
      </div>
    </div>
  </div>
</div>`;
}

function generateActivityStream(recent) {
  if (recent.length === 0) {
    return `<div class="empty-state" style="padding:20px">
      <p class="empty-state-subtitle">No activity yet. Analyze a repository to get started.</p>
    </div>`;
  }
  const items = recent.slice(0, 5).map(r => ({
    text: `Repository <strong>${r.owner}/${r.repo}</strong> analyzed`,
    time: Format.date(r.timestamp),
    type: 'success'
  }));
  return items.map(item => `
    <div class="activity-item">
      <div class="activity-dot ${item.type}"></div>
      <div class="activity-content">
        <div class="activity-text">${item.text}</div>
        <div class="activity-time">${item.time}</div>
      </div>
    </div>`).join('');
}

function startAnalysisFromDashboard() {
  const url = document.getElementById('dashboard-repo-url')?.value?.trim();
  if (!url) { Toast.show('Please enter a GitHub URL', 'warning'); return; }
  const parsed = Format.parseGitHubUrl(url);
  if (!parsed) { Toast.show('Invalid GitHub URL. Example: https://github.com/owner/repo', 'error'); return; }
  startAnalysis(parsed.owner, parsed.repo);
}

function showAnalyzerInput() {
  renderPage('overview');
}

function loadAndNavigate(owner, repo) {
  if (AppState.currentRepo?.owner === owner && AppState.currentRepo?.repo === repo) {
    renderPage('overview');
    return;
  }
  startAnalysis(owner, repo);
}

window.startAnalysisFromDashboard = startAnalysisFromDashboard;
window.showAnalyzerInput = showAnalyzerInput;
window.loadAndNavigate = loadAndNavigate;
