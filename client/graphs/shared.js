import { createFitZoom, setUserZoom, actualZoom, fitZoomToElements, userZoomForScale, bindZoomWheel } from "./zoom.js";

import { unionFocusRects, graphFocusAdjustment } from "./geometry.js";

export function createSharedGraph({
  sharedPuzzleInteractionActive,
  api,
  appendSvgArrowMarker,
  canEditCollaborativePuzzleBoard,
  clampNumber,
  collaborativePuzzleDisplayProgress,
  createSvgElement,
  cssEscape,
  discussionEventIdForNode,
  discussionFocusEventId,
  discussionItemForEvent,
  edgeFromPuzzleSlot,
  els,
  escapeHtml,
  nodeLabel,
  pointInDomRect,
  puzzleProgressSlotMap,
  renderGame,
  restorePuzzleProgressForCurrentBoard,
  roleIsTeacher,
  sceneForSubmittedEvent,
  setStatus,
  state,
  submissionEdgeCurve,
  submissionPointOnCubic,
  submissionRectAnchor,
  submissionRectCenter,
  syncSubmittedPuzzleBoardStage,
  toggleSharedPuzzleSidePanel,
  updateSubmittedPuzzleEdges,
  userName,
  usesCollaborativePuzzleBoard,
  usesPrivatePuzzleBoard,
  usesPuzzleBoardSharedGraph,
}) {
  const SHARED_PUZZLE_BOARD_SIDE = 2800;
  const SHARED_GRAPH_ZOOM_FLOOR = 0.1;
  const SHARED_GRAPH_ZOOM_MAX = 2.4;
  const SHARED_GRAPH_ZOOM_STEP = 0.1;

  let constructionRequest = null;
  let activeSharedGraphPan = null;
  let focusBaseline = null;
  let pendingFocus = null;
  let focusGeneration = 0;
  let zoomInteracting = false;

  function observeRemoteGraphContent() {
    if (window.mosaicReactBridge?.ownsCollaboration && state.game?.phase === "collaborative_construction"
      || window.mosaicReactBridge?.ownsResults && ["scoring_discussion", "corrections", "final_results"].includes(state.game?.phase)) return;
    focusGeneration += 1;
    const game = state.game;
    if (!game) { focusBaseline = null; pendingFocus = null; return; }
    const key = `${game.id}|${game.phase}|${state.user?.id}`;
    const events = new Set((game?.collaborativePuzzleProgress?.placedEvents || []).map(item => item.eventId));
    const edges = new Set((game?.sharedEdges || []).map(item => item.id));
    if (!focusBaseline || focusBaseline.key !== key) {
      focusBaseline = { key, events, edges };
      pendingFocus = null;
      return;
    }
    const addedEvents = [...events].filter(id => !focusBaseline.events.has(id));
    const addedEdges = (game.sharedEdges || []).filter(edge => !focusBaseline.edges.has(edge.id));
    focusBaseline = { key, events, edges };
    if (game.phase !== "collaborative_construction") { pendingFocus = null; return; }
    // Active pointer batches are intentionally skipped, not replayed after the
    // user's manipulation. The bridge separately retains the live controller.
    if (state.collaborativeMovePending || sharedPuzzleInteractionActive() || activeSharedGraphPan || zoomInteracting) {
      pendingFocus = null;
      return;
    }
    if (addedEvents.length || addedEdges.length) {
      pendingFocus = {
        events: [...new Set([...(pendingFocus?.events || []), ...addedEvents])],
        edges: [...(pendingFocus?.edges || []), ...addedEdges],
      };
    }
  }

  function suppressLocalGraphContent(game) {
    focusBaseline = {
      key: `${game.id}|${game.phase}|${state.user?.id}`,
      events: new Set((game.collaborativePuzzleProgress?.placedEvents || []).map(item => item.eventId)),
      edges: new Set((game.sharedEdges || []).map(item => item.id)),
    };
    pendingFocus = null;
    focusGeneration += 1;
  }

  function focusRemoteGraphContent({ skip = false } = {}) {
    // Fixed collaborative event grids retain the viewer's position on remote
    // additions; navigation belongs to the viewer, not the polling response.
    if (skip || (usesCollaborativePuzzleBoard() && els.sharedPuzzleBoard?.classList.contains("initial-proposal-grid"))) {
      pendingFocus = null;
      return;
    }
    const batch = pendingFocus;
    if (!batch) return;
    const generation = focusGeneration;
    const viewport = els.graph;
    // General non-puzzle graphs have a fixed scale and no zoom mechanism.
    const supportsZoom = usesCollaborativePuzzleBoard() || Boolean(viewport.querySelector(".mp-puzzle-graph-canvas"));
    const focusZoom = () => supportsZoom ? sharedGraphZoom() : 1;
    const focusMinZoom = () => supportsZoom ? sharedGraphMinZoom() : 1;
    const measure = () => {
      const elements = [];
      for (const id of batch.events) {
        const cluster = viewport.querySelector(`.event-graph-cluster[data-event-id="${cssEscape(id)}"]`);
        if (cluster) elements.push(cluster.querySelector(".event-action-node") || cluster);
      }
      for (const edge of batch.edges) {
        for (const id of [edge.source, edge.target]) {
          const node = viewport.querySelector(`[data-node-id="${cssEscape(id)}"]`)
            || viewport.querySelector(`.argument-piece[data-argument-id="${cssEscape(id)}"]`)
            || viewport.querySelector(`[data-accept-argument-id="${cssEscape(id)}"]`)?.closest(".argument-node")
            || (id.endsWith(":action") ? viewport.querySelector(`.event-graph-cluster[data-event-id="${cssEscape(id.slice(0, -7))}"] .event-action-node`) : null);
          if (node) elements.push(node);
          const loose = viewport.querySelector(`.board-piece[data-argument-id="${cssEscape(id)}"]`);
          if (loose) elements.push(loose);
        }
        const path = viewport.querySelector(`path[data-edge-id="${cssEscape(edge.target)}"]`)
          || viewport.querySelector(`path[data-edge-id="${cssEscape(edge.id)}"]`);
        if (path) elements.push(path);
        // Puzzle SVG paths use slot IDs, which can differ from the connected
        // piece/node ID when a player connects a piece from another event.
        for (const slot of state.game.collaborativePuzzleProgress?.slots || []) {
          const relation = edgeFromPuzzleSlot(slot);
          if (relation?.source === edge.source && relation.target === edge.target && relation.label === edge.label) {
            const slotPath = viewport.querySelector(`path[data-edge-id="${cssEscape(slot.slotId)}"]`);
            if (slotPath) elements.push(slotPath);
          }
        }
      }
      return unionFocusRects(elements.map(element => element.getBoundingClientRect()));
    };
    const valid = () => generation === focusGeneration && pendingFocus === batch && viewport.isConnected;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!valid()) return;
      if (!viewport.clientWidth || !viewport.clientHeight || !viewport.getClientRects().length
        || sharedPuzzleInteractionActive() || activeSharedGraphPan || zoomInteracting) {
        pendingFocus = null;
        return;
      }
      const bounds = () => {
        const rect = viewport.getBoundingClientRect();
        return { left: rect.left + viewport.clientLeft, top: rect.top + viewport.clientTop,
          width: viewport.clientWidth, height: viewport.clientHeight };
      };
      const adjustment = graphFocusAdjustment(measure(), bounds(), focusZoom(), focusMinZoom());
      if (!adjustment) { pendingFocus = null; return; }
      const pan = () => {
        if (!valid()) return;
        if (sharedPuzzleInteractionActive() || activeSharedGraphPan || zoomInteracting) {
          pendingFocus = null;
          return;
        }
        const next = graphFocusAdjustment(measure(), bounds(), focusZoom(), focusMinZoom());
        if (next) { viewport.scrollLeft += next.dx; viewport.scrollTop += next.dy; }
        pendingFocus = null;
      };
      if (adjustment.zoom < focusZoom()) {
        setSharedGraphZoom(adjustment.zoom);
        requestAnimationFrame(() => requestAnimationFrame(pan));
      } else pan();
    }));
  }

  function canExecuteProposal(proposal) {
    return state.user?.role === "student"
      && state.game?.phase === "collaborative_construction"
      && state.game.currentTurnUserId === state.user.id
      && proposal.playerId === state.user.id
      && proposal.status === "submitted";
  }

  async function executeProposal(proposalId) {
    const { game } = await api(`/api/games/${state.game.id}/proposals/${proposalId}/execute`, {
      method: "POST",
      body: {},
    });
    suppressLocalGraphContent(game);
    state.game = game;
    renderGame();
    setStatus("Proposal executed.");
  }

  async function resetConstruction() {
    if (state.game?.phase !== "collaborative_construction") {
      throw new Error("The board can only be reset during Collaborative Construction.");
    }
    const teacherReset = roleIsTeacher();
    if (!teacherReset && state.game?.collaborativeConstructionUndoAvailable === false) {
      throw new Error("There are no collaborative construction moves to undo.");
    }
    const confirmed = window.confirm(teacherReset
      ? "Reset the entire collaborative board to its initial state?"
      : "Undo the most recent collaborative construction move?");
    if (!confirmed) return;

    const button = els.resetConstructionButton;
    if (button) {
      button.disabled = true;
      button.classList.add("mp-btn-loading");
    }
    try {
      const { game } = await api(`/api/games/${state.game.id}/construction/reset`, {
        method: "POST",
        body: {},
      });
      suppressLocalGraphContent(game);
      state.game = game;
      state.selectedNodeId = "";
      renderGame();
      setStatus("");
      // setStatus(teacherReset
      //   ? "The collaborative board was reset to its initial state."
      //   : "The most recent collaborative construction move was undone.");
    } finally {
      if (button) {
        button.disabled = false;
        button.classList.remove("mp-btn-loading");
      }
    }
  }

  function collaborativeProgressChange(progress) {
    const baseline = state.collaborativePuzzleRenderBaseline || collaborativePuzzleDisplayProgress();
    const previousSlots = puzzleProgressSlotMap(baseline);
    const knownNodeIds = new Set((state.game?.nodes || []).map((node) => node.id));
    const changedSlots = (progress?.slots || [])
      .filter((slot) => previousSlots.get(slot.slotId) !== slot.pieceId);

    let hasOffGraphSlot = false;
    for (const slot of changedSlots) {
      const edge = edgeFromPuzzleSlot(slot);
      if (!edge?.source || !edge?.target || !edge?.label) continue;
      if (knownNodeIds.has(edge.source) && knownNodeIds.has(edge.target)) {
        return { edge, hasOffGraphSlot: false };
      }
      hasOffGraphSlot = true;
    }

    return { edge: null, hasOffGraphSlot };
  }

  function syncCollaborativeMoveSubmitButton() {
    const button = els.submitCollaborativeMoveButton;
    if (!button) return;
    if (!usesCollaborativePuzzleBoard()) state.pendingCollaborativeMove = null;
    const isMyTurn = canEditCollaborativePuzzleBoard();
    button.hidden = !isMyTurn;
    button.disabled = state.collaborativeMovePending;
    button.title = "Submit the current board and advance the turn";
  }

  async function submitCollaborativePuzzleMove() {
    if (!canEditCollaborativePuzzleBoard()) {
      syncCollaborativeMoveSubmitButton();
      restorePuzzleProgressForCurrentBoard();
      return;
    }
    const progress = typeof window.exportPuzzleProgress === "function"
      ? window.exportPuzzleProgress()
      : null;
    const boardProposal = typeof window.buildPuzzleProposalFromBoard === "function"
      ? window.buildPuzzleProposalFromBoard()
      : null;
    await submitCollaborativeTurn(progress, boardProposal?.boardEdges || []);
  }

  async function submitCollaborativeTurn(progress, boardEdges = []) {
    if (state.collaborativeMovePending) return;
    state.collaborativeMovePending = true;
    const body = { puzzleProgress: progress, boardEdges, constructionRevision: state.game.constructionRevision ?? 0 };
    const signature = JSON.stringify([state.game.id, state.user?.id, body]);
    if (constructionRequest?.signature !== signature) {
      // getRandomValues also works on classroom HTTP origins where randomUUID is unavailable.
      const requestId = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
      constructionRequest = { signature, requestId };
    }
    body.requestId = constructionRequest.requestId;
    try {
      const { game } = await api(`/api/games/${state.game.id}/construction/submit`, {
        method: "POST",
        body,
      });
      constructionRequest = null;
      suppressLocalGraphContent(game);
      state.game = game;
      state.pendingCollaborativeMove = null;
      state.selectedNodeId = "";
      state.renderedPuzzleKey = "";
      renderGame();
      setStatus("");
    } finally {
      state.collaborativeMovePending = false;
    }
  }

  function scoreStatusClass(status) {
    if (!status) return "";
    return status === "correct" ? "correct" : "incorrect";
  }

  function scoreStatusLabel(status) {
    return {
      correct: "Correct",
      reversed: "Incorrect direction",
      wrongly_labeled: "Incorrect label",
      incorrect: "Incorrect",
      missing: "Missing",
    }[status] || "";
  }

  function graphScoreForPhase() {
    const phase = state.game?.phase;
    if (phase === "final_results") {
      return state.game.finalResults?.finalGraphAccuracy || state.game.scoring?.final || null;
    }
    if (["scoring_discussion", "corrections"].includes(phase)) {
      return state.game.scoring?.phase2 || null;
    }
    return null;
  }

  function scoreStatusByEdgeId(score) {
    const statuses = new Map();
    (score?.edgeAnalyses || []).forEach((analysis) => {
      if (!analysis.edge?.id) return;
      statuses.set(analysis.edge.id, analysis.status || "incorrect");
    });
    (score?.missingEdges || []).forEach((item, index) => {
      const id = missingDiscussionEdgeId(item.edge, index);
      statuses.set(id, "missing");
    });
    return statuses;
  }

  function missingDiscussionEdgeId(edge, index = 0) {
    return `missing:${edge?.id || `${edge?.source || "source"}:${edge?.label || "edge"}:${edge?.target || "target"}:${index}`}`;
  }

  function discussionRenderEdges(sharedEdges, score) {
    const edges = [...sharedEdges];
    (score?.missingEdges || []).forEach((item, index) => {
      if (!item.edge?.source || !item.edge?.target) return;
      edges.push({
        ...item.edge,
        id: missingDiscussionEdgeId(item.edge, index),
        discussionMissing: true,
      });
    });
    return edges;
  }

  function wrappedLabel(value, maxChars = 18, maxLines = 2) {
    const words = String(value || "").trim().split(/\s+/).filter(Boolean);
    const lines = [];
    words.forEach((word) => {
      const current = lines[lines.length - 1] || "";
      if (!current) {
        lines.push(word);
      } else if (`${current} ${word}`.length <= maxChars) {
        lines[lines.length - 1] = `${current} ${word}`;
      } else {
        lines.push(word);
      }
    });
    if (!lines.length) lines.push("");
    const clipped = lines.slice(0, maxLines);
    if (lines.length > maxLines) clipped[maxLines - 1] = `${clipped[maxLines - 1].replace(/\.+$/, "")}...`;
    return clipped;
  }

  function appendSvgLabel(group, label, x, y, options = {}) {
    const text = createSvgElement("text", {
      x,
      y,
      class: options.className || "",
      "text-anchor": options.anchor || "middle",
    });
    wrappedLabel(label, options.maxChars || 18, options.maxLines || 2).forEach((line, index) => {
      const tspan = createSvgElement("tspan", {
        x,
        dy: index ? "1.15em" : "0",
      });
      tspan.textContent = line;
      text.append(tspan);
    });
    group.append(text);
  }

  function syncLayoutAfterChatDockChange() {
    requestAnimationFrame(() => {
      if (els.graph?.classList.contains("mp-puzzle-shared-graph")) applySharedGraphZoom();
      if ((usesPrivatePuzzleBoard() || usesCollaborativePuzzleBoard()) && typeof window.syncPuzzleBoardLayout === "function") {
        window.syncPuzzleBoardLayout();
      }
    });
  }

  function renderGraph() {
    if (window.mosaicReactBridge?.ownsCollaboration && state.game?.phase === "collaborative_construction"
      || window.mosaicReactBridge?.ownsResults && ["scoring_discussion", "corrections", "final_results"].includes(state.game?.phase)) return;
    const nodes = state.game.nodes || [];
    const score = graphScoreForPhase();
    const edges = discussionRenderEdges(state.game.sharedEdges || [], score);
    if (!nodes.length) {
      els.graph.innerHTML = "<p>No visible graph nodes.</p>";
      els.graph.classList.remove("mp-puzzle-shared-graph", "puzzle-board-viewport");
      setSharedGraphZoomControlsVisible(false);
      return;
    }

    const statusByEdgeId = scoreStatusByEdgeId(score);
    const focusEventId = state.game.phase === "scoring_discussion" ? discussionFocusEventId(score) : "";
    const focusedDiscussionItem = focusEventId ? discussionItemForEvent(focusEventId, score) : null;
    if (usesCollaborativePuzzleBoard()) {
      els.graph.classList.add("mp-puzzle-shared-graph", "puzzle-board-viewport");
      ensureSharedPuzzleBoardShell();
      setSharedGraphZoomControlsVisible(true);
      return;
    }
    if (usesPuzzleBoardSharedGraph()) {
      renderPuzzleStyleSharedGraph(nodes, edges, statusByEdgeId, focusEventId, focusedDiscussionItem);
      return;
    }

    els.graph.classList.remove("mp-puzzle-shared-graph", "puzzle-board-viewport");
    setSharedGraphZoomControlsVisible(false);

    // Cluster nodes by event (ids look like "event-3:agent"); each cluster
    // shows the action node with its argument nodes in a row beneath it, and
    // clusters flow left-to-right in a grid. No more overlapping ellipse.
    const NODE_W = 150;
    const NODE_H = 74;
    const GAP = 16;
    const CELL_PAD_X = 48;
    const CELL_PAD_Y = 56;

    const clusterKey = (id) => (id.includes(":") ? id.split(":")[0] : id);
    const clusters = new Map();
    nodes.forEach((node) => {
      const key = clusterKey(node.id);
      if (!clusters.has(key)) clusters.set(key, []);
      clusters.get(key).push(node);
    });
    const clusterList = [...clusters.values()].map((members) => ({
      head: members.find((node) => node.type === "action") || members[0],
      args: members.filter((node) => node !== (members.find((candidate) => candidate.type === "action") || members[0])),
    }));

    const maxArgs = Math.max(1, ...clusterList.map((cluster) => cluster.args.length));
    const clusterW = Math.max(NODE_W, maxArgs * NODE_W + (maxArgs - 1) * GAP);
    const clusterH = NODE_H + 46 + NODE_H;
    const cellW = clusterW + CELL_PAD_X;
    const cellH = clusterH + CELL_PAD_Y;
    const availableWidth = Math.max(els.graph.clientWidth || 0, 760);
    const perRow = Math.max(1, Math.floor((availableWidth - GAP) / cellW));
    const rows = Math.ceil(clusterList.length / perRow);
    const canvasWidth = perRow * cellW + GAP;
    const canvasHeight = rows * cellH + GAP;

    const positions = new Map();
    clusterList.forEach((cluster, index) => {
      const col = index % perRow;
      const row = Math.floor(index / perRow);
      const originX = GAP + col * cellW + CELL_PAD_X / 2;
      const originY = GAP + row * cellH + CELL_PAD_Y / 2;
      positions.set(cluster.head.id, {
        left: originX + clusterW / 2,
        top: originY + NODE_H / 2,
      });
      const argsRowW = cluster.args.length * NODE_W + (cluster.args.length - 1) * GAP;
      cluster.args.forEach((node, argIndex) => {
        positions.set(node.id, {
          left: originX + (clusterW - argsRowW) / 2 + NODE_W / 2 + argIndex * (NODE_W + GAP),
          top: originY + NODE_H + 46 + NODE_H / 2,
        });
      });
    });

    // Foreground the events the player can act on right now.
    const actionableNodeIds = new Set();
    myExecutableEdges().forEach((edge) => {
      actionableNodeIds.add(edge.source);
      actionableNodeIds.add(edge.target);
    });
    const actionableClusters = new Set([...actionableNodeIds].map(clusterKey));
    const dimOthers = actionableClusters.size > 0 || Boolean(focusEventId);

    els.graph.innerHTML = `
      <div class="mp-graph-canvas ${focusEventId ? "discussion-focus-active" : ""}" data-focus-event-id="${escapeHtml(focusEventId)}" style="width:${canvasWidth}px;height:${canvasHeight}px;min-width:${canvasWidth}px;min-height:${canvasHeight}px">
        <svg class="mp-edge-svg" aria-hidden="true"></svg>
        ${nodes.map((node) => {
          const position = positions.get(node.id);
          const owned = node.ownerIds?.includes(state.user.id);
          const actionable = actionableNodeIds.has(node.id);
          const focused = focusEventId && clusterKey(node.id) === focusEventId;
          const inActionableCluster = actionableClusters.has(clusterKey(node.id));
          const dimmed = dimOthers && !inActionableCluster && !focused;
          return `
            <div class="mp-node ${owned ? "owned" : ""} ${node.id === state.selectedNodeId ? "selected" : ""} ${actionable ? "actionable" : ""} ${focused ? "discussion-focused" : ""} ${dimmed ? "dimmed" : ""}" data-node-id="${escapeHtml(node.id)}" style="left:${position.left}px;top:${position.top}px">
              <strong>${escapeHtml(node.label)}</strong>
              <small>${escapeHtml((node.ownerNames || []).join(", ") || node.type)}</small>
            </div>
          `;
        }).join("")}
      </div>
    `;

    requestAnimationFrame(() => {
      drawGraphEdges(edges, statusByEdgeId, focusedDiscussionItem);
      scrollDiscussionFocusIntoView(focusEventId);
    });
  }

  function renderPuzzleStyleSharedGraph(nodes, edges, statusByEdgeId, focusEventId, focusedDiscussionItem) {
    els.graph.classList.add("mp-puzzle-shared-graph", "puzzle-board-viewport");
    setSharedGraphZoomControlsVisible(true);

    const nodesById = new Map(nodes.map((node) => [node.id, node]));
    const representedNodeIds = new Set();
    const puzzleEvents = (state.game.puzzleData?.events || [])
      .slice()
      .sort((a, b) => (
        (Number(a.order ?? 0) - Number(b.order ?? 0))
        || String(a.id || "").localeCompare(String(b.id || ""))
      ));
    const clusters = puzzleEvents
      .map((event, index) => {
        const eventId = event.id || `event-${index + 1}`;
        const action = nodesById.get(`${eventId}:action`);
        const argsByRole = new Map(
          ["agent", "location", "patient", "time"]
            .map((role) => [role, nodesById.get(`${eventId}:${role}`)])
            .filter((entry) => Boolean(entry[1])),
        );
        const args = [...argsByRole.values()];
        if (!action && !args.length) return null;
        if (action) representedNodeIds.add(action.id);
        args.forEach((node) => representedNodeIds.add(node.id));
        return { event, eventId, action, argsByRole };
      })
      .filter(Boolean);
    const looseNodes = nodes.filter((node) => !representedNodeIds.has(node.id));

    const canvasWidth = SHARED_PUZZLE_BOARD_SIDE;
    const eventGridHeight = 56 + clusters.length * 330 + Math.max(0, clusters.length - 1) * 28;
    const looseRows = looseNodes.length ? Math.ceil(looseNodes.length / 4) : 0;
    const looseHeight = looseNodes.length ? 56 + looseRows * 108 + Math.max(0, looseRows - 1) * 14 : 0;
    const canvasHeight = Math.max(SHARED_PUZZLE_BOARD_SIDE, eventGridHeight + looseHeight);

    const actionableNodeIds = new Set();
    myExecutableEdges().forEach((edge) => {
      actionableNodeIds.add(edge.source);
      actionableNodeIds.add(edge.target);
    });
    const actionableClusters = new Set([...actionableNodeIds].map(discussionEventIdForNode));
    const dimOthers = actionableClusters.size > 0 || Boolean(focusEventId);
    const board = ensureSharedPuzzleBoardShell();
    board.className = `puzzle-board argument-graph story-argument-graph mp-graph-canvas mp-puzzle-graph-canvas ${focusEventId ? "discussion-focus-active" : ""}`;
    board.dataset.focusEventId = focusEventId;
    board.dataset.baseWidth = String(canvasWidth);
    board.dataset.baseHeight = String(canvasHeight);
    board.style.setProperty("--board-width", `${canvasWidth}px`);
    board.style.setProperty("--board-height", `${canvasHeight}px`);
    board.style.setProperty("--board-zoom", String(sharedGraphZoom()));
    board.style.setProperty("--shared-graph-zoom", String(sharedGraphZoom()));
    board.style.width = `${canvasWidth}px`;
    board.style.minWidth = `${canvasWidth}px`;
    board.style.height = `${canvasHeight}px`;
    board.style.minHeight = `${canvasHeight}px`;

    board.innerHTML = `
      <svg class="mp-edge-svg" aria-hidden="true"></svg>
      <div class="story-event-grid mp-shared-puzzle-event-grid">
        ${clusters.map((cluster) => sharedPuzzleClusterMarkup(cluster, actionableNodeIds, actionableClusters, dimOthers, focusEventId)).join("")}
      </div>
      ${looseNodes.length ? `
        <div class="mp-shared-puzzle-loose-node-list">
          ${looseNodes.map((node) => sharedPuzzleNodeMarkup(node, { role: node.type || "concept", event: null }, actionableNodeIds, actionableClusters, dimOthers, focusEventId)).join("")}
        </div>
      ` : ""}
    `;

    requestAnimationFrame(() => {
      applySharedGraphZoom();
      drawGraphEdges(edges, statusByEdgeId, focusedDiscussionItem);
      scrollDiscussionFocusIntoView(focusEventId);
    });
  }

  function ensureSharedPuzzleBoardShell() {
    let board = els.graph.querySelector("#mpSharedPuzzleBoard");
    if (board) {
      els.sharedPuzzleBoard = board;
      els.sharedPuzzleBoardStage = board.closest("#mpSharedPuzzleBoardStage");
      return board;
    }
    els.graph.innerHTML = `
      <div id="mpSharedPuzzleBoardStage" class="puzzle-board-stage mp-shared-graph-stage">
        <div id="mpSharedPuzzleBoard" class="puzzle-board" aria-live="polite"></div>
      </div>
    `;
    els.sharedPuzzleBoard = els.graph.querySelector("#mpSharedPuzzleBoard");
    els.sharedPuzzleBoardStage = els.graph.querySelector("#mpSharedPuzzleBoardStage");
    return els.sharedPuzzleBoard;
  }

  function sharedPuzzleClusterMarkup(cluster, actionableNodeIds, actionableClusters, dimOthers, focusEventId) {
    const action = cluster.action
      ? sharedPuzzleNodeMarkup(cluster.action, { role: "action", event: cluster.event }, actionableNodeIds, actionableClusters, dimOthers, focusEventId)
      : "";
    const branches = ["agent", "location", "patient", "time"].map((role) => {
      const node = cluster.argsByRole.get(role);
      if (!node) return "";
      return `
        <div class="argument-branch ${role}-branch">
          ${sharedPuzzleNodeMarkup(node, { role, event: cluster.event }, actionableNodeIds, actionableClusters, dimOthers, focusEventId)}
        </div>
      `;
    }).join("");
    return `
      <div class="event-graph-cluster mp-shared-puzzle-cluster" data-event-id="${escapeHtml(cluster.eventId || "")}">
        ${action}
        ${branches}
      </div>
    `;
  }

  const sharedZooms = new Map();
  function sharedZoomModel() {
    const key = state.game?.id || "shared";
    if (!sharedZooms.has(key)) sharedZooms.set(key, createFitZoom());
    return sharedZooms.get(key);
  }
  function sharedControlZoom() {
    if (usesCollaborativePuzzleBoard()) return Number(els.sharedPuzzleBoard?.dataset.userZoom ?? 0);
    return sharedZoomModel().userZoom;
  }
  function setSharedUserZoom(value, options = {}) {
    const zoom = sharedZoomModel();
    if (usesCollaborativePuzzleBoard()) zoom.fitScale = Number(els.sharedPuzzleBoard?.dataset.fitScale || 1);
    setUserZoom(zoom, value);
    setSharedGraphZoom(actualZoom(zoom), { ...options, userZoom: zoom.userZoom });
  }
  function sharedGraphZoom() {
    if (usesCollaborativePuzzleBoard() && typeof window.getPuzzleBoardZoom === "function") {
      return Number(window.getPuzzleBoardZoom()) || 0.01;
    }
    return actualZoom(sharedZoomModel());
  }

  function setSharedGraphZoom(value, options = {}) {
    if (usesCollaborativePuzzleBoard() && typeof window.setPuzzleBoardZoom === "function") {
      const nextZoom = Math.max(0.01, Number(value) || 0.01);
      window.setPuzzleBoardZoom(nextZoom, options);
      state.sharedGraphZoom = typeof window.getPuzzleBoardZoom === "function"
        ? window.getPuzzleBoardZoom()
        : nextZoom;
      refreshSharedGraphZoomControls();
      return;
    }
    const focalPoint = sharedGraphFocalPoint(sharedGraphZoom(), options);
    const zoom = sharedZoomModel();
    setUserZoom(zoom, options.userZoom ?? userZoomForScale(zoom, Number(value)));
    state.sharedGraphZoom = actualZoom(zoom);
    applySharedGraphZoom(focalPoint);
  }

  function applySharedGraphZoom(focalPoint = null) {
    if (usesCollaborativePuzzleBoard() && typeof window.syncPuzzleBoardLayout === "function") {
      window.syncPuzzleBoardLayout();
      state.sharedGraphZoom = typeof window.getPuzzleBoardZoom === "function"
        ? window.getPuzzleBoardZoom()
        : state.sharedGraphZoom;
      refreshSharedGraphZoomControls();
      return;
    }
    const canvas = els.graph?.querySelector(".mp-puzzle-graph-canvas");
    if (!canvas) {
      setSharedGraphZoomControlsVisible(false);
      return;
    }
    const model = sharedZoomModel();
    if (!model.fitted) model.fitted = fitZoomToElements(model, els.graph, canvas,
      ".event-action-node, .argument-branch > .argument-node, .argument-edge-label", sharedGraphZoom());
    state.sharedGraphZoom = actualZoom(model);
    const zoom = sharedGraphZoom();
    canvas.style.setProperty("--shared-graph-zoom", String(zoom));
    canvas.style.setProperty("--board-zoom", String(zoom));
    canvas.dataset.sharedGraphZoom = String(zoom);
    syncSharedGraphStage();
    refreshSharedGraphZoomControls();
    if (focalPoint) restoreSharedGraphFocalPoint(zoom, focalPoint);
    redrawSharedGraphEdges();
    requestAnimationFrame(() => {
      syncSharedGraphStage();
      refreshSharedGraphZoomControls();
      if (focalPoint) restoreSharedGraphFocalPoint(zoom, focalPoint);
      redrawSharedGraphEdges();
    });
  }

  function sharedGraphMinZoom() {
    if (!els.graph?.classList.contains("mp-puzzle-shared-graph")) return SHARED_GRAPH_ZOOM_FLOOR;
    const width = els.graph.clientWidth;
    const height = els.graph.clientHeight;
    if (!width || !height) return SHARED_GRAPH_ZOOM_FLOOR;
    return clampNumber(Math.min(width / SHARED_PUZZLE_BOARD_SIDE, height / SHARED_PUZZLE_BOARD_SIDE), SHARED_GRAPH_ZOOM_FLOOR, 1);
  }

  function refreshSharedGraphZoomControls() {
    const zoom = sharedControlZoom();
    const zoomPercent = Math.round(zoom * 100);
    if (els.sharedGraphZoomSlider) {
      els.sharedGraphZoomSlider.min = "0";
      els.sharedGraphZoomSlider.max = "100";
      els.sharedGraphZoomSlider.step = "any";
      els.sharedGraphZoomSlider.value = String(Math.round(zoom * 10000) / 100);
    }
    if (els.sharedGraphZoomValue) els.sharedGraphZoomValue.textContent = `${zoomPercent}%`;
    if (els.sharedGraphZoomOutButton) els.sharedGraphZoomOutButton.disabled = zoom <= 0;
    if (els.sharedGraphZoomInButton) els.sharedGraphZoomInButton.disabled = zoom >= 1;
    if (els.sharedGraphResetZoomButton) els.sharedGraphResetZoomButton.disabled = zoom <= 0.001;
  }

  function setSharedGraphZoomControlsVisible(visible) {
    if (!els.sharedGraphZoomControls) return;
    els.sharedGraphZoomControls.hidden = !visible;
    if (visible) refreshSharedGraphZoomControls();
  }

  function syncSharedGraphStage() {
    const stage = els.graph?.querySelector(".mp-shared-graph-stage");
    const canvas = els.graph?.querySelector(".mp-puzzle-graph-canvas");
    if (!stage || !canvas) return;
    const zoom = sharedGraphZoom();
    const baseWidth = Number(canvas.dataset.baseWidth) || SHARED_PUZZLE_BOARD_SIDE;
    const baseHeight = Number(canvas.dataset.baseHeight) || SHARED_PUZZLE_BOARD_SIDE;
    const width = Math.ceil(Math.max(baseWidth, els.graph.clientWidth / zoom, canvas.scrollWidth, canvas.offsetWidth));
    const height = Math.ceil(Math.max(baseHeight, els.graph.clientHeight / zoom, canvas.scrollHeight, canvas.offsetHeight));
    canvas.style.setProperty("--board-width", `${width}px`);
    canvas.style.setProperty("--board-height", `${height}px`);
    canvas.style.width = `${width}px`;
    canvas.style.minWidth = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.style.minHeight = `${height}px`;
    stage.style.width = `${Math.ceil(width * zoom)}px`;
    stage.style.height = `${Math.ceil(height * zoom)}px`;
  }

  function sharedGraphFocalPoint(zoom, options = {}) {
    if (!els.graph?.classList.contains("mp-puzzle-shared-graph")) return null;
    const rect = els.graph.getBoundingClientRect();
    const hasClientPoint = Number.isFinite(options.clientX)
      && Number.isFinite(options.clientY)
      && pointInDomRect(options.clientX, options.clientY, rect);
    const offsetX = hasClientPoint ? options.clientX - rect.left : els.graph.clientWidth / 2;
    const offsetY = hasClientPoint ? options.clientY - rect.top : els.graph.clientHeight / 2;
    return {
      boardX: (els.graph.scrollLeft + offsetX) / zoom,
      boardY: (els.graph.scrollTop + offsetY) / zoom,
      offsetX,
      offsetY,
    };
  }

  function restoreSharedGraphFocalPoint(zoom, focalPoint) {
    if (!els.graph || !focalPoint) return;
    els.graph.scrollLeft = Math.max(0, (focalPoint.boardX * zoom) - focalPoint.offsetX);
    els.graph.scrollTop = Math.max(0, (focalPoint.boardY * zoom) - focalPoint.offsetY);
  }

  function startSharedGraphPan(event) {
    if (!els.graph?.classList.contains("mp-puzzle-shared-graph")) return;
    if (event.button !== undefined && event.button !== 0) return;
    if (!isSharedGraphPanStartTarget(event.target)) return;

    event.preventDefault();
    els.graph.setPointerCapture?.(event.pointerId);
    activeSharedGraphPan = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: els.graph.scrollLeft,
      startScrollTop: els.graph.scrollTop,
      moved: false,
    };

    document.body.classList.add("board-panning");
    els.graph.classList.add("panning");
    els.graph.addEventListener("pointermove", moveSharedGraphPan);
    els.graph.addEventListener("pointerup", finishSharedGraphPan, { once: true });
    els.graph.addEventListener("pointercancel", cancelSharedGraphPan, { once: true });
  }

  function moveSharedGraphPan(event) {
    const pan = activeSharedGraphPan;
    if (!pan || event.pointerId !== pan.pointerId) return;
    const deltaX = event.clientX - pan.startX;
    const deltaY = event.clientY - pan.startY;
    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) pan.moved = true;
    els.graph.scrollLeft = pan.startScrollLeft - deltaX;
    els.graph.scrollTop = pan.startScrollTop - deltaY;
  }

  function finishSharedGraphPan(event) {
    if (!activeSharedGraphPan || event.pointerId !== activeSharedGraphPan.pointerId) return;
    cleanupSharedGraphPan(event.pointerId);
  }

  function cancelSharedGraphPan(event) {
    if (!activeSharedGraphPan || event.pointerId !== activeSharedGraphPan.pointerId) return;
    cleanupSharedGraphPan(event.pointerId);
  }

  function cleanupSharedGraphPan(pointerId) {
    const pan = activeSharedGraphPan;
    if (!pan || !els.graph) return;
    els.graph.removeEventListener("pointermove", moveSharedGraphPan);
    els.graph.removeEventListener("pointerup", finishSharedGraphPan);
    els.graph.removeEventListener("pointercancel", cancelSharedGraphPan);
    try {
      els.graph.releasePointerCapture?.(pointerId);
    } catch {
      // Pointer capture can already be released by browser cancellation.
    }
    if (pan.moved) {
      els.graph.dataset.suppressClick = "true";
      window.setTimeout(() => {
        if (els.graph?.dataset.suppressClick === "true") delete els.graph.dataset.suppressClick;
      }, 100);
    }
    els.graph.classList.remove("panning");
    document.body.classList.remove("board-panning");
    activeSharedGraphPan = null;
  }

  function suppressSharedGraphPanClick(event) {
    if (!els.graph || els.graph.dataset.suppressClick !== "true") return;
    delete els.graph.dataset.suppressClick;
    event.preventDefault();
    event.stopPropagation();
  }

  function isSharedGraphPanStartTarget(target) {
    if (!(target instanceof Element) || !els.graph?.contains(target)) return false;
    return !target.closest([
      "a",
      "button",
      "input",
      "select",
      "textarea",
      ".disconnect-connection-button",
      ".puzzle-event-card",
      ".argument-piece",
      ".argument-node",
      ".dropzone",
      ".argument-edge-label",
      ".argument-edge-line",
    ].join(", "));
  }

  function sharedPuzzleNodeMarkup(node, context, actionableNodeIds, actionableClusters, dimOthers, focusEventId) {
    if (!node) return "";
    const owned = node.ownerIds?.includes(state.user.id);
    const actionable = actionableNodeIds.has(node.id);
    const eventId = discussionEventIdForNode(node.id);
    const focused = focusEventId && eventId === focusEventId;
    const inActionableCluster = actionableClusters.has(eventId);
    const dimmed = dimOthers && !inActionableCluster && !focused;
    const role = context?.role || node.type || "argument";
    const roleClass = role === "action" ? "action-node event-action-node" : `${role}-node`;
    const art = role === "action" ? sharedPuzzleSceneArt(context?.event) : "";
    const meta = role === "action" && context?.event
      ? `<span class="piece-number">Scene ${Number(context.event.scene_index ?? context.event.image_index ?? context.event.order ?? 0) + 1} / Event ${Number(context.event.order ?? 0) + 1}</span>`
      : "";
    return `
      <div class="mp-node mp-puzzle-node argument-node ${roleClass} ${owned ? "owned" : ""} ${node.id === state.selectedNodeId ? "selected" : ""} ${actionable ? "actionable" : ""} ${focused ? "discussion-focused" : ""} ${dimmed ? "dimmed" : ""}" data-node-id="${escapeHtml(node.id)}" data-node-role="${escapeHtml(role)}">
        ${art}
        ${meta}
        <span class="argument-node-role">${escapeHtml(sharedPuzzleRoleLabel(role))}</span>
        <strong>${escapeHtml(node.label)}</strong>
      </div>
    `;
  }

  function sharedPuzzleSceneArt(event) {
    const scenes = state.game?.puzzleData?.scenes || [];
    const hasSceneIndex = event?.scene_index !== undefined && event.scene_index !== null;
    const scene = hasSceneIndex
      ? Number.isInteger(event.scene_index) && event.scene_index >= 0
        ? scenes.find((candidate) => candidate.order === event.scene_index) || scenes[event.scene_index] || null
        : null
      : sceneForSubmittedEvent(event || {});
    const imageSrc = scene?.image_data_url || scene?.image_url || "";
    if (imageSrc) {
      return `<div class="event-action-art"><img alt="${escapeHtml(scene.title || "Scene")}" src="${escapeHtml(imageSrc)}"></div>`;
    }
    const label = event ? `Scene ${Number(event.scene_index ?? event.image_index ?? event.order ?? 0) + 1}` : "Scene";
    return `<div class="event-action-art"><span>${escapeHtml(scene?.title || label)}</span></div>`;
  }

  function sharedPuzzleRoleLabel(role) {
    return {
      action: "Action",
      agent: "Agent",
      patient: "Patient",
      location: "Where",
      time: "When",
    }[role] || "Node";
  }

  function myExecutableEdges() {
    if (state.user?.role !== "student" || state.game?.phase !== "collaborative_construction") return [];
    const known = new Set((state.game.nodes || []).map((node) => node.id));
    const inShared = (edge) => (state.game.sharedEdges || []).some((candidate) => (
      candidate.source === edge.source && candidate.target === edge.target && candidate.label === edge.label
    ));
    const usable = (edge) => edge?.source && edge?.target && edge?.label
      && known.has(edge.source) && known.has(edge.target) && !inShared(edge);
    const collected = [];
    (state.game.proposals || []).forEach((proposal) => {
      if (proposal.playerId !== state.user.id) return;
      const changes = proposal.change?.action === "batch"
        ? proposal.change.changes || []
        : [proposal.change];
      changes.forEach((change) => {
        const edge = change?.edge || change;
        if (usable(edge)) collected.push(edge);
      });
    });
    if (typeof window.buildPuzzleProposalFromBoard === "function" && state.game.puzzleData?.events?.length) {
      try {
        (window.buildPuzzleProposalFromBoard().changes || []).forEach((change) => {
          const edge = change.edge || change;
          if (usable(edge)) collected.push(edge);
        });
      } catch {
        // Board not rendered yet; proposal edges still highlight.
      }
    }
    return collected;
  }

  async function executeMoveFromDetail(edge, origin, button) {
    button.disabled = true;
    button.classList.add("mp-btn-loading");
    try {
      const { game } = await api(`/api/games/${state.game.id}/moves`, {
        method: "POST",
        body: { source: edge.source, target: edge.target, label: edge.label, origin },
      });
      suppressLocalGraphContent(game);
      state.game = game;
      renderGame();
      setStatus("Move made — the turn passes to the next player.");
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      button.disabled = false;
      button.classList.remove("mp-btn-loading");
    }
  }

  function nodeMoveEntry(edge, meta, actionable, origin) {
    const row = document.createElement("div");
    row.className = "mp-node-move";
    const text = document.createElement("span");
    text.innerHTML = `${escapeHtml(nodeLabel(edge.source))} <em>${escapeHtml(edge.label)}</em> → ${escapeHtml(nodeLabel(edge.target))}`;
    const tag = document.createElement("small");
    tag.textContent = meta;
    row.append(text, tag);
    if (actionable) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Execute";
      button.addEventListener("click", () => executeMoveFromDetail(edge, origin, button));
      row.append(button);
    }
    return row;
  }

  function renderNodeDetail() {
    if (window.mosaicReactBridge?.ownsCollaboration && state.game?.phase === "collaborative_construction"
      || window.mosaicReactBridge?.ownsResults && ["scoring_discussion", "corrections", "final_results"].includes(state.game?.phase)) return;
    if (!els.nodeDetail) return;
    const node = (state.game?.nodes || []).find((candidate) => candidate.id === state.selectedNodeId);
    const show = Boolean(node) && state.game.phase === "collaborative_construction";
    els.nodeDetail.hidden = !show;
    els.nodeDetail.innerHTML = "";
    if (!show) return;

    const touches = (edge) => edge.source === node.id || edge.target === node.id;
    const inShared = (edge) => (state.game.sharedEdges || []).some((candidate) => (
      candidate.source === edge.source && candidate.target === edge.target && candidate.label === edge.label
    ));
    const isStudent = state.user?.role === "student";
    const myTurn = isStudent && state.game.currentTurnUserId === state.user.id;

    const heading = document.createElement("div");
    heading.className = "mp-node-detail-heading";
    heading.innerHTML = `<strong>${escapeHtml(node.label)}</strong>`;
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "secondary";
    closeButton.textContent = "Close";
    closeButton.addEventListener("click", () => {
      state.selectedNodeId = "";
      renderGame();
    });
    heading.append(closeButton);
    els.nodeDetail.append(heading);

    const addSection = (title, rows, emptyText) => {
      const section = document.createElement("div");
      section.className = "mp-node-detail-section";
      const label = document.createElement("h4");
      label.textContent = title;
      section.append(label);
      if (rows.length) {
        rows.forEach((row) => section.append(row));
      } else {
        const empty = document.createElement("p");
        empty.textContent = emptyText;
        section.append(empty);
      }
      els.nodeDetail.append(section);
    };

    addSection(
      "On the puzzle board",
      (state.game.sharedEdges || []).filter(touches).map((edge) => nodeMoveEntry(edge, "current", false)),
      "No connections here yet.",
    );

    const proposalRows = [];
    (state.game.proposals || []).forEach((proposal) => {
      const changes = proposal.change?.action === "batch"
        ? proposal.change.changes || []
        : [proposal.change];
      changes.forEach((change) => {
        const edge = change?.edge || change;
        if (!edge?.source || !edge?.target || !edge?.label || !touches(edge)) return;
        const mine = proposal.playerId === state.user.id;
        const already = inShared(edge);
        const meta = `${userName(proposal.playerId)}${already ? " · already in graph" : ""}`;
        proposalRows.push(nodeMoveEntry(edge, meta, mine && myTurn && !already, "proposal"));
      });
    });
    addSection("From proposals", proposalRows, "No proposal mentions this node.");

    if (isStudent && typeof window.buildPuzzleProposalFromBoard === "function" && state.game.puzzleData?.events?.length) {
      const knownNodeIds = new Set((state.game.nodes || []).map((candidate) => candidate.id));
      let boardEdges = [];
      try {
        boardEdges = (window.buildPuzzleProposalFromBoard().changes || [])
          .map((change) => change.edge || change)
          .filter((edge) => edge && knownNodeIds.has(edge.source) && knownNodeIds.has(edge.target));
      } catch {
        boardEdges = [];
      }
      addSection(
        "From your board",
        boardEdges.filter(touches).map((edge) => {
          const already = inShared(edge);
          return nodeMoveEntry(edge, already ? "your board · already in graph" : "your board", myTurn && !already, "board");
        }),
        "Your board has no connection involving this node.",
      );
    }

    if (isStudent && !myTurn) {
      const note = document.createElement("p");
      note.className = "mp-node-detail-note";
      note.textContent = "You can make a move here when it is your turn.";
      els.nodeDetail.append(note);
    }
  }

  function drawGraphEdges(edges, statusByEdgeId, focusedDiscussionItem = null) {
    const canvas = els.graph.querySelector(".mp-graph-canvas");
    const svg = els.graph.querySelector(".mp-edge-svg");
    if (!canvas || !svg) return;
    const focusEventId = canvas.dataset.focusEventId || "";
    const focusIssueEdgeIds = new Set((focusedDiscussionItem?.issues || []).map((issue) => issue.edgeId || issue.edge?.id).filter(Boolean));
    const canvasRect = canvas.getBoundingClientRect();
    const zoom = graphCanvasZoom(canvas);
    const width = Math.max(canvas.scrollWidth, canvas.offsetWidth);
    const height = Math.max(canvas.scrollHeight, canvas.offsetHeight);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.innerHTML = "";
    const defs = createSvgElement("defs");
    appendSvgArrowMarker(defs, "mpArrow-neutral", "#617189");
    appendSvgArrowMarker(defs, "mpArrow-correct", "#126d32");
    appendSvgArrowMarker(defs, "mpArrow-incorrect", "#b42318");
    svg.append(defs);

    edges.forEach((edge) => {
      const source = canvas.querySelector(`[data-node-id="${cssEscape(edge.source)}"]`);
      const target = canvas.querySelector(`[data-node-id="${cssEscape(edge.target)}"]`);
      if (!source || !target) return;
      const sourceRect = source.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const puzzleCanvas = canvas.classList.contains("mp-puzzle-graph-canvas");
      const sourceRelativeRect = {
        left: (sourceRect.left - canvasRect.left) / zoom,
        top: (sourceRect.top - canvasRect.top) / zoom,
        width: sourceRect.width / zoom,
        height: sourceRect.height / zoom,
      };
      const targetRelativeRect = {
        left: (targetRect.left - canvasRect.left) / zoom,
        top: (targetRect.top - canvasRect.top) / zoom,
        width: targetRect.width / zoom,
        height: targetRect.height / zoom,
      };
      let pathData;
      let labelX;
      let labelY;
      let scoreY;
      if (puzzleCanvas) {
        const sourceCenter = submissionRectCenter(sourceRelativeRect);
        const targetCenter = submissionRectCenter(targetRelativeRect);
        const lineStart = submissionRectAnchor(sourceRelativeRect, targetCenter, 8);
        const lineEnd = submissionRectAnchor(targetRelativeRect, sourceCenter, 8);
        const role = target.dataset.nodeRole || source.dataset.nodeRole || "";
        const curve = submissionEdgeCurve(lineStart, lineEnd, role);
        const labelPoint = submissionPointOnCubic(lineStart, curve.controlOne, curve.controlTwo, lineEnd, 0.5);
        pathData = `M ${lineStart.x} ${lineStart.y} C ${curve.controlOne.x} ${curve.controlOne.y}, ${curve.controlTwo.x} ${curve.controlTwo.y}, ${lineEnd.x} ${lineEnd.y}`;
        labelX = labelPoint.x;
        labelY = labelPoint.y - 4;
        scoreY = labelPoint.y + 12;
      } else {
        const start = {
          x: sourceRelativeRect.left + sourceRelativeRect.width / 2,
          y: sourceRelativeRect.top + sourceRelativeRect.height / 2,
        };
        const end = {
          x: targetRelativeRect.left + targetRelativeRect.width / 2,
          y: targetRelativeRect.top + targetRelativeRect.height / 2,
        };
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const length = Math.hypot(dx, dy) || 1;
        const sourceGap = 70;
        const targetGap = 78;
        const lineStart = {
          x: start.x + (dx / length) * sourceGap,
          y: start.y + (dy / length) * sourceGap,
        };
        const lineEnd = {
          x: end.x - (dx / length) * targetGap,
          y: end.y - (dy / length) * targetGap,
        };
        const curveOffset = Math.min(44, Math.abs(dx) * 0.14);
        pathData = `M ${lineStart.x} ${lineStart.y} C ${lineStart.x + dx * 0.35} ${lineStart.y - curveOffset}, ${lineEnd.x - dx * 0.35} ${lineEnd.y - curveOffset}, ${lineEnd.x} ${lineEnd.y}`;
        labelX = (lineStart.x + lineEnd.x) / 2;
        labelY = ((lineStart.y + lineEnd.y) / 2) - curveOffset - 4;
        scoreY = ((lineStart.y + lineEnd.y) / 2) - curveOffset + 12;
      }
      const status = statusByEdgeId.get(edge.id) || "";
      const statusClass = scoreStatusClass(status);
      const edgeEventIds = new Set([
        discussionEventIdForNode(edge.source),
        discussionEventIdForNode(edge.target),
      ]);
      const inFocusedEvent = focusEventId && edgeEventIds.has(focusEventId);
      const isFocusedIssue = focusIssueEdgeIds.has(edge.id);
      const dimmed = focusEventId && !inFocusedEvent && !isFocusedIssue;
      const markerKey = statusClass || "neutral";
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.dataset.edgeId = edge.id;
      path.setAttribute("class", `mp-edge-line ${status} ${statusClass} ${edge.discussionMissing ? "missing-ghost" : ""} ${inFocusedEvent || isFocusedIssue ? "discussion-focused" : ""} ${dimmed ? "discussion-dimmed" : ""}`);
      path.setAttribute("marker-end", `url(#mpArrow-${markerKey})`);
      path.setAttribute("d", pathData);
      svg.append(path);

      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("class", `mp-edge-label ${dimmed ? "discussion-dimmed" : ""}`);
      label.setAttribute("x", String(labelX));
      label.setAttribute("y", String(labelY));
      label.textContent = edge.label;
      svg.append(label);

      const statusLabel = scoreStatusLabel(status);
      if (statusLabel) {
        const scoreLabel = document.createElementNS("http://www.w3.org/2000/svg", "text");
        scoreLabel.setAttribute("class", `mp-edge-score-label ${statusClass} ${dimmed ? "discussion-dimmed" : ""}`);
        scoreLabel.setAttribute("x", String(labelX));
        scoreLabel.setAttribute("y", String(scoreY));
        scoreLabel.textContent = statusLabel;
        svg.append(scoreLabel);
      }
    });
  }

  function graphCanvasZoom(canvas) {
    return Number(canvas.dataset.sharedGraphZoom || canvas.style.getPropertyValue("--shared-graph-zoom")) || 1;
  }

  function redrawSharedGraphEdges() {
    if (!state.game || !els.graph?.querySelector(".mp-puzzle-graph-canvas")) return;
    const score = graphScoreForPhase();
    const focusEventId = state.game.phase === "scoring_discussion" ? discussionFocusEventId(score) : "";
    drawGraphEdges(
      discussionRenderEdges(state.game.sharedEdges || [], score),
      scoreStatusByEdgeId(score),
      focusEventId ? discussionItemForEvent(focusEventId, score) : null,
    );
  }

  function scrollDiscussionFocusIntoView(focusEventId) {
    if (!focusEventId || state.lastDiscussionFocusEventId === focusEventId) return;
    const focusNode = els.graph.querySelector(`.mp-node.discussion-focused[data-node-id^="${cssEscape(focusEventId)}"]`)
      || els.graph.querySelector(".mp-node.discussion-focused");
    if (!focusNode) return;
    state.lastDiscussionFocusEventId = focusEventId;
    focusNode.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
  }

