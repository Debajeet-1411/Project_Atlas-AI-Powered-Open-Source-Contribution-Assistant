/* ============================================================
   Project-Atlas — Repository Overview Page
   ============================================================ */

function renderOverview() {
  const hasRepo = !!AppState.currentRepo;
  const data = AppState.repoData;
  const stats = hasRepo ? Ingestion.buildRepoSummary(AppState.currentRepo.owner, AppState.currentRepo.repo).stats : null;

  if (!hasRepo) {
    return renderAnalyzerInput();
  }

  const { owner, repo } = AppState.currentRepo;
  const langs = AppState.repoLanguages || {};
  const totalLangBytes = Object.values(langs).reduce((a, b) => a + b, 0) || 1;
  const langEntries = Object.entries(langs).sort((a, b) => b[1] - a[1]);
  const contributors = AppState.repoContributors || [];

  const entryPoints = Ingestion.detectEntryPoints(AppState.repoTree || []);
  const depFiles = Ingestion.extractDependencies(AppState.repoTree || []);

  return `
<div class="page-header">
  <div>
    <h1 class="page-title">Repository Overview</h1>
    <p class="page-subtitle">${esc(owner)}/${esc(repo)}</p>
  </div>
  <div class="page-actions">
    <a href="https://github.com/${esc(owner)}/${esc(repo)}" target="_blank" class="btn-secondary">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22"/></svg>
      View on GitHub
    </a>
    <button class="btn-primary" onclick="showAnalyzerInput()">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      New Analysis
    </button>
  </div>
</div>

<!-- Analyzer input for switching repos -->
<div style="padding:0 28px 16px">
  <div class="repo-input-bar">
    <svg class="repo-input-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22"/></svg>
    <input type="url" id="overview-repo-url" class="repo-url-input" 
      placeholder="Enter another GitHub URL to analyze…" 
      value="https://github.com/${esc(owner)}/${esc(repo)}"
      onkeydown="if(event.key==='Enter') startAnalysisFromOverview()" />
    <button class="btn-primary" onclick="startAnalysisFromOverview()">Analyze</button>
  </div>
</div>

<div class="page-body" style="padding-top:0">
  <div class="grid-2 mb-20" style="grid-template-columns:1fr 1fr">
    <!-- Repo Card -->
    <div class="repo-overview-card">
      <div class="repo-name">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22"/></svg>
        ${esc(owner)}/${esc(repo)}
      </div>
      <p class="repo-description">${esc(data?.description || 'No description provided.')}</p>
      ${data?.topics?.length ? `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:10px">
        ${data.topics.slice(0,8).map(t => `<span style="background:var(--info-bg);color:var(--info);border:1px solid rgba(59,158,222,.2);padding:2px 8px;border-radius:20px;font-size:10px;font-weight:600">${esc(t)}</span>`).join('')}
      </div>` : ''}
      <div class="repo-stats-row">
        <div class="repo-stat-item"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg><strong>${Format.number(data?.stargazers_count || 0)}</strong> stars</div>
        <div class="repo-stat-item"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 01-9 9"/></svg><strong>${Format.number(data?.forks_count || 0)}</strong> forks</div>
        <div class="repo-stat-item"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg><strong>${Format.number(data?.subscribers_count || 0)}</strong> watching</div>
        <div class="repo-stat-item"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/></svg><strong>${Format.date(data?.pushed_at || data?.updated_at)}</strong></div>
      </div>
      ${langEntries.length > 0 ? `
      <div class="language-bar">
        <div class="language-bar-label">Language Breakdown</div>
        <div class="language-bar-track">
          ${langEntries.slice(0,8).map(([l, b]) => `<div class="language-bar-segment" style="width:${Math.round(b/totalLangBytes*100)}%;background:${langColor(l)}" title="${l}: ${Math.round(b/totalLangBytes*100)}%"></div>`).join('')}
        </div>
        <div class="language-legend">
          ${langEntries.slice(0,6).map(([l, b]) => `<div class="language-dot"><div class="lang-color" style="background:${langColor(l)}"></div>${esc(l)} ${Math.round(b/totalLangBytes*100)}%</div>`).join('')}
        </div>
      </div>` : ''}
    </div>

    <!-- Quick Stats -->
    <div style="display:flex;flex-direction:column;gap:12px">
      <div class="card">
        <div class="card-header"><span class="card-title">Repository Health</span></div>
        <div class="card-body" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          ${[
            { label: 'Open Issues', value: AppState.repoIssues.length, icon: '🐛' },
            { label: 'Source Files', value: stats?.sourceFiles || 0, icon: '📄' },
            { label: 'Test Files', value: stats?.testFiles || 0, icon: '🧪' },
            { label: 'Repo Size', value: Format.bytes((data?.size || 0) * 1024), icon: '📦' },
          ].map(s => `
            <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-sm);padding:12px">
              <div style="font-size:18px;margin-bottom:4px">${s.icon}</div>
              <div style="font-size:18px;font-weight:700;color:var(--text-primary)">${s.value}</div>
              <div style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em">${s.label}</div>
            </div>`).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><span class="card-title">Key Information</span></div>
        <div class="card-body">
          ${[
            ['License', data?.license?.name || 'Not specified'],
            ['Default Branch', data?.default_branch || 'main'],
            ['Created', data?.created_at ? new Date(data.created_at).toLocaleDateString() : 'Unknown'],
            ['Homepage', data?.homepage ? `<a href="${esc(data.homepage)}" target="_blank" style="color:var(--primary)">${esc(data.homepage.slice(0,30))}…</a>` : 'None'],
          ].map(([k,v]) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border)">
              <span style="font-size:12px;color:var(--text-muted)">${k}</span>
              <span style="font-size:12px;color:var(--text-secondary);font-weight:500">${v}</span>
            </div>`).join('')}
        </div>
      </div>
    </div>
  </div>

  <!-- Dependencies + Entry Points + Contributors -->
  <div class="grid-2 mb-20">
    <div>
      <div class="section-header"><span class="section-title">Entry Points</span></div>
      <div class="card">
        <div class="card-body">
          ${entryPoints.length === 0 ? '<p style="font-size:12px;color:var(--text-muted)">No standard entry points detected</p>' :
            entryPoints.map(p => `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border)">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/></svg>
              <span style="font-family:var(--font-mono);font-size:12px;color:var(--text-secondary)">${esc(p)}</span>
            </div>`).join('')}
        </div>
      </div>

      <div class="section-header mt-16"><span class="section-title">Dependency Files</span></div>
      <div class="card">
        <div class="card-body">
          ${Object.keys(depFiles).length === 0 ? '<p style="font-size:12px;color:var(--text-muted)">No standard dependency files found</p>' :
            Object.entries(depFiles).map(([file, info]) => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--border)">
              <div style="display:flex;align-items:center;gap:7px">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--warning)" stroke-width="2"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/></svg>
                <span style="font-family:var(--font-mono);font-size:12px;color:var(--text-secondary)">${esc(file)}</span>
              </div>
              <span style="font-size:10px;color:var(--text-muted);background:var(--bg-surface);padding:2px 7px;border-radius:20px;border:1px solid var(--border)">${esc(info.manager)}</span>
            </div>`).join('')}
        </div>
      </div>
    </div>

    <div>
      <div class="section-header"><span class="section-title">Top Contributors</span></div>
      <div class="card">
        <div class="card-body">
          ${contributors.length === 0 ? '<p style="font-size:12px;color:var(--text-muted)">Contributors data unavailable</p>' :
            contributors.slice(0,8).map((c, i) => `
            <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border)">
              <span style="font-size:11px;color:var(--text-muted);width:18px;text-align:right;font-weight:600">${i+1}</span>
              <img src="${esc(c.avatar_url)}" alt="${esc(c.login)}" style="width:28px;height:28px;border-radius:50%;border:2px solid var(--border)" onerror="this.style.display='none'"/>
              <div style="flex:1">
                <div style="font-size:12px;font-weight:600;color:var(--text-primary)">${esc(c.login)}</div>
                <div style="font-size:10px;color:var(--text-muted)">${Format.number(c.contributions)} commits</div>
              </div>
              <div class="progress-bar" style="width:80px">
                <div class="progress-fill" style="width:${Math.round(c.contributions/contributors[0]?.contributions*100)}%"></div>
              </div>
            </div>`).join('')}
        </div>
      </div>
    </div>
  </div>

  <!-- README Preview -->
  ${AppState.repoReadme ? `
  <div class="section-header">
    <span class="section-title">README Preview</span>
    <a href="https://github.com/${esc(owner)}/${esc(repo)}#readme" target="_blank" class="btn-ghost">View full</a>
  </div>
  <div class="card">
    <div class="card-body">
      <pre style="font-size:12px;color:var(--text-secondary);white-space:pre-wrap;line-height:1.6;max-height:300px;overflow:hidden;font-family:var(--font-sans)">${esc(AppState.repoReadme.slice(0, 1500))}${AppState.repoReadme.length > 1500 ? '\n…' : ''}</pre>
    </div>
  </div>` : ''}
</div>`;
}

