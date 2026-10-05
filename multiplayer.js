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
import { createPhaseControls, phaseLabel } from "./client/workspace/phases.js";
import { createDiscussion } from "./client/multiplayer/discussion.js";
import { createChat } from "./client/multiplayer/chat.js";
import { createCorrectionsResults } from "./client/multiplayer/corrections-results.js";
import { createApiClient } from "./client/core/api.js";
import { createAuthentication } from "./client/session/authentication.js";
import { createGameSession } from "./client/session/games.js";
import { createMultiplayerState } from "./client/core/state.js";
import {
  collectMultiplayerElements, cssEscape, escapeMultiplayerHtml as escapeHtml,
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

  let activeWorkspaceTab = null;
  clearLegacySessionStorage();

  const { api, discoverApiBase } = createApiClient({
    state, setStatus, updateBuildBadge,
    handleSessionExpired: () => handleSessionExpired(),
  });
  const { loadGames, closeGameView, stopPolling, renderGameList, refreshSession, bindGameSessionForms, bindEndGameButton, invalidateGameLoads } = createGameSession({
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

  const { showHomeView, renderWorkspaceTabs, renderWorkspacePanels, showGameWorkspace, bindWorkspaceNavigation, bindLobbyNavigation } = createWorkspaceNavigation({
    state, els,
    workspace: {
      get activeWorkspaceTab() { return activeWorkspaceTab; },
      set activeWorkspaceTab(value) { activeWorkspaceTab = value; },
    },
    roleIsTeacher, closeGameView, loadGames, renderGameList, setStatus,
    refreshSession, setPrivateBoardMode: (...args) => multiplayerPuzzleBridge.setPrivateBoardMode(...args), renderComparisonView: (...args) => renderComparisonView(...args),
  });
  const { renderPhaseProgress, renderPhaseDropdown, maybeOpenPhaseHelpForPhase, renderPhaseControls, bindPhaseHelpControls, bindPhaseTransitions } = createPhaseControls({ state, els, roleIsTeacher, api, renderGame, setStatus, escapeHtml });
  const { discussionEventIdForNode, discussionEventLabel, discussionFocusEventId, discussionItemForEvent, renderDiscussionPriorities } = createDiscussion({
    state, els, api, renderGame, setStatus, roleIsTeacher, userName,
    nodeLabel, edgeLabel, scoreStatusLabel: (...args) => sharedGraph.scoreStatusLabel(...args), graphScoreForPhase: (...args) => sharedGraph.graphScoreForPhase(...args), missingDiscussionEdgeId: (...args) => sharedGraph.missingDiscussionEdgeId(...args), escapeHtml,
  });
  const { renderChat, phaseAllowsChat, bindChatToggle, bindChatMessages } = createChat({
    state, els, api, renderGame, setStatus, roleIsTeacher, userName, phaseLabel,
    formData, resetForm, syncLayoutAfterChatDockChange: (...args) => sharedGraph.syncLayoutAfterChatDockChange(...args),
  });
  const { renderScoring, stat, renderCorrections } = createCorrectionsResults({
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



const { usesPrivatePuzzleBoard, syncSubmitPuzzleButton, syncImportedPuzzleBoard, usesCollaborativePuzzleBoard, bindMultiplayerPuzzleProgress } = multiplayerPuzzleBridge;

const { syncCollaborativeMoveSubmitButton, renderGraph, renderNodeDetail, bindSharedGraphCanvas, bindSharedGraphControls, bindConstructionControls, observeMultiplayerGraphLayout } = sharedGraph;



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

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normalizeLocalUsername(username) {
    return String(username || "").trim().toLowerCase();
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
