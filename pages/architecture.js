/* ============================================================
   OSS-Guru — Architecture Page (File Tree + Codebase Map)
   ============================================================ */

function renderArchitecture() {
  if (!AppState.currentRepo) return renderNoRepo('Architecture', 'Analyze a repository to explore its architecture.');

  const { owner, repo } = AppState.currentRepo;
  const tree = AppState.repoTree || [];
  const hierarchy = Ingestion.buildTreeHierarchy(tree);

  return `
<div class="page-header">
  <div>
    <h1 class="page-title">Architecture</h1>
    <p class="page-subtitle">${esc(owner)}/${esc(repo)} — Codebase structure</p>
  </div>
  <div class="page-actions">
    <a href="https://gitdiagram.com/${esc(owner)}/${esc(repo)}" target="_blank" class="btn-secondary">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>
      View on GitDiagram
    </a>
    <a href="https://deepwiki.com/${esc(owner)}/${esc(repo)}" target="_blank" class="btn-secondary">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/><path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/></svg>
      View on DeepWiki
    </a>
  </div>
</div>
<div class="page-body">
  <div class="arch-layout">
    <!-- Codebase Node Graph -->
    <div>
      <div class="arch-map-panel">
        <div class="arch-map-header">
          <span style="font-size:13px;font-weight:600;color:var(--text-primary)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:6px;vertical-align:middle"><circle cx="12" cy="12" r="3"/><circle cx="3" cy="3" r="2"/><circle cx="21" cy="3" r="2"/><circle cx="21" cy="21" r="2"/><circle cx="3" cy="21" r="2"/><line x1="3" y1="5" x2="10.5" y2="10.5"/><line x1="14" y1="10.5" x2="21" y2="5"/><line x1="3" y1="19" x2="10.5" y2="13.5"/><line x1="14" y1="13.5" x2="21" y2="19"/></svg>
            Codebase Map (Local Diagram / GitDiagram.com)
          </span>
          <div style="display:flex;gap:6px;align-items:center">
            ${AppState.mermaidDiagram ? `
              <button class="btn-ghost" style="font-size:11px;padding:4px 8px;border:1px solid var(--border)" onclick="copyMermaidCode()">Copy Code</button>
              <button class="btn-ghost" style="font-size:11px;padding:4px 8px;border:1px solid var(--border)" onclick="runLocalDiagramGeneration()">Regenerate</button>
            ` : ''}
            <button class="btn-ghost" style="font-size:11px;padding:4px 8px;border:1px solid var(--border);color:var(--warning)" onclick="loadGitDiagramIframe()">Load GitDiagram Iframe (Fallback)</button>
          </div>
        </div>
        <div class="arch-map-body" id="diagram-canvas-container" style="background:#0d1424;min-height:400px;display:flex;flex-direction:column;justify-content:center;position:relative;padding:0">
          ${AppState.mermaidDiagram ? `
            <div id="local-mermaid-container" style="padding:20px;overflow:auto;max-height:550px;background:#0d1424;display:flex;flex-direction:column;align-items:center;width:100%"></div>
            ${AppState.mermaidExplanation ? `
              <div style="border-top:1px solid var(--border);padding:16px;background:var(--bg-card);font-size:12px;line-height:1.6;color:var(--text-secondary)">
                <div style="font-weight:600;color:var(--text-primary);margin-bottom:6px">Architecture Summary:</div>
                <div style="white-space:pre-wrap">${esc(AppState.mermaidExplanation)}</div>
              </div>
            ` : ''}
          ` : AppState.gitDiagramIframeActive ? `
            <div style="display:flex;flex-direction:column;height:450px;width:100%">
              <iframe src="https://gitdiagram.com/${esc(owner)}/${esc(repo)}" style="width:100%;flex:1;border:none;background:#0d1424;border-radius:var(--radius-sm)"></iframe>
              <div style="padding:10px;background:var(--bg-card);border-top:1px solid var(--border);font-size:11px;color:var(--text-secondary);display:flex;justify-content:space-between;align-items:center">
                <span>⚠️ Note: If this iframe is blank (due to browser CSP frame protections), click <strong>"View on GitDiagram"</strong> at the top right to open it in a new tab.</span>
                <button class="btn-ghost" style="padding:4px 8px;font-size:10px;border:1px solid var(--border);color:var(--text-primary)" onclick="switchToLocalGenerationMode()">Switch to Local Mode</button>
              </div>
            </div>
          ` : `
            <div style="text-align:center;padding:40px 20px" id="diagram-generation-empty">
              <div style="width:52px;height:52px;background:var(--primary-bg);border:2px solid var(--primary);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;color:var(--primary)">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v20M2 12h20"/></svg>
              </div>
              <h2 style="font-size:15px;font-weight:700;color:var(--text-primary);margin-bottom:6px">Generate Local Architecture Diagram</h2>
              <p style="font-size:12px;color:var(--text-muted);margin-bottom:20px;max-width:380px;margin-left:auto;margin-right:auto">Generate an opinionated, interactive system design flowchart using the local GitDiagram repository server.</p>
              <div style="display:flex;gap:10px;justify-content:center">
                <button class="btn-primary" onclick="runLocalDiagramGeneration()">Generate via Local Server</button>
                <button class="btn-secondary" onclick="loadGitDiagramIframe()">Load GitDiagram.com Iframe</button>
              </div>
            </div>
            
            <div id="diagram-generation-loading" style="display:none;text-align:center;padding:40px 20px">
              <div class="spinner spinner-lg" style="margin:0 auto 14px"></div>
              <h3 style="font-size:14px;font-weight:600;color:var(--text-primary);margin-bottom:6px" id="diagram-loading-title">Generating via Local Server...</h3>
              <p style="font-size:11px;color:var(--text-muted)" id="diagram-loading-subtitle">Attempting to connect to local GitDiagram backend...</p>
            </div>
          `}
        </div>
      </div>

      <!-- External tools callout -->
      <div style="margin-top:14px;background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-md);padding:16px">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <span style="font-size:12px;font-weight:600;color:var(--primary)">Enhanced Architecture Views (DeepWiki)</span>
        </div>
        <div style="width:100%;height:450px;border-radius:var(--radius-sm);overflow:hidden;border:1px solid var(--border)">
          <iframe src="https://deepwiki.com/${esc(owner)}/${esc(repo)}" style="width:100%;height:100%;border:none;background:#0d1424"></iframe>
        </div>
      </div>

    </div>

    <!-- File Browser -->
    <div class="file-browser-panel">
      <div class="file-browser-header">
        <div style="display:flex;align-items:center;gap:6px">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 2h9a2 2 0 012 2z"/></svg>
          File Browser
        </div>
        <span style="font-size:10px;color:var(--text-muted)">${tree.filter(t => t.type === 'blob').length} files</span>
      </div>
      <div class="file-browser-body" id="file-browser-content">
        ${Ingestion.renderTreeHTML(hierarchy, 0, 4)}
      </div>
    </div>
  </div>

  <!-- Stats Row -->
  <div class="stats-grid mt-20" style="grid-template-columns:repeat(4,1fr)">
    ${[
      { label: 'Total Files', value: tree.filter(t => t.type === 'blob').length },
      { label: 'Directories', value: tree.filter(t => t.type === 'tree').length },
      { label: 'Source Files', value: tree.filter(t => t.type === 'blob' && /\.(js|ts|py|go|java|rb|php|rs|cpp|c)$/i.test(t.path) && !t.path.includes('node_modules')).length },
      { label: 'Config Files', value: Object.keys(Ingestion.extractDependencies(tree)).length },
    ].map(s => `
      <div class="stat-card" style="text-align:center">
        <span class="stat-label">${s.label}</span>
        <span class="stat-value" style="font-size:22px">${s.value}</span>
      </div>`).join('')}
  </div>
</div>`;
}

