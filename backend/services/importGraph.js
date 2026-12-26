/* ============================================================
   Project-Atlas — Import graph (no AI involved)

   Reads import statements and links each one to the real file it points
   at. Used to rank files, to give the verifier related code, and to draw
   the architecture diagram. Covers JavaScript/TypeScript, Python and C/C++.
   ============================================================ */

const { posix } = require('path');

const JS = /\.(js|mjs|cjs|jsx|ts|tsx|vue|svelte)$/i;
const PY = /\.pyi?$/i;
const C = /\.(c|cc|cpp|h|hpp)$/i;
const SOURCE = /\.(js|mjs|cjs|jsx|ts|tsx|vue|svelte|pyi?|go|java|rb|php|rs|c|cc|cpp|h|hpp|cs|swift|kt|dart|scala)$/i;
const TEST = /(^|\/)(tests?|__tests__|specs?|e2e|cypress|fixtures?)\/|(\.|_|-)(test|spec)\.|(^|\/)(test_|conftest)/i;
const VENDORED = /(^|\/)(extern|external|third_party|vendored|static|assets|docs?|examples?|benchmarks?|migrations)\/|\.min\.|\.bundle\./i;

function jsImports(code) {
  const found = [];
  const re = /\b(?:import|export)\s+(?:[\w*{}\s,$]+?\s+from\s+)?['"]([^'"\n]+)['"]|\b(?:require|import)\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g;
  for (let m; (m = re.exec(code));) found.push(m[1] || m[2]);
  return found;
}

function resolveJs(from, spec, files) {
  if (!spec.startsWith('.')) return []; // an npm package, not part of this repo
  const base = posix.normalize(posix.join(posix.dirname(from), spec));
  const exts = ['', '.js', '.ts', '.tsx', '.jsx', '.mjs', '.cjs', '.vue', '.svelte'];
  const tries = [
    ...exts.map(e => base + e),
    ...exts.slice(1).map(e => `${base}/index${e}`),
    base.replace(/\.js$/, '.ts'), base.replace(/\.js$/, '.tsx')
  ];
  const hit = tries.find(t => files.has(t));
  return hit ? [hit] : [];
}

