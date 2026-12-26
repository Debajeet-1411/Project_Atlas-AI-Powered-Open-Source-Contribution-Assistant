/* ============================================================
   Project-Atlas — Main Application & Router
   ============================================================ */

// ── Routing & Navigation ─────────────────────────────────────
function renderPage(routeName) {
  const container = document.getElementById('page-container');
  if (!container) return;

  // Map routeName to page render functions
  const routes = {
    dashboard: { render: renderDashboard, step: 1 },
    myrepos: { render: renderLibrary, step: 1 },
    overview: { render: renderOverview, step: 2 },
    architecture: { render: renderArchitecture, step: 2 },
    issues: { render: renderIssues, step: 3 },
    opportunities: { render: renderOpportunities, step: 3 },
    findings: { render: renderFindings, step: 3 },
    agentfiles: { render: renderAgentFiles, step: 3 },
    fixer: { render: renderFixer, step: 4 },
    prgenerator: { render: renderPRGenerator, step: 5 },
    report: { render: renderReport, step: 5 }
  };

  const route = routes[routeName] || routes.dashboard;
  
  // Highlight active link in navigation
  document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
    item.classList.remove('active');
    if (item.getAttribute('data-page') === routeName) {
      item.classList.add('active');
    }
  });

  // Call the page renderer
  container.innerHTML = route.render();
  
  // Highlight active step in workflow bar
  setWorkflowStep(route.step);

  // Emit event so page elements (like canvas) can initialize
  EventBus.emit('page:rendered', routeName);
}

// Setting the hash to its current value fires no event, so render directly then
function goTo(page) {
  if (window.location.hash === `#${page}`) renderPage(page);
  else window.location.hash = `#${page}`;
}

function handleRoute() {
  const hash = window.location.hash.slice(1) || 'dashboard';
  renderPage(hash);
}

function setWorkflowStep(stepNum) {
  const steps = document.querySelectorAll('.workflow-bar .workflow-step');
  steps.forEach(step => {
    const s = parseInt(step.dataset.step, 10);
    step.classList.remove('active', 'done');
    if (s === stepNum) {
      step.classList.add('active');
    } else if (s < stepNum) {
      step.classList.add('done');
    }
  });
}

// ── Settings Modal ───────────────────────────────────────────
function showSettingsModal() {
  const modal = document.getElementById('settings-modal');
  if (modal) modal.classList.remove('hidden');
}

function hideSettingsModal() {
  const modal = document.getElementById('settings-modal');
  if (modal) modal.classList.add('hidden');
}

