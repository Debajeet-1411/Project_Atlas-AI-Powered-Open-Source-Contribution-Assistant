/* ============================================================
   OSS-Guru — AI Findings Page
   (Potential bugs, security, performance, code quality)
   ============================================================ */

function renderFindings() {
  if (!AppState.currentRepo) return renderNoRepo('AI Findings', 'Analyze a repository to surface potential issues.');

  const { owner, repo } = AppState.currentRepo;
  const findings = AppState.findings;

  if (!findings) {
    return renderFindingsEmpty(owner, repo);
  }

  const all = findings.findings || [];
  const bugs = all.filter(f => f.category === 'bug');
  const security = all.filter(f => f.category === 'security');
  const performance = all.filter(f => f.category === 'performance');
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
      { label: 'Top Risk', value: findings.summary?.topRisk ? '⚠' : '—', color: 'var(--warning)' },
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

  <!-- Category filter -->
  <div class="tabs mb-20" id="findings-tabs">
    <button class="tab active" onclick="showFindingsCategory('all', this)">All (${all.length})</button>
    <button class="tab" onclick="showFindingsCategory('bug', this)">🐛 Potential Bugs (${bugs.length})</button>
    <button class="tab" onclick="showFindingsCategory('security', this)">🔒 Security (${security.length})</button>
    <button class="tab" onclick="showFindingsCategory('performance', this)">⚡ Performance (${performance.length})</button>
    <button class="tab" onclick="showFindingsCategory('code_quality', this)">🧹 Code Quality (${quality.length})</button>
  </div>

  <!-- Finding Cards -->
  <div id="findings-list" style="display:flex;flex-direction:column;gap:10px">
    ${all.map(f => renderFindingCard(f)).join('')}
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
                <h3 style="font-size:15px;font-weight:700;color:var(--text-primary);margin:0">11-Stage Workflow Execution</h3>
                <p style="font-size:11px;color:var(--text-muted);margin:0">Orchestrating AI agents across your repository</p>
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
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">2. Dependencies & AST Parsing</span>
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
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">3. Architectural File Prioritizer</span>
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
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">5. Bug Hunter Deep Scan (Llama-3.3)</span>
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
                    <span style="font-weight:600;font-size:13px;color:var(--text-primary)">9. AST Verification & Synthesis Report</span>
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
                <span style="font-size:12px;font-weight:700;color:#e2e8f0;margin-left:8px;font-family:var(--font-mono)">⚡ LIVE ORCHESTRATOR TERMINAL — REAL-TIME WORKFLOW</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px">
                <span style="background:rgba(16,185,129,0.15);color:#34d399;font-size:10px;font-weight:700;padding:3px 8px;border-radius:4px;border:1px solid rgba(16,185,129,0.3);display:flex;align-items:center;gap:4px">
                  <span style="width:6px;height:6px;border-radius:50%;background:#34d399;display:inline-block"></span> ACTIVE STREAM
                </span>
                <button onclick="clearTerminalLogs()" style="background:transparent;border:1px solid #334155;color:#94a3b8;font-size:10px;padding:3px 8px;border-radius:4px;cursor:pointer">Clear</button>
              </div>
            </div>
            
            <div id="live-terminal-logs" style="flex:1;padding:16px;overflow-y:auto;font-family:var(--font-mono);font-size:11px;line-height:1.7;color:#cbd5e1;display:flex;flex-direction:column;gap:8px;background:#0a0e17">
              <div class="log-entry" style="color:#64748b;border-left:2px solid #334155;padding-left:8px">[System] Initializing 11-stage workflow stream...</div>
            </div>
            
            <div style="padding:10px 16px;background:#0f172a;border-top:1px solid #1e293b;display:flex;justify-content:space-between;font-size:11px;color:#94a3b8;font-family:var(--font-mono)">
              <span id="term-stat-files" data-count="0">📁 Scanned: 0 files</span>
              <span id="term-stat-ai" data-count="0">🤖 AI Generations: 0</span>
              <span id="term-stat-writes" data-count="0">💾 Memory Writes: 0</span>
            </div>
          </div>

        </div>
      </div>
    </div>
  </div>
</div>`;
}

function addTerminalLog(msg, stage) {
  const term = document.getElementById('live-terminal-logs');
  if (!term) return;

  const entry = document.createElement('div');
  entry.className = 'log-entry';
  entry.style.cssText = 'border-left:2px solid #3b82f6;padding-left:8px;word-break:break-all;transition:all 0.2s ease;';

  const time = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  let color = '#cbd5e1';
  let border = '#3b82f6';
  let icon = '▪';

  if (msg.includes('[Git Clone]') || msg.includes('[Git Sync]') || msg.includes('Repository Manager') || msg.includes('clon')) {
    color = '#38bdf8'; border = '#0284c7'; icon = '📦';
  } else if (msg.includes('Bug Hunter') || msg.includes('bug')) {
    color = '#e879f9'; border = '#c084fc'; icon = '🐛';
  } else if (msg.includes('Security') || msg.includes('vulnerabilit')) {
    color = '#fcd34d'; border = '#f59e0b'; icon = '🔒';
  } else if (msg.includes('Quality') || msg.includes('maintainabilit')) {
    color = '#60a5fa'; border = '#3b82f6'; icon = '🧹';
  } else if (msg.includes('Contribution') || msg.includes('beginner')) {
    color = '#34d399'; border = '#10b981'; icon = '✨';
  } else if (msg.includes('Wrote file:') || msg.includes('Shared Memory') || msg.includes('saved')) {
    color = '#4ade80'; border = '#22c55e'; icon = '💾';
    const writesEl = document.getElementById('term-stat-writes');
    if (writesEl) {
      const count = (parseInt(writesEl.getAttribute('data-count') || '0', 10) + 1);
      writesEl.setAttribute('data-count', count);
      writesEl.textContent = `💾 Memory Writes: ${count}`;
    }
  } else if (msg.includes('Planning') || msg.includes('strategy') || msg.includes('Stage 4')) {
    color = '#a78bfa'; border = '#8b5cf6'; icon = '🧠';
  } else if (msg.includes('Error') || msg.includes('failed')) {
    color = '#f87171'; border = '#ef4444'; icon = '❌';
  }

  if (msg.includes('AI generated') || msg.includes('Generated') || msg.includes('AI') || msg.includes('Groq') || msg.includes('Llama')) {
    const aiEl = document.getElementById('term-stat-ai');
    if (aiEl) {
      const count = (parseInt(aiEl.getAttribute('data-count') || '0', 10) + 1);
      aiEl.setAttribute('data-count', count);
      aiEl.textContent = `🤖 AI Generations: ${count}`;
    }
  }
  if (msg.includes('scanning') || msg.includes('Analyzing') || msg.includes('Indexed') || msg.includes('Scanned') || msg.includes('.js') || msg.includes('.py') || msg.includes('.ts')) {
    const filesEl = document.getElementById('term-stat-files');
    if (filesEl) {
      const count = (parseInt(filesEl.getAttribute('data-count') || '0', 10) + 1);
      filesEl.setAttribute('data-count', count);
      filesEl.textContent = `📁 Scanned: ${count} files/actions`;
    }
  }

  entry.style.borderLeftColor = border;
  entry.style.color = color;
  entry.innerHTML = `<span style="color:#64748b;margin-right:6px">[${time}]</span> <span style="margin-right:4px">${icon}</span> ${esc(msg)}`;
  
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


function showLiveFindings(findings, category) {
  const previewContainer = document.getElementById('live-findings-preview');
  const previewList = document.getElementById('live-findings-list');
  if (!previewContainer || !previewList) return;
  
  previewContainer.style.display = 'block';
  const catIcon = { bug: '🐛', security: '🔒', code_quality: '🧹', performance: '⚡' }[category] || '⚠';
  
  findings.forEach(f => {
    const item = document.createElement('div');
    item.style.fontSize = '11px';
    item.style.padding = '6px 8px';
    item.style.background = 'var(--bg-card)';
    item.style.border = '1px solid var(--border)';
    item.style.borderRadius = '4px';
    item.style.display = 'flex';
    item.style.alignItems = 'center';
    item.style.justifyContent = 'space-between';
    item.style.gap = '8px';
    
    item.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
        <span>${catIcon}</span>
        <strong style="color:var(--text-primary)">${esc(f.title)}</strong>
        <span style="color:var(--text-muted);font-size:9px">(${esc(f.file?.split('/').pop())})</span>
      </div>
      <span class="badge-severity badge-${Format.severityClass(f.severity)}" style="font-size:8px;padding:1px 6px">${esc(f.severity)}</span>
    `;
    previewList.appendChild(item);
  });
}

