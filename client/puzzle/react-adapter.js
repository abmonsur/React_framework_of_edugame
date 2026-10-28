// Stage 4 shares existing data helpers, curve calculations and viewport behavior.
// No renderer or legacy placement handler is invoked for native puzzle contents.
export function createReactPuzzleReference({ createPuzzleRenderer, createPuzzleInteractions, normalizeList, normalizeComparableText, escapeRegExp, escapeHtml, geometry, renderer }) {
  return {
    review(game, host) {
      let frame = 0;
      const measure = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => host.querySelectorAll(".argument-graph").forEach(review.updateArgumentGraphEdges));
      };
      const review = createPuzzleRenderer({ ...geometry, escapeHtml, normalizeList,
        state: { game, boardZoom: 1, puzzleRenderOptions: { solutionMode: true } },
        els: { reviewTimeline: host }, connectedPieceForTarget: () => null,
        scheduleArgumentGraphUpdate: measure,
      });
      review.renderReview();
      const observer = new ResizeObserver(measure); observer.observe(host);
      return () => { cancelAnimationFrame(frame); observer.disconnect(); host.replaceChildren(); };
    },
    describe(game) {
      const model = createPuzzleRenderer({ state: { game }, normalizeList, normalizeComparableText, escapeRegExp, DISTRACTOR_OPTION_RATE: 0.2 });
      const args = model.sortedGameEvents().flatMap(model.eventArguments).filter(arg => arg.role !== "action");
      return { arguments: args, pieces: model.alphabetizedArguments([...args, ...model.createDistractorArguments(args)]) };
    },
    measure(board, scale, connector = null) {
      const layout = board.closest(".puzzle-layout");
      const pieces = [...layout.querySelectorAll(".argument-piece")];
      return renderer.measureStoryArgumentGraph(board, {
        scale, connector,
        pieceForTarget: target => pieces.find(piece => piece.dataset.argumentId === target.querySelector(".dropzone")?.dataset.connectedPieceId),
        slotsForPiece: piece => [...board.querySelectorAll(".dropzone.connected")].filter(slot => slot.dataset.connectedPieceId === piece.dataset.argumentId),
      });
    },
    viewport(els, { identity, solution, changed }) {
      // This state contains only legacy viewport/zoom transients, never cards,
      // placements, draft progress, or the React puzzle model.
      const state = { boardZoom: 1, puzzleZoomIdentity: identity, puzzleRenderOptions: { eventGridMode: !solution, solutionMode: solution }, game: { id: identity } };
      const viewport = createPuzzleInteractions({
        BOARD_MIN_SIDE: 2800, BOARD_ZOOM_FLOOR: 0.1, BOARD_ZOOM_MAX: 1.5, BOARD_ZOOM_STEP: 0.1,
        clamp: (value, min, max) => Math.min(max, Math.max(min, value)),
        state, els, updateAllArgumentGraphs: changed,
        pointInRect: (x, y, r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom,
      });
      const dispose = viewport.bindPuzzleViewportControls();
      viewport.observePuzzleLayout(); viewport.applyPuzzleBoardZoom();
      return {
        layout: viewport.syncPuzzleBoardLayout,
        setZoom: viewport.setPuzzleBoardZoom,
        zoom: () => state.boardZoom,
        interaction: active => { state.activeDrag = active ? { pending: true, cancel() { state.activeDrag = null; } } : null; },
        dispose,
      };
    },
  };
}