function bindSharedGraphCanvas() {
    els.graph?.addEventListener("click", (event) => {
      const nodeEl = event.target.closest(".mp-node");
      if (!nodeEl) return;
      const nodeId = nodeEl.dataset.nodeId || "";
      state.selectedNodeId = state.selectedNodeId === nodeId ? "" : nodeId;
      renderGame();
    });
    els.graph?.addEventListener("click", suppressSharedGraphPanClick, true);
}

function bindSharedGraphControls() {
    els.sharedGraphZoomSlider?.addEventListener("pointerdown", () => { zoomInteracting = true; });
    document.addEventListener("pointerup", () => { zoomInteracting = false; });
    document.addEventListener("pointercancel", () => { zoomInteracting = false; });
    els.sharedGraphZoomSlider?.addEventListener("keydown", () => { zoomInteracting = true; });
    els.sharedGraphZoomSlider?.addEventListener("keyup", () => { zoomInteracting = false; });
    els.sharedGraphZoomSlider?.addEventListener("blur", () => { zoomInteracting = false; });
    els.graph?.addEventListener("pointerdown", startSharedGraphPan);
    if (els.graph) bindZoomWheel(els.graph, () => {
      if (usesCollaborativePuzzleBoard()) {
        const fit = Number(els.sharedPuzzleBoard?.dataset.fitScale || 1);
        return { fitScale: fit, maxScale: 1.5, userZoom: sharedControlZoom() };
      }
      return els.graph.querySelector(".mp-puzzle-graph-canvas") ? sharedZoomModel() : null;
    }, setSharedUserZoom);
    els.sharedGraphZoomOutButton?.addEventListener("click", () => {
      setSharedUserZoom(sharedControlZoom() - SHARED_GRAPH_ZOOM_STEP);
    });
    els.sharedGraphZoomInButton?.addEventListener("click", () => {
      setSharedUserZoom(sharedControlZoom() + SHARED_GRAPH_ZOOM_STEP);
    });
    els.sharedGraphResetZoomButton?.addEventListener("click", () => {
      setSharedUserZoom(0);
    });
    els.sharedGraphZoomSlider?.addEventListener("input", () => {
      setSharedUserZoom(Number(els.sharedGraphZoomSlider.value) / 100);
    });
    els.toggleSharedPuzzleEventsButton?.addEventListener("click", () => {
      toggleSharedPuzzleSidePanel("events");
    });
    els.toggleSharedPuzzleArgumentsButton?.addEventListener("click", () => {
      toggleSharedPuzzleSidePanel("arguments");
    });

}

