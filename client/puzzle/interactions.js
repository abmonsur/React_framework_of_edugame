import { createFitZoom, setUserZoom, actualZoom, fitZoomToElements, userZoomForScale, bindZoomWheel } from "../graphs/zoom.js";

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
const boardZooms = new WeakMap();
let selectedGridPiece = null;
let gridEscapeBound = false;
function hasActiveInteraction() {
  return Boolean(state.activeDrag || state.activeEventDrag || state.activeConnector
    || state.activeImageDrag || state.activeBoardPan);
}
function capturePointer(pointerId, cancel) {
  const target = document.body;
  try {
    target.setPointerCapture?.(pointerId);
  } catch {
    // Synthetic events and browser-level cancellation may not have a capturable pointer.
  }
  target.addEventListener("lostpointercapture", cancel);
  return target;
}
function releaseCapturedPointer(interaction, cancel) {
  const target = interaction?.captureTarget;
  if (!target) return;
  target.removeEventListener("lostpointercapture", cancel);
  try {
    if (target.hasPointerCapture?.(interaction.pointerId)) target.releasePointerCapture(interaction.pointerId);
  } catch {
    // The browser may already have released capture during cancellation.
  }
}
function selectGridPiece(piece) {
  if (selectedGridPiece) {
    selectedGridPiece.classList.remove("grid-piece-selected");
    selectedGridPiece.setAttribute("aria-pressed", "false");
  }
  selectedGridPiece = piece;
  if (piece) {
    gridFeedback("Select a target to connect this argument. Escape cancels.");
    piece.classList.add("grid-piece-selected");
    piece.setAttribute("aria-pressed", "true");
  }
  els.puzzleBoard.querySelectorAll(".dropzone").forEach(slot => {
    slot.classList.toggle("grid-slot-eligible", Boolean(piece));
  });
}
function gridFeedback(message) {
  const status = els.puzzleBoard.querySelector(".story-grid-feedback");
  if (status) status.textContent = message;
}
function connectSelectedGridPiece(slot) {
  if (!puzzleIsInteractive()) return;
  if (!selectedGridPiece?.isConnected) { gridFeedback("Select an argument first."); return; }
  placePieceInSlot(selectedGridPiece, slot);
  gridFeedback("Argument connected.");
  selectGridPiece(null);
  resetEmptyDropzones();
  scheduleArgumentGraphUpdate();
}
function beginGridPieceGesture(event, piece) {
  if (event.button !== 0 || !puzzleIsInteractive() || hasActiveInteraction()) return;
  event.preventDefault();
  const id = event.pointerId;
  const captureTarget = document.body;
  captureTarget.setPointerCapture(id);
  state.activeDrag = { piece, pending: true };
  function clear(releaseCapture = true) {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", end);
    document.removeEventListener("pointercancel", cancel);
    captureTarget.removeEventListener("lostpointercapture", cancel);
    state.activeDrag = null;
    if (releaseCapture && captureTarget.hasPointerCapture(id)) captureTarget.releasePointerCapture(id);
  }
  function cancel(e) { if (e && e.pointerId !== id) return; clear(); }
  function end(e) {
    if (e.pointerId !== id) return;
    clear(); selectGridPiece(piece);
  }
  function move(e) {
    if (e.pointerId !== id || Math.hypot(e.clientX-event.clientX,e.clientY-event.clientY) < 6) return;
    clear(false); selectGridPiece(null);
    startPieceMove(event, piece);
    movePiece(e);
  }
  state.activeDrag.cancel = cancel;
  captureTarget.addEventListener("lostpointercapture", cancel);
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", cancel);
}
function boardZoomModel() {
  let zoom = boardZooms.get(els.puzzleBoard);
  const key = state.puzzleZoomIdentity || state.game?.id || state.game?.title;
  if (!zoom || zoom.key !== key) {
    zoom = Object.assign(createFitZoom(), { key, fitted: false });
    boardZooms.set(els.puzzleBoard, zoom);
  }
  return zoom;
}
function setPuzzleUserZoom(value, options = {}) {
  const zoom = boardZoomModel();
  setUserZoom(zoom, value);
  setPuzzleBoardZoom(actualZoom(zoom), { ...options, userZoom: zoom.userZoom });
}
function setPuzzleBoardZoom(value, options = {}) {
  const focalPoint = puzzleViewportFocalPoint(options);
  const zoom = boardZoomModel();
  const nextZoom = Math.max(0.01, Math.min(zoom.maxScale, Number(value) || 0.01));
  setUserZoom(zoom, options.userZoom ?? userZoomForScale(zoom, nextZoom));
  state.boardZoom = roundPuzzleZoom(nextZoom);
  applyPuzzleBoardZoom(focalPoint);
  scheduleArgumentGraphUpdate();
}

