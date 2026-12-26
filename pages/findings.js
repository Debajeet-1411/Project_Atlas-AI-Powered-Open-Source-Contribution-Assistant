/* ============================================================
   Project-Atlas — AI Findings Page
   (Potential bugs, security, performance, code quality)
   ============================================================ */

function renderFindings() {
  if (!AppState.currentRepo) return renderNoRepo('AI Findings', 'Analyze a repository to surface potential issues.');

  const { owner, repo } = AppState.currentRepo;
  const findings = AppState.findings;

  if (!findings || AppState.runningJob) {
    return renderFindingsEmpty(owner, repo);
  }

  const all = findings.findings || [];
  const bugs = all.filter(f => f.category === 'bug');
  const security = all.filter(f => f.category === 'security');
  const contributions = all.filter(f => f.category === 'contribution');
  const coverage = findings.coverage || {};
  const quality = all.filter(f => f.category === 'code_quality');

  return `
<div class="page-header">
  <div>
    <h1 class="page-title">AI Findings</h1>
    <p class="page-subtitle">Potential issues detected in ${esc(owner)}/${esc(repo)} — All findings are probabilistic, not confirmed</p>
  </div>
  <div class="page-actions">
    <button class="btn-secondary" onclick="runFindingsAnalysis()">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 102.13-9.36L1 10"/></svg>
      Re-analyze
    </button>
  </div>
</div>
<div class="page-body">
  <!-- Summary stats -->
  <div class="stats-grid mb-20" style="grid-template-columns:repeat(5,1fr)">
    ${[
      { label: 'Total Findings', value: all.length, color: 'var(--text-primary)' },
      { label: 'Critical/High', value: all.filter(f=>['Critical','High'].includes(f.severity)).length, color: 'var(--danger)' },
      { label: 'Medium', value: all.filter(f=>f.severity==='Medium').length, color: 'var(--warning)' },
      { label: 'Low/Info', value: all.filter(f=>['Low','Info'].includes(f.severity)).length, color: 'var(--success)' },
      { label: 'Score (scanned files)', value: findings.healthScore ?? '—', color: 'var(--primary)' },
    ].map(s => `
      <div class="stat-card">
        <span class="stat-label">${s.label}</span>
        <span class="stat-value" style="font-size:22px;color:${s.color}">${s.value}</span>
      </div>`).join('')}
  </div>

  ${findings.summary?.topRisk ? `
  <div style="background:var(--warning-bg);border:1px solid rgba(240,165,0,.2);border-radius:var(--radius-md);padding:14px 18px;margin-bottom:20px;display:flex;align-items:center;gap:10px">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--warning)" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
    <div>
      <div style="font-size:11px;font-weight:700;color:var(--warning);text-transform:uppercase;letter-spacing:.05em">Highest Risk Area</div>
      <div style="font-size:13px;color:var(--text-secondary)">${esc(findings.summary.topRisk)}</div>
    </div>
  </div>` : ''}

  <div style="background:var(--bg-card);border:1px solid ${coverage.errors?.length ? 'rgba(240,165,0,.4)' : 'var(--border)'};border-radius:var(--radius-md);padding:12px 18px;margin-bottom:20px;font-size:12px;color:var(--text-secondary);line-height:1.7">
    <strong style="color:var(--text-primary)">Coverage:</strong> ${coverage.succeeded ?? 0} of ${coverage.planned ?? 0} scans finished, reading ${coverage.filesScanned ?? 0} of ${coverage.sourceFiles ?? 0} source files. ${(findings.rejected || []).length} findings were rejected during checking.
    ${coverage.errors?.length ? `<details style="margin-top:4px"><summary style="cursor:pointer;color:var(--warning)">${coverage.errors.length} scans failed</summary>${coverage.errors.map(e => `<div>• ${esc(e)}</div>`).join('')}</details>` : ''}
    ${findings.rejected?.length ? `<details style="margin-top:4px"><summary style="cursor:pointer">See rejected findings</summary>${findings.rejected.map(f => `<div>• <strong>${esc(f.title)}</strong> (${esc(f.file)}): ${esc(f.rejectedBecause)}</div>`).join('')}</details>` : ''}
  </div>

  <!-- Category filter -->
  <div class="tabs mb-20" id="findings-tabs">
    <button class="tab active" onclick="showFindingsCategory('all', this)">All (${all.length})</button>
    <button class="tab" onclick="showFindingsCategory('bug', this)">🐛 Potential Bugs (${bugs.length})</button>
    <button class="tab" onclick="showFindingsCategory('security', this)">🔒 Security (${security.length})</button>
    
    <button class="tab" onclick="showFindingsCategory('code_quality', this)">🧹 Code Quality (${quality.length})</button>
    <button class="tab" onclick="showFindingsCategory('contribution', this)">✨ Starter Tasks (${contributions.length})</button>
  </div>

  <!-- Finding Cards -->
  <div id="findings-list" style="display:flex;flex-direction:column;gap:10px">
    ${all.length ? all.map(f => renderFindingCard(f)).join('') : '<div class="empty-state"><p class="empty-state-subtitle">No findings survived checking in the scanned files.</p></div>'}
  </div>
</div>`;
}

