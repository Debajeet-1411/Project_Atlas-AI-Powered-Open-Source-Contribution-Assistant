/* ============================================================
   Project-Atlas — Git workspace

   Repositories are untrusted input. Names are checked before they become
   paths, and file reads can't leave the repository folder.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const WORKSPACE_DIR = process.env.WORKSPACE_DIR
  ? path.resolve(process.env.WORKSPACE_DIR)
  : path.resolve(__dirname, '..', '..', 'workspace');
const REPOS_DIR = path.join(WORKSPACE_DIR, 'repos');
for (const dir of ['repos', 'cache', 'reports', 'contexts', 'jobs']) {
  fs.mkdirSync(path.join(WORKSPACE_DIR, dir), { recursive: true });
}

const CLONE_TIMEOUT_MS = 180000;
const FETCH_TIMEOUT_MS = 60000;

/** GitHub's own naming rules. Also blocks "..", slashes and git options. */
function isValidName(owner, repo) {
  return typeof owner === 'string' && typeof repo === 'string'
    && /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(owner)
    && /^[A-Za-z0-9_.-]{1,100}$/.test(repo)
    && !/^\.+$/.test(repo) && !repo.startsWith('-');
}

function assertValidName(owner, repo) {
  if (!isValidName(owner, repo)) throw new Error('Not a valid GitHub owner/repository name.');
}

function getRepoPath(owner, repo) {
  assertValidName(owner, repo);
  return path.join(REPOS_DIR, owner, repo);
}

/** Run git without a shell. The process is killed when the timeout passes. */
function git(args, { cwd, timeout = 20000 } = {}) {
  const safe = ['-c', 'credential.helper=', '-c', 'core.symlinks=false', '-c', 'core.longpaths=true'];
  return new Promise((resolve, reject) => {
    execFile('git', [...safe, ...args], {
      cwd, timeout, maxBuffer: 20 * 1024 * 1024, windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
    }, (err, stdout, stderr) => {
      if (!err) return resolve(stdout.trim());
      if (err.killed) return reject(new Error(`git ${args[0]} took longer than ${timeout / 1000}s`));
      if (err.code === 'ENOENT') return reject(new Error('git is not installed or not on the PATH.'));
      reject(new Error((stderr || err.message).trim().split('\n').pop()));
    });
  });
}

const remove = dir => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

function isRepoCloned(owner, repo) {
  return fs.existsSync(path.join(getRepoPath(owner, repo), '.git'));
}

async function headSha(repoPath) {
  try { return await git(['rev-parse', '--verify', 'HEAD'], { cwd: repoPath }); }
  catch { return null; }
}

async function clone(owner, repo, repoPath, onProgress) {
  onProgress(`Cloning ${owner}/${repo} (latest commit only)...`);
  fs.mkdirSync(path.dirname(repoPath), { recursive: true });
  // Clone beside the target and rename when done: an interrupted clone can
  // then never be mistaken for a finished one.
  const temp = `${repoPath}.cloning-${process.pid}-${Date.now()}`;
  try {
    await git(['clone', '--depth', '1', '--single-branch', '--no-tags', `https://github.com/${owner}/${repo}.git`, temp],
      { timeout: CLONE_TIMEOUT_MS });
    remove(repoPath);
    fs.renameSync(temp, repoPath);
  } catch (err) {
    remove(temp);
    throw new Error(`Could not clone ${owner}/${repo}: ${err.message}`);
  }
}

/** Clone the repository, or update an existing clone to the newest commit. */
async function syncRepo(owner, repo, onProgress = () => {}) {
  const repoPath = getRepoPath(owner, repo);
  let oldSha = isRepoCloned(owner, repo) ? await headSha(repoPath) : null;
  let stale = false;

  if (!oldSha) {
    if (fs.existsSync(repoPath)) onProgress('Found a broken clone from an earlier run. Starting fresh.');
    await clone(owner, repo, repoPath, onProgress);
  } else {
    onProgress('Found a local copy. Fetching the latest commit...');
    try {
      await git(['fetch', '--depth', '1', '--no-tags', 'origin', 'HEAD'], { cwd: repoPath, timeout: FETCH_TIMEOUT_MS });
      await git(['reset', '--hard', 'FETCH_HEAD'], { cwd: repoPath, timeout: FETCH_TIMEOUT_MS });
    } catch (err) {
      stale = true;
      onProgress(`Could not update (${err.message}). Using the saved copy.`);
    }
  }

  const newSha = await headSha(repoPath);
  if (!newSha) throw new Error(`${owner}/${repo} has no commits to analyze.`);
  const branch = await git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoPath });
  return { oldSha, newSha, branch, stale };
}

/** Files that differ between two commits, or null if git can't tell. */
async function getChangedFiles(owner, repo, oldSha, newSha) {
  try {
    const out = await git(['diff', '--name-only', oldSha, newSha], { cwd: getRepoPath(owner, repo) });
    return out ? out.split('\n') : [];
  } catch { return null; }
}

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'out', '__pycache__', '.venv', 'venv', 'vendor', '.next', '.nuxt']);
const TEXT_FILE = /\.(js|mjs|cjs|ts|jsx|tsx|py|pyi|go|java|rb|php|rs|c|cc|cpp|h|hpp|cs|swift|kt|vue|svelte|dart|scala|sh|md|json|yml|yaml|toml|html|css|sql)$/i;
const MAX_FILE_BYTES = 1500000;

function listFiles(owner, repo, maxFiles = 8000) {
  const root = getRepoPath(owner, repo);
  const results = [];
  const queue = [''];
  while (queue.length && results.length < maxFiles) {
    const dir = queue.shift(); // breadth first, so a big folder can't crowd out the rest
    let entries;
    try { entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (entry.name.startsWith('.') || IGNORED_DIRS.has(entry.name)) continue;
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) queue.push(rel);
      else if (entry.isFile() && TEXT_FILE.test(entry.name)) {
        const { size } = fs.statSync(path.join(root, rel));
        results.push({ path: rel, size });
        if (results.length >= maxFiles) break;
      }
    }
  }
  return results;
}

/** Read a file from the clone. Returns null for anything outside it. */
function readFile(owner, repo, filePath, maxChars = Infinity) {
  if (typeof filePath !== 'string' || !filePath) return null;
  try {
    const root = fs.realpathSync(getRepoPath(owner, repo));
    const full = fs.realpathSync(path.resolve(root, filePath));
    if (!full.startsWith(root + path.sep)) return null;
    if (path.relative(root, full).split(path.sep)[0] === '.git') return null;
    if (fs.statSync(full).size > MAX_FILE_BYTES) return null;
    return fs.readFileSync(full, 'utf8').slice(0, maxChars);
  } catch { return null; }
}

function removeClone(owner, repo) { remove(getRepoPath(owner, repo)); }

module.exports = {
  WORKSPACE_DIR, isValidName, assertValidName, isRepoCloned,
  syncRepo, getChangedFiles, listFiles, readFile, removeClone
};
