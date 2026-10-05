export function createPuzzleInteractions({
  BOARD_MIN_SIDE,
  BOARD_ZOOM_FLOOR,
  BOARD_ZOOM_MAX,
  BOARD_ZOOM_STEP,
  argumentGraphScale,
  clamp,
  clearSlotScore,
  createStoryEventCluster,
  cssEscape,
  els,
  eventArguments,
  eventById,
  notifyPuzzleProgressChanged,
  pointInRect,
  puzzleIsInteractive,
  state,
  updateAllArgumentGraphs,
}) {
function setPuzzleBoardZoom(value, options = {}) {
  const focalPoint = puzzleViewportFocalPoint(options);
  const nextZoom = clamp(Number(value) || 1, puzzleBoardMinZoom(), BOARD_ZOOM_MAX);
  state.boardZoom = roundPuzzleZoom(nextZoom);
  applyPuzzleBoardZoom(focalPoint);
  requestAnimationFrame(updateAllArgumentGraphs);
}

function applyPuzzleBoardZoom(focalPoint = null) {
  if (!els.puzzleBoard) return;
  clampPuzzleBoardZoomToFit();
  els.puzzleBoard.style.setProperty("--board-zoom", String(state.boardZoom));
  syncPuzzleBoardStage();
  if (clampPuzzleBoardZoomToFit()) {
    els.puzzleBoard.style.setProperty("--board-zoom", String(state.boardZoom));
    syncPuzzleBoardStage();
  }
  refreshPuzzleZoomControls();
  if (focalPoint) restorePuzzleViewportFocalPoint(focalPoint);
  requestAnimationFrame(() => {
    syncPuzzleBoardStage();
    refreshPuzzleZoomControls();
    if (focalPoint) restorePuzzleViewportFocalPoint(focalPoint);
  });
}

function roundPuzzleZoom(value) {
  return Math.round(value * 10000) / 10000;
}

function zoomControlPercent(value, options = {}) {
  const scaledPercent = value * 10000;
  const percent = options.floor ? Math.floor(scaledPercent) / 100 : Math.round(scaledPercent) / 100;
  return String(percent);
}

function puzzleBoardMinZoom() {
  if (!els.puzzleBoardViewport) return BOARD_ZOOM_FLOOR;
  const viewportWidth = els.puzzleBoardViewport.clientWidth;
  const viewportHeight = els.puzzleBoardViewport.clientHeight;
  if (!viewportWidth || !viewportHeight) return BOARD_ZOOM_FLOOR;
  return clamp(Math.min(viewportWidth / BOARD_MIN_SIDE, viewportHeight / BOARD_MIN_SIDE), BOARD_ZOOM_FLOOR, 1);
}

function clampPuzzleBoardZoomToFit() {
  const minZoom = puzzleBoardMinZoom();
  if (state.boardZoom >= minZoom) return false;
  state.boardZoom = minZoom;
  return true;
}

function refreshPuzzleZoomControls() {
  const minZoom = puzzleBoardMinZoom();
  const zoomPercent = Math.round(state.boardZoom * 100);
  if (els.puzzleZoomSlider) {
    els.puzzleZoomSlider.min = zoomControlPercent(minZoom, { floor: true });
    els.puzzleZoomSlider.max = String(Math.round(BOARD_ZOOM_MAX * 100));
    els.puzzleZoomSlider.step = "any";
    els.puzzleZoomSlider.value = zoomControlPercent(state.boardZoom);
  }
  if (els.puzzleZoomValue) els.puzzleZoomValue.textContent = `${zoomPercent}%`;
  if (els.zoomOutButton) els.zoomOutButton.disabled = state.boardZoom <= minZoom + 0.001;
  if (els.zoomInButton) els.zoomInButton.disabled = state.boardZoom >= BOARD_ZOOM_MAX - 0.001;
}

function syncPuzzleBoardStage() {
  if (!els.puzzleBoardViewport || !els.puzzleBoardStage || !els.puzzleBoard) return;
  const viewportWidth = els.puzzleBoardViewport.clientWidth;
  const viewportHeight = els.puzzleBoardViewport.clientHeight;
  const zoom = Number(state.boardZoom) || 1;
  const baseWidth = Math.max(BOARD_MIN_SIDE, viewportWidth / zoom);
  const baseHeight = Math.max(BOARD_MIN_SIDE, viewportHeight / zoom);
  const pieceBankHeight = 0;

  els.puzzleBoard.style.setProperty("--argument-bank-height", `${pieceBankHeight}px`);
  els.puzzleBoard.style.setProperty("--board-width", `${baseWidth}px`);
  els.puzzleBoard.style.setProperty("--board-height", `${baseHeight}px`);
  els.puzzleBoard.style.width = `${baseWidth}px`;
  els.puzzleBoard.style.minWidth = `${baseWidth}px`;
  els.puzzleBoard.style.height = `${baseHeight}px`;
  els.puzzleBoard.style.minHeight = `${baseHeight}px`;

  const contentWidth = Math.max(
    baseWidth,
    els.puzzleBoard.scrollWidth,
    els.puzzleBoard.offsetWidth,
  );
  const contentHeight = Math.max(
    baseHeight,
    els.puzzleBoard.scrollHeight,
    els.puzzleBoard.offsetHeight,
  );
  const boardWidth = Math.ceil(contentWidth);
  const boardHeight = Math.ceil(contentHeight);
  state.boardSide = Math.max(boardWidth, boardHeight);
  els.puzzleBoard.style.setProperty("--board-width", `${boardWidth}px`);
  els.puzzleBoard.style.setProperty("--board-height", `${boardHeight}px`);
  els.puzzleBoard.style.setProperty("--board-size", `${Math.max(boardWidth, boardHeight)}px`);
  els.puzzleBoard.style.width = `${boardWidth}px`;
  els.puzzleBoard.style.minWidth = `${boardWidth}px`;
  els.puzzleBoard.style.height = `${boardHeight}px`;
  els.puzzleBoard.style.minHeight = `${boardHeight}px`;
  els.puzzleBoardStage.style.width = `${boardWidth * zoom}px`;
  els.puzzleBoardStage.style.height = `${boardHeight * zoom}px`;
}

function syncPuzzleBoardLayout() {
  if (clampPuzzleBoardZoomToFit() && els.puzzleBoard) {
    els.puzzleBoard.style.setProperty("--board-zoom", String(state.boardZoom));
  }
  syncPuzzleBoardStage();
  refreshPuzzleZoomControls();
  updateAllArgumentGraphs();
}

function puzzleViewportFocalPoint(options = {}) {
  if (!els.puzzleBoardViewport) return null;
  const rect = els.puzzleBoardViewport.getBoundingClientRect();
  const hasClientPoint = Number.isFinite(options.clientX)
    && Number.isFinite(options.clientY)
    && pointInRect(options.clientX, options.clientY, rect);
  const offsetX = hasClientPoint ? options.clientX - rect.left : els.puzzleBoardViewport.clientWidth / 2;
  const offsetY = hasClientPoint ? options.clientY - rect.top : els.puzzleBoardViewport.clientHeight / 2;

  return {
    boardX: (els.puzzleBoardViewport.scrollLeft + offsetX) / state.boardZoom,
    boardY: (els.puzzleBoardViewport.scrollTop + offsetY) / state.boardZoom,
    offsetX,
    offsetY,
  };
}

function restorePuzzleViewportFocalPoint(focalPoint) {
  if (!els.puzzleBoardViewport || !focalPoint) return;
  els.puzzleBoardViewport.scrollLeft = Math.max(0, (focalPoint.boardX * state.boardZoom) - focalPoint.offsetX);
  els.puzzleBoardViewport.scrollTop = Math.max(0, (focalPoint.boardY * state.boardZoom) - focalPoint.offsetY);
}

function startBoardPan(event) {
  if (event.button !== undefined && event.button !== 0) return;
  if (state.activeDrag || state.activeConnector || state.activeImageDrag) return;
  if (!isBoardPanStartTarget(event.target)) return;

  event.preventDefault();
  els.puzzleBoardViewport.setPointerCapture?.(event.pointerId);
  state.activeBoardPan = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startScrollLeft: els.puzzleBoardViewport.scrollLeft,
    startScrollTop: els.puzzleBoardViewport.scrollTop,
  };

  document.body.classList.add("board-panning");
  els.puzzleBoardViewport.addEventListener("pointermove", moveBoardPan);
  els.puzzleBoardViewport.addEventListener("pointerup", finishBoardPan, { once: true });
  els.puzzleBoardViewport.addEventListener("pointercancel", cancelBoardPan, { once: true });
}