let puzzleLayoutFrame = null;
let layoutRequested = false;
let graphRequested = false;
let pendingFocalPoint = null;
let puzzleBoardResizeObserver = null;
let puzzleResizeBound = false;
const observedPuzzleViewports = new WeakSet();

function schedulePuzzleWork() {
  if (puzzleLayoutFrame !== null) return;
  puzzleLayoutFrame = requestAnimationFrame(() => {
    puzzleLayoutFrame = null;
    const needsLayout = layoutRequested;
    const needsGraph = graphRequested;
    layoutRequested = graphRequested = false;
    if (needsLayout) performPuzzleBoardLayout();
    if (needsGraph) updateAllArgumentGraphs();
  });
}
function schedulePuzzleBoardLayout() {
  layoutRequested = graphRequested = true;
  schedulePuzzleWork();
}
function scheduleArgumentGraphUpdate() {
  graphRequested = true;
  schedulePuzzleWork();
}
function applyPuzzleBoardZoom(focalPoint = null) {
  if (!els.puzzleBoard) return;
  observePuzzleLayout();
  // Change the transform now; measure the completed DOM once on the next frame.
  els.puzzleBoard.style.setProperty("--board-zoom", String(state.boardZoom));
  if (focalPoint && !pendingFocalPoint) pendingFocalPoint = { board: els.puzzleBoard, value: focalPoint, scrollLeft: els.puzzleBoardViewport.scrollLeft, scrollTop: els.puzzleBoardViewport.scrollTop };
  refreshPuzzleZoomControls();
  schedulePuzzleBoardLayout();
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
  const zoom = boardZoomModel();
  if (!zoom.fitted) {
    const grid = state.puzzleRenderOptions.eventGridMode && els.puzzleBoard.querySelector(".story-event-grid");
    if (grid && grid.offsetWidth && grid.offsetHeight && els.puzzleBoardViewport?.clientWidth && els.puzzleBoardViewport.clientHeight) {
      zoom.fitScale = Math.max(0.01, Math.min(1,
        (els.puzzleBoardViewport.clientWidth - 48) / grid.offsetWidth,
        (els.puzzleBoardViewport.clientHeight - 48) / (650 + 56)));
      zoom.fitted = true;
      zoom.centered = true;
    } else {
      zoom.fitted = fitZoomToElements(zoom, els.puzzleBoardViewport, els.puzzleBoard,
        ".event-action-node, .argument-branch > .argument-node, .argument-edge-label", state.boardZoom || 1);
      if (!zoom.fitted && els.puzzleBoardViewport?.clientWidth && els.puzzleBoardViewport.clientHeight) {
        // An initially empty editing canvas still has a stable fit baseline.
        // Do not wait for the first placement and then refit during a drag.
        zoom.fitScale = puzzleBoardMinZoom();
        zoom.fitted = true;
      }
    }
  }
  const next = actualZoom(zoom);
  if (Math.abs(state.boardZoom - next) < 0.000001) return false;
  state.boardZoom = next;
  return true;
}

function refreshPuzzleZoomControls() {
  const zoom = boardZoomModel();
  const zoomPercent = Math.round(zoom.userZoom * 100);
  els.puzzleBoard.dataset.fitScale = String(zoom.fitScale);
  els.puzzleBoard.dataset.maxScale = String(zoom.maxScale);
  els.puzzleBoard.dataset.userZoom = String(zoom.userZoom);
  if (els.puzzleZoomSlider) {
    els.puzzleZoomSlider.min = "0";
    els.puzzleZoomSlider.max = "100";
    els.puzzleZoomSlider.step = "any";
    els.puzzleZoomSlider.value = zoomControlPercent(zoom.userZoom);
  }
  if (els.puzzleZoomValue) els.puzzleZoomValue.textContent = `${zoomPercent}%`;
  if (els.zoomOutButton) els.zoomOutButton.disabled = zoom.userZoom <= 0;
  if (els.zoomInButton) els.zoomInButton.disabled = zoom.userZoom >= 1;
}

