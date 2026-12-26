/* ============================================================
   Project-Atlas — PR Generator Page
   ============================================================ */

function renderPRGenerator() {
  if (!AppState.currentRepo) return renderNoRepo('PR Generator', 'Select an issue and generate a fix plan first.');

  const issue = AppState.selectedIssue;
  const plan = AppState.issuePlan;
  const draft = AppState.prDraft;

  if (!issue || !plan) {
    return `
<div class="page-header">
  <div><h1 class="page-title">PR Generator</h1><p class="page-subtitle">AI-generated Pull Request description</p></div>
</div>
<div class="page-body">
  <div class="empty-state">
    <div class="empty-state-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 012 2v7"/><line x1="6" y1="9" x2="6" y2="21"/></svg></div>
    <p class="empty-state-title">No fix plan found</p>
    <p class="empty-state-subtitle">You must select an issue and generate a fix plan in the Fix Planner before drafting a PR.</p>
    <button class="btn-primary" style="margin-top:12px" onclick="renderPage('issues')">Browse Issues</button>
  </div>
</div>`;
  }

  const { owner, repo } = AppState.currentRepo;

  return `
<div class="page-header">
  <div>
    <h1 class="page-title">PR Generator</h1>
    <p class="page-subtitle">${issue.number ? `Issue #${issue.number}: ` : 'Finding: '}${esc(Format.truncate(issue.title, 60))}</p>
  </div>
  <div class="page-actions">
    <button class="btn-secondary" onclick="renderPage('fixer')">← Back to Plan</button>
  </div>
</div>
<div class="page-body">
  <!-- Issue context badge -->
  <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px 18px;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between">
    <div style="display:flex;align-items:center;gap:10px">
      <svg style="color:var(--primary)" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 012 2v7"/><line x1="6" y1="9" x2="6" y2="21"/></svg>
      <span style="font-size:13px;font-weight:600;color:var(--text-primary)">Drafting PR for: <strong>${issue.number ? `Issue #${issue.number}` : esc(issue.title)}</strong></span>
    </div>
    <span style="font-size:11px;color:var(--text-muted)">Steps: Plan generated ✓</span>
  </div>

  ${draft ? renderPRDraftView(draft, owner, repo) : renderPRDraftEmpty(issue)}

  <!-- Loading State -->
  <div id="pr-loading" style="display:none">
    <div class="analysis-progress" style="max-width:500px;margin:0 auto">
      <div class="analysis-progress-icon">
        <div class="spinner spinner-lg"></div>
      </div>
      <p style="font-size:14px;font-weight:600;color:var(--text-primary);margin-bottom:6px">Drafting Pull Request…</p>
      <p style="font-size:12px;color:var(--text-muted)">AI is composing a professional pull request title, description body, branch name, and commit message based on your implementation plan.</p>
    </div>
  </div>
</div>`;
}

function renderPRDraftEmpty(issue) {
  return `
<div style="text-align:center;padding:40px 20px" id="pr-empty">
  <div style="width:56px;height:56px;background:var(--primary-bg);border:2px solid var(--primary);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 16px;color:var(--primary)">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 012 2v7"/><line x1="6" y1="9" x2="6" y2="21"/></svg>
  </div>
  <h2 style="font-size:16px;font-weight:700;color:var(--text-primary);margin-bottom:8px">Draft Pull Request Description</h2>
  <p style="font-size:13px;color:var(--text-muted);margin-bottom:20px;max-width:420px;margin-left:auto;margin-right:auto">
    The AI will analyze your fix plan and generate a professional Pull Request title, description body (markdown), branch name, and commit message.
  </p>
  <button class="btn-primary" onclick="generatePRDraft()" style="font-size:14px;padding:12px 24px">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
    Draft Pull Request
  </button>
</div>`;
}

function renderPRDraftView(draft, owner, repo) {
  const defaultBranch = AppState.repoData?.default_branch || 'main';
  const branchName = draft.branchName || `fix/issue-${AppState.selectedIssue?.number}`;
  // The branch lives on the contributor's fork, so GitHub needs their username
  const user = Store.get('github_user', '');
  const compareUrl = `https://github.com/${owner}/${repo}/compare/${defaultBranch}...${user ? `${user}:` : ''}${branchName}?expand=1&title=${encodeURIComponent(draft.title)}&body=${encodeURIComponent(draft.body)}`;

  return `
<div class="grid-2" style="gap:20px;grid-template-columns:1.2fr 0.8fr">
  <!-- PR Main Edit Card -->
  <div>
    <div class="section-header">
      <span class="section-title">PR Content</span>
      <button class="btn-ghost" onclick="generatePRDraft()" style="font-size:11px">Regenerate</button>
    </div>
    <div class="pr-draft">
      <div class="pr-draft-header">
        <span style="font-size:11px;color:var(--text-muted);font-weight:600;text-transform:uppercase">PR Title</span>
        <input type="text" class="pr-title-input" id="pr-title-input" value="${esc(draft.title)}" oninput="updateDraftTitle(this.value)" />
        <button class="copy-btn" onclick="copyToClipboard(document.getElementById('pr-title-input').value, 'PR Title')">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg> Copy
        </button>
      </div>
      <div style="border-bottom:1px solid var(--border);padding:10px 18px;background:var(--bg-surface);display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:11px;color:var(--text-muted);font-weight:600;text-transform:uppercase">PR Body (Markdown)</span>
        <button class="copy-btn" onclick="copyToClipboard(document.getElementById('pr-body-input').value, 'PR Body')">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg> Copy Description
        </button>
      </div>
      <textarea class="pr-body" id="pr-body-input" oninput="updateDraftBody(this.value)">${esc(draft.body)}</textarea>
    </div>
  </div>

  <!-- Sidebar helpers: commands & guidelines -->
  <div>
    <div class="section-header"><span class="section-title">Git Implementation</span></div>
    <div class="card mb-16">
      <div class="card-body" style="display:flex;flex-direction:column;gap:12px">
        <div>
          <div style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px">1. Create Branch</div>
          <div class="code-block" style="font-size:11px;padding:6px 10px;display:flex;justify-content:space-between;align-items:center">
            <span style="word-break:break-all">git checkout -b ${esc(branchName)}</span>
            <svg onclick="copyToClipboard('git checkout -b ${branchName}', 'Branch Command')" style="cursor:pointer;opacity:0.6;flex-shrink:0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
          </div>
        </div>
        <div>
          <div style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px">2. Suggested Commit Message</div>
          <div class="code-block" style="font-size:11px;padding:6px 10px;display:flex;justify-content:space-between;align-items:center">
            <span style="word-break:break-all">${esc(draft.commitMessage || `fix: resolve issue #${AppState.selectedIssue?.number}`)}</span>
            <svg onclick="copyToClipboard('${esc(draft.commitMessage || `fix: resolve issue #${AppState.selectedIssue?.number}`)}', 'Commit Message')" style="cursor:pointer;opacity:0.6;flex-shrink:0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
          </div>
        </div>
        <div>
          <div style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px">3. Push Changes</div>
          <div class="code-block" style="font-size:11px;padding:6px 10px;display:flex;justify-content:space-between;align-items:center">
            <span style="word-break:break-all">git push origin ${esc(branchName)}</span>
            <svg onclick="copyToClipboard('git push origin ${branchName}', 'Push Command')" style="cursor:pointer;opacity:0.6;flex-shrink:0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
          </div>
        </div>
      </div>
    </div>

    <!-- Submit PR Actions -->
    <div class="card mb-16" style="border-color:var(--primary-dim)">
      <div class="card-body">
        <h3 style="font-size:13px;font-weight:600;color:var(--text-primary);margin-bottom:6px">Ready to Submit?</h3>
        <p style="font-size:12px;color:var(--text-secondary);margin-bottom:12px">Create your branch, apply your changes, push them to your fork, and then use the button below to pre-populate the GitHub PR form.</p>
        <input type="text" class="pr-title-input" style="width:100%;margin-bottom:10px;border:1px solid var(--border);border-radius:var(--radius-sm);padding:7px 10px" placeholder="Your GitHub username (owner of the fork)" value="${esc(user)}" onchange="Store.set('github_user', this.value.trim().replace(/[^A-Za-z0-9-]/g, '')); renderPage('prgenerator')" />
        <a href="${esc(compareUrl)}" target="_blank" class="btn-primary" style="width:100%;justify-content:center;box-shadow:0 4px 12px rgba(0,200,150,.15)">
          Open PR on GitHub ↗
        </a>
      </div>
    </div>
  </div>
</div>`;
}

async function generatePRDraft() {
  if (!AppState.currentRepo || !AppState.selectedIssue || !AppState.issuePlan) return;

  const emptyEl = document.getElementById('pr-empty');
  const loadingEl = document.getElementById('pr-loading');
  if (emptyEl) emptyEl.style.display = 'none';
  if (loadingEl) loadingEl.style.display = '';

  try {
    const { owner, repo } = AppState.currentRepo;
    const issue = AppState.selectedIssue;
    const plan = AppState.issuePlan;

    Toast.show('Drafting the pull request...', 'info');
    const draft = await ApiClient.generatePR(owner, repo, plan, issue);
    AppState.prDraft = draft;

    Toast.show('PR Draft generated!', 'success');
    renderPage('prgenerator');
  } catch (err) {
    Toast.show(`Backend PR generator failed: ${err.message}`, 'error');
    if (loadingEl) loadingEl.style.display = 'none';
    const emptyEl2 = document.getElementById('pr-empty');
    if (emptyEl2) emptyEl2.style.display = '';
  }
}

function updateDraftTitle(val) {
  if (AppState.prDraft) AppState.prDraft.title = val;
}

function updateDraftBody(val) {
  if (AppState.prDraft) AppState.prDraft.body = val;
}

window.generatePRDraft = generatePRDraft;
window.updateDraftTitle = updateDraftTitle;
window.updateDraftBody = updateDraftBody;
window.renderPRGenerator = renderPRGenerator;
