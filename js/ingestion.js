/* ============================================================
   Project-Atlas — Repository Ingestion
   Uses GitHub tree + Gitingest (via CORS proxy) for structured context
   ============================================================ */

const Ingestion = (() => {

  // Build a structured text summary from GitHub data (no AI needed)
  function buildRepoSummary(owner, repo) {
    const data = AppState.repoData;
    const tree = AppState.repoTree || [];
    const languages = AppState.repoLanguages || {};
    const issues = AppState.repoIssues || [];
    const readme = AppState.repoReadme || '';

    // Directory structure (top 3 levels only)
    const dirs = tree
      .filter(t => t.type === 'tree')
      .map(t => t.path)
      .filter(p => (p.match(/\//g) || []).length < 3)
      .sort()
      .slice(0, 40);

    const sourceFiles = tree
      .filter(t => t.type === 'blob' && /\.(js|ts|py|go|java|rb|php|rs|cpp|c|cs|swift|kt|vue|svelte|dart)$/i.test(t.path)
        && !t.path.includes('node_modules') && !t.path.includes('__pycache__'))
      .length;

    const testFiles = tree
      .filter(t => t.type === 'blob' && /test|spec|__test__|\.test\.|\.spec\./i.test(t.path))
      .length;

    const configFiles = tree
      .filter(t => t.type === 'blob' && /package\.json|requirements\.txt|Cargo\.toml|go\.mod|pom\.xml|build\.gradle|setup\.py|pyproject\.toml/i.test(t.path.split('/').pop()))
      .map(t => t.path);

    const totalLangBytes = Object.values(languages).reduce((a, b) => a + b, 0);
    const langSummary = Object.entries(languages)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([lang, bytes]) => `${lang} (${Math.round(bytes / totalLangBytes * 100)}%)`)
      .join(', ');

    const goodFirstIssues = issues.filter(i =>
      i.labels?.some(l => /good.first|beginner|starter|easy|help.wanted/i.test(l.name))
    ).length;

    // Build a concise text for AI context
    const context = `
REPOSITORY: ${owner}/${repo}
URL: https://github.com/${owner}/${repo}
DESCRIPTION: ${data?.description || 'No description'}
STARS: ${data?.stargazers_count || 0} | FORKS: ${data?.forks_count || 0} | WATCHERS: ${data?.subscribers_count || 0}
PRIMARY LANGUAGE: ${data?.language || 'Unknown'}
ALL LANGUAGES: ${langSummary}
LICENSE: ${data?.license?.name || 'None'}
DEFAULT BRANCH: ${data?.default_branch || 'main'}
OPEN ISSUES: ${issues.length} (${goodFirstIssues} good-first-issue)
SOURCE FILES: ~${sourceFiles}
TEST FILES: ~${testFiles}
TEST COVERAGE INDICATOR: ${testFiles === 0 ? 'No tests detected' : testFiles < sourceFiles * 0.2 ? 'Low test coverage' : 'Moderate test coverage'}
CONFIG FILES: ${configFiles.slice(0, 5).join(', ')}
TOPICS: ${(data?.topics || []).join(', ')}

DIRECTORY STRUCTURE (top levels):
${dirs.join('\n')}

README (first 3000 chars):
${readme.slice(0, 3000)}
`.trim();

    return {
      context,
      stats: {
        stars: data?.stargazers_count || 0,
        forks: data?.forks_count || 0,
        openIssues: issues.length,
        goodFirstIssues,
        sourceFiles,
        testFiles,
        primaryLanguage: data?.language || 'Unknown',
        languages,
        configFiles,
        topics: data?.topics || [],
        license: data?.license?.name || 'None',
        defaultBranch: data?.default_branch || 'main',
        description: data?.description || '',
        size: data?.size || 0,
        createdAt: data?.created_at,
        updatedAt: data?.updated_at,
        pushedAt: data?.pushed_at,
        homepage: data?.homepage,
        hasWiki: data?.has_wiki,
        hasPages: data?.has_pages,
      }
    };
  }

  // Parse tree into hierarchical structure for display
  function buildTreeHierarchy(tree) {
    const root = { name: '', children: {}, files: [] };
    for (const item of (tree || [])) {
      if (item.path.includes('node_modules') || item.path.includes('.git') || item.path.includes('__pycache__')) continue;
      const parts = item.path.split('/');
      let node = root;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!node.children[parts[i]]) node.children[parts[i]] = { name: parts[i], children: {}, files: [] };
        node = node.children[parts[i]];
      }
      const last = parts[parts.length - 1];
      if (item.type === 'blob') node.files.push({ name: last, path: item.path, size: item.size });
      else if (!node.children[last]) node.children[last] = { name: last, children: {}, files: [] };
    }
    return root;
  }

  // Render file tree as HTML for display
  function renderTreeHTML(node, depth = 0, maxDepth = 4) {
    if (depth > maxDepth) return '';
    const indent = '  '.repeat(depth);
    let html = '';

    const dirs = Object.values(node.children || {}).sort((a, b) => a.name.localeCompare(b.name));
    const files = (node.files || []).sort((a, b) => a.name.localeCompare(b.name));

    for (const dir of dirs) {
      html += `<div class="tree-line-row" style="padding-left:${depth * 14 + 4}px">
        <svg class="dir-icon" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M2 6a2 2 0 012-2h5l2 2h9a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"/></svg>
        <span style="color:#f0a500;font-weight:500">${esc(dir.name)}/</span>
      </div>`;
      html += renderTreeHTML(dir, depth + 1, maxDepth);
    }

    for (const file of files.slice(0, 30)) {
      const ext = file.name.split('.').pop();
      html += `<div class="tree-line-row" style="padding-left:${depth * 14 + 20}px">
        <svg class="file-icon" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        <span class="file-line" style="color:#6b7fa3">${esc(file.name)}</span>
        ${file.size ? `<span style="color:#3a4a62;font-size:10px;margin-left:auto">${Format.bytes(file.size)}</span>` : ''}
      </div>`;
    }

    return html;
  }

  // Detect dependency files and extract package info
  function extractDependencies(tree) {
    const depFiles = {};
    const known = {
      'package.json': 'npm',
      'requirements.txt': 'pip',
      'Cargo.toml': 'cargo',
      'go.mod': 'go',
      'pom.xml': 'maven',
      'build.gradle': 'gradle',
      'Gemfile': 'bundler',
      'composer.json': 'composer',
      'pyproject.toml': 'pyproject',
      'setup.py': 'pip',
    };
    for (const item of (tree || [])) {
      const basename = item.path.split('/').pop();
      if (known[basename]) depFiles[basename] = { path: item.path, manager: known[basename] };
    }
    return depFiles;
  }

  // Identify entry points
  function detectEntryPoints(tree) {
    const entryPatterns = [
      'main.js', 'index.js', 'app.js', 'server.js',
      'main.ts', 'index.ts', 'app.ts',
      'main.py', 'app.py', 'server.py', '__init__.py',
      'main.go', 'main.rs', 'Main.java', 'Program.cs',
      'Makefile', 'Dockerfile', 'docker-compose.yml'
    ];
    return (tree || [])
      .filter(t => t.type === 'blob' && entryPatterns.includes(t.path.split('/').pop()))
      .map(t => t.path)
      .slice(0, 8);
  }

  // Score and rank contribution opportunities from issue labels + stats
  function rankContributionOpportunities(issues, stats) {
    const opportunities = [];

    // From issues
    for (const issue of issues) {
      const labels = (issue.labels || []).map(l => l.name.toLowerCase());
      const title = (issue.title || '').toLowerCase();

      let type = 'General';
      let difficulty = 'Medium';
      let impact = 'Medium';
      let estimatedTime = '3-8 hours';

      if (labels.some(l => /good.first|beginner|starter|easy/i.test(l))) {
        type = 'Good First Issue'; difficulty = 'Easy'; estimatedTime = '1-3 hours';
      } else if (labels.some(l => /doc|readme/i.test(l)) || /doc|readme|documentation/i.test(title)) {
        type = 'Documentation'; difficulty = 'Easy'; estimatedTime = '1-2 hours';
      } else if (labels.some(l => /test|spec/i.test(l)) || /test|spec/i.test(title)) {
        type = 'Testing'; difficulty = 'Easy'; impact = 'High'; estimatedTime = '2-4 hours';
      } else if (labels.some(l => /bug|fix/i.test(l)) || /bug|fix|error|crash/i.test(title)) {
        type = 'Bug Fix'; difficulty = 'Medium'; impact = 'High'; estimatedTime = '2-6 hours';
      } else if (labels.some(l => /enhancement|feature/i.test(l))) {
        type = 'Feature'; difficulty = 'Hard'; impact = 'High'; estimatedTime = '8-20 hours';
      } else if (labels.some(l => /refactor|cleanup|chore/i.test(l))) {
        type = 'Refactoring'; difficulty = 'Medium'; estimatedTime = '3-8 hours';
      } else if (labels.some(l => /perf|performance/i.test(l))) {
        type = 'Performance'; difficulty = 'Hard'; impact = 'High'; estimatedTime = '5-15 hours';
      }

      // Score: easy high-impact items first
      let score = 0;
      if (difficulty === 'Easy') score += 30;
      if (difficulty === 'Medium') score += 15;
      if (impact === 'High') score += 20;
      if (type === 'Good First Issue') score += 25;
      if (type === 'Documentation') score += 10;
      score += Math.min((issue.comments || 0) * 2, 10); // Community interest

      opportunities.push({ type, title: issue.title, number: issue.number, url: issue.html_url,
        difficulty, impact, estimatedTime, score, labels: issue.labels || [], createdAt: issue.created_at,
        body: issue.body });
    }

    // From static analysis
    if (stats.testFiles === 0) {
      opportunities.unshift({ type: 'Add Tests', title: 'No test files detected — add unit tests',
        difficulty: 'Easy', impact: 'High', estimatedTime: '2-5 hours', score: 80,
        labels: [], files: ['tests/', 'test/', '__tests__/'] });
    }
    if (!AppState.repoReadme || AppState.repoReadme.length < 500) {
      opportunities.unshift({ type: 'Documentation', title: 'Improve README documentation',
        difficulty: 'Easy', impact: 'Medium', estimatedTime: '1-2 hours', score: 70,
        labels: [] });
    }

    return opportunities.sort((a, b) => b.score - a.score).slice(0, 20);
  }

  return { buildRepoSummary, buildTreeHierarchy, renderTreeHTML, extractDependencies, detectEntryPoints, rankContributionOpportunities };
})();