function writeStyle(element, name, value) {
  if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value);
}
function syncPuzzleBoardStage() {
  if (!els.puzzleBoardViewport || !els.puzzleBoardStage || !els.puzzleBoard) return;
  const board = els.puzzleBoard, stage = els.puzzleBoardStage;
  const zoom = Number(state.boardZoom) || 1;
  // Gather dimensions before writing; retain the existing expandable canvas.
  const grid = state.puzzleRenderOptions.eventGridMode && board.querySelector(".story-event-grid");
  const boardWidth = grid ? grid.offsetWidth : Math.ceil(Math.max(BOARD_MIN_SIDE, els.puzzleBoardViewport.clientWidth / zoom, board.scrollWidth, board.offsetWidth));
  const boardHeight = grid ? grid.offsetHeight : Math.ceil(Math.max(BOARD_MIN_SIDE, els.puzzleBoardViewport.clientHeight / zoom, board.scrollHeight, board.offsetHeight));
  state.boardSide = Math.max(boardWidth, boardHeight);
  const styles = {
    "--argument-bank-height": "0px", "--board-width": `${boardWidth}px`,
    "--board-height": `${boardHeight}px`, "--board-size": `${state.boardSide}px`,
    width: `${boardWidth}px`, "min-width": `${boardWidth}px`,
    height: `${boardHeight}px`, "min-height": `${boardHeight}px`,
  };
  Object.entries(styles).forEach(([name, value]) => writeStyle(board, name, value));
  writeStyle(stage, "width", `${boardWidth * zoom}px`);
  writeStyle(stage, "height", `${boardHeight * zoom}px`);
}
function performPuzzleBoardLayout() {
  if (!els.puzzleBoard?.isConnected) return;
  const focalPoint = pendingFocalPoint;
  pendingFocalPoint = null;
  // A pan after the zoom request takes precedence over its old focal point.
  const restoreFocalPoint = focalPoint?.board === els.puzzleBoard && !state.activeBoardPan
    && Math.abs(els.puzzleBoardViewport.scrollLeft - focalPoint.scrollLeft) < 1
    && Math.abs(els.puzzleBoardViewport.scrollTop - focalPoint.scrollTop) < 1;
  clampPuzzleBoardZoomToFit();
  writeStyle(els.puzzleBoard, "--board-zoom", String(state.boardZoom));
  syncPuzzleBoardStage();
  const zoom = boardZoomModel();
  if (focalPoint?.board === els.puzzleBoard) {
    if (restoreFocalPoint) restorePuzzleViewportFocalPoint(focalPoint.value);
    zoom.centered = true;
  } else if (zoom.fitted && !zoom.centered) {
    const rects = [...els.puzzleBoard.querySelectorAll(".event-action-node, .argument-branch > .argument-node")].map(el => el.getBoundingClientRect());
    if (rects.length) {
      const viewport = els.puzzleBoardViewport, bounds = viewport.getBoundingClientRect();
      viewport.scrollLeft += (Math.min(...rects.map(r => r.left)) + Math.max(...rects.map(r => r.right))) / 2 - bounds.left - viewport.clientWidth / 2;
      viewport.scrollTop += (Math.min(...rects.map(r => r.top)) + Math.max(...rects.map(r => r.bottom))) / 2 - bounds.top - viewport.clientHeight / 2;
      zoom.centered = true;
    }
    zoom.centered = true;
  }
  refreshPuzzleZoomControls();
}
function syncPuzzleBoardLayout() {
  schedulePuzzleBoardLayout();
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
  if (hasActiveInteraction()) return;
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
  els.puzzleBoardViewport.addEventListener("lostpointercapture", cancelBoardPan, { once: true });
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
  els.puzzleBoardViewport.removeEventListener("lostpointercapture", cancelBoardPan);
  try {
    els.puzzleBoardViewport.releasePointerCapture?.(pointerId);
  } catch {
    // Pointer capture may already be released after a browser-level cancel.
  }
  document.body.classList.remove("board-panning");
  state.activeBoardPan = null;
}

