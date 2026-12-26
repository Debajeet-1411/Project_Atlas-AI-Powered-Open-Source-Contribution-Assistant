/* ============================================================
   Project-Atlas — Planning agent
   Decides which agents look at which files. Every call costs quota, so the
   number of scans is capped.
   ============================================================ */

const { callModel } = require('../config/models');
const { SCANNERS } = require('./scanners');

const MAX_SCANS = Number(process.env.MAX_SCANS) || 8;

/** Used when the AI plan is unavailable: spread the agents over the top files. */
function defaultPlan(files) {
  const order = ['bugHunter', 'securityAuditor', 'bugHunter', 'qualityReviewer', 'contributionFinder', 'bugHunter', 'securityAuditor', 'contributionFinder'];
  const seen = new Set();
  const tasks = [];
  order.forEach((agent, i) => {
    if (!files.length) return;
    const file = files[i % files.length].path;
    if (!seen.has(agent + file)) { seen.add(agent + file); tasks.push({ agent, file, instructions: '' }); }
  });
  return { strategy: 'Default plan: the most depended-on files, split across the four agents.', tasks: tasks.slice(0, MAX_SCANS) };
}

async function plan({ owner, repo, files, onWait }) {
  const allowed = new Set(files.map(f => f.path));
  const reply = await callModel('planning', [
    { role: 'system', content: `You plan a code review. Choose which agent reads which file.
Agents: bugHunter, securityAuditor, qualityReviewer, contributionFinder.
Rules: at most ${MAX_SCANS} tasks, one agent and one file per task, only file paths from the list. Use every agent at least once. Use securityAuditor only where outside input is handled.
Reply with JSON only: {"strategy":"1-2 sentences","tasks":[{"agent":"bugHunter","file":"path","instructions":"what to focus on"}]}` },
    { role: 'user', content: `Repository: ${owner}/${repo}\nFiles, most important first:\n${files.map(f => `${f.path} (${f.size} bytes, used by ${f.dependents} files)`).join('\n')}` }
  ], { onWait });

  const seen = new Set();
  const tasks = (Array.isArray(reply.tasks) ? reply.tasks : []).filter(t => {
    const key = `${t?.agent}:${t?.file}`;
    if (!t || !SCANNERS[t.agent] || !allowed.has(t.file) || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, MAX_SCANS).map(t => ({ agent: t.agent, file: t.file, instructions: String(t.instructions || '') }));

  if (tasks.length === 0) throw new Error('the AI plan had no usable tasks');
  return { strategy: String(reply.strategy || ''), tasks };
}

module.exports = { plan, defaultPlan };
