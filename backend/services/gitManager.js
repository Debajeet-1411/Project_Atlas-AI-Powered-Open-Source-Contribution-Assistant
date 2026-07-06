/* ============================================================
   OSS-Guru Backend — Git Workspace & Repository Manager
   ============================================================ */

const fs = require('fs');
const path = require('path');
const simpleGit = require('simple-git');
const { execSync } = require('child_process');

const WORKSPACE_DIR = path.resolve(process.cwd(), 'workspace');
const REPOS_DIR = path.join(WORKSPACE_DIR, 'repos');

// Ensure base workspace directories exist
['repos', 'cache', 'reports', 'contexts', 'jobs', 'logs'].forEach(dir => {
  const fullPath = path.join(WORKSPACE_DIR, dir);
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(fullPath, { recursive: true });
  }
});

function getRepoPath(owner, repo) {
  return path.join(REPOS_DIR, owner, repo);
}

/**
 * Check if repository exists locally
 */
function isRepoCloned(owner, repo) {
  const repoPath = getRepoPath(owner, repo);
  return fs.existsSync(path.join(repoPath, '.git'));
}

/**
 * Sync repository: clone if missing, pull if existing
 * Returns { status, path, oldSha, newSha, branch, commitMsg }
 */
async function syncRepo(owner, repo, url, onProgress = () => {}) {
  const repoPath = getRepoPath(owner, repo);
  const gitUrl = url || `https://github.com/${owner}/${repo}.git`;
  let oldSha = null;

  if (!fs.existsSync(path.dirname(repoPath))) {
    fs.mkdirSync(path.dirname(repoPath), { recursive: true });
  }

  if (isRepoCloned(owner, repo)) {
    onProgress({ stage: 'git', message: `[Git Sync] Repository ${owner}/${repo} found locally. Fetching latest changes...` });
    const git = simpleGit(repoPath);
    try {
      oldSha = await git.revparse(['HEAD']);
      await git.fetch(['--depth', '10']);
      await git.pull();
      onProgress({ stage: 'git', message: `[Git Sync] Pull complete. Repository at commit ${oldSha.slice(0, 7)}...` });
    } catch (err) {
      console.warn(`[GitManager] Pull failed for ${owner}/${repo}, continuing with local head:`, err.message);
      onProgress({ stage: 'git', message: `[Git Sync] Notice: Using cached repository state.` });
    }
  } else {
    onProgress({ stage: 'git', message: `[Git Clone] Initiating lightning-fast shallow clone (--depth 10) for ${owner}/${repo}...` });
    const git = simpleGit(path.dirname(repoPath));
    try {
      await git.clone(gitUrl, repo, ['--depth', '10', '--single-branch']);
      onProgress({ stage: 'git', message: `[Git Clone] Shallow clone completed successfully in seconds!` });
    } catch (shallowErr) {
      console.warn(`[GitManager] Shallow clone failed, falling back to full clone:`, shallowErr.message);
      onProgress({ stage: 'git', message: `[Git Clone] Shallow clone unsupported, performing standard clone...` });
      await git.clone(gitUrl, repo);
      onProgress({ stage: 'git', message: `[Git Clone] Standard clone completed successfully!` });
    }
  }

  const git = simpleGit(repoPath);
  const newSha = await git.revparse(['HEAD']);
  const branch = await git.revparse(['--abbrev-ref', 'HEAD']);
  const logSummary = await git.log({ maxCount: 1 });
  const latestCommit = logSummary.latest || {};

  return {
    status: oldSha ? (oldSha === newSha ? 'up_to_date' : 'updated') : 'cloned',
    path: repoPath,
    oldSha: oldSha || null,
    newSha: newSha.trim(),
    branch: branch.trim(),
    commitMsg: latestCommit.message || '',
    commitAuthor: latestCommit.author_name || '',
    commitDate: latestCommit.date || new Date().toISOString()
  };
}

/**
 * Get changed files between two commit SHAs
 */
async function getChangedFiles(owner, repo, oldSha, newSha) {
  if (!oldSha || !newSha || oldSha === newSha) {
    return [];
  }
  const repoPath = getRepoPath(owner, repo);
  if (!isRepoCloned(owner, repo)) return [];

  try {
    const git = simpleGit(repoPath);
    const diffSummary = await git.diffSummary([`${oldSha}..${newSha}`]);
    return diffSummary.files.map(f => f.file);
  } catch (err) {
    console.warn(`[GitManager] Failed to get diff ${oldSha}..${newSha}:`, err.message);
    return [];
  }
}

/**
 * Recursively list source files in the repository workspace
 */
function listFiles(owner, repo, maxFiles = 500) {
  const repoPath = getRepoPath(owner, repo);
  if (!fs.existsSync(repoPath)) return [];

  const results = [];
  const ignoreDirs = new Set(['.git', 'node_modules', 'dist', 'build', 'out', '__pycache__', '.venv', 'venv', 'vendor', '.next', '.nuxt']);
  const validExts = /\.(js|ts|jsx|tsx|py|go|java|rb|php|rs|c|cpp|h|hpp|cs|swift|kt|vue|svelte|dart|md|json|yml|yaml|toml|html|css|sql)$/i;

  function traverse(currentDir, relativePath = '') {
    if (results.length >= maxFiles) return;
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });

    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      if (ignoreDirs.has(entry.name) || entry.name.startsWith('.')) continue;

      const fullPath = path.join(currentDir, entry.name);
      const relPath = relativePath ? `${relativePath}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        traverse(fullPath, relPath);
      } else if (entry.isFile() && validExts.test(entry.name)) {
        try {
          const stats = fs.statSync(fullPath);
          if (stats.size < 250000) { // skip very large files (>250KB)
            results.push({
              path: relPath,
              size: stats.size,
              mtime: stats.mtimeMs
            });
          }
        } catch {}
      }
    }
  }

  traverse(repoPath);
  return results;
}

/**
 * Read content of a specific file in the repository workspace
 */
function readFile(owner, repo, filePath, maxChars = 15000) {
  const repoPath = getRepoPath(owner, repo);
  const fullPath = path.join(repoPath, filePath);
  if (!fs.existsSync(fullPath)) return null;

  try {
    const content = fs.readFileSync(fullPath, 'utf8');
    return content.slice(0, maxChars);
  } catch {
    return null;
  }
}

/**
 * Get current git status / metadata without syncing
 */
async function getRepoStatus(owner, repo) {
  if (!isRepoCloned(owner, repo)) return null;
  const repoPath = getRepoPath(owner, repo);
  const git = simpleGit(repoPath);

  try {
    const sha = await git.revparse(['HEAD']);
    const branch = await git.revparse(['--abbrev-ref', 'HEAD']);
    const logSummary = await git.log({ maxCount: 1 });
    const latest = logSummary.latest || {};
    return {
      cloned: true,
      sha: sha.trim(),
      branch: branch.trim(),
      lastCommitMsg: latest.message || '',
      lastCommitAuthor: latest.author_name || '',
      lastCommitDate: latest.date || null
    };
  } catch {
    return { cloned: true, sha: 'unknown', branch: 'main' };
  }
}

module.exports = {
  WORKSPACE_DIR,
  REPOS_DIR,
  getRepoPath,
  isRepoCloned,
  syncRepo,
  getChangedFiles,
  listFiles,
  readFile,
  getRepoStatus
};