function moveBoardPan(event) {
  const pan = state.activeBoardPan;
  if (!pan || event.pointerId !== pan.pointerId) return;

  els.puzzleBoardViewport.scrollLeft = pan.startScrollLeft - (event.clientX - pan.startX);
  els.puzzleBoardViewport.scrollTop = pan.startScrollTop - (event.clientY - pan.startY);
}

function finishBoardPan(event) {
  if (!state.activeBoardPan || event.pointerId !== state.activeBoardPan.pointerId) return;
  cleanupBoardPan(event.pointerId);
}

function cancelBoardPan(event) {
  if (!state.activeBoardPan || event.pointerId !== state.activeBoardPan.pointerId) return;
  cleanupBoardPan(event.pointerId);
}

function cleanupBoardPan(pointerId) {
  els.puzzleBoardViewport.removeEventListener("pointermove", moveBoardPan);
  els.puzzleBoardViewport.removeEventListener("pointerup", finishBoardPan);
  els.puzzleBoardViewport.removeEventListener("pointercancel", cancelBoardPan);
  try {
    els.puzzleBoardViewport.releasePointerCapture?.(pointerId);
  } catch {
    // Pointer capture may already be released after a browser-level cancel.
  }
  document.body.classList.remove("board-panning");
  state.activeBoardPan = null;
}

