import { createPuzzleImports } from "./client/puzzle/imports.js";
import { createPuzzleRenderer } from "./client/puzzle/renderer.js";
import { createPuzzleInteractions } from "./client/puzzle/interactions.js";
import { createPuzzleProgress } from "./client/puzzle/progress.js";
import { createPuzzleScoring } from "./client/puzzle/scoring.js";
import { createPuzzleBridge } from "./client/puzzle/multiplayer-bridge.js";
import { createPuzzleState } from "./client/core/state.js";
import {
  collectPuzzleElements, createPuzzleTargets, cssEscape, escapeRegExp,
  escapePuzzleHtml as escapeHtml,
} from "./client/core/dom.js";
import { createPuzzleFeedback } from "./client/workspace/feedback.js";
import {
  connectionAnchorPoint, relativePoint, pointRect, rectCenter, rectAnchor,
  edgeCurve, pointOnCubic, pointInRect, clamp,
} from "./client/graphs/geometry.js";

const state = createPuzzleState();
const els = collectPuzzleElements();
const { setPuzzleRenderTargets } = createPuzzleTargets(els);
const { setStatus, setScore } = createPuzzleFeedback(els, state);

const BOARD_ZOOM_FLOOR = 0.1;
const BOARD_ZOOM_MAX = 2.4;
const BOARD_ZOOM_STEP = 0.1;
const BOARD_MIN_SIDE = 2800;
const DISTRACTOR_OPTION_RATE = 0.2;


const demoGame = {
  title: "Haenyeo",
  story: "On an island called Jeju, barnacled women pull cockle and seaweed up from the sea earth.\n\nGrandmothers, aunts, cousins, and mothers learn to breathe underwater.\n\nA mother teaches the narrator how to take anger out on the brick of the front steps.",
  events: [
    {
      id: "event-1",
      order: 0,
      trigger: "pull",
      description: "Barnacled women pull cockle and seaweed up from the sea earth.",
      agent: ["barnacled women"],
      patient: ["cockle and seaweed"],
      location: "Jeju",
      time: "",
      paragraph_index: 0,
      image_index: 0,
      scene_index: 0,
    },
    {
      id: "event-2",
      order: 1,
      trigger: "learn",
      description: "Grandmothers, aunts, cousins, and mothers learn to breathe underwater.",
      agent: ["grandmothers", "aunts", "cousins", "mothers"],
      patient: ["breathing underwater"],
      location: "underwater",
      time: "",
      paragraph_index: 1,
      image_index: 1,
      scene_index: 1,
    },
    {
      id: "event-3",
      order: 2,
      trigger: "teach",
      description: "The mother teaches the narrator how to take anger out on stone.",
      agent: ["mother"],
      patient: ["the narrator"],
      location: "front steps",
      time: "childhood",
      paragraph_index: 2,
      image_index: 2,
      scene_index: 2,
    },
  ],
  scenes: [
    { id: "scene-1", order: 0, title: "Sea harvest", image_path: "", text: "Women harvest from the sea." },
    { id: "scene-2", order: 1, title: "Learning breath", image_path: "", text: "Generations learn underwater skill." },
    { id: "scene-3", order: 2, title: "Anger lesson", image_path: "", text: "A mother teaches a child how to hold anger." },
  ],
};



const puzzleImports = createPuzzleImports({
  els,
  renderGame,
  setStatus,
  state,
});

const puzzleRenderer = createPuzzleRenderer({
  DISTRACTOR_OPTION_RATE,
  applyPuzzleBoardZoom: (...args) => puzzleInteractions.applyPuzzleBoardZoom(...args),
  clearSlotConnection: (...args) => puzzleInteractions.clearSlotConnection(...args),
  connectedPieceForTarget: (...args) => puzzleInteractions.connectedPieceForTarget(...args),
  connectedSlotsForPiece: (...args) => puzzleInteractions.connectedSlotsForPiece(...args),
  connectionAnchorPoint,
  cssEscape,
  edgeCurve,
  els,
  enablePuzzlePieceMovement: (...args) => puzzleInteractions.enablePuzzlePieceMovement(...args),
  escapeHtml,
  escapeRegExp,
  normalizeComparableText: (...args) => puzzleScoring.normalizeComparableText(...args),
  normalizeList: (...args) => puzzleImports.normalizeList(...args),
  notifyPuzzleProgressChanged: (...args) => puzzleProgress.notifyPuzzleProgressChanged(...args),
  pointOnCubic,
  pointRect,
  rectAnchor,
  rectCenter,
  relativePoint,
  resetEmptyDropzones: (...args) => puzzleInteractions.resetEmptyDropzones(...args),
  state,
});

const puzzleInteractions = createPuzzleInteractions({
  BOARD_MIN_SIDE,
  BOARD_ZOOM_FLOOR,
  BOARD_ZOOM_MAX,
  BOARD_ZOOM_STEP,
  argumentGraphScale: (...args) => puzzleRenderer.argumentGraphScale(...args),
  clamp,
  clearSlotScore: (...args) => puzzleRenderer.clearSlotScore(...args),
  createStoryEventCluster: (...args) => puzzleRenderer.createStoryEventCluster(...args),
  cssEscape,
  els,
  eventArguments: (...args) => puzzleRenderer.eventArguments(...args),
  eventById: (...args) => puzzleRenderer.eventById(...args),
  notifyPuzzleProgressChanged: (...args) => puzzleProgress.notifyPuzzleProgressChanged(...args),
  pointInRect,
  puzzleIsInteractive: (...args) => puzzleRenderer.puzzleIsInteractive(...args),
  state,
  updateAllArgumentGraphs: (...args) => puzzleRenderer.updateAllArgumentGraphs(...args),
});