function pyImports(code) {
  const found = [];
  for (const m of code.matchAll(/^[ \t]*from\s+(\.*)([\w.]*)\s+import\s+(\([^)]*\)|[^\n#]+)/gm)) {
    const names = m[3].replace(/[()\\]/g, ' ').replace(/#.*$/gm, '').split(',')
      .map(n => n.trim().split(/\s+as\s+/)[0]).filter(n => /^\w+$/.test(n));
    found.push({ dots: m[1].length, module: m[2], names });
  }
  for (const m of code.matchAll(/^[ \t]*import\s+([^\n#]+)/gm)) {
    for (const part of m[1].split(',')) {
      const module = part.trim().split(/\s+as\s+/)[0];
      if (/^[\w.]+$/.test(module)) found.push({ dots: 0, module, names: [] });
    }
  }
  return found;
}

function resolvePy(from, { dots, module, names }, files, roots) {
  const modulePath = module.split('.').filter(Boolean).join('/');
  let bases;
  if (dots) {
    let dir = posix.dirname(from);
    for (let i = 1; i < dots; i++) dir = posix.dirname(dir);
    bases = [dir === '.' ? '' : `${dir}/`];
  } else {
    bases = roots;
  }
  const file = p => files.has(`${p}.py`) ? `${p}.py` : files.has(`${p}/__init__.py`) ? `${p}/__init__.py` : null;
  for (const base of bases) {
    const target = (base + modulePath).replace(/\/$/, '');
    // "from pkg import thing": thing may itself be a file inside pkg
    const submodules = names.map(n => file(target ? `${target}/${n}` : n)).filter(Boolean);
    const own = target ? file(target) : null;
    if (submodules.length || own) return submodules.length ? submodules : [own];
  }
  return [];
}

function buildGraph(files, read) {
  const known = new Set(files.map(f => f.path));
  // Python packages may sit at the root or under a folder such as src/ or py/
  const roots = ['', ...new Set(files.filter(f => /^[^/]+\/[^/]+\/__init__\.py$/.test(f.path)).map(f => `${f.path.split('/')[0]}/`))];
  const nodes = [];
  const edges = new Map();

  for (const file of files) {
    if (!SOURCE.test(file.path)) continue;
    nodes.push({ id: file.path, size: file.size, test: TEST.test(file.path) });
    const code = read(file.path);
    if (!code) continue;

    let targets = [];
    if (JS.test(file.path)) targets = jsImports(code).flatMap(s => resolveJs(file.path, s, known));
    else if (PY.test(file.path)) targets = pyImports(code).flatMap(i => resolvePy(file.path, i, known, roots));
    else if (C.test(file.path)) {
      targets = [...code.matchAll(/^\s*#\s*include\s+"([^"]+)"/gm)]
        .map(m => posix.normalize(posix.join(posix.dirname(file.path), m[1]))).filter(t => known.has(t));
    }
    for (const to of targets) {
      if (to !== file.path) edges.set(`${file.path}\n${to}`, { from: file.path, to });
    }
  }
  return { nodes, edges: [...edges.values()] };
}

/** Files that import this one, and files this one imports. */
function neighbors(graph, file) {
  return {
    importedBy: graph.edges.filter(e => e.to === file).map(e => e.from),
    imports: graph.edges.filter(e => e.from === file).map(e => e.to)
  };
}

/** Rank source files by how much other code depends on them. */
function rankFiles(graph) {
  const dependents = new Map();
  for (const e of graph.edges) {
    if (!TEST.test(e.from)) dependents.set(e.to, (dependents.get(e.to) || 0) + 1);
  }
  return graph.nodes
    .filter(n => !n.test && !VENDORED.test(n.id) && n.size > 400 && !/\.config\.\w+$/.test(n.id))
    .map(n => {
      const fanIn = dependents.get(n.id) || 0;
      const score = Math.log2(1 + fanIn) * 10
        + Math.min(n.size / 2000, 12)
        + (/(^|\/)(index|main|app|server|cli)\.\w+$/i.test(n.id) ? 8 : 0)
        + (/auth|login|session|token|crypto|sql|upload|request|handler|router|parser/i.test(n.id) ? 10 : 0)
        - (/__init__\.py$/.test(n.id) ? 15 : 0)
        - n.id.split('/').length;
      return { path: n.id, size: n.size, dependents: fanIn, score: Math.round(score * 10) / 10 };
    })
    .sort((a, b) => b.score - a.score);
}

/** Group files into folders so the diagram stays readable. */
function folderDiagram(graph, maxFolders = 14) {
  const source = graph.nodes.filter(n => !n.test && !VENDORED.test(n.id));
  if (source.length === 0) return { nodes: [], edges: [] };

  // Start with top-level folders, then keep splitting the biggest one while it fits
  const split = new Set();
  const folderOf = id => {
    const parts = id.split('/').slice(0, -1);
    let name = parts[0] || '(root)';
    for (let d = 1; d < parts.length && split.has(name); d++) name = parts.slice(0, d + 1).join('/');
    return name;
  };
  const count = () => {
    const counts = new Map();
    for (const n of source) counts.set(folderOf(n.id), (counts.get(folderOf(n.id)) || 0) + 1);
    return counts;
  };
  let counts = count();
  for (const tried = new Set(); ;) {
    const next = [...counts].filter(([name, n]) => n > 3 && !tried.has(name)).sort((a, b) => b[1] - a[1])[0];
    if (!next) break;
    tried.add(next[0]);
    split.add(next[0]);
    const after = count();
    if (after.size <= maxFolders) counts = after;
    else split.delete(next[0]);
  }
  const kept = [...counts].sort((a, b) => b[1] - a[1]).slice(0, maxFolders).map(([name]) => name);
  const ids = new Map(kept.map((name, i) => [name, `f${i}`]));

  const links = new Map();
  const isSource = new Set(source.map(n => n.id));
  for (const e of graph.edges) {
    if (!isSource.has(e.from) || !isSource.has(e.to)) continue;
    const from = ids.get(folderOf(e.from)), to = ids.get(folderOf(e.to));
    if (from && to && from !== to) links.set(`${from}>${to}`, (links.get(`${from}>${to}`) || 0) + 1);
  }
  return {
    nodes: kept.map(name => ({ id: ids.get(name), label: name, files: counts.get(name), path: name === '(root)' ? '' : name })),
    edges: [...links].sort((a, b) => b[1] - a[1]).slice(0, 30)
      .map(([key, count]) => { const [from, to] = key.split('>'); return { from, to, count }; }),
    hiddenFolders: counts.size - kept.length
  };
}

module.exports = { buildGraph, neighbors, rankFiles, folderDiagram, TEST };
