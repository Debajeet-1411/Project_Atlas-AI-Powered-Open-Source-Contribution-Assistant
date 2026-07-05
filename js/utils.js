/* ============================================================
   OSS-Guru — Utility Helpers
   ============================================================ */

// ── Storage ──────────────────────────────────────────────────
const Store = {
  get: (key, fallback = null) => {
    try { const v = localStorage.getItem('ossguru_' + key); return v ? JSON.parse(v) : fallback; }
    catch { return fallback; }
  },
  set: (key, value) => {
    try { localStorage.setItem('ossguru_' + key, JSON.stringify(value)); } catch {}
  },
  remove: (key) => { try { localStorage.removeItem('ossguru_' + key); } catch {} }
};

// ── Keys ──────────────────────────────────────────────────────
let _envGeminiKey = '';
let _envGroqKey = '';
let _envGitHubToken = '';

const Keys = {
  getGemini: () => _envGeminiKey || Store.get('gemini_key', ''),
  getGroq: () => _envGroqKey || Store.get('groq_key', ''),
  getGitHub: () => _envGitHubToken || Store.get('github_token', ''),
  setGemini: (k) => Store.set('gemini_key', k),
  setGroq: (k) => Store.set('groq_key', k),
  setGitHub: (k) => Store.set('github_token', k),
  hasGemini: () => !!(_envGeminiKey || Store.get('gemini_key', '')),
  hasGroq: () => !!(_envGroqKey || Store.get('groq_key', '')),

  async loadEnv() {
    try {
      const res = await fetch('.env');
      if (!res.ok) return;
      const text = await res.text();
      const lines = text.split('\n');
      for (const line of lines) {
        const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
        if (match) {
          const key = match[1];
          let val = (match[2] || '').trim();
          if (val.startsWith('"') && val.endsWith('"')) {
            val = val.slice(1, -1);
          } else if (val.startsWith("'") && val.endsWith("'")) {
            val = val.slice(1, -1);
          }
          if (key === 'GEMINI_KEY' || key === 'GEMINI_API_KEY') {
            _envGeminiKey = val;
          } else if (key === 'GROQ_KEY' || key === 'GROQ_API_KEY') {
            _envGroqKey = val;
          } else if (key === 'GITHUB_TOKEN' || key === 'GITHUB_PAT') {
            _envGitHubToken = val;
          }
        }
      }
    } catch (err) {
      console.warn('Failed to load .env file:', err);
    }
  }
};

// ── Model Configurations ──────────────────────────────────────
const MODEL_CONFIG = {
  bugHunter: "llama-3.3-70b-versatile",
  securityAuditor: "llama-3.3-70b-versatile",
  qualityReviewer: "llama-3.3-70b-versatile",
  contributionFinder: "llama-3.3-70b-versatile",
  reportSynthesizer: "gemini-2.5-flash",
  issueExplainer: "llama-3.3-70b-versatile",
  fileSummarizer: "llama-3.3-70b-versatile"
};

// ── Summaries Cache Helper ───────────────────────────────────
const SummariesCache = {
  get: (repoUrl, commitHash) => {
    const data = Store.get('summaries_cache');
    if (data && data.repo_url === repoUrl && data.commit_hash === commitHash) {
      return data.files || {};
    }
    return {};
  },
  set: (repoUrl, commitHash, files) => {
    Store.set('summaries_cache', {
      repo_url: repoUrl,
      commit_hash: commitHash,
      timestamp: Date.now(),
      files: files
    });
  }
};

// ── State ─────────────────────────────────────────────────────
const AppState = {
  currentRepo: null,      // { owner, repo }
  repoData: null,         // GitHub API metadata
  repoTree: null,         // file tree
  repoIssues: [],         // open issues
  repoLanguages: {},      // language breakdown
  repoContributors: [],
  repoReadme: '',
  ingestContent: '',      // Gitingest text digest
  findings: null,         // AI analysis results
  selectedIssue: null,    // currently selected issue
  issuePlan: null,        // AI fix plan for selected issue
  prDraft: null,          // AI PR draft
  recentRepos: [],        // [{owner, repo, timestamp, stars}]
  analysisProgress: {},   // step → status
  virtualFS: {},          // Virtual filesystem: path -> { content, type, etc }
  summariesCache: {},     // In-memory version of file summaries cache
};