// ── Repository Analysis Lifecycle ────────────────────────────
async function startAnalysis(owner, repo, nextPage = 'overview') {
  if (window._jobUnsub) { window._jobUnsub(); window._jobUnsub = null; }

  // Set active repo immediately for loading state context
  AppState.currentRepo = { owner, repo };

  // Render a gorgeous loading screen with progress steps inside the page container
  const container = document.getElementById('page-container');
  container.innerHTML = `
    <div class="page-body flex-center" style="min-height: 400px;">
      <div class="analysis-progress" style="width: 100%; max-width: 500px;">
        <div class="analysis-progress-icon">
          <div class="spinner spinner-lg"></div>
        </div>
        <h2 style="font-size:16px;font-weight:700;color:var(--text-primary);margin-bottom:6px">Ingesting ${esc(owner)}/${esc(repo)}</h2>
        <p style="font-size:13px;color:var(--text-muted);margin-bottom:20px">Extracting metadata and files for AI planning</p>
        <div class="analysis-steps" id="ingest-steps"></div>
      </div>
    </div>
  `;

  const stepsEl = document.getElementById('ingest-steps');
  const steps = [
    'Fetching repository metadata…',
    'Reading README…',
    'Loading file tree…',
    'Fetching open issues…',
    'Detecting languages…',
    'Loading contributors…',
  ];

  stepsEl.innerHTML = steps.map((s, idx) => `
    <div class="analysis-step pending" id="ingest-step-${idx}">
      <div class="analysis-step-icon"></div>
      <span>${s}</span>
    </div>
  `).join('');

  // Listen to step events emitted by github.js
  const stepListener = ({ step, label }) => {
    for (let i = 0; i < step; i++) {
      const el = document.getElementById(`ingest-step-${i}`);
      if (el) {
        el.className = 'analysis-step done';
        el.querySelector('.analysis-step-icon').innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
      }
    }
    const curEl = document.getElementById(`ingest-step-${step}`);
    if (curEl) {
      curEl.className = 'analysis-step active';
      curEl.querySelector('.analysis-step-icon').innerHTML = `<div class="spinner" style="width:14px;height:14px"></div>`;
    }
  };

  EventBus.on('analysis:step', stepListener);

  try {
    setWorkflowStep(1);

    // Reset findings, issue, plan or PR state from previous repository runs
    AppState.findings = null;
    AppState.selectedIssue = null;
    AppState.issuePlan = null;
    AppState.prDraft = null;
    AppState.virtualFS = {};
    AppState.codeOpportunities = [];
    AppState.mermaidDiagram = null;

    // Run context building
    await GitHub.buildRepoContext(owner, repo);

    // Bring back the last saved report, if there is one
    await loadSavedResults(owner, repo).catch(() => {});

    // Update list of recent repos
    RecentRepos.add(owner, repo, {
      stars: AppState.repoData.stargazers_count,
      language: AppState.repoData.language
    });

    // Update sidebar repo badge
    const indicator = document.getElementById('current-repo-indicator');
    const indicatorName = document.getElementById('current-repo-name');
    if (indicator && indicatorName) {
      indicatorName.textContent = `${owner}/${repo}`;
      indicator.style.display = 'flex';
    }

    Toast.show(`Repository ${owner}/${repo} loaded!`, 'success');
    EventBus.off('analysis:step', stepListener);

    // Navigate to Overview
    goTo(nextPage);
  } catch (err) {
    EventBus.off('analysis:step', stepListener);
    Toast.show(err.message, 'error');
    
    // Clear failed state
    AppState.currentRepo = null;
    goTo('dashboard');
  }
}

// ── Application Initialization ───────────────────────────────
window.addEventListener('hashchange', handleRoute);

window.addEventListener('DOMContentLoaded', async () => {
  await Keys.loadServerStatus();

  // Bind form input values
  const geminiInput = document.getElementById('gemini-key');
  const groqInput = document.getElementById('groq-key');
  const githubInput = document.getElementById('github-token');
  if (geminiInput) geminiInput.value = Keys.getGemini();
  if (groqInput) groqInput.value = Keys.getGroq();
  if (githubInput) githubInput.value = Keys.getGitHub();

  // Save Settings Event
  const saveBtn = document.getElementById('save-keys-btn');
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      const geminiVal = geminiInput?.value?.trim();
      const groqVal = groqInput?.value?.trim();
      const githubVal = githubInput?.value?.trim();
      if (!geminiVal && !groqVal && !Keys._server.gemini && !Keys._server.groq) {
        Toast.show('Add a Groq or a Gemini key. One is enough.', 'warning');
        return;
      }
      Keys.setGemini(geminiVal);
      Keys.setGroq(groqVal);
      if (githubVal !== undefined) Keys.setGitHub(githubVal);
      
      hideSettingsModal();
      Toast.show('API Keys saved!', 'success');
      handleRoute();
    });
  }

  // Sidebar trigger
  const settingsBtn = document.getElementById('settings-btn');
  if (settingsBtn) {
    settingsBtn.addEventListener('click', showSettingsModal);
  }

  // Modal backdrop click
  const modal = document.getElementById('settings-modal');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal && Keys.hasAny()) {
        hideSettingsModal();
      }
    });
  }

  // Initial prompt check
  if (!Keys.hasAny()) {
    showSettingsModal();
  }

  // Initial Route Dispatch
  handleRoute();
});

// Expose globals for onclick handlers
window.startAnalysis = startAnalysis;
window.goTo = goTo;
window.showSettingsModal = showSettingsModal;
window.hideSettingsModal = hideSettingsModal;
window.renderPage = renderPage;
window.setWorkflowStep = setWorkflowStep;
