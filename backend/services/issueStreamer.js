/* ============================================================
   Project-Atlas — Background Issue Streamer & Pagination
   ============================================================ */

const EventEmitter = require('events');
const { getKey } = require('../config/models');

const issueEvents = new EventEmitter();
issueEvents.setMaxListeners(100);

const issueCache = new Map(); // "owner/repo" -> { total, issues: [], done: false, active: false }

function getGitHubHeaders() {
  const h = {
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Project-Atlas'
  };
  const token = getKey('github');
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

async function getRepoMetadata(owner, repo) {
  const url = `https://api.github.com/repos/${owner}/${repo}`;
  const res = await fetch(url, { headers: getGitHubHeaders() });
  if (!res.ok) throw new Error(`GitHub API error (${res.status}): ${res.statusText}`);
  return res.json();
}

/**
 * Start streaming issues in background
 * Returns current cache status immediately
 */
async function startIssueStream(owner, repo) {
  const repoKey = `${owner}/${repo}`.toLowerCase();
  let cached = issueCache.get(repoKey);

  // If we already have loaded issues or are actively streaming/done, return immediately
  if (cached && !cached.error && Date.now() - cached.startedAt < 15 * 60 * 1000) {
    return cached;
  }

  let total = 0;
  try {
    const meta = await getRepoMetadata(owner, repo);
    total = meta.open_issues_count || 0;
  } catch (err) {
    console.warn(`[IssueStreamer] Failed to fetch repo metadata for ${owner}/${repo}:`, err.message);
  }

  cached = {
    total,
    issues: [],
    done: false,
    active: true,
    error: null,
    startedAt: Date.now()
  };
  issueCache.set(repoKey, cached);
  if (issueCache.size > 50) issueCache.delete(issueCache.keys().next().value);

  const startTime = Date.now();
  const maxDurationMs = 18000; // 18 seconds (under 20 seconds limit)
  let page = 1;
  let hasMore = true;

  // Step 1: Initial burst run — fetch as many issues as possible synchronously within 18 seconds
  console.log(`[IssueStreamer] Starting initial issue fetch for ${owner}/${repo} (target: ${total})...`);
  while (hasMore && cached.active) {
    try {
      const url = `https://api.github.com/repos/${owner}/${repo}/issues?state=open&per_page=100&page=${page}&sort=updated`;
      const res = await fetch(url, { headers: getGitHubHeaders() });

      if (res.status === 403 || res.status === 429) {
        console.warn(`[IssueStreamer] Rate limit hit while fetching page ${page} for ${owner}/${repo}.`);
        if (cached.issues.length === 0) cached.error = 'GitHub rate limit exceeded.';
        break;
      }

      if (!res.ok) {
        cached.error = `HTTP ${res.status}`;
        break;
      }

      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        hasMore = false;
        break;
      }

      // Filter out pull requests
      const pureIssues = data.filter(i => !i.pull_request);
      cached.issues.push(...pureIssues);

      if (data.length < 100 || cached.issues.length >= cached.total || page >= 30) {
        hasMore = false;
        break;
      }

      page++;

      // If fetching has taken 18 seconds, move remaining pages to background
      if (Date.now() - startTime >= maxDurationMs) {
        console.log(`[IssueStreamer] 18s threshold reached for ${owner}/${repo}. Loaded ${cached.issues.length} issues initially. Moving remainder to background.`);
        break;
      }

      await new Promise(r => setTimeout(r, getKey('github') ? 200 : 800));
    } catch (err) {
      console.error(`[IssueStreamer] Error on page ${page} for ${owner}/${repo}:`, err.message);
      cached.error = err.message;
      break;
    }
  }

  // Step 2: If we fetched all issues or stopped due to errors/limits, mark done
  if (!hasMore || cached.error || cached.issues.length >= cached.total || page >= 30) {
    cached.active = false;
    cached.done = true;
    console.log(`[IssueStreamer] Initial fetch complete for ${owner}/${repo}. Total loaded: ${cached.issues.length}.`);
    return cached;
  }

  // Step 3: If there are still more issues remaining after 18s, continue fetching in background worker
  cached.active = true;
  cached.done = false;
  (async () => {
    while (hasMore && cached.active) {
      try {
        const url = `https://api.github.com/repos/${owner}/${repo}/issues?state=open&per_page=100&page=${page}&sort=updated`;
        const res = await fetch(url, { headers: getGitHubHeaders() });

        if (res.status === 403 || res.status === 429) {
          console.warn(`[IssueStreamer] Rate limit hit during background streaming on page ${page}.`);
          break;
        }

        if (!res.ok) break;

        const data = await res.json();
        if (!Array.isArray(data) || data.length === 0) {
          hasMore = false;
          break;
        }

        const pureIssues = data.filter(i => !i.pull_request);
        cached.issues.push(...pureIssues);

        // Notify SSE subscribers with both issues and newIssues properties
        issueEvents.emit(`page:${repoKey}`, {
          owner,
          repo,
          page,
          issues: pureIssues,
          newIssues: pureIssues,
          totalIssuesLoaded: cached.issues.length,
          totalExpected: cached.total,
          done: false
        });

        if (data.length < 100 || cached.issues.length >= cached.total || page >= 30) {
          hasMore = false;
        } else {
          page++;
          await new Promise(r => setTimeout(r, getKey('github') ? 250 : 1000));
        }
      } catch (err) {
        console.error(`[IssueStreamer] Background stream error on page ${page}:`, err.message);
        break;
      }
    }

    cached.active = false;
    cached.done = true;
    issueEvents.emit(`page:${repoKey}`, {
      owner,
      repo,
      page,
      issues: [],
      newIssues: [],
      totalIssuesLoaded: cached.issues.length,
      totalExpected: cached.total,
      done: true
    });
    console.log(`[IssueStreamer] Background stream finished for ${owner}/${repo}. Total: ${cached.issues.length}`);
  })();

  return cached;
}

function getCachedIssues(owner, repo) {
  const repoKey = `${owner}/${repo}`.toLowerCase();
  return issueCache.get(repoKey) || { total: 0, issues: [], done: false, active: false };
}

function subscribeToIssues(owner, repo, callback) {
  const repoKey = `${owner}/${repo}`.toLowerCase();
  const eventName = `page:${repoKey}`;
  issueEvents.on(eventName, callback);
  return () => issueEvents.off(eventName, callback);
}

module.exports = {
  startIssueStream,
  getCachedIssues,
  subscribeToIssues,
  issueEvents
};