function renderFindingsEmpty(owner, repo) {
  return `
<div class="page-header">
  <div>
    <h1 class="page-title">AI Findings</h1>
    <p class="page-subtitle">Potential bugs, security risks, performance issues, and code quality problems</p>
  </div>
</div>
<div class="page-body">
  <div style="max-width:500px;margin:40px auto;text-align:center">
    <div style="width:64px;height:64px;background:var(--warning-bg);border:2px solid var(--warning);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 20px;color:var(--warning)">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
    </div>
    <h2 style="font-size:18px;font-weight:700;color:var(--text-primary);margin-bottom:8px">Run AI Findings Analysis</h2>
    <p style="font-size:13px;color:var(--text-muted);margin-bottom:8px">The AI will analyze source files and detect potential bugs, security risks, performance issues, and code quality problems.</p>
    <p style="font-size:11px;color:var(--text-muted);margin-bottom:20px;padding:8px;background:var(--bg-card);border-radius:var(--radius-sm);border:1px solid var(--border)">
      ⚠ All findings are <strong>potential issues</strong> with confidence scores — not confirmed bugs.
    </p>
    <button class="btn-primary" onclick="runFindingsAnalysis()" id="run-findings-btn" style="font-size:14px;padding:12px 24px">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
      Run AI Analysis
    </button>
    <div id="findings-loading" style="display:none;margin-top:20px">
      <div class="analysis-progress" style="max-width:1100px;margin:0 auto;background:transparent;border:none;box-shadow:none;padding:0">
        <div style="display:grid;grid-template-columns:1fr 1.3fr;gap:24px;align-items:start">
          
          <!-- LEFT COLUMN: PROGRESS MENU & STEP BARS (KEPT OPEN) -->
          <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:12px;padding:20px;text-align:left;box-shadow:var(--shadow-lg)">
            <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid var(--border)">
              <div class="spinner" style="width:20px;height:20px"></div>
              <div>
                <h3 style="font-size:15px;font-weight:700;color:var(--text-primary);margin:0">Analysis in Progress</h3>
                <p style="font-size:11px;color:var(--text-muted);margin:0">Free AI keys have low limits, so this can take several minutes</p>
              </div>
            </div>

            <div class="analysis-steps" id="findings-steps" style="display:flex;flex-direction:column;gap:10px">
              
              <!-- STEP 1 & 2 -->
              <div class="analysis-step pending" id="step-indexer" style="flex-direction:column;align-items:stretch;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid var(--border);border-radius:8px">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">1. Git Sync & Repository Indexing</span>
                  </div>
                  <span class="step-status-text" style="font-size:11px;color:var(--text-muted)">Waiting…</span>
                </div>
                <div class="step-progress-bar-container" style="height:5px;background:rgba(255,255,255,0.06);border-radius:3px;margin-top:8px;overflow:hidden">
                  <div class="step-progress-bar-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#00c896,#00e5ac);transition:width 0.4s ease"></div>
                </div>
                <div class="step-details" style="font-size:11px;color:var(--text-muted);margin-top:4px;font-family:var(--font-mono)"></div>
              </div>

              <div class="analysis-step pending" id="step-dependencies" style="flex-direction:column;align-items:stretch;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid var(--border);border-radius:8px">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">2. Import Graph</span>
                  </div>
                  <span class="step-status-text" style="font-size:11px;color:var(--text-muted)">Waiting…</span>
                </div>
                <div class="step-progress-bar-container" style="height:5px;background:rgba(255,255,255,0.06);border-radius:3px;margin-top:8px;overflow:hidden">
                  <div class="step-progress-bar-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#00c896,#00e5ac);transition:width 0.4s ease"></div>
                </div>
                <div class="step-details" style="font-size:11px;color:var(--text-muted);margin-top:4px;font-family:var(--font-mono)"></div>
              </div>

              <div class="analysis-step pending" id="step-prioritizer" style="flex-direction:column;align-items:stretch;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid var(--border);border-radius:8px">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">3. File Ranking</span>
                  </div>
                  <span class="step-status-text" style="font-size:11px;color:var(--text-muted)">Waiting…</span>
                </div>
                <div class="step-progress-bar-container" style="height:5px;background:rgba(255,255,255,0.06);border-radius:3px;margin-top:8px;overflow:hidden">
                  <div class="step-progress-bar-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#00c896,#00e5ac);transition:width 0.4s ease"></div>
                </div>
                <div class="step-details" style="font-size:11px;color:var(--text-muted);margin-top:4px;font-family:var(--font-mono)"></div>
              </div>

              <div class="analysis-step pending" id="step-summaries" style="flex-direction:column;align-items:stretch;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid var(--border);border-radius:8px">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">4. Planning Agent Strategy</span>
                  </div>
                  <span class="step-status-text" style="font-size:11px;color:var(--text-muted)">Waiting…</span>
                </div>
                <div class="step-progress-bar-container" style="height:5px;background:rgba(255,255,255,0.06);border-radius:3px;margin-top:8px;overflow:hidden">
                  <div class="step-progress-bar-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#00c896,#00e5ac);transition:width 0.4s ease"></div>
                </div>
                <div class="step-details" style="font-size:11px;color:var(--text-muted);margin-top:4px;font-family:var(--font-mono)"></div>
              </div>

              <div class="analysis-step pending" id="step-bugs" style="flex-direction:column;align-items:stretch;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid var(--border);border-radius:8px">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">5. Bug Hunter</span>
                  </div>
                  <span class="step-status-text" style="font-size:11px;color:var(--text-muted)">Waiting…</span>
                </div>
                <div class="step-progress-bar-container" style="height:5px;background:rgba(255,255,255,0.06);border-radius:3px;margin-top:8px;overflow:hidden">
                  <div class="step-progress-bar-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#9333ea,#c084fc);transition:width 0.4s ease"></div>
                </div>
                <div class="step-details" style="font-size:11px;color:var(--text-muted);margin-top:4px;font-family:var(--font-mono)"></div>
              </div>

              <div class="analysis-step pending" id="step-security" style="flex-direction:column;align-items:stretch;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid var(--border);border-radius:8px">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">6. Security Vulnerability Audit</span>
                  </div>
                  <span class="step-status-text" style="font-size:11px;color:var(--text-muted)">Waiting…</span>
                </div>
                <div class="step-progress-bar-container" style="height:5px;background:rgba(255,255,255,0.06);border-radius:3px;margin-top:8px;overflow:hidden">
                  <div class="step-progress-bar-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#f59e0b,#fbbf24);transition:width 0.4s ease"></div>
                </div>
                <div class="step-details" style="font-size:11px;color:var(--text-muted);margin-top:4px;font-family:var(--font-mono)"></div>
              </div>

              <div class="analysis-step pending" id="step-quality" style="flex-direction:column;align-items:stretch;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid var(--border);border-radius:8px">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">7. Code Quality & Maintainability</span>
                  </div>
                  <span class="step-status-text" style="font-size:11px;color:var(--text-muted)">Waiting…</span>
                </div>
                <div class="step-progress-bar-container" style="height:5px;background:rgba(255,255,255,0.06);border-radius:3px;margin-top:8px;overflow:hidden">
                  <div class="step-progress-bar-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#3b82f6,#60a5fa);transition:width 0.4s ease"></div>
                </div>
                <div class="step-details" style="font-size:11px;color:var(--text-muted);margin-top:4px;font-family:var(--font-mono)"></div>
              </div>

              <div class="analysis-step pending" id="step-contributions" style="flex-direction:column;align-items:stretch;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid var(--border);border-radius:8px">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">8. Contribution Opportunities</span>
                  </div>
                  <span class="step-status-text" style="font-size:11px;color:var(--text-muted)">Waiting…</span>
                </div>
                <div class="step-progress-bar-container" style="height:5px;background:rgba(255,255,255,0.06);border-radius:3px;margin-top:8px;overflow:hidden">
                  <div class="step-progress-bar-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#10b981,#34d399);transition:width 0.4s ease"></div>
                </div>
                <div class="step-details" style="font-size:11px;color:var(--text-muted);margin-top:4px;font-family:var(--font-mono)"></div>
              </div>

              <div class="analysis-step pending" id="step-report" style="flex-direction:column;align-items:stretch;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid var(--border);border-radius:8px">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="analysis-step-icon"><div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div></div>
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">9. Checking & Report</span>
                  </div>
                  <span class="step-status-text" style="font-size:11px;color:var(--text-muted)">Waiting…</span>
                </div>
                <div class="step-progress-bar-container" style="height:5px;background:rgba(255,255,255,0.06);border-radius:3px;margin-top:8px;overflow:hidden">
                  <div class="step-progress-bar-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#00c896,#00e5ac);transition:width 0.4s ease"></div>
                </div>
                <div class="step-details" style="font-size:11px;color:var(--text-muted);margin-top:4px;font-family:var(--font-mono)"></div>
              </div>

            </div>
          </div>

          <!-- RIGHT COLUMN: CONNECTED LIVE TERMINAL / LOGGER MENU -->
          <div style="background:#0a0e17;border:1px solid #1e293b;border-radius:12px;display:flex;flex-direction:column;height:700px;box-shadow:var(--shadow-lg);overflow:hidden;text-align:left">
            <div style="padding:14px 16px;background:#0f172a;border-bottom:1px solid #1e293b;display:flex;align-items:center;justify-content:space-between">
              <div style="display:flex;align-items:center;gap:8px">
                <div style="width:10px;height:10px;border-radius:50%;background:#ef4444"></div>
                <div style="width:10px;height:10px;border-radius:50%;background:#f59e0b"></div>
                <div style="width:10px;height:10px;border-radius:50%;background:#10b981"></div>
                <span style="font-size:12px;font-weight:700;color:#e2e8f0;margin-left:8px;font-family:var(--font-mono)">LIVE LOG</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px">
                <span style="background:rgba(16,185,129,0.15);color:#34d399;font-size:10px;font-weight:700;padding:3px 8px;border-radius:4px;border:1px solid rgba(16,185,129,0.3);display:flex;align-items:center;gap:4px">
                  <span style="width:6px;height:6px;border-radius:50%;background:#34d399;display:inline-block"></span> ACTIVE STREAM
                </span>
                <button onclick="cancelRunningJob()" style="background:transparent;border:1px solid #7f1d1d;color:#f87171;font-size:10px;padding:3px 8px;border-radius:4px;cursor:pointer">Cancel</button>
                <button onclick="clearTerminalLogs()" style="background:transparent;border:1px solid #334155;color:#94a3b8;font-size:10px;padding:3px 8px;border-radius:4px;cursor:pointer">Clear</button>
              </div>
            </div>
            
            <div id="live-terminal-logs" style="flex:1;padding:16px;overflow-y:auto;font-family:var(--font-mono);font-size:11px;line-height:1.7;color:#cbd5e1;display:flex;flex-direction:column;gap:8px;background:#0a0e17">
              <div class="log-entry" style="color:#64748b;border-left:2px solid #334155;padding-left:8px">[System] Starting...</div>
            </div>
            
            <div style="padding:10px 16px;background:#0f172a;border-top:1px solid #1e293b;display:flex;justify-content:space-between;font-size:11px;color:#94a3b8;font-family:var(--font-mono)">
              <span id="term-progress">0%</span>
            </div>
          </div>

        </div>
      </div>
    </div>
  </div>
</div>`;
}

