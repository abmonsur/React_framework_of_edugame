import { actualZoom, setUserZoom, createFitZoom, userZoomForScale, bindZoomWheel } from "./zoom.js";
import { unionFocusRects, graphFocusAdjustment } from "./geometry.js";

export const SUBMISSION_BOARD_ZOOM_STEP = 0.1;

export function createSubmissionGraph({
  renderGame,
  appendSvgArrowMarker,
  appendSvgLabel,
  clampNumber,
  createSvgElement,
  cssEscape,
  escapeHtml,
  nodeLabel,
  pointInDomRect,
  roleIsTeacher,
  state,
  submissionConnectionAnchorPoint,
  submissionEdgeCurve,
  submissionMidpoint,
  submissionPointOnCubic,
  submissionRectAnchor,
  submissionRectCenter,
}) {
  const SUBMISSION_BOARD_ZOOM_MIN = 0.5;
  const SUBMISSION_BOARD_ZOOM_MAX = 2.4;
  const SUBMISSION_BOARD_BASE_SIDE = 2800;

  let submissionBoardRenderCount = 0;
  // Each submitted board retains its own content-fit baseline and user zoom.
  const allSubmissionZooms = new Map();
  const ALL_SUBMISSION_SCALE_MIN = 0.01;

  function allSubmissionZoom(proposalId) {
    if (!allSubmissionZooms.has(proposalId)) allSubmissionZooms.set(proposalId, { ...createFitZoom(), signature: null, scroll: null });
    return allSubmissionZooms.get(proposalId);
  }

  function bindSubmissionZoomWheel(viewport, wrapper, proposalId) {
    bindZoomWheel(viewport, () => allSubmissionZoom(proposalId), (value, options) => setSubmissionReviewZoom(wrapper, proposalId, value, options));
  }

  function submissionControlZoom(proposalId) {
    return allSubmissionZoom(proposalId)?.userZoom ?? submissionReviewZoom(proposalId);
  }


  let activeSubmissionBoardPan = null;
  const previewStates = new Map();
  const observedContent = new Map();
  const lastPlayerViewport = new Map();
  let deferredPreviewRender = false;
  let zoomInteraction = false;

  const previewObservers = new WeakMap();

  function rememberProposalViewport(wrapper) {
    const viewport = wrapper.querySelector(".mp-submission-board-viewport");
    if (!wrapper.isConnected || !viewport.clientWidth || !viewport.clientHeight) return;
    const zoomKey = wrapper.dataset.submissionZoomKey || wrapper.dataset.proposalId;
    const saved = { left: viewport.scrollLeft, top: viewport.scrollTop,
      zoom: submissionReviewZoom(zoomKey),
      userZoom: submissionControlZoom(zoomKey) };
    previewStates.set(`${wrapper.dataset.previewGameId}|${zoomKey}`, saved);
    if (!wrapper.classList.contains("mp-selected-proposal-review")) {
      lastPlayerViewport.set(`${wrapper.dataset.previewGameId}|${wrapper.dataset.ownerPlayerId}`, saved);
    }
  }

  function preserveProposalViewports() {
    const wrappers = document.querySelectorAll(".mp-submission-board-review[data-preview-game-id]");
    wrappers.forEach(rememberProposalViewport);
    if (activeSubmissionBoardPan || zoomInteraction) {
      deferredPreviewRender = true;
      return true;
    }
    // Retired hidden previews must not retain layout observers after replacement.
    wrappers.forEach(wrapper => previewObservers.get(wrapper)?.disconnect());
    return false;
  }

  function completePreviewInteraction() {
    requestAnimationFrame(() => {
      if (deferredPreviewRender && !activeSubmissionBoardPan && !zoomInteraction) {
        deferredPreviewRender = false;
        renderGame();
      }
    });
  }

  function focusProposalContent(wrapper, proposal, progress) {
    const key = `${state.game.id}|${proposal.playerId}`;
    const ids = new Set((progress?.placedEvents || []).map(item => item.eventId));
    const slots = new Set((progress?.slots || []).map(item => `${item.slotId}|${item.pieceId}|${item.mode}`));
    const previous = observedContent.get(key);
    const events = [...ids].filter(id => !previous?.events.has(id));
    const changedSlots = (progress?.slots || []).filter(item => !previous?.slots.has(`${item.slotId}|${item.pieceId}|${item.mode}`));
    const viewport = wrapper.querySelector(".mp-submission-board-viewport");
    // Hidden previews do not consume observation state or move scroll positions.
    if (!wrapper.isConnected || !viewport.clientWidth || !viewport.clientHeight
      || !viewport.getClientRects().length) return;
    observedContent.set(key, { events: ids, slots });
    if (proposal.playerId === state.user?.id || (!events.length && !changedSlots.length)
      || activeSubmissionBoardPan || zoomInteraction) return;
    const measure = () => {
      const elements = events.map(id => wrapper.querySelector(`.event-graph-cluster[data-event-id="${cssEscape(id)}"] .event-action-node`));
      for (const slot of changedSlots) {
        elements.push(wrapper.querySelector(`[data-submission-slot-id="${cssEscape(slot.slotId)}"]`));
        elements.push(wrapper.querySelector(`.board-piece[data-argument-id="${cssEscape(slot.pieceId)}"]`)
          || wrapper.querySelector(`[data-submission-placed-piece-id="${cssEscape(slot.pieceId)}"]`));
        elements.push(wrapper.querySelector(`.event-graph-cluster[data-event-id="${cssEscape(submittedEventIdForSlotId(slot.slotId))}"] .event-action-node`));
        elements.push(wrapper.querySelector(`path[data-edge-id="${cssEscape(slot.slotId)}"]`));
      }
      return unionFocusRects(elements.filter(Boolean).map(element => element.getBoundingClientRect()));
    };
    const bounds = () => {
      const rect = viewport.getBoundingClientRect();
      return { left: rect.left + viewport.clientLeft, top: rect.top + viewport.clientTop,
        width: viewport.clientWidth, height: viewport.clientHeight };
    };
    const adjustment = graphFocusAdjustment(measure(), bounds(), submissionReviewZoom(proposal.id), SUBMISSION_BOARD_ZOOM_MIN);
    if (!adjustment) return;
    const pan = () => {
      if (!wrapper.isConnected || activeSubmissionBoardPan || zoomInteraction) return;
      const next = graphFocusAdjustment(measure(), bounds(), submissionReviewZoom(proposal.id), SUBMISSION_BOARD_ZOOM_MIN);
      if (next) { viewport.scrollLeft += next.dx; viewport.scrollTop += next.dy; }
    };
    if (adjustment.zoom < submissionReviewZoom(proposal.id)) {
      // Automatic fit uses the calculated scale, rather than manual-control steps.
      setUserZoom(allSubmissionZoom(proposal.id), userZoomForScale(allSubmissionZoom(proposal.id), adjustment.zoom));
      applySubmissionReviewZoom(wrapper, proposal.id);
      requestAnimationFrame(() => requestAnimationFrame(pan));
    } else pan();
  }

  function createSubmittedPuzzleGraph(proposal, { selectedReview = false } = {}) {
    const puzzle = proposal.metadata?.puzzle;
    const proposalId = selectedReview ? `selected-review:${proposal.id || "submission"}` : proposal.id || "submission";
    const inherited = selectedReview ? null : lastPlayerViewport.get(`${state.game.id}|${proposal.playerId}`);
    const savedViewport = previewStates.get(`${state.game.id}|${proposalId}`) || inherited;
    if (savedViewport && state.submissionReviewZooms[proposalId] === undefined) {
      state.submissionReviewZooms[proposalId] = savedViewport.zoom;
    }
    if (!allSubmissionZooms.has(proposalId) && savedViewport) setUserZoom(allSubmissionZoom(proposalId), savedViewport.userZoom ?? 0);
    const renderId = `${proposalId}-${nextSubmissionBoardRenderCount()}`;
    const wrapper = document.createElement("div");
    wrapper.className = "mp-submission-board-review solution-like-board";
    if (selectedReview) wrapper.classList.add("mp-selected-proposal-review");
    wrapper.classList.add(roleIsTeacher() ? "mp-zoom-teacher" : "mp-zoom-student");
    wrapper.dataset.proposalId = proposal.id || "submission";
    wrapper.dataset.submissionZoomKey = proposalId;
    wrapper.dataset.ownerPlayerId = proposal.playerId;
    wrapper.dataset.previewGameId = state.game.id;

    const toolbar = document.createElement("div");
    toolbar.className = "mp-submission-board-toolbar";
    const summary = document.createElement("div");
    summary.className = "mp-submitted-puzzle-summary";

    const filled = Number(puzzle.filledCount || 0);
    const total = Number(puzzle.totalSlots || 0);

    summary.textContent = `${filled} of ${total} slots filled`;

    toolbar.append(
      summary,
      createSubmissionBoardZoomControls(wrapper, proposalId)
    );
    wrapper.append(toolbar);

    const viewport = document.createElement("div");
    viewport.className = "mp-submission-board-viewport";
    viewport.addEventListener("scroll", () => rememberProposalViewport(wrapper));
    viewport.addEventListener("pointerdown", (event) => startSubmissionBoardPan(event, viewport));
    viewport.addEventListener("click", suppressSubmissionBoardClick, true);
    bindZoomWheel(viewport, () => allSubmissionZoom(proposalId), (value, options) => {
      setSubmissionReviewZoom(wrapper, proposalId, value, options);
    });
    const stage = document.createElement("div");
    stage.className = "mp-submission-board-stage";

    const graph = document.createElement("div");
    graph.className = "argument-graph story-argument-graph solution-argument-graph mp-submission-argument-graph";
    graph.dataset.proposalId = proposal.id || "submission";
    if (selectedReview) graph.dataset.selectedReview = "true";
    graph.style.setProperty("--submission-board-zoom", String(submissionReviewZoom(proposalId)));

    const edgeSpecs = [];
    const pieceLayer = document.createElement("div");
    pieceLayer.className = "argument-piece-layer";
    const progress = submittedPuzzleProgress(proposal);

    if (progress && (progress.placedEvents.length || progress.loosePieces.length || progress.slots.length)) {
      graph.classList.add("mp-submission-exact-board");
      renderSubmittedPuzzleProgress(puzzle, progress, graph, pieceLayer, edgeSpecs);
    } else {
      const clusterGrid = document.createElement("div");
      clusterGrid.className = "story-event-grid";
      [...puzzle.events]
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
        .forEach((event) => {
          clusterGrid.append(createSubmittedPuzzleCluster(event, graph, edgeSpecs));
        });
      graph.append(clusterGrid, pieceLayer);
    }

    graph.insertBefore(createSubmittedPuzzleEdges(renderId, edgeSpecs), graph.firstChild);
    stage.append(graph);
    viewport.append(stage);
    wrapper.append(viewport);
    let zoomPointerListeners = null;
    const finishZoom = () => {
      zoomPointerListeners?.abort();
      zoomInteraction = false;
      completePreviewInteraction();
    };
    wrapper.addEventListener("pointerdown", event => {
      if (event.target.matches('input[type="range"]')) {
        zoomInteraction = true;
        zoomPointerListeners?.abort();
        zoomPointerListeners = new AbortController();
        document.addEventListener("pointerup", finishZoom, { once: true, signal: zoomPointerListeners.signal });
        document.addEventListener("pointercancel", finishZoom, { once: true, signal: zoomPointerListeners.signal });
      }
    });
    wrapper.addEventListener("keydown", event => {
      if (event.target.matches('input[type="range"]')) zoomInteraction = true;
    });
    wrapper.addEventListener("keyup", finishZoom);
    wrapper.addEventListener("focusout", finishZoom);
    let initialized = false;
    const finishLayout = () => {
      if (initialized || !wrapper.isConnected || !viewport.clientWidth || !viewport.clientHeight) return;
      initialized = true;
      previewObservers.get(wrapper)?.disconnect();
      syncSubmittedPuzzleBoardStage(wrapper);
      updateSubmittedPuzzleEdges(graph);
      if (savedViewport && !activeSubmissionBoardPan && !zoomInteraction) {
        viewport.scrollLeft = savedViewport.left;
        viewport.scrollTop = savedViewport.top;
      }
      if (!selectedReview) focusProposalContent(wrapper, proposal, progress);
    };
    const observer = new ResizeObserver(() => {
      if (!initialized && wrapper.isConnected && viewport.clientWidth && viewport.clientHeight) {
        applySubmissionReviewZoom(wrapper, proposalId);
        requestAnimationFrame(finishLayout);
      }
    });
    previewObservers.set(wrapper, observer);
    observer.observe(viewport);
    requestAnimationFrame(() => {
      if (!wrapper.isConnected) return;
      applySubmissionReviewZoom(wrapper, proposalId);
      if (savedViewport && viewport.clientWidth && !activeSubmissionBoardPan && !zoomInteraction) {
        viewport.scrollLeft = savedViewport.left;
        viewport.scrollTop = savedViewport.top;
      }
      updateSubmittedPuzzleEdges(graph);
      requestAnimationFrame(finishLayout);
    });
    return wrapper;
  }

 function createSubmissionBoardZoomControls(wrapper, proposalId) {
  const controls = document.createElement("div");
  controls.className =
    "board-zoom-controls mp-submission-board-zoom-controls mp-graph-zoom-toolbar";

  controls.setAttribute(
    "aria-label",
    "Submitted puzzle board zoom controls"
  );

  const zoomOut = document.createElement("button");
  zoomOut.type = "button";
  zoomOut.className = "mp-graph-zoom-button";
  zoomOut.textContent = "−";
  zoomOut.title = "Zoom out";
  zoomOut.setAttribute("aria-label", "Zoom out submitted puzzle board");

  zoomOut.addEventListener("click", () => {
    setSubmissionReviewZoom(
      wrapper,
      proposalId,
      submissionControlZoom(proposalId) - SUBMISSION_BOARD_ZOOM_STEP
    );
  });

  const slider = document.createElement("input");
  slider.type = "range";
  slider.className = "mp-graph-zoom-slider";
  slider.min = allSubmissionZoom(proposalId) ? "0" : String(Math.round(SUBMISSION_BOARD_ZOOM_MIN * 100));
  slider.max = allSubmissionZoom(proposalId) ? "100" : String(Math.round(SUBMISSION_BOARD_ZOOM_MAX * 100));
  slider.step = "10";
  slider.value = String(Math.round(submissionControlZoom(proposalId) * 100));
  slider.setAttribute("aria-label", "Submitted puzzle board zoom");

  slider.addEventListener("input", () => {
    setSubmissionReviewZoom(
      wrapper,
      proposalId,
      Number(slider.value) / 100
    );
  });

  const zoomIn = document.createElement("button");
  zoomIn.type = "button";
  zoomIn.className = "mp-graph-zoom-button";
  zoomIn.textContent = "+";
  zoomIn.title = "Zoom in";
  zoomIn.setAttribute("aria-label", "Zoom in submitted puzzle board");

  zoomIn.addEventListener("click", () => {
    setSubmissionReviewZoom(
      wrapper,
      proposalId,
      submissionControlZoom(proposalId) + SUBMISSION_BOARD_ZOOM_STEP
    );
  });

  const value = document.createElement("span");
  value.className = "zoom-value mp-graph-zoom-label";
  value.textContent =
    `${Math.round(submissionControlZoom(proposalId) * 100)}%`;

  controls.append(zoomOut, slider, zoomIn, value);
  return controls;
}

  function submissionReviewZoom(proposalId) {
    const comparison = allSubmissionZoom(proposalId);
    if (comparison) return actualZoom(comparison);
    return clampNumber(
      Number(state.submissionReviewZooms[proposalId] || 1) || 1,
      SUBMISSION_BOARD_ZOOM_MIN,
      SUBMISSION_BOARD_ZOOM_MAX,
    );
  }

  function setSubmissionReviewZoom(wrapper, proposalId, value, options = {}) {
    const viewport = wrapper.querySelector(".mp-submission-board-viewport");
    const focalPoint = submissionReviewFocalPoint(viewport, submissionReviewZoom(proposalId), options);
    const comparison = allSubmissionZoom(proposalId);
    if (comparison) setUserZoom(comparison, value);
    else state.submissionReviewZooms[proposalId] = Math.round(clampNumber(
      Number(value) || 1,
      SUBMISSION_BOARD_ZOOM_MIN,
      SUBMISSION_BOARD_ZOOM_MAX,
    ) * 100) / 100;
    applySubmissionReviewZoom(wrapper, proposalId, focalPoint);
  }

  function applySubmissionReviewZoom(wrapper, proposalId, focalPoint = null) {
    const graph = wrapper.querySelector(".mp-submission-argument-graph");
    if (!graph) return;
    const zoom = submissionReviewZoom(proposalId);
    graph.style.setProperty("--submission-board-zoom", String(zoom));
    graph.dataset.submissionBoardZoom = String(zoom);
    syncSubmittedPuzzleBoardStage(wrapper);
    updateSubmissionBoardZoomControls(wrapper, proposalId);
    if (focalPoint) restoreSubmissionReviewFocalPoint(wrapper.querySelector(".mp-submission-board-viewport"), zoom, focalPoint);
    requestAnimationFrame(() => {
      syncSubmittedPuzzleBoardStage(wrapper);
      updateSubmittedPuzzleEdges(graph);
      fitAllSubmissionBoard(wrapper, proposalId);
      if (focalPoint) restoreSubmissionReviewFocalPoint(wrapper.querySelector(".mp-submission-board-viewport"), allSubmissionZoom(proposalId) ? submissionReviewZoom(proposalId) : zoom, focalPoint);
    });
  }

  function fitAllSubmissionBoard(wrapper, proposalId) {
    const comparison = allSubmissionZoom(proposalId);
    if (!comparison || !wrapper.isConnected) return;
    const graph = wrapper.querySelector(".mp-submission-argument-graph");
    const viewport = wrapper.querySelector(".mp-submission-board-viewport");
    if (!viewport?.clientWidth || !viewport.clientHeight) return;
    const signature = JSON.stringify([...graph.querySelectorAll(".event-graph-cluster")].map(cluster => cluster.dataset.eventId));
    const firstLayout = !wrapper.dataset.comparisonZoomInitialized;
    if (comparison.signature === null) {
      const graphRect = graph.getBoundingClientRect(), zoom = submissionReviewZoom(proposalId);
      const selectedReview = wrapper.classList.contains("mp-selected-proposal-review");
      const rects = [...(selectedReview
        ? [graph.querySelector(".event-graph-cluster")].filter(Boolean)
        : graph.querySelectorAll(".event-action-node, .argument-branch > .argument-node, .argument-edge-label"))]
        .map(element => relativeSubmissionRect(element, graphRect, zoom));
      if (!rects.length) return;
      const left = Math.min(...rects.map(rect => rect.left));
      const top = Math.min(...rects.map(rect => rect.top));
      const right = Math.max(...rects.map(rect => rect.left + rect.width));
      const bottom = Math.max(...rects.map(rect => rect.top + rect.height));
      comparison.fitScale = Math.max(ALL_SUBMISSION_SCALE_MIN, Math.min(1,
        (viewport.clientWidth - 64) / Math.max(1, right - left),
        selectedReview ? 1 : (viewport.clientHeight - 64) / Math.max(1, bottom - top)));
      comparison.signature = signature;
      const actual = submissionReviewZoom(proposalId);
      graph.style.setProperty("--submission-board-zoom", String(actual));
      graph.dataset.submissionBoardZoom = String(actual);
      syncSubmittedPuzzleBoardStage(wrapper);
      updateSubmittedPuzzleEdges(graph);
      viewport.scrollLeft = Math.max(0, (left + right) / 2 * actual - viewport.clientWidth / 2);
      viewport.scrollTop = selectedReview ? 0 : Math.max(0, (top + bottom) / 2 * actual - viewport.clientHeight / 2);
      comparison.scroll = { left: viewport.scrollLeft, top: viewport.scrollTop };
    } else if (firstLayout && comparison.scroll) {
      viewport.scrollLeft = comparison.scroll.left;
      viewport.scrollTop = comparison.scroll.top;
    }
    if (firstLayout) {
      wrapper.dataset.comparisonZoomInitialized = "true";
      viewport.addEventListener("scroll", () => {
        if (wrapper.isConnected) comparison.scroll = { left: viewport.scrollLeft, top: viewport.scrollTop };
      });
    }
    updateSubmissionBoardZoomControls(wrapper, proposalId);
  }

  function updateSubmissionBoardZoomControls(wrapper, proposalId) {
    const zoom = submissionControlZoom(proposalId);
    const comparison = allSubmissionZoom(proposalId);
    if (comparison) {
      wrapper.dataset.fitScale = String(comparison.fitScale);
      wrapper.dataset.maxScale = String(comparison.maxScale);
      wrapper.dataset.userZoom = String(comparison.userZoom);
    }
    const zoomPercent = Math.round(zoom * 100);
    const controls = wrapper.querySelector(".mp-submission-board-zoom-controls");
    const buttons = controls?.querySelectorAll("button") || [];
    const slider = controls?.querySelector("input[type='range']");
    const value = controls?.querySelector(".zoom-value");
    if (buttons[0]) buttons[0].disabled = zoom <= (comparison ? 0 : SUBMISSION_BOARD_ZOOM_MIN);
    if (buttons[1]) buttons[1].disabled = zoom >= (comparison ? 1 : SUBMISSION_BOARD_ZOOM_MAX);
    if (slider) slider.value = String(zoomPercent);
    if (value) value.textContent = `${zoomPercent}%`;
  }

  function syncSubmittedPuzzleBoardStage(wrapper) {
    const viewport = wrapper.querySelector(".mp-submission-board-viewport");
    const stage = wrapper.querySelector(".mp-submission-board-stage");
    const graph = wrapper.querySelector(".mp-submission-argument-graph");
    if (!viewport || !stage || !graph) return;

    const proposalId = wrapper.dataset.submissionZoomKey || wrapper.dataset.proposalId || "submission";
    const zoom = submissionReviewZoom(proposalId);
    const selectedReview = wrapper.classList.contains("mp-selected-proposal-review");
    const minWidth = selectedReview ? 956 : Math.max(SUBMISSION_BOARD_BASE_SIDE, viewport.clientWidth / zoom);
    const minHeight = selectedReview ? 1 : Math.max(SUBMISSION_BOARD_BASE_SIDE, viewport.clientHeight / zoom);

    graph.style.width = `${minWidth}px`;
    graph.style.minWidth = `${minWidth}px`;
    graph.style.height = selectedReview ? "auto" : `${minHeight}px`;
    graph.style.minHeight = `${minHeight}px`;

    if (selectedReview) {
      const svg = graph.querySelector(".argument-edges");
      if (svg) { svg.style.width = "0px"; svg.style.height = "0px"; }
    }
    const bounds = submittedPuzzleContentBounds(graph, minWidth, minHeight);
    graph.style.width = `${bounds.width}px`;
    graph.style.minWidth = `${bounds.width}px`;
    graph.style.height = `${bounds.height}px`;
    graph.style.minHeight = `${bounds.height}px`;
    stage.style.width = `${Math.ceil(bounds.width * zoom)}px`;
    stage.style.height = `${Math.ceil(bounds.height * zoom)}px`;
  }

  function submittedPuzzleContentBounds(graph, minWidth, minHeight) {
    const bounds = {
      width: Math.max(minWidth, graph.scrollWidth, graph.offsetWidth),
      height: Math.max(minHeight, graph.scrollHeight, graph.offsetHeight),
    };
    graph.querySelectorAll(".mp-submission-board-cluster, .mp-submission-loose-piece").forEach((element) => {
      bounds.width = Math.max(bounds.width, element.offsetLeft + element.offsetWidth + 48);
      bounds.height = Math.max(bounds.height, element.offsetTop + element.offsetHeight + 48);
    });
    return bounds;
  }

  function submissionReviewFocalPoint(viewport, zoom, options = {}) {
    if (!viewport) return null;
    const rect = viewport.getBoundingClientRect();
    const hasClientPoint = Number.isFinite(options.clientX)
      && Number.isFinite(options.clientY)
      && pointInDomRect(options.clientX, options.clientY, rect);
    const offsetX = hasClientPoint ? options.clientX - rect.left : viewport.clientWidth / 2;
    const offsetY = hasClientPoint ? options.clientY - rect.top : viewport.clientHeight / 2;
    return {
      boardX: (viewport.scrollLeft + offsetX) / zoom,
      boardY: (viewport.scrollTop + offsetY) / zoom,
      offsetX,
      offsetY,
    };
  }

  function restoreSubmissionReviewFocalPoint(viewport, zoom, focalPoint) {
    if (!viewport || !focalPoint) return;
    viewport.scrollLeft = Math.max(0, (focalPoint.boardX * zoom) - focalPoint.offsetX);
    viewport.scrollTop = Math.max(0, (focalPoint.boardY * zoom) - focalPoint.offsetY);
  }

  function startSubmissionBoardPan(event, viewport) {
    if (event.button !== undefined && event.button !== 0) return;
    if (!isSubmissionBoardPanStartTarget(event.target, viewport)) return;

    event.preventDefault();
    viewport.setPointerCapture?.(event.pointerId);
    activeSubmissionBoardPan = {
      viewport,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: viewport.scrollLeft,
      startScrollTop: viewport.scrollTop,
      moved: false,
    };

    document.body.classList.add("board-panning");
    viewport.classList.add("panning");
    viewport.addEventListener("pointermove", moveSubmissionBoardPan);
    viewport.addEventListener("pointerup", finishSubmissionBoardPan, { once: true });
    viewport.addEventListener("pointercancel", cancelSubmissionBoardPan, { once: true });
  }

  function moveSubmissionBoardPan(event) {
    const pan = activeSubmissionBoardPan;
    if (!pan || event.pointerId !== pan.pointerId) return;

    const deltaX = event.clientX - pan.startX;
    const deltaY = event.clientY - pan.startY;
    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) pan.moved = true;
    pan.viewport.scrollLeft = pan.startScrollLeft - deltaX;
    pan.viewport.scrollTop = pan.startScrollTop - deltaY;
  }

  function finishSubmissionBoardPan(event) {
    if (!activeSubmissionBoardPan || event.pointerId !== activeSubmissionBoardPan.pointerId) return;
    cleanupSubmissionBoardPan(event.pointerId);
  }

  function cancelSubmissionBoardPan(event) {
    if (!activeSubmissionBoardPan || event.pointerId !== activeSubmissionBoardPan.pointerId) return;
    cleanupSubmissionBoardPan(event.pointerId);
  }

  function cleanupSubmissionBoardPan(pointerId) {
    const pan = activeSubmissionBoardPan;
    if (!pan) return;
    pan.viewport.removeEventListener("pointermove", moveSubmissionBoardPan);
    pan.viewport.removeEventListener("pointerup", finishSubmissionBoardPan);
    pan.viewport.removeEventListener("pointercancel", cancelSubmissionBoardPan);
    try {
      pan.viewport.releasePointerCapture?.(pointerId);
    } catch {
      // Pointer capture can already be released by browser cancellation.
    }
    if (pan.moved) {
      pan.viewport.dataset.suppressClick = "true";
      window.setTimeout(() => {
        if (pan.viewport.dataset.suppressClick === "true") delete pan.viewport.dataset.suppressClick;
      }, 100);
    }
    pan.viewport.classList.remove("panning");
    document.body.classList.remove("board-panning");
    activeSubmissionBoardPan = null;
    completePreviewInteraction();
  }

  function suppressSubmissionBoardClick(event) {
    const viewport = event.currentTarget;
    if (!(viewport instanceof HTMLElement) || viewport.dataset.suppressClick !== "true") return;
    delete viewport.dataset.suppressClick;
    event.preventDefault();
    event.stopPropagation();
  }

  function isSubmissionBoardPanStartTarget(target, viewport) {
    if (!(target instanceof Element) || !viewport.contains(target)) return false;
    return !target.closest("a, button, input, select, textarea");
  }

  function submittedPuzzleProgress(proposal) {
    const progress = proposal.metadata?.puzzleProgress || proposal.metadata?.puzzle?.progress;
    if (!progress || typeof progress !== "object") return null;
    const loosePieces = (Array.isArray(progress.loosePieces) ? progress.loosePieces : [])
      .map((piece) => ({
        pieceId: String(piece.pieceId || piece.argumentId || "").trim(),
        left: String(piece.left || "").trim(),
        top: String(piece.top || "").trim(),
      }))
      .filter((piece) => piece.pieceId);
    const loosePieceIds = new Set(loosePieces.map((piece) => piece.pieceId));
    const placedPieceIds = new Set();
    return {
      version: Number(progress.version) || 1,
      placedEvents: (Array.isArray(progress.placedEvents) ? progress.placedEvents : [])
        .map((event) => ({
          eventId: String(event.eventId || "").trim(),
          left: String(event.left || "").trim(),
          top: String(event.top || "").trim(),
        }))
        .filter((event) => event.eventId),
      slots: (Array.isArray(progress.slots) ? progress.slots : [])
        .map((slot) => {
          const slotId = String(slot.slotId || "").trim();
          const pieceId = String(slot.pieceId || slot.placedArgumentId || "").trim();
          const explicitMode = String(slot.mode || slot.placement || "").trim();
          let mode = explicitMode === "connected" || explicitMode === "placed" ? explicitMode : "";
          if (!mode && loosePieceIds.has(pieceId)) mode = "connected";
          if (!mode && placedPieceIds.has(pieceId)) mode = "connected";
          if (!mode) mode = "placed";
          if (mode === "placed") placedPieceIds.add(pieceId);
          return { slotId, pieceId, mode };
        })
        .filter((slot) => slot.slotId && slot.pieceId),
      loosePieces,
    };
  }

  function renderSubmittedPuzzleProgress(puzzle, progress, graph, pieceLayer, edgeSpecs) {
    const eventsById = new Map((puzzle.events || []).map((event) => [String(event.id || ""), event]));
    const slotProgressById = new Map(progress.slots.map((slot) => [slot.slotId, slot]));
    const loosePieceById = new Map(progress.loosePieces.map((piece) => [piece.pieceId, piece]));
    const pieceInfoById = submittedPieceInfoById(puzzle, progress);
    const renderedEventIds = new Set();
    const selectedReview = graph.closest(".mp-selected-proposal-review") || graph.dataset.selectedReview === "true";
    const sequence = document.createElement("div");
    sequence.className = "story-event-grid";
    if (selectedReview) graph.append(sequence);

    const appendEvent = (eventId, position = {}, index = renderedEventIds.size) => {
      if (!eventId || renderedEventIds.has(eventId)) return;
      const event = eventsById.get(eventId) || submittedFallbackEvent(eventId, index);
      const cluster = createSubmittedPuzzleCluster(event, graph, edgeSpecs, {
        loosePieceIds: new Set(loosePieceById.keys()),
        selectedReview,
        pieceInfoById,
        slotProgressById,
      });
      const fallback = defaultSubmittedEventPosition(index);
      cluster.classList.add("board-event-cluster");
      cluster.style.left = submittedPositionValue(position.left, fallback.left);
      cluster.style.top = submittedPositionValue(position.top, fallback.top);
      if (selectedReview) {
        cluster.style.removeProperty("left");
        cluster.style.removeProperty("top");
        sequence.append(cluster);
      } else graph.append(cluster);
      renderedEventIds.add(eventId);
    };

    progress.placedEvents.forEach((event, index) => appendEvent(event.eventId, event, index));
    progress.slots.forEach((slot) => appendEvent(submittedEventIdForSlotId(slot.slotId)));
    progress.loosePieces.forEach((piece) => {
      if (selectedReview && progress.slots.some(slot => slot.pieceId === piece.pieceId)) return;
      const node = createSubmittedLoosePiece(piece, pieceInfoById.get(piece.pieceId));
      if (node) pieceLayer.append(node);
    });
    graph.append(pieceLayer);
  }

  function submittedPieceInfoById(puzzle, progress) {
    const infos = new Map();
    const add = (pieceId, input = {}) => {
      const id = String(pieceId || input.pieceId || input.argumentId || "").trim();
      if (!id || infos.has(id)) return;
      infos.set(id, {
        role: String(input.role || input.placedRole || "").trim(),
        label: String(input.label || input.placedLabel || "").trim(),
        value: String(input.value || input.placedValue || id).trim(),
        graphNode: input.graphNode !== false,
      });
    };

    (puzzle.events || []).forEach((event) => {
      (event.slots || []).forEach((slot) => {
        add(slot.placedArgumentId, {
          role: slot.placedRole,
          label: slot.placedLabel || slot.label,
          value: slot.placedValue,
          graphNode: slot.graphNode,
        });
      });
    });
    (puzzle.unplacedPieces || []).forEach((piece) => {
      add(piece.argumentId || piece.pieceId, {
        role: piece.role,
        label: piece.label,
        value: piece.value,
        graphNode: piece.graphNode,
      });
    });
    progress.loosePieces.forEach((piece) => add(piece.pieceId, { value: piece.pieceId }));
    return infos;
  }

  function submittedFallbackEvent(eventId, index) {
    return {
      id: eventId,
      order: index,
      trigger: eventId,
      sceneLabel: `Event ${index + 1}`,
      slots: [],
    };
  }

  function submittedEventIdForSlotId(slotId) {
    const id = String(slotId || "").trim();
    const divider = id.lastIndexOf(":");
    return divider > 0 ? id.slice(0, divider) : "";
  }

  function defaultSubmittedEventPosition(index) {
    const column = index % 2;
    const row = Math.floor(index / 2);
    return {
      left: `${32 + column * 480}px`,
      top: `${32 + row * 360}px`,
    };
  }

  function submittedPositionValue(value, fallback) {
    const text = String(value || "").trim();
    return /^-?\d+(?:\.\d+)?(?:px|%)$/.test(text) ? text : fallback;
  }

  function createSubmittedLoosePiece(piece, info = {}) {
    const pieceId = String(piece.pieceId || piece.argumentId || "").trim();
    if (!pieceId) return null;
    const node = document.createElement("div");
    node.className = `argument-piece argument-node board-piece mp-submission-loose-piece ${info.graphNode === false ? "nongraph" : ""}`;
    node.dataset.argumentId = pieceId;
    node.dataset.submissionPieceId = pieceId;
    node.style.left = submittedPositionValue(piece.left, "8%");
    node.style.top = submittedPositionValue(piece.top, "70%");

    const role = document.createElement("span");
    role.className = "argument-node-role";
    role.textContent = submittedRoleLabel(info.label || info.role || "Piece");
    const value = document.createElement("strong");
    value.textContent = info.value || pieceId;
    node.append(role, value);
    return node;
  }

  function submittedRoleLabel(value) {
    return {
      agent: "Agent",
      patient: "Patient",
      location: "Where",
      time: "When",
    }[value] || value || "Piece";
  }

  function submittedSlotState(slot, options = {}) {
    if (!options.slotProgressById) return slot;
    const progressSlot = options.slotProgressById.get(slot.slotId);
    if (!progressSlot) {
      return {
        ...slot,
        filled: false,
        placedArgumentId: "",
        placedRole: "",
        placedValue: "",
        graphNode: true,
      };
    }

    const pieceInfo = options.pieceInfoById?.get(progressSlot.pieceId) || {};
    return {
      ...slot,
      filled: true,
      placedArgumentId: progressSlot.pieceId,
      placedRole: pieceInfo.role || slot.placedRole || "",
      placedValue: pieceInfo.value || slot.placedValue || progressSlot.pieceId,
      graphNode: pieceInfo.graphNode !== false,
      connectedPieceId: progressSlot.mode === "connected" || options.loosePieceIds?.has(progressSlot.pieceId)
        ? progressSlot.pieceId
        : "",
    };
  }

  function createSubmittedPuzzleCluster(event, graph, edgeSpecs, options = {}) {
    const cluster = document.createElement("div");
    cluster.className = "event-graph-cluster mp-submission-board-cluster";
    cluster.dataset.eventId = event.id || "";

    const scene = sceneForSubmittedEvent(event);
    const sceneArt = document.createElement("div");
    sceneArt.className = "event-action-art";
    const imageSrc = scene?.image_data_url || scene?.image_url || "";
    if (imageSrc) {
      const img = document.createElement("img");
      img.alt = scene.title || event.sceneLabel || "Scene";
      img.src = imageSrc;
      img.addEventListener("load", () => {
        const wrapper = graph.closest(".mp-submission-board-review");
        if (wrapper) syncSubmittedPuzzleBoardStage(wrapper);
        updateSubmittedPuzzleEdges(graph);
      }, { once: true });
      sceneArt.append(img);
    } else {
      const placeholder = document.createElement("span");
      placeholder.textContent = event.sceneLabel || scene?.title || "Scene";
      sceneArt.append(placeholder);
    }

    const actionNode = document.createElement("div");
    actionNode.className = "argument-node action-node event-action-node";
    actionNode.innerHTML = `
      <span class="piece-number">${escapeHtml(event.sceneLabel || "Scene")} / Event ${Number(event.order || 0) + 1}</span>
      <span class="argument-node-role">Action</span>
      <strong>${escapeHtml(event.trigger || "Action")}</strong>
    `;
    actionNode.prepend(sceneArt);
    cluster.append(actionNode);

    sortedSubmissionSlots(event.slots || []).forEach((slot, index) => {
      const slotState = submittedSlotState(slot, options);
      // The review sequence presents each submitted connection at its semantic
      // endpoint, including legacy loose-piece connections, without editing data.
      if (options.selectedReview) slotState.connectedPieceId = "";
      const edgeId = submittedSlotEdgeId(event, slot, index);
      edgeSpecs.push({
        id: edgeId,
        role: slotState.role || "",
      });

      const branch = document.createElement("div");
      branch.className = `argument-branch ${slotState.role || "argument"}-branch`;

      const edgeLabel = document.createElement("span");
      edgeLabel.className = `argument-edge-label ${slotState.role || "argument"}-edge-label`;
      edgeLabel.dataset.edgeId = edgeId;
      edgeLabel.dataset.eventId = event.id || "";
      edgeLabel.textContent = slotState.relation || slotState.label || slotState.role || "relates to";

      const node = document.createElement("div");
      node.className = slotState.filled && !slotState.connectedPieceId
        ? `argument-node solution-argument-node ${slotState.role || "argument"}-node ${slotState.graphNode ? "" : "nongraph-filled"}`
        : `argument-node argument-target-node ${slotState.role || "argument"}-node`;
      node.dataset.submissionSlotId = edgeId;
      node.dataset.argumentId = edgeId;
      if (slotState.connectedPieceId) node.dataset.submissionConnectedPieceId = slotState.connectedPieceId;
      if (slotState.placedArgumentId && !slotState.connectedPieceId) {
        node.dataset.submissionPlacedPieceId = slotState.placedArgumentId;
      }
      node.append(createSubmittedPuzzleSlot(slotState));

      branch.append(node);
      cluster.append(branch);
      graph.append(edgeLabel);
    });

    return cluster;
  }

  function createSubmittedPuzzleSlot(slot) {
    if (slot.connectedPieceId) {
      const dropzone = document.createElement("div");
      dropzone.className = "dropzone argument-dropzone connected";
      return dropzone;
    }

    if (!slot.filled) {
      const dropzone = document.createElement("div");
      dropzone.className = "dropzone argument-dropzone empty";
      const empty = document.createElement("span");
      empty.className = "mp-submission-empty-label";
      empty.textContent = "Empty";
      dropzone.append(empty);
      return dropzone;
    }

    const fragment = document.createDocumentFragment();
    const role = document.createElement("span");
    role.className = "argument-node-role";
    role.textContent = slot.placedRole || slot.role || "Piece";
    const value = createPuzzlePieceValue(slot.placedValue || "Piece");
    fragment.append(role, value);
    return fragment;
  }

  function createPuzzlePieceValue(rawValue) {
    const value = document.createElement("strong");
    const text = String(rawValue || "").trim();
    if (text === "Not specified") {
      value.className = "not-specified-value";
      value.setAttribute("aria-label", "Not specified");
      value.title = "Not specified";
      const icon = document.createElement("span");
      icon.className = "not-specified-icon";
      icon.setAttribute("aria-hidden", "true");
      value.append(icon);
    } else {
      value.textContent = rawValue || "";
    }
    return value;
  }

  function createSubmittedPuzzleEdges(renderId, edgeSpecs) {
    const svg = createSvgElement("svg", {
      class: "argument-edges",
      "aria-hidden": "true",
    });

    const defs = createSvgElement("defs");

    const baseId = `submitted-arrow-${String(renderId || "proposal")
      .replace(/[^a-zA-Z0-9_-]/g, "")}`;

    const defaultColor = "#617189";

    edgeSpecs.forEach((edge, index) => {
      const contributors = edge.contributors;
      // Contributor selection/order belongs to the caller. Individual previews
      // retain their original single-path rendering when no model is supplied.
      const lanes = contributors?.length ? contributors : [null];
      lanes.forEach((contributor, laneIndex) => {
        const color = contributor?.color || edge.colors?.[0] || defaultColor;
        const markerId = contributors?.length ? `${baseId}-${index}-${laneIndex}` : `${baseId}-${index}`;
        appendSvgArrowMarker(defs, markerId, color);
        const path = createSvgElement("path", {
          class: `argument-edge-line ${edge.role}-edge-line`,
          "data-edge-id": edge.id,
          "data-edge-role": edge.role,
          "marker-end": `url(#${markerId})`,
          style: `stroke:${color};stroke-width:3px;fill:none;`,
        });
        if (contributor) {
          const label = `${contributor.label} — ${edge.label || edge.role}${edge.targetValue ? ` — ${edge.targetValue}` : ""}`;
          path.dataset.contributorId = contributor.playerId || contributor.id;
          if (edge.targetPieceId) path.dataset.targetPieceId = edge.targetPieceId;
          if (edge.placementTarget) path.dataset.placementTarget = edge.placementTarget;
          if (edge.groupKey) path.dataset.relationshipGroup = edge.groupKey;
          path.dataset.laneIndex = laneIndex;
          path.dataset.laneCount = lanes.length;
          path.setAttribute("role", "img");
          path.setAttribute("aria-label", label);
          const title = createSvgElement("title");
          title.textContent = label;
          path.append(title);
          svg.removeAttribute("aria-hidden");
          svg.setAttribute("role", "img");
          svg.setAttribute("aria-label", "Submitted connections by player");
        }
        if (edge.curve) updateContributorPath(path, edge.curve);
        svg.append(path);
      });
    });

    svg.prepend(defs);
    return svg;
  }

  function updateContributorPath(path, { start, end, controlOne, controlTwo }) {
    const count = Number(path.dataset.laneCount) || 1;
    const index = Number(path.dataset.laneIndex) || 0;
    const offset = (index - (count - 1) / 2) * 8;
    const dx = end.x - start.x, dy = end.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    // Fixed endpoints keep every arrow attached. Symmetric normal offsets of
    // both controls separate the curves without translating node anchors.
    const normalX = -dy / length, normalY = dx / length;
    path.setAttribute("d", `M ${start.x} ${start.y} C ${controlOne.x + normalX * offset} ${controlOne.y + normalY * offset}, ${controlTwo.x + normalX * offset} ${controlTwo.y + normalY * offset}, ${end.x} ${end.y}`);
  }

  function sortedSubmissionSlots(slots) {
    const order = new Map(["agent", "location", "patient", "time"].map((role, index) => [role, index]));
    return slots.slice().sort((left, right) => (
      (order.get(left.role) ?? 99) - (order.get(right.role) ?? 99)
    ));
  }

  function submittedSlotEdgeId(event, slot, index) {
    return `${event.id || "event"}:${slot.slotId || slot.role || "slot"}:${index}`;
  }

  function sceneForSubmittedEvent(event) {
    if (!event) return null;

    const puzzle = state.game?.puzzleData;
    const scenes = puzzle?.scenes || [];

    const sceneNumber = Number(
      String(event.sceneLabel || "").match(/\d+/)?.[0]
    );

    if (!Number.isInteger(sceneNumber) || sceneNumber < 1) return null;

    const sceneIndex = sceneNumber - 1;

    return scenes.find(scene =>
      Number(scene.order) === sceneIndex
    ) || scenes[sceneIndex] || null;
  }

  function updateSubmittedPuzzleEdges(graph) {
    const svg = graph.querySelector(".argument-edges, .mp-submission-contributor-edges");
    if (!svg) return;

    const graphRect = graph.getBoundingClientRect();
    const zoom = submissionGraphZoom(graph);
    const bounds = submittedPuzzleContentBounds(
      graph,
      Math.max(graph.scrollWidth, graph.offsetWidth, graphRect.width / zoom),
      Math.max(graph.scrollHeight, graph.offsetHeight, graphRect.height / zoom),
    );
    const width = Math.ceil(bounds.width);
    const height = Math.ceil(bounds.height);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.style.width = `${width}px`;
    svg.style.height = `${height}px`;

    graph.querySelectorAll(".event-graph-cluster .argument-branch > .argument-node[data-submission-slot-id]").forEach((target) => {
      const cluster = target.closest(".event-graph-cluster");
      const action = cluster?.querySelector(".action-node");
      const edgeId = target.dataset.submissionSlotId;
      const path = svg.querySelector(`[data-edge-id="${cssEscape(edgeId)}"]`);
      const label = graph.querySelector(`.argument-edge-label[data-edge-id="${cssEscape(edgeId)}"]`);
      if (!action || !path || !label) return;

      const role = path.getAttribute("data-edge-role") || "";
      const sourceRect = relativeSubmissionRect(action, graphRect, zoom);
      const connectedPiece = submittedConnectedPieceForTarget(graph, target);
      const targetRect = connectedPiece
        ? submissionConnectedPieceAnchorRect(graph, target, connectedPiece, graphRect, zoom)
        : relativeSubmissionRect(target.querySelector(".argument-piece") || target, graphRect, zoom);
      const sourceCenter = submissionRectCenter(sourceRect);
      const targetCenter = submissionRectCenter(targetRect);
      const start = submissionRectAnchor(sourceRect, targetCenter, 8);
      const end = submissionRectAnchor(targetRect, sourceCenter, 8);
      const curve = submissionEdgeCurve(start, end, role);
      const labelPoint = graph.classList.contains("mp-all-submissions-puzzle-graph")
        ? submissionMidpoint(sourceCenter, targetCenter)
        : submissionPointOnCubic(start, curve.controlOne, curve.controlTwo, end, 0.5);

      svg.querySelectorAll(`[data-edge-id="${cssEscape(edgeId)}"]`).forEach(lane => {
        const piece = lane.dataset.placementTarget
          ? [...target.querySelectorAll("[data-submission-placement-target]")].find(card => card.dataset.submissionPlacementTarget === lane.dataset.placementTarget)
          : lane.dataset.targetPieceId && target.querySelector(`[data-submission-placed-piece-id="${cssEscape(lane.dataset.targetPieceId)}"]`);
        // Attributed paths must never fall back to a different card/container
        // while their own placement is awaiting layout.
        if (lane.dataset.placementTarget && !piece) return;
        if (piece) {
          const rect = relativeSubmissionRect(piece, graphRect, zoom);
          const center = submissionRectCenter(rect);
          let laneStart = submissionRectAnchor(sourceRect, center, 8);
          let laneEnd = submissionRectAnchor(rect, sourceCenter, 8);
          let laneCurve = submissionEdgeCurve(laneStart, laneEnd, role);
          if (lane.dataset.placementTarget && (role === "agent" || role === "time")
            && target.querySelectorAll("[data-submission-placement-target]").length > 1) {
            // Approach each stacked card's source-facing corner independently.
            // Keep controls outside the stack so lower paths do not cross upper
            // cards, and use a diagonal inward tangent instead of a side arrow.
            const side = sourceCenter.x < center.x - 1 ? -1 : 1;
            const vertical = sourceCenter.y < center.y ? 1 : -1;
            const cards = [...target.querySelectorAll("[data-submission-placement-target]")]
              .map(card => relativeSubmissionRect(card, graphRect, zoom));
            const nearest = vertical > 0
              ? Math.min(...cards.map(card => card.top))
              : Math.max(...cards.map(card => card.top + card.height));
            const exposed = Math.abs((vertical > 0 ? rect.top : rect.top + rect.height) - nearest) < 1;
            if (exposed) {
              // The first card has an unobstructed source-facing edge.
              laneEnd = submissionRectAnchor(rect, sourceCenter, 0);
              laneCurve = submissionEdgeCurve(laneStart, laneEnd, role);
            } else {
              laneEnd = {
                x: side < 0 ? rect.left : rect.left + rect.width,
                y: vertical > 0 ? rect.top + Math.min(20, rect.height / 4) : rect.top + rect.height - Math.min(20, rect.height / 4),
              };
              laneStart = {
                x: side < 0 ? sourceRect.left - 8 : sourceRect.left + sourceRect.width + 8,
                y: vertical > 0 ? sourceRect.top + sourceRect.height - 16 : sourceRect.top + 16,
              };
              const corridor = side < 0
                ? Math.min(laneStart.x, laneEnd.x) - 32
                : Math.max(laneStart.x, laneEnd.x) + 32;
              laneCurve = {
                controlOne: { x: corridor, y: laneStart.y + (laneEnd.y - laneStart.y) * 0.4 },
                controlTwo: { x: laneEnd.x + side * 32, y: laneEnd.y - vertical * 32 },
              };
            }
          }
          updateContributorPath(lane, { start: laneStart, end: laneEnd, ...laneCurve });
        } else updateContributorPath(lane, { start, end, controlOne: curve.controlOne, controlTwo: curve.controlTwo });
      });
      label.style.left = `${labelPoint.x}px`;
      label.style.top = `${labelPoint.y}px`;
    });
  }

  function submissionGraphZoom(graph) {
    return Number(graph.dataset.submissionBoardZoom || graph.style.getPropertyValue("--submission-board-zoom")) || 1;
  }

  function relativeSubmissionRect(element, parentRect, zoom = 1) {
    const rect = element.getBoundingClientRect();
    return {
      left: (rect.left - parentRect.left) / zoom,
      top: (rect.top - parentRect.top) / zoom,
      width: rect.width / zoom,
      height: rect.height / zoom,
    };
  }

  function submittedConnectedPieceForTarget(graph, target) {
    const pieceId = target.dataset.submissionConnectedPieceId || "";
    if (!pieceId) return null;
    return graph.querySelector(`.mp-submission-loose-piece[data-submission-piece-id="${cssEscape(pieceId)}"]`)
      || graph.querySelector(`[data-submission-placed-piece-id="${cssEscape(pieceId)}"]`);
  }

  function submissionConnectedPieceAnchorRect(graph, target, piece, graphRect, zoom) {
    const pieceRect = relativeSubmissionRect(piece, graphRect, zoom);
    const connectedTargets = submittedConnectedTargetsForPiece(graph, target.dataset.submissionConnectedPieceId || "");
    const index = Math.max(0, connectedTargets.indexOf(target));
    const point = submissionConnectionAnchorPoint(pieceRect, index, connectedTargets.length);
    return {
      left: point.x - 4,
      top: point.y - 4,
      width: 8,
      height: 8,
    };
  }

  function submittedConnectedTargetsForPiece(graph, pieceId) {
    if (!pieceId) return [];
    return Array.from(graph.querySelectorAll(`[data-submission-connected-piece-id="${cssEscape(pieceId)}"]`));
  }

  function graphEdgesFromChange(change) {
    if (!change) return [];
    if (change.action === "batch") return (change.changes || []).flatMap(graphEdgesFromChange);
    if (["add", "update"].includes(change.action) && change.edge) return [change.edge];
    if (change.action === "remove") {
      const edge = state.game.sharedEdges.find((candidate) => candidate.id === change.edgeId);
      return edge ? [edge] : [];
    }
    return [];
  }

