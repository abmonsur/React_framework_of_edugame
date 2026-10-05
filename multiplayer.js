"use strict";

// The matching URL guarantees the puzzle entry runs before multiplayer,
// including when both entries are requested independently by index.html.
import "./app.js?v=80";
import { createMultiplayerPuzzleProgress } from "./client/puzzle/progress.js";
import { createMultiplayerPuzzleBridge } from "./client/puzzle/multiplayer-bridge.js";
import { createSharedGraph } from "./client/graphs/shared.js";
import { createSubmissionGraph } from "./client/graphs/submission.js";
import { createProposals } from "./client/multiplayer/proposals.js";
import { createComparisonController } from "./client/comparison/controller.js";
import { createComparisonModel } from "./client/comparison/model.js";
import { createComparisonSubmissions } from "./client/comparison/submissions.js";
import { createGraphEventComparison } from "./client/comparison/graph-event.js";
import { createSourceComparison } from "./client/comparison/source.js";
import { createWorkspaceNavigation } from "./client/workspace/navigation.js";
import { createPhaseControls, PHASE_LABELS, PHASE_ORDER, phaseLabel } from "./client/workspace/phases.js";
import { createDiscussion } from "./client/multiplayer/discussion.js";
import { createChat } from "./client/multiplayer/chat.js";
import { createCorrectionsResults } from "./client/multiplayer/corrections-results.js";
import { createApiClient } from "./client/core/api.js";
import { createAuthentication, setFormPending } from "./client/session/authentication.js";
import { createGameSession } from "./client/session/games.js";
import { createMultiplayerState } from "./client/core/state.js";
import {
  collectMultiplayerElements, cssEscape, escapeMultiplayerHtml as escapeHtml,
} from "./client/core/dom.js";
import {
  LOCAL_STORE_KEY, safeStorageGet, safeStorageSet, safeStorageRemove,
  clearLegacySessionStorage,
} from "./client/core/storage.js";
import {
  createMultiplayerFeedback, sharedServerStatus,
} from "./client/workspace/feedback.js";
import {
  submissionRectCenter, submissionMidpoint, submissionRectAnchor,
  submissionConnectionAnchorPoint, submissionEdgeCurve, submissionPointOnCubic,
  createSvgElement, appendSvgArrowMarker, clampNumber, pointInDomRect,
} from "./client/graphs/geometry.js";

