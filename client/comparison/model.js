// Existing comparison algorithms, including retained Prediction/Context analysis.
export function createComparisonModel({
  comparisonGraphLayout,
  discussionEventIdForNode,
  discussionEventLabel,
  edgeLabel,
  graphEdgesFromChange,
  graphEdgesFromPuzzleSubmission,
  nodeLabel,
  relationLabelForPuzzleRole,
  state,
  submittedEventIdForSlotId,
  submittedRoleLabel,
  userName,
}) {
  const PREDICTION_MAX_DEPTH = 3;
  function comparisonAlternatives(visibleProposals = []) {
    const alternatives = [];
    const sharedEdges = comparisonEdges(state.game?.sharedEdges || [], "shared");
    alternatives.push({
      id: "shared",
      type: "shared",
      label: state.game?.phase === "initial_proposals" ? "Starting graph" : "Puzzle board",
      meta: edgeCountText(sharedEdges.length),
      edges: sharedEdges,
    });

    visibleProposals
      .slice()
      .sort((left, right) => userName(left.playerId).localeCompare(userName(right.playerId)))
      .forEach((proposal) => {
        const rawEdges = proposal.metadata?.type === "puzzle-board"
          ? graphEdgesFromPuzzleSubmission(proposal)
          : graphEdgesFromChange(proposal.change);
        const edges = comparisonEdges(rawEdges, proposal.id);
        const scoreText = proposal.score ? ` · F1 ${Math.round(Number(proposal.score.f1 || 0) * 100)}%` : "";
        const filled = Number(proposal.metadata?.puzzle?.filledCount || proposal.metadata?.filledCount || 0);
        const total = Number(proposal.metadata?.puzzle?.totalSlots || proposal.metadata?.totalSlots || 0);
        const slotText = total ? ` · ${filled}/${total} slots` : "";
        alternatives.push({
          id: `proposal:${proposal.id}`,
          type: "proposal",
          proposalId: proposal.id,
          proposal,
          label: `${userName(proposal.playerId)} submission`,
          meta: `${edgeCountText(edges.length)}${slotText}${scoreText}`,
          edges,
        });
      });

    if ((state.game?.goldEdges || []).length) {
      const goldEdges = comparisonEdges(state.game.goldEdges, "gold");
      alternatives.push({
        id: "gold",
        type: "gold",
        label: "Solution graph",
        meta: edgeCountText(goldEdges.length),
        edges: goldEdges,
      });
    }

    return alternatives;
  }

  function comparisonEdges(edges = [], sourceId = "graph") {
    return edges
      .filter((edge) => edge?.source && edge?.target && edge?.label)
      .map((edge, index) => ({
        ...edge,
        id: edge.id || `${sourceId}-edge-${index + 1}`,
      }));
  }

  function edgeCountText(count) {
    return `${count} edge${count === 1 ? "" : "s"}`;
  }

  function normalizeComparisonPuzzleEvent(event = {}, index = 0) {
    const id = String(event.id || `event-${index + 1}`).trim();
    const rawOrder = Number(event.order);
    const order = Number.isFinite(rawOrder) ? rawOrder : index;
    const sceneIndex = Number(event.scene_index ?? event.image_index ?? order);
    return {
      ...event,
      id,
      order,
      trigger: String(event.trigger || event.action || event.description || id).trim(),
      sceneLabel: String(event.sceneLabel || event.scene_label || `Scene ${Number.isFinite(sceneIndex) ? sceneIndex + 1 : order + 1}`).trim(),
      slots: comparisonPuzzleSlots(event, id),
    };
  }

  function mergeComparisonPuzzleEvent(existing, incoming) {
    const slotsById = new Map((existing.slots || []).map((slot) => [slot.slotId, slot]));
    (incoming.slots || []).forEach((slot) => {
      const current = slotsById.get(slot.slotId);
      slotsById.set(slot.slotId, current ? mergeComparisonPuzzleSlot(current, slot) : slot);
    });
    return {
      ...existing,
      ...incoming,
      order: Math.min(Number(existing.order) || 0, Number(incoming.order) || 0),
      trigger: incoming.trigger || existing.trigger,
      sceneLabel: incoming.sceneLabel || existing.sceneLabel,
      slots: [...slotsById.values()],
    };
  }

  function comparisonPuzzleSlots(event = {}, eventId = "") {
    const rawSlots = Array.isArray(event.slots) && event.slots.length
      ? event.slots
      : importedComparisonEventSlots(event, eventId);
    return rawSlots
      .map((slot) => normalizeComparisonPuzzleSlot(slot, eventId))
      .filter((slot) => slot.slotId);
  }

  function importedComparisonEventSlots(event = {}, eventId = "") {
    const valueFor = (role) => {
      if (role === "agent") return comparisonListValue(event.agent) || "Not specified";
      if (role === "patient") return comparisonListValue(event.patient) || "Not specified";
      if (role === "location") return String(event.location || "").trim() || "Not specified";
      if (role === "time") return String(event.time || "").trim() || "Not specified";
      return "Not specified";
    };
    return ["agent", "patient", "location", "time"].map((role) => ({
      slotId: `${eventId}:${role}`,
      role,
      label: submittedRoleLabel(role),
      relation: relationLabelForPuzzleRole(role),
      expectedValue: valueFor(role),
    }));
  }

  function comparisonListValue(value) {
    if (Array.isArray(value)) return value.filter(Boolean).join(", ");
    return String(value || "").trim();
  }

  function normalizeComparisonPuzzleSlot(slot = {}, eventId = "") {
    const slotId = String(slot.slotId || slot.expectedSlotId || "").trim();
    const role = String(slot.role || puzzleRoleFromSlotId(slotId) || "").trim();
    const resolvedSlotId = slotId || (eventId && role ? `${eventId}:${role}` : "");
    return {
      ...slot,
      slotId: resolvedSlotId,
      eventId: submittedEventIdForSlotId(resolvedSlotId) || eventId,
      role,
      label: String(slot.label || submittedRoleLabel(role || "Piece")).trim(),
      relation: String(slot.relation || relationLabelForPuzzleRole(role)).trim(),
      expectedValue: String(slot.expectedValue || slot.expected || slot.value || "").trim(),
    };
  }

  function mergeComparisonPuzzleSlot(existing, incoming) {
    return {
      ...existing,
      ...incoming,
      role: incoming.role || existing.role,
      label: incoming.label || existing.label,
      relation: incoming.relation || existing.relation,
      expectedValue: incoming.expectedValue || existing.expectedValue,
    };
  }

  function puzzleRoleFromSlotId(slotId) {
    const id = String(slotId || "").trim();
    const divider = id.lastIndexOf(":");
    return divider >= 0 ? id.slice(divider + 1) : "";
  }

  function fallbackComparisonSlot(slotId) {
    return normalizeComparisonPuzzleSlot({ slotId }, submittedEventIdForSlotId(slotId));
  }

  function comparisonEvidenceKeywords(edge) {
    const values = [
      nodeLabel(edge?.source),
      nodeLabel(edge?.target),
      edge?.label,
    ];
    return [...new Set(values
      .flatMap((value) => String(value || "").split(/\s*,\s*|\s+and\s+/i))
      .map((value) => normalizeComparisonText(value))
      .filter((value) => value && value.length > 1))];
  }

  function comparisonEvidenceSources() {
    const sources = [];
    (state.game?.puzzleData?.events || []).forEach((event) => {
      const text = [
        event.source_text,
        event.paragraph,
        event.sentence,
        event.description,
        event.text,
        event.scene_text,
      ].filter(Boolean).join(" ");
      if (!text) return;
      sources.push({
        id: `event:${event.id || sources.length}`,
        eventId: event.id || "",
        title: event.id ? discussionEventLabel(event.id) : event.trigger || "Event source",
        text,
      });
    });
    (state.game?.sourceTexts || []).forEach((sourceText) => {
      sources.push({
        id: `source:${sourceText.id}`,
        eventId: "",
        title: sourceText.title || "Source text",
        text: sourceText.body || "",
      });
    });
    (state.game?.puzzleData?.scenes || []).forEach((scene, index) => {
      const text = [
        scene.text,
        scene.description,
        scene.caption,
        scene.image_prompt,
      ].filter(Boolean).join(" ");
      if (!text) return;
      sources.push({
        id: `scene:${scene.id || index}`,
        eventId: scene.event_id || scene.eventId || "",
        title: scene.title || `Figure ${index + 1}`,
        text,
      });
    });
    if (state.game?.puzzleData?.story) {
      sources.push({
        id: "story",
        eventId: "",
        title: state.game.puzzleData.title || "Source story",
        text: state.game.puzzleData.story,
      });
    }
    return sources;
  }

  function comparisonEvidenceScore(source, keywords, eventIds) {
    const text = normalizeComparisonText(`${source.title || ""} ${source.text || ""}`);
    let score = source.eventId && eventIds.has(source.eventId) ? 5 : 0;
    keywords.forEach((keyword) => {
      if (!keyword) return;
      if (text.includes(keyword)) score += keyword.includes(" ") ? 2 : 1;
    });
    return score;
  }

  function comparisonSnippet(value, keywords, maxLength = 220) {
    const text = String(value || "").replace(/\s+/g, " ").trim();
    if (text.length <= maxLength) return text;
    const lower = text.toLowerCase();
    const matchIndexes = keywords
      .map((keyword) => lower.indexOf(keyword))
      .filter((index) => index >= 0);
    const matchIndex = matchIndexes.length ? Math.min(...matchIndexes) : 0;
    const start = Math.max(0, matchIndex - 70);
    const end = Math.min(text.length, start + maxLength);
    return `${start > 0 ? "... " : ""}${text.slice(start, end).trim()}${end < text.length ? " ..." : ""}`;
  }

  function comparisonScenarioNodeIds(analysis) {
    const changed = [];
    [analysis.left.nodeStatuses, analysis.right.nodeStatuses].forEach((statuses) => {
      statuses.forEach((status, nodeId) => {
        if (status !== "same" && !changed.includes(nodeId)) changed.push(nodeId);
      });
    });
    const all = analysis.layout.nodeIds.length
      ? analysis.layout.nodeIds
      : (state.game?.nodes || []).map((node) => node.id);
    return [...new Set([...changed, ...all])]
      .map((id) => ({ id, label: nodeLabel(id) }))
      .filter((node) => node.id);
  }

  function compareAlternativePredictions(leftAlternative, rightAlternative, scenarioNodeId) {
    const leftItems = predictionItemsForAlternative(leftAlternative, scenarioNodeId);
    const rightItems = predictionItemsForAlternative(rightAlternative, scenarioNodeId);
    const leftKeys = new Set(leftItems.map((item) => item.key));
    const rightKeys = new Set(rightItems.map((item) => item.key));
    return {
      left: leftItems.map((item) => ({ ...item, status: rightKeys.has(item.key) ? "same" : "unique" })),
      right: rightItems.map((item) => ({ ...item, status: leftKeys.has(item.key) ? "same" : "unique" })),
    };
  }

  function predictionItemsForAlternative(alternative, scenarioNodeId) {
    if (!scenarioNodeId) return [];
    const edges = comparisonEdges(alternative.edges, alternative.id)
      .slice()
      .sort((left, right) => edgeLabel(left).localeCompare(edgeLabel(right)));
    const outgoing = new Map();
    edges.forEach((edge) => {
      if (!outgoing.has(edge.source)) outgoing.set(edge.source, []);
      outgoing.get(edge.source).push(edge);
    });

    const queue = [{ nodeId: scenarioNodeId, path: [] }];
    const expanded = new Set([scenarioNodeId]);
    const seenKeys = new Set();
    const items = [];
    while (queue.length && items.length < 16) {
      const current = queue.shift();
      (outgoing.get(current.nodeId) || []).forEach((edge) => {
        const path = [...current.path, edge];
        const key = path.map(comparisonEdgeKey).join(">");
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        items.push({
          key,
          depth: path.length,
          target: edge.target,
          text: predictionText(scenarioNodeId, path),
        });
        if (path.length < PREDICTION_MAX_DEPTH && !expanded.has(edge.target)) {
          expanded.add(edge.target);
          queue.push({ nodeId: edge.target, path });
        }
      });
    }
    return items;
  }

  function predictionText(startNodeId, path) {
    const last = path[path.length - 1];
    if (path.length === 1) {
      return `${nodeLabel(startNodeId)} may ${last.label} ${nodeLabel(last.target)}.`;
    }
    const route = path.map((edge) => `${nodeLabel(edge.source)} ${edge.label} ${nodeLabel(edge.target)}`).join(" -> ");
    return `${nodeLabel(startNodeId)} may reach ${nodeLabel(last.target)} through ${route}.`;
  }

  function analyzeContextAlternatives(leftAlternative, rightAlternative) {
    const fragmentAnalysis = analyzeGraphAlternatives(leftAlternative, rightAlternative);
    const contextEdges = comparisonEdges(state.game?.sharedEdges || [], "context");
    const leftFragmentEdges = comparisonEdges(leftAlternative.edges, leftAlternative.id);
    const rightFragmentEdges = comparisonEdges(rightAlternative.edges, rightAlternative.id);
    const leftEdgeAnalyses = contextEdgeAnalyses(leftFragmentEdges, fragmentAnalysis.left.edges, contextEdges);
    const rightEdgeAnalyses = contextEdgeAnalyses(rightFragmentEdges, fragmentAnalysis.right.edges, contextEdges);
    const nodeIds = comparisonNodeIds(
      leftEdgeAnalyses.map((analysis) => analysis.edge),
      rightEdgeAnalyses.map((analysis) => analysis.edge),
    );
    return {
      layout: comparisonGraphLayout(nodeIds),
      left: {
        edges: leftEdgeAnalyses,
        nodeStatuses: comparisonContextNodeStatuses(nodeIds, leftEdgeAnalyses, fragmentAnalysis.left.nodeStatuses),
      },
      right: {
        edges: rightEdgeAnalyses,
        nodeStatuses: comparisonContextNodeStatuses(nodeIds, rightEdgeAnalyses, fragmentAnalysis.right.nodeStatuses),
      },
    };
  }

  function contextEdgeAnalyses(fragmentEdges, fragmentAnalyses, contextEdges) {
    const fragmentKeys = new Set(fragmentEdges.map(comparisonEdgeKey));
    const fragmentStatusByKey = new Map(fragmentAnalyses.map((analysis) => [comparisonEdgeKey(analysis.edge), analysis.status]));
    const seenContextKeys = new Set();
    const contextual = contextEdges
      .filter((edge) => {
        const key = comparisonEdgeKey(edge);
        if (fragmentKeys.has(key) || seenContextKeys.has(key)) return false;
        seenContextKeys.add(key);
        return true;
      })
      .map((edge) => ({ edge, status: "context" }));
    return [
      ...contextual,
      ...fragmentEdges.map((edge) => ({
        edge,
        status: fragmentStatusByKey.get(comparisonEdgeKey(edge)) || "unique",
      })),
    ];
  }

  function comparisonContextNodeStatuses(nodeIds, edgeAnalyses, fragmentNodeStatuses) {
    const displayNodeIds = new Set(comparisonNodeIds(edgeAnalyses.map((analysis) => analysis.edge), []));
    const statuses = new Map();
    nodeIds.forEach((nodeId) => {
      if (!displayNodeIds.has(nodeId)) {
        statuses.set(nodeId, "ghost");
        return;
      }
      const fragmentStatus = fragmentNodeStatuses.get(nodeId);
      statuses.set(nodeId, fragmentStatus && fragmentStatus !== "ghost" ? fragmentStatus : "context");
    });
    return statuses;
  }

  function analyzeGraphAlternatives(leftAlternative, rightAlternative) {
    const leftEdges = comparisonEdges(leftAlternative.edges, leftAlternative.id);
    const rightEdges = comparisonEdges(rightAlternative.edges, rightAlternative.id);
    const leftEdgeAnalyses = leftEdges.map((edge) => ({
      edge,
      status: comparisonEdgeStatus(edge, rightEdges),
    }));
    const rightEdgeAnalyses = rightEdges.map((edge) => ({
      edge,
      status: comparisonEdgeStatus(edge, leftEdges),
    }));
    const nodeIds = comparisonNodeIds(leftEdges, rightEdges);
    const changedNodeIds = new Set();
    [...leftEdgeAnalyses, ...rightEdgeAnalyses]
      .filter((analysis) => analysis.status !== "same")
      .forEach((analysis) => {
        changedNodeIds.add(analysis.edge.source);
        changedNodeIds.add(analysis.edge.target);
      });

    return {
      sameEdgeCount: leftEdgeAnalyses.filter((analysis) => analysis.status === "same").length,
      leftDifferentEdgeCount: leftEdgeAnalyses.filter((analysis) => analysis.status !== "same").length,
      rightDifferentEdgeCount: rightEdgeAnalyses.filter((analysis) => analysis.status !== "same").length,
      differentNodeCount: [...changedNodeIds].length,
      layout: comparisonGraphLayout(nodeIds),
      left: {
        edges: leftEdgeAnalyses,
        nodeStatuses: comparisonNodeStatuses(nodeIds, leftEdges, rightEdges, changedNodeIds),
      },
      right: {
        edges: rightEdgeAnalyses,
        nodeStatuses: comparisonNodeStatuses(nodeIds, rightEdges, leftEdges, changedNodeIds),
      },
    };
  }

  function comparisonEdgeStatus(edge, otherEdges = []) {
    if (otherEdges.some((candidate) => comparisonEdgeKey(candidate) === comparisonEdgeKey(edge))) return "same";
    if (otherEdges.some((candidate) => comparisonDirectionKey(candidate) === comparisonDirectionKey(edge))) return "label-different";
    if (otherEdges.some((candidate) => comparisonReverseDirectionKey(candidate) === comparisonDirectionKey(edge))) {
      const sameLabel = otherEdges.some((candidate) => (
        comparisonReverseDirectionKey(candidate) === comparisonDirectionKey(edge)
        && normalizeComparisonText(candidate.label) === normalizeComparisonText(edge.label)
      ));
      return sameLabel ? "direction-different" : "structure-different";
    }
    return "unique";
  }

  function normalizeComparisonText(value) {
    return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function comparisonEdgeKey(edge) {
    return [edge.source, edge.target, edge.label].map(normalizeComparisonText).join("|");
  }

  function comparisonDirectionKey(edge) {
    return [edge.source, edge.target].map(normalizeComparisonText).join("|");
  }

  function comparisonReverseDirectionKey(edge) {
    return [edge.target, edge.source].map(normalizeComparisonText).join("|");
  }

  function comparisonNodeIds(leftEdges = [], rightEdges = []) {
    const ids = new Set();
    [...leftEdges, ...rightEdges].forEach((edge) => {
      ids.add(edge.source);
      ids.add(edge.target);
    });
    return [...ids].sort(compareComparisonNodes);
  }

  function compareComparisonNodes(leftId, rightId) {
    const left = comparisonNodeSortKey(leftId);
    const right = comparisonNodeSortKey(rightId);
    for (let index = 0; index < left.length; index += 1) {
      if (left[index] < right[index]) return -1;
      if (left[index] > right[index]) return 1;
    }
    return 0;
  }

  function comparisonNodeSortKey(nodeId) {
    const node = (state.game?.nodes || []).find((candidate) => candidate.id === nodeId);
    const eventId = discussionEventIdForNode(nodeId);
    const event = (state.game?.puzzleData?.events || []).find((candidate) => candidate.id === eventId);
    const roleOrder = {
      action: 0,
      agent: 1,
      location: 2,
      patient: 3,
      time: 4,
    };
    return [
      Number.isFinite(Number(event?.order)) ? Number(event.order) : 9999,
      eventId,
      roleOrder[node?.type] ?? roleOrder[String(nodeId).split(":").pop()] ?? 50,
      normalizeComparisonText(node?.label || nodeId),
    ];
  }

  function comparisonNodeStatuses(nodeIds, ownEdges, otherEdges, changedNodeIds) {
    const ownNodeIds = new Set(comparisonNodeIds(ownEdges, []));
    const otherNodeIds = new Set(comparisonNodeIds(otherEdges, []));
    const statuses = new Map();
    nodeIds.forEach((nodeId) => {
      if (!ownNodeIds.has(nodeId)) {
        statuses.set(nodeId, "ghost");
      } else if (!otherNodeIds.has(nodeId)) {
        statuses.set(nodeId, "unique");
      } else if (changedNodeIds.has(nodeId)) {
        statuses.set(nodeId, "changed");
      } else {
        statuses.set(nodeId, "same");
      }
    });
    return statuses;
  }

  function comparisonVisualClass(status) {
    if (status === "same") return "same";
    if (status === "unique") return "unique";
    if (status === "context") return "context";
    return "changed";
  }

  function comparisonStatusLabel(status) {
    return {
      same: "Exact match",
      unique: "Only here",
      "label-different": "Changed label",
      "direction-different": "Reversed",
      "structure-different": "Changed direction and label",
      context: "Shared context",
    }[status] || "Changed";
  }

  return {
    comparisonAlternatives,
    comparisonEdges,
    edgeCountText,
    normalizeComparisonPuzzleEvent,
    mergeComparisonPuzzleEvent,
    comparisonPuzzleSlots,
    importedComparisonEventSlots,
    comparisonListValue,
    normalizeComparisonPuzzleSlot,
    mergeComparisonPuzzleSlot,
    puzzleRoleFromSlotId,
    fallbackComparisonSlot,
    comparisonEvidenceKeywords,
    comparisonEvidenceSources,
    comparisonEvidenceScore,
    comparisonSnippet,
    comparisonScenarioNodeIds,
    compareAlternativePredictions,
    predictionItemsForAlternative,
    predictionText,
    analyzeContextAlternatives,
    contextEdgeAnalyses,
    comparisonContextNodeStatuses,
    analyzeGraphAlternatives,
    comparisonEdgeStatus,
    normalizeComparisonText,
    comparisonEdgeKey,
    comparisonDirectionKey,
    comparisonReverseDirectionKey,
    comparisonNodeIds,
    compareComparisonNodes,
    comparisonNodeSortKey,
    comparisonNodeStatuses,
    comparisonVisualClass,
    comparisonStatusLabel,
  };
}