function isBoardPanStartTarget(target) {
  if (state.puzzleRenderOptions.eventGridMode && target.closest(".grid-event-cluster")) return false;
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
  if (selectedGridPiece && !selectedGridPiece.isConnected) selectGridPiece(null);
  if (!gridEscapeBound) {
    gridEscapeBound = true;
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !state.puzzleRenderOptions.eventGridMode) return;
      if (state.activeDrag?.pending) state.activeDrag.cancel();
      else if (state.activeDrag) cancelPieceMove();
      selectGridPiece(null);
    });
  }
  const scope = els.puzzleLayout || document;
  scope.querySelectorAll(".argument-piece").forEach(enableArgumentPiece);
  scope.querySelectorAll(".puzzle-event-card").forEach(enablePuzzleEventCard);
  els.puzzleBoard?.querySelectorAll(".story-argument-graph .event-graph-cluster")
    .forEach(enableStoryEventClusterInteractions);
}

function enableArgumentPiece(piece) {
  piece.addEventListener("pointerdown", event => {
    if (state.puzzleRenderOptions.eventGridMode) beginGridPieceGesture(event, piece);
    else startPieceMove(event, piece);
  });
  piece.addEventListener("click", event => {
    if (state.puzzleRenderOptions.eventGridMode && event.detail === 0 && puzzleIsInteractive()) selectGridPiece(piece);
  });
  piece.addEventListener("keydown", event => {
    if (!state.puzzleRenderOptions.eventGridMode || !puzzleIsInteractive()) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault(); selectGridPiece(piece);
    }
  });
}

function enablePuzzleEventCard(card) {
  if (state.puzzleRenderOptions.eventGridMode) {
    card.addEventListener("click", () => placeEventInNextGridSlot(card));
    card.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      placeEventInNextGridSlot(card);
    });
  } else {
    card.addEventListener("pointerdown", (event) => startEventMove(event, card));
  }
}

function enableStoryEventClusterInteractions(cluster) {
  if (state.puzzleRenderOptions.eventGridMode) {
    cluster.addEventListener("pointerdown", event => {
      // Fixed graph content is not a pan surface; avoid native focus scrolling.
      event.preventDefault();
    });
  }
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
      if (state.puzzleRenderOptions.eventGridMode) { event.preventDefault(); return; }
      startConnectorDrag(event, target.dataset.argumentId);
    });
  });

  cluster.querySelectorAll(".dropzone").forEach((slot) => {
    if (state.puzzleRenderOptions.eventGridMode) {
      slot.addEventListener("click", event => {
        if (!event.target.closest(".argument-piece")) connectSelectedGridPiece(slot);
      });
    }
    slot.addEventListener("keydown", (event) => {
      if (event.target !== slot) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      if (state.puzzleRenderOptions.eventGridMode) connectSelectedGridPiece(slot);
      else moveFocusedPieceToSlot(slot);
    });
  });
}

function startImageBoxMove(event, node) {
  if (event.button !== undefined && event.button !== 0) return;
  if (!puzzleIsInteractive() || hasActiveInteraction()) return;
  event.preventDefault();

  state.activeImageDrag = {
    node,
    startX: Number(node.dataset.moveX) || 0,
    startY: Number(node.dataset.moveY) || 0,
    pointerX: event.clientX,
    pointerY: event.clientY,
    pointerId: event.pointerId,
  };
  state.activeImageDrag.captureTarget = capturePointer(event.pointerId, cancelImageBoxMove);

  node.classList.add("moving");
  document.addEventListener("pointermove", moveImageBox);
  document.addEventListener("pointerup", finishImageBoxMove, { once: true });
  document.addEventListener("pointercancel", cancelImageBoxMove, { once: true });
}

