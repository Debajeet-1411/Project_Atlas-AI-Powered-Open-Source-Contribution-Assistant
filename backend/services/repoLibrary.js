/* ============================================================
   OSS-Guru Backend — Repository Library & Workspace Cache
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { WORKSPACE_DIR, REPOS_DIR, isRepoCloned } = require('./gitManager');

const CACHE_DIR = path.join(WORKSPACE_DIR, 'cache');
const LIBRARY_FILE = path.join(CACHE_DIR, 'library.json');

function ensureLibrary() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
  if (!fs.existsSync(LIBRARY_FILE)) {
    fs.writeFileSync(LIBRARY_FILE, JSON.stringify({ repos: [] }, null, 2), 'utf8');
  }
}

function getLibrary() {
  ensureLibrary();
  try {
    const data = JSON.parse(fs.readFileSync(LIBRARY_FILE, 'utf8'));
    // Filter and update cloned status dynamically
    const repos = (data.repos || []).map(r => ({
      ...r,
      cloned: isRepoCloned(r.owner, r.repo)
    }));
    return repos;
  } catch {
    return [];
  }
}

function saveLibrary(repos) {
  ensureLibrary();
  fs.writeFileSync(LIBRARY_FILE, JSON.stringify({ repos }, null, 2), 'utf8');
}

function getRepoMeta(owner, repo) {
  const repos = getLibrary();
  return repos.find(r => r.owner.toLowerCase() === owner.toLowerCase() && r.repo.toLowerCase() === repo.toLowerCase()) || null;
}

function addOrUpdateRepo(owner, repo, metadata = {}) {
  let repos = getLibrary();
  const idx = repos.findIndex(r => r.owner.toLowerCase() === owner.toLowerCase() && r.repo.toLowerCase() === repo.toLowerCase());

  const now = new Date().toISOString();
  if (idx !== -1) {
    repos[idx] = {
      ...repos[idx],
      ...metadata,
      owner,
      repo,
      lastUpdated: now
    };
  } else {
    repos.unshift({
      owner,
      repo,
      url: `https://github.com/${owner}/${repo}`,
      branch: 'main',
      sha: '',
      addedAt: now,
      lastUpdated: now,
      lastAnalyzed: null,
      cloned: true,
      ...metadata
    });
  }

  saveLibrary(repos);
  return getRepoMeta(owner, repo);
}

function removeRepo(owner, repo) {
  let repos = getLibrary();
  repos = repos.filter(r => !(r.owner.toLowerCase() === owner.toLowerCase() && r.repo.toLowerCase() === repo.toLowerCase()));
  saveLibrary(repos);

  // Remove local folder from disk
  const repoPath = path.join(REPOS_DIR, owner, repo);
  if (fs.existsSync(repoPath)) {
    try {
      fs.rmSync(repoPath, { recursive: true, force: true });
    } catch (err) {
      console.warn(`[RepoLibrary] Failed to delete disk workspace for ${owner}/${repo}:`, err.message);
    }
  }
  return true;
}

module.exports = {
  getLibrary,
  getRepoMeta,
  addOrUpdateRepo,
  removeRepo
};