function isBoardPanStartTarget(target) {
  if (!(target instanceof Element)) return false;
  if (!els.puzzleBoardViewport?.contains(target)) return false;
  if (target.closest([
    "a",
    "button",
    "input",
    "select",
    "textarea",
    ".disconnect-connection-button",
  ].join(", "))) return false;

  if (state.puzzleRenderOptions.solutionMode) return true;

  return !target.closest([
    ".puzzle-event-card",
    ".argument-piece",
    ".argument-node",
    ".dropzone",
    ".argument-edge-label",
    ".argument-edge-line",
  ].join(", "));
}

function enablePuzzlePieceMovement() {
  const scope = els.puzzleLayout || document;
  scope.querySelectorAll(".argument-piece").forEach(enableArgumentPiece);
  scope.querySelectorAll(".puzzle-event-card").forEach(enablePuzzleEventCard);
  els.puzzleBoard?.querySelectorAll(".story-argument-graph .event-graph-cluster")
    .forEach(enableStoryEventClusterInteractions);
}

function enableArgumentPiece(piece) {
  piece.addEventListener("pointerdown", (event) => startPieceMove(event, piece));
}

function enablePuzzleEventCard(card) {
  card.addEventListener("pointerdown", (event) => startEventMove(event, card));
}

function enableStoryEventClusterInteractions(cluster) {
  const graph = cluster.closest(".story-argument-graph");
  const event = eventById(cluster.dataset.eventId);
  const argumentIds = new Set(
    event ? eventArguments(event)
      .filter((arg) => arg.role !== "action")
      .map((arg) => arg.id) : [],
  );

  cluster.querySelectorAll(".movable-image-node").forEach((node) => {
    node.addEventListener("pointerdown", (event) => startImageBoxMove(event, node));
  });

  graph?.querySelectorAll(`.argument-edge-label[data-event-id="${cssEscape(cluster.dataset.eventId || "")}"]`).forEach((label) => {
    label.addEventListener("pointerdown", (event) => startConnectorDrag(event, label.dataset.edgeId));
  });

  graph?.querySelectorAll(".argument-edge-line[data-edge-id]").forEach((path) => {
    if (!argumentIds.has(path.dataset.edgeId)) return;
    path.addEventListener("pointerdown", (event) => startConnectorDrag(event, path.dataset.edgeId));
  });

  cluster.querySelectorAll(".argument-target-node[data-argument-id]").forEach((target) => {
    target.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".argument-piece")) return;
      startConnectorDrag(event, target.dataset.argumentId);
    });
  });

  cluster.querySelectorAll(".dropzone").forEach((slot) => {
    slot.addEventListener("keydown", (event) => {
      if (event.target !== slot) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      moveFocusedPieceToSlot(slot);
    });
  });
}

function startImageBoxMove(event, node) {
  if (event.button !== undefined && event.button !== 0) return;
  event.preventDefault();

  state.activeImageDrag = {
    node,
    startX: Number(node.dataset.moveX) || 0,
    startY: Number(node.dataset.moveY) || 0,
    pointerX: event.clientX,
    pointerY: event.clientY,
  };

  node.classList.add("moving");
  document.addEventListener("pointermove", moveImageBox);
  document.addEventListener("pointerup", finishImageBoxMove, { once: true });
  document.addEventListener("pointercancel", cancelImageBoxMove, { once: true });
}

function moveImageBox(event) {
  const drag = state.activeImageDrag;
  if (!drag) return;

  const nextX = drag.startX + (event.clientX - drag.pointerX) / state.boardZoom;
  const nextY = drag.startY + (event.clientY - drag.pointerY) / state.boardZoom;
  setImageBoxPosition(drag.node, nextX, nextY);
  requestAnimationFrame(updateAllArgumentGraphs);
}

