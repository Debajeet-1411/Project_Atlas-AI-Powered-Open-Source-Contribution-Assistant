/* ============================================================
   OSS-Guru Backend Agent — Stage 11: PR Generator
   ============================================================ */

const { callModel } = require('../config/models');
const fs = require('fs');
const path = require('path');
const { getReportPath } = require('./synthesizer');

/**
 * PR Generator Agent: generates a professional, production-ready pull request draft,
 * including PR title, description, testing checklist, review notes, and changelog.
 * Stores output as `pr_draft.md` in the workspace reports folder.
 */
async function run(context) {
  const { owner, repo, fixPlan, item = {}, onLog = () => {} } = context;

  onLog(`PR Generator drafting pull request for "${fixPlan?.title || item.title || 'fix'}"...`);

  const systemPrompt = `You are a Principal Open-Source Maintainer & PR Author.
Draft a rigorous, clear, and professional pull request based on the provided technical fix plan and issue details.
Output ONLY a JSON object:
{
  "prTitle": "fix(auth): add null check in parseUser to prevent TypeError on invalid ID",
  "prDescription": "### Summary\nThis PR resolves a potential null pointer dereference in \`parseUser()\` when handling invalid or corrupted user IDs.\n\n### Root Cause\nPreviously, \`parseUser()\` returned \`null\` on malformed input without downstream guards.\n\n### Changes Made\n- Added null guard in \`src/user.js\` before property access\n- Added regression test for invalid ID payloads",
  "testingChecklist": [
    "Verified existing test suite passes",
    "Added unit test in test/user.spec.js asserting HTTP 400 on null parse",
    "Tested manually against mock staging endpoint"
  ],
  "reviewNotes": "Reviewers should check if any other middleware relies on parseUser returning null.",
  "changelog": "Fixed potential runtime crash when querying invalid user IDs."
}`;

  const userPrompt = `Repository: ${owner}/${repo}
Item: ${JSON.stringify(item, null, 2)}
Fix Plan: ${JSON.stringify(fixPlan, null, 2)}`;

  try {
    const prDraft = await callModel('prGenerator', [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], { temperature: 0.25, jsonMode: true });

    // Build markdown document
    const md = `# Pull Request Draft — ${owner}/${repo}

## Title
\`${prDraft.prTitle || 'fix: update codebase'}\`

## Description
${prDraft.prDescription || 'See fix plan.'}

## Testing Checklist
${(prDraft.testingChecklist || []).map(t => `- [ ] ${t}`).join('\n')}

## Maintainer Review Notes
> [!NOTE]
> ${prDraft.reviewNotes || 'Please review changes carefully.'}

## Changelog Entry
\`${prDraft.changelog || 'Updated codebase.'}\`
`;

    // Save to disk
    const rDir = getReportPath(owner, repo);
    const draftPath = path.join(rDir, 'pr_draft.md');
    fs.writeFileSync(draftPath, md, 'utf8');

    onLog(`PR Generator complete: Draft saved to workspace at ${draftPath}.`);
    return {
      ...prDraft,
      draftPath,
      markdown: md
    };
  } catch (err) {
    onLog(`PR Generator error: ${err.message}. Creating fallback PR draft.`);
    const fallbackMd = `# Pull Request Draft — ${owner}/${repo}\n\n## Title\n\`fix: ${item.title || 'address issue'}\`\n\n## Description\nImplements fix according to remediation plan.\n`;
    const rDir = getReportPath(owner, repo);
    const draftPath = path.join(rDir, 'pr_draft.md');
    fs.writeFileSync(draftPath, fallbackMd, 'utf8');
    return {
      prTitle: `fix: ${item.title || 'address issue'}`,
      prDescription: 'Implements fix according to remediation plan.',
      testingChecklist: ['Run regression tests'],
      reviewNotes: 'Standard review.',
      changelog: `Fixed ${item.title || 'issue'}.`,
      draftPath,
      markdown: fallbackMd
    };
  }
}

module.exports = { run };
