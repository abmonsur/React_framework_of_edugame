"use strict";

// The matching URL guarantees the puzzle entry runs before multiplayer,
// including when both entries are requested independently by index.html.
import "./app.js?v=80";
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
  let submissionBoardRenderCount = 0;
  let activeSubmissionBoardPan = null;
  let activeSharedGraphPan = null;
  let activeWorkspaceTab = null;
  let privateBoardMode = null;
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
    renderGame, showHomeView: () => showHomeView(), syncSubmitPuzzleButton, formData, normalizeLocalUsername,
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
    refreshSession, setPrivateBoardMode, renderComparisonView: (...args) => renderComparisonView(...args),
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
    nodeLabel, edgeLabel, scoreStatusLabel, graphScoreForPhase, missingDiscussionEdgeId, escapeHtml,
  });
  const { renderChat, deleteChat, setChatCollapsed, syncChatDockState, phaseAllowsChat,
    bindChatToggle, bindChatMessages } = createChat({
    state, els, api, renderGame, setStatus, roleIsTeacher, userName, phaseLabel,
    formData, resetForm, syncLayoutAfterChatDockChange,
  });
  const { submitCorrection, approveCorrection, renderScoring, renderFlatScoreIssues,
    stat, renderFinalResults, renderCorrections } = createCorrectionsResults({
    state, els, api, renderGame, setStatus, userName, edgeLabel, escapeHtml,
    graphScoreForPhase, renderDiscussionPriorities,
  });

  const proposals = createProposals({
    api,
    createProposalGraphPreview,
    createSubmittedPuzzleGraph,
    els,
    escapeHtml,
    formData,
    nodeLabel,
    renderComparisonView: (...args) => comparisonController.renderComparisonView(...args),
    renderGame,
    resetForm,
    roleIsTeacher,
    saveCurrentPuzzleProgress,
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
    graphEdgesFromChange,
    graphEdgesFromPuzzleSubmission,
    nodeLabel,
    relationLabelForPuzzleRole,
    state,
    submittedEventIdForSlotId,
    submittedRoleLabel,
    userName,
  });
  const comparisonSubmissions = createComparisonSubmissions({
    SUBMISSION_BOARD_ZOOM_STEP,
    analyzeGraphAlternatives: (...args) => comparisonModel.analyzeGraphAlternatives(...args),
    appendSvgArrowMarker,
    appendSvgLabel,
    applySubmissionReviewZoom,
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
    createPuzzlePieceValue,
    createSubmissionBoardZoomControls,
    createSubmittedPuzzleEdges,
    createSvgElement,
    edgeFromPuzzleSlot,
    edgeLabel,
    els,
    escapeHtml,
    fallbackComparisonSlot: (...args) => comparisonModel.fallbackComparisonSlot(...args),
    mergeComparisonPuzzleEvent: (...args) => comparisonModel.mergeComparisonPuzzleEvent(...args),
    nodeLabel,
    nextSubmissionBoardRenderCount: () => (submissionBoardRenderCount += 1),
    normalizeComparisonPuzzleEvent: (...args) => comparisonModel.normalizeComparisonPuzzleEvent(...args),
    puzzleRoleFromSlotId: (...args) => comparisonModel.puzzleRoleFromSlotId(...args),
    renderComparisonView: (...args) => comparisonController.renderComparisonView(...args),
    sceneForSubmittedEvent,
    setSubmissionReviewZoom,
    sortedSubmissionSlots,
    startSubmissionBoardPan,
    state,
    studentPlayers,
    submissionReviewZoom,
    submittedEventIdForSlotId,
    submittedFallbackEvent,
    submittedPieceInfoById,
    submittedPuzzleProgress,
    submittedRoleLabel,
    submittedSlotEdgeId,
    suppressSubmissionBoardClick,
    syncSubmittedPuzzleBoardStage,
    updateSubmittedPuzzleEdges,
    userName,
  });
  const comparisonGraphEvent = createGraphEventComparison({
    analyzeContextAlternatives: (...args) => comparisonModel.analyzeContextAlternatives(...args),
    appendSvgArrowMarker,
    appendSvgLabel,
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
    sceneForSubmittedEvent,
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
          state.game.phase === "setup"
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

  function canExecuteProposal(proposal) {
    return state.user?.role === "student"
      && state.game?.phase === "collaborative_construction"
      && state.game.currentTurnUserId === state.user.id
      && proposal.playerId === state.user.id
      && proposal.status === "submitted";
  }

  async function boot() {
    bindEvents();
    window.onPuzzleProgressChange = (progress) => handlePuzzleProgressChange(progress);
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
    els.graph?.addEventListener("click", (event) => {
      const nodeEl = event.target.closest(".mp-node");
      if (!nodeEl) return;
      const nodeId = nodeEl.dataset.nodeId || "";
      state.selectedNodeId = state.selectedNodeId === nodeId ? "" : nodeId;
      renderGame();
    });
    els.graph?.addEventListener("click", suppressSharedGraphPanClick, true);

els.graph?.addEventListener("wheel", (event) => {
  if (!els.graph?.classList.contains("mp-puzzle-shared-graph")) return;
  // Ctrl/Cmd + scroll: Zoom in or out
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    const wheelDelta =
      Math.abs(event.deltaY) >= Math.abs(event.deltaX)
        ? event.deltaY
        : event.deltaX;

    const zoomFactor = Math.exp(
      -wheelDelta *
      (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL
        ? 0.0015
        : 0.045)
    );
    setSharedGraphZoom(sharedGraphZoom() * zoomFactor, {
      clientX: event.clientX,
      clientY: event.clientY,
    });

    return;
  }
  // Normal mouse wheel / trackpad: Scroll the board
  event.preventDefault();
  const multiplier =
    event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? els.graph.clientHeight
        : 1;
  els.graph.scrollLeft += event.deltaX * multiplier;
  els.graph.scrollTop += event.deltaY * multiplier;
}, { passive: false });
    bindProposalHelp();

    els.graph?.addEventListener("pointerdown", startSharedGraphPan);
    els.sharedGraphZoomOutButton?.addEventListener("click", () => {
      setSharedGraphZoom(sharedGraphZoom() - SHARED_GRAPH_ZOOM_STEP);
    });
    els.sharedGraphZoomInButton?.addEventListener("click", () => {
      setSharedGraphZoom(sharedGraphZoom() + SHARED_GRAPH_ZOOM_STEP);
    });
    els.sharedGraphResetZoomButton?.addEventListener("click", () => {
      setSharedGraphZoom(1);
    });
    els.sharedGraphZoomSlider?.addEventListener("input", () => {
      setSharedGraphZoom(Number(els.sharedGraphZoomSlider.value) / 100);
    });
    els.toggleSharedPuzzleEventsButton?.addEventListener("click", () => {
      toggleSharedPuzzleSidePanel("events");
    });
    els.toggleSharedPuzzleArgumentsButton?.addEventListener("click", () => {
      toggleSharedPuzzleSidePanel("arguments");
    });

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

    els.resetConstructionButton?.addEventListener("click", () => {
      resetConstruction().catch((error) => setStatus(error.message, true));
    });
    els.submitCollaborativeMoveButton?.addEventListener("click", () => {
      submitCollaborativePuzzleMove().catch((error) => setStatus(error.message, true));
    });

    bindProposalForms();

    bindChatMessages();
  }





  async function executeProposal(proposalId) {
    const { game } = await api(`/api/games/${state.game.id}/proposals/${proposalId}/execute`, {
      method: "POST",
      body: {},
    });
    state.game = game;
    renderGame();
    setStatus("Proposal executed.");
  }

  async function resetConstruction() {
    if (state.game?.phase !== "collaborative_construction") {
      throw new Error("The board can only be reset during Collaborative Construction.");
    }
    const teacherReset = roleIsTeacher();
    if (!teacherReset && state.game?.collaborativeConstructionUndoAvailable === false) {
      throw new Error("There are no collaborative construction moves to undo.");
    }
    const confirmed = window.confirm(teacherReset
      ? "Reset the entire collaborative board to its initial state?"
      : "Undo the most recent collaborative construction move?");
    if (!confirmed) return;

    const button = els.resetConstructionButton;
    if (button) {
      button.disabled = true;
      button.classList.add("mp-btn-loading");
    }
    try {
      const { game } = await api(`/api/games/${state.game.id}/construction/reset`, {
        method: "POST",
        body: {},
      });
      state.game = game;
      state.selectedNodeId = "";
      renderGame();
      setStatus(teacherReset
        ? "The collaborative board was reset to its initial state."
        : "The most recent collaborative construction move was undone.");
    } finally {
      if (button) {
        button.disabled = false;
        button.classList.remove("mp-btn-loading");
      }
    }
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
            ? "Complete the whole story graph"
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


  function syncImportedPuzzleBoard() {
    const puzzleData = state.game?.puzzleData;
    if (!puzzleData?.events?.length) return;
    if (typeof window.renderGame !== "function") {
      setStatus("Imported ZIP was saved, but the local puzzle renderer is not available. Refresh the page and select the game again.", true);
      return;
    }
    const collaborativeBoard = usesCollaborativePuzzleBoard();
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
      interactionEnabled ? "interactive" : "readonly",
      state.game.currentTurnUserId || "",
      state.user?.id || "",
      puzzleProgressSignature(progress),
    ].join("|");
    if (state.renderedPuzzleKey === key) return;
    try {
      window.renderGame(puzzleData, {
        solutionMode,
        interactionEnabled,
        puzzleTargets,
        boardZoom: collaborativeBoard ? state.sharedGraphZoom : undefined,
      });
      if (typeof window.setSetupCollapsed === "function") window.setSetupCollapsed(true);
      if (typeof window.setOptionsCollapsed === "function") window.setOptionsCollapsed(true);
      const puzzleBoard = collaborativeBoard ? els.sharedPuzzleBoard : document.querySelector("#puzzleBoard");
      if (!puzzleBoard?.children.length) {
        throw new Error("The imported puzzle board rendered with no puzzle content.");
      }
      restorePuzzleProgressForCurrentBoard();
      if (collaborativeBoard) {
        state.sharedGraphZoom = typeof window.getPuzzleBoardZoom === "function"
          ? window.getPuzzleBoardZoom()
          : state.sharedGraphZoom;
        state.collaborativePuzzleRenderBaseline = clone(progress || {});
        setSharedGraphZoomControlsVisible(true);
      }
      state.renderedPuzzleKey = key;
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

  function puzzleProgressSignature(progress) {
    if (!progress || typeof progress !== "object") return "";
    const compact = {
      placedEvents: progress.placedEvents || [],
      slots: progress.slots || [],
      loosePieces: progress.loosePieces || [],
    };
    return JSON.stringify(compact);
  }

  function puzzleProgressSlotMap(progress) {
    const map = new Map();
    (progress?.slots || []).forEach((slot) => {
      if (slot?.slotId && slot?.pieceId) map.set(slot.slotId, slot.pieceId);
    });
    return map;
  }

  function relationLabelForPuzzleRole(role) {
    return {
      agent: "does",
      patient: "acts on",
      location: "happens at",
      time: "happens when",
    }[role] || "relates to";
  }

  function edgeFromPuzzleSlot(slot) {
    const slotId = String(slot?.slotId || "").trim();
    const pieceId = String(slot?.pieceId || "").trim();
    const divider = slotId.lastIndexOf(":");
    if (divider < 0 || !pieceId) return null;
    const eventId = slotId.slice(0, divider);
    const role = slotId.slice(divider + 1);
    if (!eventId || !role) return null;
    return {
      source: `${eventId}:action`,
      target: pieceId,
      label: relationLabelForPuzzleRole(role),
    };
  }

  function collaborativeProgressChange(progress) {
    const baseline = state.collaborativePuzzleRenderBaseline || collaborativePuzzleDisplayProgress();
    const previousSlots = puzzleProgressSlotMap(baseline);
    const knownNodeIds = new Set((state.game?.nodes || []).map((node) => node.id));
    const changedSlots = (progress?.slots || [])
      .filter((slot) => previousSlots.get(slot.slotId) !== slot.pieceId);

    let hasOffGraphSlot = false;
    for (const slot of changedSlots) {
      const edge = edgeFromPuzzleSlot(slot);
      if (!edge?.source || !edge?.target || !edge?.label) continue;
      if (knownNodeIds.has(edge.source) && knownNodeIds.has(edge.target)) {
        return { edge, hasOffGraphSlot: false };
      }
      hasOffGraphSlot = true;
    }

    return { edge: null, hasOffGraphSlot };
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

  function syncCollaborativeMoveSubmitButton() {
    const button = els.submitCollaborativeMoveButton;
    if (!button) return;
    if (!usesCollaborativePuzzleBoard()) state.pendingCollaborativeMove = null;
    const isMyTurn = canEditCollaborativePuzzleBoard();
    button.hidden = !isMyTurn;
    button.disabled = state.collaborativeMovePending;
    button.title = "Submit the current board and advance the turn";
  }

  async function submitCollaborativePuzzleMove() {
    if (!canEditCollaborativePuzzleBoard()) {
      syncCollaborativeMoveSubmitButton();
      restorePuzzleProgressForCurrentBoard();
      return;
    }
    const progress = typeof window.exportPuzzleProgress === "function"
      ? window.exportPuzzleProgress()
      : null;
    const boardProposal = typeof window.buildPuzzleProposalFromBoard === "function"
      ? window.buildPuzzleProposalFromBoard()
      : null;
    await submitCollaborativeTurn(progress, boardProposal?.boardEdges || []);
  }

  async function submitCollaborativeTurn(progress, boardEdges = []) {
    if (state.collaborativeMovePending) return;
    state.collaborativeMovePending = true;
    try {
      const { game } = await api(`/api/games/${state.game.id}/construction/submit`, {
        method: "POST",
        body: { puzzleProgress: progress, boardEdges },
      });
      state.game = game;
      state.pendingCollaborativeMove = null;
      state.selectedNodeId = "";
      state.renderedPuzzleKey = "";
      renderGame();
      setStatus("Move added to the collaborative puzzle board. The turn passes to the next player.");
    } finally {
      state.collaborativeMovePending = false;
    }
  }

  function canSavePuzzleProgress() {
    return Boolean(state.user && state.game?.id && state.game.puzzleData?.events?.length);
  }

  function schedulePuzzleProgressSave(progress) {
    if (!canSavePuzzleProgress()) return;
    state.pendingPuzzleProgress = progress;
    if (state.puzzleSaveTimer) window.clearTimeout(state.puzzleSaveTimer);
    state.puzzleSaveTimer = window.setTimeout(() => {
      const pending = state.pendingPuzzleProgress;
      state.pendingPuzzleProgress = null;
      state.puzzleSaveTimer = null;
      saveCurrentPuzzleProgress(pending).catch((error) => setStatus(error.message, true));
    }, 450);
  }

  async function saveCurrentPuzzleProgress(progress) {
    if (!canSavePuzzleProgress()) return null;
    const currentProgress = progress || (typeof window.exportPuzzleProgress === "function" ? window.exportPuzzleProgress() : null);
    if (!currentProgress) return null;
    const { progress: savedProgress } = await api(`/api/games/${state.game.id}/puzzle-progress`, {
      method: "POST",
      body: { progress: currentProgress },
    });
    state.game.puzzleProgress = savedProgress;
    return savedProgress;
  }

  function restorePuzzleProgress() {
    if (!state.game?.puzzleProgress || typeof window.applyPuzzleProgress !== "function") return;
    window.applyPuzzleProgress(state.game.puzzleProgress);
  }

  function restorePuzzleProgressForCurrentBoard() {
    if (typeof window.applyPuzzleProgress !== "function") return;
    const progress = usesCollaborativePuzzleBoard()
      ? collaborativePuzzleDisplayProgress()
      : !roleIsTeacher()
        ? state.game?.puzzleProgress
        : null;
    if (!progress) return;
    window.applyPuzzleProgress(progress);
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





































































































































































































































  function createSubmittedPuzzleGraph(proposal) {
    const puzzle = proposal.metadata?.puzzle;
    const proposalId = proposal.id || "submission";
    const renderId = `${proposalId}-${submissionBoardRenderCount += 1}`;
    const wrapper = document.createElement("div");
    wrapper.className = "mp-submission-board-review solution-like-board";
    wrapper.classList.add(roleIsTeacher() ? "mp-zoom-teacher" : "mp-zoom-student");
    wrapper.dataset.proposalId = proposalId;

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
    viewport.addEventListener("pointerdown", (event) => startSubmissionBoardPan(event, viewport));
    viewport.addEventListener("click", suppressSubmissionBoardClick, true);
    // viewport.addEventListener("wheel", (event) => {
    //   event.preventDefault();
    //   const wheelDelta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    //   const zoomFactor = Math.exp(-wheelDelta * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 0.0015 : 0.045));
    //   setSubmissionReviewZoom(wrapper, proposalId, submissionReviewZoom(proposalId) * zoomFactor, {
    //     clientX: event.clientX,
    //     clientY: event.clientY,
    //   });
    // }, { passive: false });
    viewport.addEventListener("wheel", (event) => {
    // Ctrl/Cmd + wheel zooms, like Graph Lens.
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();

      setSubmissionReviewZoom(
        wrapper,
        proposalId,
        submissionReviewZoom(proposalId) +
          (event.deltaY < 0
            ? SUBMISSION_BOARD_ZOOM_STEP
            : -SUBMISSION_BOARD_ZOOM_STEP),
        {
          clientX: event.clientX,
          clientY: event.clientY,
        }
      );

      return;
    }

    // Normal wheel/trackpad movement scrolls the board.
    event.preventDefault();
    viewport.scrollLeft += event.deltaX;
    viewport.scrollTop += event.deltaY;
  }, { passive: false });
    const stage = document.createElement("div");
    stage.className = "mp-submission-board-stage";

    const graph = document.createElement("div");
    graph.className = "argument-graph story-argument-graph solution-argument-graph mp-submission-argument-graph";
    graph.dataset.proposalId = proposalId;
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
    requestAnimationFrame(() => {
      applySubmissionReviewZoom(wrapper, proposalId);
      updateSubmittedPuzzleEdges(graph);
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
      submissionReviewZoom(proposalId) - SUBMISSION_BOARD_ZOOM_STEP
    );
  });

  const slider = document.createElement("input");
  slider.type = "range";
  slider.className = "mp-graph-zoom-slider";
  slider.min = String(Math.round(SUBMISSION_BOARD_ZOOM_MIN * 100));
  slider.max = String(Math.round(SUBMISSION_BOARD_ZOOM_MAX * 100));
  slider.step = "10";
  slider.value = String(Math.round(submissionReviewZoom(proposalId) * 100));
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
      submissionReviewZoom(proposalId) + SUBMISSION_BOARD_ZOOM_STEP
    );
  });

  const value = document.createElement("span");
  value.className = "zoom-value mp-graph-zoom-label";
  value.textContent =
    `${Math.round(submissionReviewZoom(proposalId) * 100)}%`;

  controls.append(zoomOut, slider, zoomIn, value);
  return controls;
}

  function submissionReviewZoom(proposalId) {
    return clampNumber(
      Number(state.submissionReviewZooms[proposalId] || 1) || 1,
      SUBMISSION_BOARD_ZOOM_MIN,
      SUBMISSION_BOARD_ZOOM_MAX,
    );
  }

  function setSubmissionReviewZoom(wrapper, proposalId, value, options = {}) {
    const viewport = wrapper.querySelector(".mp-submission-board-viewport");
    const focalPoint = submissionReviewFocalPoint(viewport, submissionReviewZoom(proposalId), options);
    state.submissionReviewZooms[proposalId] = Math.round(clampNumber(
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
      if (focalPoint) restoreSubmissionReviewFocalPoint(wrapper.querySelector(".mp-submission-board-viewport"), zoom, focalPoint);
    });
  }

  function updateSubmissionBoardZoomControls(wrapper, proposalId) {
    const zoom = submissionReviewZoom(proposalId);
    const zoomPercent = Math.round(zoom * 100);
    const controls = wrapper.querySelector(".mp-submission-board-zoom-controls");
    const buttons = controls?.querySelectorAll("button") || [];
    const slider = controls?.querySelector("input[type='range']");
    const value = controls?.querySelector(".zoom-value");
    if (buttons[0]) buttons[0].disabled = zoom <= SUBMISSION_BOARD_ZOOM_MIN;
    if (buttons[1]) buttons[1].disabled = zoom >= SUBMISSION_BOARD_ZOOM_MAX;
    if (slider) slider.value = String(zoomPercent);
    if (value) value.textContent = `${zoomPercent}%`;
  }

  function syncSubmittedPuzzleBoardStage(wrapper) {
    const viewport = wrapper.querySelector(".mp-submission-board-viewport");
    const stage = wrapper.querySelector(".mp-submission-board-stage");
    const graph = wrapper.querySelector(".mp-submission-argument-graph");
    if (!viewport || !stage || !graph) return;

    const proposalId = wrapper.dataset.proposalId || "submission";
    const zoom = submissionReviewZoom(proposalId);
    const minWidth = Math.max(SUBMISSION_BOARD_BASE_SIDE, viewport.clientWidth / zoom);
    const minHeight = Math.max(SUBMISSION_BOARD_BASE_SIDE, viewport.clientHeight / zoom);

    graph.style.width = `${minWidth}px`;
    graph.style.minWidth = `${minWidth}px`;
    graph.style.height = `${minHeight}px`;
    graph.style.minHeight = `${minHeight}px`;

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

    const appendEvent = (eventId, position = {}, index = renderedEventIds.size) => {
      if (!eventId || renderedEventIds.has(eventId)) return;
      const event = eventsById.get(eventId) || submittedFallbackEvent(eventId, index);
      const cluster = createSubmittedPuzzleCluster(event, graph, edgeSpecs, {
        loosePieceIds: new Set(loosePieceById.keys()),
        pieceInfoById,
        slotProgressById,
      });
      const fallback = defaultSubmittedEventPosition(index);
      cluster.classList.add("board-event-cluster");
      cluster.style.left = submittedPositionValue(position.left, fallback.left);
      cluster.style.top = submittedPositionValue(position.top, fallback.top);
      graph.append(cluster);
      renderedEventIds.add(eventId);
    };

    progress.placedEvents.forEach((event, index) => appendEvent(event.eventId, event, index));
    progress.slots.forEach((slot) => appendEvent(submittedEventIdForSlotId(slot.slotId)));
    progress.loosePieces.forEach((piece) => {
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
      const colors = edge.colors || [];
      const color = colors[0] || defaultColor;

      const markerId = `${baseId}-${index}`;

      appendSvgArrowMarker(defs, markerId, color);

      const path = createSvgElement("path", {
        class: `argument-edge-line ${edge.role}-edge-line`,
        "data-edge-id": edge.id,
        "data-edge-role": edge.role,
        "marker-end": `url(#${markerId})`,
        style: `stroke:${color};stroke-width:3px;fill:none;`,
      });

      svg.append(path);
    });

    svg.prepend(defs);
    return svg;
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
    const svg = graph.querySelector(".argument-edges");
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

      path.setAttribute(
        "d",
        `M ${start.x} ${start.y} C ${curve.controlOne.x} ${curve.controlOne.y}, ${curve.controlTwo.x} ${curve.controlTwo.y}, ${end.x} ${end.y}`,
      );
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



  function scoreStatusClass(status) {
    if (!status) return "";
    return status === "correct" ? "correct" : "incorrect";
  }

  function scoreStatusLabel(status) {
    return {
      correct: "Correct",
      reversed: "Incorrect direction",
      wrongly_labeled: "Incorrect label",
      incorrect: "Incorrect",
      missing: "Missing",
    }[status] || "";
  }

  function graphScoreForPhase() {
    const phase = state.game?.phase;
    if (phase === "final_results") {
      return state.game.finalResults?.finalGraphAccuracy || state.game.scoring?.final || null;
    }
    if (["scoring_discussion", "corrections"].includes(phase)) {
      return state.game.scoring?.phase2 || null;
    }
    return null;
  }

  function scoreStatusByEdgeId(score) {
    const statuses = new Map();
    (score?.edgeAnalyses || []).forEach((analysis) => {
      if (!analysis.edge?.id) return;
      statuses.set(analysis.edge.id, analysis.status || "incorrect");
    });
    (score?.missingEdges || []).forEach((item, index) => {
      const id = missingDiscussionEdgeId(item.edge, index);
      statuses.set(id, "missing");
    });
    return statuses;
  }

  function missingDiscussionEdgeId(edge, index = 0) {
    return `missing:${edge?.id || `${edge?.source || "source"}:${edge?.label || "edge"}:${edge?.target || "target"}:${index}`}`;
  }

  function discussionRenderEdges(sharedEdges, score) {
    const edges = [...sharedEdges];
    (score?.missingEdges || []).forEach((item, index) => {
      if (!item.edge?.source || !item.edge?.target) return;
      edges.push({
        ...item.edge,
        id: missingDiscussionEdgeId(item.edge, index),
        discussionMissing: true,
      });
    });
    return edges;
  }

  function wrappedLabel(value, maxChars = 18, maxLines = 2) {
    const words = String(value || "").trim().split(/\s+/).filter(Boolean);
    const lines = [];
    words.forEach((word) => {
      const current = lines[lines.length - 1] || "";
      if (!current) {
        lines.push(word);
      } else if (`${current} ${word}`.length <= maxChars) {
        lines[lines.length - 1] = `${current} ${word}`;
      } else {
        lines.push(word);
      }
    });
    if (!lines.length) lines.push("");
    const clipped = lines.slice(0, maxLines);
    if (lines.length > maxLines) clipped[maxLines - 1] = `${clipped[maxLines - 1].replace(/\.+$/, "")}...`;
    return clipped;
  }

  function appendSvgLabel(group, label, x, y, options = {}) {
    const text = createSvgElement("text", {
      x,
      y,
      class: options.className || "",
      "text-anchor": options.anchor || "middle",
    });
    wrappedLabel(label, options.maxChars || 18, options.maxLines || 2).forEach((line, index) => {
      const tspan = createSvgElement("tspan", {
        x,
        dy: index ? "1.15em" : "0",
      });
      tspan.textContent = line;
      text.append(tspan);
    });
    group.append(text);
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





  function syncLayoutAfterChatDockChange() {
    requestAnimationFrame(() => {
      if (els.graph?.classList.contains("mp-puzzle-shared-graph")) applySharedGraphZoom();
      if ((usesPrivatePuzzleBoard() || usesCollaborativePuzzleBoard()) && typeof window.syncPuzzleBoardLayout === "function") {
        window.syncPuzzleBoardLayout();
      }
    });
  }

  function renderGraph() {
    const nodes = state.game.nodes || [];
    const score = graphScoreForPhase();
    const edges = discussionRenderEdges(state.game.sharedEdges || [], score);
    if (!nodes.length) {
      els.graph.innerHTML = "<p>No visible graph nodes.</p>";
      els.graph.classList.remove("mp-puzzle-shared-graph", "puzzle-board-viewport");
      setSharedGraphZoomControlsVisible(false);
      return;
    }

    const statusByEdgeId = scoreStatusByEdgeId(score);
    const focusEventId = state.game.phase === "scoring_discussion" ? discussionFocusEventId(score) : "";
    const focusedDiscussionItem = focusEventId ? discussionItemForEvent(focusEventId, score) : null;
    if (usesCollaborativePuzzleBoard()) {
      els.graph.classList.add("mp-puzzle-shared-graph", "puzzle-board-viewport");
      ensureSharedPuzzleBoardShell();
      setSharedGraphZoomControlsVisible(true);
      return;
    }
    if (usesPuzzleBoardSharedGraph()) {
      renderPuzzleStyleSharedGraph(nodes, edges, statusByEdgeId, focusEventId, focusedDiscussionItem);
      return;
    }

    els.graph.classList.remove("mp-puzzle-shared-graph", "puzzle-board-viewport");
    setSharedGraphZoomControlsVisible(false);

    // Cluster nodes by event (ids look like "event-3:agent"); each cluster
    // shows the action node with its argument nodes in a row beneath it, and
    // clusters flow left-to-right in a grid. No more overlapping ellipse.
    const NODE_W = 150;
    const NODE_H = 74;
    const GAP = 16;
    const CELL_PAD_X = 48;
    const CELL_PAD_Y = 56;

    const clusterKey = (id) => (id.includes(":") ? id.split(":")[0] : id);
    const clusters = new Map();
    nodes.forEach((node) => {
      const key = clusterKey(node.id);
      if (!clusters.has(key)) clusters.set(key, []);
      clusters.get(key).push(node);
    });
    const clusterList = [...clusters.values()].map((members) => ({
      head: members.find((node) => node.type === "action") || members[0],
      args: members.filter((node) => node !== (members.find((candidate) => candidate.type === "action") || members[0])),
    }));

    const maxArgs = Math.max(1, ...clusterList.map((cluster) => cluster.args.length));
    const clusterW = Math.max(NODE_W, maxArgs * NODE_W + (maxArgs - 1) * GAP);
    const clusterH = NODE_H + 46 + NODE_H;
    const cellW = clusterW + CELL_PAD_X;
    const cellH = clusterH + CELL_PAD_Y;
    const availableWidth = Math.max(els.graph.clientWidth || 0, 760);
    const perRow = Math.max(1, Math.floor((availableWidth - GAP) / cellW));
    const rows = Math.ceil(clusterList.length / perRow);
    const canvasWidth = perRow * cellW + GAP;
    const canvasHeight = rows * cellH + GAP;

    const positions = new Map();
    clusterList.forEach((cluster, index) => {
      const col = index % perRow;
      const row = Math.floor(index / perRow);
      const originX = GAP + col * cellW + CELL_PAD_X / 2;
      const originY = GAP + row * cellH + CELL_PAD_Y / 2;
      positions.set(cluster.head.id, {
        left: originX + clusterW / 2,
        top: originY + NODE_H / 2,
      });
      const argsRowW = cluster.args.length * NODE_W + (cluster.args.length - 1) * GAP;
      cluster.args.forEach((node, argIndex) => {
        positions.set(node.id, {
          left: originX + (clusterW - argsRowW) / 2 + NODE_W / 2 + argIndex * (NODE_W + GAP),
          top: originY + NODE_H + 46 + NODE_H / 2,
        });
      });
    });

    // Foreground the events the player can act on right now.
    const actionableNodeIds = new Set();
    myExecutableEdges().forEach((edge) => {
      actionableNodeIds.add(edge.source);
      actionableNodeIds.add(edge.target);
    });
    const actionableClusters = new Set([...actionableNodeIds].map(clusterKey));
    const dimOthers = actionableClusters.size > 0 || Boolean(focusEventId);

    els.graph.innerHTML = `
      <div class="mp-graph-canvas ${focusEventId ? "discussion-focus-active" : ""}" data-focus-event-id="${escapeHtml(focusEventId)}" style="width:${canvasWidth}px;height:${canvasHeight}px;min-width:${canvasWidth}px;min-height:${canvasHeight}px">
        <svg class="mp-edge-svg" aria-hidden="true"></svg>
        ${nodes.map((node) => {
          const position = positions.get(node.id);
          const owned = node.ownerIds?.includes(state.user.id);
          const actionable = actionableNodeIds.has(node.id);
          const focused = focusEventId && clusterKey(node.id) === focusEventId;
          const inActionableCluster = actionableClusters.has(clusterKey(node.id));
          const dimmed = dimOthers && !inActionableCluster && !focused;
          return `
            <div class="mp-node ${owned ? "owned" : ""} ${node.id === state.selectedNodeId ? "selected" : ""} ${actionable ? "actionable" : ""} ${focused ? "discussion-focused" : ""} ${dimmed ? "dimmed" : ""}" data-node-id="${escapeHtml(node.id)}" style="left:${position.left}px;top:${position.top}px">
              <strong>${escapeHtml(node.label)}</strong>
              <small>${escapeHtml((node.ownerNames || []).join(", ") || node.type)}</small>
            </div>
          `;
        }).join("")}
      </div>
    `;

    requestAnimationFrame(() => {
      drawGraphEdges(edges, statusByEdgeId, focusedDiscussionItem);
      scrollDiscussionFocusIntoView(focusEventId);
    });
  }

  function renderPuzzleStyleSharedGraph(nodes, edges, statusByEdgeId, focusEventId, focusedDiscussionItem) {
    els.graph.classList.add("mp-puzzle-shared-graph", "puzzle-board-viewport");
    setSharedGraphZoomControlsVisible(true);

    const nodesById = new Map(nodes.map((node) => [node.id, node]));
    const representedNodeIds = new Set();
    const puzzleEvents = (state.game.puzzleData?.events || [])
      .slice()
      .sort((a, b) => (
        (Number(a.order ?? 0) - Number(b.order ?? 0))
        || String(a.id || "").localeCompare(String(b.id || ""))
      ));
    const clusters = puzzleEvents
      .map((event, index) => {
        const eventId = event.id || `event-${index + 1}`;
        const action = nodesById.get(`${eventId}:action`);
        const argsByRole = new Map(
          ["agent", "location", "patient", "time"]
            .map((role) => [role, nodesById.get(`${eventId}:${role}`)])
            .filter((entry) => Boolean(entry[1])),
        );
        const args = [...argsByRole.values()];
        if (!action && !args.length) return null;
        if (action) representedNodeIds.add(action.id);
        args.forEach((node) => representedNodeIds.add(node.id));
        return { event, eventId, action, argsByRole };
      })
      .filter(Boolean);
    const looseNodes = nodes.filter((node) => !representedNodeIds.has(node.id));

    const canvasWidth = SHARED_PUZZLE_BOARD_SIDE;
    const eventGridHeight = 56 + clusters.length * 330 + Math.max(0, clusters.length - 1) * 28;
    const looseRows = looseNodes.length ? Math.ceil(looseNodes.length / 4) : 0;
    const looseHeight = looseNodes.length ? 56 + looseRows * 108 + Math.max(0, looseRows - 1) * 14 : 0;
    const canvasHeight = Math.max(SHARED_PUZZLE_BOARD_SIDE, eventGridHeight + looseHeight);

    const actionableNodeIds = new Set();
    myExecutableEdges().forEach((edge) => {
      actionableNodeIds.add(edge.source);
      actionableNodeIds.add(edge.target);
    });
    const actionableClusters = new Set([...actionableNodeIds].map(discussionEventIdForNode));
    const dimOthers = actionableClusters.size > 0 || Boolean(focusEventId);
    const board = ensureSharedPuzzleBoardShell();
    board.className = `puzzle-board argument-graph story-argument-graph mp-graph-canvas mp-puzzle-graph-canvas ${focusEventId ? "discussion-focus-active" : ""}`;
    board.dataset.focusEventId = focusEventId;
    board.dataset.baseWidth = String(canvasWidth);
    board.dataset.baseHeight = String(canvasHeight);
    board.style.setProperty("--board-width", `${canvasWidth}px`);
    board.style.setProperty("--board-height", `${canvasHeight}px`);
    board.style.setProperty("--board-zoom", String(sharedGraphZoom()));
    board.style.setProperty("--shared-graph-zoom", String(sharedGraphZoom()));
    board.style.width = `${canvasWidth}px`;
    board.style.minWidth = `${canvasWidth}px`;
    board.style.height = `${canvasHeight}px`;
    board.style.minHeight = `${canvasHeight}px`;

    board.innerHTML = `
      <svg class="mp-edge-svg" aria-hidden="true"></svg>
      <div class="story-event-grid mp-shared-puzzle-event-grid">
        ${clusters.map((cluster) => sharedPuzzleClusterMarkup(cluster, actionableNodeIds, actionableClusters, dimOthers, focusEventId)).join("")}
      </div>
      ${looseNodes.length ? `
        <div class="mp-shared-puzzle-loose-node-list">
          ${looseNodes.map((node) => sharedPuzzleNodeMarkup(node, { role: node.type || "concept", event: null }, actionableNodeIds, actionableClusters, dimOthers, focusEventId)).join("")}
        </div>
      ` : ""}
    `;

    requestAnimationFrame(() => {
      applySharedGraphZoom();
      drawGraphEdges(edges, statusByEdgeId, focusedDiscussionItem);
      scrollDiscussionFocusIntoView(focusEventId);
    });
  }

  function ensureSharedPuzzleBoardShell() {
    let board = els.graph.querySelector("#mpSharedPuzzleBoard");
    if (board) {
      els.sharedPuzzleBoard = board;
      els.sharedPuzzleBoardStage = board.closest("#mpSharedPuzzleBoardStage");
      return board;
    }
    els.graph.innerHTML = `
      <div id="mpSharedPuzzleBoardStage" class="puzzle-board-stage mp-shared-graph-stage">
        <div id="mpSharedPuzzleBoard" class="puzzle-board" aria-live="polite"></div>
      </div>
    `;
    els.sharedPuzzleBoard = els.graph.querySelector("#mpSharedPuzzleBoard");
    els.sharedPuzzleBoardStage = els.graph.querySelector("#mpSharedPuzzleBoardStage");
    return els.sharedPuzzleBoard;
  }

  function sharedPuzzleClusterMarkup(cluster, actionableNodeIds, actionableClusters, dimOthers, focusEventId) {
    const action = cluster.action
      ? sharedPuzzleNodeMarkup(cluster.action, { role: "action", event: cluster.event }, actionableNodeIds, actionableClusters, dimOthers, focusEventId)
      : "";
    const branches = ["agent", "location", "patient", "time"].map((role) => {
      const node = cluster.argsByRole.get(role);
      if (!node) return "";
      return `
        <div class="argument-branch ${role}-branch">
          ${sharedPuzzleNodeMarkup(node, { role, event: cluster.event }, actionableNodeIds, actionableClusters, dimOthers, focusEventId)}
        </div>
      `;
    }).join("");
    return `
      <div class="event-graph-cluster mp-shared-puzzle-cluster" data-event-id="${escapeHtml(cluster.eventId || "")}">
        ${action}
        ${branches}
      </div>
    `;
  }

  function sharedGraphZoom() {
    if (usesCollaborativePuzzleBoard() && typeof window.getPuzzleBoardZoom === "function") {
      return clampNumber(
        Number(window.getPuzzleBoardZoom()) || 1,
        sharedGraphMinZoom(),
        SHARED_GRAPH_ZOOM_MAX,
      );
    }
    return clampNumber(
      Number(state.sharedGraphZoom || 1) || 1,
      sharedGraphMinZoom(),
      SHARED_GRAPH_ZOOM_MAX,
    );
  }

  function setSharedGraphZoom(value, options = {}) {
    if (usesCollaborativePuzzleBoard() && typeof window.setPuzzleBoardZoom === "function") {
      const nextZoom = clampNumber(
        Number(value) || 1,
        sharedGraphMinZoom(),
        SHARED_GRAPH_ZOOM_MAX,
      );
      window.setPuzzleBoardZoom(nextZoom, options);
      state.sharedGraphZoom = typeof window.getPuzzleBoardZoom === "function"
        ? window.getPuzzleBoardZoom()
        : nextZoom;
      refreshSharedGraphZoomControls();
      return;
    }
    const focalPoint = sharedGraphFocalPoint(sharedGraphZoom(), options);
    state.sharedGraphZoom = Math.round(clampNumber(
      Number(value) || 1,
      sharedGraphMinZoom(),
      SHARED_GRAPH_ZOOM_MAX,
    ) * 10000) / 10000;
    applySharedGraphZoom(focalPoint);
  }

  function applySharedGraphZoom(focalPoint = null) {
    if (usesCollaborativePuzzleBoard() && typeof window.syncPuzzleBoardLayout === "function") {
      window.syncPuzzleBoardLayout();
      state.sharedGraphZoom = typeof window.getPuzzleBoardZoom === "function"
        ? window.getPuzzleBoardZoom()
        : state.sharedGraphZoom;
      refreshSharedGraphZoomControls();
      return;
    }
    const canvas = els.graph?.querySelector(".mp-puzzle-graph-canvas");
    if (!canvas) {
      setSharedGraphZoomControlsVisible(false);
      return;
    }
    if (state.sharedGraphZoom < sharedGraphMinZoom()) state.sharedGraphZoom = sharedGraphMinZoom();
    const zoom = sharedGraphZoom();
    canvas.style.setProperty("--shared-graph-zoom", String(zoom));
    canvas.style.setProperty("--board-zoom", String(zoom));
    canvas.dataset.sharedGraphZoom = String(zoom);
    syncSharedGraphStage();
    refreshSharedGraphZoomControls();
    if (focalPoint) restoreSharedGraphFocalPoint(zoom, focalPoint);
    redrawSharedGraphEdges();
    requestAnimationFrame(() => {
      syncSharedGraphStage();
      refreshSharedGraphZoomControls();
      if (focalPoint) restoreSharedGraphFocalPoint(zoom, focalPoint);
      redrawSharedGraphEdges();
    });
  }

  function sharedGraphMinZoom() {
    if (!els.graph?.classList.contains("mp-puzzle-shared-graph")) return SHARED_GRAPH_ZOOM_FLOOR;
    const width = els.graph.clientWidth;
    const height = els.graph.clientHeight;
    if (!width || !height) return SHARED_GRAPH_ZOOM_FLOOR;
    return clampNumber(Math.min(width / SHARED_PUZZLE_BOARD_SIDE, height / SHARED_PUZZLE_BOARD_SIDE), SHARED_GRAPH_ZOOM_FLOOR, 1);
  }

  function refreshSharedGraphZoomControls() {
    const zoom = sharedGraphZoom();
    const minZoom = sharedGraphMinZoom();
    const zoomPercent = Math.round(zoom * 100);
    if (els.sharedGraphZoomSlider) {
      els.sharedGraphZoomSlider.min = String(Math.floor(minZoom * 10000) / 100);
      els.sharedGraphZoomSlider.max = String(Math.round(SHARED_GRAPH_ZOOM_MAX * 100));
      els.sharedGraphZoomSlider.step = "any";
      els.sharedGraphZoomSlider.value = String(Math.round(zoom * 10000) / 100);
    }
    if (els.sharedGraphZoomValue) els.sharedGraphZoomValue.textContent = `${zoomPercent}%`;
    if (els.sharedGraphZoomOutButton) els.sharedGraphZoomOutButton.disabled = zoom <= minZoom + 0.001;
    if (els.sharedGraphZoomInButton) els.sharedGraphZoomInButton.disabled = zoom >= SHARED_GRAPH_ZOOM_MAX - 0.001;
    if (els.sharedGraphResetZoomButton) els.sharedGraphResetZoomButton.disabled = Math.abs(zoom - 1) <= 0.001;
  }

  function setSharedGraphZoomControlsVisible(visible) {
    if (!els.sharedGraphZoomControls) return;
    els.sharedGraphZoomControls.hidden = !visible;
    if (visible) refreshSharedGraphZoomControls();
  }

  function syncSharedGraphStage() {
    const stage = els.graph?.querySelector(".mp-shared-graph-stage");
    const canvas = els.graph?.querySelector(".mp-puzzle-graph-canvas");
    if (!stage || !canvas) return;
    const zoom = sharedGraphZoom();
    const baseWidth = Number(canvas.dataset.baseWidth) || SHARED_PUZZLE_BOARD_SIDE;
    const baseHeight = Number(canvas.dataset.baseHeight) || SHARED_PUZZLE_BOARD_SIDE;
    const width = Math.ceil(Math.max(baseWidth, els.graph.clientWidth / zoom, canvas.scrollWidth, canvas.offsetWidth));
    const height = Math.ceil(Math.max(baseHeight, els.graph.clientHeight / zoom, canvas.scrollHeight, canvas.offsetHeight));
    canvas.style.setProperty("--board-width", `${width}px`);
    canvas.style.setProperty("--board-height", `${height}px`);
    canvas.style.width = `${width}px`;
    canvas.style.minWidth = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.style.minHeight = `${height}px`;
    stage.style.width = `${Math.ceil(width * zoom)}px`;
    stage.style.height = `${Math.ceil(height * zoom)}px`;
  }

  function sharedGraphFocalPoint(zoom, options = {}) {
    if (!els.graph?.classList.contains("mp-puzzle-shared-graph")) return null;
    const rect = els.graph.getBoundingClientRect();
    const hasClientPoint = Number.isFinite(options.clientX)
      && Number.isFinite(options.clientY)
      && pointInDomRect(options.clientX, options.clientY, rect);
    const offsetX = hasClientPoint ? options.clientX - rect.left : els.graph.clientWidth / 2;
    const offsetY = hasClientPoint ? options.clientY - rect.top : els.graph.clientHeight / 2;
    return {
      boardX: (els.graph.scrollLeft + offsetX) / zoom,
      boardY: (els.graph.scrollTop + offsetY) / zoom,
      offsetX,
      offsetY,
    };
  }

  function restoreSharedGraphFocalPoint(zoom, focalPoint) {
    if (!els.graph || !focalPoint) return;
    els.graph.scrollLeft = Math.max(0, (focalPoint.boardX * zoom) - focalPoint.offsetX);
    els.graph.scrollTop = Math.max(0, (focalPoint.boardY * zoom) - focalPoint.offsetY);
  }

  function startSharedGraphPan(event) {
    if (!els.graph?.classList.contains("mp-puzzle-shared-graph")) return;
    if (event.button !== undefined && event.button !== 0) return;
    if (!isSharedGraphPanStartTarget(event.target)) return;

    event.preventDefault();
    els.graph.setPointerCapture?.(event.pointerId);
    activeSharedGraphPan = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: els.graph.scrollLeft,
      startScrollTop: els.graph.scrollTop,
      moved: false,
    };

    document.body.classList.add("board-panning");
    els.graph.classList.add("panning");
    els.graph.addEventListener("pointermove", moveSharedGraphPan);
    els.graph.addEventListener("pointerup", finishSharedGraphPan, { once: true });
    els.graph.addEventListener("pointercancel", cancelSharedGraphPan, { once: true });
  }

  function moveSharedGraphPan(event) {
    const pan = activeSharedGraphPan;
    if (!pan || event.pointerId !== pan.pointerId) return;
    const deltaX = event.clientX - pan.startX;
    const deltaY = event.clientY - pan.startY;
    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) pan.moved = true;
    els.graph.scrollLeft = pan.startScrollLeft - deltaX;
    els.graph.scrollTop = pan.startScrollTop - deltaY;
  }

  function finishSharedGraphPan(event) {
    if (!activeSharedGraphPan || event.pointerId !== activeSharedGraphPan.pointerId) return;
    cleanupSharedGraphPan(event.pointerId);
  }

  function cancelSharedGraphPan(event) {
    if (!activeSharedGraphPan || event.pointerId !== activeSharedGraphPan.pointerId) return;
    cleanupSharedGraphPan(event.pointerId);
  }

  function cleanupSharedGraphPan(pointerId) {
    const pan = activeSharedGraphPan;
    if (!pan || !els.graph) return;
    els.graph.removeEventListener("pointermove", moveSharedGraphPan);
    els.graph.removeEventListener("pointerup", finishSharedGraphPan);
    els.graph.removeEventListener("pointercancel", cancelSharedGraphPan);
    try {
      els.graph.releasePointerCapture?.(pointerId);
    } catch {
      // Pointer capture can already be released by browser cancellation.
    }
    if (pan.moved) {
      els.graph.dataset.suppressClick = "true";
      window.setTimeout(() => {
        if (els.graph?.dataset.suppressClick === "true") delete els.graph.dataset.suppressClick;
      }, 100);
    }
    els.graph.classList.remove("panning");
    document.body.classList.remove("board-panning");
    activeSharedGraphPan = null;
  }

  function suppressSharedGraphPanClick(event) {
    if (!els.graph || els.graph.dataset.suppressClick !== "true") return;
    delete els.graph.dataset.suppressClick;
    event.preventDefault();
    event.stopPropagation();
  }

  function isSharedGraphPanStartTarget(target) {
    if (!(target instanceof Element) || !els.graph?.contains(target)) return false;
    return !target.closest([
      "a",
      "button",
      "input",
      "select",
      "textarea",
      ".disconnect-connection-button",
      ".puzzle-event-card",
      ".argument-piece",
      ".argument-node",
      ".dropzone",
      ".argument-edge-label",
      ".argument-edge-line",
    ].join(", "));
  }

  function sharedPuzzleNodeMarkup(node, context, actionableNodeIds, actionableClusters, dimOthers, focusEventId) {
    if (!node) return "";
    const owned = node.ownerIds?.includes(state.user.id);
    const actionable = actionableNodeIds.has(node.id);
    const eventId = discussionEventIdForNode(node.id);
    const focused = focusEventId && eventId === focusEventId;
    const inActionableCluster = actionableClusters.has(eventId);
    const dimmed = dimOthers && !inActionableCluster && !focused;
    const role = context?.role || node.type || "argument";
    const roleClass = role === "action" ? "action-node event-action-node" : `${role}-node`;
    const art = role === "action" ? sharedPuzzleSceneArt(context?.event) : "";
    const meta = role === "action" && context?.event
      ? `<span class="piece-number">Scene ${Number(context.event.scene_index ?? context.event.image_index ?? context.event.order ?? 0) + 1} / Event ${Number(context.event.order ?? 0) + 1}</span>`
      : "";
    return `
      <div class="mp-node mp-puzzle-node argument-node ${roleClass} ${owned ? "owned" : ""} ${node.id === state.selectedNodeId ? "selected" : ""} ${actionable ? "actionable" : ""} ${focused ? "discussion-focused" : ""} ${dimmed ? "dimmed" : ""}" data-node-id="${escapeHtml(node.id)}" data-node-role="${escapeHtml(role)}">
        ${art}
        ${meta}
        <span class="argument-node-role">${escapeHtml(sharedPuzzleRoleLabel(role))}</span>
        <strong>${escapeHtml(node.label)}</strong>
      </div>
    `;
  }

  function sharedPuzzleSceneArt(event) {
    const scene = sceneForSubmittedEvent(event || {});
    const imageSrc = scene?.image_data_url || scene?.image_url || "";
    if (imageSrc) {
      return `<div class="event-action-art"><img alt="${escapeHtml(scene.title || "Scene")}" src="${escapeHtml(imageSrc)}"></div>`;
    }
    const label = event ? `Scene ${Number(event.scene_index ?? event.image_index ?? event.order ?? 0) + 1}` : "Scene";
    return `<div class="event-action-art"><span>${escapeHtml(scene?.title || label)}</span></div>`;
  }

  function sharedPuzzleRoleLabel(role) {
    return {
      action: "Action",
      agent: "Agent",
      patient: "Patient",
      location: "Where",
      time: "When",
    }[role] || "Node";
  }

  function myExecutableEdges() {
    if (state.user?.role !== "student" || state.game?.phase !== "collaborative_construction") return [];
    const known = new Set((state.game.nodes || []).map((node) => node.id));
    const inShared = (edge) => (state.game.sharedEdges || []).some((candidate) => (
      candidate.source === edge.source && candidate.target === edge.target && candidate.label === edge.label
    ));
    const usable = (edge) => edge?.source && edge?.target && edge?.label
      && known.has(edge.source) && known.has(edge.target) && !inShared(edge);
    const collected = [];
    (state.game.proposals || []).forEach((proposal) => {
      if (proposal.playerId !== state.user.id) return;
      const changes = proposal.change?.action === "batch"
        ? proposal.change.changes || []
        : [proposal.change];
      changes.forEach((change) => {
        const edge = change?.edge || change;
        if (usable(edge)) collected.push(edge);
      });
    });
    if (typeof window.buildPuzzleProposalFromBoard === "function" && state.game.puzzleData?.events?.length) {
      try {
        (window.buildPuzzleProposalFromBoard().changes || []).forEach((change) => {
          const edge = change.edge || change;
          if (usable(edge)) collected.push(edge);
        });
      } catch {
        // Board not rendered yet; proposal edges still highlight.
      }
    }
    return collected;
  }

  async function executeMoveFromDetail(edge, origin, button) {
    button.disabled = true;
    button.classList.add("mp-btn-loading");
    try {
      const { game } = await api(`/api/games/${state.game.id}/moves`, {
        method: "POST",
        body: { source: edge.source, target: edge.target, label: edge.label, origin },
      });
      state.game = game;
      renderGame();
      setStatus("Move made — the turn passes to the next player.");
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      button.disabled = false;
      button.classList.remove("mp-btn-loading");
    }
  }

  function nodeMoveEntry(edge, meta, actionable, origin) {
    const row = document.createElement("div");
    row.className = "mp-node-move";
    const text = document.createElement("span");
    text.innerHTML = `${escapeHtml(nodeLabel(edge.source))} <em>${escapeHtml(edge.label)}</em> → ${escapeHtml(nodeLabel(edge.target))}`;
    const tag = document.createElement("small");
    tag.textContent = meta;
    row.append(text, tag);
    if (actionable) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Execute";
      button.addEventListener("click", () => executeMoveFromDetail(edge, origin, button));
      row.append(button);
    }
    return row;
  }

  function renderNodeDetail() {
    if (!els.nodeDetail) return;
    const node = (state.game?.nodes || []).find((candidate) => candidate.id === state.selectedNodeId);
    const show = Boolean(node) && state.game.phase === "collaborative_construction";
    els.nodeDetail.hidden = !show;
    els.nodeDetail.innerHTML = "";
    if (!show) return;

    const touches = (edge) => edge.source === node.id || edge.target === node.id;
    const inShared = (edge) => (state.game.sharedEdges || []).some((candidate) => (
      candidate.source === edge.source && candidate.target === edge.target && candidate.label === edge.label
    ));
    const isStudent = state.user?.role === "student";
    const myTurn = isStudent && state.game.currentTurnUserId === state.user.id;

    const heading = document.createElement("div");
    heading.className = "mp-node-detail-heading";
    heading.innerHTML = `<strong>${escapeHtml(node.label)}</strong>`;
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "secondary";
    closeButton.textContent = "Close";
    closeButton.addEventListener("click", () => {
      state.selectedNodeId = "";
      renderGame();
    });
    heading.append(closeButton);
    els.nodeDetail.append(heading);

    const addSection = (title, rows, emptyText) => {
      const section = document.createElement("div");
      section.className = "mp-node-detail-section";
      const label = document.createElement("h4");
      label.textContent = title;
      section.append(label);
      if (rows.length) {
        rows.forEach((row) => section.append(row));
      } else {
        const empty = document.createElement("p");
        empty.textContent = emptyText;
        section.append(empty);
      }
      els.nodeDetail.append(section);
    };

    addSection(
      "On the puzzle board",
      (state.game.sharedEdges || []).filter(touches).map((edge) => nodeMoveEntry(edge, "current", false)),
      "No connections here yet.",
    );

    const proposalRows = [];
    (state.game.proposals || []).forEach((proposal) => {
      const changes = proposal.change?.action === "batch"
        ? proposal.change.changes || []
        : [proposal.change];
      changes.forEach((change) => {
        const edge = change?.edge || change;
        if (!edge?.source || !edge?.target || !edge?.label || !touches(edge)) return;
        const mine = proposal.playerId === state.user.id;
        const already = inShared(edge);
        const meta = `${userName(proposal.playerId)}${already ? " · already in graph" : ""}`;
        proposalRows.push(nodeMoveEntry(edge, meta, mine && myTurn && !already, "proposal"));
      });
    });
    addSection("From proposals", proposalRows, "No proposal mentions this node.");

    if (isStudent && typeof window.buildPuzzleProposalFromBoard === "function" && state.game.puzzleData?.events?.length) {
      const knownNodeIds = new Set((state.game.nodes || []).map((candidate) => candidate.id));
      let boardEdges = [];
      try {
        boardEdges = (window.buildPuzzleProposalFromBoard().changes || [])
          .map((change) => change.edge || change)
          .filter((edge) => edge && knownNodeIds.has(edge.source) && knownNodeIds.has(edge.target));
      } catch {
        boardEdges = [];
      }
      addSection(
        "From your board",
        boardEdges.filter(touches).map((edge) => {
          const already = inShared(edge);
          return nodeMoveEntry(edge, already ? "your board · already in graph" : "your board", myTurn && !already, "board");
        }),
        "Your board has no connection involving this node.",
      );
    }

    if (isStudent && !myTurn) {
      const note = document.createElement("p");
      note.className = "mp-node-detail-note";
      note.textContent = "You can make a move here when it is your turn.";
      els.nodeDetail.append(note);
    }
  }

  function drawGraphEdges(edges, statusByEdgeId, focusedDiscussionItem = null) {
    const canvas = els.graph.querySelector(".mp-graph-canvas");
    const svg = els.graph.querySelector(".mp-edge-svg");
    if (!canvas || !svg) return;
    const focusEventId = canvas.dataset.focusEventId || "";
    const focusIssueEdgeIds = new Set((focusedDiscussionItem?.issues || []).map((issue) => issue.edgeId || issue.edge?.id).filter(Boolean));
    const canvasRect = canvas.getBoundingClientRect();
    const zoom = graphCanvasZoom(canvas);
    const width = Math.max(canvas.scrollWidth, canvas.offsetWidth);
    const height = Math.max(canvas.scrollHeight, canvas.offsetHeight);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.innerHTML = "";
    const defs = createSvgElement("defs");
    appendSvgArrowMarker(defs, "mpArrow-neutral", "#617189");
    appendSvgArrowMarker(defs, "mpArrow-correct", "#126d32");
    appendSvgArrowMarker(defs, "mpArrow-incorrect", "#b42318");
    svg.append(defs);

    edges.forEach((edge) => {
      const source = canvas.querySelector(`[data-node-id="${cssEscape(edge.source)}"]`);
      const target = canvas.querySelector(`[data-node-id="${cssEscape(edge.target)}"]`);
      if (!source || !target) return;
      const sourceRect = source.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const puzzleCanvas = canvas.classList.contains("mp-puzzle-graph-canvas");
      const sourceRelativeRect = {
        left: (sourceRect.left - canvasRect.left) / zoom,
        top: (sourceRect.top - canvasRect.top) / zoom,
        width: sourceRect.width / zoom,
        height: sourceRect.height / zoom,
      };
      const targetRelativeRect = {
        left: (targetRect.left - canvasRect.left) / zoom,
        top: (targetRect.top - canvasRect.top) / zoom,
        width: targetRect.width / zoom,
        height: targetRect.height / zoom,
      };
      let pathData;
      let labelX;
      let labelY;
      let scoreY;
      if (puzzleCanvas) {
        const sourceCenter = submissionRectCenter(sourceRelativeRect);
        const targetCenter = submissionRectCenter(targetRelativeRect);
        const lineStart = submissionRectAnchor(sourceRelativeRect, targetCenter, 8);
        const lineEnd = submissionRectAnchor(targetRelativeRect, sourceCenter, 8);
        const role = target.dataset.nodeRole || source.dataset.nodeRole || "";
        const curve = submissionEdgeCurve(lineStart, lineEnd, role);
        const labelPoint = submissionPointOnCubic(lineStart, curve.controlOne, curve.controlTwo, lineEnd, 0.5);
        pathData = `M ${lineStart.x} ${lineStart.y} C ${curve.controlOne.x} ${curve.controlOne.y}, ${curve.controlTwo.x} ${curve.controlTwo.y}, ${lineEnd.x} ${lineEnd.y}`;
        labelX = labelPoint.x;
        labelY = labelPoint.y - 4;
        scoreY = labelPoint.y + 12;
      } else {
        const start = {
          x: sourceRelativeRect.left + sourceRelativeRect.width / 2,
          y: sourceRelativeRect.top + sourceRelativeRect.height / 2,
        };
        const end = {
          x: targetRelativeRect.left + targetRelativeRect.width / 2,
          y: targetRelativeRect.top + targetRelativeRect.height / 2,
        };
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const length = Math.hypot(dx, dy) || 1;
        const sourceGap = 70;
        const targetGap = 78;
        const lineStart = {
          x: start.x + (dx / length) * sourceGap,
          y: start.y + (dy / length) * sourceGap,
        };
        const lineEnd = {
          x: end.x - (dx / length) * targetGap,
          y: end.y - (dy / length) * targetGap,
        };
        const curveOffset = Math.min(44, Math.abs(dx) * 0.14);
        pathData = `M ${lineStart.x} ${lineStart.y} C ${lineStart.x + dx * 0.35} ${lineStart.y - curveOffset}, ${lineEnd.x - dx * 0.35} ${lineEnd.y - curveOffset}, ${lineEnd.x} ${lineEnd.y}`;
        labelX = (lineStart.x + lineEnd.x) / 2;
        labelY = ((lineStart.y + lineEnd.y) / 2) - curveOffset - 4;
        scoreY = ((lineStart.y + lineEnd.y) / 2) - curveOffset + 12;
      }
      const status = statusByEdgeId.get(edge.id) || "";
      const statusClass = scoreStatusClass(status);
      const edgeEventIds = new Set([
        discussionEventIdForNode(edge.source),
        discussionEventIdForNode(edge.target),
      ]);
      const inFocusedEvent = focusEventId && edgeEventIds.has(focusEventId);
      const isFocusedIssue = focusIssueEdgeIds.has(edge.id);
      const dimmed = focusEventId && !inFocusedEvent && !isFocusedIssue;
      const markerKey = statusClass || "neutral";
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", `mp-edge-line ${status} ${statusClass} ${edge.discussionMissing ? "missing-ghost" : ""} ${inFocusedEvent || isFocusedIssue ? "discussion-focused" : ""} ${dimmed ? "discussion-dimmed" : ""}`);
      path.setAttribute("marker-end", `url(#mpArrow-${markerKey})`);
      path.setAttribute("d", pathData);
      svg.append(path);

      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("class", `mp-edge-label ${dimmed ? "discussion-dimmed" : ""}`);
      label.setAttribute("x", String(labelX));
      label.setAttribute("y", String(labelY));
      label.textContent = edge.label;
      svg.append(label);

      const statusLabel = scoreStatusLabel(status);
      if (statusLabel) {
        const scoreLabel = document.createElementNS("http://www.w3.org/2000/svg", "text");
        scoreLabel.setAttribute("class", `mp-edge-score-label ${statusClass} ${dimmed ? "discussion-dimmed" : ""}`);
        scoreLabel.setAttribute("x", String(labelX));
        scoreLabel.setAttribute("y", String(scoreY));
        scoreLabel.textContent = statusLabel;
        svg.append(scoreLabel);
      }
    });
  }

  function graphCanvasZoom(canvas) {
    return Number(canvas.dataset.sharedGraphZoom || canvas.style.getPropertyValue("--shared-graph-zoom")) || 1;
  }

  function redrawSharedGraphEdges() {
    if (!state.game || !els.graph?.querySelector(".mp-puzzle-graph-canvas")) return;
    const score = graphScoreForPhase();
    const focusEventId = state.game.phase === "scoring_discussion" ? discussionFocusEventId(score) : "";
    drawGraphEdges(
      discussionRenderEdges(state.game.sharedEdges || [], score),
      scoreStatusByEdgeId(score),
      focusEventId ? discussionItemForEvent(focusEventId, score) : null,
    );
  }

  function scrollDiscussionFocusIntoView(focusEventId) {
    if (!focusEventId || state.lastDiscussionFocusEventId === focusEventId) return;
    const focusNode = els.graph.querySelector(`.mp-node.discussion-focused[data-node-id^="${cssEscape(focusEventId)}"]`)
      || els.graph.querySelector(".mp-node.discussion-focused");
    if (!focusNode) return;
    state.lastDiscussionFocusEventId = focusEventId;
    focusNode.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
  }

  window.addEventListener("resize", () => {
    if (els.graph?.classList.contains("mp-puzzle-shared-graph")) {
      applySharedGraphZoom();
    }
    document.querySelectorAll(".mp-submission-board-review").forEach((wrapper) => {
      syncSubmittedPuzzleBoardStage(wrapper);
      const graph = wrapper.querySelector(".mp-submission-argument-graph");
      if (graph) updateSubmittedPuzzleEdges(graph);
    });
  });

  boot();
})();