function moveImageBox(event) {
  const drag = state.activeImageDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;

  const nextX = drag.startX + (event.clientX - drag.pointerX) / state.boardZoom;
  const nextY = drag.startY + (event.clientY - drag.pointerY) / state.boardZoom;
  setImageBoxPosition(drag.node, nextX, nextY);
  scheduleArgumentGraphUpdate();
}

function finishImageBoxMove(event) {
  if (!state.activeImageDrag || event.pointerId !== state.activeImageDrag.pointerId) return;

  document.removeEventListener("pointermove", moveImageBox);
  document.removeEventListener("pointercancel", cancelImageBoxMove);
  releaseCapturedPointer(state.activeImageDrag, cancelImageBoxMove);
  state.activeImageDrag.node.classList.remove("moving");
  state.activeImageDrag = null;
  scheduleArgumentGraphUpdate();
}

function cancelImageBoxMove(event) {
  const drag = state.activeImageDrag;
  if (!drag || (event?.pointerId !== undefined && event.pointerId !== drag.pointerId)) return;

  document.removeEventListener("pointermove", moveImageBox);
  document.removeEventListener("pointerup", finishImageBoxMove);
  document.removeEventListener("pointercancel", cancelImageBoxMove);
  releaseCapturedPointer(drag, cancelImageBoxMove);
  setImageBoxPosition(drag.node, drag.startX, drag.startY);
  drag.node.classList.remove("moving");
  state.activeImageDrag = null;
  scheduleArgumentGraphUpdate();
}

function setImageBoxPosition(node, x, y) {
  node.dataset.moveX = String(x);
  node.dataset.moveY = String(y);
  node.style.transform = `translate(${x}px, ${y}px)`;
  syncClusterArgumentTargets(node.closest(".event-graph-cluster"));
}

function syncClusterArgumentTargets(cluster) {
  if (!cluster || cluster.classList.contains("grid-event-cluster")) return;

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
  if (hasActiveInteraction()) return;
  event.preventDefault();

  state.activeConnector = {
    argumentId,
    x: event.clientX,
    y: event.clientY,
    currentPiece: null,
    pointerId: event.pointerId,
  };
  state.activeConnector.captureTarget = capturePointer(event.pointerId, cancelConnectorDrag);

  document.body.classList.add("connector-dragging");
  setCurrentConnectorPiece(pieceFromPoint(event.clientX, event.clientY));
  scheduleArgumentGraphUpdate();

  document.addEventListener("pointermove", moveConnector);
  document.addEventListener("pointerup", finishConnectorDrag, { once: true });
  document.addEventListener("pointercancel", cancelConnectorDrag, { once: true });
}

function moveConnector(event) {
  const connector = state.activeConnector;
  if (!connector || event.pointerId !== connector.pointerId) return;

  connector.x = event.clientX;
  connector.y = event.clientY;
  setCurrentConnectorPiece(pieceFromPoint(event.clientX, event.clientY));
  scheduleArgumentGraphUpdate();
}

function finishConnectorDrag(event) {
  const connector = state.activeConnector;
  if (!connector || event.pointerId !== connector.pointerId) return;

  document.removeEventListener("pointermove", moveConnector);
  document.removeEventListener("pointercancel", cancelConnectorDrag);

  const piece = pieceFromPoint(event.clientX, event.clientY) || connector.currentPiece;
  const slot = dropzoneForArgument(connector.argumentId);
  if (piece && slot) {
    connectSlotToPiece(slot, piece);
    resetEmptyDropzones();
  }

  cleanupConnectorDrag();
  scheduleArgumentGraphUpdate();
}

function cancelConnectorDrag(event) {
  const connector = state.activeConnector;
  if (!connector || (event?.pointerId !== undefined && event.pointerId !== connector.pointerId)) return;
  document.removeEventListener("pointermove", moveConnector);
  document.removeEventListener("pointerup", finishConnectorDrag);
  document.removeEventListener("pointercancel", cancelConnectorDrag);
  cleanupConnectorDrag();
  scheduleArgumentGraphUpdate();
}

