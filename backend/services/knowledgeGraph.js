/* ============================================================
   OSS-Guru Backend — Shared Knowledge Graph Service
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { WORKSPACE_DIR } = require('./gitManager');

const CONTEXTS_DIR = path.join(WORKSPACE_DIR, 'contexts');

function getContextPath(owner, repo) {
  const folder = `${owner}_${repo}`.replace(/[^a-zA-Z0-9_]/g, '_');
  const fullPath = path.join(CONTEXTS_DIR, folder);
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(fullPath, { recursive: true });
  }
  return fullPath;
}

function getGraphPath(owner, repo) {
  return path.join(getContextPath(owner, repo), 'graph.json');
}

function getGraph(owner, repo) {
  const filePath = getGraphPath(owner, repo);
  if (!fs.existsSync(filePath)) {
    return { nodes: [], edges: [] };
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return { nodes: [], edges: [] };
  }
}

function saveGraph(owner, repo, graph) {
  const filePath = getGraphPath(owner, repo);
  fs.writeFileSync(filePath, JSON.stringify(graph, null, 2), 'utf8');
  return graph;
}

function addNode(owner, repo, node) {
  const graph = getGraph(owner, repo);
  const idx = graph.nodes.findIndex(n => n.id === node.id || (node.file && n.file === node.file && n.id === node.id));
  if (idx !== -1) {
    graph.nodes[idx] = { ...graph.nodes[idx], ...node };
  } else {
    graph.nodes.push(node);
  }
  saveGraph(owner, repo, graph);
  return graph;
}

function addEdge(owner, repo, edge) {
  const graph = getGraph(owner, repo);
  const exists = graph.edges.some(e => e.from === edge.from && e.to === edge.to && e.relation === edge.relation);
  if (!exists) {
    graph.edges.push(edge);
    saveGraph(owner, repo, graph);
  }
  return graph;
}

function mergeGraphData(owner, repo, { nodes = [], edges = [] }) {
  const graph = getGraph(owner, repo);
  
  for (const node of nodes) {
    if (!node || !node.id) continue;
    const idx = graph.nodes.findIndex(n => n.id === node.id);
    if (idx !== -1) {
      graph.nodes[idx] = { ...graph.nodes[idx], ...node };
    } else {
      graph.nodes.push(node);
    }
  }

  for (const edge of edges) {
    if (!edge || !edge.from || !edge.to) continue;
    const exists = graph.edges.some(e => e.from === edge.from && e.to === edge.to && e.relation === edge.relation);
    if (!exists) {
      graph.edges.push(edge);
    }
  }

  saveGraph(owner, repo, graph);
  return graph;
}

/**
 * Find all neighbors (nodes and connecting edges) for a given file or node ID
 * Essential for incremental diff analysis and anti-hallucination verification
 */
function getNeighbors(owner, repo, queryIdOrFile) {
  const graph = getGraph(owner, repo);
  const matchingNodes = graph.nodes.filter(n => 
    n.id.toLowerCase() === queryIdOrFile.toLowerCase() || 
    (n.file && n.file.toLowerCase().includes(queryIdOrFile.toLowerCase()))
  );

  const nodeIds = new Set(matchingNodes.map(n => n.id));
  const relatedEdges = graph.edges.filter(e => nodeIds.has(e.from) || nodeIds.has(e.to));

  for (const edge of relatedEdges) {
    nodeIds.add(edge.from);
    nodeIds.add(edge.to);
  }

  const relatedNodes = graph.nodes.filter(n => nodeIds.has(n.id));

  return {
    nodes: relatedNodes,
    edges: relatedEdges
  };
}

/**
 * Save a markdown context summary in shared memory
 */
function saveContextMarkdown(owner, repo, filename, markdownContent) {
  const dir = getContextPath(owner, repo);
  const filePath = path.join(dir, filename.endsWith('.md') ? filename : `${filename}.md`);
  fs.writeFileSync(filePath, markdownContent, 'utf8');
  return filePath;
}

/**
 * Read a markdown context summary from shared memory
 */
function getContextMarkdown(owner, repo, filename) {
  const dir = getContextPath(owner, repo);
  const filePath = path.join(dir, filename.endsWith('.md') ? filename : `${filename}.md`);
  if (!fs.existsSync(filePath)) return null;
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

module.exports = {
  getContextPath,
  getGraph,
  saveGraph,
  addNode,
  addEdge,
  mergeGraphData,
  getNeighbors,
  saveContextMarkdown,
  getContextMarkdown
};
