/* ============================================================
   OSS-Guru — Contribution Opportunities Page
   ============================================================ */

function getOpportunitiesList(owner, repo, repoCtx) {
  let opportunities = Ingestion.rankContributionOpportunities(AppState.repoIssues || [], repoCtx.stats);
  if (AppState.opportunitiesAI && AppState.opportunitiesAI.ranked) {
    opportunities = opportunities.map((opp, idx) => {
      const ai = AppState.opportunitiesAI.ranked.find(r => r.index === idx);
      if (ai) {
        return {
          ...opp,
          score: ai.aiScore !== undefined ? ai.aiScore : opp.score,
          aiInsight: ai.aiInsight,
          learningValue: ai.learningValue,
          communityImpact: ai.communityImpact
        };
      }
      return opp;
    });
    opportunities.sort((a, b) => b.score - a.score);
  }
  return opportunities;
}

function renderOpportunities() {
  if (!AppState.currentRepo) return renderNoRepo('Contribution Opportunities', 'Analyze a repository to discover contribution opportunities.');

  const { owner, repo } = AppState.currentRepo;
  const repoCtx = Ingestion.buildRepoSummary(owner, repo);
  const opportunities = getOpportunitiesList(owner, repo, repoCtx);

  const easy = opportunities.filter(o => o.difficulty === 'Easy').length;
  const medium = opportunities.filter(o => o.difficulty === 'Medium').length;
  const hard = opportunities.filter(o => o.difficulty === 'Hard').length;

  return `
<div class="page-header">
  <div>
    <h1 class="page-title">Contribution Opportunities</h1>
    <p class="page-subtitle">Ranked by impact and accessibility for ${esc(owner)}/${esc(repo)}</p>
  </div>
  <div class="page-actions">
    <button class="btn-primary" onclick="renderPage('issues')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      Browse Issues
    </button>
  </div>
</div>
<div class="page-body">
  <!-- Difficulty stats -->
  <div class="stats-grid mb-20" style="grid-template-columns:repeat(4,1fr)">
    <div class="stat-card">
      <span class="stat-label">Total Opportunities</span>
      <span class="stat-value">${opportunities.length}</span>
    </div>
    <div class="stat-card" style="border-top:2px solid var(--success)">
      <span class="stat-label">Easy</span>
      <span class="stat-value" style="color:var(--success)">${easy}</span>
      <div class="stat-sub">Good for beginners</div>
    </div>
    <div class="stat-card" style="border-top:2px solid var(--warning)">
      <span class="stat-label">Medium</span>
      <span class="stat-value" style="color:var(--warning)">${medium}</span>
      <div class="stat-sub">Some experience needed</div>
    </div>
    <div class="stat-card" style="border-top:2px solid var(--danger)">
      <span class="stat-label">Hard</span>
      <span class="stat-value" style="color:var(--danger)">${hard}</span>
      <div class="stat-sub">Advanced contributions</div>
    </div>
  </div>

  <!-- Filters -->
  <div class="filter-bar mb-16">
    <select class="filter-select" id="opp-difficulty-filter" onchange="filterOpportunities()">
      <option value="">All Difficulties</option>
      <option value="Easy">Easy</option>
      <option value="Medium">Medium</option>
      <option value="Hard">Hard</option>
    </select>
    <select class="filter-select" id="opp-type-filter" onchange="filterOpportunities()">
      <option value="">All Types</option>
      ${[...new Set(opportunities.map(o=>o.type))].map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
    </select>
    <div class="filter-search">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <input type="text" id="opp-search" placeholder="Search opportunities…" oninput="filterOpportunities()" />
    </div>
  </div>

  <!-- Opportunities Grid -->
  <div id="opportunities-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px">
    ${opportunities.map((opp, i) => renderOpportunityCard(opp, i + 1)).join('')}
  </div>
  ${opportunities.length === 0 ? `
  <div class="empty-state">
    <div class="empty-state-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></div>
    <p class="empty-state-title">No opportunities found</p>
    <p class="empty-state-subtitle">This repository may have no open issues.</p>
  </div>` : ''}
</div>`;
}