function cleanupConnectorDrag() {
  const connector = state.activeConnector;
  releaseCapturedPointer(connector, cancelConnectorDrag);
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
    if (slot.closest("[data-native-puzzle]")) return;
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

function placeEventInNextGridSlot(card) {
  if (!puzzleIsInteractive() || !card.isConnected) return;
  const event = eventById(card.dataset.eventId);
  const graph = storyBoardGraph();
  if (!event || !graph) return;
  createPlacedEventCluster(event, graph);
  notifyPuzzleProgressChanged();
  schedulePuzzleBoardLayout();
}

function startEventMove(event, card) {
  if (event.button !== undefined && event.button !== 0) return;
  if (!puzzleIsInteractive()) return;
  if (hasActiveInteraction()) return;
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
    pointerId: event.pointerId,
  };
  state.activeEventDrag.captureTarget = capturePointer(event.pointerId, cancelEventMove);

  document.addEventListener("pointermove", moveEventCard);
  document.addEventListener("pointerup", finishEventMove, { once: true });
  document.addEventListener("pointercancel", cancelEventMove, { once: true });
}

function moveEventCard(event) {
  const drag = state.activeEventDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;

  drag.card.style.left = `${event.clientX - drag.offsetX}px`;
  drag.card.style.top = `${event.clientY - drag.offsetY}px`;
}

function finishEventMove(event) {
  const drag = state.activeEventDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;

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
  scheduleArgumentGraphUpdate();
}

function cancelEventMove(event) {
  const drag = state.activeEventDrag;
  if (!drag || (event?.pointerId !== undefined && event.pointerId !== drag.pointerId)) return;

  document.removeEventListener("pointermove", moveEventCard);
  document.removeEventListener("pointerup", finishEventMove);
  document.removeEventListener("pointercancel", cancelEventMove);
  restoreEventToOrigin(drag);
  cleanupActiveEventMove();
  scheduleArgumentGraphUpdate();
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
  if (state.puzzleRenderOptions.eventGridMode) {
    cluster.classList.add("grid-event-cluster");
    const grid = graph.querySelector(".story-event-grid");
    const cell = [...grid.querySelectorAll(".story-event-cell")].find(cell => !cell.firstElementChild);
    (cell || grid).append(cluster);
    if (selectedGridPiece) selectGridPiece(selectedGridPiece);
  } else {
    setEventClusterBoardPosition(cluster, "8px", "8px");
    const pieceLayer = graph.querySelector(".argument-piece-layer");
    graph.insertBefore(cluster, pieceLayer || null);
  }
  enableStoryEventClusterInteractions(cluster);
  removeEventColumnCard(event.id);
  return cluster;
}

function setEventClusterBoardPosition(cluster, left, top) {
  if (cluster.classList.contains("grid-event-cluster")) return;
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

  releaseCapturedPointer(drag, cancelEventMove);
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
  if (hasActiveInteraction()) return;
  event.preventDefault();

  const originParent = piece.parentElement;
  const originNextSibling = piece.nextSibling;
  const originSlot = originParent?.classList.contains("dropzone") ? originParent : null;
  const originLeft = piece.style.left;
  const originTop = piece.style.top;
  const rect = piece.getBoundingClientRect();
  if (state.puzzleRenderOptions.eventGridMode) {
    // Keep the real card, connections and source layout untouched until commit.
    const preview = document.createElement("div");
    preview.className = "story-argument-drag-chip";
    preview.textContent = piece.querySelector("strong")?.textContent || piece.dataset.label || piece.textContent;
    preview.setAttribute("aria-hidden", "true");
    document.body.append(preview);
    piece.classList.add("moving");
    state.activeDrag = { piece, preview, board: els.puzzleBoard, originParent, originNextSibling, originLeft, originTop,
      offsetX: -12, offsetY: -12, pointerId: event.pointerId, currentSlot: null };
    // The source board can be reattached by polling; capture on its stable host.
    state.activeDrag.captureTarget = capturePointer(event.pointerId, cancelPieceMove);
    document.addEventListener("pointermove", movePiece);
    document.addEventListener("pointerup", finishPieceMove);
    document.addEventListener("pointercancel", cancelPieceMove);
    document.addEventListener("scroll", refreshDragDropTarget, true);
    window.addEventListener("resize", refreshDragDropTarget);
    movePiece(event);
    return;
  }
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
  const previewScale = state.puzzleRenderOptions.eventGridMode && originSlot ? argumentGraphScale(els.puzzleBoard) : 1;
  piece.style.width = `${rect.width / previewScale}px`;
  if (state.puzzleRenderOptions.eventGridMode) {
    piece.style.height = `${rect.height / previewScale}px`;
    piece.style.transformOrigin = "top left";
    piece.style.transform = `scale(${previewScale})`;
  }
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
    pointerId: event.pointerId,
    currentSlot: null,
  };
  state.activeDrag.captureTarget = capturePointer(event.pointerId, cancelPieceMove);
  document.addEventListener("pointermove", movePiece);
  document.addEventListener("pointerup", finishPieceMove);
  document.addEventListener("pointercancel", cancelPieceMove);
}