const LOG_STYLE = {
  git: ['📦', '#38bdf8'], index: ['🗂', '#38bdf8'], plan: ['🧠', '#a78bfa'], bugs: ['🐛', '#e879f9'],
  security: ['🔒', '#fcd34d'], quality: ['🧹', '#60a5fa'], contributions: ['✨', '#34d399'],
  verify: ['✔', '#4ade80'], wait: ['⏳', '#94a3b8'], error: ['❌', '#f87171'], done: ['🎉', '#4ade80']
};

function addTerminalLog({ message, kind, timestamp }) {
  const term = document.getElementById('live-terminal-logs');
  if (!term) return;
  const [icon, color] = LOG_STYLE[kind] || ['▪', '#cbd5e1'];
  const entry = document.createElement('div');
  entry.className = 'log-entry';
  entry.style.cssText = `border-left:2px solid ${color};color:${color};padding-left:8px;word-break:break-word`;
  const time = new Date(timestamp).toLocaleTimeString([], { hour12: false });
  entry.innerHTML = `<span style="color:#64748b">[${time}]</span> ${icon} ${esc(message)}`;
  term.appendChild(entry);
  term.scrollTop = term.scrollHeight;
}

function clearTerminalLogs() {
  const term = document.getElementById('live-terminal-logs');
  if (term) term.innerHTML = `<div class="log-entry" style="color:#64748b;border-left:2px solid #334155;padding-left:8px">[System] Terminal logs cleared. Waiting for next event...</div>`;
}