function renderOpportunityCard(opp, rank) {
  const diffClass = opp.difficulty === 'Easy' ? 'badge-easy' : opp.difficulty === 'Medium' ? 'badge-medium-d' : 'badge-hard';
  const impactColor = opp.impact === 'High' ? 'var(--success)' : opp.impact === 'Medium' ? 'var(--warning)' : 'var(--text-muted)';

  return `
<div class="opportunity-card animate-in" style="animation-delay:${rank * 50}ms" id="opp-${opp.number || rank}">
  <div class="opportunity-rank">#${rank}</div>
  <div class="opportunity-type">${esc(opp.type)}</div>
  <div class="opportunity-title">${esc(Format.truncate(opp.title, 80))}</div>

  <div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap">
    <span class="${diffClass}">${esc(opp.difficulty)}</span>
    ${opp.type === 'Good First Issue' ? '<span class="badge-easy" style="background:rgba(0,200,150,.15)">⭐ Good First Issue</span>' : ''}
    ${opp.impact === 'High' ? '<span class="tag tag-green">High Impact</span>' : ''}
  </div>

  <div class="opportunity-stats">
    <div class="opp-stat">
      <div class="opp-stat-label">Difficulty</div>
      <div class="opp-stat-value" style="color:${opp.difficulty==='Easy'?'var(--success)':opp.difficulty==='Hard'?'var(--danger)':'var(--warning)'}">${esc(opp.difficulty)}</div>
    </div>
    <div class="opp-stat">
      <div class="opp-stat-label">Impact</div>
      <div class="opp-stat-value" style="color:${impactColor}">${esc(opp.impact || 'Medium')}</div>
    </div>
    <div class="opp-stat">
      <div class="opp-stat-label">Est. Time</div>
      <div class="opp-stat-value">${esc(opp.estimatedTime)}</div>
    </div>
  </div>

  ${opp.aiInsight ? `
  <div style="margin-top:12px;padding:8px 10px;background:rgba(0,200,150,.04);border-left:3px solid var(--success);border-radius:4px;font-size:11px">
    <div style="font-weight:600;color:var(--success);margin-bottom:2px">AI Opportunity Insight</div>
    <div style="color:var(--text-secondary);line-height:1.4">${esc(opp.aiInsight)}</div>
    ${opp.learningValue ? `<div style="margin-top:4px;color:var(--text-muted)"><strong>Skills:</strong> ${esc(opp.learningValue)}</div>` : ''}
  </div>` : ''}

  <div style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap">
    ${opp.number ? `
      <button class="btn-secondary" style="font-size:11px;padding:5px 12px" onclick="selectIssueByNumber(${opp.number})">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/></svg>
        View Issue
      </button>
      <button class="btn-primary" style="font-size:11px;padding:5px 12px" onclick="selectAndFixIssue(${opp.number})">
        Fix with AI →
      </button>` : `
      <button class="btn-secondary" style="font-size:11px;padding:5px 12px" onclick="renderPage('findings')">
        Explore
      </button>`}
  </div>
</div>`;
}

function filterOpportunities() {
  const difficulty = document.getElementById('opp-difficulty-filter')?.value || '';
  const type = document.getElementById('opp-type-filter')?.value || '';
  const search = document.getElementById('opp-search')?.value?.toLowerCase() || '';

  const { owner, repo } = AppState.currentRepo || {};
  if (!owner) return;

  const repoCtx = Ingestion.buildRepoSummary(owner, repo);
  const all = getOpportunitiesList(owner, repo, repoCtx);

  const filtered = all.filter(o => {
    if (difficulty && o.difficulty !== difficulty) return false;
    if (type && o.type !== type) return false;
    if (search && !o.title.toLowerCase().includes(search)) return false;
    return true;
  });

  const grid = document.getElementById('opportunities-grid');
  if (grid) {
    grid.innerHTML = filtered.length === 0 ?
      '<div style="grid-column:1/-1"><div class="empty-state"><p class="empty-state-subtitle">No matching opportunities</p></div></div>' :
      filtered.map((opp, i) => renderOpportunityCard(opp, i + 1)).join('');
  }
}

function selectIssueByNumber(number) {
  AppState.selectedIssue = (AppState.repoIssues || []).find(i => i.number === number);
  renderPage('issues');
}

function selectAndFixIssue(number) {
  AppState.selectedIssue = (AppState.repoIssues || []).find(i => i.number === number);
  renderPage('fixer');
}

window.filterOpportunities = filterOpportunities;
window.selectIssueByNumber = selectIssueByNumber;
window.selectAndFixIssue = selectAndFixIssue;