function renderAnalyzerInput() {
  return `
<div class="page-header">
  <div>
    <h1 class="page-title">Repository Analyzer</h1>
    <p class="page-subtitle">Enter a GitHub URL to begin analysis</p>
  </div>
</div>
<div class="page-body">
  <div style="max-width:600px;margin:40px auto;text-align:center">
    <div style="width:64px;height:64px;background:var(--primary-bg);border:2px solid var(--primary);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 20px;color:var(--primary)">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
    </div>
    <h2 style="font-size:20px;font-weight:700;color:var(--text-primary);margin-bottom:8px">Analyze a Repository</h2>
    <p style="font-size:13px;color:var(--text-muted);margin-bottom:24px">Discover contribution opportunities, find issues, and generate implementation plans for any public GitHub repository.</p>
    <div class="repo-input-bar" style="margin:0 0 14px">
      <svg class="repo-input-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22"/></svg>
      <input type="url" id="overview-repo-url" class="repo-url-input" placeholder="https://github.com/owner/repository" onkeydown="if(event.key==='Enter') startAnalysisFromOverview()" />
      <button class="btn-primary" onclick="startAnalysisFromOverview()">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        Analyze
      </button>
    </div>
    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
      <span style="font-size:11px;color:var(--text-muted)">Try:</span>
      ${['fossasia/visdom','microsoft/vscode','facebook/react','rust-lang/rust'].map(r =>
        `<button onclick="document.getElementById('overview-repo-url').value='https://github.com/${r}'" 
          class="btn-ghost" style="font-size:11px;padding:3px 9px;border-radius:20px">${r}</button>`
      ).join('')}
    </div>
  </div>
</div>`;
}

function startAnalysisFromOverview() {
  const url = document.getElementById('overview-repo-url')?.value?.trim();
  if (!url) { Toast.show('Please enter a GitHub URL', 'warning'); return; }
  const parsed = Format.parseGitHubUrl(url);
  if (!parsed) { Toast.show('Invalid GitHub URL', 'error'); return; }
  startAnalysis(parsed.owner, parsed.repo);
}

window.startAnalysisFromOverview = startAnalysisFromOverview;
