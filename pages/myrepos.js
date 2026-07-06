/* ============================================================
   OSS-Guru Frontend — Repository Library Page (myrepos)
   ============================================================ */

const MyReposPage = {
  async render() {
    const container = document.getElementById('main-content');
    container.innerHTML = `
      <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-800 pb-6">
          <div>
            <h1 class="text-3xl font-extrabold tracking-tight text-white flex items-center gap-3">
              <span class="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
                <svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
              </span>
              Repository Library
            </h1>
            <p class="text-gray-400 mt-1 text-sm">Manage locally cloned repositories, persistent shared memory, and cached reports in your backend workspace.</p>
          </div>
          <button onclick="MyReposPage.loadRepos()" class="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-sm font-medium transition flex items-center gap-2 border border-gray-700">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
            Refresh List
          </button>
        </div>

        <!-- Repository List Grid -->
        <div id="library-grid" class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div class="col-span-full py-12 text-center text-gray-500">
            <div class="animate-spin inline-block w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full mb-3"></div>
            <p>Loading workspace repositories...</p>
          </div>
        </div>
      </div>
    `;

    await this.loadRepos();
  },

  async loadRepos() {
    const grid = document.getElementById('library-grid');
    if (!grid) return;

    try {
      const repos = await ApiClient.getLibrary();
      if (!repos || repos.length === 0) {
        grid.innerHTML = `
          <div class="col-span-full py-16 px-6 text-center bg-gray-900/40 rounded-2xl border border-gray-800/80">
            <div class="w-16 h-16 bg-gray-800/80 text-gray-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path></svg>
            </div>
            <h3 class="text-lg font-semibold text-white mb-1">No repositories in workspace</h3>
            <p class="text-gray-400 text-sm max-w-md mx-auto mb-6">Analyze a GitHub repository from the Dashboard to clone it into your local backend workspace and build shared memory.</p>
            <a href="#dashboard" class="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-medium rounded-xl text-sm shadow-lg shadow-purple-500/20 transition inline-block">Go to Dashboard</a>
          </div>
        `;
        return;
      }

      grid.innerHTML = repos.map(repo => {
        const clonedBadge = repo.cloned !== false
          ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Cloned Workspace</span>`
          : `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">Not Cloned</span>`;

        const lastSynced = repo.lastSync || repo.lastUpdated ? new Date(repo.lastSync || repo.lastUpdated).toLocaleString() : 'Never';
        const lastAnalyzed = repo.lastAnalyzed ? new Date(repo.lastAnalyzed).toLocaleString() : 'Not analyzed';
        const shaShort = repo.sha ? repo.sha.slice(0, 7) : 'HEAD';
        const branch = repo.branch || 'main';
        const healthBadge = repo.healthScore ? `<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-purple-500/20 text-purple-300">Health: ${repo.healthScore}/100</span>` : '';

        return `
          <div class="bg-gray-900/60 border border-gray-800/80 rounded-2xl p-6 hover:border-gray-700/80 transition flex flex-col justify-between group shadow-lg">
            <div>
              <div class="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h3 class="text-xl font-bold text-white group-hover:text-purple-400 transition flex items-center gap-2">
                    <a href="https://github.com/${repo.owner}/${repo.repo}" target="_blank" class="hover:underline">${repo.owner}/${repo.repo}</a>
                    ${healthBadge}
                  </h3>
                  <div class="mt-2 flex flex-wrap items-center gap-2">
                    ${clonedBadge}
                    <span class="px-2 py-0.5 rounded text-xs bg-gray-800 text-gray-300 font-mono flex items-center gap-1">
                      <svg class="w-3 h-3 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                      ${branch}
                    </span>
                    <span class="px-2 py-0.5 rounded text-xs bg-gray-800 text-gray-400 font-mono">#${shaShort}</span>
                  </div>
                </div>
              </div>

              <!-- Metadata -->
              <div class="grid grid-cols-2 gap-3 py-3 border-y border-gray-800/60 my-4 text-xs text-gray-400">
                <div>
                  <span class="block text-gray-500">Last Synced:</span>
                  <span class="text-gray-300 font-medium">${lastSynced}</span>
                </div>
                <div>
                  <span class="block text-gray-500">Last Analyzed:</span>
                  <span class="text-gray-300 font-medium">${lastAnalyzed}</span>
                </div>
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="flex items-center gap-2 pt-2">
              <button onclick="MyReposPage.openRepo('${repo.owner}', '${repo.repo}')" class="flex-1 px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-xl shadow transition flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                Resume Analysis
              </button>
              <button onclick="MyReposPage.syncRepo('${repo.owner}', '${repo.repo}')" title="Git Pull / Sync" class="p-2 bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white rounded-xl transition border border-gray-700">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
              </button>
              <button onclick="MyReposPage.deleteRepo('${repo.owner}', '${repo.repo}')" title="Delete Workspace" class="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl transition border border-red-500/20">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
              </button>
            </div>
          </div>
        `;
      }).join('');
    } catch (err) {
      grid.innerHTML = `<div class="col-span-full py-8 text-center text-red-400">Error loading repositories: ${err.message}</div>`;
    }
  },

  async openRepo(owner, repo) {
    // Set AppState and navigate to findings/report
    AppState.currentRepo = `${owner}/${repo}`;
    AppState.owner = owner;
    AppState.repo = repo;
    
    try {
      const report = await ApiClient.getReport(owner, repo);
      if (report && report.findings) {
        AppState.findings = report.findings;
        AppState.healthScore = report.healthScore;
      }
    } catch {}

    window.location.hash = '#findings';
  },

  async syncRepo(owner, repo) {
    const btn = event.currentTarget;
    const originalHtml = btn.innerHTML;
    btn.innerHTML = `<svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg>`;
    btn.disabled = true;

    try {
      await ApiClient.syncRepo(owner, repo);
      await this.loadRepos();
    } catch (err) {
      alert(`Sync failed: ${err.message}`);
      btn.innerHTML = originalHtml;
      btn.disabled = false;
    }
  },

  async deleteRepo(owner, repo) {
    if (!confirm(`Are you sure you want to remove ${owner}/${repo} from your local workspace? This deletes cloned files and cached reports.`)) return;
    try {
      await ApiClient.deleteRepo(owner, repo);
      await this.loadRepos();
    } catch (err) {
      alert(`Delete failed: ${err.message}`);
    }
  }
};

window.MyReposPage = MyReposPage;
