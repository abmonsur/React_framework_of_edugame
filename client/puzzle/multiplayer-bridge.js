// The existing puzzle renderer owns these states. Register its runtime by its
// existing render function; no additional window interface or copied state.
const puzzleRuntimes = new WeakMap();

export function createPuzzleBridge({
  allPuzzlePieces,
  applyPuzzleProgress,
  argumentById,
  connectedPieceForSlot,
  dropzoneForArgument,
  els,
  eventArguments,
  eventById,
  exportPuzzleProgress,
  relationLabel,
  renderGame,
  setOptionsCollapsed,
  setPuzzleBoardZoom,
  setPuzzleSidePanelCollapsed,
  setSetupCollapsed,
  sortedGameEvents,
  state,
  syncPuzzleBoardLayout,
}) {
function buildPuzzleProposalFromBoard() {
  const changes = [];
  const boardEdges = [];
  const skipped = [];
  const puzzleEvents = [];
  const slots = Array.from(els.puzzleBoard.querySelectorAll(".dropzone"));
  let filledCount = 0;

  slots.forEach((slot) => {
    const piece = slot.querySelector(".argument-piece") || connectedPieceForSlot(slot);
    const expectedArg = argumentById(slot.dataset.acceptArgumentId);
    const event = expectedArg ? eventById(expectedArg.eventId) : null;
    if (!expectedArg || !event) return;

    if (!piece) {
      skipped.push({
        slot: slot.dataset.acceptArgumentId,
        reason: "empty",
      });
      return;
    }

    filledCount += 1;
    const placedArg = argumentById(piece.dataset.argumentId);
    if (!placedArg) {
      skipped.push({
        slot: slot.dataset.acceptArgumentId,
        placedArgumentId: piece.dataset.argumentId,
        placedLabel: piece.dataset.argumentValue || piece.textContent.trim(),
        reason: "not a graph node",
      });
      return;
    }

    const edge = {
      source: `${event.id}:action`,
      target: placedArg.id,
      label: relationLabel(expectedArg.role),
    };
    changes.push({
      action: "add",
      edge,
    });
    boardEdges.push({
      expectedSlotId: expectedArg.id,
      expectedRole: expectedArg.role,
      expectedValue: expectedArg.value,
      placedArgumentId: placedArg.id,
      placedRole: placedArg.role,
      placedValue: placedArg.value,
      edge,
    });
  });

  sortedGameEvents().forEach((event) => {
    puzzleEvents.push({
      id: event.id,
      order: event.order,
      trigger: event.trigger || "Not specified",
      description: event.source_text || event.description || "",
      sceneLabel: `Scene ${Number(event.scene_index ?? event.order ?? 0) + 1}`,
      slots: eventArguments(event)
        .filter((arg) => arg.role !== "action")
        .map((arg) => {
          const slot = dropzoneForArgument(arg.id);
          const placedPiece = slot?.querySelector(".argument-piece") || null;
          const connectedPiece = slot ? connectedPieceForSlot(slot) : null;
          const piece = placedPiece || connectedPiece;
          const placedArg = piece ? argumentById(piece.dataset.argumentId) : null;
          return {
            slotId: arg.id,
            role: arg.role,
            label: arg.label,
            relation: relationLabel(arg.role),
            placedArgumentId: piece?.dataset.argumentId || "",
            placedRole: placedArg?.role || piece?.dataset.argumentRole || "",
            placedValue: piece?.dataset.argumentValue || piece?.textContent.trim() || "",
            mode: connectedPiece && !placedPiece ? "connected" : "placed",
            filled: Boolean(piece),
            graphNode: Boolean(placedArg),
          };
        }),
    });
  });

  const slottedPieceIds = new Set(
    slots
      .map((slot) => slot.querySelector(".argument-piece") || connectedPieceForSlot(slot))
      .filter(Boolean)
      .map((piece) => piece.dataset.argumentId),
  );
  const unplacedPieces = allPuzzlePieces()
    .filter((piece) => !slottedPieceIds.has(piece.dataset.argumentId))
    .map((piece) => ({
      argumentId: piece.dataset.argumentId || "",
      role: piece.dataset.argumentRole || "",
      value: piece.dataset.argumentValue || piece.textContent.trim(),
    }));

  return {
    changes,
    boardEdges,
    skipped,
    puzzle: {
      version: 1,
      events: puzzleEvents,
      unplacedPieces,
      filledCount,
      totalSlots: slots.length,
    },
    filledCount,
    placedCount: boardEdges.length,
    totalSlots: slots.length,
  };
}

function installPuzzleWindowInterfaces() {
puzzleRuntimes.set(renderGame, { state, els, exportPuzzleProgress });
window.renderGame = renderGame;
window.setSetupCollapsed = setSetupCollapsed;
window.setOptionsCollapsed = setOptionsCollapsed;
window.setPuzzleSidePanelCollapsed = setPuzzleSidePanelCollapsed;
window.setPuzzleBoardZoom = (...args) => window.mosaicPrivatePuzzle?.isActive() ? window.mosaicPrivatePuzzle.setZoom(...args) : setPuzzleBoardZoom(...args);
window.getPuzzleBoardZoom = () => window.mosaicPrivatePuzzle?.isActive() ? window.mosaicPrivatePuzzle.zoom() : state.boardZoom;
window.syncPuzzleBoardLayout = syncPuzzleBoardLayout;
window.buildPuzzleProposalFromBoard = () => window.mosaicPrivatePuzzle?.isActive() ? window.mosaicPrivatePuzzle.proposal() : buildPuzzleProposalFromBoard();
window.exportPuzzleProgress = () => window.mosaicPrivatePuzzle?.isActive() ? window.mosaicPrivatePuzzle.snapshot() : exportPuzzleProgress();
window.applyPuzzleProgress = progress => window.mosaicPrivatePuzzle?.isActive() ? window.mosaicPrivatePuzzle.receive(progress) : applyPuzzleProgress(progress);

}

  return {
    buildPuzzleProposalFromBoard,
    installPuzzleWindowInterfaces,
  };
}

