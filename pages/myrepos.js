/* ============================================================
   Project-Atlas — Repository Library Page
   Repositories already cloned on the server
   ============================================================ */

function renderLibrary() {
  return `
<div class="page-header">
  <div>
    <h1 class="page-title">Repository Library</h1>
    <p class="page-subtitle">Repositories cloned on the server, with their saved reports</p>
  </div>
  <div class="page-actions"><button class="btn-secondary" onclick="loadLibrary()">Refresh</button></div>
</div>
<div class="page-body"><div id="library-list" style="display:flex;flex-direction:column;gap:10px">${skeletonCards(2)}</div></div>`;
}

async function loadLibrary() {
  const list = document.getElementById('library-list');
  if (!list) return;
  try {
    const repos = await ApiClient.getLibrary();
    list.innerHTML = repos.length ? repos.map(renderLibraryRow).join('') : `
      <div class="empty-state">
        <p class="empty-state-title">No repositories yet</p>
        <p class="empty-state-subtitle">Run an AI analysis and the repository will appear here.</p>
        <button class="btn-primary" style="margin-top:12px" onclick="goTo('dashboard')">Go to Dashboard</button>
      </div>`;
  } catch (err) {
    list.innerHTML = `<div class="empty-state"><p class="empty-state-subtitle">${esc(err.message)}</p></div>`;
  }
}

function renderLibraryRow(r) {
  const name = `'${esc(r.owner)}', '${esc(r.repo)}'`;
  const facts = [
    r.sha ? `Commit ${r.sha.slice(0, 7)}` : '',
    r.lastAnalyzed ? `Analyzed ${Format.date(r.lastAnalyzed)}` : 'Not analyzed yet',
    r.findingsCount != null ? `${r.findingsCount} findings` : '',
    r.healthScore != null ? `Score ${r.healthScore}/100` : ''
  ].filter(Boolean);
  return `
  <div class="card"><div class="card-body" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
    <div>
      <div style="font-size:14px;font-weight:600;color:var(--text-primary)">${esc(r.owner)}/${esc(r.repo)}</div>
      <div style="font-size:11px;color:var(--text-muted);margin-top:3px">${facts.map(esc).join(' · ')}</div>
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn-primary" onclick="startAnalysis(${name}, 'findings')">Open</button>
      <button class="btn-secondary" onclick="syncLibraryRepo(this, ${name})">Update</button>
      <button class="btn-ghost" style="color:var(--danger)" onclick="deleteLibraryRepo(this, ${name})">Delete</button>
    </div>
  </div></div>`;
}

async function syncLibraryRepo(btn, owner, repo) {
  btn.disabled = true;
  btn.textContent = 'Updating…';
  try { await ApiClient.syncRepo(owner, repo); Toast.show('Up to date', 'success'); }
  catch (err) { Toast.show(err.message, 'error'); }
  loadLibrary();
}

async function deleteLibraryRepo(btn, owner, repo) {
  if (btn.dataset.sure !== 'yes') { // second click confirms
    btn.dataset.sure = 'yes';
    btn.textContent = 'Click again to delete';
    return;
  }
  try { await ApiClient.deleteRepo(owner, repo); Toast.show(`${owner}/${repo} deleted`, 'success'); }
  catch (err) { Toast.show(err.message, 'error'); }
  loadLibrary();
}

EventBus.on('page:rendered', (page) => { if (page === 'myrepos') loadLibrary(); });