const puzzleProgress = createPuzzleProgress({
  allPuzzlePieces: (...args) => puzzleInteractions.allPuzzlePieces(...args),
  argumentById: (...args) => puzzleRenderer.argumentById(...args),
  clearPieceConnections: (...args) => puzzleInteractions.clearPieceConnections(...args),
  connectSlotToPiece: (...args) => puzzleInteractions.connectSlotToPiece(...args),
  connectedPieceForSlot: (...args) => puzzleInteractions.connectedPieceForSlot(...args),
  createPlacedEventCluster: (...args) => puzzleInteractions.createPlacedEventCluster(...args),
  dropzoneForArgument: (...args) => puzzleInteractions.dropzoneForArgument(...args),
  els,
  eventArguments: (...args) => puzzleRenderer.eventArguments(...args),
  eventById: (...args) => puzzleRenderer.eventById(...args),
  placePieceInSlot: (...args) => puzzleInteractions.placePieceInSlot(...args),
  relationLabel: (...args) => puzzleRenderer.relationLabel(...args),
  resetEmptyDropzones: (...args) => puzzleInteractions.resetEmptyDropzones(...args),
  setEventClusterBoardPosition: (...args) => puzzleInteractions.setEventClusterBoardPosition(...args),
  sortedGameEvents: (...args) => puzzleRenderer.sortedGameEvents(...args),
  state,
  storyBoardGraph: (...args) => puzzleInteractions.storyBoardGraph(...args),
  updateAllArgumentGraphs: (...args) => puzzleRenderer.updateAllArgumentGraphs(...args),
});

const puzzleScoring = createPuzzleScoring({
  clamp,
});

const puzzleBridge = createPuzzleBridge({
  allPuzzlePieces: puzzleInteractions.allPuzzlePieces,
  applyPuzzleProgress: puzzleProgress.applyPuzzleProgress,
  argumentById: puzzleRenderer.argumentById,
  connectedPieceForSlot: puzzleInteractions.connectedPieceForSlot,
  dropzoneForArgument: puzzleInteractions.dropzoneForArgument,
  els,
  eventArguments: puzzleRenderer.eventArguments,
  eventById: puzzleRenderer.eventById,
  exportPuzzleProgress: puzzleProgress.exportPuzzleProgress,
  relationLabel: puzzleRenderer.relationLabel,
  renderGame,
  setOptionsCollapsed,
  setPuzzleBoardZoom: puzzleInteractions.setPuzzleBoardZoom,
  setPuzzleSidePanelCollapsed,
  setSetupCollapsed,
  sortedGameEvents: puzzleRenderer.sortedGameEvents,
  state,
  syncPuzzleBoardLayout: puzzleInteractions.syncPuzzleBoardLayout,
});

const { hydrateImageUrls, bindPuzzleImportControls } = puzzleImports;

const { chooseMissingArguments, renderStory, renderStoryboard, renderPuzzle, clearAllNodeScores, renderNodeScore, renderReview } = puzzleRenderer;

const { roundPuzzleZoom, syncPuzzleBoardLayout, bindPuzzleViewportControls, observePuzzleLayout } = puzzleInteractions;

const { buildGroundTruthGraph, buildPlayerGraphFromBoard } = puzzleProgress;

const { scoreGraphs } = puzzleScoring;

const { installPuzzleWindowInterfaces } = puzzleBridge;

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
    interactionEnabled: options.interactionEnabled !== false && !options.solutionMode,
  };
  state.game = hydrateImageUrls(game);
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
    : "Complete the whole story graph";
  els.puzzleBoardTitle.textContent = state.puzzleRenderOptions.solutionMode
    ? "Teacher Solution Board"
    : "MOSAIC Board";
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






bindPuzzleImportControls();

els.demoButton.addEventListener("click", () => renderGame(demoGame));
els.toggleStoryboardButton.addEventListener("click", () => {
  els.storyboard.classList.toggle("hidden");
  els.toggleStoryboardButton.textContent = els.storyboard.classList.contains("hidden") ? "Show images" : "Hide images";
});
function setSetupCollapsed(collapsed) {
  document.body.classList.toggle("setup-collapsed", collapsed);
  els.setupPanel.hidden = collapsed;
  els.toggleSetupButton.textContent = collapsed ? "Single-player upload" : "Hide upload";
  els.toggleSetupButton.setAttribute("aria-expanded", String(!collapsed));
  requestAnimationFrame(syncPuzzleBoardLayout);
}

function setOptionsCollapsed(collapsed) {
  document.body.classList.toggle("options-collapsed", collapsed);
  els.optionsPanel.hidden = collapsed;
  els.toggleOptionsButton.textContent = collapsed ? "Show options" : "Hide options";
  els.toggleOptionsButton.setAttribute("aria-expanded", String(!collapsed));
  requestAnimationFrame(syncPuzzleBoardLayout);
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

  requestAnimationFrame(syncPuzzleBoardLayout);
}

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
bindPuzzleViewportControls();

document.querySelectorAll(".mode-tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".mode-tab").forEach((tab) => tab.classList.remove("active"));
    document.querySelectorAll(".mode-view").forEach((view) => view.classList.remove("active"));
    button.classList.add("active");
    document.querySelector(`#${button.dataset.mode}Mode`).classList.add("active");
    requestAnimationFrame(syncPuzzleBoardLayout);
  });
});

observePuzzleLayout();

installPuzzleWindowInterfaces();

setSetupCollapsed(true);
setOptionsCollapsed(true);
renderGame(demoGame);
// The board stays hidden behind the login landing page; don't run the clock yet.
stopPuzzleTimer();