function updateStepUI(stepId, status, details = '', progressPercent = null) {
  const el = document.getElementById('step-' + stepId);
  if (!el) return;
  
  el.className = `analysis-step ${status}`;
  const iconEl = el.querySelector('.analysis-step-icon');
  const statusEl = el.querySelector('.step-status-text');
  const barEl = el.querySelector('.step-progress-bar-fill');
  
  let iconHtml = '';
  if (status === 'active') {
    iconHtml = `<div class="spinner" style="width:14px;height:14px"></div>`;
    if (statusEl) { statusEl.textContent = 'In Progress…'; statusEl.style.color = '#00e5ac'; }
    if (barEl) {
      const p = progressPercent || 60;
      barEl.style.width = `${p}%`;
    }
  } else if (status === 'done') {
    iconHtml = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#00c896" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
    if (statusEl) { statusEl.textContent = 'Completed'; statusEl.style.color = '#00c896'; }
    if (barEl) barEl.style.width = '100%';
  } else if (status === 'skipped') {
    iconHtml = `<div style="width:14px;height:14px;border:2px dashed var(--border);border-radius:50%"></div>`;
    if (statusEl) { statusEl.textContent = 'Skipped'; statusEl.style.color = 'var(--text-muted)'; }
  } else if (status === 'error') {
    iconHtml = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;
    if (statusEl) { statusEl.textContent = 'Failed'; statusEl.style.color = 'var(--danger)'; }
    if (barEl) { barEl.style.width = '100%'; barEl.style.background = 'var(--danger)'; }
  } else {
    iconHtml = `<div style="width:14px;height:14px;border:2px solid var(--border);border-radius:50%"></div>`;
    if (statusEl) { statusEl.textContent = 'Waiting…'; statusEl.style.color = 'var(--text-muted)'; }
    if (barEl) barEl.style.width = '0%';
  }
  
  if (iconEl) iconEl.innerHTML = iconHtml;
  
  if (details) {
    let detailEl = el.querySelector('.step-details');
    if (!detailEl) {
      detailEl = document.createElement('div');
      detailEl.className = 'step-details';
      detailEl.style.fontSize = '11px';
      detailEl.style.color = 'var(--text-muted)';
      detailEl.style.marginTop = '4px';
      detailEl.style.fontFamily = 'var(--font-mono)';
      el.appendChild(detailEl);
    }
    detailEl.textContent = details;
  }
}


