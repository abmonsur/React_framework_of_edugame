// Graph labels shared by proposals, discussion, scoring and comparison.
export function createGraphPresentation({ state }) {
  function nodeLabel(nodeId) {
    return state.game?.nodes.find((node) => node.id === nodeId)?.label || nodeId;
  }

  function edgeLabel(edge) {
    if (!edge) return "Unknown edge";
    return `${nodeLabel(edge.source)} ${edge.label} ${nodeLabel(edge.target)}`;
  }

  return { nodeLabel, edgeLabel };
}
