"use strict";

function createGraphScoring({ deepClone }) {
function normalizeComparable(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function edgeKey(edge) {
  return [
    normalizeComparable(edge.source),
    normalizeComparable(edge.target),
    normalizeComparable(edge.label),
  ].join("|");
}

function edgeDirectionKey(edge) {
  return [
    normalizeComparable(edge.source),
    normalizeComparable(edge.target),
  ].join("|");
}

function findGoldMatch(goldEdges, playerEdge, predicate) {
  return goldEdges.find((goldEdge) => predicate(goldEdge, playerEdge)) || null;
}

function scoreGraph(playerEdges = [], goldEdges = []) {
  const goldExactCounts = new Map();
  goldEdges.forEach((edge) => {
    const key = edgeKey(edge);
    goldExactCounts.set(key, (goldExactCounts.get(key) || 0) + 1);
  });

  const playerExactCounts = new Map();
  const edgeAnalyses = playerEdges.map((edge) => {
    const key = edgeKey(edge);
    playerExactCounts.set(key, (playerExactCounts.get(key) || 0) + 1);
    const availableExact = goldExactCounts.get(key) || 0;
    if (availableExact > 0) {
      goldExactCounts.set(key, availableExact - 1);
      return {
        edge: deepClone(edge),
        status: "correct",
        goldEdgeId: findGoldMatch(goldEdges, edge, (gold, candidate) => edgeKey(gold) === edgeKey(candidate))?.id || null,
      };
    }

    const reversed = findGoldMatch(goldEdges, edge, (gold, candidate) => (
      normalizeComparable(gold.source) === normalizeComparable(candidate.target)
      && normalizeComparable(gold.target) === normalizeComparable(candidate.source)
      && normalizeComparable(gold.label) === normalizeComparable(candidate.label)
    ));
    if (reversed) {
      return {
        edge: deepClone(edge),
        status: "reversed",
        goldEdgeId: reversed.id,
        expected: deepClone(reversed),
      };
    }

    const wronglyLabeled = findGoldMatch(goldEdges, edge, (gold, candidate) => (
      edgeDirectionKey(gold) === edgeDirectionKey(candidate)
      && normalizeComparable(gold.label) !== normalizeComparable(candidate.label)
    ));
    if (wronglyLabeled) {
      return {
        edge: deepClone(edge),
        status: "wrongly_labeled",
        goldEdgeId: wronglyLabeled.id,
        expected: deepClone(wronglyLabeled),
      };
    }

    return {
      edge: deepClone(edge),
      status: "incorrect",
      goldEdgeId: null,
    };
  });

  const missingEdges = [];
  const consumedExact = new Map();
  goldEdges.forEach((goldEdge) => {
    const key = edgeKey(goldEdge);
    const playerCount = playerExactCounts.get(key) || 0;
    const consumed = consumedExact.get(key) || 0;
    if (consumed < playerCount) {
      consumedExact.set(key, consumed + 1);
    } else {
      missingEdges.push({
        edge: deepClone(goldEdge),
        status: "missing",
      });
    }
  });

  const correctEdgeCount = edgeAnalyses.filter((item) => item.status === "correct").length;
  const precision = playerEdges.length ? correctEdgeCount / playerEdges.length : 0;
  const recall = goldEdges.length ? correctEdgeCount / goldEdges.length : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    precision,
    recall,
    f1,
    correctEdgeCount,
    playerEdgeCount: playerEdges.length,
    goldEdgeCount: goldEdges.length,
    edgeAnalyses,
    missingEdges,
    incorrectEdgeCount: edgeAnalyses.filter((item) => item.status === "incorrect").length,
    reversedEdgeCount: edgeAnalyses.filter((item) => item.status === "reversed").length,
    wronglyLabeledEdgeCount: edgeAnalyses.filter((item) => item.status === "wrongly_labeled").length,
    missingEdgeCount: missingEdges.length,
  };
}

  return { scoreGraph };
}

module.exports = { createGraphScoring };