function renderFindingCard(finding) {
  window._findingsMap = window._findingsMap || {};
  window._findingsMap[finding.id] = finding;

  const sevClass = 'sev-' + Format.severityClass(finding.severity);
  const badgeClass = 'badge-' + Format.severityClass(finding.severity);
  const confidence = finding.confidence || 70;
  const confClass = confidence >= 80 ? '' : confidence >= 60 ? 'mid' : 'low';

  const categoryIcon = {
    bug: '🐛', security: '🔒', code_quality: '🧹', contribution: '✨'
  }[finding.category] || '⚠';

  return `
<div class="finding-card ${sevClass}" id="finding-${esc(finding.id)}" data-category="${esc(finding.category)}">
  <div class="finding-card-header">
    <div class="finding-title">${categoryIcon} ${esc(finding.title)}</div>
    <div class="finding-badges">
      <span class="badge-severity ${badgeClass}">${esc(finding.severity)}</span>
    </div>
  </div>

  <div class="finding-meta">
    <div class="finding-meta-item">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/></svg>
      <span class="finding-meta-label">File:</span>
      <span class="finding-meta-value" style="font-family:var(--font-mono);font-size:10px">${esc(finding.file || 'Unknown')}${finding.line ? `:${finding.line}` : ''}</span>
    </div>
    ${finding.function ? `<div class="finding-meta-item">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
      <span class="finding-meta-label">Function:</span>
      <span class="finding-meta-value" style="font-family:var(--font-mono);font-size:10px">${esc(finding.function)}</span>
    </div>` : ''}
  </div>

  <p class="finding-description">
    <span style="color:var(--warning);font-weight:600;font-size:10px;text-transform:uppercase;letter-spacing:.04em">Potential Issue: </span>
    ${esc(finding.description || '')}
  </p>

  ${finding.evidence ? `
  <div style="margin-bottom:10px">
    <div style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px">Evidence</div>
    <div class="code-block" style="font-size:11px;padding:8px 10px">${esc(finding.evidence)}</div>
  </div>` : ''}

  ${finding.reasoning ? `
  <div style="margin-bottom:10px">
    <div style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px">Reasoning</div>
    <p style="font-size:12px;color:var(--text-secondary);line-height:1.6">${esc(finding.reasoning)}</p>
  </div>` : ''}

  <div class="confidence-bar">
    <span class="confidence-label">Confidence</span>
    <div class="confidence-track">
      <div class="confidence-fill ${confClass}" style="width:${confidence}%"></div>
    </div>
    <span class="confidence-pct">${confidence}%</span>
  </div>

  ${finding.suggestedInvestigation ? `
  <div class="finding-action">
    <div class="finding-action-label">Suggested Investigation</div>
    ${esc(finding.suggestedInvestigation)}
  </div>` : ''}

  <div style="margin-top:14px; display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border); padding-top:12px">
    <span style="font-size:10px; color:var(--text-muted); font-style:italic">${finding.verification === 'reviewed' ? '✓ Quote found in the file, second review agreed' : '✓ Quote found in the file. Second review did not run'}${finding.carriedOver ? ' (from an earlier scan)' : ''}</span>
    <button onclick="showExplainWhyModal('${esc(finding.id)}')" class="btn-secondary" style="font-size:11px; padding:5px 12px; display:flex; align-items:center; gap:6px; background:rgba(147, 51, 234, 0.1); color:#c084fc; border:1px solid rgba(147, 51, 234, 0.3); border-radius:6px; cursor:pointer; font-weight:600; transition:all 0.2s">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      Explain Why
    </button>
    <button onclick="planFixForFinding('${esc(finding.id)}')" class="btn-primary" style="font-size:11px;padding:5px 12px">Plan a Fix →</button>
  </div>
</div>`;
}

