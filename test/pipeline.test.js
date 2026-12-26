// Runs the pipeline pieces without calling any AI service.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.WORKSPACE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
process.env.GROQ_KEY = 'test-groq'; process.env.GEMINI_KEY = 'test-gemini';

const { isValidName, readFile, listFiles } = require('../backend/services/gitManager');
const { buildGraph, rankFiles } = require('../backend/services/importGraph');
const { locateQuote } = require('../backend/agents/verification');
const { healthScore } = require('../backend/agents/synthesizer');
const { callModel } = require('../backend/config/models');
const jobs = require('../backend/services/jobQueue');

test('repository names that could escape the workspace are refused', () => {
  assert.ok(isValidName('fossasia', 'visdom'));
  assert.ok(isValidName('vercel', 'next.js'));
  for (const [o, r] of [['..', '..'], ['a', '..'], ['a/b', 'c'], ['--upload-pack=x', 'y'], ['a', '-x'], ['a', 'b/../c'], ['', 'x']]) {
    assert.ok(!isValidName(o, r), `${o}/${r}`);
  }
});

test('file reads stay inside the clone', () => {
  const root = path.join(process.env.WORKSPACE_DIR, 'repos', 'me', 'app');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'a.js'), 'hello');
  fs.writeFileSync(path.join(process.env.WORKSPACE_DIR, 'secret.env'), 'KEY=1');
  assert.equal(readFile('me', 'app', 'a.js'), 'hello');
  assert.equal(readFile('me', 'app', '../../../secret.env'), null);
  assert.equal(readFile('me', 'app', path.join(process.env.WORKSPACE_DIR, 'secret.env')), null);
  assert.equal(listFiles('me', 'app').length, 1);
});

test('imports are linked to real files', () => {
  const code = {
    'src/app.js': "import { x } from './util';\nconst y = require('./lib');",
    'src/util.js': '', 'src/lib/index.js': '',
    'pkg/__init__.py': '', 'pkg/core.py': 'from . import tools\nfrom .deep.mod import (\n  a,\n  b,\n)\nimport os', 'pkg/tools.py': '',
    'pkg/deep/__init__.py': '', 'pkg/deep/mod.py': 'from pkg.tools import thing\nfrom ..core import z'
  };
  const graph = buildGraph(Object.keys(code).map(p => ({ path: p, size: 1000 })), p => code[p]);
  const has = (from, to) => assert.ok(graph.edges.some(e => e.from === from && e.to === to), `${from} -> ${to}`);
  has('src/app.js', 'src/util.js'); has('src/app.js', 'src/lib/index.js');
  has('pkg/core.py', 'pkg/tools.py'); has('pkg/core.py', 'pkg/deep/mod.py');
  has('pkg/deep/mod.py', 'pkg/tools.py'); has('pkg/deep/mod.py', 'pkg/core.py');
  assert.equal(graph.edges.length, 6);
  assert.equal(rankFiles(graph).length, 8);
});

test('empty __init__.py files still count as packages', () => {
  const root = path.join(process.env.WORKSPACE_DIR, 'repos', 'me', 'py');
  fs.mkdirSync(path.join(root, 'py', 'pkg'), { recursive: true });
  fs.writeFileSync(path.join(root, 'py/pkg/__init__.py'), '');
  fs.writeFileSync(path.join(root, 'py/pkg/a.py'), 'from pkg.b import x');
  fs.writeFileSync(path.join(root, 'py/pkg/b.py'), 'x = 1');
  const graph = buildGraph(listFiles('me', 'py'), f => readFile('me', 'py', f));
  assert.deepEqual(graph.edges, [{ from: 'py/pkg/a.py', to: 'py/pkg/b.py' }]);
});

test('a finding must quote code that exists', () => {
  const code = 'a = 1\nif x is None:\n    return   foo(x)\nreturn foo(x)';
  assert.equal(locateQuote(code, 'return foo(x)', 4), 4);
  assert.equal(locateQuote(code, 'return foo(x)', 3), 3);
  assert.equal(locateQuote(code, 'return bar(x)', 3), null);
  assert.equal(locateQuote(code, '', 3), null);
});

test('no score when most scans failed', () => {
  assert.equal(healthScore([], { planned: 12, succeeded: 3 }), null);
  assert.equal(healthScore([{ type: 'bug', severity: 'High', confidence: 100 }], { planned: 8, succeeded: 8 }), 88);
});

test('a rate limit switches provider, and a retired model falls through', async () => {
  const hits = [];
  global.fetch = async url => {
    const groq = String(url).includes('groq');
    hits.push(groq ? 'groq' : 'gemini');
    if (groq) return new Response(JSON.stringify({ error: { message: 'slow down' } }), { status: 429, headers: { 'retry-after': '40' } });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }));
  };
  assert.deepEqual(await callModel('bugHunter', [{ role: 'user', content: 'x' }]), { ok: true });
  assert.deepEqual(hits, ['groq', 'gemini']);
  await callModel('bugHunter', [{ role: 'user', content: 'x' }]); // groq is still paused
  assert.deepEqual(hits, ['groq', 'gemini', 'gemini']);
});

test('a cancelled job can not turn into a completed one', () => {
  const job = jobs.createJob('me', 'app');
  jobs.cancelJob(job.id);
  jobs.updateJob(job.id, { status: 'completed' });
  assert.equal(jobs.getJob(job.id).status, 'cancelled');
});
