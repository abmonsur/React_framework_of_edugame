import { renderMoveHistory } from "./client/multiplayer/move-history.js";
"use strict";

// The matching URL guarantees the puzzle entry runs before multiplayer,
// including when both entries are requested independently by index.html.
import "./app.js?v=80";
import { createMultiplayerPuzzleProgress } from "./client/puzzle/progress.js";
import { createMultiplayerPuzzleBridge } from "./client/puzzle/multiplayer-bridge.js";
import { createSharedGraph } from "./client/graphs/shared.js";
import { createSubmissionGraph, SUBMISSION_BOARD_ZOOM_STEP } from "./client/graphs/submission.js";
import { createProposals } from "./client/multiplayer/proposals.js";
import { createComparisonController } from "./client/comparison/controller.js";
import { createComparisonModel } from "./client/comparison/model.js";
import { createComparisonSubmissions } from "./client/comparison/submissions.js";
import { createGraphEventComparison } from "./client/comparison/graph-event.js";
import { createSourceComparison } from "./client/comparison/source.js";
import { createWorkspaceNavigation } from "./client/workspace/navigation.js";
import { createPhaseControls, phaseLabel } from "./client/workspace/phases.js";
import { createDiscussion } from "./client/multiplayer/discussion.js";
import { createChat } from "./client/multiplayer/chat.js";
import { createCorrectionsResults } from "./client/multiplayer/corrections-results.js";
import { createApiClient } from "./client/core/api.js";
import { createAuthentication } from "./client/session/authentication.js";
import { createGraphPresentation } from "./client/graphs/presentation.js";
import { createSessionPlayers } from "./client/session/players.js";
import { createGameSession } from "./client/session/games.js";
import { createMultiplayerState } from "./client/core/state.js";
import {
  collectMultiplayerElements, formData, cssEscape, escapeMultiplayerHtml as escapeHtml,
} from "./client/core/dom.js";
import {
  safeStorageGet,
  clearLegacySessionStorage,
} from "./client/core/storage.js";
import { createMultiplayerFeedback } from "./client/workspace/feedback.js";
import {
  submissionRectCenter, submissionMidpoint, submissionRectAnchor,
  submissionConnectionAnchorPoint, submissionEdgeCurve, submissionPointOnCubic,
  createSvgElement, appendSvgArrowMarker, clampNumber, pointInDomRect,
} from "./client/graphs/geometry.js";