export function createMultiplayerPuzzleBridge({
  getActiveWorkspaceTab,
  collaborativeProgressChange,
  renderGame,
  els,
  puzzleProgressSignature,
  restorePuzzleProgressForCurrentBoard,
  roleIsTeacher,
  schedulePuzzleProgressSave,
  setSharedGraphZoomControlsVisible,
  setStatus,
  state,
  userName,
}) {
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  let privateBoardMode = null;
  let mountedPuzzleKey = "";
  const teacherBoardViewports = new Map();
  let mountedPuzzleProgress = null;
  let protectedRefreshPuzzle = null;

  function hasActivePuzzleInteraction(runtime) {
    return ["activeDrag", "activeEventDrag", "activeConnector", "activeImageDrag", "activeBoardPan"]
      .some((name) => Boolean(runtime.state[name]));
  }

  let deferredSharedRender = false;

  function sharedPuzzleInteractionActive() {
    const runtime = puzzleRuntimes.get(window.renderGame);
    return Boolean(runtime && els.graph?.contains(runtime.els.puzzleBoard) && hasActivePuzzleInteraction(runtime));
  }

  function preserveInteractingSharedBoard() {
    if (!usesCollaborativePuzzleBoard() || !sharedPuzzleInteractionActive()) return false;
    deferredSharedRender = true;
    const runtime = puzzleRuntimes.get(window.renderGame);
    if (runtime.state.puzzleRenderOptions.interactionEnabled) {
      protectedRefreshPuzzle = { gameId: state.game.id, runtime, collaborative: true };
    }
    return true;
  }

  function bindSharedInteractionCompletion() {
    const complete = () => requestAnimationFrame(() => {
      const runtime = puzzleRuntimes.get(window.renderGame);
      if (deferredSharedRender && runtime && !hasActivePuzzleInteraction(runtime)) {
        deferredSharedRender = false;
        renderGame();
      }
    });
    document.addEventListener("pointerup", complete);
    document.addEventListener("pointercancel", complete);
  }

  function prepareExplicitPuzzleRefresh(previousGame, { progressChangedDuringFetch = false } = {}) {
    if (window.mosaicReactBridge?.ownsCollaboration && previousGame?.phase === "collaborative_construction") return;
    if (window.mosaicPrivatePuzzle?.isActive()) return;
    const runtime = puzzleRuntimes.get(window.renderGame);
    if (!runtime || !previousGame?.puzzleData?.events?.length) return;
    const collaborative = previousGame.phase === "collaborative_construction";
    const progress = collaborative ? previousGame.collaborativePuzzleProgress : previousGame.puzzleProgress;
    const local = runtime.exportPuzzleProgress();
    const dirty = runtime.state.puzzleRenderOptions.interactionEnabled
      && puzzleProgressSignature(local) !== puzzleProgressSignature(progress || {});
    if (hasActivePuzzleInteraction(runtime) || dirty || progressChangedDuringFetch) {
      protectedRefreshPuzzle = { gameId: previousGame.id, runtime, collaborative };
    }
  }

  function preserveRefreshPuzzleBoard() {
    const protectedPuzzle = protectedRefreshPuzzle;
    if (!protectedPuzzle) return false;
    if (state.game?.id !== protectedPuzzle.gameId) {
      protectedRefreshPuzzle = null;
      return false;
    }
    const { runtime, collaborative } = protectedPuzzle;
    const progress = collaborative ? state.game.collaborativePuzzleProgress : state.game.puzzleProgress;
    if (!hasActivePuzzleInteraction(runtime)
      && puzzleProgressSignature(runtime.exportPuzzleProgress()) === puzzleProgressSignature(progress || {})) {
      protectedRefreshPuzzle = null;
      return false;
    }
    // Keep the live controller/DOM, but honor current server permissions for
    // any newly started interactions after a phase or turn change.
    runtime.state.puzzleRenderOptions.interactionEnabled = state.user?.role === "student"
      && (collaborative ? canEditCollaborativePuzzleBoard() : usesInitialProposalPuzzleBoard());
    const readonly = !runtime.state.puzzleRenderOptions.interactionEnabled || runtime.state.puzzleRenderOptions.solutionMode;
    runtime.els.puzzleBoard.classList.toggle("puzzle-board-readonly", readonly);
    runtime.els.puzzleLayout?.classList.toggle("puzzle-readonly", readonly);
    runtime.els.puzzleBoardViewport?.classList.toggle("puzzle-board-readonly", readonly);
    return true;
  }

  function preserveRefreshSharedBoard() {
    return preserveRefreshPuzzleBoard()
      && els.graph.contains(protectedRefreshPuzzle.runtime.els.puzzleBoard);
  }

  function usesInitialProposalPuzzleBoard() {
    return Boolean(state.game?.phase === "initial_proposals");
  }

  function usesPrivatePuzzleBoard() {
    return Boolean(
      state.game?.puzzleData?.events?.length &&
      (
        state.game.phase === "initial_proposals" ||
        (
          roleIsTeacher() &&
          (state.game.phase === "setup" || getActiveWorkspaceTab() === "solution")
        )
      )
    );
  }

  function syncSubmitPuzzleButton() {
    const buttons = [els.submitPuzzleButton, els.submitPuzzleHeaderButton].filter(Boolean);
    if (!buttons.length) return;
    const ready = Boolean(
      state.user?.role === "student"
      && state.game
      && usesInitialProposalPuzzleBoard()
      && state.game.puzzleData?.events?.length,
    );
    buttons.forEach((button) => {
      button.hidden = false;
      button.classList.toggle("secondary", !ready);
      button.title = ready
        ? "Submit this board as your initial proposal"
        : "Initial proposals can be submitted by students during the Initial Proposals phase.";
    });
  }

  function setPrivateBoardMode(mode) {
      privateBoardMode = mode;

      const isProposal = mode === "proposal";
      const isSolution = mode === "solution";

      const submitButton = document.querySelector("#mpSubmitPuzzleButton");
      const infoButton = document.querySelector("#mpProposalInfoButton");
      const checkButton = document.querySelector("#checkPuzzleButton");
      const title = document.querySelector("#puzzleModeTitle");


      /* Student proposal */
      if (isProposal) {
        const canEdit =
          state.game?.phase === "initial_proposals";

        if (title) {
          title.textContent = canEdit
            ? "Build Your Story Graph"
            : "Your submitted proposal";
        }

        if (submitButton) {
          submitButton.hidden = !canEdit;
        }

        if (infoButton) {
          infoButton.hidden = !canEdit;
        }

        if (checkButton) {
          checkButton.hidden = true;
        }

        return;
      }
      /* Teacher solution */
      if (isSolution) {
        if (title) {
          title.textContent = "Solution Board";
        }
        if (submitButton) {
          submitButton.hidden = true;
        }
        if (infoButton) {
          infoButton.hidden = true;
        }
        if (checkButton) {
          checkButton.hidden = true;
        }
        return;
      }
      /* Panel not being used */
      if (submitButton) submitButton.hidden = true;
      if (infoButton) infoButton.hidden = true;
      if (checkButton) checkButton.hidden = true;
    }

  function progressDelta(previous, next, local, { fixedGrid = false, authoritative = false } = {}) {
    const delta = { version: next?.version || 2 };
    for (const [field, identity] of [["placedEvents", "eventId"], ["slots", "slotId"], ["loosePieces", "pieceId"]]) {
      const before = new Map((previous?.[field] || []).map(entry => [entry[identity], entry]));
      const after = new Map((next?.[field] || []).map(entry => [entry[identity], entry]));
      const live = new Map((local?.[field] || []).map(entry => [entry[identity], entry]));
      // Restoration currently applies additions/changes, not removals. Rebuild
      // for removals instead of leaving stale pieces or connections behind.
      if ([...before.keys()].some(id => !after.has(id))) return null;
      if (!fixedGrid && field === "slots" && [...before].some(([id, old]) => old.pieceId !== after.get(id)?.pieceId)) return null;
      delta[field] = [...after.values()].filter(entry => {
        const old = before.get(entry[identity]);
        if (JSON.stringify(old) === JSON.stringify(entry)) return false;
        const current = live.get(entry[identity]);
        if (JSON.stringify(current) === JSON.stringify(entry)) return false;
        // Never overwrite a conflicting unsaved local interaction.
        return authoritative || !current || JSON.stringify(current) === JSON.stringify(old);
      });
    }
    return delta;
  }

  function reconcileMountedPuzzle(progress) {
    const runtime = puzzleRuntimes.get(window.renderGame);
    if (!runtime || !runtime.els.puzzleBoard?.isConnected || hasActivePuzzleInteraction(runtime)) return false;
    if (puzzleProgressSignature(mountedPuzzleProgress) === puzzleProgressSignature(progress)) return true;
    const delta = progressDelta(mountedPuzzleProgress, progress, runtime.exportPuzzleProgress(), {
      fixedGrid: usesCollaborativePuzzleBoard(),
      authoritative: usesCollaborativePuzzleBoard() && !canEditCollaborativePuzzleBoard(),
    });
    if (!delta) return false;
    if (Object.values(delta).some(value => Array.isArray(value) && value.length)) {
      window.applyPuzzleProgress(delta);
    }
    mountedPuzzleProgress = clone(progress || {});
    if (usesCollaborativePuzzleBoard()) state.collaborativePuzzleRenderBaseline = clone(progress || {});
    return true;
  }

  function rememberTeacherBoardViewport() {
    const runtime = puzzleRuntimes.get(window.renderGame);
    const viewport = runtime?.els.puzzleBoardViewport;
    // Capture before navigation hides a panel: display:none resets its offsets.
    if (!roleIsTeacher() || !mountedPuzzleKey || !viewport?.clientHeight) return;
    teacherBoardViewports.set(mountedPuzzleKey, {
      zoom: runtime.state.boardZoom,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    });
  }

  function syncImportedPuzzleBoard() {
    const nativeCollaboration = Boolean(window.mosaicReactBridge?.ownsCollaboration && state.game?.phase === "collaborative_construction");
    const legacyShared = document.querySelector("#legacySharedConstruction");
    const nativeResults = Boolean(window.mosaicReactBridge?.ownsResults && ["scoring_discussion", "corrections", "final_results"].includes(state.game?.phase));
    if (legacyShared) legacyShared.hidden = nativeCollaboration || nativeResults;
    if (nativeCollaboration && !(roleIsTeacher() && getActiveWorkspaceTab() === "solution")) return;
    const puzzleData = state.game?.puzzleData;
    const nativePrivate = Boolean(window.mosaicReactBridge?.ownsPrivatePuzzle && puzzleData?.events?.length);
    const legacyPrivate = document.querySelector("#legacyPrivatePuzzle");
    if (legacyPrivate) legacyPrivate.hidden = nativePrivate;
    if (!puzzleData?.events?.length) return;
    if (nativePrivate && (!usesCollaborativePuzzleBoard() || (roleIsTeacher() && getActiveWorkspaceTab() === "solution"))) {
      state.renderedPuzzleKey = "react-private-board";
      return;
    }
    if (typeof window.renderGame !== "function") {
      setStatus("Imported ZIP was saved, but the local puzzle renderer is not available. Refresh the page and select the game again.", true);
      return;
    }
    const collaborativeBoard = usesCollaborativePuzzleBoard()
      && !(roleIsTeacher() && getActiveWorkspaceTab() === "solution");
    const privateBoard = usesPrivatePuzzleBoard();
    if (!collaborativeBoard && !privateBoard) {
      state.renderedPuzzleKey = "";
      return;
    }
    const solutionMode = !collaborativeBoard && roleIsTeacher();
    const interactionEnabled = state.user?.role === "student"
      && (collaborativeBoard ? canEditCollaborativePuzzleBoard() : usesInitialProposalPuzzleBoard());
    const progress = collaborativeBoard
      ? collaborativePuzzleDisplayProgress()
      : !roleIsTeacher()
        ? state.game.puzzleProgress
        : null;
    const puzzleTargets = collaborativeBoard ? sharedPuzzleTargets() : undefined;
    const key = [
      state.game.id,
      state.game.title,
      state.game.phase,
      puzzleData.events.length,
      puzzleData.scenes?.length || 0,
      collaborativeBoard ? "shared-collaborative-board" : "private-board",
      solutionMode ? "teacher-solution" : "puzzle-board",
      collaborativeBoard ? "turn-controlled" : interactionEnabled ? "interactive" : "readonly",
      state.user?.id || "",
      JSON.stringify(puzzleData),
    ].join("|");
    const runtime = puzzleRuntimes.get(window.renderGame);
    const structureUnchanged = mountedPuzzleKey === key && runtime?.els.puzzleBoard?.isConnected;
    if (collaborativeBoard && structureUnchanged) {
      // Turn permissions change independently of the mounted graph lifecycle.
      runtime.state.puzzleRenderOptions.interactionEnabled = interactionEnabled;
      runtime.els.puzzleBoard.classList.toggle("puzzle-board-readonly", !interactionEnabled);
      runtime.els.puzzleLayout?.classList.toggle("puzzle-readonly", !interactionEnabled);
      runtime.els.puzzleBoardViewport?.classList.toggle("puzzle-board-readonly", !interactionEnabled);
      runtime.els.puzzleLayout?.querySelectorAll(".argument-piece").forEach(piece => {
        piece.disabled = !interactionEnabled;
      });
      runtime.els.puzzleLayout?.querySelectorAll(".puzzle-event-card").forEach(card => {
        card.tabIndex = interactionEnabled ? 0 : -1;
        card.setAttribute("aria-disabled", String(!interactionEnabled));
        card.title = interactionEnabled ? "Click to add this event" : "Waiting for the active player's turn";
      });
      if (!interactionEnabled) protectedRefreshPuzzle = null;
    }
    if (structureUnchanged && hasActivePuzzleInteraction(runtime)) {
      deferredSharedRender = true;
      return;
    }
    const reconciled = structureUnchanged && reconcileMountedPuzzle(progress);
    if (preserveRefreshPuzzleBoard() || preserveInteractingSharedBoard()) return;
    if (reconciled) {
      state.renderedPuzzleKey = key;
      return;
    }
    if (mountedPuzzleKey !== key) rememberTeacherBoardViewport();
    const savedViewport = roleIsTeacher() ? teacherBoardViewports.get(key) : null;
    try {
      window.renderGame(puzzleData, {
        solutionMode,
        eventGridMode: collaborativeBoard || (!solutionMode && state.game.phase === "initial_proposals"),
        zoomIdentity: state.game.id,
        interactionEnabled,
        puzzleTargets,
        boardZoom: savedViewport?.zoom ?? (collaborativeBoard ? state.sharedGraphZoom : undefined),
      });
      if (typeof window.setSetupCollapsed === "function") window.setSetupCollapsed(true);
      if (typeof window.setOptionsCollapsed === "function") window.setOptionsCollapsed(true);
      const puzzleBoard = collaborativeBoard ? els.sharedPuzzleBoard : document.querySelector("#puzzleBoard");
      if (!puzzleBoard?.children.length) {
        throw new Error("The imported puzzle board rendered with no puzzle content.");
      }
      if (!solutionMode) restorePuzzleProgressForCurrentBoard();
      if (solutionMode) setPrivateBoardMode("solution");
      if (savedViewport) {
        const viewport = puzzleRuntimes.get(window.renderGame)?.els.puzzleBoardViewport;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (mountedPuzzleKey !== key || !viewport?.isConnected) return;
          viewport.scrollLeft = savedViewport.left;
          viewport.scrollTop = savedViewport.top;
        }));
      }
      if (collaborativeBoard) {
        state.sharedGraphZoom = typeof window.getPuzzleBoardZoom === "function"
          ? window.getPuzzleBoardZoom()
          : state.sharedGraphZoom;
        state.collaborativePuzzleRenderBaseline = clone(progress || {});
        setSharedGraphZoomControlsVisible(true);
      }
      state.renderedPuzzleKey = key;
      mountedPuzzleKey = key;
      mountedPuzzleProgress = clone(progress || {});
    } catch (error) {
      state.renderedPuzzleKey = "";
      setStatus(`Imported ZIP was saved, but the puzzle could not render: ${error.message}`, true);
    }
  }

  function sharedPuzzleTargets() {
    return {
      puzzleLayout: els.sharedPuzzleLayout,
      puzzleEventPanel: els.sharedPuzzleEventPanel,
      puzzleArgumentPanel: els.sharedPuzzleArgumentPanel,
      puzzleBoardViewport: els.graph,
      puzzleBoardStage: els.sharedPuzzleBoardStage,
      puzzleBoard: els.sharedPuzzleBoard,
      puzzleEventColumn: els.sharedPuzzleEventColumn,
      puzzleArgumentColumn: els.sharedPuzzleArgumentColumn,
      togglePuzzleEventsButton: els.toggleSharedPuzzleEventsButton,
      togglePuzzleArgumentsButton: els.toggleSharedPuzzleArgumentsButton,
      puzzleZoomSlider: els.sharedGraphZoomSlider,
      puzzleZoomValue: els.sharedGraphZoomValue,
      zoomOutButton: els.sharedGraphZoomOutButton,
      zoomInButton: els.sharedGraphZoomInButton,
      resetZoomButton: els.sharedGraphResetZoomButton,
      puzzleBoardTitle: document.querySelector("#mpSharedPuzzleBoardTitle"),
    };
  }

  function toggleSharedPuzzleSidePanel(panelName) {
    if (typeof window.setPuzzleSidePanelCollapsed !== "function") return;
    const layoutClass = panelName === "events" ? "puzzle-events-collapsed" : "puzzle-arguments-collapsed";
    const collapsed = !els.sharedPuzzleLayout?.classList.contains(layoutClass);
    window.setPuzzleSidePanelCollapsed(panelName, collapsed);
    if (typeof window.syncPuzzleBoardLayout === "function") window.syncPuzzleBoardLayout();
  }

  function handlePuzzleProgressChange(progress) {
    if (usesCollaborativePuzzleBoard()) {
      handleCollaborativePuzzleProgressChange(progress).catch((error) => {
        setStatus(error.message, true);
        restorePuzzleProgressForCurrentBoard();
      });
      return;
    }
    schedulePuzzleProgressSave(progress);
  }

  function usesCollaborativePuzzleBoard() {
    return Boolean(state.game?.phase === "collaborative_construction" && state.game.puzzleData?.events?.length);
  }

  function usesPuzzleBoardSharedGraph() {
    return Boolean(
      state.game?.puzzleData?.events?.length
      && !["setup", "initial_proposals"].includes(state.game.phase),
    );
  }

  function canEditCollaborativePuzzleBoard() {
    return Boolean(
      state.user?.role === "student"
      && usesCollaborativePuzzleBoard()
      && state.game.currentTurnUserId === state.user.id,
    );
  }

  function collaborativePuzzleDisplayProgress() {
    if (!usesCollaborativePuzzleBoard()) return null;
    return state.game?.collaborativePuzzleProgress || null;
  }

  async function handleCollaborativePuzzleProgressChange(progress) {
    if (!canEditCollaborativePuzzleBoard()) {
      setStatus(
        state.game?.currentTurnUserId
          ? `Waiting for ${userName(state.game.currentTurnUserId)}. The collaborative puzzle board is locked until your turn.`
          : "The collaborative puzzle board is locked.",
      );
      restorePuzzleProgressForCurrentBoard();
      return;
    }

    const { hasOffGraphSlot } = collaborativeProgressChange(progress);
    if (hasOffGraphSlot) {
      setStatus("Only real story argument pieces become shared graph arrows. Distractor pieces stay off the shared graph.");
    }
    state.collaborativePuzzleRenderBaseline = clone(progress || {});
  }

  function bindMultiplayerPuzzleProgress() {
    window.onPuzzleProgressChange = (progress) => handlePuzzleProgressChange(progress);
  }

  return {
    sharedPuzzleInteractionActive,
    preserveInteractingSharedBoard,
    bindSharedInteractionCompletion,
    prepareExplicitPuzzleRefresh,
    preserveRefreshSharedBoard,
    usesInitialProposalPuzzleBoard,
    usesPrivatePuzzleBoard,
    syncSubmitPuzzleButton,
    setPrivateBoardMode,
    syncImportedPuzzleBoard,
    rememberTeacherBoardViewport,
    sharedPuzzleTargets,
    toggleSharedPuzzleSidePanel,
    handlePuzzleProgressChange,
    usesCollaborativePuzzleBoard,
    usesPuzzleBoardSharedGraph,
    canEditCollaborativePuzzleBoard,
    collaborativePuzzleDisplayProgress,
    handleCollaborativePuzzleProgressChange,
    bindMultiplayerPuzzleProgress,
  };
}
