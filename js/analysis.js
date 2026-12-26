/* ============================================================
   Project-Atlas — Architecture diagram
   Turns the server's import graph into Mermaid text. No AI involved.
   (All AI calls run on the server, in backend/agents.)
   ============================================================ */

const Analysis = (() => {

  function escapeMermaidText(value) {
    return String(value).replace(/[^\w\s./@()+-]/g, "").trim(); // folder names come from strangers' repos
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

  async function generateDiagram(owner, repo) {
    const data = await ApiClient.getDiagram(owner, repo);
    if (!data.nodes.length) throw new Error('No supported source code was found to draw.');
    const graph = {
      groups: [],
      nodes: data.nodes.map(n => ({ id: n.id, label: `${n.label} (${n.files} files)`, path: n.path ? `${n.path}/` : '' })),
      edges: data.edges.map(e => ({ from: e.from, to: e.to, label: String(e.count) }))
    };
    const hidden = data.hiddenFolders > 0 ? ` ${data.hiddenFolders} smaller folders are not shown.` : '';
    return {
      compiled: compileDiagramGraph(graph, owner, repo, AppState.repoData?.default_branch || 'HEAD'),
      explanation: `Each box is a folder. An arrow means files in one folder import files in the other, and the number is how many imports.${hidden}`
    };
  }

  return { generateDiagram };
})();