function movePiece(event) {
  const drag = state.activeDrag;
  if (!drag || drag.pending || event.pointerId !== drag.pointerId) return;

  drag.clientX = event.clientX;
  drag.clientY = event.clientY;
  const preview = drag.preview || drag.piece;
  preview.style.left = `${event.clientX - drag.offsetX}px`;
  preview.style.top = `${event.clientY - drag.offsetY}px`;
  refreshDragDropTarget();
  scheduleArgumentGraphUpdate();
}

function refreshDragDropTarget() {
  const drag = state.activeDrag;
  if (!drag || drag.pending || !Number.isFinite(drag.clientX)) return;
  setCurrentDropTarget(puzzleIsInteractive() ? dropzoneFromPoint(drag.clientX, drag.clientY) : null);
}

function finishPieceMove(event) {
  const drag = state.activeDrag;
  if (!drag || drag.pending || event.pointerId !== drag.pointerId) return;

  document.removeEventListener("pointermove", movePiece);
  document.removeEventListener("pointercancel", cancelPieceMove);

  // Resolve and highlight the same live target, including any intervening scroll.
  drag.clientX = event.clientX;
  drag.clientY = event.clientY;
  refreshDragDropTarget();
  const allowed = puzzleIsInteractive() && drag.piece.isConnected
    && (!drag.board || drag.board === els.puzzleBoard);
  const slot = allowed ? drag.currentSlot : null;
  const graph = allowed ? storyBoardGraphFromPoint(event.clientX, event.clientY) : null;
  if (slot) {
    placePieceInSlot(drag.piece, slot);
    if (state.puzzleRenderOptions.eventGridMode) gridFeedback("Argument connected.");
  } else if (graph && !state.puzzleRenderOptions.eventGridMode) {
    placePieceOnBoard(drag.piece, graph, event.clientX - drag.offsetX, event.clientY - drag.offsetY);
  } else {
    restorePieceToOrigin(drag);
    if (state.puzzleRenderOptions.eventGridMode) gridFeedback(allowed ? "Drop on a graph target to connect this argument. Argument returned." : "This move is no longer available. Argument returned.");
  }

  cleanupActivePieceMove();
  scheduleArgumentGraphUpdate();
}

function cancelPieceMove(event) {
  const drag = state.activeDrag;
  if (!drag || (event && event.pointerId !== drag.pointerId)) return;

  document.removeEventListener("pointermove", movePiece);
  document.removeEventListener("pointerup", finishPieceMove);
  restorePieceToOrigin(drag);
  if (state.puzzleRenderOptions.eventGridMode) gridFeedback("Drag canceled. Argument returned.");
  cleanupActivePieceMove();
  scheduleArgumentGraphUpdate();
}