function runLocalDiagramGeneration() {
  const emptyEl = document.getElementById('diagram-generation-empty');
  const loadingEl = document.getElementById('diagram-generation-loading');
  const subtitleEl = document.getElementById('diagram-loading-subtitle');
  if (emptyEl) emptyEl.style.display = 'none';
  if (loadingEl) loadingEl.style.display = '';

  const { owner, repo } = AppState.currentRepo;
  
  if (subtitleEl) subtitleEl.textContent = 'Checking local GitDiagram backend...';

  Analysis.generateDiagram(owner, repo, AppState.repoTree || [], AppState.repoReadme, (progress) => {
    if (subtitleEl) {
      let uiMsg = progress.message;
      if (progress.status === 'explanation') uiMsg = 'Analyzing repository structure...';
      else if (progress.status === 'graph') uiMsg = 'Planning codebase diagram graph...';
      else if (progress.status === 'graph_validating') uiMsg = 'Validating graph structure...';
      else if (progress.status === 'diagram_compiling') uiMsg = 'Compiling Mermaid flowchart...';
      subtitleEl.textContent = uiMsg || progress.message || 'Generating...';
    }
  })
    .then(result => {
      AppState.mermaidDiagram = result.compiled;
      AppState.mermaidExplanation = result.explanation;
      AppState.gitDiagramIframeActive = false;
      renderPage('architecture');
    })
    .catch(err => {
      console.warn("Local diagram generation failed, falling back to iframe:", err);
      Toast.show('Local GitDiagram server offline. Loading iframe fallback.', 'warning');
      loadGitDiagramIframe();
    });
}