// ── Toast notifications ───────────────────────────────────────
const Toast = {
  show(msg, type = 'info', duration = 3500) {
    const container = document.getElementById('toast-container');
    const icons = {
      success: `<svg width="16" height="16" fill="none" stroke="#00c896" stroke-width="2" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
      error: `<svg width="16" height="16" fill="none" stroke="#e05c5c" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
      warning: `<svg width="16" height="16" fill="none" stroke="#f0a500" stroke-width="2" viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>`,
      info: `<svg width="16" height="16" fill="none" stroke="#3b9ede" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    };
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.innerHTML = `<span class="toast-icon">${icons[type] || icons.info}</span><span class="toast-msg">${msg}</span>`;
    container.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(20px)'; t.style.transition = '0.25s'; setTimeout(() => t.remove(), 250); }, duration);
  }
};

// ── Formatting helpers ────────────────────────────────────────
const Format = {
  number: (n) => {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
    return String(n);
  },
  date: (iso) => {
    const d = new Date(iso);
    const now = new Date();
    const diff = now - d;
    const mins = Math.floor(diff / 60000);
    const hrs = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (mins < 60) return `${mins}m ago`;
    if (hrs < 24) return `${hrs}h ago`;
    if (days < 30) return `${days}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  },
  bytes: (b) => {
    if (b < 1024) return b + ' B';
    if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1048576).toFixed(1) + ' MB';
  },
  truncate: (str, max = 80) => str && str.length > max ? str.slice(0, max) + '…' : (str || ''),
  parseGitHubUrl: (url) => {
    try {
      url = url.trim().replace(/\/$/, '').replace(/\.git$/, '');
      const match = url.match(/github\.com[/:]([^/]+)\/([^/?\s#]+)/);
      if (match) return { owner: match[1], repo: match[2] };
    } catch {}
    return null;
  },
  labelClass: (label) => {
    const n = (label || '').toLowerCase();
    if (n.includes('good first') || n.includes('beginner') || n.includes('starter')) return 'good-first';
    if (n.includes('bug') || n.includes('fix') || n.includes('error')) return 'bug';
    if (n.includes('enhancement') || n.includes('feature') || n.includes('improve')) return 'enhancement';
    if (n.includes('help wanted')) return 'help-wanted';
    if (n.includes('doc') || n.includes('readme')) return 'documentation';
    return '';
  },
  severityClass: (sev) => {
    const s = (sev || '').toLowerCase();
    if (s.includes('critical')) return 'critical';
    if (s.includes('high')) return 'high';
    if (s.includes('medium') || s.includes('moderate')) return 'medium';
    if (s.includes('low') || s.includes('info')) return 'low';
    return 'info';
  }
};

// ── Recent Repos ──────────────────────────────────────────────
const RecentRepos = {
  get: () => Store.get('recent_repos', []),
  add: (owner, repo, meta = {}) => {
    let list = RecentRepos.get();
    list = list.filter(r => !(r.owner === owner && r.repo === repo));
    list.unshift({ owner, repo, timestamp: Date.now(), ...meta });
    if (list.length > 10) list = list.slice(0, 10);
    Store.set('recent_repos', list);
  },
  clear: () => Store.remove('recent_repos'),
};

// ── DOM helpers ───────────────────────────────────────────────
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

function setHTML(selector, html) {
  const node = typeof selector === 'string' ? $(selector) : selector;
  if (node) node.innerHTML = html;
}

// ── Clipboard ─────────────────────────────────────────────────
async function copyToClipboard(text, label = 'Text') {
  try { await navigator.clipboard.writeText(text); Toast.show(`${label} copied!`, 'success', 2000); }
  catch { Toast.show('Copy failed', 'error'); }
}

// ── Loading skeleton ──────────────────────────────────────────
function skeletonCards(n = 3, cls = '') {
  return Array.from({length: n}, () =>
    `<div class="card ${cls}" style="margin-bottom:12px"><div class="card-body">
      <div class="skeleton" style="height:14px;width:60%;margin-bottom:10px"></div>
      <div class="skeleton" style="height:10px;width:90%;margin-bottom:6px"></div>
      <div class="skeleton" style="height:10px;width:75%;margin-bottom:6px"></div>
      <div class="skeleton" style="height:10px;width:50%"></div>
    </div></div>`
  ).join('');
}

// ── Escape HTML ───────────────────────────────────────────────
function esc(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Debounce ──────────────────────────────────────────────────
function debounce(fn, ms) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// ── Language Colors ───────────────────────────────────────────
const LANG_COLORS = {
  JavaScript: '#f1e05a', Python: '#3572A5', TypeScript: '#3178c6', Java: '#b07219',
  Go: '#00ADD8', Rust: '#dea584', C: '#555555', 'C++': '#f34b7d', Ruby: '#701516',
  PHP: '#4F5D95', Swift: '#ffac45', Kotlin: '#A97BFF', CSS: '#563d7c',
  HTML: '#e34c26', Shell: '#89e051', Dockerfile: '#384d54', Vue: '#41b883',
  Svelte: '#ff3e00', Dart: '#00B4AB', R: '#198CE7', Scala: '#c22d40',
  Elixir: '#6e4a7e', Haskell: '#5e5086', Lua: '#000080', default: '#6b7fa3'
};
function langColor(lang) { return LANG_COLORS[lang] || LANG_COLORS.default; }

// ── Event Bus ─────────────────────────────────────────────────
const EventBus = {
  _listeners: {},
  on(event, fn) { (this._listeners[event] = this._listeners[event] || []).push(fn); },
  off(event, fn) { if (this._listeners[event]) this._listeners[event] = this._listeners[event].filter(f => f !== fn); },
  emit(event, data) { (this._listeners[event] || []).forEach(fn => fn(data)); }
};

// ── Global No-Repo Renderer ──────────────────────────────────
function renderNoRepo(pageTitle, message) {
  return `
<div class="page-header">
  <div>
    <h1 class="page-title">${esc(pageTitle)}</h1>
    <p class="page-subtitle">${esc(message)}</p>
  </div>
</div>
<div class="page-body">
  <div style="max-width:500px;margin:40px auto;text-align:center">
    <div style="width:64px;height:64px;background:var(--bg-card);border:2px solid var(--border);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 20px;color:var(--text-muted)">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
    </div>
    <h2 style="font-size:18px;font-weight:700;color:var(--text-primary);margin-bottom:8px">No Active Repository</h2>
    <p style="font-size:13px;color:var(--text-muted);margin-bottom:20px">Please enter a repository URL on the overview page or below to start analysis.</p>
    <div class="repo-input-bar" style="margin:0 0 14px">
      <svg class="repo-input-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22"/></svg>
      <input type="url" id="no-repo-url" class="repo-url-input" placeholder="https://github.com/owner/repository" onkeydown="if(event.key==='Enter') startAnalysisFromNoRepo()" />
      <button class="btn-primary" onclick="startAnalysisFromNoRepo()">Analyze</button>
    </div>
  </div>
</div>`;
}

function startAnalysisFromNoRepo() {
  const url = document.getElementById('no-repo-url')?.value?.trim();
  if (!url) { Toast.show('Please enter a GitHub URL', 'warning'); return; }
  const parsed = Format.parseGitHubUrl(url);
  if (!parsed) { Toast.show('Invalid GitHub URL', 'error'); return; }
  startAnalysis(parsed.owner, parsed.repo);
}

window.renderNoRepo = renderNoRepo;
window.startAnalysisFromNoRepo = startAnalysisFromNoRepo;
