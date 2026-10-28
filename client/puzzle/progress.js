export function createPuzzleProgress({
  allPuzzlePieces,
  argumentById,
  clearPieceConnections,
  connectSlotToPiece,
  connectedPieceForSlot,
  createPlacedEventCluster,
  dropzoneForArgument,
  els,
  eventArguments,
  eventById,
  placePieceInSlot,
  relationLabel,
  resetEmptyDropzones,
  setEventClusterBoardPosition,
  sortedGameEvents,
  state,
  scheduleArgumentGraphUpdate,
  storyBoardGraph,
  updateAllArgumentGraphs,
}) {
function buildGroundTruthGraph() {
  const nodes = [];
  const edges = [];

  sortedGameEvents().forEach((event) => {
    const actionNodeId = `${event.id}:action`;
    nodes.push({
      id: actionNodeId,
      label: event.trigger || "Not specified",
      role: "action",
    });

    eventArguments(event)
      .filter((arg) => arg.role !== "action")
      .forEach((arg) => {
        nodes.push({
          id: arg.id,
          label: arg.value,
          role: arg.role,
        });
        edges.push({
          id: arg.id,
          relation: relationLabel(arg.role),
          source: actionNodeId,
          target: arg.id,
        });
      });
  });

  return { nodes, edges };
}

function buildPlayerGraphFromBoard() {
  const nodes = [];
  const edges = [];
  const seenNodeIds = new Set();

  const addNode = (node) => {
    if (seenNodeIds.has(node.id)) return;
    seenNodeIds.add(node.id);
    nodes.push(node);
  };

  const slots = els.puzzleBoard.querySelectorAll(".dropzone");
  slots.forEach((slot) => {
    const piece = slot.querySelector(".argument-piece") || connectedPieceForSlot(slot);
    if (!piece) return;

    const expectedArg = argumentById(slot.dataset.acceptArgumentId);
    const event = expectedArg ? eventById(expectedArg.eventId) : null;
    if (!expectedArg || !event) return;

    const actionNodeId = `${event.id}:action`;
    const playerTargetNodeId = `player:${slot.dataset.acceptArgumentId}:${piece.dataset.argumentId}`;

    addNode({
      id: actionNodeId,
      label: event.trigger || "Not specified",
      role: "action",
    });
    addNode({
      id: playerTargetNodeId,
      label: piece.dataset.argumentValue || piece.textContent.trim(),
      role: piece.dataset.argumentRole || expectedArg.role,
    });
    edges.push({
      id: slot.dataset.acceptArgumentId,
      relation: relationLabel(expectedArg.role),
      source: actionNodeId,
      target: playerTargetNodeId,
      pieceArgumentId: piece.dataset.argumentId,
    });
  });

  return { nodes, edges };
}

function exportPuzzleProgress() {
  const slots = Array.from(els.puzzleBoard.querySelectorAll(".dropzone"))
    .map((slot) => {
      const placedPiece = slot.querySelector(".argument-piece");
      const connectedPiece = connectedPieceForSlot(slot);
      const piece = placedPiece || connectedPiece;
      return piece ? {
        slotId: slot.dataset.acceptArgumentId || "",
        pieceId: piece.dataset.argumentId || "",
        mode: connectedPiece && !placedPiece ? "connected" : "placed",
      } : null;
    })
    .filter(Boolean);

  const loosePieces = Array.from(els.puzzleBoard.querySelectorAll(".argument-piece.board-piece"))
    .map((piece) => ({
      pieceId: piece.dataset.argumentId || "",
      left: piece.style.left || "",
      top: piece.style.top || "",
    }))
    .filter((piece) => piece.pieceId);

  const placedEvents = Array.from(els.puzzleBoard.querySelectorAll(".event-graph-cluster.board-event-cluster"))
    .map((cluster) => ({
      eventId: cluster.dataset.eventId || "",
      left: cluster.style.left || "",
      top: cluster.style.top || "",
    }))
    .filter((event) => event.eventId);

  return {
    version: 2,
    placedEvents,
    slots,
    loosePieces,
  };
}

function applyPuzzleProgress(progress) {
  if (!progress || typeof progress !== "object") return;
  const pieces = new Map(
    allPuzzlePieces()
      .map((piece) => [piece.dataset.argumentId, piece]),
  );
  const graph = storyBoardGraph();
  const layer = graph?.querySelector(".argument-piece-layer");
  const loosePieces = Array.isArray(progress.loosePieces) ? progress.loosePieces : [];
  const loosePiecesById = new Map(
    loosePieces
      .map((entry) => [String(entry.pieceId || entry.argumentId || "").trim(), entry])
      .filter(([pieceId]) => pieceId),
  );
  const slotEntries = Array.isArray(progress.slots) ? progress.slots : [];
  const slotModes = inferredProgressSlotModes(slotEntries, loosePiecesById);

  state.applyingProgress = true;
  try {
    progressPlacedEvents(progress).forEach((entry, index) => {
      const event = eventById(entry.eventId);
      if (!event || !graph) return;
      const cluster = createPlacedEventCluster(event, graph);
      if (!state.puzzleRenderOptions.eventGridMode) {
        const fallback = initialEventClusterPosition(index);
        setEventClusterBoardPosition(
          cluster,
          entry.left || fallback.left,
          entry.top || fallback.top,
        );
      }
    });

    slotEntries
      .filter((entry) => slotModes.get(entry) === "placed")
      .forEach((entry) => {
        const slot = dropzoneForArgument(entry.slotId);
        const piece = pieces.get(entry.pieceId);
        if (slot && piece) placePieceInSlot(piece, slot);
      });

    loosePieces.forEach((entry) => {
      const pieceId = String(entry.pieceId || entry.argumentId || "").trim();
      const piece = pieces.get(pieceId);
      if (!piece || !layer) return;
      clearPieceConnections(piece);
      if (state.puzzleRenderOptions.eventGridMode) {
        // Old free-canvas drafts remain readable without recreating loose pieces.
        if (!piece.closest(".dropzone")) {
          els.puzzleArgumentColumn.append(piece);
          piece.classList.remove("board-piece");
          piece.removeAttribute("style");
        }
        return;
      }
      layer.append(piece);
      piece.classList.add("board-piece");
      piece.style.left = entry.left || piece.style.left || "8%";
      piece.style.top = entry.top || piece.style.top || "70%";
    });

    slotEntries
      .filter((entry) => slotModes.get(entry) === "connected")
      .forEach((entry) => {
        const slot = dropzoneForArgument(entry.slotId);
        const piece = pieces.get(entry.pieceId);
        if (slot && piece) {
          if (state.puzzleRenderOptions.eventGridMode && !piece.closest(".dropzone")) {
            placePieceInSlot(piece, slot);
          }
          connectSlotToPiece(slot, piece);
        }
      });

    slotEntries
      .filter((entry) => !slotModes.has(entry))
      .forEach((entry) => {
        const slot = dropzoneForArgument(entry.slotId);
        const piece = pieces.get(entry.pieceId);
        if (slot && piece) placePieceInSlot(piece, slot);
      });
    resetEmptyDropzones();
    scheduleArgumentGraphUpdate();
  } finally {
    state.applyingProgress = false;
  }
}

function inferredProgressSlotModes(slotEntries, loosePiecesById) {
  const modes = new Map();
  const firstPlacedSlotByPiece = new Set();
  slotEntries.forEach((entry) => {
    const pieceId = String(entry.pieceId || "").trim();
    const explicitMode = String(entry.mode || entry.placement || "").trim();
    if (explicitMode === "connected" || loosePiecesById.has(pieceId)) {
      modes.set(entry, "connected");
      return;
    }
    if (explicitMode === "placed") {
      modes.set(entry, "placed");
      if (pieceId) firstPlacedSlotByPiece.add(pieceId);
      return;
    }
    if (!pieceId) return;
    if (firstPlacedSlotByPiece.has(pieceId)) {
      modes.set(entry, "connected");
      return;
    }
    modes.set(entry, "placed");
    firstPlacedSlotByPiece.add(pieceId);
  });
  return modes;
}

function progressPlacedEvents(progress) {
  if (Array.isArray(progress.placedEvents) && progress.placedEvents.length) {
    return progress.placedEvents.map((entry) => ({
      eventId: String(entry.eventId || "").trim(),
      left: String(entry.left || "").trim(),
      top: String(entry.top || "").trim(),
    })).filter((entry) => entry.eventId);
  }

  const eventIds = [];
  (progress.slots || []).forEach((entry) => {
    const eventId = argumentById(entry.slotId)?.eventId;
    if (eventId && !eventIds.includes(eventId)) eventIds.push(eventId);
  });

  return eventIds.map((eventId, index) => ({
    eventId,
    ...initialEventClusterPosition(index),
  }));
}

function initialEventClusterPosition(index) {
  const column = index % 2;
  const row = Math.floor(index / 2);
  return {
    left: `${32 + column * 480}px`,
    top: `${32 + row * 360}px`,
  };
}

function notifyPuzzleProgressChanged() {
  if (state.applyingProgress) return;
  if (typeof window.onPuzzleProgressChange === "function") {
    window.onPuzzleProgressChange(exportPuzzleProgress());
  }
}

  return {
    buildGroundTruthGraph,
    buildPlayerGraphFromBoard,
    exportPuzzleProgress,
    applyPuzzleProgress,
    inferredProgressSlotModes,
    progressPlacedEvents,
    initialEventClusterPosition,
    notifyPuzzleProgressChanged,
  };
}

