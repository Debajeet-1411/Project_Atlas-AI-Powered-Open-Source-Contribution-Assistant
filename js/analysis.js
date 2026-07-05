/* ============================================================
   OSS-Guru — Multi-Agent AI Analysis Engine
   ============================================================ */

const Analysis = (() => {

  // ── Provider Registry ───────────────────────────────────────
  const ProviderRegistry = {
    async groq(messages, model, temperature, jsonMode) {
      const key = Keys.getGroq();
      if (!key) throw new Error('Groq API key not configured. Click "API Settings" in the sidebar.');
      
      const body = {
        model: model,
        messages: messages,
        temperature: temperature
      };
      if (jsonMode) {
        body.response_format = { type: "json_object" };
      }
      
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${key}`
        },
        body: JSON.stringify(body)
      });
      
      if (res.status === 429) throw new Error('Groq rate limit hit. Wait a moment and try again.');
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(`Groq error: ${err.error?.message || res.statusText || res.status}`);
      }
      
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content || '{}';
      if (jsonMode) {
        try { return JSON.parse(text); }
        catch { return { raw: text }; }
      }
      return text;
    },

    async gemini(messages, model, temperature, jsonMode) {
      const key = Keys.getGemini();
      if (!key) throw new Error('Gemini API key not configured. Click "API Settings" in the sidebar.');
      
      const systemMessage = messages.find(m => m.role === 'system');
      const userMessages = messages.filter(m => m.role !== 'system');
      
      const contents = userMessages.map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));
      
      const body = {
        contents: contents,
        generationConfig: {
          temperature: temperature,
          maxOutputTokens: 4096
        }
      };
      
      if (systemMessage) {
        body.system_instruction = { parts: [{ text: systemMessage.content }] };
      }
      
      if (jsonMode) {
        body.generationConfig.responseMimeType = 'application/json';
      }
      
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      
      if (res.status === 429) throw new Error('Gemini rate limit hit. Wait a moment and try again.');
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(`Gemini error: ${err.error?.message || res.status}`);
      }
      
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      if (jsonMode) {
        try { return JSON.parse(text); }
        catch { return { raw: text }; }
      }
      return text;
    }
  };

  async function callModel(agentKey, messages, options = {}) {
    const modelName = MODEL_CONFIG[agentKey];
    if (!modelName) throw new Error(`Model not configured for agent: ${agentKey}`);
    
    const provider = modelName.toLowerCase().includes('gemini') ? 'gemini' : 'groq';
    
    const temperature = options.temperature !== undefined ? options.temperature : 0.3;
    const jsonMode = options.jsonMode !== undefined ? options.jsonMode : true;
    
    const providerFn = ProviderRegistry[provider];
    if (!providerFn) throw new Error(`Unsupported provider: ${provider}`);
    
    return providerFn(messages, modelName, temperature, jsonMode);
  }

  // Helper to store in virtualFS
  function writeVirtualFile(path, content, type = 'text') {
    AppState.virtualFS[path] = {
      path,
      content,
      type,
      timestamp: Date.now()
    };
  }

  // ── Agent 1: Repository Indexer ──────────────────────────────
  async function runIndexer(owner, repo) {
    const summary = Ingestion.buildRepoSummary(owner, repo);
    const metadata = summary.stats;
    const structure = AppState.repoTree || [];
    const readme = AppState.repoReadme || '';
    const dependencies = Ingestion.extractDependencies(structure);
    const entryPoints = Ingestion.detectEntryPoints(structure);

    AppState.virtualFS = {};
    writeVirtualFile('.ossguru/metadata.json', JSON.stringify({ ...metadata, entryPoints }, null, 2), 'json');
    writeVirtualFile('.ossguru/structure.json', JSON.stringify(structure, null, 2), 'json');
    writeVirtualFile('.ossguru/readme.md', readme, 'markdown');
    writeVirtualFile('.ossguru/dependencies.json', JSON.stringify(dependencies, null, 2), 'json');

    return Object.keys(AppState.virtualFS);
  }

  // ── Agent 0: File Prioritizer ────────────────────────────────
  function runPrioritizer(owner, repo) {
    const tree = AppState.repoTree || [];
    const issues = AppState.repoIssues || [];
    const entryPoints = Ingestion.detectEntryPoints(tree);
    
    const srcExts = /\.(js|ts|py|go|java|rb|php|rs|cpp|c|cs|swift|kt|vue|svelte|dart)$/i;
    const files = tree.filter(t => t.type === 'blob' && srcExts.test(t.path));
    
    const scored = files.map(file => {
      let score = 0;
      const path = file.path;
      const name = path.split('/').pop();

      if (entryPoints.includes(path)) {
        score += 50;
      }

      if (/\.(ts|py|go|rs)$/i.test(path)) {
        score += 15;
      } else if (/\.(js|java|cpp)$/i.test(path)) {
        score += 10;
      }

      issues.forEach(issue => {
        const titleMatch = issue.title && issue.title.includes(name);
        const bodyMatch = issue.body && issue.body.includes(name);
        if (titleMatch) score += 20;
        if (bodyMatch) score += 10;
      });

      if (/^(src|lib|core|app|server)\//i.test(path)) {
        score += 15;
      }

      if (/test|spec/i.test(name)) {
        score += 5;
      } else {
        score += 10;
      }

      const depth = (path.match(/\//g) || []).length;
      score -= depth * 2;

      if (file.size > 100000) score -= 20;
      if (file.size < 100) score -= 10;

      return { path: file.path, size: file.size, score };
    });

    scored.sort((a, b) => b.score - a.score);

    const topRelevantFiles = scored.slice(0, 8).map(f => f.path);
    AppState.topRelevantFiles = topRelevantFiles;
    return topRelevantFiles;
  }

  // ── Agent 2: File Summarizer ─────────────────────────────────
  async function runFileSummarizer(owner, repo, onFileProgress) {
    const repoUrl = AppState.repoData.html_url || `https://github.com/${owner}/${repo}`;
    const commitHash = AppState.commitSha || 'latest';
    
    const cache = SummariesCache.get(repoUrl, commitHash);
    const topFiles = AppState.topRelevantFiles || [];
    const summaries = {};
    
    for (let i = 0; i < topFiles.length; i++) {
      const filePath = topFiles[i];
      if (onFileProgress) {
        onFileProgress(filePath, i + 1, topFiles.length);
      }
      
      let summaryText = cache[filePath];
      if (!summaryText) {
        const content = await GitHub.getFileContent(owner, repo, filePath);
        if (content) {
          const systemPrompt = `You are a technical code analyzer. Analyze the provided file and generate a very concise summary (max 120 words) explaining its purpose, key functions/classes, and how it fits into the repository.\nReturn JSON format: { "summary": "..." }`;
          const userPrompt = `FILE PATH: ${filePath}\n\nCONTENT:\n${content.slice(0, 8000)}`;
          
          try {
            const res = await callModel('fileSummarizer', [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ], { jsonMode: true });
            summaryText = res.summary || res.raw || 'No summary generated.';
            cache[filePath] = summaryText;
          } catch (err) {
            console.error(`Failed to summarize ${filePath}:`, err);
            summaryText = `Failed to generate summary: ${err.message}`;
          }
        } else {
          summaryText = 'Empty file or failed to load content.';
        }
      }
      
      summaries[filePath] = summaryText;
      writeVirtualFile(`summaries/${filePath}.md`, `# Summary of ${filePath}\n\n${summaryText}`, 'markdown');
    }
    
    SummariesCache.set(repoUrl, commitHash, cache);
    AppState.summariesCache = summaries;
    return summaries;
  }

  // ── Agent 3: Bug Hunter ──────────────────────────────────────
  async function runBugHunter(owner, repo) {
    const fileSummaries = AppState.summariesCache || {};
    const topFiles = AppState.topRelevantFiles || [];
    
    let context = "CODEBASE FILE SUMMARIES:\n";
    for (const [path, sum] of Object.entries(fileSummaries)) {
      context += `- ${path}: ${sum}\n`;
    }
    
    context += "\nDETAILED SOURCE FILES:\n";
    for (const path of topFiles) {
      const content = await GitHub.getFileContent(owner, repo, path);
      context += `=== FILE: ${path} ===\n${content.slice(0, 3000)}\n\n`;
    }
    
    const systemPrompt = `You are a specialized Bug Hunter agent for OSS-Guru.
Your task is to analyze the codebase context and source files to identify potential logical bugs, edge cases, error handling flaws, or runtime bugs.
Return ONLY valid JSON matching this schema exactly:
{
  "findings": [
    {
      "id": "bug-unique-id",
      "category": "bug",
      "severity": "Critical|High|Medium|Low|Info",
      "title": "Concise bug title",
      "file": "path/to/file.ext",
      "function": "function_name_or_null",
      "description": "Details of the potential bug",
      "evidence": "Snippet of code highlighting the issue",
      "reasoning": "Explain why this is a bug",
      "suggestedInvestigation": "How to verify/fix this issue",
      "confidence": 85
    }
  ]
}`;

    const userPrompt = `Analyze this codebase for potential bugs:\n\n${context}`;
    
    try {
      const res = await callModel('bugHunter', [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ], { jsonMode: true });
      
      writeVirtualFile('reports/bug_analysis.json', JSON.stringify(res, null, 2), 'json');
      
      let md = `# Potential Bug Analysis\n\n`;
      if (res.findings && res.findings.length) {
        res.findings.forEach(f => {
          md += `## [${f.severity}] ${f.title}\n`;
          md += `- **File**: \`${f.file}\` ${f.function ? `| **Function**: \`${f.function}\`` : ''}\n`;
          md += `- **Description**: ${f.description}\n`;
          md += `- **Evidence**: \`${f.evidence}\`\n`;
          md += `- **Suggested Investigation**: ${f.suggestedInvestigation}\n\n`;
        });
      } else {
        md += `No potential bugs identified.\n`;
      }
      writeVirtualFile('reports/bug_analysis.md', md, 'markdown');
      
      return res.findings || [];
    } catch (err) {
      console.error("Bug Hunter failed:", err);
      throw err;
    }
  }

  // ── Agent 4: Security Auditor ────────────────────────────────
  async function runSecurityAuditor(owner, repo) {
    const fileSummaries = AppState.summariesCache || {};
    const topFiles = AppState.topRelevantFiles || [];
    
    let context = "CODEBASE FILE SUMMARIES:\n";
    for (const [path, sum] of Object.entries(fileSummaries)) {
      context += `- ${path}: ${sum}\n`;
    }
    
    context += "\nDETAILED SOURCE FILES:\n";
    for (const path of topFiles) {
      const content = await GitHub.getFileContent(owner, repo, path);
      context += `=== FILE: ${path} ===\n${content.slice(0, 3000)}\n\n`;
    }
    
    const systemPrompt = `You are a specialized Security Auditor agent for OSS-Guru.
Your task is to analyze the codebase context and source files to identify potential security vulnerabilities, credential leakages, input validation bypasses, or unsafe dependencies.
Return ONLY valid JSON matching this schema exactly:
{
  "findings": [
    {
      "id": "security-unique-id",
      "category": "security",
      "severity": "Critical|High|Medium|Low|Info",
      "title": "Concise vulnerability title",
      "file": "path/to/file.ext",
      "function": "function_name_or_null",
      "description": "Details of the vulnerability",
      "evidence": "Snippet of code",
      "reasoning": "Security impact breakdown",
      "suggestedInvestigation": "How to verify/fix",
      "confidence": 75
    }
  ]
}`;

    const userPrompt = `Analyze this codebase for potential security concerns:\n\n${context}`;
    
    try {
      const res = await callModel('securityAuditor', [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ], { jsonMode: true });
      
      writeVirtualFile('reports/security_audit.json', JSON.stringify(res, null, 2), 'json');
      
      let md = `# Security Audit Report\n\n`;
      if (res.findings && res.findings.length) {
        res.findings.forEach(f => {
          md += `## [${f.severity}] ${f.title}\n`;
          md += `- **File**: \`${f.file}\` ${f.function ? `| **Function**: \`${f.function}\`` : ''}\n`;
          md += `- **Description**: ${f.description}\n`;
          md += `- **Suggested Investigation**: ${f.suggestedInvestigation}\n\n`;
        });
      } else {
        md += `No security vulnerabilities identified.\n`;
      }
      writeVirtualFile('reports/security_audit.md', md, 'markdown');
      
      return res.findings || [];
    } catch (err) {
      console.error("Security Auditor failed:", err);
      throw err;
    }
  }

  // ── Agent 5: Code Quality Reviewer ───────────────────────────
  async function runQualityReviewer(owner, repo) {
    const fileSummaries = AppState.summariesCache || {};
    const topFiles = AppState.topRelevantFiles || [];
    
    let context = "CODEBASE FILE SUMMARIES:\n";
    for (const [path, sum] of Object.entries(fileSummaries)) {
      context += `- ${path}: ${sum}\n`;
    }
    
    context += "\nDETAILED SOURCE FILES:\n";
    for (const path of topFiles) {
      const content = await GitHub.getFileContent(owner, repo, path);
      context += `=== FILE: ${path} ===\n${content.slice(0, 3000)}\n\n`;
    }
    
    const systemPrompt = `You are a specialized Code Quality & Performance Reviewer agent for OSS-Guru.
Your task is to analyze the codebase context and source files to identify code smells, performance bottlenecks, readability concerns, or refactoring targets.
Return ONLY valid JSON matching this schema exactly:
{
  "findings": [
    {
      "id": "quality-unique-id",
      "category": "code_quality",
      "severity": "Critical|High|Medium|Low|Info",
      "title": "Concise code smell/performance issue title",
      "file": "path/to/file.ext",
      "function": "function_name_or_null",
      "description": "Details of the issue",
      "evidence": "Snippet of code",
      "reasoning": "Code maintainability or resource usage impact",
      "suggestedInvestigation": "Refactoring path or optimization suggestion",
      "confidence": 80
    }
  ]
}`;

    const userPrompt = `Analyze this codebase for code quality and performance concerns:\n\n${context}`;
    
    try {
      const res = await callModel('qualityReviewer', [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ], { jsonMode: true });
      
      writeVirtualFile('reports/quality_review.json', JSON.stringify(res, null, 2), 'json');
      
      let md = `# Code Quality & Performance Review\n\n`;
      if (res.findings && res.findings.length) {
        res.findings.forEach(f => {
          md += `## [${f.severity}] ${f.title}\n`;
          md += `- **Category**: ${f.category}\n`;
          md += `- **File**: \`${f.file}\` ${f.function ? `| **Function**: \`${f.function}\`` : ''}\n`;
          md += `- **Description**: ${f.description}\n`;
          md += `- **Suggested Action**: ${f.suggestedInvestigation}\n\n`;
        });
      } else {
        md += `No quality or performance issues identified.\n`;
      }
      writeVirtualFile('reports/quality_review.md', md, 'markdown');
      
      return res.findings || [];
    } catch (err) {
      console.error("Quality Reviewer failed:", err);
      throw err;
    }
  }

  // ── Agent 6: Contribution Finder ────────────────────────────
  async function runContributionFinder(owner, repo) {
    const issues = AppState.repoIssues || [];
    const stats = Ingestion.buildRepoSummary(owner, repo).stats;
    const initialOpp = Ingestion.rankContributionOpportunities(issues, stats);
    
    const systemPrompt = `You are a specialized Contribution Finder agent for OSS-Guru.
Your task is to analyze the contribution opportunities of the repository and add AI insights, score them (0-100), define learning values and community impact.
Return ONLY valid JSON matching this schema exactly:
{
  "ranked": [
    {
      "index": 0,
      "aiScore": 85,
      "aiInsight": "Explanation of why this is a good contribution opportunity",
      "learningValue": "What skills the contributor will gain",
      "communityImpact": "Low|Medium|High"
    }
  ]
}`;

    const userPrompt = `REPOSITORY: ${owner}/${repo}
OPPORTUNITIES:
${JSON.stringify(initialOpp.slice(0, 10).map((o, idx) => ({ index: idx, type: o.type, title: o.title })), null, 2)}`;
    
    try {
      const res = await callModel('contributionFinder', [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ], { jsonMode: true });
      
      writeVirtualFile('reports/contribution_opportunities.json', JSON.stringify(res, null, 2), 'json');
      
      let md = `# AI Ranked Contribution Opportunities\n\n`;
      if (res.ranked && res.ranked.length) {
        res.ranked.forEach(item => {
          const opp = initialOpp[item.index];
          if (opp) {
            md += `## ${opp.title} (AI Score: ${item.aiScore})\n`;
            md += `- **Type**: ${opp.type}\n`;
            md += `- **Insight**: ${item.aiInsight}\n`;
            md += `- **Learning Value**: ${item.learningValue}\n`;
            md += `- **Community Impact**: ${item.communityImpact}\n\n`;
          }
        });
      } else {
        md += `No contribution opportunities analyzed.\n`;
      }
      writeVirtualFile('reports/contribution_opportunities.md', md, 'markdown');
      
      return res;
    } catch (err) {
      console.error("Contribution Finder failed:", err);
      throw err;
    }
  }

  // ── Agent 7: Report Synthesizer ─────────────────────────────
  async function runReportSynthesizer(owner, repo) {
    const metadata = AppState.virtualFS['.ossguru/metadata.json']?.content || '';
    const bugMD = AppState.virtualFS['reports/bug_analysis.md']?.content || 'No bugs analysis.';
    const secMD = AppState.virtualFS['reports/security_audit.md']?.content || 'No security audit.';
    const qualMD = AppState.virtualFS['reports/quality_review.md']?.content || 'No quality review.';
    const oppMD = AppState.virtualFS['reports/contribution_opportunities.md']?.content || 'No opportunities analyzed.';
    
    const systemPrompt = `You are the Lead Report Synthesizer agent for OSS-Guru.
Your task is to synthesize the findings from specialized agents (Bug Hunter, Security Auditor, Quality Reviewer, Contribution Finder) into a comprehensive final report for the repository ${owner}/${repo}.
Make the report engaging, structured, and visually stunning using markdown features (headers, lists, tables, code fragments). Do NOT use any external placeholders.
Ensure there are sections:
1. Executive Summary
2. Architecture & Codebase Design
3. Potential Vulnerabilities & Risks (consolidating bug/security findings)
4. Quality & Performance Suggestions
5. Recommended Contribution Roadmap`;

    const userPrompt = `Synthesize the following agent reports:
    
=== REPOSITORY METADATA ===
${metadata}

=== BUG FINDINGS ===
${bugMD}

=== SECURITY AUDIT ===
${secMD}

=== CODE QUALITY & PERFORMANCE ===
${qualMD}

=== CONTRIBUTION OPPORTUNITIES ===
${oppMD}`;

    try {
      const md = await callModel('reportSynthesizer', [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ], { jsonMode: false, temperature: 0.4 });
      
      writeVirtualFile('reports/final_report.md', md, 'markdown');
      return md;
    } catch (err) {
      console.error("Report Synthesizer failed:", err);
      throw err;
    }
  }

  // ── Legacy Compatibility Wrappers ───────────────────────────
  async function analyzeFindings(owner, repo, keyFiles) {
    // Falls back to bugHunter logic or runs Bug Hunter agent directly
    return runBugHunter(owner, repo);
  }

  async function analyzeIssue(issue, owner, repo) {
    const repoCtx = Ingestion.buildRepoSummary(owner, repo);
    const tree = AppState.repoTree || [];
    const filePaths = tree.filter(t => t.type === 'blob').map(t => t.path).slice(0, 150).join('\n');

    const systemPrompt = `You are an expert open source contributor mentor for OSS-Guru.
Your job is to analyze a GitHub issue and help a contributor understand it and know where to start.
Return ONLY valid JSON.`;

    const userPrompt = `Analyze this GitHub issue for repository ${owner}/${repo}:

REPOSITORY CONTEXT:
${repoCtx.context.slice(0, 1000)}

ISSUE #${issue.number}: ${issue.title}
LABELS: ${(issue.labels || []).map(l => l.name).join(', ')}
BODY:
${(issue.body || 'No description provided.').slice(0, 3000)}

REPOSITORY FILES (partial):
${filePaths.slice(0, 3000)}

Return JSON:
{
  "explanation": "Clear, beginner-friendly explanation of what this issue is about and why it matters",
  "difficulty": "Easy|Medium|Hard",
  "difficultyReason": "Why this difficulty estimate",
  "skillsRequired": ["skill1", "skill2"],
  "estimatedTime": "e.g. 2-4 hours",
  "filesToModify": [
    { "path": "likely/file.ext", "reason": "Why this file is relevant", "confidence": 80 }
  ],
  "investigationSteps": [
    "Step 1: ...",
    "Step 2: ..."
  ],
  "testingApproach": "How to test the fix",
  "isGoodFirstIssue": true,
  "pitfalls": ["Potential gotcha 1", "Potential gotcha 2"]
}`;

    return callModel('issueExplainer', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { jsonMode: true });
  }

  async function generateFixPlan(issue, owner, repo, relevantFiles) {
    const systemPrompt = `You are an expert open source contributor coach for OSS-Guru.
Generate a concrete, actionable implementation plan for fixing a GitHub issue.
Return ONLY valid JSON.`;

    const filesContext = (relevantFiles || []).map(f =>
      `=== ${f.path} ===\n${(f.content || '').slice(0, 3000)}`
    ).join('\n\n');

    const userPrompt = `Create an implementation plan for:

REPOSITORY: ${owner}/${repo}
ISSUE #${issue.number}: ${issue.title}
ISSUE BODY: ${(issue.body || '').slice(0, 2000)}

RELEVANT SOURCE CODE:
${filesContext.slice(0, 8000)}

Return JSON:
{
  "title": "Implementation Plan: [brief title]",
  "overview": "High-level description of the approach",
  "steps": [
    {
      "number": 1,
      "title": "Step title",
      "description": "Detailed description of what to do",
      "files": ["file/to/modify.ext"],
      "codeHint": "Optional: snippet or pseudo-code hint"
    }
  ],
  "testingPlan": [
    "Test case 1",
    "Test case 2"
  ],
  "filesToCreate": ["new/file.ext"],
  "filesToModify": ["existing/file.ext"],
  "estimatedTime": "2-4 hours",
  "prerequisites": ["What to understand before starting"]
}`;

    return callModel('fixPlanner', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { jsonMode: true });
  }

  async function generatePRDraft(issue, fixPlan, owner, repo) {
    const systemPrompt = `You are an expert open source contributor for OSS-Guru.
Generate a professional, well-structured Pull Request description.
Return ONLY valid JSON.`;

    const userPrompt = `Generate a PR description for:

REPOSITORY: ${owner}/${repo}
ISSUE #${issue.number}: ${issue.title}
IMPLEMENTATION PLAN:
${JSON.stringify(fixPlan, null, 2).slice(0, 3000)}

Return JSON:
{
  "title": "fix: descriptive PR title (closes #${issue.number})",
  "body": "Full markdown PR body with sections: ## Summary, ## Changes Made, ## Testing, ## Screenshots (if applicable), ## Checklist",
  "commitMessage": "fix: concise commit message",
  "branchName": "fix/issue-${issue.number}-short-description",
  "labels": ["bug", "good first issue"],
  "reviewers": []
}

The body should be professional markdown, ready to paste into GitHub.
Include: - What the issue was, - What was changed and why, - How to test, - Checklist (tests added, docs updated, etc.)`;

    return callModel('prGenerator', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { jsonMode: true });
  }

  async function rankOpportunities(opportunities, repoContext) {
    // Handled in pipeline
    return { ranked: [] };
  }

  async function analyzeRepo(owner, repo) {
    const repoCtx = Ingestion.buildRepoSummary(owner, repo);
    const systemPrompt = `You are an expert repository architect for OSS-Guru.
Your task is to analyze the repository overview and README to produce structured architectural insights.
Return ONLY valid JSON matching the schema exactly.`;
    const userPrompt = `Analyze this repository:
${repoCtx.context.slice(0, 4000)}

Return JSON:
{
  "summary": "Concise summary of the repository's core purpose",
  "architectureOverview": "High-level overview of the structure",
  "technologiesUsed": ["tech1", "tech2"],
  "primaryModules": [
    { "name": "module_name", "description": "What it does" }
  ]
}`;
    // Use qualityReviewer config for repository design overview
    return callModel('qualityReviewer', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { jsonMode: true });
  }

  async function analyzeOpportunities(opportunities, owner, repo) {
    const repoCtx = Ingestion.buildRepoSummary(owner, repo);
    return rankOpportunities(opportunities, repoCtx.context);
  }

  async function analyzeIssues(issues, owner, repo) {
    if (!issues || issues.length === 0) return { analyzed: [] };
    const systemPrompt = `You are an expert issue triager and open source mentor for OSS-Guru.
Your task is to analyze multiple open issues and add contributor insights.
Return ONLY valid JSON.`;
    const userPrompt = `Analyze these issues for repository ${owner}/${repo}:
${JSON.stringify(issues.slice(0, 5).map(i => ({ number: i.number, title: i.title, body: i.body || '' })), null, 2).slice(0, 3000)}

Return JSON:
{
  "analyzed": [
    {
      "number": 123,
      "explanation": "Clear, beginner-friendly explanation of the issue",
      "difficulty": "Easy|Medium|Hard",
      "estimatedTime": "e.g. 2-4 hours",
      "skillsRequired": ["skill1"],
      "filesToModify": ["path/to/file.ext"]
    }
  ]
}`;
    return callModel('issueExplainer', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { jsonMode: true });
  }

  async function analyzeBugs(owner, repo, keyFiles) {
    return analyzeFindings(owner, repo, keyFiles);
  }

  // ── MERMAID DIAGRAM COMPILER (PORTED FROM GITDIAGRAM) ───────
  function escapeMermaidText(value) {
    return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').trim();
  }

  const genericNodeTypes = new Set([
    "app", "application", "component", "directory", "folder", "library",
    "module", "package", "project", "repo", "repository", "service", "system", "utility"
  ]);
  const MAX_NODE_FILE_HINT_LENGTH = 18;

  function detailForNode(node) {
    const type = (node.type || '').trim();
    if (!type) return null;
    const normalizedType = type.toLowerCase();
    const normalizedLabel = (node.label || '').trim().toLowerCase();
    if (
      genericNodeTypes.has(normalizedType) ||
      normalizedType === normalizedLabel ||
      normalizedType.includes(normalizedLabel) ||
      normalizedLabel.includes(normalizedType) ||
      type.split(/\s+/).length > 4
    ) {
      return null;
    }
    return escapeMermaidText(type);
  }

  function fileHintForNode(node) {
    const path = (node.path || '').trim();
    if (!path || path.endsWith("/") || !path.includes(".")) return null;
    const fileName = path.split("/").pop()?.trim();
    if (!fileName || fileName.length > MAX_NODE_FILE_HINT_LENGTH) return null;
    return `[${escapeMermaidText(fileName)}]`;
  }

  function labelForNode(node) {
    const primaryLabel = escapeMermaidText(node.label);
    const secondaryDetail = detailForNode(node);
    const fileHint = fileHintForNode(node);
    return [primaryLabel, secondaryDetail, fileHint].filter(Boolean).join("<br/>");
  }

  function mermaidNodeId(nodeId) {
    return `node_${nodeId}`;
  }

  function mermaidGroupId(groupId) {
    return `group_${groupId}`;
  }

  function renderNode(node) {
    const label = labelForNode(node);
    const shape = node.shape || "box";
    const nodeId = mermaidNodeId(node.id);
    switch (shape) {
      case "database": return `${nodeId}[("${label}")]`;
      case "circle": return `${nodeId}(("${label}"))`;
      case "hexagon": return `${nodeId}{{"${label}"}}`;
      case "queue":
      case "document":
      case "box":
      default: return `${nodeId}["${label}"]`;
    }
  }

  function renderEdge(edge) {
    const connector = edge.style === "dashed" ? "-.->" : "-->";
    const from = mermaidNodeId(edge.from);
    const to = mermaidNodeId(edge.to);
    if (!edge.label) return `${from} ${connector} ${to}`;
    return `${from} ${connector}|"${escapeMermaidText(edge.label)}"| ${to}`;
  }

  const toneClassNames = [
    "toneBlue", "toneAmber", "toneMint", "toneRose", "toneIndigo", "toneTeal"
  ];
  function toneClassForGroup(groupId, groupOrder) {
    if (!groupId) return "toneNeutral";
    const index = groupOrder.get(groupId);
    if (index === undefined) return "toneNeutral";
    return toneClassNames[index % toneClassNames.length] || "toneNeutral";
  }

  function buildGitHubUrl(path, username, repo, branch) {
    const isFile = path.includes(".") && !path.endsWith("/");
    const pathType = isFile ? "blob" : "tree";
    return `https://github.com/${username}/${repo}/${pathType}/${branch}/${path}`;
  }

  function compileDiagramGraph(graph, username, repo, branch) {
    const lines = ["flowchart TD"];
    const groupedNodeIds = new Set();
    const classAssignments = new Map();
    const groupOrder = new Map((graph.groups || []).map((group, index) => [group.id, index]));

    const pushNode = (node, indent = "") => {
      lines.push(`${indent}${renderNode(node)}`);
      const className = toneClassForGroup(node.groupId, groupOrder);
      if (!classAssignments.has(className)) classAssignments.set(className, []);
      classAssignments.get(className).push(node.id);
    };

    for (const group of (graph.groups || [])) {
      lines.push("");
      lines.push(`subgraph ${mermaidGroupId(group.id)}["${escapeMermaidText(group.label)}"]`);
      for (const node of (graph.nodes || []).filter(n => n.groupId === group.id)) {
        pushNode(node, "  ");
        groupedNodeIds.add(node.id);
      }
      lines.push("end");
    }

    const ungroupedNodes = (graph.nodes || []).filter(node => !groupedNodeIds.has(node.id));
    if (ungroupedNodes.length) {
      lines.push("");
      for (const node of ungroupedNodes) {
        pushNode(node);
      }
    }

    if ((graph.edges || []).length) {
      lines.push("");
      for (const edge of graph.edges) {
        lines.push(renderEdge(edge));
      }
    }

    const nodesWithPaths = (graph.nodes || []).filter(node => node.path);
    if (nodesWithPaths.length) {
      lines.push("");
      for (const node of nodesWithPaths) {
        lines.push(`click ${mermaidNodeId(node.id)} "${buildGitHubUrl(node.path, username, repo, branch)}"`);
      }
    }

    lines.push("");
    lines.push('classDef toneNeutral fill:#0f172a,stroke:#334155,stroke-width:1.5px,color:#cbd5e1');
    lines.push('classDef toneBlue fill:#1e3a8a,stroke:#3b82f6,stroke-width:1.5px,color:#93c5fd');
    lines.push('classDef toneAmber fill:#78350f,stroke:#f59e0b,stroke-width:1.5px,color:#fde047');
    lines.push('classDef toneMint fill:#064e3b,stroke:#10b981,stroke-width:1.5px,color:#a7f3d0');
    lines.push('classDef toneRose fill:#881337,stroke:#f43f5e,stroke-width:1.5px,color:#fecdd3');
    lines.push('classDef toneIndigo fill:#312e81,stroke:#6366f1,stroke-width:1.5px,color:#c7d2fe');
    lines.push('classDef toneTeal fill:#134e4a,stroke:#14b8a6,stroke-width:1.5px,color:#99f6e4');

    for (const [className, nodeIds] of classAssignments.entries()) {
      if (!nodeIds.length) continue;
      lines.push(`class ${nodeIds.map(mermaidNodeId).join(",")} ${className}`);
    }

    return lines.join("\n").trim();
  }

  async function streamFromLocalServer(owner, repo, onProgress) {
    const urls = [
      'http://localhost:8000/generate/stream',
      'http://localhost:3000/api/generate/stream'
    ];
    
    let lastError = null;
    for (const url of urls) {
      try {
        if (onProgress) onProgress({ status: 'started', message: `Attempting to connect to local GitDiagram server at ${url}...` });
        
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: owner,
            repo: repo,
            api_key: Keys.getGemini(),
            github_pat: localStorage.getItem('github_token') || ''
          })
        });
        
        if (!response.ok) {
          throw new Error(`GitDiagram server at ${url} returned status ${response.status}`);
        }
        
        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error(`Response body from ${url} is not readable`);
        }
        
        let streamBuffer = "";
        const decoder = new TextDecoder();
        let result = null;
        
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          streamBuffer += decoder.decode(value);
          
          const normalized = streamBuffer.replace(/\r\n/g, "\n");
          const rawEvents = normalized.split("\n\n");
          streamBuffer = rawEvents.pop() ?? "";
          
          for (const rawEvent of rawEvents) {
            if (!rawEvent.trim()) continue;
            const lines = rawEvent.split("\n");
            for (const line of lines) {
              if (!line.startsWith("data:")) continue;
              const payload = line.slice(5).trim();
              if (!payload) continue;
              try {
                const message = JSON.parse(payload);
                if (onProgress) {
                  onProgress(message);
                }
                if (message.status === 'complete') {
                  result = {
                    compiled: message.diagram,
                    explanation: message.explanation,
                    graph: message.graph
                  };
                } else if (message.status === 'error') {
                  throw new Error(message.error || "Generation stream reported an error");
                }
              } catch (e) {
                if (e.message && (e.message.includes("reported an error") || e.message.includes("offline"))) {
                  throw e;
                }
              }
            }
          }
        }
        
        if (streamBuffer.trim()) {
          const lines = streamBuffer.split("\n");
          for (const line of lines) {
            if (line.startsWith("data:")) {
              const payload = line.slice(5).trim();
              if (payload) {
                try {
                  const message = JSON.parse(payload);
                  if (onProgress) onProgress(message);
                  if (message.status === 'complete') {
                    result = {
                      compiled: message.diagram,
                      explanation: message.explanation,
                      graph: message.graph
                    };
                  } else if (message.status === 'error') {
                    throw new Error(message.error || "Generation stream reported an error");
                  }
                } catch (e) {
                  if (e.message && (e.message.includes("reported an error") || e.message.includes("offline"))) {
                    throw e;
                  }
                }
              }
            }
          }
        }
        
        if (!result) {
          throw new Error("Generation stream finished without completion payload");
        }
        
        return result;
      } catch (err) {
        console.warn(`Connection to local server ${url} failed:`, err);
        lastError = err;
      }
    }
    
    throw lastError || new Error("All local GitDiagram endpoints failed to respond");
  }

  async function generateDiagram(owner, repo, tree, readme, onProgress) {
    return streamFromLocalServer(owner, repo, onProgress);
  }

  return { 
    callModel,
    writeVirtualFile,
    runIndexer,
    runPrioritizer,
    runFileSummarizer,
    runBugHunter,
    runSecurityAuditor,
    runQualityReviewer,
    runContributionFinder,
    runReportSynthesizer,
    analyzeFindings, 
    analyzeIssue, 
    generateFixPlan, 
    generatePRDraft, 
    rankOpportunities, 
    analyzeRepo, 
    analyzeOpportunities, 
    analyzeIssues, 
    analyzeBugs, 
    generateDiagram 
  };
})();