(() => {

  const state = createMultiplayerState(safeStorageGet);
  const els = collectMultiplayerElements();
  const { setStatus, showToast, closeToast } = createMultiplayerFeedback(els);

  if (!els.authView) return;

  const { nodeLabel, edgeLabel } = createGraphPresentation({ state });

  clearLegacySessionStorage();

  const { api, discoverApiBase } = createApiClient({
    state, setStatus,
    handleSessionExpired: () => handleSessionExpired(),
  });
  const { loadGames, closeGameView, stopPolling, renderGameList, refreshSession, bindGameSessionForms, bindEndGameButton, invalidateGameLoads } = createGameSession({
    state, els, api, setStatus, showToast, renderGame,
    prepareExplicitPuzzleRefresh: (...args) => multiplayerPuzzleBridge.prepareExplicitPuzzleRefresh(...args),
    renderAuthState: () => renderAuthState(), showHomeView: () => showHomeView(),
    roleIsTeacher, phaseLabel, formData, resetForm: (...args) => proposals.resetForm(...args),
  });
  const {
    renderAuthState, handleSessionExpired, restoreAuthentication,
    bindAuthenticationDialogs, bindAuthenticationForms,
  } = createAuthentication({
    state, els, api, setStatus, loadGames, stopPolling, invalidateGameLoads,
    renderGame, showHomeView: () => showHomeView(), syncSubmitPuzzleButton: (...args) => multiplayerPuzzleBridge.syncSubmitPuzzleButton(...args), formData,
  });

  const {
    studentPlayers, playerColor, renderHeaderPlayers, renderAssignments,
    bindHeaderPlayerToggle, bindPlayerOutsideClick,
  } = createSessionPlayers({
    state, els, api, loadGames, renderGame, setStatus, roleIsTeacher, escapeHtml,
  });

  const { showHomeView, renderWorkspaceTabs, renderWorkspacePanels, showGameWorkspace, bindWorkspaceNavigation, bindLobbyNavigation, getActiveWorkspaceTab, bindJoinCodeCopy } = createWorkspaceNavigation({
    state, els,
    roleIsTeacher, closeGameView, loadGames, renderGameList, setStatus,
    refreshSession, rememberWorkspacePuzzle: () => multiplayerPuzzleBridge.rememberTeacherBoardViewport(), syncWorkspacePuzzle: () => syncImportedPuzzleBoard(), setPrivateBoardMode: (...args) => multiplayerPuzzleBridge.setPrivateBoardMode(...args), renderComparisonView: (...args) => renderComparisonView(...args),
  });
  const { renderPhaseProgress, renderPhaseDropdown, maybeOpenPhaseHelpForPhase, renderPhaseControls, bindPhaseHelpControls, bindPhaseTransitions } = createPhaseControls({ state, els, roleIsTeacher, api, renderGame, setStatus, escapeHtml });
  const { discussionEventIdForNode, discussionEventLabel, discussionFocusEventId, discussionItemForEvent, renderDiscussionPriorities } = createDiscussion({
    state, els, api, renderGame, setStatus, roleIsTeacher, userName,
    nodeLabel, edgeLabel, scoreStatusLabel: (...args) => sharedGraph.scoreStatusLabel(...args), graphScoreForPhase: (...args) => sharedGraph.graphScoreForPhase(...args), missingDiscussionEdgeId: (...args) => sharedGraph.missingDiscussionEdgeId(...args), escapeHtml,
  });
  const { renderChat, bindChatToggle, bindChatMessages } = createChat({
    state, els, api, renderGame, setStatus, roleIsTeacher, userName, phaseLabel,
    formData, resetForm: (...args) => proposals.resetForm(...args), syncLayoutAfterChatDockChange: (...args) => sharedGraph.syncLayoutAfterChatDockChange(...args),
  });
  const { renderScoring, stat, renderCorrections } = createCorrectionsResults({
    state, els, api, renderGame, setStatus, userName, edgeLabel, escapeHtml,
    graphScoreForPhase: (...args) => sharedGraph.graphScoreForPhase(...args), renderDiscussionPriorities,
  });

  const proposals = createProposals({
    api,
    createProposalGraphPreview: (...args) => submissionGraph.createProposalGraphPreview(...args),
    createSubmittedPuzzleGraph: (...args) => submissionGraph.createSubmittedPuzzleGraph(...args),
    preserveProposalViewports: () => submissionGraph.preserveProposalViewports(),
    els,
    escapeHtml,
    formData,
    nodeLabel,
    edgeLabel,
    renderComparisonView: (...args) => comparisonController.renderComparisonView(...args),
    renderGame,
    roleIsTeacher,
    saveCurrentPuzzleProgress: (...args) => multiplayerPuzzleProgress.saveCurrentPuzzleProgress(...args),
    setStatus,
    showToast,
    stat,
    state,
    userName,
  });
  const comparisonController = createComparisonController({
    analyzeGraphAlternatives: (...args) => comparisonModel.analyzeGraphAlternatives(...args),
    comparisonAlternatives: (...args) => comparisonModel.comparisonAlternatives(...args),
    comparisonStat: (...args) => comparisonGraphEvent.comparisonStat(...args),
    createAllSubmissionsComparisonPreview: (...args) => comparisonSubmissions.createAllSubmissionsComparisonPreview(...args),
    createComparisonAlternativeList: (...args) => comparisonSubmissions.createComparisonAlternativeList(...args),
    createComparisonBaseSelect: (...args) => comparisonSubmissions.createComparisonBaseSelect(...args),
    createEventLens: (...args) => comparisonGraphEvent.createEventLens(...args),
    createGraphicalLens: (...args) => comparisonGraphEvent.createGraphicalLens(...args),
    createSourceLens: (...args) => comparisonSource.createSourceLens(...args),
    els,
    getActiveWorkspaceTab: () => getActiveWorkspaceTab(),
    latestSubmissionAlternatives: (...args) => comparisonSubmissions.latestSubmissionAlternatives(...args),
    roleIsTeacher,
    selectedComparisonAlternatives: (...args) => comparisonSubmissions.selectedComparisonAlternatives(...args),
    state,
    syncComparisonSelection: (...args) => comparisonSubmissions.syncComparisonSelection(...args),
  });
  const comparisonModel = createComparisonModel({
    comparisonGraphLayout: (...args) => comparisonGraphEvent.comparisonGraphLayout(...args),
    discussionEventIdForNode,
    discussionEventLabel,
    graphEdgesFromChange: (...args) => submissionGraph.graphEdgesFromChange(...args),
    graphEdgesFromPuzzleSubmission: (...args) => submissionGraph.graphEdgesFromPuzzleSubmission(...args),
    nodeLabel,
    relationLabelForPuzzleRole: (...args) => multiplayerPuzzleProgress.relationLabelForPuzzleRole(...args),
    state,
    submittedEventIdForSlotId: (...args) => submissionGraph.submittedEventIdForSlotId(...args),
    submittedRoleLabel: (...args) => submissionGraph.submittedRoleLabel(...args),
    userName,
  });
  const comparisonSubmissions = createComparisonSubmissions({
    SUBMISSION_BOARD_ZOOM_STEP,
    analyzeGraphAlternatives: (...args) => comparisonModel.analyzeGraphAlternatives(...args),
    appendSvgArrowMarker,
    appendSvgLabel: (...args) => sharedGraph.appendSvgLabel(...args),
    applySubmissionReviewZoom: (...args) => submissionGraph.applySubmissionReviewZoom(...args),
    comparisonAlternativeColor: (...args) => comparisonGraphEvent.comparisonAlternativeColor(...args),
    comparisonDirectionKey: (...args) => comparisonModel.comparisonDirectionKey(...args),
    comparisonEdgeKey: (...args) => comparisonModel.comparisonEdgeKey(...args),
    comparisonEdges: (...args) => comparisonModel.comparisonEdges(...args),
    comparisonGraphLayout: (...args) => comparisonGraphEvent.comparisonGraphLayout(...args),
    comparisonNodeIds: (...args) => comparisonModel.comparisonNodeIds(...args),
    comparisonNodeSortKey: (...args) => comparisonModel.comparisonNodeSortKey(...args),
    createLensEmptyState: (...args) => comparisonGraphEvent.createLensEmptyState(...args),
    createPlayerLegend: (...args) => comparisonGraphEvent.createPlayerLegend(...args),
    createPuzzlePieceValue: (...args) => submissionGraph.createPuzzlePieceValue(...args),
    createSubmissionBoardZoomControls: (...args) => submissionGraph.createSubmissionBoardZoomControls(...args),
    createSubmittedPuzzleEdges: (...args) => submissionGraph.createSubmittedPuzzleEdges(...args),
    createSvgElement,
    edgeFromPuzzleSlot: (...args) => multiplayerPuzzleProgress.edgeFromPuzzleSlot(...args),
    edgeLabel,
    els,
    escapeHtml,
    fallbackComparisonSlot: (...args) => comparisonModel.fallbackComparisonSlot(...args),
    mergeComparisonPuzzleEvent: (...args) => comparisonModel.mergeComparisonPuzzleEvent(...args),
    nodeLabel,
    nextSubmissionBoardRenderCount: (...args) => submissionGraph.nextSubmissionBoardRenderCount(...args),
    normalizeComparisonPuzzleEvent: (...args) => comparisonModel.normalizeComparisonPuzzleEvent(...args),
    puzzleRoleFromSlotId: (...args) => comparisonModel.puzzleRoleFromSlotId(...args),
    renderComparisonView: (...args) => comparisonController.renderComparisonView(...args),
    sceneForSubmittedEvent: (...args) => submissionGraph.sceneForSubmittedEvent(...args),
    setSubmissionReviewZoom: (...args) => submissionGraph.setSubmissionReviewZoom(...args),
    bindSubmissionZoomWheel: (...args) => submissionGraph.bindSubmissionZoomWheel(...args),
    sortedSubmissionSlots: (...args) => submissionGraph.sortedSubmissionSlots(...args),
    startSubmissionBoardPan: (...args) => submissionGraph.startSubmissionBoardPan(...args),
    state,
    studentPlayers,
    submissionReviewZoom: (...args) => submissionGraph.submissionReviewZoom(...args),
    submittedEventIdForSlotId: (...args) => submissionGraph.submittedEventIdForSlotId(...args),
    submittedFallbackEvent: (...args) => submissionGraph.submittedFallbackEvent(...args),
    submittedPieceInfoById: (...args) => submissionGraph.submittedPieceInfoById(...args),
    submittedPuzzleProgress: (...args) => submissionGraph.submittedPuzzleProgress(...args),
    submittedRoleLabel: (...args) => submissionGraph.submittedRoleLabel(...args),
    submittedSlotEdgeId: (...args) => submissionGraph.submittedSlotEdgeId(...args),
    suppressSubmissionBoardClick: (...args) => submissionGraph.suppressSubmissionBoardClick(...args),
    syncSubmittedPuzzleBoardStage: (...args) => submissionGraph.syncSubmittedPuzzleBoardStage(...args),
    updateSubmittedPuzzleEdges: (...args) => submissionGraph.updateSubmittedPuzzleEdges(...args),
    userName,
  });
  const comparisonGraphEvent = createGraphEventComparison({
    appendSvgArrowMarker,
    comparisonEdges: (...args) => comparisonModel.comparisonEdges(...args),
    createSvgElement,
    discussionEventIdForNode,
    escapeHtml,
    nodeLabel,
    playerColor,
    renderComparisonView: (...args) => comparisonController.renderComparisonView(...args),
    sceneForSubmittedEvent: (...args) => submissionGraph.sceneForSubmittedEvent(...args),
    state,
  });
  const comparisonSource = createSourceComparison({
    comparisonEvidenceKeywords: (...args) => comparisonModel.comparisonEvidenceKeywords(...args),
    comparisonEvidenceScore: (...args) => comparisonModel.comparisonEvidenceScore(...args),
    comparisonEvidenceSources: (...args) => comparisonModel.comparisonEvidenceSources(...args),
    comparisonSnippet: (...args) => comparisonModel.comparisonSnippet(...args),
    comparisonStatusLabel: (...args) => comparisonModel.comparisonStatusLabel(...args),
    comparisonVisualClass: (...args) => comparisonModel.comparisonVisualClass(...args),
    createLensEmptyState: (...args) => comparisonGraphEvent.createLensEmptyState(...args),
    discussionEventIdForNode,
    edgeLabel,
    escapeHtml,
  });
  const { populateNodeAndEdgeControls, renderProposals, bindProposalHelp, bindProposalForms } = proposals;
  const { syncHighlightGuide, renderComparisonView, bindComparisonControls } = comparisonController;

const multiplayerPuzzleProgress = createMultiplayerPuzzleProgress({
  api,
  collaborativePuzzleDisplayProgress: (...args) => multiplayerPuzzleBridge.collaborativePuzzleDisplayProgress(...args),
  roleIsTeacher,
  setStatus,
  state,
  usesCollaborativePuzzleBoard: (...args) => multiplayerPuzzleBridge.usesCollaborativePuzzleBoard(...args),
});

const multiplayerPuzzleBridge = createMultiplayerPuzzleBridge({
  getActiveWorkspaceTab,
  renderGame,
  collaborativeProgressChange: (...args) => sharedGraph.collaborativeProgressChange(...args),
  els,
  puzzleProgressSignature: (...args) => multiplayerPuzzleProgress.puzzleProgressSignature(...args),
  restorePuzzleProgressForCurrentBoard: (...args) => multiplayerPuzzleProgress.restorePuzzleProgressForCurrentBoard(...args),
  roleIsTeacher,
  schedulePuzzleProgressSave: (...args) => multiplayerPuzzleProgress.schedulePuzzleProgressSave(...args),
  setSharedGraphZoomControlsVisible: (...args) => sharedGraph.setSharedGraphZoomControlsVisible(...args),
  setStatus,
  state,
  userName,
});

const sharedGraph = createSharedGraph({
  sharedPuzzleInteractionActive: () => multiplayerPuzzleBridge.sharedPuzzleInteractionActive(),
  api,
  appendSvgArrowMarker,
  canEditCollaborativePuzzleBoard: (...args) => multiplayerPuzzleBridge.canEditCollaborativePuzzleBoard(...args),
  clampNumber,
  collaborativePuzzleDisplayProgress: (...args) => multiplayerPuzzleBridge.collaborativePuzzleDisplayProgress(...args),
  createSvgElement,
  cssEscape,
  discussionEventIdForNode,
  discussionFocusEventId,
  discussionItemForEvent,
  edgeFromPuzzleSlot: (...args) => multiplayerPuzzleProgress.edgeFromPuzzleSlot(...args),
  els,
  escapeHtml,
  nodeLabel,
  pointInDomRect,
  puzzleProgressSlotMap: (...args) => multiplayerPuzzleProgress.puzzleProgressSlotMap(...args),
  renderGame,
  restorePuzzleProgressForCurrentBoard: (...args) => multiplayerPuzzleProgress.restorePuzzleProgressForCurrentBoard(...args),
  roleIsTeacher,
  sceneForSubmittedEvent: (...args) => submissionGraph.sceneForSubmittedEvent(...args),
  setStatus,
  state,
  submissionEdgeCurve,
  submissionPointOnCubic,
  submissionRectAnchor,
  submissionRectCenter,
  syncSubmittedPuzzleBoardStage: (...args) => submissionGraph.syncSubmittedPuzzleBoardStage(...args),
  toggleSharedPuzzleSidePanel: (...args) => multiplayerPuzzleBridge.toggleSharedPuzzleSidePanel(...args),
  updateSubmittedPuzzleEdges: (...args) => submissionGraph.updateSubmittedPuzzleEdges(...args),
  userName,
  usesCollaborativePuzzleBoard: (...args) => multiplayerPuzzleBridge.usesCollaborativePuzzleBoard(...args),
  usesPrivatePuzzleBoard: (...args) => multiplayerPuzzleBridge.usesPrivatePuzzleBoard(...args),
  usesPuzzleBoardSharedGraph: (...args) => multiplayerPuzzleBridge.usesPuzzleBoardSharedGraph(...args),
});

const submissionGraph = createSubmissionGraph({
  renderGame,
  appendSvgArrowMarker,
  appendSvgLabel: (...args) => sharedGraph.appendSvgLabel(...args),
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
});

const { usesPrivatePuzzleBoard, syncSubmitPuzzleButton, syncImportedPuzzleBoard, usesCollaborativePuzzleBoard, bindMultiplayerPuzzleProgress } = multiplayerPuzzleBridge;

const { syncCollaborativeMoveSubmitButton, renderGraph, renderNodeDetail, bindSharedGraphCanvas, bindSharedGraphControls, bindConstructionControls, observeMultiplayerGraphLayout } = sharedGraph;

  function roleIsTeacher() {
    return state.user?.role === "teacher";
  }

  function userName(userId) {
    return state.game?.players.find((user) => user.id === userId)?.username || userId;
  }

  async function boot() {
    bindEvents();
    bindMultiplayerPuzzleProgress();
    syncSubmitPuzzleButton();
    const apiReady = await discoverApiBase();
    if (!apiReady) {
      renderAuthState();
      setStatus("Shared multiplayer server is not reachable. Start it with node server.js and open the URL it prints.", true);
      return;
    }

    await restoreAuthentication();
  }

  function bindEvents() {
    bindAuthenticationDialogs();
    els.toastClose?.addEventListener("click", closeToast);
    bindChatToggle();
    bindSharedGraphCanvas();
    bindProposalHelp();

    bindSharedGraphControls();
    bindAuthenticationForms();
    bindHeaderPlayerToggle();
    bindJoinCodeCopy();
    bindPlayerOutsideClick();
    bindWorkspaceNavigation();
    bindPhaseHelpControls();
    bindLobbyNavigation();
    bindComparisonControls();

    bindGameSessionForms();

    bindPhaseTransitions();
    bindEndGameButton();

    bindConstructionControls();
    bindProposalForms();

    bindChatMessages();
  }

  function renderGame({ explicitRefresh = false } = {}) {
    renderMoveHistory(state.game);
    sharedGraph.observeRemoteGraphContent();
    document.body.classList.toggle("mp-in-game", Boolean(state.user && state.game));
    // The lower puzzle shell is private: teachers use it for setup preview,
    // students use it only during Initial Proposals.
    const boardVisible = Boolean(state.user && usesPrivatePuzzleBoard());
    document.body.classList.toggle("mp-has-puzzle", boardVisible);
    document.body.classList.toggle("mp-phase-final", state.game?.phase === "final_results");
    document.body.classList.toggle("mp-phase-discussion", state.game?.phase === "scoring_discussion");
    document.body.classList.toggle("mp-phase-initial-proposals", state.game?.phase === "initial_proposals" || state.game?.phase === "collaborative_construction");
    document.body.classList.toggle("mp-collaborative-puzzle", usesCollaborativePuzzleBoard());
    els.sharedPuzzleLayout?.classList.toggle("mp-shared-puzzle-live", usesCollaborativePuzzleBoard());
    renderHeaderPlayers();
    // Students must not sit on the Review tab (the answer key) during live play.
    if (state.user?.role === "student" && state.game && state.game.phase !== "final_results") {
      const reviewActive = document.querySelector("#reviewMode")?.classList.contains("active");
      if (reviewActive) document.querySelector('.mode-tab[data-mode="puzzle"]')?.click();
    }
    if (!state.game) {
      els.workspace.hidden = true;
      state.pendingCollaborativeMove = null;
      syncCollaborativeMoveSubmitButton();
      if (els.phaseControlRow) {
        els.phaseControlRow.hidden = true;
      }
      document.body.classList.remove("mp-chat-docked");
      document.body.classList.remove("mp-chat-collapsed");
      document.body.classList.remove("mp-collaborative-puzzle");
      els.sharedPuzzleLayout?.classList.remove(
        "mp-shared-puzzle-live"
      );
      if (els.resetConstructionButton) {
        els.resetConstructionButton.hidden = true;
      }
      syncSubmitPuzzleButton();
      syncHighlightGuide();
      return;
    }
    showGameWorkspace();
    els.gameTitle.textContent = state.game.title;
    els.joinCode.textContent = state.game.joinCode;
    renderPhaseProgress();
    renderPhaseDropdown();
    renderWorkspaceTabs({ preserveActiveTab: explicitRefresh });
    renderPhaseControls();
    syncSubmitPuzzleButton();
    if (els.resetConstructionButton) {
      const collaborativePhase = state.game.phase === "collaborative_construction";
      const teacherReset = roleIsTeacher();
      els.resetConstructionButton.textContent = teacherReset ? "Reset Board" : "Undo last move";
      els.resetConstructionButton.hidden = !collaborativePhase;
      els.resetConstructionButton.disabled = collaborativePhase && !teacherReset
        && state.game.collaborativeConstructionUndoAvailable === false;
      els.resetConstructionButton.title = teacherReset
        ? "Reset the entire collaborative board"
        : "Undo the most recent collaborative construction move";
    }
    syncCollaborativeMoveSubmitButton();
    syncHighlightGuide();
    if (els.proposalsTitle) {
      els.proposalsTitle.textContent = "Proposals";
    }
    const turnPhase = ["collaborative_construction", "corrections"].includes(state.game.phase);
    els.turnSummary.hidden = !turnPhase;
    const myTurn = turnPhase && state.game.currentTurnUserId === state.user?.id;
    els.turnSummary.classList.toggle("your-turn", myTurn);
    if (myTurn) {
      els.turnSummary.textContent = state.game.phase === "corrections"
        ? "Your turn — pick a correction below"
        : "Your turn — build one connection on the shared puzzle board";
    } else {
      els.turnSummary.textContent = turnPhase && state.game.currentTurnUserId
        ? `Waiting for ${userName(state.game.currentTurnUserId)}`
        : "";
    }

    renderAssignments();
    populateNodeAndEdgeControls();
    const preserveSharedBoard = multiplayerPuzzleBridge.preserveRefreshSharedBoard()
      || multiplayerPuzzleBridge.preserveInteractingSharedBoard();
    if (!preserveSharedBoard) renderGraph();
    syncImportedPuzzleBoard();
    renderNodeDetail();
    renderProposals();
    renderScoring();
    renderCorrections();
    renderChat();
    renderWorkspacePanels();
    maybeOpenPhaseHelpForPhase();
    sharedGraph.focusRemoteGraphContent({ skip: preserveSharedBoard });
  }

  multiplayerPuzzleBridge.bindSharedInteractionCompletion();
  observeMultiplayerGraphLayout();

  boot();
})();