function showFindingsCategory(category, btn) {
  document.querySelectorAll('#findings-tabs .tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');

  document.querySelectorAll('.finding-card').forEach(card => {
    if (category === 'all' || card.dataset.category === category) {
      card.style.display = '';
    } else {
      card.style.display = 'none';
    }
  });
}

/** Put a saved report into the page state. Returns false if there is none. */
async function loadSavedResults(owner, repo) {
  const report = await ApiClient.getReport(owner, repo);
  if (!report?.coverage) return false; // none yet, or saved by an older version
  AppState.findings = {
    ...report,
    summary: {
      totalFindings: report.findings.length,
      topRisk: report.findings.find(f => f.severity === 'High' && f.type !== 'contribution')?.title || ''
    }
  };
  AppState.codeOpportunities = report.findings.filter(f => f.type === 'contribution');
  AppState.virtualFS = {};
  for (const [path, content] of Object.entries(await ApiClient.getFiles(owner, repo))) {
    AppState.virtualFS[path] = { path, content, type: path.endsWith('.json') ? 'json' : 'markdown' };
  }
  return true;
}

function drawJob(state) {
  for (const [name, step] of Object.entries(state.steps || {})) updateStepUI(name, step.state, step.detail, step.percent);
  const total = document.getElementById('term-progress');
  if (total) total.textContent = `${state.progress || 0}%`;
}

function showProgressView() {
  const btn = document.getElementById('run-findings-btn');
  const loading = document.getElementById('findings-loading');
  if (btn) btn.style.display = 'none';
  if (loading) {
    loading.style.display = '';
    loading.parentElement.style.maxWidth = '1100px';
  }
}

// Coming back to this page during a run redraws the progress so far
EventBus.on('page:rendered', (page) => {
  const running = AppState.runningJob;
  if (page !== 'findings' || !running) return;
  showProgressView();
  clearTerminalLogs();
  running.logs.forEach(addTerminalLog);
  drawJob(running.state);
});