function placePieceInSlot(piece, slot) {
  clearPieceConnections(piece);
  clearSlotConnection(slot);
  clearSlotScore(slot);
  const existing = slot.querySelector(".argument-piece");
  if (existing && existing !== piece) {
    if (state.puzzleRenderOptions.eventGridMode) {
      clearPieceConnections(existing);
      clearPieceBoardPosition(existing);
      existing.classList.remove("board-piece");
      els.puzzleArgumentColumn.append(existing);
    } else {
      const slotRect = slot.getBoundingClientRect();
      placePieceOnBoard(existing, slot.closest(".argument-graph"), slotRect.left, slotRect.top);
    }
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
  if (state.puzzleRenderOptions.eventGridMode) { piece.style.height = ""; piece.style.transform = ""; piece.style.transformOrigin = ""; }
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
  if (drag.preview) return;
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

  document.removeEventListener("pointermove", movePiece);
  document.removeEventListener("pointerup", finishPieceMove);
  document.removeEventListener("pointercancel", cancelPieceMove);
  document.removeEventListener("scroll", refreshDragDropTarget, true);
  window.removeEventListener("resize", refreshDragDropTarget);
  releaseCapturedPointer(drag, cancelPieceMove);
  drag.preview?.remove();
  drag.placeholder?.remove();
  drag.piece.classList.remove("moving");
  if (drag.preview) {
    // Source card styles were never changed by this gesture.
  } else if (!drag.piece.classList.contains("board-piece")) {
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
    .map((element) => element.closest(".dropzone") || (state.puzzleRenderOptions.eventGridMode ? element.closest(".argument-target-node")?.querySelector(".dropzone") : null))
    .find(slot => slot && (!state.puzzleRenderOptions.eventGridMode || els.puzzleBoard.contains(slot) && slot.closest(".grid-event-cluster"))) || null;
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
  scheduleArgumentGraphUpdate();
}

function resetEmptyDropzones() {
  document.querySelectorAll(".dropzone").forEach((slot) => {
    if (slot.closest("[data-native-puzzle]")) return;
    if (!slot.querySelector(".argument-piece") && !slot.dataset.connectedPieceId) slot.textContent = slot.closest(".grid-event-cluster") ? "Drop here" : "";
    slot.classList.remove("piece-over", "needs-selection");
  });
}

function cancelActiveInteractions() {
  if (state.activeDrag?.pending) state.activeDrag.cancel();
  else if (state.activeDrag) cancelPieceMove();
  if (state.activeEventDrag) cancelEventMove();
  if (state.activeConnector) cancelConnectorDrag();
  if (state.activeImageDrag) cancelImageBoxMove();
  if (state.activeBoardPan) cleanupBoardPan(state.activeBoardPan.pointerId);
}

function bindPuzzleViewportControls() {
  const controller = new AbortController();
  const options = { signal: controller.signal };
  els.zoomOutButton.addEventListener("click", () => setPuzzleUserZoom(boardZoomModel().userZoom - BOARD_ZOOM_STEP), options);
  els.zoomInButton.addEventListener("click", () => setPuzzleUserZoom(boardZoomModel().userZoom + BOARD_ZOOM_STEP), options);
  els.resetZoomButton.addEventListener("click", () => setPuzzleUserZoom(0), options);
  els.puzzleZoomSlider.addEventListener("input", () => setPuzzleUserZoom(Number(els.puzzleZoomSlider.value) / 100), options);
  const unbindWheel = bindZoomWheel(els.puzzleBoardViewport, boardZoomModel, setPuzzleUserZoom);
  els.puzzleBoardViewport.addEventListener("pointerdown", startBoardPan, options);
  window.addEventListener("blur", cancelActiveInteractions, options);
  return () => {
    cancelActiveInteractions(); controller.abort(); unbindWheel();
    puzzleBoardResizeObserver?.disconnect();
    window.removeEventListener("resize", schedulePuzzleBoardLayout);
    if (puzzleLayoutFrame !== null) cancelAnimationFrame(puzzleLayoutFrame);
    puzzleLayoutFrame = null;
  };
}

function observePuzzleLayout() {
  if (!puzzleResizeBound) {
    window.addEventListener("resize", schedulePuzzleBoardLayout);
    puzzleResizeBound = true;
  }
  if (!window.ResizeObserver || !els.puzzleBoardViewport) return;
  if (!puzzleBoardResizeObserver) puzzleBoardResizeObserver = new ResizeObserver(schedulePuzzleBoardLayout);
  if (!observedPuzzleViewports.has(els.puzzleBoardViewport)) {
    observedPuzzleViewports.add(els.puzzleBoardViewport);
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
    schedulePuzzleBoardLayout,
    scheduleArgumentGraphUpdate,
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
    cancelActiveInteractions,
    bindPuzzleViewportControls,
    observePuzzleLayout,
  };
}