function bindConstructionControls() {
    els.resetConstructionButton?.addEventListener("click", () => {
      resetConstruction().catch((error) => setStatus(error.message, true));
    });
    els.submitCollaborativeMoveButton?.addEventListener("click", () => {
      submitCollaborativePuzzleMove().catch((error) => setStatus(error.message, true));
    });

}

function observeMultiplayerGraphLayout() {
  window.addEventListener("resize", () => {
    if (els.graph?.classList.contains("mp-puzzle-shared-graph")) {
      applySharedGraphZoom();
    }
    document.querySelectorAll(".mp-submission-board-review").forEach((wrapper) => {
      if (wrapper.closest("[data-native-submissions]")) return;
      syncSubmittedPuzzleBoardStage(wrapper);
      const graph = wrapper.querySelector(".mp-submission-argument-graph");
      if (graph) updateSubmittedPuzzleEdges(graph);
    });
  });
}

  return {
    observeRemoteGraphContent,
    focusRemoteGraphContent,
    canExecuteProposal,
    executeProposal,
    resetConstruction,
    collaborativeProgressChange,
    syncCollaborativeMoveSubmitButton,
    submitCollaborativePuzzleMove,
    submitCollaborativeTurn,
    scoreStatusClass,
    scoreStatusLabel,
    graphScoreForPhase,
    scoreStatusByEdgeId,
    missingDiscussionEdgeId,
    discussionRenderEdges,
    wrappedLabel,
    appendSvgLabel,
    syncLayoutAfterChatDockChange,
    renderGraph,
    renderPuzzleStyleSharedGraph,
    ensureSharedPuzzleBoardShell,
    sharedPuzzleClusterMarkup,
    sharedGraphZoom,
    setSharedGraphZoom,
    applySharedGraphZoom,
    sharedGraphMinZoom,
    refreshSharedGraphZoomControls,
    setSharedGraphZoomControlsVisible,
    syncSharedGraphStage,
    sharedGraphFocalPoint,
    restoreSharedGraphFocalPoint,
    startSharedGraphPan,
    moveSharedGraphPan,
    finishSharedGraphPan,
    cancelSharedGraphPan,
    cleanupSharedGraphPan,
    suppressSharedGraphPanClick,
    isSharedGraphPanStartTarget,
    sharedPuzzleNodeMarkup,
    sharedPuzzleSceneArt,
    sharedPuzzleRoleLabel,
    myExecutableEdges,
    executeMoveFromDetail,
    nodeMoveEntry,
    renderNodeDetail,
    drawGraphEdges,
    graphCanvasZoom,
    redrawSharedGraphEdges,
    scrollDiscussionFocusIntoView,
    bindSharedGraphCanvas,
    bindSharedGraphControls,
    bindConstructionControls,
    observeMultiplayerGraphLayout,
  };
}
