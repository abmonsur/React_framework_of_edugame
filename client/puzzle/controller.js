export function createPuzzleController({
  BOARD_ZOOM_FLOOR,
  BOARD_ZOOM_MAX,
  buildGroundTruthGraph,
  buildPlayerGraphFromBoard,
  chooseMissingArguments,
  clamp,
  clearAllNodeScores,
  els,
  hydrateImageUrls,
  renderNodeScore,
  renderPuzzle,
  renderReview,
  renderStoryboard,
  renderStory,
  roundPuzzleZoom,
  scoreGraphs,
  setPuzzleRenderTargets,
  setScore,
  setStatus,
  state,
  syncPuzzleBoardLayout,
}) {
  function formatElapsedTime(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const minuteText = String(minutes).padStart(2, "0");
    const secondText = String(seconds).padStart(2, "0");
    return hours ? `${hours}:${minuteText}:${secondText}` : `${minuteText}:${secondText}`;
  }

  function updateTimerClock() {
    if (state.timerStartedAt) {
      state.elapsedSeconds = Math.floor((Date.now() - state.timerStartedAt) / 1000);
    }
    if (els.timerClock) {
      els.timerClock.textContent = formatElapsedTime(state.elapsedSeconds);
    }
  }

  function startPuzzleTimer() {
    stopPuzzleTimer();
    state.elapsedSeconds = 0;
    state.timerStartedAt = Date.now();
    updateTimerClock();
    state.timerIntervalId = window.setInterval(updateTimerClock, 1000);
  }

  function stopPuzzleTimer() {
    if (state.timerIntervalId) {
      window.clearInterval(state.timerIntervalId);
      state.timerIntervalId = null;
    }
    updateTimerClock();
    state.timerStartedAt = null;
  }

  function renderGame(game, options = {}) {
    setPuzzleRenderTargets(options.puzzleTargets);
    state.puzzleRenderOptions = {
      solutionMode: Boolean(options.solutionMode),
      eventGridMode: Boolean(options.eventGridMode && !options.solutionMode),
      interactionEnabled: options.interactionEnabled !== false && !options.solutionMode,
    };
    state.game = hydrateImageUrls(game);
    state.puzzleZoomIdentity = options.zoomIdentity || game.id || `${game.title}:${game.events.map(event => event.id).join(",")}`;
    if (Number.isFinite(options.boardZoom)) {
      state.boardZoom = roundPuzzleZoom(clamp(Number(options.boardZoom), BOARD_ZOOM_FLOOR, BOARD_ZOOM_MAX));
    }
    setScore(0);
    state.lastScoreResult = null;
    els.newPuzzleButton.textContent = "New Puzzle";
    els.newPuzzleButton.hidden = !state.puzzleRenderOptions.interactionEnabled;
    els.checkPuzzleButton.hidden = !state.puzzleRenderOptions.interactionEnabled;
    els.puzzleModeTitle.textContent = state.puzzleRenderOptions.solutionMode
      ? "puzzle board"
      : state.puzzleRenderOptions.eventGridMode ? "Build Your Story Graph" : "Complete the whole story graph";
    els.puzzleBoardTitle.textContent = state.puzzleRenderOptions.solutionMode
      ? "Teacher Solution Board"
      : state.puzzleRenderOptions.eventGridMode ? "Your Story Graph" : "MOSAIC Board";
    els.storyboard.closest(".storyboard-panel").hidden = state.puzzleRenderOptions.eventGridMode;
    if (state.puzzleRenderOptions.solutionMode) {
      stopPuzzleTimer();
      state.elapsedSeconds = 0;
      updateTimerClock();
    } else {
      startPuzzleTimer();
    }
    chooseMissingArguments();
    renderStory();
    renderStoryboard();
    renderPuzzle();
    renderReview();
    setStatus(
      state.puzzleRenderOptions.solutionMode
        ? `Showing teacher solution from ${state.game.events.length} imported event(s).`
        : `Loaded ${state.game.events.length} events and ${state.game.scenes.length} scenes.`,
    );
  }

  async function checkPuzzle() {
    if (state.puzzleRenderOptions.solutionMode) {
      setStatus("Teacher solution is displayed from the imported ZIP ground truth.");
      return;
    }
    stopPuzzleTimer();
    setStatus("Scoring graph with semantic edge matching...");
    els.checkPuzzleButton.disabled = true;
    els.newPuzzleButton.disabled = true;

    const slots = els.puzzleBoard.querySelectorAll(".dropzone");
    slots.forEach((slot) => slot.classList.remove("correct", "incorrect"));
    clearAllNodeScores();

    try {
      const scoringInput = {
        groundTruth: buildGroundTruthGraph(),
        player: buildPlayerGraphFromBoard(),
      };
      const result = await scoreGraphs(scoringInput);
      state.lastScoreResult = result;

      const edgeScoresById = new Map(result.edgeScores.map((edgeScore) => [edgeScore.edgeId, edgeScore]));
      slots.forEach((slot) => {
        const edgeScore = edgeScoresById.get(slot.dataset.acceptArgumentId);
        const correct = Boolean(edgeScore) && edgeScore.score === 1;
        slot.classList.toggle("correct", correct);
        slot.classList.toggle("incorrect", !correct);
        renderNodeScore(slot, edgeScore?.targetSimilarity || 0);
      });

      setScore(`${Math.round(result.overallScore * 100)}%`);
      const fallbackNote = result.model === "lexical-fallback"
        ? " Semantic model unavailable; used lexical fallback."
        : "";
      setStatus(
        `Overall score ${result.overallScore.toFixed(3)}. `
        + `${result.correctEdgeCount} of ${result.groundTruthEdgeCount} edges exactly correct. `
        + `Missing ${result.missingEdgeCount}; extra ${result.playerExtraEdgeCount}.${fallbackNote}`,
      );
      els.newPuzzleButton.textContent = "Reset Puzzle";
    } finally {
      els.checkPuzzleButton.disabled = false;
      els.newPuzzleButton.disabled = false;
    }
  }

  function resetPuzzleBoard() {
    if (state.puzzleRenderOptions.solutionMode) {
      renderPuzzle();
      setStatus("Teacher solution is displayed from the imported ZIP ground truth.");
      return;
    }
    chooseMissingArguments();
    renderPuzzle();
    state.lastScoreResult = null;
    setScore(0);
    startPuzzleTimer();
    els.newPuzzleButton.textContent = "New Puzzle";
    setStatus("Puzzle board reshuffled. Timer reset to 00:00.");
  }

  function setSetupCollapsed(collapsed) {
    document.body.classList.toggle("setup-collapsed", collapsed);
    els.setupPanel.hidden = collapsed;
    els.toggleSetupButton.textContent = collapsed ? "Single-player upload" : "Hide upload";
    els.toggleSetupButton.setAttribute("aria-expanded", String(!collapsed));
    syncPuzzleBoardLayout();
  }

  function setOptionsCollapsed(collapsed) {
    document.body.classList.toggle("options-collapsed", collapsed);
    els.optionsPanel.hidden = collapsed;
    els.toggleOptionsButton.textContent = collapsed ? "Show options" : "Hide options";
    els.toggleOptionsButton.setAttribute("aria-expanded", String(!collapsed));
    syncPuzzleBoardLayout();
  }

  function setPuzzleSidePanelCollapsed(panelName, collapsed) {
    const panels = {
      events: {
        stateKey: "eventsCollapsed",
        layoutClass: "puzzle-events-collapsed",
        panel: els.puzzleEventPanel,
        content: els.puzzleEventColumn,
        button: els.togglePuzzleEventsButton,
        label: "events",
        expandedIcon: "\u2190",
        collapsedIcon: "\u2192",
      },
      arguments: {
        stateKey: "argumentsCollapsed",
        layoutClass: "puzzle-arguments-collapsed",
        panel: els.puzzleArgumentPanel,
        content: els.puzzleArgumentColumn,
        button: els.togglePuzzleArgumentsButton,
        label: "arguments",
        expandedIcon: "\u2192",
        collapsedIcon: "\u2190",
      },
    };
    const config = panels[panelName];
    if (!config) return;

    state.puzzlePanels[config.stateKey] = collapsed;
    els.puzzleLayout?.classList.toggle(config.layoutClass, collapsed);
    config.panel?.classList.toggle("is-collapsed", collapsed);
    if (config.content) {
      config.content.hidden = collapsed;
      config.content.setAttribute("aria-hidden", String(collapsed));
    }

    const action = collapsed ? "Show" : "Hide";
    config.button?.setAttribute("aria-expanded", String(!collapsed));
    config.button?.setAttribute("aria-label", `${action} ${config.label} panel`);
    if (config.button) config.button.title = `${action} ${config.label} panel`;

    const icon = config.button?.querySelector(".puzzle-panel-toggle-icon");
    if (icon) icon.textContent = collapsed ? config.collapsedIcon : config.expandedIcon;

    syncPuzzleBoardLayout();
  }

  function bindPuzzleControls() {
    els.toggleStoryboardButton.addEventListener("click", () => {
      els.storyboard.classList.toggle("hidden");
      els.toggleStoryboardButton.textContent = els.storyboard.classList.contains("hidden") ? "Show images" : "Hide images";
    });
    els.toggleSetupButton.addEventListener("click", () => {
      setSetupCollapsed(!document.body.classList.contains("setup-collapsed"));
    });
    els.hideSetupPanelButton.addEventListener("click", () => setSetupCollapsed(true));
    els.toggleOptionsButton.addEventListener("click", () => {
      setOptionsCollapsed(!document.body.classList.contains("options-collapsed"));
    });
    els.hideOptionsPanelButton.addEventListener("click", () => setOptionsCollapsed(true));
    els.togglePuzzleEventsButton.addEventListener("click", () => {
      setPuzzleSidePanelCollapsed("events", !state.puzzlePanels.eventsCollapsed);
    });
    els.togglePuzzleArgumentsButton.addEventListener("click", () => {
      setPuzzleSidePanelCollapsed("arguments", !state.puzzlePanels.argumentsCollapsed);
    });
    els.checkPuzzleButton.addEventListener("click", checkPuzzle);
    els.newPuzzleButton.addEventListener("click", resetPuzzleBoard);
  }

  function bindPuzzleModeTabs() {
    document.querySelectorAll(".mode-tab").forEach((button) => {
      button.addEventListener("click", () => {
        document.querySelectorAll(".mode-tab").forEach((tab) => tab.classList.remove("active"));
        document.querySelectorAll(".mode-view").forEach((view) => view.classList.remove("active"));
        button.classList.add("active");
        document.querySelector(`#${button.dataset.mode}Mode`).classList.add("active");
        syncPuzzleBoardLayout();
      });
    });
  }

  return {
    bindPuzzleControls,
    bindPuzzleModeTabs,
    renderGame,
    setOptionsCollapsed,
    setPuzzleSidePanelCollapsed,
    setSetupCollapsed,
    stopPuzzleTimer,
  };
}
