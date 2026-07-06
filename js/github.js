/* ============================================================
   OSS-Guru — GitHub REST API Integration
   ============================================================ */

const GitHub = (() => {
  const BASE = 'https://api.github.com';

  function headers() {
    const h = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    const token = Keys.getGitHub();
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  }

  async function apiFetch(path, opts = {}, timeout = 6000) {
    const url = path.startsWith('http') ? path : `${BASE}${path}`;
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);

    try {
      const res = await fetch(url, { 
        headers: headers(), 
        signal: controller.signal, 
        ...opts 
      });
      clearTimeout(id);

      if (res.status === 403) {
        const remaining = res.headers.get('X-RateLimit-Remaining');
        if (remaining === '0') throw new Error('GitHub API rate limit exceeded. Add a token in settings for higher limits.');
      }
      if (res.status === 404) throw new Error('Repository not found. Check the URL and make sure it is public.');
      if (!res.ok) throw new Error(`GitHub API error: ${res.status} ${res.statusText}`);
      return await res.json();
    } catch (err) {
      clearTimeout(id);
      if (err.name === 'AbortError') {
        throw new Error(`GitHub API request timed out (${timeout}ms)`);
      }
      throw err;
    }
  }

  async function getRepo(owner, repo) {
    return apiFetch(`/repos/${owner}/${repo}`);
  }

  async function getReadme(owner, repo) {
    try {
      const data = await apiFetch(`/repos/${owner}/${repo}/readme`);
      const text = atob(data.content.replace(/\n/g, ''));
      return text.slice(0, 8000); // cap at 8KB
    } catch { return ''; }
  }

  async function getTree(owner, repo, branch = '') {
    try {
      // Get default branch if not specified
      let sha = branch;
      if (!sha) {
        const repoData = AppState.repoData;
        sha = repoData?.default_branch || 'main';
      }
      const data = await apiFetch(`/repos/${owner}/${repo}/git/trees/${sha}?recursive=1`);
      return data.tree || [];
    } catch { return []; }
  }

  async function getIssues(owner, repo, perPage = 100) {
    try {
      // Fetch initial cached issues or start stream from backend
      const res = await ApiClient.request(`/issues/${owner}/${repo}`);
      AppState.repoIssuesTotal = res.total || 0;
      
      // If not finished streaming from GitHub API, subscribe to background updates
      if (!res.done) {
        if (window._issueUnsub) {
          try { window._issueUnsub(); } catch {}
        }
        window._issueUnsub = ApiClient.subscribeToIssues(owner, repo, (pageData) => {
          const incoming = pageData && (pageData.issues || pageData.newIssues);
          if (incoming && incoming.length > 0) {
            const existingIds = new Set((AppState.repoIssues || []).map(i => i.id || i.number));
            const newIssues = incoming.filter(i => !existingIds.has(i.id || i.number));
            AppState.repoIssues = [...(AppState.repoIssues || []), ...newIssues];
            AppState.repoIssuesTotal = pageData.totalExpected || pageData.total || AppState.repoIssuesTotal || AppState.repoIssues.length;

            // Update badge
            const issuesBadge = document.getElementById('issues-count');
            if (issuesBadge) {
              issuesBadge.textContent = `${AppState.repoIssues.length}${pageData.done ? '' : '+'}`;
              issuesBadge.style.display = '';
            }

            // Refresh open issues page if currently active
            if (window.location.hash === '#issues' && typeof renderPage === 'function') {
              const scrollEl = document.getElementById('issue-list-scroll');
              const scrollTop = scrollEl ? scrollEl.scrollTop : 0;
              renderPage('issues');
              const newScrollEl = document.getElementById('issue-list-scroll');
              if (newScrollEl) newScrollEl.scrollTop = scrollTop;
            }
          }
        });
      }

      return (res.issues || []).filter(i => !i.pull_request);
    } catch (err) {
      console.warn('[GitHub] Backend issues fetch failed, falling back to direct API:', err);
      try {
        const data = await apiFetch(`/repos/${owner}/${repo}/issues?state=open&per_page=${perPage}&sort=updated`);
        return data.filter(i => !i.pull_request);
      } catch { return []; }
    }
  }

  async function getLanguages(owner, repo) {
    try { return await apiFetch(`/repos/${owner}/${repo}/languages`); }
    catch { return {}; }
  }

  async function getContributors(owner, repo) {
    try { return await apiFetch(`/repos/${owner}/${repo}/contributors?per_page=10`); }
    catch { return []; }
  }

  async function getReleases(owner, repo) {
    try { return await apiFetch(`/repos/${owner}/${repo}/releases?per_page=5`); }
    catch { return []; }
  }

  async function getFileContent(owner, repo, path, branch) {
    try {
      const ref = branch ? `?ref=${branch}` : '';
      const data = await apiFetch(`/repos/${owner}/${repo}/contents/${path}${ref}`);
      if (data.encoding === 'base64') {
        return atob(data.content.replace(/\n/g, ''));
      }
      return data.content || '';
    } catch { return ''; }
  }

  async function getCommitActivity(owner, repo) {
    try { return await apiFetch(`/repos/${owner}/${repo}/stats/commit_activity`); }
    catch { return []; }
  }

  // Fetch key source files for AI analysis
  async function fetchKeyFiles(owner, repo, tree, maxFiles = 12, maxSize = 6000) {
    const priority = [
      /^(src|lib|app|core|server|main|index)\.(js|ts|py|go|java|rb|php|rs)$/i,
      /\.(js|ts|py|go|java|rb|php|rs)$/i,
      /package\.json|requirements\.txt|Cargo\.toml|go\.mod|pom\.xml|build\.gradle/i,
      /Makefile|Dockerfile|docker-compose/i,
    ];

    const blobs = tree.filter(t => t.type === 'blob' && t.size < 60000);
    const scored = blobs.map(f => {
      let score = 0;
      const name = f.path.split('/').pop();
      for (let i = 0; i < priority.length; i++) {
        if (priority[i].test(name)) { score = priority.length - i; break; }
      }
      // Penalize deep nesting and test files
      const depth = (f.path.match(/\//g) || []).length;
      if (f.path.includes('test') || f.path.includes('spec') || f.path.includes('__pycache__')) score -= 2;
      if (f.path.includes('node_modules') || f.path.includes('.git')) score -= 10;
      score -= depth * 0.1;
      return { ...f, score };
    }).sort((a, b) => b.score - a.score).slice(0, maxFiles * 2);

    const results = [];
    let totalSize = 0;
    for (const f of scored) {
      if (results.length >= maxFiles) break;
      if (totalSize > 40000) break;
      try {
        const content = await getFileContent(owner, repo, f.path);
        if (content && content.length > 50) {
          const trimmed = content.slice(0, maxSize);
          results.push({ path: f.path, content: trimmed, size: f.size });
          totalSize += trimmed.length;
        }
      } catch {}
    }
    return results;
  }

  // Build structured repository representation
  async function buildRepoContext(owner, repo) {
    const steps = [
      'Fetching repository metadata…',
      'Reading README…',
      'Loading file tree…',
      'Fetching open issues…',
      'Detecting languages…',
      'Loading contributors…',
    ];

    EventBus.emit('analysis:step', { step: 0, label: steps[0] });
    const repoData = await getRepo(owner, repo);
    AppState.repoData = repoData;
    try {
      const commitInfo = await apiFetch(`/repos/${owner}/${repo}/commits/${repoData.default_branch || 'main'}`);
      AppState.commitSha = commitInfo.sha || 'latest';
    } catch {
      AppState.commitSha = 'latest';
    }

    EventBus.emit('analysis:step', { step: 1, label: steps[1] });
    const readme = await getReadme(owner, repo);
    AppState.repoReadme = readme;

    EventBus.emit('analysis:step', { step: 2, label: steps[2] });
    const tree = await getTree(owner, repo, repoData.default_branch);
    AppState.repoTree = tree;

    EventBus.emit('analysis:step', { step: 3, label: steps[3] });
    const issues = await getIssues(owner, repo);
    AppState.repoIssues = issues;
    const issuesBadge = document.getElementById('issues-count');
    if (issuesBadge) { issuesBadge.textContent = issues.length; issuesBadge.style.display = ''; }

    EventBus.emit('analysis:step', { step: 4, label: steps[4] });
    const languages = await getLanguages(owner, repo);
    AppState.repoLanguages = languages;

    EventBus.emit('analysis:step', { step: 5, label: steps[5] });
    const contributors = await getContributors(owner, repo);
    AppState.repoContributors = contributors;

    return { repoData, readme, tree, issues, languages, contributors };
  }

  return { getRepo, getReadme, getTree, getIssues, getLanguages, getContributors, getReleases, getFileContent, getCommitActivity, fetchKeyFiles, buildRepoContext };
})();
