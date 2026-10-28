import { createReactPuzzleReference } from "./client/puzzle/react-adapter.js";
import { createPuzzleController } from "./client/puzzle/controller.js";
import { demoGame } from "./client/puzzle/demo.js";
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
const BOARD_ZOOM_MAX = 1.5;
const BOARD_ZOOM_STEP = 0.1;
const BOARD_MIN_SIDE = 2800;
const DISTRACTOR_OPTION_RATE = 0.2;

const puzzleImports = createPuzzleImports({
  els,
  renderGame: (...args) => puzzleController.renderGame(...args),
  setStatus,
  state,
});

const puzzleRenderer = createPuzzleRenderer({
  cancelActiveInteractions: (...args) => puzzleInteractions.cancelActiveInteractions(...args),
  scheduleArgumentGraphUpdate: (...args) => puzzleInteractions.scheduleArgumentGraphUpdate(...args),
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
  scheduleArgumentGraphUpdate: (...args) => puzzleInteractions.scheduleArgumentGraphUpdate(...args),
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

const puzzleController = createPuzzleController({
  BOARD_ZOOM_FLOOR,
  BOARD_ZOOM_MAX,
  buildGroundTruthGraph: puzzleProgress.buildGroundTruthGraph,
  buildPlayerGraphFromBoard: puzzleProgress.buildPlayerGraphFromBoard,
  chooseMissingArguments: puzzleRenderer.chooseMissingArguments,
  clamp,
  clearAllNodeScores: puzzleRenderer.clearAllNodeScores,
  els,
  hydrateImageUrls: puzzleImports.hydrateImageUrls,
  renderNodeScore: puzzleRenderer.renderNodeScore,
  renderPuzzle: puzzleRenderer.renderPuzzle,
  renderReview: puzzleRenderer.renderReview,
  renderStoryboard: puzzleRenderer.renderStoryboard,
  renderStory: puzzleRenderer.renderStory,
  roundPuzzleZoom: puzzleInteractions.roundPuzzleZoom,
  scoreGraphs: puzzleScoring.scoreGraphs,
  setPuzzleRenderTargets,
  setScore,
  setStatus,
  state,
  syncPuzzleBoardLayout: puzzleInteractions.syncPuzzleBoardLayout,
});

const {
  bindPuzzleControls, bindPuzzleModeTabs, renderGame,
  setOptionsCollapsed, setPuzzleSidePanelCollapsed, setSetupCollapsed, stopPuzzleTimer,
} = puzzleController;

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

const { bindPuzzleImportControls } = puzzleImports;
const { bindPuzzleViewportControls, observePuzzleLayout } = puzzleInteractions;
const { installPuzzleWindowInterfaces } = puzzleBridge;

bindPuzzleImportControls();
els.demoButton.addEventListener("click", () => renderGame(demoGame));
bindPuzzleControls();
bindPuzzleViewportControls();
bindPuzzleModeTabs();
observePuzzleLayout();

installPuzzleWindowInterfaces();
if (window.mosaicReactBridge?.ownsPrivatePuzzle) {
  window.mosaicPuzzleReference = createReactPuzzleReference({ createPuzzleRenderer, createPuzzleInteractions,
    normalizeList: puzzleImports.normalizeList, normalizeComparableText: puzzleScoring.normalizeComparableText,
    escapeRegExp, escapeHtml, geometry: { rectCenter, rectAnchor, edgeCurve, pointOnCubic }, renderer: puzzleRenderer });
}

setSetupCollapsed(true);
setOptionsCollapsed(true);
renderGame(demoGame);
// The board stays hidden behind the login landing page; don't run the clock yet.
stopPuzzleTimer();