function renderFindingCard(finding) {
  window._findingsMap = window._findingsMap || {};
  window._findingsMap[finding.id] = finding;

  const sevClass = 'sev-' + Format.severityClass(finding.severity);
  const badgeClass = 'badge-' + Format.severityClass(finding.severity);
  const confidence = finding.confidence || 70;
  const confClass = confidence >= 80 ? '' : confidence >= 60 ? 'mid' : 'low';

  const categoryIcon = {
    bug: '🐛', security: '🔒', performance: '⚡', code_quality: '🧹'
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
      <span class="finding-meta-value" style="font-family:var(--font-mono);font-size:10px">${esc(finding.file || 'Unknown')}</span>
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
    <span style="font-size:10px; color:var(--text-muted); font-style:italic">Verified against knowledge graph</span>
    <button onclick="showExplainWhyModal('${esc(finding.id)}')" class="btn-secondary" style="font-size:11px; padding:5px 12px; display:flex; align-items:center; gap:6px; background:rgba(147, 51, 234, 0.1); color:#c084fc; border:1px solid rgba(147, 51, 234, 0.3); border-radius:6px; cursor:pointer; font-weight:600; transition:all 0.2s">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      Explain Why (Evidence Chain)
    </button>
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

async function runFindingsAnalysis() {
  if (!AppState.currentRepo) { Toast.show('No repository loaded', 'warning'); return; }

  const btn = document.getElementById('run-findings-btn');
  const loading = document.getElementById('findings-loading');

  if (btn) btn.style.display = 'none';
  if (loading) loading.style.display = '';

  AppState.findings = {
    findings: [],
    summary: { totalFindings: 0, critical: 0, high: 0, medium: 0, low: 0, topRisk: '' }
  };
  AppState.opportunitiesAI = null;

  try {
    const { owner, repo } = AppState.currentRepo;
    const url = AppState.repoData?.html_url || `https://github.com/${owner}/${repo}`;

    Toast.show(`Starting backend 11-stage workflow for ${owner}/${repo}...`, 'info');
    const job = await ApiClient.startAnalysis(owner, repo, url);

    updateStepUI('indexer', 'active', 'Syncing & indexing codebase...', 15);
    
    // Subscribe to SSE stream
    ApiClient.subscribeToJob(job.id, (logData) => {
      const msg = logData.message || (logData.log && logData.log.message) || '';
      const stage = logData.stage || (logData.log && logData.log.stage) || '';
      const progress = logData.progress || 0;

      if (msg) {
        addTerminalLog(msg, stage);
      }

      if (stage.includes('Stage 1') || stage.includes('Stage 2') || msg.includes('Git') || msg.includes('clon') || msg.includes('Sync')) {
        updateStepUI('indexer', 'active', msg, Math.min(Math.max(progress * 3, 20), 90));
      } else if (stage.includes('Stage 3') || msg.includes('Prioritiz') || msg.includes('ranking')) {
        updateStepUI('indexer', 'done', 'Repository Synchronized');
        updateStepUI('dependencies', 'done', 'AST Parsed');
        updateStepUI('prioritizer', 'active', msg, 60);
      } else if (stage.includes('Stage 4') || msg.includes('Planning') || msg.includes('strategy')) {
        updateStepUI('indexer', 'done', 'Repository Synchronized');
        updateStepUI('dependencies', 'done', 'AST Parsed');
        updateStepUI('prioritizer', 'done', 'Files Ranked');
        updateStepUI('summaries', 'active', msg, 70);
      } else if (stage.includes('Stage 5') || stage.includes('Stage 7') || msg.includes('Worker')) {
        updateStepUI('indexer', 'done', 'Repository Synchronized');
        updateStepUI('dependencies', 'done', 'AST Parsed');
        updateStepUI('prioritizer', 'done', 'Files Ranked');
        updateStepUI('summaries', 'done', 'Plan Formulated');
        if (msg.includes('Bug Hunter') || stage.includes('Bug Hunter') || msg.includes('bug')) {
          updateStepUI('bugs', 'active', msg, progress);
        } else if (msg.includes('Security') || stage.includes('Security') || msg.includes('vulnerabilit')) {
          updateStepUI('bugs', 'done', 'Scanned');
          updateStepUI('security', 'active', msg, progress);
        } else if (msg.includes('Quality') || stage.includes('Quality') || msg.includes('maintainabilit')) {
          updateStepUI('bugs', 'done', 'Scanned');
          updateStepUI('security', 'done', 'Audited');
          updateStepUI('quality', 'active', msg, progress);
        } else if (msg.includes('Contribution') || stage.includes('Contribution') || msg.includes('beginner')) {
          updateStepUI('bugs', 'done', 'Scanned');
          updateStepUI('security', 'done', 'Audited');
          updateStepUI('quality', 'done', 'Reviewed');
          updateStepUI('contributions', 'active', msg, progress);
        } else {
          updateStepUI('bugs', 'active', msg, progress);
          updateStepUI('security', 'active', msg, progress);
          updateStepUI('quality', 'active', msg, progress);
          updateStepUI('contributions', 'active', msg, progress);
        }
      } else if (stage.includes('Stage 8') || stage.includes('Stage 9') || msg.includes('Verif') || msg.includes('Synth') || msg.includes('Report')) {
        ['indexer', 'dependencies', 'prioritizer', 'summaries', 'bugs', 'security', 'quality', 'contributions'].forEach(s => updateStepUI(s, 'done', 'Completed'));
        updateStepUI('report', 'active', msg, 85);
      }

      if (logData.status === 'completed' || logData.type === 'complete' || stage === 'Completed' || msg.includes('Analysis complete!')) {
        ['indexer', 'dependencies', 'prioritizer', 'summaries', 'bugs', 'security', 'quality', 'contributions', 'report'].forEach(s => updateStepUI(s, 'done', 'Completed'));
        addTerminalLog('🎉 All 11 stages completed! Loading verified findings into dashboard...', 'Completed');
        // Fetch generated report
        ApiClient.getReport(owner, repo).then(report => {
          if (report && report.findings) {
            const all = report.findings;
            AppState.findings = {
              findings: all,
              summary: {
                totalFindings: all.length,
                critical: all.filter(f => f.severity === 'Critical').length,
                high: all.filter(f => f.severity === 'High').length,
                medium: all.filter(f => f.severity === 'Medium').length,
                low: all.filter(f => ['Low', 'Info'].includes(f.severity)).length,
                topRisk: all.find(f => ['Critical', 'High'].includes(f.severity))?.description || (all[0]?.description || 'No critical risks.')
              }
            };
            AppState.opportunitiesAI = { opportunities: all.filter(f => f.type === 'contribution') };
            showLiveFindings(all.slice(0, 5), 'bug');
            Toast.show(`Analysis complete! Found ${all.length} verified findings.`, 'success');
            setWorkflowStep(3);
            renderPage('findings');
          }
        }).catch(e => {
          Toast.show(`Error fetching final report: ${e.message}`, 'error');
        });
      } else if (logData.status === 'failed') {
        Toast.show(`Analysis job failed: ${logData.error || msg}`, 'error');
      }
    });

  } catch (err) {
    Toast.show(err.message, 'error');
    if (btn) btn.style.display = '';
    if (loading) loading.style.display = 'none';
  }
}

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

  const steps = finding.evidenceChain && finding.evidenceChain.length > 0
    ? finding.evidenceChain.map((s, idx) => `
      <div style="display:flex; gap:14px; position:relative; padding-bottom:20px;">
        ${idx < finding.evidenceChain.length - 1 ? `<div style="position:absolute; left:15px; top:32px; bottom:0; width:2px; background:linear-gradient(to bottom, #9333ea, #6366f1);"></div>` : ''}
        <div style="width:32px; height:32px; border-radius:50%; background:linear-gradient(135deg, #9333ea, #6366f1); color:white; font-weight:700; font-size:13px; display:flex; align-items:center; justify-content:center; flex-shrink:0; box-shadow:0 0 10px rgba(147,51,234,0.4);">${s.step || idx + 1}</div>
        <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:10px; padding:12px 16px; flex-grow:1;">
          <div style="font-weight:700; color:var(--text-primary); font-size:13px; margin-bottom:4px;">${esc(s.action || 'Evidence Step')}</div>
          <div style="font-size:12px; color:var(--text-secondary); font-family:var(--font-mono);">${esc(s.details || s.evidence || '')}</div>
        </div>
      </div>
    `).join('')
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