async function runFindingsAnalysis() {
  if (!AppState.currentRepo) { Toast.show('No repository loaded', 'warning'); return; }
  if (!Keys.hasAny()) { showSettingsModal(); return; }
  if (AppState.runningJob) return;

  const { owner, repo } = AppState.currentRepo;
  try {
    const job = await ApiClient.startAnalysis(owner, repo);
    AppState.runningJob = { id: job.id, logs: [], state: job };
    renderPage('findings');

    window._jobUnsub = ApiClient.subscribeToJob(job.id, (state) => {
      const running = AppState.runningJob;
      if (!running) return;
      running.state = state;
      if (state.replay) { // first message, or a reconnect: start the log again
        running.logs = state.logs || [];
        clearTerminalLogs();
        running.logs.forEach(addTerminalLog);
      } else if (state.log) {
        running.logs.push(state.log);
        addTerminalLog(state.log);
      }
      drawJob(state);
    }, async (state) => {
      AppState.runningJob = null;
      window._jobUnsub = null;
      if (state.status === 'completed') {
        await loadSavedResults(owner, repo).catch(e => Toast.show(e.message, 'error'));
        Toast.show(`Analysis finished: ${AppState.findings?.findings.length || 0} findings.`, 'success');
      } else {
        Toast.show(state.error || 'The analysis stopped.', state.status === 'cancelled' ? 'warning' : 'error', 9000);
      }
      if (location.hash === '#findings' || document.getElementById('findings-loading')) renderPage('findings');
    });
  } catch (err) {
    AppState.runningJob = null;
    Toast.show(err.message, 'error', 7000);
  }
}

async function cancelRunningJob() {
  if (AppState.runningJob) await ApiClient.cancelJob(AppState.runningJob.id).catch(e => Toast.show(e.message, 'error'));
}

function planFixForFinding(id) {
  const f = (AppState.findings?.findings || []).find(x => x.id === id);
  if (!f) return;
  AppState.selectedIssue = { title: f.title, body: f.description, file: f.file, line: f.line, labels: [] };
  AppState.issuePlan = null;
  AppState.prDraft = null;
  goTo('fixer');
}

window.loadSavedResults = loadSavedResults;
window.cancelRunningJob = cancelRunningJob;
window.planFixForFinding = planFixForFinding;