export function createMultiplayerPuzzleProgress({
  api,
  collaborativePuzzleDisplayProgress,
  roleIsTeacher,
  setStatus,
  state,
  usesCollaborativePuzzleBoard,
}) {
  function puzzleProgressSignature(progress) {
    if (!progress || typeof progress !== "object") return "";
    const compact = {
      placedEvents: progress.placedEvents || [],
      slots: progress.slots || [],
      loosePieces: progress.loosePieces || [],
    };
    return JSON.stringify(compact);
  }

  function puzzleProgressSlotMap(progress) {
    const map = new Map();
    (progress?.slots || []).forEach((slot) => {
      if (slot?.slotId && slot?.pieceId) map.set(slot.slotId, slot.pieceId);
    });
    return map;
  }

  function relationLabelForPuzzleRole(role) {
    return {
      agent: "does",
      patient: "acts on",
      location: "happens at",
      time: "happens when",
    }[role] || "relates to";
  }

  function edgeFromPuzzleSlot(slot) {
    const slotId = String(slot?.slotId || "").trim();
    const pieceId = String(slot?.pieceId || "").trim();
    const divider = slotId.lastIndexOf(":");
    if (divider < 0 || !pieceId) return null;
    const eventId = slotId.slice(0, divider);
    const role = slotId.slice(divider + 1);
    if (!eventId || !role) return null;
    return {
      source: `${eventId}:action`,
      target: pieceId,
      label: relationLabelForPuzzleRole(role),
    };
  }

  function canSavePuzzleProgress() {
    return Boolean(state.user && state.game?.id && state.game.puzzleData?.events?.length);
  }

  function schedulePuzzleProgressSave(progress) {
    if (!canSavePuzzleProgress()) return;
    state.pendingPuzzleProgress = progress;
    if (state.puzzleSaveTimer) window.clearTimeout(state.puzzleSaveTimer);
    state.puzzleSaveTimer = window.setTimeout(() => {
      const pending = state.pendingPuzzleProgress;
      state.pendingPuzzleProgress = null;
      state.puzzleSaveTimer = null;
      saveCurrentPuzzleProgress(pending).catch((error) => setStatus(error.message, true));
    }, 450);
  }

  async function saveCurrentPuzzleProgress(progress) {
    if (window.mosaicPrivatePuzzle?.isActive()) return window.mosaicPrivatePuzzle.flush();
    if (!canSavePuzzleProgress()) return null;
    const currentProgress = progress || (typeof window.exportPuzzleProgress === "function" ? window.exportPuzzleProgress() : null);
    if (!currentProgress) return null;
    const { progress: savedProgress } = await api(`/api/games/${state.game.id}/puzzle-progress`, {
      method: "POST",
      body: { progress: currentProgress },
    });
    state.game.puzzleProgress = savedProgress;
    return savedProgress;
  }

  function restorePuzzleProgress() {
    if (!state.game?.puzzleProgress || typeof window.applyPuzzleProgress !== "function") return;
    window.applyPuzzleProgress(state.game.puzzleProgress);
  }

  function restorePuzzleProgressForCurrentBoard() {
    if (typeof window.applyPuzzleProgress !== "function") return;
    const progress = usesCollaborativePuzzleBoard()
      ? collaborativePuzzleDisplayProgress()
      : !roleIsTeacher()
        ? state.game?.puzzleProgress
        : null;
    if (!progress) return;
    window.applyPuzzleProgress(progress);
  }

  return {
    puzzleProgressSignature,
    puzzleProgressSlotMap,
    relationLabelForPuzzleRole,
    edgeFromPuzzleSlot,
    canSavePuzzleProgress,
    schedulePuzzleProgressSave,
    saveCurrentPuzzleProgress,
    restorePuzzleProgress,
    restorePuzzleProgressForCurrentBoard,
  };
}