(() => {
  const CLIENT_BUILD_ID = "shared-puzzle-board-v44";
  const SUBMISSION_BOARD_ZOOM_MIN = 0.5;
  const SUBMISSION_BOARD_ZOOM_MAX = 2.4;
  const SUBMISSION_BOARD_ZOOM_STEP = 0.1;
  const SUBMISSION_BOARD_BASE_SIDE = 2800;
  const SHARED_PUZZLE_BOARD_SIDE = 2800;
  const SHARED_GRAPH_ZOOM_FLOOR = 0.1;
  const SHARED_GRAPH_ZOOM_MAX = 2.4;
  const SHARED_GRAPH_ZOOM_STEP = 0.1;
  const SUBMISSION_COMPARISON_COLORS = [
    "#0b6b57",
    "#b7791f",
    "#2563eb",
    "#c026d3",
    "#dc2626",
    "#0f766e",
    "#7c3aed",
    "#4d7c0f",
  ];


  const state = createMultiplayerState(safeStorageGet);
  const els = collectMultiplayerElements();
  const { setStatus, showToast, closeToast, updateBuildBadge } = createMultiplayerFeedback(els);

  if (!els.authView) return;

  // The proposals panel moves below the board for students; remember its home.
  const proposalsHome = els.proposalsPanel?.parentElement || null;
  let activeWorkspaceTab = null;
  let phaseIntroStep = 0;
  clearLegacySessionStorage();

  const { api, discoverApiBase } = createApiClient({
    state, setStatus, updateBuildBadge,
    handleSessionExpired: () => handleSessionExpired(),
  });
  const {
    loadGames, loadGame, closeGameView, startPolling, stopPolling,
    renderGameList, renderCompletedGameList, refreshSession,
    bindGameSessionForms, bindEndGameButton, invalidateGameLoads,
  } = createGameSession({
    state, els, api, setStatus, renderGame,
    renderAuthState: () => renderAuthState(), showHomeView: () => showHomeView(),
    roleIsTeacher, phaseLabel, formData, resetForm,
  });
  const {
    renderAuthState, handleSessionExpired, restoreAuthentication,
    bindAuthenticationDialogs, bindAuthenticationForms,
  } = createAuthentication({
    state, els, api, setStatus, loadGames, stopPolling, invalidateGameLoads,
    renderGame, showHomeView: () => showHomeView(), syncSubmitPuzzleButton: (...args) => multiplayerPuzzleBridge.syncSubmitPuzzleButton(...args), formData, normalizeLocalUsername,
  });

  const {
    showHomeView, showMyGamesView, renderWorkspaceTabs, renderWorkspacePanels,
    showGameWorkspace, bindWorkspaceNavigation, bindLobbyNavigation,
  } = createWorkspaceNavigation({
    state, els,
    workspace: {
      get activeWorkspaceTab() { return activeWorkspaceTab; },
      set activeWorkspaceTab(value) { activeWorkspaceTab = value; },
    },
    roleIsTeacher, closeGameView, loadGames, renderGameList, setStatus,
    refreshSession, setPrivateBoardMode: (...args) => multiplayerPuzzleBridge.setPrivateBoardMode(...args), renderComparisonView: (...args) => renderComparisonView(...args),
  });
  const {
    renderPhaseProgress, renderPhaseDropdown, renderPhaseHelp, openPhaseHelp,
    closePhaseHelp, maybeOpenPhaseHelpForPhase, renderPhaseControls,
    bindPhaseHelpControls, bindPhaseTransitions,
  } = createPhaseControls({ state, els, roleIsTeacher, api, renderGame, setStatus, escapeHtml });
  const {
    updateDiscussionFocus, discussionEventIdForNode, discussionEventLabel,
    discussionFocusEventId, discussionItemForEvent, renderDiscussionPriorities,
  } = createDiscussion({
    state, els, api, renderGame, setStatus, roleIsTeacher, userName,
    nodeLabel, edgeLabel, scoreStatusLabel: (...args) => sharedGraph.scoreStatusLabel(...args), graphScoreForPhase: (...args) => sharedGraph.graphScoreForPhase(...args), missingDiscussionEdgeId: (...args) => sharedGraph.missingDiscussionEdgeId(...args), escapeHtml,
  });
  const { renderChat, deleteChat, setChatCollapsed, syncChatDockState, phaseAllowsChat,
    bindChatToggle, bindChatMessages } = createChat({
    state, els, api, renderGame, setStatus, roleIsTeacher, userName, phaseLabel,
    formData, resetForm, syncLayoutAfterChatDockChange: (...args) => sharedGraph.syncLayoutAfterChatDockChange(...args),
  });
  const { submitCorrection, approveCorrection, renderScoring, renderFlatScoreIssues,
    stat, renderFinalResults, renderCorrections } = createCorrectionsResults({
    state, els, api, renderGame, setStatus, userName, edgeLabel, escapeHtml,
    graphScoreForPhase: (...args) => sharedGraph.graphScoreForPhase(...args), renderDiscussionPriorities,
  });

  const proposals = createProposals({
    api,
    createProposalGraphPreview: (...args) => submissionGraph.createProposalGraphPreview(...args),
    createSubmittedPuzzleGraph: (...args) => submissionGraph.createSubmittedPuzzleGraph(...args),
    els,
    escapeHtml,
    formData,
    nodeLabel,
    renderComparisonView: (...args) => comparisonController.renderComparisonView(...args),
    renderGame,
    resetForm,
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
    getActiveWorkspaceTab: () => activeWorkspaceTab,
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
    edgeLabel,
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
    createComparisonPreview: (...args) => comparisonController.createComparisonPreview(...args),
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
    analyzeContextAlternatives: (...args) => comparisonModel.analyzeContextAlternatives(...args),
    appendSvgArrowMarker,
    appendSvgLabel: (...args) => sharedGraph.appendSvgLabel(...args),
    compareAlternativePredictions: (...args) => comparisonModel.compareAlternativePredictions(...args),
    comparisonEdgeKey: (...args) => comparisonModel.comparisonEdgeKey(...args),
    comparisonEdges: (...args) => comparisonModel.comparisonEdges(...args),
    comparisonScenarioNodeIds: (...args) => comparisonModel.comparisonScenarioNodeIds(...args),
    comparisonStatusLabel: (...args) => comparisonModel.comparisonStatusLabel(...args),
    comparisonVisualClass: (...args) => comparisonModel.comparisonVisualClass(...args),
    createSvgElement,
    discussionEventIdForNode,
    edgeLabel,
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
  const { syncProposalFields, renderProposals, bindProposalHelp, bindProposalForms } = proposals;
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
  clone,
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
  SHARED_GRAPH_ZOOM_FLOOR,
  SHARED_GRAPH_ZOOM_MAX,
  SHARED_GRAPH_ZOOM_STEP,
  SHARED_PUZZLE_BOARD_SIDE,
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
  SUBMISSION_BOARD_BASE_SIDE,
  SUBMISSION_BOARD_ZOOM_MAX,
  SUBMISSION_BOARD_ZOOM_MIN,
  SUBMISSION_BOARD_ZOOM_STEP,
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

const { relationLabelForPuzzleRole, edgeFromPuzzleSlot, saveCurrentPuzzleProgress } = multiplayerPuzzleProgress;

const { usesPrivatePuzzleBoard, syncSubmitPuzzleButton, setPrivateBoardMode, syncImportedPuzzleBoard, usesCollaborativePuzzleBoard, bindMultiplayerPuzzleProgress } = multiplayerPuzzleBridge;

const { syncCollaborativeMoveSubmitButton, scoreStatusLabel, graphScoreForPhase, missingDiscussionEdgeId, appendSvgLabel, syncLayoutAfterChatDockChange, renderGraph, renderNodeDetail, bindSharedGraphCanvas, bindSharedGraphControls, bindConstructionControls, observeMultiplayerGraphLayout } = sharedGraph;

const { createSubmittedPuzzleGraph, createSubmissionBoardZoomControls, submissionReviewZoom, setSubmissionReviewZoom, applySubmissionReviewZoom, syncSubmittedPuzzleBoardStage, startSubmissionBoardPan, suppressSubmissionBoardClick, submittedPuzzleProgress, submittedPieceInfoById, submittedFallbackEvent, submittedEventIdForSlotId, submittedRoleLabel, createPuzzlePieceValue, createSubmittedPuzzleEdges, sortedSubmissionSlots, submittedSlotEdgeId, sceneForSubmittedEvent, updateSubmittedPuzzleEdges, graphEdgesFromChange, graphEdgesFromPuzzleSubmission, createProposalGraphPreview } = submissionGraph;

  function formData(form) {
    return Object.fromEntries(new FormData(form).entries());
  }

  function resetForm(form) {
    form.reset();
    syncProposalFields();
  }

  function roleIsTeacher() {
    return state.user?.role === "teacher";
  }

  function userName(userId) {
    return state.game?.players.find((user) => user.id === userId)?.username || userId;
  }

  function studentPlayers() {
    return (state.game?.players || []).filter((user) => user.role === "student");
  }

  function playerColor(playerId, fallbackIndex = 0) {
    const index = studentPlayers().findIndex((user) => user.id === playerId);
    const colorIndex = index >= 0 ? index : fallbackColorIndex(playerId || fallbackIndex);
    return SUBMISSION_COMPARISON_COLORS[colorIndex % SUBMISSION_COMPARISON_COLORS.length];
  }

  function fallbackColorIndex(value) {
    const text = String(value || "");
    let hash = 0;
    for (let index = 0; index < text.length; index += 1) {
      hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0;
    }
    return Math.abs(hash);
  }

  function nodeLabel(nodeId) {
    return state.game?.nodes.find((node) => node.id === nodeId)?.label || nodeId;
  }

  function edgeLabel(edge) {
    if (!edge) return "Unknown edge";
    return `${nodeLabel(edge.source)} ${edge.label} ${nodeLabel(edge.target)}`;
  }








 function renderHeaderPlayers() {
  if (!els.headerPlayersWrapper || !state.game) return;

  const shouldShow =
    Boolean(state.user) &&
    state.game.phase !== "setup";

  els.headerPlayersWrapper.hidden = !shouldShow;

  if (!shouldShow) {
    if (els.headerPlayersCard) {
      els.headerPlayersCard.hidden = true;
    }
    return;
  }

  /*
   * IMPORTANT:
   * Use the same player collection that your existing
   * Players panel uses if yours is stored somewhere else.
   */
  const allPlayers = state.game.players || [];

  // Students only — do not include teacher/facilitator.
  const players = allPlayers.filter(player => {
    const role = String(player.role || "").toLowerCase();

    return (
      role !== "teacher" &&
      role !== "facilitator"
    );
  });

  const count = players.length;

  if (els.headerPlayerCount) {
    els.headerPlayerCount.textContent = players.length;
  }

  if (els.headerPlayersSubtitle) {
    els.headerPlayersSubtitle.textContent =
      `${count} ${count === 1 ? "student" : "students"} in this game`;
  }

  /*
   * Small overlapping avatars in header.
   */
  if (els.headerPlayerAvatars) {
    els.headerPlayerAvatars.innerHTML = "";

    players.slice(0, 3).forEach(player => {
      const name =
        player.name ||
        player.username ||
        "Player";

      const avatar = document.createElement("span");
      avatar.className = "mp-header-mini-avatar";
      avatar.textContent = name.charAt(0).toUpperCase();

      els.headerPlayerAvatars.appendChild(avatar);
    });
  }

  /*
   * Roster card.
   */
  if (els.headerPlayersList) {
    els.headerPlayersList.innerHTML = "";

    players.forEach(player => {
      const name =
        player.name ||
        player.username ||
        "Player";

      const row = document.createElement("div");
      row.className = "mp-header-player-row";

      const avatar = document.createElement("div");
      avatar.className = "mp-header-player-avatar";
      avatar.textContent = name.charAt(0).toUpperCase();

      const details = document.createElement("div");
      details.className = "mp-header-player-details";

      const playerName = document.createElement("strong");
      playerName.textContent = name;

      const status = document.createElement("span");
      status.textContent = "Student";

      details.append(playerName, status);
      row.append(avatar, details);

      els.headerPlayersList.appendChild(row);
    });
  }
}
    function renderBoardBanner() {
      if (!els.boardBanner) return;

      // Old board banner is no longer used.
      // Board access is handled through workspace tabs.
      els.boardBanner.hidden = true;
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

  let localStoreMemory = null;

  function enableLocalMode() {
    state.localMode = true;
    state.apiReady = true;
    state.apiBase = "";
    safeStorageRemove("mpApiBase");
    ensureLocalStore();
  }

  function localError(status, message) {
    const error = new Error(message);
    error.status = status;
    throw error;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function normalizeLocalUsername(username) {
    return String(username || "").trim().toLowerCase();
  }

  function localToken() {
    const bytes = new Uint8Array(24);
    window.crypto.getRandomValues(bytes);
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function localCreateId(store, key, prefix) {
    if (!Number.isInteger(store.nextIds[key])) store.nextIds[key] = 1;
    const id = `${prefix}${store.nextIds[key]}`;
    store.nextIds[key] += 1;
    return id;
  }

  function localPublicUser(user) {
    return user ? { id: user.id, username: user.username, role: user.role } : null;
  }

  function localDefaultParticipation() {
    return {
      proposalsSubmitted: 0,
      proposalsExecuted: 0,
      chatsSent: 0,
      correctionsSubmitted: 0,
      correctionsApplied: 0,
      approvalsGiven: 0,
      hintsUsed: 0,
    };
  }

  function localSampleStore() {
    const users = [
      { id: "u1", username: "teacher", password: "teacher123", role: "teacher", createdAt: nowIso() },
      { id: "u2", username: "maya", password: "student123", role: "student", createdAt: nowIso() },
      { id: "u3", username: "liam", password: "student123", role: "student", createdAt: nowIso() },
      { id: "u4", username: "noah", password: "student123", role: "student", createdAt: nowIso() },
    ];
    const nodes = [
      { id: "n-factory", label: "factory", ownerIds: ["u2"], type: "source", createdAt: nowIso() },
      { id: "n-spill", label: "spill", ownerIds: ["u2"], type: "event", createdAt: nowIso() },
      { id: "n-river", label: "river", ownerIds: ["u2", "u3", "u4"], type: "place", createdAt: nowIso() },
      { id: "n-fish", label: "fish", ownerIds: ["u3"], type: "organism", createdAt: nowIso() },
      { id: "n-volunteers", label: "volunteers", ownerIds: ["u3"], type: "actor", createdAt: nowIso() },
      { id: "n-cleanup", label: "cleanup", ownerIds: ["u3"], type: "event", createdAt: nowIso() },
      { id: "n-rain", label: "heavy rain", ownerIds: ["u4"], type: "event", createdAt: nowIso() },
      { id: "n-wetlands", label: "wetlands", ownerIds: ["u4"], type: "place", createdAt: nowIso() },
    ];
    const startingEdges = [
      { id: "e-start-1", source: "n-factory", target: "n-spill", label: "causes" },
      { id: "e-start-2", source: "n-spill", target: "n-river", label: "protects" },
      { id: "e-start-3", source: "n-fish", target: "n-river", label: "supports" },
      { id: "e-start-4", source: "n-volunteers", target: "n-cleanup", label: "perform" },
      { id: "e-start-5", source: "n-rain", target: "n-river", label: "increases runoff" },
    ];
    const goldEdges = [
      { id: "e-gold-1", source: "n-factory", target: "n-spill", label: "causes" },
      { id: "e-gold-2", source: "n-spill", target: "n-river", label: "pollutes" },
      { id: "e-gold-3", source: "n-river", target: "n-fish", label: "supports" },
      { id: "e-gold-4", source: "n-volunteers", target: "n-cleanup", label: "perform" },
      { id: "e-gold-5", source: "n-cleanup", target: "n-river", label: "restores" },
      { id: "e-gold-6", source: "n-rain", target: "n-river", label: "increases runoff" },
      { id: "e-gold-7", source: "n-wetlands", target: "n-river", label: "filters" },
    ];
    return {
      schemaVersion: 1,
      metadata: { sampleSeeded: true, sampleGameId: "g1", sampleJoinCode: "RIVER7" },
      nextIds: {
        user: 5,
        session: 1,
        game: 2,
        text: 4,
        node: 1,
        edge: 1,
        proposal: 1,
        chat: 1,
        correction: 1,
      },
      users,
      sessions: [],
      games: [{
        id: "g1",
        title: "Sample: River Cleanup Graph",
        joinCode: "RIVER7",
        teacherId: "u1",
        phase: "initial_proposals",
        createdAt: nowIso(),
        players: ["u2", "u3", "u4"],
        sourceTexts: [
          { id: "txt-1", title: "Factory Spill", body: "A factory spill leaked dye into the river after a storage tank cracked.", assignedUserIds: ["u2"], createdAt: nowIso() },
          { id: "txt-2", title: "Community Response", body: "Volunteers organized a cleanup and removed trash from the riverbank.", assignedUserIds: ["u3"], createdAt: nowIso() },
          { id: "txt-3", title: "Watershed Recovery", body: "Heavy rain increased runoff, while wetlands filtered water before it reached the river.", assignedUserIds: ["u4"], createdAt: nowIso() },
        ],
        nodes,
        startingEdges,
        goldEdges,
        sharedEdges: clone(startingEdges),
        proposals: [],
        chat: [],
        correctionChoices: [
          {
            id: "cc-spill-label",
            edgeId: "e-start-2",
            status: "open",
            prompt: "The spill-to-river edge has the wrong relationship label.",
            affectedNodeIds: ["n-spill", "n-river"],
            options: [
              {
                id: "pollutes",
                label: "Change label to pollutes",
                hint: "A spill adds dye to the water, so the relationship should describe harm.",
                correct: true,
                action: { type: "replaceEdge", edgeId: "e-start-2", edge: { id: "e-start-2", source: "n-spill", target: "n-river", label: "pollutes" } },
              },
              {
                id: "reverse",
                label: "Reverse the direction",
                hint: "Direction is already from event to affected place.",
                correct: false,
                action: { type: "replaceEdge", edgeId: "e-start-2", edge: { id: "e-start-2", source: "n-river", target: "n-spill", label: "protects" } },
              },
            ],
          },
          {
            id: "cc-fish-direction",
            edgeId: "e-start-3",
            status: "open",
            prompt: "The fish-and-river edge points in the wrong direction.",
            affectedNodeIds: ["n-fish", "n-river"],
            options: [
              {
                id: "reverse",
                label: "Reverse to river supports fish",
                hint: "The habitat supports the organism, not the other way around.",
                correct: true,
                action: { type: "replaceEdge", edgeId: "e-start-3", edge: { id: "e-start-3", source: "n-river", target: "n-fish", label: "supports" } },
              },
              {
                id: "remove",
                label: "Remove the edge",
                hint: "The concepts are connected by the text.",
                correct: false,
                action: { type: "removeEdge", edgeId: "e-start-3" },
              },
            ],
          },
        ],
        corrections: [],
        turn: { phase: null, order: [], index: 0, updatedAt: nowIso() },
        scoring: { phase2: null, final: null },
        discussion: { focusEventId: "", leaderUserId: "", updatedBy: "", updatedAt: "" },
        finalResults: null,
        puzzleData: null,
        puzzleProgress: {},
        collaborativePuzzleProgress: null,
        collaborativeConstructionHistory: [],
        participation: {
          u2: localDefaultParticipation(),
          u3: localDefaultParticipation(),
          u4: localDefaultParticipation(),
        },
      }],
    };
  }

  function loadLocalStore() {
    if (localStoreMemory) return localStoreMemory;
    try {
      const store = JSON.parse(safeStorageGet(LOCAL_STORE_KEY) || "null");
      if (store && typeof store === "object") {
        localStoreMemory = localRepairStore(store);
        saveLocalStore(localStoreMemory);
        return localStoreMemory;
      }
    } catch {
      // Recreate the local demo store below.
    }
    const store = localSampleStore();
    saveLocalStore(store);
    return store;
  }

  function localIdNumber(id, prefix) {
    const match = String(id || "").match(new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\d+)$`));
    return match ? Number(match[1]) : 0;
  }

  function localNextIdFrom(items, prefix) {
    return Math.max(0, ...items.map((item) => localIdNumber(item.id, prefix))) + 1;
  }

  function localRepairStore(store) {
    const sample = localSampleStore();
    const repaired = {
      ...sample,
      ...store,
      metadata: { ...sample.metadata, ...(store.metadata || {}) },
      nextIds: { ...sample.nextIds, ...(store.nextIds || {}) },
      users: Array.isArray(store.users) ? store.users : sample.users,
      sessions: Array.isArray(store.sessions) ? store.sessions : [],
      games: Array.isArray(store.games) ? store.games : sample.games,
    };

    const usersByName = new Map();
    repaired.users = repaired.users
      .map((user) => ({
        id: String(user.id || localCreateId(repaired, "user", "u")),
        username: normalizeLocalUsername(user.username),
        password: user.password === undefined ? "" : String(user.password),
        role: ["teacher", "student"].includes(user.role) ? user.role : "student",
        createdAt: user.createdAt || nowIso(),
      }))
      .filter((user) => user.username)
      .filter((user) => {
        if (usersByName.has(user.username)) return false;
        usersByName.set(user.username, user);
        return true;
      });

    ["teacher", "maya", "liam", "noah"].forEach((username) => {
      if (!usersByName.has(username)) {
        const sampleUser = sample.users.find((user) => user.username === username);
        repaired.users.push(sampleUser);
        usersByName.set(username, sampleUser);
      }
    });

    repaired.sessions = repaired.sessions.filter((session) => (
      session?.token && repaired.users.some((user) => user.id === session.userId)
    ));

    repaired.games = repaired.games.map((game) => {
      const fixed = {
        ...game,
        id: String(game.id || localCreateId(repaired, "game", "g")),
        title: String(game.title || "MOSAIC GAME").trim() || "MOSAIC GAME",
        joinCode: localNormalizeJoinCode(game.joinCode || localGenerateJoinCode(repaired)),
        teacherId: game.teacherId || usersByName.get("teacher")?.id || repaired.users[0]?.id,
        phase: PHASE_LABELS[game.phase] ? game.phase : "setup",
        createdAt: game.createdAt || nowIso(),
        players: Array.isArray(game.players) ? game.players : [],
        sourceTexts: Array.isArray(game.sourceTexts) ? game.sourceTexts : [],
        nodes: Array.isArray(game.nodes) ? game.nodes : [],
        startingEdges: Array.isArray(game.startingEdges) ? game.startingEdges : [],
        goldEdges: Array.isArray(game.goldEdges) ? game.goldEdges : [],
        sharedEdges: Array.isArray(game.sharedEdges) ? game.sharedEdges : [],
        proposals: Array.isArray(game.proposals) ? game.proposals : [],
        chat: Array.isArray(game.chat) ? game.chat : [],
        correctionChoices: Array.isArray(game.correctionChoices) ? game.correctionChoices : [],
        corrections: Array.isArray(game.corrections) ? game.corrections : [],
        turn: game.turn || { phase: null, order: [], index: 0, updatedAt: nowIso() },
        scoring: game.scoring || { phase2: null, final: null },
        discussion: game.discussion && typeof game.discussion === "object"
          ? {
            focusEventId: String(game.discussion.focusEventId || ""),
            leaderUserId: (Array.isArray(game.players) ? game.players : []).includes(game.discussion.leaderUserId) ? game.discussion.leaderUserId : "",
            updatedBy: String(game.discussion.updatedBy || ""),
            updatedAt: String(game.discussion.updatedAt || ""),
          }
          : { focusEventId: "", leaderUserId: "", updatedBy: "", updatedAt: "" },
        finalResults: game.finalResults || null,
        puzzleData: game.puzzleData || null,
        puzzleProgress: game.puzzleProgress && typeof game.puzzleProgress === "object" ? game.puzzleProgress : {},
        collaborativePuzzleProgress: game.collaborativePuzzleProgress || null,
        participation: game.participation || {},
      };
      fixed.players = fixed.players.filter((userId) => repaired.users.some((user) => user.id === userId));
      fixed.players.forEach((userId) => localEnsureParticipation(fixed, userId));
      return fixed;
    });

    if (!repaired.games.some((game) => game.joinCode === "RIVER7")) {
      repaired.games.push(sample.games[0]);
    }

    repaired.nextIds.user = Math.max(Number(repaired.nextIds.user) || 1, localNextIdFrom(repaired.users, "u"));
    repaired.nextIds.session = Math.max(Number(repaired.nextIds.session) || 1, localNextIdFrom(repaired.sessions, "s"));
    repaired.nextIds.game = Math.max(Number(repaired.nextIds.game) || 1, localNextIdFrom(repaired.games, "g"));
    repaired.nextIds.text = Math.max(Number(repaired.nextIds.text) || 1, localNextIdFrom(repaired.games.flatMap((game) => game.sourceTexts || []), "txt-"));
    repaired.nextIds.edge = Math.max(Number(repaired.nextIds.edge) || 1, localNextIdFrom(repaired.games.flatMap((game) => [
      ...(game.startingEdges || []),
      ...(game.goldEdges || []),
      ...(game.sharedEdges || []),
    ]), "e"));
    repaired.nextIds.proposal = Math.max(Number(repaired.nextIds.proposal) || 1, localNextIdFrom(repaired.games.flatMap((game) => game.proposals || []), "p"));
    repaired.nextIds.chat = Math.max(Number(repaired.nextIds.chat) || 1, localNextIdFrom(repaired.games.flatMap((game) => game.chat || []), "m"));
    repaired.nextIds.correction = Math.max(Number(repaired.nextIds.correction) || 1, localNextIdFrom(repaired.games.flatMap((game) => game.corrections || []), "corr"));

    return repaired;
  }

  function localPersistableStore(store) {
    const persistable = clone(store);
    persistable.games.forEach((game) => {
      (game.puzzleData?.scenes || []).forEach((scene) => {
        delete scene.image_data_url;
        if (typeof scene.image_url === "string" && scene.image_url.startsWith("data:")) delete scene.image_url;
      });
    });
    return persistable;
  }

  function saveLocalStore(store) {
    localStoreMemory = store;
    safeStorageSet(LOCAL_STORE_KEY, JSON.stringify(localPersistableStore(store)));
  }

  function ensureLocalStore() {
    return loadLocalStore();
  }

  function localFindUser(store, username) {
    const normalized = normalizeLocalUsername(username);
    return store.users.find((user) => normalizeLocalUsername(user.username) === normalized) || null;
  }

  function localRequireUser(store, userId) {
    const user = store.users.find((candidate) => candidate.id === userId);
    if (!user) localError(404, "User not found.");
    return user;
  }

  function localCurrentUser(store) {
    const session = store.sessions.find((candidate) => candidate.token === state.token);
    if (!session) localError(401, "Authentication required.");
    return localRequireUser(store, session.userId);
  }

  function localRequireGame(store, gameId) {
    const game = store.games.find((candidate) => candidate.id === gameId);
    if (!game) localError(404, "Game not found.");
    if (!game.participation) game.participation = {};
    if (!game.puzzleProgress || typeof game.puzzleProgress !== "object") game.puzzleProgress = {};
    if (!("collaborativePuzzleProgress" in game)) game.collaborativePuzzleProgress = null;
    if (!Array.isArray(game.collaborativeConstructionHistory)) game.collaborativeConstructionHistory = [];
    if (!Array.isArray(game.players)) game.players = [];
    if (!Array.isArray(game.sourceTexts)) game.sourceTexts = [];
    if (!Array.isArray(game.nodes)) game.nodes = [];
    if (!Array.isArray(game.proposals)) game.proposals = [];
    if (!Array.isArray(game.chat)) game.chat = [];
    if (!Array.isArray(game.sharedEdges)) game.sharedEdges = [];
    if (!Array.isArray(game.corrections)) game.corrections = [];
    if (!Array.isArray(game.correctionChoices)) game.correctionChoices = [];
    if (!game.turn) game.turn = { phase: null, order: [], index: 0, updatedAt: nowIso() };
    if (!game.scoring) game.scoring = { phase2: null, final: null };
    if (!game.discussion || typeof game.discussion !== "object") game.discussion = { focusEventId: "", leaderUserId: "", updatedBy: "", updatedAt: "" };
    game.discussion.focusEventId = String(game.discussion.focusEventId || "");
    game.discussion.leaderUserId = game.players.includes(game.discussion.leaderUserId) ? game.discussion.leaderUserId : "";
    game.discussion.updatedBy = String(game.discussion.updatedBy || "");
    game.discussion.updatedAt = String(game.discussion.updatedAt || "");
    localCollapseSubmittedPuzzleProposals(game);
    return game;
  }

  function localIsSubmittedPuzzleProposal(proposal) {
    return proposal?.status === "submitted" && proposal.metadata?.type === "puzzle-board";
  }

  function localCollapseSubmittedPuzzleProposals(game) {
    if (!Array.isArray(game.proposals) || game.proposals.length < 2) return false;

    const latestIndexesByPlayer = new Map();
    game.proposals.forEach((proposal, index) => {
      if (localIsSubmittedPuzzleProposal(proposal)) {
        latestIndexesByPlayer.set(proposal.playerId, index);
      }
    });
    if (!latestIndexesByPlayer.size) return false;

    const nextProposals = game.proposals.filter((proposal, index) => (
      !localIsSubmittedPuzzleProposal(proposal)
      || latestIndexesByPlayer.get(proposal.playerId) === index
    ));
    const changed = nextProposals.length !== game.proposals.length;
    if (changed) game.proposals = nextProposals;
    return changed;
  }

  function localEnsureTeacher(store, game, userId) {
    const user = localRequireUser(store, userId);
    if (user.role !== "teacher" || game.teacherId !== userId) localError(403, "Only this game's teacher can do that.");
    return user;
  }

  function localEnsureGameAccess(store, game, userId) {
    const user = localRequireUser(store, userId);
    if (game.teacherId === userId || game.players.includes(userId)) return user;
    localError(403, "You are not in this game.");
  }

  function localCurrentTurnUserId(game) {
    const order = game.turn?.order || [];
    return order.length ? order[game.turn.index % order.length] : null;
  }

  function localProposalForView(proposal, revealScore) {
    const copy = clone(proposal);
    if (!revealScore) delete copy.score;
    return copy;
  }

  function localProposalContainsEdge(proposal, source, target, label) {
    const changes = proposal.change?.action === "batch"
      ? proposal.change.changes || []
      : [proposal.change];
    return changes.some((change) => {
      const edge = change?.edge || change;
      return edge
        && edge.source === source
        && edge.target === target
        && String(edge.label || "") === label;
    });
  }

  function localInitRoundRobin(game, phase) {
    game.turn = { phase, order: game.players.slice(), index: 0, updatedAt: nowIso() };
    game.players.forEach((userId) => localEnsureParticipation(game, userId));
  }

  function localAdvanceTurn(game) {
    const order = game.turn?.order || [];
    if (!order.length) return;
    game.turn.index = (game.turn.index + 1) % order.length;
    game.turn.updatedAt = nowIso();
  }

  function localCollaborativeConstructionSnapshot(game) {
    return {
      sharedEdges: clone(game.sharedEdges),
      collaborativePuzzleProgress: clone(game.collaborativePuzzleProgress),
      proposals: clone(game.proposals),
      participation: clone(game.participation),
      turn: clone(game.turn),
    };
  }

  function localRecordCollaborativeConstructionSnapshot(game) {
    if (!Array.isArray(game.collaborativeConstructionHistory)) game.collaborativeConstructionHistory = [];
    game.collaborativeConstructionHistory.push(localCollaborativeConstructionSnapshot(game));
  }

  function localEnsureParticipation(game, userId) {
    if (!game.participation[userId]) game.participation[userId] = localDefaultParticipation();
    return game.participation[userId];
  }

  function localOwnerNames(store, node) {
    if (node.ownedByAllStudents && !(node.ownerIds || []).length) return ["All students"];
    return (node.ownerIds || []).map((userId) => localRequireUser(store, userId).username);
  }

  function localVisibleEdgesForNodes(edges, visibleNodeIds) {
    return edges.filter((edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target));
  }

  function localGetGameView(store, gameId, userId) {
    const game = localRequireGame(store, gameId);
    const user = localEnsureGameAccess(store, game, userId);
    const isTeacher = game.teacherId === user.id;
    const privateStudentView = !isTeacher && ["setup", "initial_proposals"].includes(game.phase);

    let sourceTexts = game.sourceTexts;
    let nodes = game.nodes;
    let sharedEdges = game.sharedEdges;
    let startingEdges = game.startingEdges;
    if (privateStudentView) {
      const visibleNodeIds = new Set(
        game.nodes
          .filter((node) => node.ownedByAllStudents || (node.ownerIds || []).includes(user.id))
          .map((node) => node.id),
      );
      sourceTexts = game.sourceTexts.filter((text) => (
        text.assignToAllStudents || (text.assignedUserIds || []).includes(user.id)
      ));
      nodes = game.nodes.filter((node) => visibleNodeIds.has(node.id));
      sharedEdges = localVisibleEdgesForNodes(game.sharedEdges, visibleNodeIds);
      startingEdges = localVisibleEdgesForNodes(game.startingEdges, visibleNodeIds);
    }

    const revealGold = isTeacher || ["scoring_discussion", "corrections", "final_results"].includes(game.phase);
    const proposals = isTeacher || game.phase !== "initial_proposals"
      ? game.proposals
      : game.proposals.filter((proposal) => proposal.playerId === user.id);

    return clone({
      id: game.id,
      title: game.title,
      joinCode: game.joinCode,
      teacherId: game.teacherId,
      phase: game.phase,
      currentTurnUserId: localCurrentTurnUserId(game),
      turn: game.turn,
      players: [game.teacherId, ...game.players].map((playerId) => localPublicUser(localRequireUser(store, playerId))),
      sourceTexts,
      nodes: nodes.map((node) => ({ ...node, ownerNames: localOwnerNames(store, node) })),
      startingEdges,
      sharedEdges,
      goldEdges: revealGold ? game.goldEdges : [],
      proposals: proposals.map((proposal) => localProposalForView(proposal, revealGold)),
      chat: game.phase === "initial_proposals" ? [] : game.chat,
      correctionChoices: game.correctionChoices,
      corrections: game.corrections,
      scoring: game.scoring,
      discussion: game.discussion,
      finalResults: game.finalResults,
      puzzleData: game.puzzleData,
      puzzleProgress: game.puzzleProgress?.[user.id] || null,
      collaborativePuzzleProgress: game.collaborativePuzzleProgress
        ? localNormalizePuzzleProgress(game.collaborativePuzzleProgress)
        : localCollaborativePuzzleProgressFromSharedEdges(game, null),
      collaborativeConstructionUndoAvailable: game.phase === "collaborative_construction"
        && game.collaborativeConstructionHistory.length > 0,
      puzzleProgressByUser: isTeacher ? game.puzzleProgress : undefined,
      participation: game.participation,
    });
  }

  function localListGamesForUser(store, userId) {
    return store.games
      .filter((game) => game.teacherId === userId || game.players.includes(userId))
      .map((game) => ({
        id: game.id,
        title: game.title,
        joinCode: game.joinCode,
        phase: game.phase,
        teacherId: game.teacherId,
        playerCount: game.players.length,
      }));
  }

  function localNormalizeJoinCode(value) {
    const raw = String(value || "").trim().toUpperCase();
    const matches = raw.match(/[A-Z0-9]{6}/g);
    if (matches?.length) return matches[matches.length - 1];
    return raw.replace(/[^A-Z0-9]/g, "");
  }

  function localGenerateJoinCode(store) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (let attempt = 0; attempt < 100; attempt += 1) {
      let code = "";
      for (let index = 0; index < 6; index += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)];
      if (!store.games.some((game) => game.joinCode === code)) return code;
    }
    localError(500, "Could not generate a unique join code.");
  }

  function localResolveUserIds(store, value) {
    if (!value) return [];
    return String(value)
      .split(",")
      .map((item) => normalizeLocalUsername(item))
      .filter(Boolean)
      .map((username) => {
        const user = localFindUser(store, username);
        if (!user) localError(400, `Unknown username: ${username}.`);
        return user.id;
      });
  }

  function localStudentIdsOnly(store, userIds) {
    return [...new Set(userIds)].filter((userId) => localRequireUser(store, userId).role === "student");
  }

  function localRequireNode(game, nodeId) {
    const node = game.nodes.find((candidate) => candidate.id === nodeId);
    if (!node) localError(400, `Unknown node: ${nodeId}.`);
    return node;
  }

  function localNormalizeEdgeInput(store, game, input = {}, fallbackId) {
    const source = String(input.source || "").trim();
    const target = String(input.target || "").trim();
    const label = String(input.label || "").trim();
    if (!source || !target || !label) localError(400, "Edge source, target, and label are required.");
    if (source === target) localError(400, "Edge source and target must be different nodes.");
    localRequireNode(game, source);
    localRequireNode(game, target);
    return {
      id: input.id ? String(input.id).trim() : fallbackId,
      source,
      target,
      label,
    };
  }

  function localZipPath(path) {
    return String(path || "").replace(/\\/g, "/").replace(/^\/+/, "");
  }

  function localZipBaseName(path) {
    return localZipPath(path).split("/").pop();
  }

  function localFindZipEntry(entries, names) {
    const normalizedNames = names.map((name) => name.toLowerCase());
    return entries.find((entry) => normalizedNames.includes(localZipPath(entry.name).toLowerCase()))
      || entries.find((entry) => normalizedNames.includes(localZipBaseName(entry.name).toLowerCase()));
  }

  function localImageMimeType(name) {
    const ext = localZipBaseName(name).split(".").pop().toLowerCase();
    return {
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      webp: "image/webp",
      gif: "image/gif",
    }[ext] || "application/octet-stream";
  }

  async function localInflateRaw(bytes) {
    if (!window.DecompressionStream) {
      localError(400, "This browser cannot read compressed ZIP files. Try Chrome, Edge, or a ZIP saved with no compression.");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new window.DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function localParseZipEntries(buffer) {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    const decoder = new TextDecoder();
    let eocdOffset = -1;

    for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65557); offset -= 1) {
      if (view.getUint32(offset, true) === 0x06054b50) {
        eocdOffset = offset;
        break;
      }
    }
    if (eocdOffset < 0) localError(400, "Could not read ZIP directory.");

    const entryCount = view.getUint16(eocdOffset + 10, true);
    let offset = view.getUint32(eocdOffset + 16, true);
    const entries = [];

    for (let index = 0; index < entryCount; index += 1) {
      if (view.getUint32(offset, true) !== 0x02014b50) localError(400, "Invalid ZIP directory entry.");
      const flags = view.getUint16(offset + 8, true);
      const method = view.getUint16(offset + 10, true);
      const compressedSize = view.getUint32(offset + 20, true);
      const nameLength = view.getUint16(offset + 28, true);
      const extraLength = view.getUint16(offset + 30, true);
      const commentLength = view.getUint16(offset + 32, true);
      const localHeaderOffset = view.getUint32(offset + 42, true);
      const nameStart = offset + 46;
      const name = localZipPath(decoder.decode(bytes.slice(nameStart, nameStart + nameLength)));
      offset = nameStart + nameLength + extraLength + commentLength;

      if (!name || name.endsWith("/")) continue;
      if (flags & 1) localError(400, `${name} is encrypted. Use an unencrypted ZIP file.`);
      if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) localError(400, `Invalid ZIP file header for ${name}.`);

      const localNameLength = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLength = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
      const compressed = bytes.slice(dataStart, dataStart + compressedSize);
      let data;

      if (method === 0) {
        data = compressed;
      } else if (method === 8) {
        data = await localInflateRaw(compressed);
      } else {
        localError(400, `${name} uses an unsupported ZIP compression method.`);
      }

      entries.push({ name, data });
    }

    return entries;
  }

  function localBytesToBase64(bytes) {
    let binary = "";
    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    }
    return btoa(binary);
  }

  function localRawEventsFromData(eventsData) {
    return Array.isArray(eventsData) ? eventsData : eventsData?.events || [];
  }

  function localCleanValue(value) {
    if (value === null || value === undefined || value === "null" || value === "None") return "";
    return String(value).trim();
  }

  function localIntegerValue(value) {
    if (Number.isInteger(value)) return value;
    if (typeof value === "string" && /^-?\d+$/.test(value.trim())) return Number(value);
    return null;
  }

  function localEventImageIndex(event) {
    return localIntegerValue(event.image_index) ?? localIntegerValue(event.scene_index);
  }

  function localAsList(value) {
    if (value === null || value === undefined) return [];
    if (Array.isArray(value)) return value.filter(Boolean).map(String);
    return value ? [String(value)] : [];
  }

  function localNormalizeImportedEvent(raw, index) {
    const paragraphIndex = localIntegerValue(raw.paragraph_index) ?? index;
    const sceneIndex = localEventImageIndex(raw) ?? paragraphIndex;
    return {
      id: localCleanValue(raw.id) || `event-${index + 1}`,
      order: Number.isInteger(raw.order) ? raw.order : index,
      trigger: localCleanValue(raw.trigger || raw.action) || `Event ${index + 1}`,
      description: localCleanValue(raw.event || raw.description || raw.sentence || raw.paragraph || raw.trigger),
      source_text: localCleanValue(raw.paragraph || raw.sentence || raw.description || raw.event || raw.trigger),
      agent: localAsList(raw.agent),
      patient: localAsList(raw.patient),
      location: localCleanValue(raw.location),
      time: localCleanValue(raw.time),
      paragraph_index: paragraphIndex,
      image_index: sceneIndex,
      scene_index: sceneIndex,
    };
  }

  function localImageSceneIndex(imageEntry, imageEntries, eventsData) {
    const imageNumbers = imageEntries
      .map((entry) => localZipBaseName(entry.name).match(/\d+/)?.[0])
      .filter(Boolean)
      .map(Number);
    const imageIndexes = localRawEventsFromData(eventsData)
      .map(localEventImageIndex)
      .filter(Number.isInteger);
    const eventOffset = imageIndexes.length && Math.min(...imageIndexes) === 0 ? 1 : 0;
    const offset = imageNumbers.length && Math.min(...imageNumbers) === 1 ? eventOffset : 0;
    const number = localZipBaseName(imageEntry.name).match(/\d+/)?.[0];
    return number ? Number(number) - offset : imageEntries.indexOf(imageEntry);
  }

  function localBuildScenesFromZipImages(imageEntries, eventsData) {
    const maxSceneIndex = Math.max(
      0,
      ...localRawEventsFromData(eventsData).map((event, index) => {
        const sceneIndex = localEventImageIndex(event);
        const paragraphIndex = localIntegerValue(event.paragraph_index);
        if (Number.isInteger(sceneIndex)) return sceneIndex;
        if (Number.isInteger(paragraphIndex)) return paragraphIndex;
        return index;
      }),
    );
    const scenes = Array.from({ length: maxSceneIndex + 1 }, (_, index) => ({
      id: `scene-${index + 1}`,
      order: index,
      title: `Scene ${index + 1}`,
      text: "",
      image_path: "",
      image_name: "",
    }));

    imageEntries
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .forEach((entry, index, sortedEntries) => {
        const sceneIndex = localImageSceneIndex(entry, sortedEntries, eventsData);
        if (!scenes[sceneIndex]) return;
        scenes[sceneIndex].image_path = entry.name;
        scenes[sceneIndex].image_name = localZipBaseName(entry.name);
        scenes[sceneIndex].image_data_url = `data:${localImageMimeType(entry.name)};base64,${localBytesToBase64(entry.data)}`;
      });

    return scenes;
  }

  async function localGameDataFromZip(buffer, options = {}) {
    const entries = await localParseZipEntries(buffer);
    const textDecoder = new TextDecoder();
    const storyEntry = localFindZipEntry(entries, ["story.txt"]);
    const eventsEntry = localFindZipEntry(entries, ["events.json"]);
    const imageEntries = entries.filter((entry) => (
      /(^|\/)images\//i.test(entry.name) && /\.(png|jpe?g|webp|gif)$/i.test(entry.name)
    ));

    if (!storyEntry || !eventsEntry) {
      localError(400, "ZIP must include story.txt and events.json. Images in images/ are accepted when present.");
    }

    let eventsData;
    try {
      eventsData = JSON.parse(textDecoder.decode(eventsEntry.data));
    } catch {
      localError(400, "events.json is not valid JSON.");
    }

    const events = localRawEventsFromData(eventsData).map(localNormalizeImportedEvent);
    if (!events.length) localError(400, "events.json does not contain any events.");

    return {
      title: options.title || eventsData?.title || "Imported story graph",
      story: textDecoder.decode(storyEntry.data),
      events,
      scenes: localBuildScenesFromZipImages(imageEntries, eventsData),
      importSummary: {
        entryCount: entries.length,
        eventCount: events.length,
        imageCount: imageEntries.length,
        hasStory: Boolean(storyEntry),
        hasEvents: Boolean(eventsEntry),
      },
    };
  }

  function localSafeImportedId(value, fallback) {
    const normalized = String(value || fallback)
      .trim()
      .replace(/[^A-Za-z0-9:_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return normalized || fallback;
  }

  function localImportedRelationLabel(role) {
    return {
      agent: "does",
      patient: "acts on",
      location: "happens at",
      time: "happens when",
    }[role] || "relates to";
  }

  function localImportedEventArguments(event) {
    const agent = Array.isArray(event.agent) ? event.agent.filter(Boolean).join(", ") : String(event.agent || "");
    const patient = Array.isArray(event.patient) ? event.patient.filter(Boolean).join(", ") : String(event.patient || "");
    return [
      ["agent", "Agent", agent],
      ["patient", "Patient", patient],
      ["location", "Where", event.location || ""],
      ["time", "When", event.time || ""],
    ]
      .map(([role, type, value]) => ({
        role,
        type,
        value: String(value || "").trim(),
      }))
      .filter((arg) => arg.value && arg.value !== "Not specified");
  }

  function localImportGameData(store, game, userId, input = {}) {
    localEnsureTeacher(store, game, userId);
    const events = Array.isArray(input.events) ? input.events : [];
    if (!events.length) localError(400, "Imported game data must include at least one event.");

    const studentIds = game.players.slice();
    const title = String(input.title || "Imported story graph").trim() || "Imported story graph";
    const story = String(input.story || "").trim();

    game.title = title;
    game.phase = "setup";
    game.sourceTexts = [];
    game.nodes = [];
    game.startingEdges = [];
    game.goldEdges = [];
    game.sharedEdges = [];
    game.proposals = [];
    game.chat = [];
    game.correctionChoices = [];
    game.corrections = [];
    game.turn = { phase: null, order: [], index: 0, updatedAt: nowIso() };
    game.scoring = { phase2: null, final: null };
    game.discussion = { focusEventId: "", leaderUserId: "", updatedBy: "", updatedAt: "" };
    game.finalResults = null;
    game.puzzleProgress = {};
    game.collaborativePuzzleProgress = null;
    game.collaborativeConstructionHistory = [];
    game.puzzleData = {
      title,
      story,
      events: clone(events),
      scenes: clone(input.scenes || []),
    };
    game.importedFromZip = {
      importedAt: nowIso(),
      summary: input.importSummary || null,
    };

    const sourceBody = story || events.map((event) => event.source_text || event.description).filter(Boolean).join("\n\n");
    if (sourceBody) {
      game.sourceTexts.push({
        id: localCreateId(store, "text", "txt-"),
        title: "Source Text",
        body: sourceBody,
        assignedUserIds: studentIds.slice(),
        assignToAllStudents: true,
        createdAt: nowIso(),
      });
    }

    const seenNodeIds = new Set();
    const addImportedNode = (node) => {
      if (seenNodeIds.has(node.id)) return;
      seenNodeIds.add(node.id);
      game.nodes.push({
        ...node,
        ownerIds: studentIds.slice(),
        ownedByAllStudents: true,
        createdAt: nowIso(),
      });
    };

    events
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .forEach((event, eventIndex) => {
        const eventId = localSafeImportedId(event.id, `event-${eventIndex + 1}`);
        const actionNodeId = `${eventId}:action`;
        addImportedNode({
          id: actionNodeId,
          label: String(event.trigger || `Event ${eventIndex + 1}`),
          type: "action",
        });

        localImportedEventArguments(event).forEach((arg) => {
          const targetNodeId = `${eventId}:${arg.role}`;
          addImportedNode({
            id: targetNodeId,
            label: arg.value,
            type: arg.role,
          });
          game.goldEdges.push({
            id: `gold-${eventId}-${arg.role}`,
            source: actionNodeId,
            target: targetNodeId,
            label: localImportedRelationLabel(arg.role),
          });
        });
      });

    return {
      game: localGetGameView(store, game.id, userId),
      imported: {
        title: game.title,
        sourceTextCount: game.sourceTexts.length,
        nodeCount: game.nodes.length,
        goldEdgeCount: game.goldEdges.length,
        startingEdgeCount: game.startingEdges.length,
        eventCount: events.length,
        imageCount: input.importSummary?.imageCount || 0,
      },
    };
  }

  function localEdgeKey(edge) {
    return [edge.source, edge.target, edge.label].map((value) => String(value || "").trim().toLowerCase()).join("|");
  }

  function localDirectionKey(edge) {
    return [edge.source, edge.target].map((value) => String(value || "").trim().toLowerCase()).join("|");
  }

  function localScoreGraph(playerEdges = [], goldEdges = []) {
    const goldExactCounts = new Map();
    goldEdges.forEach((edge) => goldExactCounts.set(localEdgeKey(edge), (goldExactCounts.get(localEdgeKey(edge)) || 0) + 1));
    const playerExactCounts = new Map();
    let correctEdgeCount = 0;
    let reversedEdgeCount = 0;
    let wronglyLabeledEdgeCount = 0;
    let incorrectEdgeCount = 0;
    const edgeAnalyses = playerEdges.map((edge) => {
      const key = localEdgeKey(edge);
      playerExactCounts.set(key, (playerExactCounts.get(key) || 0) + 1);
      const availableExact = goldExactCounts.get(key) || 0;
      if (availableExact > 0) {
        goldExactCounts.set(key, availableExact - 1);
        correctEdgeCount += 1;
        const matchedGold = goldEdges.find((gold) => localEdgeKey(gold) === key);
        return { edge: clone(edge), status: "correct", goldEdgeId: matchedGold?.id || null };
      }
      const reversed = goldEdges.find((gold) => (
        String(gold.source).toLowerCase() === String(edge.target).toLowerCase()
        && String(gold.target).toLowerCase() === String(edge.source).toLowerCase()
        && String(gold.label).toLowerCase() === String(edge.label).toLowerCase()
      ));
      if (reversed) {
        reversedEdgeCount += 1;
        return { edge: clone(edge), status: "reversed", goldEdgeId: reversed.id, expected: clone(reversed) };
      }
      const wronglyLabeled = goldEdges.find((gold) => (
        localDirectionKey(gold) === localDirectionKey(edge)
        && String(gold.label).toLowerCase() !== String(edge.label).toLowerCase()
      ));
      if (wronglyLabeled) {
        wronglyLabeledEdgeCount += 1;
        return { edge: clone(edge), status: "wrongly_labeled", goldEdgeId: wronglyLabeled.id, expected: clone(wronglyLabeled) };
      }
      incorrectEdgeCount += 1;
      return { edge: clone(edge), status: "incorrect", goldEdgeId: null };
    });
    const consumedExact = new Map();
    const missingEdges = [];
    goldEdges.forEach((goldEdge) => {
      const key = localEdgeKey(goldEdge);
      const playerCount = playerExactCounts.get(key) || 0;
      const consumed = consumedExact.get(key) || 0;
      if (consumed < playerCount) {
        consumedExact.set(key, consumed + 1);
      } else {
        missingEdges.push({ edge: clone(goldEdge), status: "missing" });
      }
    });
    const precision = playerEdges.length ? correctEdgeCount / playerEdges.length : 0;
    const recall = goldEdges.length ? correctEdgeCount / goldEdges.length : 0;
    return {
      precision,
      recall,
      f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
      correctEdgeCount,
      playerEdgeCount: playerEdges.length,
      goldEdgeCount: goldEdges.length,
      incorrectEdgeCount,
      reversedEdgeCount,
      wronglyLabeledEdgeCount,
      missingEdgeCount: missingEdges.length,
      missingEdges,
      edgeAnalyses,
    };
  }

  function localDiscussionEventIdForNode(nodeId) {
    const id = String(nodeId || "").trim();
    return id.includes(":") ? id.split(":")[0] : id;
  }

  function localDiscussionEventIdsForIssue(issue) {
    const edge = issue.edge || {};
    const expected = issue.expected || {};
    return [...new Set([edge.source, edge.target, expected.source, expected.target].map(localDiscussionEventIdForNode).filter(Boolean))];
  }

  function localDiscussionEventCounts(score) {
    const counts = new Map();
    const addIssue = (issue) => {
      localDiscussionEventIdsForIssue(issue).forEach((eventId) => {
        counts.set(eventId, (counts.get(eventId) || 0) + 1);
      });
    };
    (score?.edgeAnalyses || []).filter((analysis) => analysis.status !== "correct").forEach(addIssue);
    (score?.missingEdges || []).forEach(addIssue);
    return counts;
  }

  function localDefaultDiscussionEventId(score) {
    return [...localDiscussionEventCounts(score).entries()]
      .sort((left, right) => (right[1] - left[1]) || left[0].localeCompare(right[0]))[0]?.[0] || "";
  }

  function localDiscussionLeaderForEvent(game, eventId, preferredUserId = "") {
    if (preferredUserId && game.players.includes(preferredUserId)) {
      const ownsFocusedNode = game.nodes.some((node) => (
        localDiscussionEventIdForNode(node.id) === eventId
        && (node.ownerIds || []).includes(preferredUserId)
      ));
      if (ownsFocusedNode) return preferredUserId;
    }
    const ownerCounts = new Map();
    game.nodes
      .filter((node) => localDiscussionEventIdForNode(node.id) === eventId)
      .forEach((node) => {
        (node.ownerIds || []).forEach((ownerId) => {
          if (game.players.includes(ownerId)) ownerCounts.set(ownerId, (ownerCounts.get(ownerId) || 0) + 1);
        });
      });
    return [...ownerCounts.entries()]
      .sort((left, right) => (right[1] - left[1]) || game.players.indexOf(left[0]) - game.players.indexOf(right[0]))[0]?.[0]
      || game.players[0]
      || "";
  }

  function localInitializeDiscussion(game, score, updatedBy = "") {
    const focusEventId = localDefaultDiscussionEventId(score);
    game.discussion = {
      focusEventId,
      leaderUserId: localDiscussionLeaderForEvent(game, focusEventId),
      updatedBy,
      updatedAt: nowIso(),
    };
  }

  function localUpdateDiscussionFocus(store, game, user, input = {}) {
    if (game.phase !== "scoring_discussion") localError(409, "Discussion focus is only editable during Scoring and Discussion.");
    const discussion = game.discussion || { focusEventId: "", leaderUserId: "", updatedBy: "", updatedAt: "" };
    const isTeacher = game.teacherId === user.id;
    const isLeader = discussion.leaderUserId && discussion.leaderUserId === user.id;
    if (!isTeacher && !isLeader) localError(403, "Only the teacher or current discussion leader can change focus.");

    const score = game.scoring.phase2 || localScoreGraph(game.sharedEdges, game.goldEdges);
    const allowedFocusIds = localDiscussionEventCounts(score);
    const requestedFocus = String(input.focusEventId ?? discussion.focusEventId ?? "").trim();
    if (requestedFocus && !allowedFocusIds.has(requestedFocus)) localError(400, "Unknown discussion item.");

    const wantsLeaderChange = Object.prototype.hasOwnProperty.call(input, "leaderUserId");
    if (wantsLeaderChange && !isTeacher) localError(403, "Only the teacher can assign the discussion leader.");
    const requestedLeader = String(input.leaderUserId || "").trim();
    if (requestedLeader && !game.players.includes(requestedLeader)) localError(400, "Discussion leader must be a student in this game.");

    const focusEventId = requestedFocus || localDefaultDiscussionEventId(score);
    game.discussion = {
      focusEventId,
      leaderUserId: wantsLeaderChange
        ? requestedLeader
        : localDiscussionLeaderForEvent(game, focusEventId, discussion.leaderUserId),
      updatedBy: user.id,
      updatedAt: nowIso(),
    };
  }

  function localBuildFinalResults(store, game) {
    const phase2 = game.scoring.phase2 || localScoreGraph(game.startingEdges, game.goldEdges);
    const final = game.scoring.final || localScoreGraph(game.sharedEdges, game.goldEdges);
    const hintPenalties = game.corrections.reduce((sum, correction) => sum + (correction.hintPenalty || 0), 0);
    const correctionPoints = game.corrections.reduce((sum, correction) => sum + (correction.scoreAwarded || 0), 0);
    return {
      phase2Accuracy: phase2,
      finalGraphAccuracy: final,
      hintPenalties,
      correctionPoints,
      teamScore: Math.max(0, Math.round((phase2.f1 * 50) + (final.f1 * 100) + correctionPoints)),
      individualParticipation: game.players.map((userId) => ({
        user: localPublicUser(localRequireUser(store, userId)),
        ...localEnsureParticipation(game, userId),
      })),
    };
  }

  function localSetPhase(store, game, userId, phase) {
    localEnsureTeacher(store, game, userId);
    if (!PHASE_LABELS[phase]) localError(400, "Unknown phase.");
    if (phase === "initial_proposals" && game.phase === "setup") game.sharedEdges = clone(game.startingEdges);
    game.phase = phase;
    if (phase === "collaborative_construction") {
      if (!game.players.length) localError(409, "Add at least one student before collaborative construction.");
      game.collaborativePuzzleProgress = localCollaborativePuzzleProgressFromSharedEdges(game, null);
      game.collaborativeConstructionHistory = [];
      localInitRoundRobin(game, phase);
    }
    if (phase === "scoring_discussion") {
      game.scoring.phase2 = localScoreGraph(game.sharedEdges, game.goldEdges);
      localInitializeDiscussion(game, game.scoring.phase2, userId);
    }
    if (phase === "corrections") {
      if (!game.scoring.phase2) game.scoring.phase2 = localScoreGraph(game.sharedEdges, game.goldEdges);
      if (!game.players.length) localError(409, "Add at least one student before corrections.");
      localInitRoundRobin(game, phase);
    }
    if (phase === "final_results") {
      game.scoring.final = localScoreGraph(game.sharedEdges, game.goldEdges);
      game.finalResults = localBuildFinalResults(store, game);
    }
  }

  function localResetCollaborativeConstruction(store, game, userId) {
    localEnsureTeacher(store, game, userId);
    if (game.phase !== "collaborative_construction") localError(409, "Construction can only be reset during Collaborative Construction.");
    if (!game.players.length) localError(409, "Add at least one student before collaborative construction.");

    game.sharedEdges = clone(game.startingEdges);
    game.collaborativePuzzleProgress = localCollaborativePuzzleProgressFromSharedEdges(game, null);
    game.collaborativeConstructionHistory = [];
    game.proposals.forEach((proposal) => {
      if (proposal.status === "executed") proposal.status = "submitted";
      delete proposal.executedAt;
    });
    game.players.forEach((playerId) => {
      localEnsureParticipation(game, playerId).proposalsExecuted = 0;
    });
    game.scoring = { phase2: null, final: null };
    game.discussion = { focusEventId: "", leaderUserId: "", updatedBy: "", updatedAt: "" };
    game.correctionChoices = [];
    game.corrections = [];
    game.finalResults = null;
    localInitRoundRobin(game, "collaborative_construction");
  }

  function localUndoCollaborativeConstruction(store, game, userId) {
    localEnsureGameAccess(store, game, userId);
    if (game.phase !== "collaborative_construction") localError(409, "Construction moves can only be undone during Collaborative Construction.");
    if (!game.players.length) localError(409, "Add at least one student before collaborative construction.");
    const history = game.collaborativeConstructionHistory || [];
    if (!history.length) localError(409, "There are no collaborative construction moves to undo.");

    const previous = history.pop();
    game.sharedEdges = clone(previous.sharedEdges);
    game.collaborativePuzzleProgress = clone(previous.collaborativePuzzleProgress);
    game.proposals = clone(previous.proposals);
    game.participation = clone(previous.participation);
    game.turn = clone(previous.turn);
  }

  function localRemovePlayer(store, game, teacherId, playerId) {
    localEnsureTeacher(store, game, teacherId);
    const player = localRequireUser(store, playerId);
    if (player.role !== "student") localError(400, "Only student players can be removed.");
    if (!game.players.includes(playerId)) localError(404, "That student is not in this game.");

    const previousTurnUserId = localCurrentTurnUserId(game);
    game.players = game.players.filter((userId) => userId !== playerId);
    game.sourceTexts.forEach((text) => {
      text.assignedUserIds = (text.assignedUserIds || []).filter((userId) => userId !== playerId);
    });
    game.nodes.forEach((node) => {
      node.ownerIds = (node.ownerIds || []).filter((userId) => userId !== playerId);
    });
    game.proposals = game.proposals.filter((proposal) => proposal.playerId !== playerId);
    game.chat = game.chat.filter((message) => message.userId !== playerId);
    game.corrections = game.corrections.filter((correction) => correction.requestedBy !== playerId);
    game.corrections.forEach((correction) => {
      correction.requiredApprovals = (correction.requiredApprovals || []).filter((userId) => userId !== playerId);
      correction.approvals = (correction.approvals || []).filter((userId) => userId !== playerId);
    });
    if (game.puzzleProgress) delete game.puzzleProgress[playerId];
    delete game.participation[playerId];

    if (Array.isArray(game.turn?.order)) {
      game.turn.order = game.turn.order.filter((userId) => userId !== playerId);
      if (!game.turn.order.length) {
        game.turn.index = 0;
      } else if (previousTurnUserId && previousTurnUserId !== playerId && game.turn.order.includes(previousTurnUserId)) {
        game.turn.index = game.turn.order.indexOf(previousTurnUserId);
      } else {
        game.turn.index %= game.turn.order.length;
      }
      game.turn.updatedAt = nowIso();
    }

    if (game.finalResults) game.finalResults = null;
  }

  function localGraphEdgesFromChange(game, change) {
    if (!change) return [];
    if (change.action === "batch") return (change.changes || []).flatMap((childChange) => localGraphEdgesFromChange(game, childChange));
    if (["add", "update"].includes(change.action) && change.edge) return [change.edge];
    if (change.action === "remove") {
      const edge = game.sharedEdges.find((candidate) => candidate.id === change.edgeId);
      return edge ? [edge] : [];
    }
    return [];
  }

  function localNodeScoresForScore(game, score) {
    const correctGoldEdgeIds = new Set(
      (score.edgeAnalyses || [])
        .filter((item) => item.status === "correct" && item.goldEdgeId)
        .map((item) => item.goldEdgeId),
    );
    const nodeTotals = new Map();

    const addEdgeToNode = (nodeId, isCorrect) => {
      if (!nodeTotals.has(nodeId)) {
        nodeTotals.set(nodeId, { correctEdgeCount: 0, totalEdgeCount: 0 });
      }
      const total = nodeTotals.get(nodeId);
      total.totalEdgeCount += 1;
      if (isCorrect) total.correctEdgeCount += 1;
    };

    game.goldEdges.forEach((edge) => {
      const isCorrect = correctGoldEdgeIds.has(edge.id);
      addEdgeToNode(edge.source, isCorrect);
      addEdgeToNode(edge.target, isCorrect);
    });

    return [...nodeTotals.entries()].map(([nodeId, total]) => ({
      nodeId,
      label: game.nodes.find((node) => node.id === nodeId)?.label || nodeId,
      type: game.nodes.find((node) => node.id === nodeId)?.type || "",
      correctEdgeCount: total.correctEdgeCount,
      totalEdgeCount: total.totalEdgeCount,
      score: total.totalEdgeCount ? total.correctEdgeCount / total.totalEdgeCount : 0,
    }));
  }

  function localScoreProposal(store, game, teacherId, proposalId) {
    localEnsureTeacher(store, game, teacherId);
    const proposal = game.proposals.find((candidate) => candidate.id === proposalId);
    if (!proposal) localError(404, "Proposal not found.");
    if (!game.goldEdges.length) localError(409, "Import a ZIP or add gold edges before scoring proposals.");
    const score = {
      ...localScoreGraph(localGraphEdgesFromChange(game, proposal.change), game.goldEdges),
      scoredAt: nowIso(),
      scoredBy: teacherId,
    };
    score.nodeScores = localNodeScoresForScore(game, score);
    proposal.score = score;
  }

  function localInvolvedNodeIds(game, change) {
    const ids = new Set();
    if (change.action === "batch") {
      change.changes.forEach((childChange) => localInvolvedNodeIds(game, childChange).forEach((nodeId) => ids.add(nodeId)));
    } else if (change.action === "add") {
      ids.add(change.edge.source);
      ids.add(change.edge.target);
    } else {
      const edge = game.sharedEdges.find((candidate) => candidate.id === change.edgeId);
      if (edge) {
        ids.add(edge.source);
        ids.add(edge.target);
      }
      if (change.edge) {
        ids.add(change.edge.source);
        ids.add(change.edge.target);
      }
    }
    return [...ids];
  }

  function localPlayerOwnsAnyNode(game, userId, nodeIds) {
    return nodeIds.some((nodeId) => {
      const node = game.nodes.find((candidate) => candidate.id === nodeId);
      return Boolean(node?.ownedByAllStudents || node?.ownerIds?.includes(userId));
    });
  }

  function localNormalizeGraphChange(store, game, input = {}, options = {}) {
    const action = String(input.action || "").trim();
    if (!["add", "remove", "update", "batch"].includes(action)) localError(400, "Proposal action must be add, remove, update, or batch.");
    if (action === "batch") {
      const changes = Array.isArray(input.changes) ? input.changes : [];
      if (!changes.length && !options.allowEmptyBatch) localError(400, "A puzzle proposal must contain at least one placed piece.");
      return { action, changes: changes.map((change) => localNormalizeGraphChange(store, game, change, options)) };
    }
    if (action === "add") {
      return { action, edge: localNormalizeEdgeInput(store, game, input.edge || input, localCreateId(store, "edge", "e")) };
    }
    const edgeId = String(input.edgeId || input.id || "").trim();
    if (!edgeId || !game.sharedEdges.some((edge) => edge.id === edgeId)) localError(400, "Unknown edge.");
    if (action === "remove") return { action, edgeId };
    return { action, edgeId, edge: localNormalizeEdgeInput(store, game, { ...(input.edge || input), id: edgeId }, edgeId) };
  }

  function localNormalizePuzzleProgress(input = {}) {
    const progress = input.progress && typeof input.progress === "object" ? input.progress : input;
    const loosePieces = Array.isArray(progress.loosePieces) ? progress.loosePieces : [];
    const loosePieceIds = new Set(
      loosePieces
        .map((piece) => String(piece.pieceId || piece.argumentId || "").trim())
        .filter(Boolean),
    );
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
          const pieceId = String(slot.pieceId || "").trim();
          const explicitMode = String(slot.mode || slot.placement || "").trim();
          let mode = explicitMode === "connected" || explicitMode === "placed" ? explicitMode : "";
          if (!mode && loosePieceIds.has(pieceId)) mode = "connected";
          if (!mode && placedPieceIds.has(pieceId)) mode = "connected";
          if (!mode) mode = "placed";
          if (mode === "placed" && pieceId) placedPieceIds.add(pieceId);
          return { slotId, pieceId, mode };
        })
        .filter((slot) => slot.slotId && slot.pieceId),
      loosePieces: loosePieces
        .map((piece) => ({
          pieceId: String(piece.pieceId || piece.argumentId || "").trim(),
          left: String(piece.left || "").trim(),
          top: String(piece.top || "").trim(),
        }))
        .filter((piece) => piece.pieceId),
      savedAt: nowIso(),
    };
  }

  function localImportedRoleForRelationLabel(label) {
    const normalized = String(label || "").trim();
    return ["agent", "patient", "location", "time"]
      .find((role) => localImportedRelationLabel(role) === normalized) || "";
  }

  function localPuzzleEventIdForActionNode(nodeId) {
    const id = String(nodeId || "").trim();
    return id.endsWith(":action") ? id.slice(0, -":action".length) : "";
  }

  function localEdgeFromPuzzleProgressSlot(slot) {
    const slotId = String(slot?.slotId || "").trim();
    const pieceId = String(slot?.pieceId || "").trim();
    const divider = slotId.lastIndexOf(":");
    if (divider < 0 || !pieceId) return null;
    const eventId = slotId.slice(0, divider);
    const role = slotId.slice(divider + 1);
    const label = localImportedRelationLabel(role);
    if (!eventId || !label) return null;
    return { source: `${eventId}:action`, target: pieceId, label };
  }

  function localEdgeIdentity(edge) {
    return [edge?.source, edge?.target, edge?.label]
      .map((value) => String(value || "").trim())
      .join("\u0000");
  }

  function localDefaultCollaborativeEventPosition(index) {
    return {
      left: "28px",
      top: `${28 + index * 446}px`,
    };
  }

  function localCollaborativePuzzleProgressFromSharedEdges(game, seedProgress = null) {
    if (!game.puzzleData?.events?.length) return null;
    const normalizedSeed = seedProgress ? localNormalizePuzzleProgress(seedProgress) : { placedEvents: [], slots: [], loosePieces: [] };
    const sharedEdgeKeys = new Set((game.sharedEdges || []).map(localEdgeIdentity));
    const knownNodeIds = new Set((game.nodes || []).map((node) => node.id));
    const slotById = new Map();
    const eventIds = new Set();

    (normalizedSeed.slots || []).forEach((slot) => {
      const edge = localEdgeFromPuzzleProgressSlot(slot);
      if (!edge || !sharedEdgeKeys.has(localEdgeIdentity(edge))) return;
      if (!knownNodeIds.has(edge.source) || !knownNodeIds.has(edge.target)) return;
      slotById.set(slot.slotId, slot);
      const eventId = localPuzzleEventIdForActionNode(edge.source);
      if (eventId) eventIds.add(eventId);
    });

    (game.sharedEdges || []).forEach((edge) => {
      const eventId = localPuzzleEventIdForActionNode(edge.source);
      const role = localImportedRoleForRelationLabel(edge.label);
      if (!eventId || !role || !knownNodeIds.has(edge.target)) return;
      const slotId = `${eventId}:${role}`;
      if (!knownNodeIds.has(slotId)) return;
      if (!slotById.has(slotId)) slotById.set(slotId, { slotId, pieceId: String(edge.target) });
      eventIds.add(eventId);
    });

    const placedById = new Map();
    (normalizedSeed.placedEvents || []).forEach((event) => {
      if (event.eventId) placedById.set(event.eventId, event);
    });
    [...eventIds].forEach((eventId) => {
      if (placedById.has(eventId)) return;
      placedById.set(eventId, {
        eventId,
        ...localDefaultCollaborativeEventPosition(placedById.size),
      });
    });

    return {
      version: 2,
      placedEvents: [...placedById.values()],
      slots: [...slotById.values()],
      loosePieces: (normalizedSeed.loosePieces || [])
        .filter((piece) => [...slotById.values()].some((slot) => slot.pieceId === piece.pieceId)),
      savedAt: nowIso(),
    };
  }

  function localPuzzleProgressForAcceptedProposal(game, proposal) {
    if (!proposal?.metadata?.puzzleProgress) return null;
    const progress = localNormalizePuzzleProgress(proposal.metadata.puzzleProgress);
    const proposalEdgeKeys = new Set(localGraphEdgesFromChange(game, proposal.change).map(localEdgeIdentity));
    if (!proposalEdgeKeys.size) return null;

    const slots = progress.slots.filter((slot) => {
      const edge = localEdgeFromPuzzleProgressSlot(slot);
      return edge && proposalEdgeKeys.has(localEdgeIdentity(edge));
    });
    if (!slots.length) return null;

    const eventIds = new Set();
    const pieceIds = new Set();
    slots.forEach((slot) => {
      const edge = localEdgeFromPuzzleProgressSlot(slot);
      const eventId = localPuzzleEventIdForActionNode(edge?.source);
      if (eventId) eventIds.add(eventId);
      pieceIds.add(slot.pieceId);
    });

    return {
      version: 2,
      placedEvents: progress.placedEvents.filter((event) => eventIds.has(event.eventId)),
      slots,
      loosePieces: progress.loosePieces.filter((piece) => pieceIds.has(piece.pieceId)),
    };
  }

  function localMergePuzzleProgress(baseProgress = null, overlayProgress = null) {
    const base = baseProgress ? localNormalizePuzzleProgress(baseProgress) : { placedEvents: [], slots: [], loosePieces: [] };
    const overlay = overlayProgress ? localNormalizePuzzleProgress(overlayProgress) : { placedEvents: [], slots: [], loosePieces: [] };
    const placedById = new Map();
    const slotById = new Map();
    const looseById = new Map();

    base.placedEvents.forEach((event) => placedById.set(event.eventId, event));
    base.slots.forEach((slot) => slotById.set(slot.slotId, slot));
    base.loosePieces.forEach((piece) => looseById.set(piece.pieceId, piece));
    overlay.placedEvents.forEach((event) => placedById.set(event.eventId, event));
    overlay.slots.forEach((slot) => slotById.set(slot.slotId, slot));
    overlay.loosePieces.forEach((piece) => looseById.set(piece.pieceId, piece));

    return {
      version: 2,
      placedEvents: [...placedById.values()],
      slots: [...slotById.values()],
      loosePieces: [...looseById.values()],
    };
  }

  function localApplyGraphChange(game, change) {
    if (change.action === "batch") {
      change.changes.forEach((childChange) => localApplyGraphChange(game, childChange));
      return;
    }
    if (change.action === "add") {
      if (!game.sharedEdges.some((edge) => edge.id === change.edge.id)) game.sharedEdges.push(clone(change.edge));
      return;
    }
    if (change.action === "remove") {
      game.sharedEdges = game.sharedEdges.filter((edge) => edge.id !== change.edgeId);
      return;
    }
    const index = game.sharedEdges.findIndex((edge) => edge.id === change.edgeId);
    if (index < 0) localError(400, "Unknown edge for update.");
    game.sharedEdges[index] = clone({ ...change.edge, id: change.edgeId });
  }

  function localApplyCorrectionAction(game, action = { type: "noChange" }) {
    if (action.type === "removeEdge") {
      game.sharedEdges = game.sharedEdges.filter((edge) => edge.id !== action.edgeId);
    } else if (action.type === "replaceEdge") {
      const nextEdge = clone({ ...action.edge, id: action.edgeId || action.edge?.id });
      const index = game.sharedEdges.findIndex((edge) => edge.id === nextEdge.id);
      if (index >= 0) game.sharedEdges[index] = nextEdge;
      else game.sharedEdges.push(nextEdge);
    } else if (action.type === "addEdge" && action.edge && !game.sharedEdges.some((edge) => edge.id === action.edge.id)) {
      game.sharedEdges.push(clone(action.edge));
    }
  }

  function localAffectedOwnerIds(game, affectedNodeIds) {
    const ownerIds = new Set();
    affectedNodeIds.forEach((nodeId) => {
      const node = game.nodes.find((candidate) => candidate.id === nodeId);
      if (node?.ownedByAllStudents) {
        game.players.forEach((playerId) => ownerIds.add(playerId));
        return;
      }
      (node?.ownerIds || []).forEach((ownerId) => {
        if (game.players.includes(ownerId)) ownerIds.add(ownerId);
      });
    });
    return [...ownerIds];
  }

  function localOptionAffectedNodeIds(game, choice, option) {
    if (Array.isArray(option.action?.affectedNodeIds)) return option.action.affectedNodeIds;
    if (option.action?.edge) return [option.action.edge.source, option.action.edge.target];
    const edgeId = option.action?.edgeId || choice.edgeId;
    const edge = game.sharedEdges.find((candidate) => candidate.id === edgeId)
      || game.goldEdges.find((candidate) => candidate.id === edgeId);
    return edge ? [edge.source, edge.target] : (choice.affectedNodeIds || []);
  }

  function localApplyCorrection(game, choice, option, correction) {
    localApplyCorrectionAction(game, option.action || { type: "noChange" });
    correction.hintPenalty = correction.hintUsed ? Number(option.hintPenalty ?? 3) : 0;
    correction.scoreAwarded = Math.max(0, (option.correct ? 10 : 0) - correction.hintPenalty);
    correction.status = "applied";
    correction.appliedAt = nowIso();
    choice.status = "resolved";
    choice.resolvedByCorrectionId = correction.id;
    localEnsureParticipation(game, correction.requestedBy).correctionsApplied += 1;
  }

  async function localApi(path, options = {}) {
    const store = loadLocalStore();
    const method = options.method || "GET";
    const body = options.body || {};
    const url = new URL(path, window.location.origin);
    const parts = url.pathname.split("/").filter(Boolean);

    if (method === "GET" && url.pathname === "/api/health") {
      return {
        ok: true,
        local: true,
        sample: {
          joinCode: "RIVER7",
          teacher: "teacher / teacher123",
          students: ["maya / student123", "liam / student123", "noah / student123"],
        },
      };
    }

    if (method === "POST" && url.pathname === "/api/login") {
      const user = localFindUser(store, body.username);
      if (!user || user.password !== String(body.password || "")) localError(401, "Invalid username or password.");
      const token = localToken();
      store.sessions.push({ id: localCreateId(store, "session", "s"), userId: user.id, token, createdAt: nowIso(), lastSeenAt: nowIso() });
      saveLocalStore(store);
      return { user: localPublicUser(user), token };
    }

    if (method === "POST" && url.pathname === "/api/register") {
      const username = normalizeLocalUsername(body.username);
      const password = String(body.password || "");
      const role = String(body.role || "");
      if (!/^[a-z0-9_.@-]{3,64}$/.test(username)) localError(400, "Username must be 3-64 characters using letters, numbers, underscore, dash, dot, or @.");
      if (password.length < 6) localError(400, "Password must be at least 6 characters.");
      if (!["teacher", "student"].includes(role)) localError(400, "Role must be teacher or student.");
      if (localFindUser(store, username)) localError(409, "Username is already registered.");
      const user = { id: localCreateId(store, "user", "u"), username, password, role, createdAt: nowIso() };
      const token = localToken();
      store.users.push(user);
      store.sessions.push({ id: localCreateId(store, "session", "s"), userId: user.id, token, createdAt: nowIso(), lastSeenAt: nowIso() });
      saveLocalStore(store);
      return { user: localPublicUser(user), token };
    }

    const user = localCurrentUser(store);

    if (method === "POST" && url.pathname === "/api/logout") {
      store.sessions = store.sessions.filter((session) => session.token !== state.token);
      saveLocalStore(store);
      return { ok: true };
    }

    if (method === "GET" && url.pathname === "/api/me") return { user: localPublicUser(user) };

    if (method === "GET" && url.pathname === "/api/games") {
      return { games: localListGamesForUser(store, user.id) };
    }

    if (method === "POST" && url.pathname === "/api/games") {
      if (user.role !== "teacher") localError(403, "Only teachers can create games.");
      const game = {
        id: localCreateId(store, "game", "g"),
        title: String(body.title || "MOSAIC GAME").trim() || "MOSAIC GAME",
        joinCode: localGenerateJoinCode(store),
        teacherId: user.id,
        phase: "setup",
        createdAt: nowIso(),
        players: [],
        sourceTexts: [],
        nodes: [],
        startingEdges: [],
        goldEdges: [],
        sharedEdges: [],
        proposals: [],
        chat: [],
        correctionChoices: [],
        corrections: [],
        turn: { phase: null, order: [], index: 0, updatedAt: nowIso() },
        scoring: { phase2: null, final: null },
        discussion: { focusEventId: "", leaderUserId: "", updatedBy: "", updatedAt: "" },
        finalResults: null,
        puzzleData: null,
        puzzleProgress: {},
        collaborativePuzzleProgress: null,
        collaborativeConstructionHistory: [],
        participation: {},
      };
      store.games.push(game);
      saveLocalStore(store);
      return { game: localGetGameView(store, game.id, user.id) };
    }

    if (method === "POST" && url.pathname === "/api/games/join") {
      const code = localNormalizeJoinCode(body.joinCode);
      const game = store.games.find((candidate) => candidate.joinCode === code);
      if (!game) localError(404, `No game uses join code ${code || "(blank)"}.`);
      if (user.role !== "student") localError(403, "Only students join games as players.");
      if (!game.players.includes(user.id)) game.players.push(user.id);
      game.sourceTexts.forEach((text) => {
        if (text.assignToAllStudents && !text.assignedUserIds.includes(user.id)) text.assignedUserIds.push(user.id);
      });
      game.nodes.forEach((node) => {
        if (node.ownedByAllStudents && !node.ownerIds.includes(user.id)) node.ownerIds.push(user.id);
      });
      localEnsureParticipation(game, user.id);
      saveLocalStore(store);
      return { game: localGetGameView(store, game.id, user.id) };
    }

    if (parts[0] === "api" && parts[1] === "games" && parts[2]) {
      const game = localRequireGame(store, parts[2]);

      if (method === "GET" && parts.length === 3) return { game: localGetGameView(store, game.id, user.id) };

      if (method === "GET" && parts[3] === "puzzle-progress") {
        localEnsureGameAccess(store, game, user.id);
        return { progress: clone(game.puzzleProgress?.[user.id] || null) };
      }

      if (method === "POST" && parts[3] === "puzzle-progress") {
        localEnsureGameAccess(store, game, user.id);
        if (!game.puzzleData?.events?.length) localError(409, "This game does not have an imported puzzle.");
        const progress = localNormalizePuzzleProgress(body);
        game.puzzleProgress[user.id] = progress;
        saveLocalStore(store);
        return { progress: clone(progress) };
      }

      if (method === "POST" && parts[3] === "collaborative-puzzle-progress") {
        localEnsureGameAccess(store, game, user.id);
        if (user.role !== "student") localError(403, "Only students update the collaborative puzzle board.");
        if (game.phase !== "collaborative_construction") localError(409, "Collaborative board edits are only open during Collaborative Construction.");
        if (localCurrentTurnUserId(game) !== user.id) localError(409, "It is not your turn.");
        if (!game.puzzleData?.events?.length) localError(409, "This game does not have an imported puzzle.");
        const progress = localCollaborativePuzzleProgressFromSharedEdges(game, body);
        game.collaborativePuzzleProgress = progress;
        saveLocalStore(store);
        return { progress: clone(progress) };
      }

      if (method === "POST" && parts[3] === "import-zip") {
        const title = String(url.searchParams.get("title") || "").trim();
        const importedGameData = await localGameDataFromZip(options.rawBody, { title });
        const result = localImportGameData(store, game, user.id, importedGameData);
        saveLocalStore(store);
        return result;
      }

      if (method === "POST" && parts[3] === "texts") {
        localEnsureTeacher(store, game, user.id);
        const title = String(body.title || "").trim();
        const textBody = String(body.body || body.content || "").trim();
        if (!title) localError(400, "Source text title is required.");
        if (!textBody) localError(400, "Source text body is required.");
        game.sourceTexts.push({
          id: localCreateId(store, "text", "txt-"),
          title,
          body: textBody,
          assignedUserIds: localStudentIdsOnly(store, localResolveUserIds(store, body.assignedUsernames)),
          createdAt: nowIso(),
        });
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "nodes") {
        localEnsureTeacher(store, game, user.id);
        const label = String(body.label || "").trim();
        if (!label) localError(400, "Node label is required.");
        const node = {
          id: body.id ? String(body.id).trim() : localCreateId(store, "node", "n"),
          label,
          type: String(body.type || "concept").trim() || "concept",
          ownerIds: localStudentIdsOnly(store, localResolveUserIds(store, body.ownerUsernames)),
          createdAt: nowIso(),
        };
        if (!/^[A-Za-z0-9:_-]+$/.test(node.id)) localError(400, "Node id can only contain letters, numbers, colon, underscore, or dash.");
        if (game.nodes.some((candidate) => candidate.id === node.id)) localError(409, "Node id already exists.");
        game.nodes.push(node);
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "edges" && ["start", "gold"].includes(parts[4])) {
        localEnsureTeacher(store, game, user.id);
        const edge = localNormalizeEdgeInput(store, game, body, localCreateId(store, "edge", "e"));
        const target = parts[4] === "gold" ? game.goldEdges : game.startingEdges;
        if (target.some((candidate) => candidate.id === edge.id)) localError(409, "Edge id already exists.");
        target.push(edge);
        if (parts[4] === "start" && (game.phase === "setup" || !game.sharedEdges.length)) game.sharedEdges = clone(game.startingEdges);
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "phase") {
        localSetPhase(store, game, user.id, body.phase);
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "DELETE" && parts[3] === "players" && parts[4]) {
        localRemovePlayer(store, game, user.id, parts[4]);
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "proposals" && parts.length === 4) {
        localEnsureGameAccess(store, game, user.id);
        if (user.role !== "student") localError(403, "Only students submit proposals.");
        if (game.phase !== "initial_proposals") localError(409, "Proposals are only open during Initial Proposals.");
        const isPuzzleProposal = body.metadata?.type === "puzzle-board";
        const filledPuzzleSlots = Number(body.metadata?.puzzle?.filledCount || body.metadata?.filledCount || body.metadata?.placedCount || 0);
        const change = localNormalizeGraphChange(store, game, body.change || body, { allowEmptyBatch: isPuzzleProposal });
        const nodeIds = localInvolvedNodeIds(game, change);
        if (isPuzzleProposal && filledPuzzleSlots <= 0) {
          localError(400, "A puzzle proposal must contain at least one placed piece.");
        }
        if (nodeIds.length && !localPlayerOwnsAnyNode(game, user.id, nodeIds)) {
          localError(403, "A proposal must involve at least one node you own.");
        }
        if (!nodeIds.length && !isPuzzleProposal) localError(403, "A proposal must involve at least one node you own.");
        const proposal = {
          id: localCreateId(store, "proposal", "p"),
          playerId: user.id,
          change,
          rationale: String(body.rationale || "").trim(),
          metadata: body.metadata ? clone(body.metadata) : null,
          status: "submitted",
          createdAt: nowIso(),
          executedAt: null,
        };
        let replacedPrevious = false;
        if (isPuzzleProposal) {
          const proposalCount = game.proposals.length;
          game.proposals = game.proposals.filter((candidate) => !(
            candidate.playerId === user.id
            && candidate.status === "submitted"
            && candidate.metadata?.type === "puzzle-board"
          ));
          replacedPrevious = game.proposals.length !== proposalCount;
        }
        game.proposals.push(proposal);
        if (!replacedPrevious) localEnsureParticipation(game, user.id).proposalsSubmitted += 1;
        saveLocalStore(store);
        return { proposal: clone(proposal), game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "proposals" && parts[5] === "execute") {
        localEnsureGameAccess(store, game, user.id);
        if (user.role !== "student") localError(403, "Only students execute proposals.");
        if (game.phase !== "collaborative_construction") localError(409, "Proposal execution is only open during Collaborative Construction.");
        if (localCurrentTurnUserId(game) !== user.id) localError(409, "It is not your turn.");
        const proposal = game.proposals.find((candidate) => candidate.id === parts[4]);
        if (!proposal) localError(404, "Proposal not found.");
        if (proposal.playerId !== user.id) localError(403, "You may only execute your own Phase 1 proposals.");
        if (proposal.status !== "submitted") localError(409, "That proposal has already been executed or closed.");
        localRecordCollaborativeConstructionSnapshot(game);
        localApplyGraphChange(game, proposal.change);
        if (game.puzzleData?.events?.length) {
          const acceptedProgress = localPuzzleProgressForAcceptedProposal(game, proposal);
          game.collaborativePuzzleProgress = localCollaborativePuzzleProgressFromSharedEdges(
            game,
            localMergePuzzleProgress(game.collaborativePuzzleProgress, acceptedProgress),
          );
        }
        proposal.status = "executed";
        proposal.executedAt = nowIso();
        localEnsureParticipation(game, user.id).proposalsExecuted += 1;
        localAdvanceTurn(game);
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "moves") {
        localEnsureGameAccess(store, game, user.id);
        if (user.role !== "student") localError(403, "Only students make moves.");
        if (game.phase !== "collaborative_construction") localError(409, "Moves are only open during Collaborative Construction.");
        if (localCurrentTurnUserId(game) !== user.id) localError(409, "It is not your turn.");
        const source = String(body.source || "");
        const target = String(body.target || "");
        const label = String(body.label || "").trim();
        if (!label) localError(400, "A move needs a relationship label.");
        localRequireNode(game, source);
        localRequireNode(game, target);

        const origin = body.origin === "board" ? "board" : "proposal";
        if (origin === "proposal") {
          const fromOwnProposal = game.proposals.some((proposal) => (
            proposal.playerId === user.id && localProposalContainsEdge(proposal, source, target, label)
          ));
          if (!fromOwnProposal) localError(403, "That connection is not part of one of your proposals.");
        }

        const exact = game.sharedEdges.find((edge) => (
          edge.source === source && edge.target === target && String(edge.label || "") === label
        ));
        if (exact) {
          localError(409, "That connection is already on the puzzle board.");
        }
        const existing = game.sharedEdges.find((edge) => edge.source === source && edge.target === target)
          || (
            origin === "board" && game.puzzleData?.events?.length
              ? game.sharedEdges.find((edge) => edge.source === source && String(edge.label || "") === label)
              : null
          );
        if (existing) {
          localRecordCollaborativeConstructionSnapshot(game);
          existing.source = source;
          existing.target = target;
          existing.label = label;
        } else {
          localRecordCollaborativeConstructionSnapshot(game);
          game.sharedEdges.push({ id: localCreateId(store, "edge", "e"), source, target, label });
        }
        if (game.puzzleData?.events?.length) {
          game.collaborativePuzzleProgress = localCollaborativePuzzleProgressFromSharedEdges(
            game,
            body.puzzleProgress || game.collaborativePuzzleProgress,
          );
        }
        localEnsureParticipation(game, user.id).proposalsExecuted += 1;
        localAdvanceTurn(game);
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "construction" && parts[4] === "submit") {
        localEnsureGameAccess(store, game, user.id);
        if (user.role !== "student") localError(403, "Only students submit construction turns.");
        if (game.phase !== "collaborative_construction") localError(409, "Turn submission is only open during Collaborative Construction.");
        if (localCurrentTurnUserId(game) !== user.id) localError(409, "It is not your turn.");
        localRecordCollaborativeConstructionSnapshot(game);
        if (game.puzzleData?.events?.length && body.puzzleProgress) {
          game.collaborativePuzzleProgress = localNormalizePuzzleProgress(body.puzzleProgress);
        }
        const knownNodeIds = new Set((game.nodes || []).map((node) => node.id));
        for (const boardEdge of Array.isArray(body.boardEdges) ? body.boardEdges : []) {
          const edge = boardEdge?.edge || boardEdge;
          const source = String(edge?.source || "");
          const target = String(edge?.target || "");
          const label = String(edge?.label || "").trim();
          if (!source || !target || !label || !knownNodeIds.has(source) || !knownNodeIds.has(target)) continue;
          const exact = game.sharedEdges.find((candidate) => (
            candidate.source === source && candidate.target === target && String(candidate.label || "") === label
          ));
          if (exact) continue;
          const existing = game.sharedEdges.find((candidate) => candidate.source === source && candidate.target === target);
          if (existing) existing.label = label;
          else game.sharedEdges.push({ id: localCreateId(store, "edge", "e"), source, target, label });
          break;
        }
        localEnsureParticipation(game, user.id).proposalsExecuted += 1;
        localAdvanceTurn(game);
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "proposals" && parts[5] === "score") {
        localScoreProposal(store, game, user.id, parts[4]);
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "construction" && parts[4] === "reset") {
        if (user.role === "teacher") localResetCollaborativeConstruction(store, game, user.id);
        else localUndoCollaborativeConstruction(store, game, user.id);
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "chat") {
        localEnsureGameAccess(store, game, user.id);
        if (!phaseAllowsChat(game.phase)) localError(409, "Chat is disabled during this phase.");
        const message = String(body.message || "").trim();
        if (!message) localError(400, "Chat message cannot be empty.");
        game.chat.push({ id: localCreateId(store, "chat", "m"), userId: user.id, phase: game.phase, message, createdAt: nowIso() });
        localEnsureParticipation(game, user.id).chatsSent += 1;
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "DELETE" && parts[3] === "chat" && parts[4]) {
        localEnsureTeacher(store, game, user.id);
        const messageIndex = game.chat.findIndex((message) => message.id === parts[4]);
        if (messageIndex < 0) localError(404, "Chat message not found.");
        const [deleted] = game.chat.splice(messageIndex, 1);
        saveLocalStore(store);
        return {
          deletedChatId: deleted.id,
          game: localGetGameView(store, game.id, user.id),
        };
      }

      if (method === "POST" && parts[3] === "discussion") {
        localEnsureGameAccess(store, game, user.id);
        localUpdateDiscussionFocus(store, game, user, body);
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "corrections" && parts.length === 4) {
        localEnsureGameAccess(store, game, user.id);
        if (user.role !== "student") localError(403, "Only students submit corrections.");
        if (game.phase !== "corrections") localError(409, "Corrections are only open during the Corrections phase.");
        if (localCurrentTurnUserId(game) !== user.id) localError(409, "It is not your turn.");
        const choice = game.correctionChoices.find((candidate) => candidate.id === body.choiceId);
        if (!choice) localError(404, "Correction choice not found.");
        if (choice.status && choice.status !== "open") localError(409, "That correction choice is already resolved.");
        const option = choice.options.find((candidate) => candidate.id === body.optionId);
        if (!option) localError(404, "Correction option not found.");
        const affectedNodeIds = localOptionAffectedNodeIds(game, choice, option);
        const requiredApprovals = localAffectedOwnerIds(game, affectedNodeIds);
        const correction = {
          id: localCreateId(store, "correction", "corr"),
          choiceId: choice.id,
          edgeId: choice.edgeId || option.action?.edgeId || null,
          optionId: option.id,
          requestedBy: user.id,
          affectedNodeIds,
          requiredApprovals,
          approvals: requiredApprovals.includes(user.id) ? [user.id] : [],
          hintUsed: Boolean(body.hintUsed),
          hintPenalty: 0,
          scoreAwarded: 0,
          status: "pending",
          createdAt: nowIso(),
          appliedAt: null,
        };
        game.corrections.push(correction);
        localEnsureParticipation(game, user.id).correctionsSubmitted += 1;
        if (correction.hintUsed) localEnsureParticipation(game, user.id).hintsUsed += 1;
        if (correction.approvals.length === correction.requiredApprovals.length) {
          localApplyCorrection(game, choice, option, correction);
          localAdvanceTurn(game);
        }
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }

      if (method === "POST" && parts[3] === "corrections" && parts[5] === "approve") {
        localEnsureGameAccess(store, game, user.id);
        if (user.role !== "student") localError(403, "Only student owners approve corrections.");
        const correction = game.corrections.find((candidate) => candidate.id === parts[4]);
        if (!correction) localError(404, "Correction not found.");
        if (correction.status === "pending" && correction.requiredApprovals.includes(user.id) && !correction.approvals.includes(user.id)) {
          correction.approvals.push(user.id);
          localEnsureParticipation(game, user.id).approvalsGiven += 1;
        }
        if (correction.status === "pending" && correction.approvals.length === correction.requiredApprovals.length) {
          const choice = game.correctionChoices.find((candidate) => candidate.id === correction.choiceId);
          const option = choice?.options.find((candidate) => candidate.id === correction.optionId);
          if (choice && option) {
            localApplyCorrection(game, choice, option, correction);
            localAdvanceTurn(game);
          }
        }
        saveLocalStore(store);
        return { game: localGetGameView(store, game.id, user.id) };
      }
    }

    localError(404, "Local API route not found.");
  }

  function bindEvents() {
    bindAuthenticationDialogs();
    els.toastClose?.addEventListener("click", closeToast);
    bindChatToggle();
    bindSharedGraphCanvas();
    bindProposalHelp();

    bindSharedGraphControls();
    bindAuthenticationForms();
    els.headerPlayersButton?.addEventListener("click", event => {
      event.stopPropagation();
      const isOpen = !els.headerPlayersCard.hidden;
      els.headerPlayersCard.hidden = isOpen;
      els.headerPlayersButton.setAttribute(
        "aria-expanded",
        String(!isOpen)
      );
    });
    els.backToMenuButton?.addEventListener("click", () => {
      closeGameView();
      loadGames().catch((error) => setStatus(error.message, true));
    });
    document
    .querySelector("#mpCopyJoinCodeButton")
    ?.addEventListener("click", async () => {
      const code =
        document
          .querySelector("#mpJoinCode")
          ?.textContent
          ?.trim();
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        const button =
          document.querySelector("#mpCopyJoinCodeButton");
        if (!button) return;
        const originalText = button.textContent;
        button.textContent = "Copied ✓";
        setTimeout(() => {
          button.textContent = originalText;
        }, 1500);
      } catch (error) {
        setStatus("Could not copy the join code.", true);
      }
    });
    document.addEventListener("click", event => {
      if (
        !els.headerPlayersCard ||
        els.headerPlayersCard.hidden
      ) {
        return;
      }
      if (
        !event.target.closest(".mp-header-players-wrapper")
      ) {
        els.headerPlayersCard.hidden = true;
        els.headerPlayersButton?.setAttribute(
          "aria-expanded",
          "false"
        );
      }
    });
    bindWorkspaceNavigation();
    bindPhaseHelpControls();
    bindLobbyNavigation();
    // els.showPuzzleButton.addEventListener("click", () => {
    //   const target = usesPuzzleBoardSharedGraph() ? els.sharedGraphPanel : document.querySelector(".game-panel");
    //   target?.scrollIntoView({ behavior: "smooth", block: "start" });
    // });
    els.solutionBoardButton?.addEventListener("click", () => {
      const target = document.querySelector(".game-panel");
      target?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    });
    bindComparisonControls();

    bindGameSessionForms();

    bindPhaseTransitions();
    bindEndGameButton();

    bindConstructionControls();
    bindProposalForms();

    bindChatMessages();
  }











  async function removePlayer(playerId, username) {
    if (!roleIsTeacher()) throw new Error("Only teachers can remove players.");
    const confirmed = window.confirm(`Remove ${username} from this game?`);
    if (!confirmed) return;
    const { game } = await api(`/api/games/${state.game.id}/players/${encodeURIComponent(playerId)}`, {
      method: "DELETE",
    });
    state.game = game;
    await loadGames();
    renderGame();
    setStatus(`Removed ${username} from the game.`);
  }

  function renderGame() {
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
    renderBoardBanner();
    renderHeaderPlayers();
    const showSolutionBoard = roleIsTeacher() && ["setup", "initial_proposals"].includes(state.game?.phase);
    if (els.solutionBoardAction) {
      els.solutionBoardAction.hidden = !showSolutionBoard;
    }
    // Students must not sit on the Review tab (the answer key) during live play.
    if (state.user?.role === "student" && state.game && state.game.phase !== "final_results") {
      const reviewActive = document.querySelector("#reviewMode")?.classList.contains("active");
      if (reviewActive) document.querySelector('.mode-tab[data-mode="puzzle"]')?.click();
    }
    if (!state.game) {
      els.workspace.hidden = true;
      // // Hide the puzzle/board navigation when no game is open.
      // if (els.showPuzzleButton) {
      //   els.showPuzzleButton.hidden = true;
      // }
      state.pendingCollaborativeMove = null;
      syncCollaborativeMoveSubmitButton();
      if (els.backToMenuButton) {
        els.backToMenuButton.hidden = true;
      }
      if (els.phaseControlRow) {
        els.phaseControlRow.hidden = true;
      }
      // const missionGuide = document.querySelector("#mpMissionGuide");

      // if (missionGuide) {
      //   missionGuide.hidden = true;
      // }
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
    //renderMissionGuide();
    renderWorkspaceTabs();
    renderPhaseControls();
    // els.showPuzzleButton.hidden = !state.game.puzzleData?.events?.length;
    // els.showPuzzleButton.textContent = usesPuzzleBoardSharedGraph() ? "Shared board" : "View puzzle";
    syncSubmitPuzzleButton();
    // // The shared puzzle board is only built from Collaborative Construction onward,
    // // and turns only exist in the two round-robin phases.
    // if (els.sharedGraphPanel) {
    //   els.sharedGraphPanel.hidden = ["setup", "initial_proposals"].includes(state.game.phase);
    // }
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
    // if (els.proposalsPanel) {
    //   // Teacher-only proposal review/scoring. Students submit from the board
    //   // controls and execute later from node detail in the puzzle board.
    //   els.proposalsPanel.hidden = state.game.phase === "setup" || !roleIsTeacher();
    // }
    // Students read the story on their board, so the duplicated source text is
    // teacher-only (kept for students in graph-only games where it is the only
    // copy of their assigned texts).
    //els.assignedTexts.hidden = !roleIsTeacher() && boardVisible;
    // if (els.proposalsPanel && els.belowBoard && proposalsHome) {
    //   if (els.proposalsPanel.parentElement === els.belowBoard) {
    //     proposalsHome.insertBefore(els.proposalsPanel, els.scoringPanel);
    //   }
    //   els.belowBoard.hidden = true;
    // }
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
    renderGraph();
    syncImportedPuzzleBoard();
    renderNodeDetail();
    renderProposals();
    renderScoring();
    renderCorrections();
    renderChat();
    renderWorkspacePanels();
    maybeOpenPhaseHelpForPhase();
  }















































  function renderAssignments() {
    els.playerList.innerHTML = "";
    const students =
    state.game.players.filter(
      (user) => user.role === "student"
    );
    const studentCount =
      document.querySelector("#mpStudentCount");
    if (studentCount) {
      studentCount.textContent = students.length;
    }
    state.game.players
      .filter((user) => user.role === "student")
      .forEach((user) => {
      const chip = document.createElement("span");
      chip.className = "mp-chip mp-player-chip";
      chip.style.setProperty("--player-color", playerColor(user.id));

      const marker = document.createElement("span");
      marker.className = "mp-player-color-dot";
      marker.setAttribute("aria-hidden", "true");

      const name = document.createElement("span");
      name.textContent = user.username;

      chip.append(marker, name);
      if (roleIsTeacher() && state.game.phase === "setup") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "mp-remove-player-button";
        button.textContent = "Remove";
        button.addEventListener("click", () => removePlayer(user.id, user.username).catch((error) => setStatus(error.message, true)));
        chip.append(button);
      }

      els.playerList.append(chip);
    });

    els.assignedTexts.innerHTML = state.game.sourceTexts.length
      ? state.game.sourceTexts.map((text) => `
        <article class="mp-text-card">
          <strong>${escapeHtml(text.title)}</strong>
          <p>${escapeHtml(text.body)}</p>
        </article>
      `).join("")
      : "<p>No visible source texts.</p>";

    els.assignedNodes.innerHTML = state.game.nodes.length
      ? state.game.nodes.map((node) => `
        <span class="mp-chip">${escapeHtml(node.label)} <small>${escapeHtml((node.ownerNames || []).join(", "))}</small></span>
      `).join("")
      : "<p>No visible graph nodes.</p>";
  }

  function populateNodeAndEdgeControls() {
    const nodeSelects = [
      els.proposalForm.elements.source,
      els.proposalForm.elements.target,
    ];
    nodeSelects.forEach((select) => fillNodeSelect(select));
    fillEdgeSelect(els.proposalForm.elements.edgeId);
    syncProposalFields();
  }

  function fillNodeSelect(select) {
    const current = select.value;
    select.innerHTML = state.game.nodes.map((node) => (
      `<option value="${escapeHtml(node.id)}">${escapeHtml(node.label)}</option>`
    )).join("");
    if ([...select.options].some((option) => option.value === current)) select.value = current;
  }

  function fillEdgeSelect(select) {
    const current = select.value;
    select.innerHTML = state.game.sharedEdges.map((edge) => (
      `<option value="${escapeHtml(edge.id)}">${escapeHtml(edgeLabel(edge))}</option>`
    )).join("");
    if ([...select.options].some((option) => option.value === current)) select.value = current;
  }




























































































































































































































































































































































































































  observeMultiplayerGraphLayout();

  boot();
})();