function showExplainWhyModal(findingId) {
  const finding = (window._findingsMap && window._findingsMap[findingId]) || {};
  
  let modal = document.getElementById('explain-why-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'explain-why-modal';
    modal.className = 'modal-backdrop';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.8);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(4px);';
    document.body.appendChild(modal);
  }

  const defaultTitles = ['Root Cause & Trigger', 'Execution & Propagation', 'State Mutation / Data Flow', 'Vulnerability / Failure Impact', 'Further Escalation'];
  const steps = finding.evidenceChain && finding.evidenceChain.length > 0
    ? finding.evidenceChain.map((s, idx) => {
        const stepNum = (typeof s === 'object' && s && s.step) ? s.step : (idx + 1);
        const actionTitle = typeof s === 'string' ? (defaultTitles[idx] || `Propagation Step ${idx + 1}`) : (s.action || s.title || `Step ${idx + 1}: Evidence`);
        const stepText = typeof s === 'string' ? s : (s.details || s.evidence || s.description || s.statement || JSON.stringify(s));
        return `
      <div style="display:flex; gap:14px; position:relative; padding-bottom:20px;">
        ${idx < finding.evidenceChain.length - 1 ? `<div style="position:absolute; left:15px; top:32px; bottom:0; width:2px; background:linear-gradient(to bottom, #9333ea, #6366f1);"></div>` : ''}
        <div style="width:32px; height:32px; border-radius:50%; background:linear-gradient(135deg, #9333ea, #6366f1); color:white; font-weight:700; font-size:13px; display:flex; align-items:center; justify-content:center; flex-shrink:0; box-shadow:0 0 10px rgba(147,51,234,0.4);">${stepNum}</div>
        <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:10px; padding:12px 16px; flex-grow:1; box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);">
          <div style="font-weight:700; color:#f3f4f6; font-size:13px; margin-bottom:8px; display:flex; align-items:center; gap:6px;">
            <span style="color:#c084fc; font-size:10px;">▶</span> ${esc(actionTitle)}
          </div>
          <div style="font-size:12.5px; color:#cbd5e1; font-family:var(--font-mono); background:rgba(0,0,0,0.3); padding:10px 12px; border-radius:6px; border:1px solid rgba(255,255,255,0.06); line-height:1.6; word-break:break-word;">${esc(stepText)}</div>
        </div>
      </div>
    `;
      }).join('')
    : `
      <div style="display:flex; gap:14px; position:relative; padding-bottom:20px;">
        <div style="width:32px; height:32px; border-radius:50%; background:#9333ea; color:white; font-weight:700; font-size:13px; display:flex; align-items:center; justify-content:center; flex-shrink:0;">1</div>
        <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:10px; padding:12px 16px; flex-grow:1;">
          <div style="font-weight:700; color:var(--text-primary); font-size:13px;">Observation & Evidence</div>
          <div style="font-size:12px; color:var(--text-secondary); margin-top:4px;">${esc(finding.evidence || finding.description || 'No direct snippet.')}</div>
        </div>
      </div>
      <div style="display:flex; gap:14px; position:relative;">
        <div style="width:32px; height:32px; border-radius:50%; background:#6366f1; color:white; font-weight:700; font-size:13px; display:flex; align-items:center; justify-content:center; flex-shrink:0;">2</div>
        <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:10px; padding:12px 16px; flex-grow:1;">
          <div style="font-weight:700; color:var(--text-primary); font-size:13px;">Architectural Reasoning</div>
          <div style="font-size:12px; color:var(--text-secondary); margin-top:4px;">${esc(finding.reasoning || 'Verified against project structure.')}</div>
        </div>
      </div>
    `;

  modal.innerHTML = `
    <div style="background:#111827; border:1px solid #374151; border-radius:16px; width:100%; max-width:650px; max-height:85vh; overflow-y:auto; box-shadow:0 25px 50px -12px rgba(0,0,0,0.7); display:flex; flex-direction:column;">
      <div style="padding:20px 24px; border-bottom:1px solid #374151; display:flex; justify-content:space-between; align-items:center; position:sticky; top:0; background:#111827; z-index:10;">
        <div>
          <span style="font-size:11px; font-weight:700; color:#c084fc; text-transform:uppercase; letter-spacing:0.05em; display:block; margin-bottom:2px;">Explain Why — Evidence & Reasoning Chain</span>
          <h3 style="font-size:18px; font-weight:800; color:white; margin:0;">${esc(finding.title || 'Potential Issue')}</h3>
        </div>
        <button onclick="closeExplainWhyModal()" style="background:transparent; border:none; color:#9ca3af; font-size:24px; cursor:pointer; padding:4px;">&times;</button>
      </div>
      
      <div style="padding:24px;">
        <div style="margin-bottom:20px; display:flex; gap:12px; flex-wrap:wrap;">
          <span style="background:#1f2937; border:1px solid #374151; padding:4px 10px; border-radius:6px; font-size:11px; color:#e5e7eb; font-family:var(--font-mono);">📁 ${esc(finding.file || 'unknown')}</span>
          ${finding.function ? `<span style="background:#1f2937; border:1px solid #374151; padding:4px 10px; border-radius:6px; font-size:11px; color:#e5e7eb; font-family:var(--font-mono);">λ ${esc(finding.function)}</span>` : ''}
          <span style="background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.3); color:#34d399; padding:4px 10px; border-radius:6px; font-size:11px; font-weight:700;">Confidence: ${finding.confidence || 75}%</span>
        </div>

        <h4 style="font-size:13px; font-weight:700; color:#9ca3af; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:16px;">Execution Chain of Evidence:</h4>
        <div style="margin-left:4px;">
          ${steps}
        </div>
      </div>
      
      <div style="padding:16px 24px; border-top:1px solid #374151; background:#1f2937; display:flex; justify-content:flex-end; border-bottom-left-radius:16px; border-bottom-right-radius:16px;">
        <button onclick="closeExplainWhyModal()" style="padding:8px 20px; background:linear-gradient(to right, #9333ea, #6366f1); color:white; border:none; border-radius:8px; font-weight:600; font-size:13px; cursor:pointer; shadow:0 4px 6px -1px rgba(0,0,0,0.1);">Got It, Close</button>
      </div>
    </div>
  `;
  modal.style.display = 'flex';
}

function closeExplainWhyModal() {
  const modal = document.getElementById('explain-why-modal');
  if (modal) modal.style.display = 'none';
}

window.showFindingsCategory = showFindingsCategory;
window.runFindingsAnalysis = runFindingsAnalysis;
window.showExplainWhyModal = showExplainWhyModal;
window.closeExplainWhyModal = closeExplainWhyModal;