function graphEdgesFromPuzzleSubmission(proposal) {
  const puzzle = proposal.metadata?.puzzle;
  const progress = submittedPuzzleProgress(proposal);
  if (!puzzle?.events?.length || !progress) return [];

  const pieceInfoById = submittedPieceInfoById(puzzle, progress);
  const slotProgressById = new Map(progress.slots.map(slot => [slot.slotId, slot]));
  const loosePieceIds = new Set(progress.loosePieces.map(piece => piece.pieceId));
  const edges = [];

  puzzle.events.forEach(event => {
    const actionId = String(event.trigger || event.id || "").trim();

    sortedSubmissionSlots(event.slots || []).forEach(slot => {
      const progressSlot = slotProgressById.get(slot.slotId);
      if (!progressSlot) return;

      const slotState = submittedSlotState(slot, {pieceInfoById, slotProgressById, loosePieceIds});
      const pieceId = String(slotState.connectedPieceId || slotState.placedArgumentId || "").trim();
      const pieceInfo = pieceInfoById.get(pieceId) || {};
      const pieceNodeId = String(pieceInfo.value || slotState.placedValue || pieceId).trim();

      if (!slotState.filled || !pieceId || !pieceNodeId) return;

      const role = String(slotState.role || slotState.placedRole || pieceInfo.role || "").trim().toLowerCase();
      const label = String(slotState.relation || slotState.label || role || "relates to").trim();

      edges.push({
        id: `${proposal.id}-${progressSlot.slotId}`,
        source: event.trigger || event.id,
        target: pieceNodeId,
        eventId: event.id,
        sourceEventId: event.id,
        label: slotState.relation || slotState.label || slotState.role || "relates to"
      });
    });
  });

  return edges;
}

  function createProposalGraphPreview(proposal) {
    const edges = graphEdgesFromChange(proposal.change);
    const wrapper = document.createElement("div");
    wrapper.className = "mp-proposal-graph-preview";
    if (!edges.length) {
      wrapper.textContent = "No graph edges were submitted.";
      return wrapper;
    }

    const sourceIds = [...new Set(edges.map((edge) => edge.source))];
    const targetIds = [...new Set(edges.map((edge) => edge.target))];
    const rowCount = Math.max(sourceIds.length, targetIds.length, edges.length, 2);
    const height = Math.min(680, Math.max(220, rowCount * 74 + 48));
    const svg = createSvgElement("svg", {
      viewBox: `0 0 680 ${height}`,
      role: "img",
      "aria-label": `${edges.length} edge graph proposal`,
    });

    const defs = createSvgElement("defs");
    const markerId = `proposal-arrow-${String(proposal.id || "graph").replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const marker = createSvgElement("marker", {
      id: markerId,
      viewBox: "0 0 10 10",
      refX: "8",
      refY: "5",
      markerWidth: "6",
      markerHeight: "6",
      orient: "auto-start-reverse",
    });
    marker.append(createSvgElement("path", { d: "M 0 0 L 10 5 L 0 10 z" }));
    defs.append(marker);
    svg.append(defs);

    const sourcePoints = graphNodePoints(sourceIds, 118, height);
    const targetPoints = graphNodePoints(targetIds, 562, height);
    edges.forEach((edge) => {
      const source = sourcePoints.get(edge.source);
      const target = targetPoints.get(edge.target);
      if (!source || !target) return;
      const midY = (source.y + target.y) / 2;
      const path = createSvgElement("path", {
        class: "mp-proposal-graph-edge",
        d: `M ${source.x + 72} ${source.y} C 300 ${source.y}, 380 ${target.y}, ${target.x - 72} ${target.y}`,
        "marker-end": `url(#${markerId})`,
      });
      svg.append(path);

      const labelGroup = createSvgElement("g", { class: "mp-proposal-graph-label" });
      labelGroup.append(createSvgElement("rect", { x: 286, y: midY - 19, width: 108, height: 30, rx: 6 }));
      appendSvgLabel(labelGroup, edge.label, 340, midY - 2, { maxChars: 16, maxLines: 1 });
      svg.append(labelGroup);
    });

    sourceIds.forEach((nodeId) => appendProposalGraphNode(svg, sourcePoints.get(nodeId), nodeLabel(nodeId), "source"));
    targetIds.forEach((nodeId) => appendProposalGraphNode(svg, targetPoints.get(nodeId), nodeLabel(nodeId), "target"));

    wrapper.append(svg);
    return wrapper;
  }

  function graphNodePoints(ids, x, height) {
    const points = new Map();
    const gap = height / (ids.length + 1);
    ids.forEach((id, index) => {
      points.set(id, { x, y: gap * (index + 1) });
    });
    return points;
  }

  function appendProposalGraphNode(svg, point, label, kind) {
    if (!point) return;
    const group = createSvgElement("g", {
      class: `mp-proposal-graph-node ${kind}`,
      transform: `translate(${point.x - 74} ${point.y - 26})`,
    });
    group.append(createSvgElement("rect", { width: 148, height: 52, rx: 8 }));
    appendSvgLabel(group, label, 74, 19, { maxChars: 18, maxLines: 2 });
    svg.append(group);
  }

  function nextSubmissionBoardRenderCount() { return submissionBoardRenderCount += 1; }

  return {
    preserveProposalViewports,
    createSubmittedPuzzleGraph,
    createSubmissionBoardZoomControls,
    submissionReviewZoom,
    setSubmissionReviewZoom,
    bindSubmissionZoomWheel,
    applySubmissionReviewZoom,
    updateSubmissionBoardZoomControls,
    syncSubmittedPuzzleBoardStage,
    submittedPuzzleContentBounds,
    submissionReviewFocalPoint,
    restoreSubmissionReviewFocalPoint,
    startSubmissionBoardPan,
    moveSubmissionBoardPan,
    finishSubmissionBoardPan,
    cancelSubmissionBoardPan,
    cleanupSubmissionBoardPan,
    suppressSubmissionBoardClick,
    isSubmissionBoardPanStartTarget,
    submittedPuzzleProgress,
    renderSubmittedPuzzleProgress,
    submittedPieceInfoById,
    submittedFallbackEvent,
    submittedEventIdForSlotId,
    defaultSubmittedEventPosition,
    submittedPositionValue,
    createSubmittedLoosePiece,
    submittedRoleLabel,
    submittedSlotState,
    createSubmittedPuzzleCluster,
    createSubmittedPuzzleSlot,
    createPuzzlePieceValue,
    createSubmittedPuzzleEdges,
    sortedSubmissionSlots,
    submittedSlotEdgeId,
    sceneForSubmittedEvent,
    updateSubmittedPuzzleEdges,
    submissionGraphZoom,
    relativeSubmissionRect,
    submittedConnectedPieceForTarget,
    submissionConnectedPieceAnchorRect,
    submittedConnectedTargetsForPiece,
    graphEdgesFromChange,
    graphEdgesFromPuzzleSubmission,
    createProposalGraphPreview,
    graphNodePoints,
    appendProposalGraphNode,
    nextSubmissionBoardRenderCount,
  };
}
