/* ============================================================
   Project-Atlas — Saved results: import graph, notes, report
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { WORKSPACE_DIR, assertValidName } = require('./gitManager');

function folder(kind, owner, repo) {
  assertValidName(owner, repo);
  // "__" can't appear in a GitHub owner name, so two repos never share a folder
  return path.join(WORKSPACE_DIR, kind, `${owner}__${repo}`.toLowerCase());
}

function write(kind, owner, repo, name, content) {
  const dir = folder(kind, owner, repo);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, name);
  fs.writeFileSync(`${target}.tmp`, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  fs.renameSync(`${target}.tmp`, target); // readers never see a half-written file
}

function read(kind, owner, repo, name) {
  try { return fs.readFileSync(path.join(folder(kind, owner, repo), name), 'utf8'); } catch { return null; }
}

function readJson(kind, owner, repo, name) {
  try { return JSON.parse(read(kind, owner, repo, name)); } catch { return null; }
}

const saveGraph = (o, r, graph) => write('contexts', o, r, 'graph.json', graph);
const getGraph = (o, r) => readJson('contexts', o, r, 'graph.json');
const saveNote = (o, r, name, text) => write('contexts', o, r, name, text);
const saveReport = (o, r, report, markdown) => {
  write('reports', o, r, 'latest_report.json', report);
  write('reports', o, r, 'final_report.md', markdown);
};
const getReport = (o, r) => readJson('reports', o, r, 'latest_report.json');

/** Everything the agents wrote, for the "Agent Files" page. */
function listOutputs(owner, repo) {
  const out = {};
  for (const [kind, prefix] of [['contexts', 'context'], ['reports', 'reports']]) {
    let names = [];
    try { names = fs.readdirSync(folder(kind, owner, repo)); } catch { /* nothing saved yet */ }
    for (const name of names) {
      if (/\.(md|json)$/.test(name)) out[`${prefix}/${name}`] = read(kind, owner, repo, name);
    }
  }
  return out;
}

function removeResults(owner, repo) {
  for (const kind of ['contexts', 'reports']) fs.rmSync(folder(kind, owner, repo), { recursive: true, force: true });
}

module.exports = { saveGraph, getGraph, saveNote, saveReport, getReport, listOutputs, removeResults };