function finishImageBoxMove() {
  if (!state.activeImageDrag) return;

  document.removeEventListener("pointermove", moveImageBox);
  document.removeEventListener("pointercancel", cancelImageBoxMove);
  state.activeImageDrag.node.classList.remove("moving");
  state.activeImageDrag = null;
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cancelImageBoxMove() {
  const drag = state.activeImageDrag;
  if (!drag) return;

  document.removeEventListener("pointermove", moveImageBox);
  document.removeEventListener("pointerup", finishImageBoxMove);
  setImageBoxPosition(drag.node, drag.startX, drag.startY);
  drag.node.classList.remove("moving");
  state.activeImageDrag = null;
  requestAnimationFrame(updateAllArgumentGraphs);
}

function setImageBoxPosition(node, x, y) {
  node.dataset.moveX = String(x);
  node.dataset.moveY = String(y);
  node.style.transform = `translate(${x}px, ${y}px)`;
  syncClusterArgumentTargets(node.closest(".event-graph-cluster"));
}

function syncClusterArgumentTargets(cluster) {
  if (!cluster) return;

  const action = cluster.querySelector(".movable-image-node");
  const x = Number(action?.dataset.moveX) || 0;
  const y = Number(action?.dataset.moveY) || 0;

  cluster.querySelectorAll(".argument-target-node[data-argument-id]").forEach((target) => {
    const slot = target.querySelector(".dropzone");
    const hasPlacedPiece = Boolean(target.querySelector(".argument-piece"));
    const hasConnectedPiece = Boolean(slot?.dataset.connectedPieceId);
    target.style.transform = hasPlacedPiece || hasConnectedPiece ? "" : `translate(${x}px, ${y}px)`;
  });
}

function startConnectorDrag(event, argumentId) {
  if (!puzzleIsInteractive()) return;
  if (event.button !== undefined && event.button !== 0) return;
  event.preventDefault();

  state.activeConnector = {
    argumentId,
    x: event.clientX,
    y: event.clientY,
    currentPiece: null,
  };

  document.body.classList.add("connector-dragging");
  setCurrentConnectorPiece(pieceFromPoint(event.clientX, event.clientY));
  requestAnimationFrame(updateAllArgumentGraphs);

  document.addEventListener("pointermove", moveConnector);
  document.addEventListener("pointerup", finishConnectorDrag, { once: true });
  document.addEventListener("pointercancel", cancelConnectorDrag, { once: true });
}

function moveConnector(event) {
  const connector = state.activeConnector;
  if (!connector) return;

  connector.x = event.clientX;
  connector.y = event.clientY;
  setCurrentConnectorPiece(pieceFromPoint(event.clientX, event.clientY));
  requestAnimationFrame(updateAllArgumentGraphs);
}

function finishConnectorDrag(event) {
  const connector = state.activeConnector;
  if (!connector) return;

  document.removeEventListener("pointermove", moveConnector);
  document.removeEventListener("pointercancel", cancelConnectorDrag);

  const piece = pieceFromPoint(event.clientX, event.clientY) || connector.currentPiece;
  const slot = dropzoneForArgument(connector.argumentId);
  if (piece && slot) {
    connectSlotToPiece(slot, piece);
    resetEmptyDropzones();
  }

  cleanupConnectorDrag();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cancelConnectorDrag() {
  document.removeEventListener("pointermove", moveConnector);
  document.removeEventListener("pointerup", finishConnectorDrag);
  cleanupConnectorDrag();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cleanupConnectorDrag() {
  setCurrentConnectorPiece(null);
  document.body.classList.remove("connector-dragging");
  state.activeConnector = null;
}

function setCurrentConnectorPiece(piece) {
  const connector = state.activeConnector;
  if (!connector || connector.currentPiece === piece) return;
  if (connector.currentPiece) connector.currentPiece.classList.remove("connector-over");
  connector.currentPiece = piece;
  if (connector.currentPiece) connector.currentPiece.classList.add("connector-over");
}

function pieceFromPoint(x, y) {
  return document.elementsFromPoint(x, y)
    .map((element) => element.closest(".argument-piece"))
    .find(Boolean) || null;
}

function dropzoneForArgument(argumentId) {
  return Array.from(els.puzzleBoard.querySelectorAll(".dropzone"))
    .find((slot) => slot.dataset.acceptArgumentId === argumentId) || null;
}

function connectSlotToPiece(slot, piece) {
  clearSlotConnection(slot);
  clearSlotScore(slot);
  slot.dataset.connectedPieceId = piece.dataset.argumentId;
  slot.classList.add("connected");
  slot.classList.remove("correct", "incorrect");
  slot.setAttribute("aria-label", `${slot.dataset.argumentLabel || "Argument"} connected.`);
  piece.classList.add("connected-piece");
  syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
  notifyPuzzleProgressChanged();
}

function clearPieceConnections(piece) {
  document.querySelectorAll(".dropzone.connected").forEach((slot) => {
    if (slot.dataset.connectedPieceId !== piece.dataset.argumentId) return;
    delete slot.dataset.connectedPieceId;
    slot.classList.remove("connected", "correct", "incorrect");
    clearSlotScore(slot);
    syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
  });
  piece.classList.remove("connected-piece");
}

function clearSlotConnection(slot) {
  const connectedPiece = connectedPieceForSlot(slot);
  delete slot.dataset.connectedPieceId;
  slot.classList.remove("connected", "correct", "incorrect");
  clearSlotScore(slot);
  slot.setAttribute("aria-label", `Place ${slot.dataset.argumentLabel || "argument"} node`);
  syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
  if (!connectedPiece) return;

  const stillConnected = connectedSlotsForPiece(connectedPiece).length > 0;
  if (!stillConnected) connectedPiece.classList.remove("connected-piece");
}

function connectedPieceForTarget(target) {
  const slot = target.querySelector(".dropzone");
  return slot ? connectedPieceForSlot(slot) : null;
}

function connectedPieceForSlot(slot) {
  const connectedPieceId = slot.dataset.connectedPieceId;
  if (!connectedPieceId) return null;
  return allPuzzlePieces()
    .find((piece) => piece.dataset.argumentId === connectedPieceId) || null;
}

function connectedSlotsForPiece(piece) {
  return Array.from(els.puzzleBoard.querySelectorAll(".dropzone.connected"))
    .filter((slot) => slot.dataset.connectedPieceId === piece.dataset.argumentId);
}

function allPuzzlePieces() {
  return [
    ...Array.from(els.puzzleBoard?.querySelectorAll(".argument-piece") || []),
    ...Array.from(els.puzzleArgumentColumn?.querySelectorAll(".argument-piece") || []),
  ];
}

function startEventMove(event, card) {
  if (event.button !== undefined && event.button !== 0) return;
  if (!puzzleIsInteractive()) return;
  event.preventDefault();

  const originParent = card.parentElement;
  const originNextSibling = card.nextSibling;
  const rect = card.getBoundingClientRect();
  const placeholder = document.createElement("div");
  placeholder.className = "puzzle-event-placeholder";
  placeholder.style.height = `${rect.height}px`;
  originParent.insertBefore(placeholder, originNextSibling);

  card.classList.add("moving");
  card.style.position = "fixed";
  card.style.left = `${rect.left}px`;
  card.style.top = `${rect.top}px`;
  card.style.width = `${rect.width}px`;
  card.style.zIndex = "50";
  card.style.pointerEvents = "none";
  document.body.append(card);

  state.activeEventDrag = {
    card,
    placeholder,
    originParent,
    originNextSibling,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    placed: false,
  };

  document.addEventListener("pointermove", moveEventCard);
  document.addEventListener("pointerup", finishEventMove, { once: true });
  document.addEventListener("pointercancel", cancelEventMove, { once: true });
}

function moveEventCard(event) {
  const drag = state.activeEventDrag;
  if (!drag) return;

  drag.card.style.left = `${event.clientX - drag.offsetX}px`;
  drag.card.style.top = `${event.clientY - drag.offsetY}px`;
}

function finishEventMove(event) {
  const drag = state.activeEventDrag;
  if (!drag) return;

  document.removeEventListener("pointermove", moveEventCard);
  document.removeEventListener("pointercancel", cancelEventMove);

  const graph = storyBoardGraphFromPoint(event.clientX, event.clientY);
  if (graph) {
    drag.placed = placeEventOnBoard(
      drag.card,
      graph,
      event.clientX - drag.offsetX,
      event.clientY - drag.offsetY,
    );
  }

  if (!drag.placed) restoreEventToOrigin(drag);
  cleanupActiveEventMove();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cancelEventMove() {
  const drag = state.activeEventDrag;
  if (!drag) return;

  document.removeEventListener("pointermove", moveEventCard);
  document.removeEventListener("pointerup", finishEventMove);
  restoreEventToOrigin(drag);
  cleanupActiveEventMove();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function placeEventOnBoard(card, graph, viewportLeft, viewportTop) {
  const event = eventById(card.dataset.eventId);
  if (!event) return false;

  const cluster = createPlacedEventCluster(event, graph);
  const graphScale = argumentGraphScale(graph);
  const graphRect = graph.getBoundingClientRect();
  const clusterRect = cluster.getBoundingClientRect();
  const left = clamp(
    (viewportLeft - graphRect.left) / graphScale,
    8,
    (graphRect.width - clusterRect.width) / graphScale - 8,
  );
  const top = clamp(
    (viewportTop - graphRect.top) / graphScale,
    8,
    (graphRect.height - clusterRect.height) / graphScale - 8,
  );

  setEventClusterBoardPosition(cluster, `${left}px`, `${top}px`);
  card.remove();
  notifyPuzzleProgressChanged();
  return true;
}

function createPlacedEventCluster(event, graph) {
  const existing = graph.querySelector(`.event-graph-cluster[data-event-id="${cssEscape(event.id)}"]`);
  if (existing) return existing;

  const cluster = createStoryEventCluster(event, graph);
  cluster.classList.add("board-event-cluster");
  setEventClusterBoardPosition(cluster, "8px", "8px");
  const pieceLayer = graph.querySelector(".argument-piece-layer");
  graph.insertBefore(cluster, pieceLayer || null);
  enableStoryEventClusterInteractions(cluster);
  removeEventColumnCard(event.id);
  return cluster;
}

function setEventClusterBoardPosition(cluster, left, top) {
  cluster.style.left = left;
  cluster.style.top = top;
}

function removeEventColumnCard(eventId) {
  els.puzzleEventColumn
    ?.querySelector(`.puzzle-event-card[data-event-id="${cssEscape(eventId)}"]`)
    ?.remove();
}

function restoreEventToOrigin(drag) {
  if (drag.originNextSibling?.parentElement === drag.originParent) {
    drag.originParent.insertBefore(drag.card, drag.originNextSibling);
  } else {
    drag.originParent.append(drag.card);
  }
}

function cleanupActiveEventMove() {
  const drag = state.activeEventDrag;
  if (!drag) return;

  drag.placeholder.remove();
  if (!drag.placed) {
    drag.card.classList.remove("moving");
    drag.card.removeAttribute("style");
  }
  state.activeEventDrag = null;
}

function startPieceMove(event, piece) {
  if (event.button !== undefined && event.button !== 0) return;
  if (!puzzleIsInteractive()) return;
  event.preventDefault();

  const originParent = piece.parentElement;
  const originNextSibling = piece.nextSibling;
  const originSlot = originParent?.classList.contains("dropzone") ? originParent : null;
  const originLeft = piece.style.left;
  const originTop = piece.style.top;
  const rect = piece.getBoundingClientRect();
  const placeholder = originSlot ? document.createElement("div") : null;

  if (placeholder) {
    placeholder.className = "piece-placeholder";
    placeholder.style.width = `${rect.width}px`;
    placeholder.style.height = `${rect.height}px`;
    originParent.insertBefore(placeholder, originNextSibling);
  }

  if (originSlot) {
    originSlot.classList.remove("correct", "incorrect");
    clearSlotScore(originSlot);
    originSlot.textContent = "";
    originSlot.append(placeholder);
  }

  piece.classList.add("moving");
  piece.style.position = "fixed";
  piece.style.left = `${rect.left}px`;
  piece.style.top = `${rect.top}px`;
  piece.style.width = `${rect.width}px`;
  piece.style.zIndex = "50";
  piece.style.pointerEvents = "none";
  document.body.append(piece);

  state.activeDrag = {
    piece,
    placeholder,
    originParent,
    originNextSibling,
    originLeft,
    originTop,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    currentSlot: null,
  };

  document.addEventListener("pointermove", movePiece);
  document.addEventListener("pointerup", finishPieceMove, { once: true });
  document.addEventListener("pointercancel", cancelPieceMove, { once: true });
}

function movePiece(event) {
  const drag = state.activeDrag;
  if (!drag) return;

  drag.piece.style.left = `${event.clientX - drag.offsetX}px`;
  drag.piece.style.top = `${event.clientY - drag.offsetY}px`;
  setCurrentDropTarget(dropzoneFromPoint(event.clientX, event.clientY));
  requestAnimationFrame(updateAllArgumentGraphs);
}

function finishPieceMove(event) {
  const drag = state.activeDrag;
  if (!drag) return;

  document.removeEventListener("pointermove", movePiece);
  document.removeEventListener("pointercancel", cancelPieceMove);

  const slot = dropzoneFromPoint(event.clientX, event.clientY);
  const graph = storyBoardGraphFromPoint(event.clientX, event.clientY);
  if (slot) {
    placePieceInSlot(drag.piece, slot);
  } else if (graph) {
    placePieceOnBoard(drag.piece, graph, event.clientX - drag.offsetX, event.clientY - drag.offsetY);
  } else {
    restorePieceToOrigin(drag);
  }

  cleanupActivePieceMove();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cancelPieceMove() {
  const drag = state.activeDrag;
  if (!drag) return;

  document.removeEventListener("pointermove", movePiece);
  document.removeEventListener("pointerup", finishPieceMove);
  restorePieceToOrigin(drag);
  cleanupActivePieceMove();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function placePieceInSlot(piece, slot) {
  clearPieceConnections(piece);
  clearSlotConnection(slot);
  clearSlotScore(slot);
  const existing = slot.querySelector(".argument-piece");
  if (existing && existing !== piece) {
    const slotRect = slot.getBoundingClientRect();
    placePieceOnBoard(existing, slot.closest(".argument-graph"), slotRect.left, slotRect.top);
  }
  slot.textContent = "";
  slot.append(piece);
  piece.classList.remove("board-piece");
  clearPieceBoardPosition(piece);
  slot.classList.remove("correct", "incorrect");
  clearSlotScore(slot);
  syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
  notifyPuzzleProgressChanged();
}

function clearPieceBoardPosition(piece) {
  piece.style.left = "";
  piece.style.top = "";
  piece.style.position = "";
  piece.style.width = "";
  piece.style.zIndex = "";
  piece.style.pointerEvents = "";
}

function placePieceOnBoard(piece, graph, viewportLeft, viewportTop) {
  const layer = graph?.querySelector(".argument-piece-layer");
  if (!layer) return;

  const graphScale = argumentGraphScale(graph);
  const graphRect = graph.getBoundingClientRect();
  const pieceRect = piece.getBoundingClientRect();
  const left = clamp(
    (viewportLeft - graphRect.left) / graphScale,
    8,
    (graphRect.width - pieceRect.width) / graphScale - 8,
  );
  const top = clamp(
    (viewportTop - graphRect.top) / graphScale,
    8,
    (graphRect.height - pieceRect.height) / graphScale - 8,
  );

  layer.append(piece);
  piece.classList.add("board-piece");
  piece.style.left = `${left}px`;
  piece.style.top = `${top}px`;
  notifyPuzzleProgressChanged();
}

function restorePieceToOrigin(drag) {
  if (drag.originNextSibling?.parentElement === drag.originParent) {
    drag.originParent.insertBefore(drag.piece, drag.originNextSibling);
  } else {
    drag.originParent.append(drag.piece);
  }

  if (drag.originParent?.classList.contains("argument-piece-layer")) {
    drag.piece.classList.add("board-piece");
    drag.piece.style.left = drag.originLeft;
    drag.piece.style.top = drag.originTop;
  }
}

function cleanupActivePieceMove() {
  const drag = state.activeDrag;
  if (!drag) return;

  drag.placeholder?.remove();
  drag.piece.classList.remove("moving");
  if (!drag.piece.classList.contains("board-piece")) {
    drag.piece.removeAttribute("style");
  } else {
    drag.piece.style.zIndex = "";
    drag.piece.style.pointerEvents = "";
    drag.piece.style.position = "";
    drag.piece.style.width = "";
  }
  setCurrentDropTarget(null);
  state.activeDrag = null;
  resetEmptyDropzones();
}

function setCurrentDropTarget(slot) {
  const drag = state.activeDrag;
  if (!drag || drag.currentSlot === slot) return;
  if (drag.currentSlot) drag.currentSlot.classList.remove("piece-over");
  drag.currentSlot = slot;
  if (drag.currentSlot) drag.currentSlot.classList.add("piece-over");
}

function dropzoneFromPoint(x, y) {
  return document.elementsFromPoint(x, y)
    .map((element) => element.closest(".dropzone"))
    .find(Boolean) || null;
}

function storyBoardGraph() {
  if (els.puzzleBoard?.classList.contains("story-argument-graph")) return els.puzzleBoard;
  return els.puzzleBoard?.querySelector(".story-argument-graph") || null;
}

function storyBoardGraphFromPoint(x, y) {
  const graph = storyBoardGraph();
  if (!graph) return null;

  const graphRect = graph.getBoundingClientRect();
  if (pointInRect(x, y, graphRect)) return graph;

  const stageRect = els.puzzleBoardStage?.getBoundingClientRect();
  if (stageRect && pointInRect(x, y, stageRect)) return graph;

  const viewportRect = els.puzzleBoardViewport?.getBoundingClientRect();
  if (viewportRect && pointInRect(x, y, viewportRect)) return graph;

  return null;
}

function moveFocusedPieceToSlot(slot) {
  if (!puzzleIsInteractive()) return;
  const piece = document.activeElement?.classList.contains("argument-piece") ? document.activeElement : null;
  if (!piece) {
    slot.classList.add("needs-selection");
    slot.textContent = "Focus a node first";
    return;
  }
  placePieceInSlot(piece, slot);
  resetEmptyDropzones();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function resetEmptyDropzones() {
  document.querySelectorAll(".dropzone").forEach((slot) => {
    if (!slot.querySelector(".argument-piece") && !slot.dataset.connectedPieceId) slot.textContent = "";
    slot.classList.remove("piece-over", "needs-selection");
  });
}

function bindPuzzleViewportControls() {
els.zoomOutButton.addEventListener("click", () => {
  setPuzzleBoardZoom(state.boardZoom - BOARD_ZOOM_STEP);
});
els.zoomInButton.addEventListener("click", () => {
  setPuzzleBoardZoom(state.boardZoom + BOARD_ZOOM_STEP);
});
els.resetZoomButton.addEventListener("click", () => {
  setPuzzleBoardZoom(1);
});
els.puzzleZoomSlider.addEventListener("input", () => {
  setPuzzleBoardZoom(Number(els.puzzleZoomSlider.value) / 100);
});
els.puzzleBoardViewport.addEventListener("wheel", (event) => {
  event.preventDefault();
  const wheelDelta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  const zoomFactor = Math.exp(-wheelDelta * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 0.0015 : 0.045));
  setPuzzleBoardZoom(state.boardZoom * zoomFactor, {
    clientX: event.clientX,
    clientY: event.clientY,
  });
}, { passive: false });
els.puzzleBoardViewport.addEventListener("pointerdown", startBoardPan);

}

function observePuzzleLayout() {
window.addEventListener("resize", () => requestAnimationFrame(syncPuzzleBoardLayout));

if (window.ResizeObserver && els.puzzleBoardViewport) {
  const puzzleBoardResizeObserver = new ResizeObserver(() => requestAnimationFrame(syncPuzzleBoardLayout));
  puzzleBoardResizeObserver.observe(els.puzzleBoardViewport);
}

}

  return {
    setPuzzleBoardZoom,
    applyPuzzleBoardZoom,
    roundPuzzleZoom,
    zoomControlPercent,
    puzzleBoardMinZoom,
    clampPuzzleBoardZoomToFit,
    refreshPuzzleZoomControls,
    syncPuzzleBoardStage,
    syncPuzzleBoardLayout,
    puzzleViewportFocalPoint,
    restorePuzzleViewportFocalPoint,
    startBoardPan,
    moveBoardPan,
    finishBoardPan,
    cancelBoardPan,
    cleanupBoardPan,
    isBoardPanStartTarget,
    enablePuzzlePieceMovement,
    enableArgumentPiece,
    enablePuzzleEventCard,
    enableStoryEventClusterInteractions,
    startImageBoxMove,
    moveImageBox,
    finishImageBoxMove,
    cancelImageBoxMove,
    setImageBoxPosition,
    syncClusterArgumentTargets,
    startConnectorDrag,
    moveConnector,
    finishConnectorDrag,
    cancelConnectorDrag,
    cleanupConnectorDrag,
    setCurrentConnectorPiece,
    pieceFromPoint,
    dropzoneForArgument,
    connectSlotToPiece,
    clearPieceConnections,
    clearSlotConnection,
    connectedPieceForTarget,
    connectedPieceForSlot,
    connectedSlotsForPiece,
    allPuzzlePieces,
    startEventMove,
    moveEventCard,
    finishEventMove,
    cancelEventMove,
    placeEventOnBoard,
    createPlacedEventCluster,
    setEventClusterBoardPosition,
    removeEventColumnCard,
    restoreEventToOrigin,
    cleanupActiveEventMove,
    startPieceMove,
    movePiece,
    finishPieceMove,
    cancelPieceMove,
    placePieceInSlot,
    clearPieceBoardPosition,
    placePieceOnBoard,
    restorePieceToOrigin,
    cleanupActivePieceMove,
    setCurrentDropTarget,
    dropzoneFromPoint,
    storyBoardGraph,
    storyBoardGraphFromPoint,
    moveFocusedPieceToSlot,
    resetEmptyDropzones,
    bindPuzzleViewportControls,
    observePuzzleLayout,
  };
}