function loadGitDiagramIframe() {
  AppState.gitDiagramIframeActive = true;
  AppState.mermaidDiagram = null;
  renderPage('architecture');
}

function switchToLocalGenerationMode() {
  AppState.gitDiagramIframeActive = false;
  AppState.mermaidDiagram = null;
  renderPage('architecture');
}

function copyMermaidCode() {
  if (AppState.mermaidDiagram) {
    copyToClipboard(AppState.mermaidDiagram, 'Mermaid Code');
  }
}

// Post-render hook for rendering mermaid diagram
EventBus.on('page:rendered', (page) => {
  if (page === 'architecture') {
    if (AppState.mermaidDiagram) {
      const container = document.getElementById('local-mermaid-container');
      if (container) {
        container.innerHTML = '<div id="mermaid-render-target" style="width:100%;display:flex;justify-content:center">Rendering diagram...</div>';
        if (window.mermaid) {
          try {
            window.mermaid.initialize({
              startOnLoad: false,
              theme: 'dark',
              securityLevel: 'loose',
              themeVariables: {
                background: '#0d1424',
                primaryColor: '#1e293b',
                primaryTextColor: '#cbd5e1',
                lineColor: '#475569'
              }
            });
            window.mermaid.render('mermaid-svg-render', AppState.mermaidDiagram).then(({ svg }) => {
              const target = document.getElementById('mermaid-render-target');
              if (target) target.innerHTML = svg;
            }).catch(err => {
              console.error('Mermaid render error:', err);
              const target = document.getElementById('mermaid-render-target');
              if (target) target.innerHTML = `<div style="color:var(--danger);font-size:12px;padding:10px">Failed to render flowchart: ${esc(err.message || err)}</div>`;
            });
          } catch (e) {
            console.error('Mermaid init error:', e);
          }
        } else {
          const target = document.getElementById('mermaid-render-target');
          if (target) target.innerHTML = '<div style="color:var(--danger)">Mermaid library not loaded</div>';
        }
      }
    }
  }
});

window.switchToLocalGenerationMode = switchToLocalGenerationMode;
window.runLocalDiagramGeneration = runLocalDiagramGeneration;
window.loadGitDiagramIframe = loadGitDiagramIframe;
window.copyMermaidCode = copyMermaidCode;
window.renderArchitecture = renderArchitecture;
