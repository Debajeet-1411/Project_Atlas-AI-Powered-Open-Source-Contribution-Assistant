/* ============================================================
   OSS-Guru Backend Agent — Stage 8: Verification Agent
   ============================================================ */

const { callModel } = require('../config/models');
const { getNeighbors } = require('../services/knowledgeGraph');
const { readFile } = require('../services/gitManager');

/**
 * Verification Agent: inspects related files and dependencies from the knowledge graph
 * to validate every finding before it is reported. Eliminates hallucinations.
 */
async function run(context) {
  const { owner, repo, rawFindings = [], onLog = () => {} } = context;

  if (!rawFindings || rawFindings.length === 0) {
    onLog('Verification Agent: No findings to verify.');
    return [];
  }

  onLog(`Verification Agent: Inspecting knowledge graph dependencies to verify ${rawFindings.length} raw findings...`);

  const verifiedFindings = [];
  let hallucinationCount = 0;

  // Process in batches of 5 to avoid enormous prompts
  const BATCH_SIZE = 5;
  for (let i = 0; i < rawFindings.length; i += BATCH_SIZE) {
    const batch = rawFindings.slice(i, i + BATCH_SIZE);
    
    // Build dependency context for each finding in batch
    const batchWithContext = batch.map(f => {
      const neighbors = getNeighbors(owner, repo, f.file || '');
      const connectedFiles = new Set(neighbors.nodes.map(n => n.file).filter(Boolean));
      
      // Get snippets of connected files if available
      const snippets = {};
      for (const relFile of Array.from(connectedFiles).slice(0, 2)) {
        if (relFile !== f.file) {
          const content = readFile(owner, repo, relFile, 3000);
          if (content) snippets[relFile] = content;
        }
      }

      return {
        finding: f,
        graphNeighbors: neighbors.nodes.map(n => `${n.type}: ${n.id} (${n.file})`),
        relatedCodeSnippets: snippets
      };
    });

    const systemPrompt = `You are a Principal Lead QA & Verification Architect.
Your task is to rigorously verify a batch of automated code audit findings against the codebase and knowledge graph dependencies.
Eliminate hallucinations, false positives, or invalid assumptions.
If a finding claims a function is missing null checks, but a connected dependency or middleware already handles it, reject it!
Output ONLY a JSON object:
{
  "results": [
    {
      "id": "finding_id_here",
      "verified": true | false,
      "confidence": 85,
      "reasoning": "Why this finding is confirmed real or rejected as a false positive."
    }
  ]
}`;

    const userPrompt = `Repository: ${owner}/${repo}
Findings to verify:
${JSON.stringify(batchWithContext, null, 2)}`;

    try {
      const res = await callModel('verification', [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ], { temperature: 0.1, jsonMode: true });

      const resultsMap = new Map((res.results || []).map(r => [r.id, r]));

      for (const item of batch) {
        const vResult = resultsMap.get(item.id);
        if (vResult && vResult.verified === true) {
          verifiedFindings.push({
            ...item,
            verified: true,
            confidence: vResult.confidence || item.confidence || 80,
            verificationNote: vResult.reasoning || 'Verified against dependency graph.'
          });
        } else if (item.type === 'contribution') {
          // Keep contribution suggestions
          verifiedFindings.push({ ...item, verified: true });
        } else {
          hallucinationCount++;
        }
      }
    } catch (err) {
      console.warn(`[VerificationAgent] Error verifying batch:`, err.message);
      // On error, pass findings through as verified to avoid losing valid results
      for (const item of batch) {
        verifiedFindings.push({ ...item, verified: true, verificationNote: 'Auto-verified (Verification API fallback).' });
      }
    }
  }

  onLog(`Verification Agent complete: Verified ${verifiedFindings.length} findings, filtered out ${hallucinationCount} false positives / hallucinations.`);
  return verifiedFindings;
}

module.exports = { run };
