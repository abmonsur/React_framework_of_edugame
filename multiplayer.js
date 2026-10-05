"use strict";

(() => {
  const CLIENT_BUILD_ID = "shared-puzzle-board-v44";
  const LOCAL_STORE_KEY = "mpLocalStoreV1";
  const SUBMISSION_BOARD_ZOOM_MIN = 0.5;
  const SUBMISSION_BOARD_ZOOM_MAX = 2.4;
  const SUBMISSION_BOARD_ZOOM_STEP = 0.1;
  const SUBMISSION_BOARD_BASE_SIDE = 2800;
  const SHARED_PUZZLE_BOARD_SIDE = 2800;
  const SHARED_GRAPH_ZOOM_FLOOR = 0.1;
  const SHARED_GRAPH_ZOOM_MAX = 2.4;
  const SHARED_GRAPH_ZOOM_STEP = 0.1;
  // Login/session keys live in sessionStorage so each browser tab is its own
  // login (multi-player testable from one window). Everything else (the local
  // fallback game store) stays in localStorage.
  const SESSION_STORAGE_KEYS = new Set(["mpToken", "mpGameId"]);

  const PHASE_LABELS = {
    setup: "Setup",
    initial_proposals: "Initial Proposals",
    collaborative_construction: "Collaborative Construction",
    scoring_discussion: "Scoring and Discussion",
    corrections: "Corrections",
    final_results: "Final Results",
  };
  const PHASE_ORDER = Object.keys(PHASE_LABELS);
  const COMPARISON_LENSES = [
    {
      id: "submissions",
      label: "All submissions",
      description: "Overlays every student submission on one board.",
    },
    {
      id: "graph",
      label: "Graph lens",
      description: "Displays model structure and the predictions that follow from each alternative.",
    },
    {
      id: "event",
      label: "Event lens",
      description: "Explore how players connected story elements to a selected event."
    },
    {
      id: "source",
      label: "Source lens",
      description: "Highlights relationships between model components and links to teacher-provided passages, figures, or data.",
    },
  ];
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
  const PREDICTION_MAX_DEPTH = 3;

  const state = {
    token: safeStorageGet("mpToken"),
    apiBase: safeStorageGet("mpApiBase"),
    apiInfo: null,
    apiReady: false,
    user: null,
    games: [],
    game: null,
    localMode: false,
    selectedGameId: safeStorageGet("mpGameId"),
    selectedProposalId: "",
    comparisonLeftId: "",
    comparisonRightId: "",
    comparisonGraphZoom: 1,
    activeComparisonLens: "graph",
    comparisonScenarioNodeId: "",
    comparisonOverlayOpen: false,
    comparisonHost: "graph",
    highlightGuideOpen: false,
    collaborativeMovePending: false,
    pendingCollaborativeMove: null,
    collaborativePuzzleRenderBaseline: null,
    renderedPuzzleKey: "",
    puzzleSaveTimer: null,
    pendingPuzzleProgress: null,
    submissionReviewZooms: {},
    sharedGraphZoom: 1,
    chatCollapsed: false,
    lastDiscussionFocusEventId: "",
    pollId: null,
    games: [],
    completedGames: []
  };

  const els = {
    authView: document.querySelector("#mpAuthView"),
    sessionView: document.querySelector("#mpSessionView"),
    status: document.querySelector("#mpStatus"),
    userBadge: document.querySelector("#mpUserBadge"),
    buildBadge: document.querySelector("#mpBuildBadge"),
    // showPuzzleButton: document.querySelector("#mpShowPuzzleButton"),
    solutionBoardAction: document.querySelector("#mpSolutionBoardAction"),
    solutionBoardButton:document.querySelector("#mpSolutionBoardButton"),
    proposalInstructions: document.querySelector("#mpProposalInstructions"),
    proposalInfoButton: document.querySelector("#mpProposalInfoButton"),
    proposalInfoCard: document.querySelector("#mpProposalInfoCard"),
    proposalInfoGotIt: document.querySelector("#mpProposalInfoGotIt"),
    submitPuzzleButton: document.querySelector("#mpSubmitPuzzleButton"),
    submitPuzzleHeaderButton: document.querySelector("#mpSubmitPuzzleHeaderButton"),
    logoutButton: document.querySelector("#mpLogoutButton"),
    refreshButton: document.querySelector("#mpRefreshButton"),
    loginForm: document.querySelector("#mpLoginForm"),
    registerForm: document.querySelector("#mpRegisterForm"),
    loginDialog: document.querySelector("#mpLoginDialog"),
    registerDialog: document.querySelector("#mpRegisterDialog"),
    showLoginButton: document.querySelector("#mpShowLoginButton"),
    showRegisterButton: document.querySelector("#mpShowRegisterButton"),
    loginCancelButton: document.querySelector("#mpLoginCancelButton"),
    registerCancelButton: document.querySelector("#mpRegisterCancelButton"),
    loginDialogStatus: document.querySelector("#mpLoginDialogStatus"),
    registerDialogStatus: document.querySelector("#mpRegisterDialogStatus"),
    createGameForm: document.querySelector("#mpCreateGameForm"),
    joinGameForm: document.querySelector("#mpJoinGameForm"),
    backToMenuButton: document.querySelector("#mpBackToMenuButton"),
    gameList: document.querySelector("#mpGameList"),
    gameListTitle: document.querySelector("#mpGameListTitle"),
    workspace: document.querySelector("#mpGameWorkspace"),
    gameTitle: document.querySelector("#mpGameTitle"),
    headerPlayersWrapper: document.querySelector("#mpHeaderPlayersWrapper"),
    headerPlayersButton: document.querySelector("#mpHeaderPlayersButton"),
    headerPlayerCount: document.querySelector("#mpHeaderPlayerCount"),
    headerPlayersCard: document.querySelector("#mpHeaderPlayersCard"),
    headerPlayersList: document.querySelector("#mpHeaderPlayersList"),
    headerPlayerAvatars: document.querySelector("#mpHeaderPlayerAvatars"),
    headerPlayersSubtitle: document.querySelector("#mpHeaderPlayersSubtitle"),
    joinCode: document.querySelector("#mpJoinCode"),
    phaseProgress: document.querySelector("#mpPhaseProgress"),
    phaseControlRow: document.querySelector("#mpPhaseControlRow"),
    nextPhaseButton: document.querySelector("#mpNextPhaseButton"),
    prevPhaseButton: document.querySelector("#mpPrevPhaseButton"),
    endGameButton: document.querySelector("#mpEndGameButton"),
    playerList: document.querySelector("#mpPlayerList"),
    assignedTexts: document.querySelector("#mpAssignedTexts"),
    assignedNodes: document.querySelector("#mpAssignedNodes"),
    turnSummary: document.querySelector("#mpTurnSummary"),
    sharedGraphPanel: document.querySelector("#mpSharedGraphPanel"),
    nodeDetail: document.querySelector("#mpNodeDetail"),
    proposalsPanel: document.querySelector("#mpProposalsPanel"),
    proposalsTitle: document.querySelector("#mpProposalsTitle"),
    proposalComparisonToggleButton: document.querySelector("#mpProposalComparisonToggleButton"),
    proposalComparisonPanel: document.querySelector("#mpProposalComparisonPanel"),
    belowBoard: document.querySelector("#mpBelowBoard"),
    sharedPuzzleLayout: document.querySelector("#mpSharedPuzzleLayout"),
    sharedPuzzleEventPanel: document.querySelector("#mpSharedPuzzleEventPanel"),
    sharedPuzzleEventColumn: document.querySelector("#mpSharedPuzzleEventColumn"),
    sharedPuzzleArgumentPanel: document.querySelector("#mpSharedPuzzleArgumentPanel"),
    sharedPuzzleArgumentColumn: document.querySelector("#mpSharedPuzzleArgumentColumn"),
    toggleSharedPuzzleEventsButton: document.querySelector("#mpToggleSharedPuzzleEventsButton"),
    toggleSharedPuzzleArgumentsButton: document.querySelector("#mpToggleSharedPuzzleArgumentsButton"),
    sharedPuzzleBoardStage: document.querySelector("#mpSharedPuzzleBoardStage"),
    sharedPuzzleBoard: document.querySelector("#mpSharedPuzzleBoard"),
    graph: document.querySelector("#mpGraph"),
    sharedGraphZoomControls: document.querySelector("#mpSharedGraphZoomControls"),
    sharedGraphZoomOutButton: document.querySelector("#mpSharedGraphZoomOutButton"),
    sharedGraphZoomInButton: document.querySelector("#mpSharedGraphZoomInButton"),
    sharedGraphResetZoomButton: document.querySelector("#mpSharedGraphResetZoomButton"),
    sharedGraphZoomSlider: document.querySelector("#mpSharedGraphZoomSlider"),
    sharedGraphZoomValue: document.querySelector("#mpSharedGraphZoomValue"),
    resetConstructionButton: document.querySelector("#mpResetConstructionButton"),
    submitCollaborativeMoveButton: document.querySelector("#mpSubmitCollaborativeMoveButton"),
    comparisonToggleButton: document.querySelector("#mpComparisonToggleButton"),
    highlightGuideButton: document.querySelector("#mpHighlightGuideButton"),
    highlightGuidePanel: document.querySelector("#mpHighlightGuidePanel"),
    highlightGuideCloseButton: document.querySelector("#mpHighlightGuideCloseButton"),
    puzzleProposalTools: document.querySelector("#mpPuzzleProposalTools"),
    submitPuzzleProposalButton: document.querySelector("#mpSubmitPuzzleProposalButton"),
    proposalForm: document.querySelector("#mpProposalForm"),
    comparisonPanel: document.querySelector("#mpComparisonPanel"),
    proposalList: document.querySelector("#mpProposalList"),
    proposalReview: document.querySelector("#mpProposalReview"),
    scoringPanel: document.querySelector("#mpScoringPanel"),
    scoringSummary: document.querySelector("#mpScoringSummary"),
    issueList: document.querySelector("#mpIssueList"),
    finalResults: document.querySelector("#mpFinalResults"),
    correctionsPanel: document.querySelector("#mpCorrectionsPanel"),
    correctionList: document.querySelector("#mpCorrectionList"),
    hintToggle: document.querySelector("#mpHintToggle"),
    chatPanel: document.querySelector("#mpChatPanel"),
    chatToggleButton: document.querySelector("#mpChatToggleButton"),
    chatBody: document.querySelector("#mpChatBody"),
    chatLog: document.querySelector("#mpChatLog"),
    chatForm: document.querySelector("#mpChatForm"),
    boardBanner: document.querySelector("#boardBanner"),
    boardBannerTitle: document.querySelector("#boardBannerTitle"),
    boardBannerHint: document.querySelector("#boardBannerHint"),
    puzzleSubmitStatus: document.querySelector("#puzzleSubmitStatus"),
    toast: document.querySelector("#mpToast"),
    toastMessage: document.querySelector("#mpToastMessage"),
    toastClose: document.querySelector("#mpToastClose"),
    homeView: document.querySelector("#mpHomeView"),
    myGamesView: document.querySelector("#mpMyGamesView"),
    homeNavButton: document.querySelector("#mpHomeNavButton"),
    myGamesNavButton: document.querySelector("#mpMyGamesNavButton"),
    pastGamesList: document.querySelector("#mpPastGamesList")
  };

  const PHASE_HELP = {
    setup: {
      title: "Setup",
      description: "Prepare for the activity and review the source material.",
      teacher: "Review the game setup, make sure players are ready, then begin Initial Proposals.",
      student: "Review the source material and assignments. Wait for the teacher to begin Initial Proposals."
    },

    initial_proposals: {
      title: "Initial Proposals",
      description: "Each player creates their own interpretation of the story.",
      teacher: "Monitor student submissions. When everyone has submitted their proposal, move the group to Collaborative Construction.",
      student: "Build your own story graph by connecting story elements to events, then submit your proposal."
    },

    collaborative_construction: {
      title: "Collaborative Construction",
      description: "Compare ideas and work together to create a shared story graph.",
      teacher: "Guide the group as students compare proposals and construct their shared graph.",
      student: "Compare proposals, discuss different connections, and work with your group to build the shared story graph."
    },

    scoring_discussion: {
      title: "Scoring & Discussion",
      description: "Review the shared graph and discuss the group's reasoning.",
      teacher: "Review the group's result and guide discussion around the connections and scoring.",
      student: "Review the shared graph, discuss the group's choices, and explain the reasoning behind the connections."
    },

    corrections: {
      title: "Corrections",
      description: "Review the results and improve the story graph.",
      teacher: "Guide students as they review their results and make final corrections.",
      student: "Use the feedback and discussion to identify mistakes and correct the shared story graph."
    },

    final_results: {
      title: "Final Results",
      description: "Review the completed activity and final results.",
      teacher: "Review the final graph and results with the group and discuss what they learned.",
      student: "Review the final graph, your group's results, and how the completed story compares with your earlier ideas."
    }
  };

  const DEFAULT_PHASE_TAB = {
    setup: "source",
    initial_proposals: "proposals",
    collaborative_construction: "shared",
    scoring_discussion: "results",
    corrections: "corrections",
    final_results: "results"
  };
  let toastTimer = null;
  function showToast(message) {
    if (!els.toast) return;
    els.toastMessage.textContent = message;
    els.toast.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { els.toast.hidden = true; }, 12000);
  }

  if (!els.authView) return;

  // The proposals panel moves below the board for students; remember its home.
  const proposalsHome = els.proposalsPanel?.parentElement || null;
  let submissionBoardRenderCount = 0;
  let activeSubmissionBoardPan = null;
  let activeSharedGraphPan = null;
  let selectedTeacherProposalPlayerId = null;
  let activeWorkspaceTab = null;
  let previousWorkspacePhase = null;
  let privateBoardMode = null;
  let phaseIntroStep = 0;
  let selectedComparisonEventId = "";
  let lastPhaseHelpPhase = null;
  function setStatus(message, isError = false) {
    els.status.textContent = message || "";
    els.status.classList.toggle("error", isError);
    // The page status line is hidden behind an open auth modal, so mirror it there.
    [[els.loginDialog, els.loginDialogStatus], [els.registerDialog, els.registerDialogStatus]]
      .forEach(([dialog, line]) => {
        if (dialog?.open && line) {
          line.textContent = message || "";
          line.classList.toggle("error", isError);
        }
      });
  }
function getAvailableWorkspaceTabs() {
  const phase = state.game?.phase;

  if (!phase) return [];

  /* ============================
     TEACHER
     ============================ */

  if (roleIsTeacher()) {
    switch (phase) {
      case "setup":
        return [
          "source",
          "players",
          "solution"
        ];

      case "initial_proposals":
        return [
          "source",
          "proposals",
          "solution"
        ];

      case "collaborative_construction":
        return [
          "source",
          "proposals",
          "shared",
          "lenses"
        ];

      case "scoring_discussion":
        return [
          "source",
          "proposals",
          "shared",
          "lenses",
          "results"
        ];

      case "corrections":
        return [
          "source",
          "proposals",
          "shared",
          "lenses",
          "results",
          "corrections"
        ];

      case "final_results":
        return [
          "source",
          "proposals",
          "shared",
          "lenses",
          "results"
        ];

      default:
        return [];
    }
  }

  /* ============================
     STUDENT
     ============================ */

  switch (phase) {
    case "setup":
      return [
        "source",
        "players"
      ];

    case "initial_proposals":
      return [
        "source",
        "proposals"
      ];

    case "collaborative_construction":
      return [
        "source",
        "proposals",
        "shared",
        "lenses"
      ];

    case "scoring_discussion":
      return [
        "source",
        "proposals",
        "shared",
        "lenses",
        "results"
      ];

    case "corrections":
      return [
        "source",
        "proposals",
        "shared",
        "lenses",
        "results",
        "corrections"
      ];

    case "final_results":
      return [
        "source",
        "proposals",
        "shared",
        "lenses",
        "results"
      ];

    default:
      return [];
  }
}
  function isStorageQuotaError(error) {
    return error?.name === "QuotaExceededError"
      || error?.name === "NS_ERROR_DOM_QUOTA_REACHED"
      || error?.code === 22
      || error?.code === 1014;
  }

  function storageFor(key) {
    return SESSION_STORAGE_KEYS.has(key) ? window.sessionStorage : window.localStorage;
  }

  function safeStorageGet(key) {
    try {
      return storageFor(key).getItem(key) || "";
    } catch {
      return "";
    }
  }

  function safeStorageRemove(key) {
    try {
      storageFor(key).removeItem(key);
    } catch {
      // Storage may be disabled; keep the in-memory session working.
    }
  }

  function safeStorageSet(key, value) {
    try {
      storageFor(key).setItem(key, value);
      return true;
    } catch (error) {
      if (isStorageQuotaError(error) && key !== LOCAL_STORE_KEY) {
        safeStorageRemove(LOCAL_STORE_KEY);
        try {
          storageFor(key).setItem(key, value);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  }

  // One-time cleanup: session keys used to live in localStorage.
  try {
    window.localStorage.removeItem("mpToken");
    window.localStorage.removeItem("mpGameId");
  } catch {
    // Storage may be disabled entirely; nothing to clean.
  }

  function sharedServerStatus(prefix) {
    // Deployment diagnostics hidden from end users; restore if needed for debugging.
    // const api = state.apiBase || window.location.origin;
    // const serverBuild = state.apiInfo?.build || "unknown";
    // const source = state.apiInfo?.root ? ` Source ${state.apiInfo.root}.` : "";
    // return `${prefix} API ${api}. Client ${CLIENT_BUILD_ID}; server ${serverBuild}.${source}`;
    return prefix;
  }

  function updateBuildBadge() {
    if (!els.buildBadge) return;
    els.buildBadge.hidden = true;
    els.buildBadge.textContent = "";
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    }[char]));
  }

  function cssEscape(value) {
    if (window.CSS?.escape) return CSS.escape(value);
    return String(value).replace(/["\\]/g, "\\$&");
  }

  function apiUrl(path) {
    return `${state.apiBase || ""}${path}`;
  }

  async function api(path, options = {}) {
    if (!state.apiReady) {
      const ready = await discoverApiBase();
      if (!ready) {
        throw new Error("Shared multiplayer server is not reachable. Start it with node server.js and open the URL it prints.");
      }
    }

    const headers = {
      ...(options.headers || {}),
    };
    if (options.ifNoneMatch) headers["If-None-Match"] = options.ifNoneMatch;
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    if (options.rawBody !== undefined && options.contentType) headers["content-type"] = options.contentType;
    if (options.body !== undefined) headers["content-type"] = "application/json";

    let response;
    try {
      response = await fetch(apiUrl(path), {
        method: options.method || "GET",
        headers,
        body: options.rawBody !== undefined
          ? options.rawBody
          : options.body === undefined
            ? undefined
            : JSON.stringify(options.body),
      });
    } catch {
      state.apiReady = false;
      const rediscovered = await discoverApiBase();
      if (rediscovered) return api(path, options);
      throw new Error("Shared multiplayer server is not reachable. Start it with node server.js and open the URL it prints.");
    }

    api.lastEtag = response.headers.get("etag") || "";
    if (response.status === 304) return { notModified: true };

    const responseText = await response.text();
    let payload = {};
    if (responseText) {
      try {
        payload = JSON.parse(responseText);
      } catch {
        payload = {};
      }
    }

    if (!response.ok) {
      const previousApiBase = state.apiBase || "";
      const authEndpoint = ["/api/login", "/api/register"].includes(path);
      const hasApiErrorPayload = Object.prototype.hasOwnProperty.call(payload, "error");
      const shouldTryAnotherApiBase = (!hasApiErrorPayload && [404, 405, 501].includes(response.status))
        || (authEndpoint && Boolean(previousApiBase) && [401, 409].includes(response.status));
      if (shouldTryAnotherApiBase) {
        state.apiReady = false;
        const rediscovered = await discoverApiBase({ skip: [previousApiBase] });
        if (rediscovered && (state.apiBase || "") !== previousApiBase) return api(path, options);
        state.apiBase = previousApiBase;
      }
      if (response.status === 401 && state.token && !authEndpoint && path !== "/api/logout") {
        // The stored token no longer matches a server session (logged out in
        // another tab, server store reset, ...). Return to the landing page.
        handleSessionExpired();
        const sessionError = new Error("Your session has expired. Please log in again.");
        sessionError.status = 401;
        throw sessionError;
      }
      const textDetail = responseText && !payload.error
        ? ` ${responseText.slice(0, 120).replace(/\s+/g, " ")}`
        : "";
      const error = new Error(payload.error || `HTTP ${response.status} from ${apiUrl(path)}.${textDetail}`);
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  }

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

  function phaseLabel(phase) {
    return PHASE_LABELS[phase] || phase || "Unknown";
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

  function phaseAllowsChat(phase) {
    return ["collaborative_construction", "scoring_discussion", "corrections", "final_results"].includes(phase);
  }

  function canSubmitProposal() {
    return state.user?.role === "student" && state.game?.phase === "initial_proposals";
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

    if (!state.token) {
      renderAuthState();
      return;
    }

    try {
      const { user } = await api("/api/me");
      state.user = user;
      renderAuthState();
      await loadGames();
    } catch (error) {
      state.token = "";
      safeStorageRemove("mpToken");
      renderAuthState();
      setStatus(error.message, true);
    }
  }

  async function discoverApiBase(options = {}) {
    return discoverApiBaseFromCandidates(apiBaseCandidates(options));
  }

  async function discoverApiBaseFromCandidates(candidates) {
    for (const candidate of candidates) {
      try {
        const response = await fetch(`${candidate}/api/health`, {
          method: "GET",
          cache: "no-store",
        });
        if (!response.ok) continue;
        const info = await response.json();
        state.apiInfo = info && typeof info === "object" ? info : null;
        updateBuildBadge();
        state.apiBase = candidate;
        if (candidate) {
          safeStorageSet("mpApiBase", candidate);
        } else {
          safeStorageRemove("mpApiBase");
        }
        state.apiReady = true;
        if (candidate && shouldMoveToDiscoveredServer(candidate)) {
          setStatus(`Opening shared server at ${candidate}...`);
          window.location.replace(`${candidate}${window.location.pathname}${window.location.search}${window.location.hash}`);
        }
        return true;
      } catch {
        // Try the next likely local server.
      }
    }
    state.apiReady = false;
    return false;
  }

  function shouldMoveToDiscoveredServer(candidate) {
    if (!candidate || candidate === window.location.origin) return false;
    try {
      const current = new URL(window.location.origin);
      const discovered = new URL(candidate);
      const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
      return current.protocol === discovered.protocol
        && localHosts.has(current.hostname)
        && localHosts.has(discovered.hostname)
        && current.port !== discovered.port;
    } catch {
      return false;
    }
  }

  function apiBaseCandidates(options = {}) {
    const candidates = [];
    const skip = new Set(options.skip || []);
    const add = (value) => {
      if (skip.has(value)) return;
      if (!candidates.includes(value)) candidates.push(value);
    };

    add("");
    const cachedApiBase = state.apiBase || "";
    if (cachedApiBase) add(cachedApiBase);

    const protocols = window.location.protocol === "https:" ? ["https:", "http:"] : ["http:"];
    const hosts = [
      window.location.hostname,
      "localhost",
      "127.0.0.1",
    ].filter(Boolean);

    protocols.forEach((protocol) => {
      [...new Set(hosts)].forEach((host) => {
        for (let port = 8000; port <= 8010; port += 1) {
          const candidate = `${protocol}//${host}:${port}`;
          if (candidate !== window.location.origin) add(candidate);
        }
      });
    });
    return candidates;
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
    function openAuthDialog(dialog, statusLine) {
      if (!dialog) return;
      if (statusLine) {
        statusLine.textContent = "";
        statusLine.classList.remove("error");
      }
      dialog.showModal();
      dialog.querySelector("input")?.focus();
    }

    els.showLoginButton?.addEventListener("click", () => openAuthDialog(els.loginDialog, els.loginDialogStatus));
    els.showRegisterButton?.addEventListener("click", () => openAuthDialog(els.registerDialog, els.registerDialogStatus));
    els.loginCancelButton?.addEventListener("click", () => els.loginDialog?.close());
    els.registerCancelButton?.addEventListener("click", () => els.registerDialog?.close());
    els.toastClose?.addEventListener("click", () => {
      if (toastTimer) window.clearTimeout(toastTimer);
      els.toast.hidden = true;
    });
    els.chatToggleButton?.addEventListener("click", () => {
      setChatCollapsed(!state.chatCollapsed);
    });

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
    els.proposalInfoButton?.addEventListener("click", () => {
    const opening = els.proposalInfoCard.hidden;
    els.proposalInfoCard.hidden = !opening;
    els.proposalInfoButton.setAttribute(
      "aria-expanded",
      String(opening)
    );
  });
  els.proposalInfoGotIt?.addEventListener("click", () => {
    els.proposalInfoCard.hidden = true;

    els.proposalInfoButton.setAttribute(
      "aria-expanded",
      "false"
    );
  });
  els.proposalInfoButton?.addEventListener("click", () => {
  const opening = els.proposalInfoCard.hidden;
  els.proposalInfoCard.hidden = !opening;
  els.proposalInfoButton.setAttribute(
    "aria-expanded",
    String(opening)
  );
});

/* Open proposal instructions on hover */
els.proposalInfoButton?.addEventListener("mouseenter", () => {
  if (els.proposalInfoButton.hidden) return;

  els.proposalInfoCard.hidden = false;
  els.proposalInfoButton.setAttribute(
    "aria-expanded",
    "true"
  );
});

els.proposalInfoGotIt?.addEventListener("click", () => {
  els.proposalInfoCard.hidden = true;
  els.proposalInfoButton.setAttribute(
    "aria-expanded",
    "false"
  );
});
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

    function setFormPending(form, pending) {
      if (!form) return;
      form.classList.toggle("pending", pending);
      form.querySelectorAll("button").forEach((button) => {
        button.disabled = pending;
      });
    }

    function resetJoinFormForRetry() {
      setFormPending(els.joinGameForm, false);
      const joinInput = els.joinGameForm?.elements?.joinCode;
      if (joinInput) {
        joinInput.value = "";
        if (!els.joinGameForm.hidden) joinInput.focus();
      }
    }

    async function refreshSession() {
      joinSubmitSeq += 1;
      gameLoadSeq += 1;
      setFormPending(els.createGameForm, false);
      resetJoinFormForRetry();

      if (!state.user) {
        renderAuthState();
        setStatus("");
        return;
      }

      const openGameId = state.game?.id || "";
      setStatus("Refreshing...");
      try {
        await loadGames();
        if (openGameId) {
          await loadGame(openGameId);
          setStatus("Game refreshed.");
          return;
        }
        state.selectedGameId = "";
        safeStorageRemove("mpGameId");
        renderGame();
        renderGameList();
        setStatus("");
      } catch (error) {
        setStatus(error.message, true);
      }
    }

    // Enter in any dialog field submits its form (explicitly, so exactly once).
    [els.loginForm, els.registerForm].forEach((form) => {
      form.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && event.target.matches("input")) {
          event.preventDefault();
          form.requestSubmit();
        }
      });
    });

    els.loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      setFormPending(els.loginForm, true);
      try {
        await submitAuth("/api/login", formData(els.loginForm));
      } finally {
        setFormPending(els.loginForm, false);
      }
    });

    els.registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      setFormPending(els.registerForm, true);
      try {
        await submitRegister(formData(els.registerForm));
      } finally {
        setFormPending(els.registerForm, false);
      }
    });

    els.logoutButton.addEventListener("click", async () => {
      try {
        await api("/api/logout", { method: "POST", body: {} });
      } catch {
        // Local cleanup still matters if the server session was already gone.
      }
      gameLoadSeq += 1;
      state.token = "";
      state.user = null;
      state.game = null;
      state.games = [];
      state.selectedGameId = "";
      state.selectedProposalId = "";
      state.comparisonLeftId = "";
      state.comparisonRightId = "";
      state.comparisonOverlayOpen = false;
      state.comparisonHost = "graph";
      state.renderedPuzzleKey = "";
      state.pendingPuzzleProgress = null;
      if (state.puzzleSaveTimer) window.clearTimeout(state.puzzleSaveTimer);
      state.puzzleSaveTimer = null;
      state.collaborativeMovePending = false;
      state.collaborativePuzzleRenderBaseline = null;
      safeStorageRemove("mpToken");
      safeStorageRemove("mpGameId");
      stopPolling();
      renderGame();
      renderAuthState();
      setStatus("Logged out.");
    });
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
    document
      .querySelector("#mpMissionToggleButton")
      ?.addEventListener("click", () => {
        const body = document.querySelector("#mpMissionBody");
        const button =
          document.querySelector("#mpMissionToggleButton");

        if (!body || !button) return;

        body.hidden = !body.hidden;

        button.textContent = body.hidden
          ? "Show details"
          : "Hide details";

        button.setAttribute(
          "aria-expanded",
          String(!body.hidden)
        );
      });
    document
      .querySelector("#mpWorkspaceTabs")
      ?.addEventListener("click", event => {

        const button =
          event.target.closest("[data-workspace-tab]");

        if (!button || button.hidden) return;

        activeWorkspaceTab =
          button.dataset.workspaceTab;

        renderWorkspaceTabs();
        renderWorkspacePanels();
      });
    document.addEventListener("click", (event) => {
      /* ============================
        PHASE INFO
        ============================ */
        if (event.target.closest("#mpPhaseInfoButton")) {
          const popover = document.querySelector("#mpPhaseHelpPopover");
          if (!popover) return;

          if (popover.hidden) {
            openPhaseHelp();
          } else {
            closePhaseHelp();
          }
          return;
        }
      /* ============================
        CLOSE PHASE INFO
        ============================ */
      const phaseHelpPopover = document.querySelector("#mpPhaseHelpPopover");

      if (
        phaseHelpPopover &&
        !phaseHelpPopover.hidden &&
        !event.target.closest(".mp-phase-help-wrap")
      ) {
        phaseHelpPopover.hidden = true;
        document
          .querySelector("#mpPhaseInfoButton")
          ?.setAttribute("aria-expanded", "false");
      }
      /* ============================
        PHASE DROPDOWN
        ============================ */

      const phaseDropdownButton =
        event.target.closest("#mpPhaseDropdownButton");

      const phaseDropdown =
        document.querySelector("#mpPhaseDropdown");

      if (phaseDropdownButton && phaseDropdown) {
        const opening = phaseDropdown.hidden;

        phaseDropdown.hidden = !opening;

        phaseDropdownButton.setAttribute(
          "aria-expanded",
          String(opening)
        );

        return;
      }
      /* ============================
        CLOSE PHASE DROPDOWN
        WHEN CLICKING OUTSIDE
        ============================ */
      if (
        phaseDropdown &&
        !phaseDropdown.hidden &&
        !event.target.closest(".mp-game-header-phase")
      ) {
        phaseDropdown.hidden = true;

        document
          .querySelector("#mpPhaseDropdownButton")
          ?.setAttribute(
            "aria-expanded",
            "false"
          );
      }
    });
    const phaseHelpWrap = document.querySelector(".mp-phase-help-wrap");
    phaseHelpWrap?.addEventListener("mouseenter", () => {
      openPhaseHelp();
    });
    phaseHelpWrap?.addEventListener("mouseleave", () => {
      closePhaseHelp();
    });
    els.homeNavButton?.addEventListener("click", () => {
      showHomeView();
    });

    els.myGamesNavButton?.addEventListener("click", () => {
      showMyGamesView();
    });
    els.refreshButton.addEventListener("click", () => refreshSession());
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
    els.comparisonToggleButton?.addEventListener("click", () => {
      toggleComparisonHost("graph", preferredPuzzleComparisonLens());
    });
    els.proposalComparisonToggleButton?.addEventListener("click", () => {
      toggleComparisonHost("proposals", "submissions");
    });
    els.highlightGuideButton?.addEventListener("click", () => {
      setHighlightGuideOpen(!state.highlightGuideOpen);
    });
    els.highlightGuideCloseButton?.addEventListener("click", () => {
      setHighlightGuideOpen(false);
    });

    function toggleComparisonHost(host, preferredLens = "") {
      const closing = state.comparisonOverlayOpen && state.comparisonHost === host;
      state.comparisonHost = host;
      state.comparisonOverlayOpen = !closing;
      if (preferredLens && state.comparisonOverlayOpen) state.activeComparisonLens = preferredLens;
      if (state.comparisonOverlayOpen) state.highlightGuideOpen = false;
      syncHighlightGuide();
      renderComparisonView(state.game?.proposals || []);
    }

    function preferredPuzzleComparisonLens() {
      if (!state.game?.puzzleData?.events?.length) return "";
      const alternatives = comparisonAlternatives(state.game?.proposals || []);
      const submissionCount = latestSubmissionAlternatives(alternatives.filter((alternative) => alternative.type === "proposal")).length;
      return submissionCount >= 2 ? "submissions" : "";
    }

    els.createGameForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const file = els.createGameForm.elements.zipFile.files[0];
      if (!file) {
        setStatus("Choose a game file (SIM ZIP) first.", true);
        return;
      }
      setFormPending(els.createGameForm, true);
      try {
        const data = formData(els.createGameForm);
        const title = String(data.title || "").trim() || file.name.replace(/\.zip$/i, "");
        const { game } = await api("/api/games", { method: "POST", body: { title } });
        setStatus(`Importing ${file.name}...`);
        const buffer = await file.arrayBuffer();
        await api(`/api/games/${game.id}/import-zip?title=${encodeURIComponent(title)}`, {
          method: "POST",
          rawBody: buffer,
          contentType: "application/zip",
        });
        resetForm(els.createGameForm);
        await loadGame(game.id);
        setStatus(`Game "${title}" created. Join code: ${state.game?.joinCode || ""}.`);
      } catch (error) {
        setStatus(error.message, true);
      } finally {
        setFormPending(els.createGameForm, false);
      }
    });

    els.joinGameForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const joinSeq = ++joinSubmitSeq;
      setFormPending(els.joinGameForm, true);
      try {
        const data = formData(els.joinGameForm);
        const { game } = await api("/api/games/join", { method: "POST", body: { joinCode: data.joinCode } });
        if (joinSeq !== joinSubmitSeq) return;
        resetForm(els.joinGameForm);
        await loadGame(game.id);
        if (joinSeq !== joinSubmitSeq) return;
        setStatus("Joined game.");
      } catch (error) {
        if (joinSeq === joinSubmitSeq) setStatus(error.message, true);
      } finally {
        if (joinSeq === joinSubmitSeq) setFormPending(els.joinGameForm, false);
      }
    });

    async function changePhase(targetPhase, button) {
      if (!targetPhase) return;
      button.disabled = true;
      button.classList.add("mp-btn-loading");
      try {
        const { game } = await api(`/api/games/${state.game.id}/phase`, {
          method: "POST",
          body: { phase: targetPhase },
        });
        state.game = game;
        renderGame();
        setStatus(`Phase set to ${phaseLabel(game.phase)}.`);
      } catch (error) {
        setStatus(error.message, true);
      } finally {
        button.disabled = false;
        button.classList.remove("mp-btn-loading");
      }
    }

    els.nextPhaseButton?.addEventListener("click", () => {
      changePhase(PHASE_ORDER[PHASE_ORDER.indexOf(state.game?.phase) + 1], els.nextPhaseButton);
    });

    els.prevPhaseButton?.addEventListener("click", () => {
      const index = PHASE_ORDER.indexOf(state.game?.phase);
      changePhase(index > 0 ? PHASE_ORDER[index - 1] : null, els.prevPhaseButton);
    });
    els.endGameButton?.addEventListener("click", async () => {
      if (!state.game || state.game.phase !== "final_results") {
        return;
      }

      const confirmed = window.confirm(
        "End this game? It will be moved to Completed Games."
      );

      if (!confirmed) return;

      try {

        const result = await api(`/api/games/${state.game.id}/end`, {
          method: "POST"
        });

        closeGameView();

        await loadGames();

        showHomeView();
      } catch (error) {
      }
    });
    
    els.resetConstructionButton?.addEventListener("click", () => {
      resetConstruction().catch((error) => setStatus(error.message, true));
    });
    els.submitCollaborativeMoveButton?.addEventListener("click", () => {
      submitCollaborativePuzzleMove().catch((error) => setStatus(error.message, true));
    });

    els.proposalForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      await submitProposal().catch((error) => setStatus(error.message, true));
    });
    els.proposalForm.elements.action.addEventListener("change", syncProposalFields);
    [els.submitPuzzleProposalButton, els.submitPuzzleButton, els.submitPuzzleHeaderButton].filter(Boolean).forEach((button) => {
      button.addEventListener("click", async () => {
        // Feedback must appear next to the clicked button too — the page status
        // line at the top is usually scrolled out of view from the board.
        const reportInline = (message, isError) => {
          if (!els.puzzleSubmitStatus) return;
          els.puzzleSubmitStatus.textContent = message;
          els.puzzleSubmitStatus.classList.toggle("error", Boolean(isError));
        };
        button.disabled = true;
        button.classList.add("mp-btn-loading");
        try {
          await submitPuzzleProposal();
          reportInline(els.status.textContent, false);
          showToast(
            "Your initial proposal is in. You can keep editing the board and resubmit "
            + "if you want to update it while the teacher keeps proposals open.",
          );
        } catch (error) {
          setStatus(error.message, true);
          reportInline(error.message, true);
        } finally {
          button.disabled = false;
          button.classList.remove("mp-btn-loading");
        }
      });
    });

    els.chatForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = formData(els.chatForm);
      if (!data.message) return;
      const { game } = await api(`/api/games/${state.game.id}/chat`, {
        method: "POST",
        body: { message: data.message },
      });
      state.game = game;
      resetForm(els.chatForm);
      renderGame();
    });
    els.chatLog?.addEventListener("click", (event) => {
      const button = event.target instanceof Element
        ? event.target.closest("[data-chat-delete-id]")
        : null;
      if (!button) return;
      deleteChat(button.dataset.chatDeleteId, button).catch((error) => setStatus(error.message, true));
    });
  }

  async function applyAuthResult(result) {
    state.token = result.token;
    state.user = result.user;
    const savedToken = safeStorageSet("mpToken", state.token);
    // A fresh login always lands in the lobby, never in a leftover game.
    state.selectedGameId = "";
    state.game = null;
    safeStorageRemove("mpGameId");
    // Show the signed-in workspace right away; the game data streams in behind it.
    renderAuthState();
    // Every fresh login starts on the Home page.
    showHomeView();
    setStatus(sharedServerStatus(`Signed in as ${state.user.username}.${savedToken ? "" : " Session storage is unavailable, so reload will sign out."}`), !savedToken);
    els.gameList.innerHTML = "<p>Loading your games…</p>";
    await loadGames();
  }

  async function submitRegister(body) {
    try {
      const result = await api("/api/register", { method: "POST", body });
      await applyAuthResult(result);
    } catch (error) {
      if (error.status === 409) {
        try {
          const result = await api("/api/login", {
            method: "POST",
            body: { username: body.username, password: body.password },
          });
          await applyAuthResult(result);
          setStatus(sharedServerStatus(`Signed in as ${state.user.username}.`));
          return;
        } catch {
          setStatus("That username already exists. Use Login, or choose a different username.", true);
          return;
        }
      }
      setStatus(error.message, true);
    }
  }
  function maybeOpenPhaseHelpForPhase() {
    const phase = state.game?.phase;
    if (!phase || phase === lastPhaseHelpPhase) return;

    lastPhaseHelpPhase = phase;

    requestAnimationFrame(() => {
      openPhaseHelp();
      setTimeout(() => {
        closePhaseHelp();
      }, 5000);
    });
  }
  function localStoredUserForCredentials(body) {
    try {
      const localStore = JSON.parse(safeStorageGet(LOCAL_STORE_KEY) || "null");
      const username = normalizeLocalUsername(body.username);
      const password = String(body.password || "");
      return (localStore?.users || []).find((user) => (
        normalizeLocalUsername(user.username) === username
        && String(user.password || "") === password
        && ["teacher", "student"].includes(user.role)
      )) || null;
    } catch {
      return null;
    }
  }

  async function migrateLocalLoginToServer(body) {
    const localUser = localStoredUserForCredentials(body);
    if (!localUser) return false;
    try {
      const result = await api("/api/register", {
        method: "POST",
        body: {
          username: normalizeLocalUsername(localUser.username),
          password: String(body.password || ""),
          role: localUser.role,
        },
      });
      await applyAuthResult(result);
      setStatus(sharedServerStatus(`Signed in as ${state.user.username}.`));
      return true;
    } catch (error) {
      if (error.status === 409) {
        setStatus("That account exists on the shared server with a different password.", true);
        return true;
      }
      throw error;
    }
  }

  async function submitAuth(path, body) {
    try {
      const result = await api(path, { method: "POST", body });
      await applyAuthResult(result);
    } catch (error) {
      if (path === "/api/login" && error.status === 401) {
        try {
          if (await migrateLocalLoginToServer(body)) return;
        } catch (migrationError) {
          setStatus(migrationError.message, true);
          return;
        }
      }
      setStatus(error.message, true);
    }
  }

  async function submitProposal() {
    const data = formData(els.proposalForm);
    const change = { action: data.action };
    if (data.action === "add") {
      Object.assign(change, { source: data.source, target: data.target, label: data.label });
    } else if (data.action === "remove") {
      Object.assign(change, { edgeId: data.edgeId });
    } else {
      Object.assign(change, { edgeId: data.edgeId, source: data.source, target: data.target, label: data.label });
    }

    const { game } = await api(`/api/games/${state.game.id}/proposals`, {
      method: "POST",
      body: { change, rationale: data.rationale },
    });
    state.game = game;
    resetForm(els.proposalForm);
    renderGame();
    setStatus("Proposal submitted privately.");
  }

  async function submitPuzzleProposal() {
    if (!state.user) {
      throw new Error("Log in as a student before submitting the puzzle.");
    }
    if (state.user.role !== "student") {
      throw new Error("Only students submit puzzle proposals to the teacher.");
    }
    if (!state.game) {
      throw new Error("Join the teacher's game before submitting the puzzle.");
    }
    if (!state.game.puzzleData?.events?.length) {
      throw new Error("The teacher must import a puzzle ZIP before students can submit a puzzle.");
    }
    if (state.game.phase !== "initial_proposals") {
      throw new Error("The teacher must set the phase to Initial Proposals before students can submit the puzzle.");
    }
    if (typeof window.buildPuzzleProposalFromBoard !== "function") {
      throw new Error("Puzzle board is not ready yet. Refresh the page and open the game again.");
    }
    const boardProposal = window.buildPuzzleProposalFromBoard();
    if (!boardProposal.filledCount) {
      throw new Error("Place at least one puzzle piece on the board before submitting.");
    }
    let puzzleProgressSnapshot = null;
    if (typeof window.exportPuzzleProgress === "function") {
      puzzleProgressSnapshot = window.exportPuzzleProgress();
      await saveCurrentPuzzleProgress(puzzleProgressSnapshot);
    }

    // Incomplete or imperfect boards are expected: placements that reference
    // pieces outside the server's graph (missing roles, distractors) are kept
    // in the metadata for review but not submitted as graph edges.
    const knownNodeIds = new Set((state.game.nodes || []).map((node) => node.id));
    const graphChanges = [];
    const offGraphPlacements = [];
    boardProposal.changes.forEach((change) => {
      const edge = change.edge || change;
      if (knownNodeIds.has(edge.source) && knownNodeIds.has(edge.target)) {
        graphChanges.push(change);
      } else {
        offGraphPlacements.push(edge);
      }
    });

    const { game } = await api(`/api/games/${state.game.id}/proposals`, {
      method: "POST",
      body: {
        change: {
          action: "batch",
          changes: graphChanges,
        },
        rationale: "",
        metadata: {
          type: "puzzle-board",
          boardEdges: boardProposal.boardEdges,
          puzzle: boardProposal.puzzle,
          puzzleProgress: puzzleProgressSnapshot,
          skipped: boardProposal.skipped,
          offGraphPlacements,
          filledCount: boardProposal.filledCount,
          placedCount: boardProposal.placedCount,
          totalSlots: boardProposal.totalSlots,
        },
      },
    });
    state.game = game;
    renderGame();
    const notes = [];
    if (boardProposal.skipped.length) {
      notes.push(`${boardProposal.skipped.length} empty or non-graph slot(s) were not submitted.`);
    }
    if (offGraphPlacements.length) {
      // Final version must NOT reveal off-graph placements to students — that
      // leaks which pieces are real graph nodes. Remove before the pilot study.
      notes.push(`(development message) ${offGraphPlacements.length} placement(s) involve pieces outside this game's graph and were recorded without adding edges.`);
    }
    const noteText = notes.length ? ` ${notes.join(" ")}` : "";
    setStatus(`Initial proposal submitted with ${boardProposal.filledCount}/${boardProposal.totalSlots} filled slot(s).${noteText} You can resubmit until the phase ends.`);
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

  async function scoreProposal(proposalId, username, options = {}) {
    state.selectedProposalId = proposalId;
    const { game } = await api(`/api/games/${state.game.id}/proposals/${proposalId}/score`, {
      method: "POST",
      body: {},
    });
    state.game = game;
    renderGame();
    if (!options.silent) setStatus(`Scored ${username}'s submission.`);
  }

  async function updateDiscussionFocus(focusEventId, leaderUserId = undefined) {
    const body = { focusEventId };
    if (leaderUserId !== undefined) body.leaderUserId = leaderUserId;
    const { game } = await api(`/api/games/${state.game.id}/discussion`, {
      method: "POST",
      body,
    });
    state.game = game;
    renderGame();
    setStatus("Discussion focus updated.");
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

  async function submitCorrection(choiceId, optionId) {
    const { game } = await api(`/api/games/${state.game.id}/corrections`, {
      method: "POST",
      body: {
        choiceId,
        optionId,
        hintUsed: els.hintToggle.checked,
      },
    });
    state.game = game;
    els.hintToggle.checked = false;
    renderGame();
    setStatus("Correction submitted.");
  }

  async function approveCorrection(correctionId) {
    const { game } = await api(`/api/games/${state.game.id}/corrections/${correctionId}/approve`, {
      method: "POST",
      body: {},
    });
    state.game = game;
    renderGame();
    setStatus("Correction approval recorded.");
  }

  async function loadGames() {
    if (!state.user) return;
    const payload = await api("/api/games");
    const games = payload.games || [];

    state.games = games.filter((game) => !game.completedAt);
    state.completedGames = games.filter((game) => game.completedAt);

    renderGameList();
    renderCompletedGameList();

    if (state.selectedGameId && !state.games.some((game) => game.id === state.selectedGameId)) {
      closeGameView();
    }
    // Never auto-open a game: the game view only opens on an explicit click/join/create.
  }

  // Generation counter: leaving a game (or losing the session) invalidates any
  // game fetch still in flight, so a slow response can't reopen the game view.
  let gameLoadSeq = 0;
  // Generation counter for join attempts: Refresh can abandon a slow join
  // request so its late response does not reopen the loading state.
  let joinSubmitSeq = 0;
  // Last-seen etag per game: unchanged games poll as cheap 304s.
  const gameEtags = new Map();

  async function loadGame(gameId = state.selectedGameId) {
    if (!gameId) return;
    const seq = gameLoadSeq;
    const sameGameOpen = state.game?.id === gameId;
    const payload = await api(`/api/games/${gameId}`, {
      ifNoneMatch: sameGameOpen ? gameEtags.get(gameId) : undefined,
    });
    if (seq !== gameLoadSeq) return;
    if (payload.notModified) return;
    gameEtags.set(gameId, api.lastEtag);
    const { game } = payload;
    if (state.game?.id && state.game.id !== game.id) {
      state.selectedProposalId = "";
      state.comparisonLeftId = "";
      state.comparisonRightId = "";
      state.comparisonOverlayOpen = false;
      state.comparisonHost = "graph";
    }
    state.game = game;
    state.selectedGameId = game.id;
    safeStorageSet("mpGameId", game.id);
    renderGame();
    if (!state.pollId) startPolling();
  }

  function handleSessionExpired() {
    gameLoadSeq += 1;
    state.token = "";
    state.user = null;
    state.game = null;
    state.games = [];
    state.selectedGameId = "";
    state.selectedProposalId = "";
    state.comparisonLeftId = "";
    state.comparisonRightId = "";
    state.comparisonOverlayOpen = false;
    state.comparisonHost = "graph";
    state.renderedPuzzleKey = "";
    state.pendingPuzzleProgress = null;
    if (state.puzzleSaveTimer) window.clearTimeout(state.puzzleSaveTimer);
    state.puzzleSaveTimer = null;
    state.collaborativeMovePending = false;
    state.collaborativePuzzleRenderBaseline = null;
    safeStorageRemove("mpToken");
    safeStorageRemove("mpGameId");
    stopPolling();
    renderGame();
    renderAuthState();
  }

  function closeGameView() {
    gameLoadSeq += 1;
    state.game = null;
    state.selectedGameId = "";
    state.selectedProposalId = "";
    state.comparisonLeftId = "";
    state.comparisonRightId = "";
    state.comparisonOverlayOpen = false;
    state.comparisonHost = "graph";
    state.renderedPuzzleKey = "";
    state.collaborativeMovePending = false;
    state.collaborativePuzzleRenderBaseline = null;
    safeStorageRemove("mpGameId");
    stopPolling();
    renderGame();
    renderGameList();
  }

  function startPolling() {
    stopPolling();
    if (state.localMode) return;
    let pollBusy = false;
    state.pollId = window.setInterval(() => {
      // Never stack a new poll on one still in flight (slow links pile up otherwise).
      if (!state.selectedGameId || pollBusy) return;
      pollBusy = true;
      loadGame(state.selectedGameId)
        .catch((error) => setStatus(error.message, true))
        .finally(() => { pollBusy = false; });
    }, 3000);
  }

  function stopPolling() {
    if (state.pollId) window.clearInterval(state.pollId);
    state.pollId = null;
  }

  function renderAuthState() {
    const signedIn = Boolean(state.user);
    document.body.classList.toggle("pre-auth", !signedIn);
    if (signedIn) {
      if (els.loginDialog?.open) els.loginDialog.close();
      if (els.registerDialog?.open) els.registerDialog.close();
    }
    els.authView.hidden = signedIn;
    els.sessionView.hidden = !signedIn;
    els.logoutButton.hidden = !signedIn;
    if (els.backToMenuButton) els.backToMenuButton.hidden = !signedIn || !state.game;
    els.userBadge.textContent = signedIn ? `${state.user.username} (${state.user.role})` : "Not signed in";
    const isTeacher = state.user?.role === "teacher";
    const dashboardEyebrow = document.querySelector("#mpDashboardEyebrow");
    const dashboardTitle = document.querySelector("#mpDashboardTitle");
    const dashboardSubtitle = document.querySelector("#mpDashboardSubtitle");
    if (dashboardEyebrow) {
      dashboardEyebrow.textContent =
        isTeacher ? "TEACHER DASHBOARD" : "STUDENT DASHBOARD";
    }
    if (dashboardTitle) {
      dashboardTitle.textContent =
        isTeacher ? "Manage Your Games" : `Welcome, ${state.user?.username || "Student"}`;
    }
    if (dashboardSubtitle) {
      dashboardSubtitle.textContent = isTeacher
        ? "Create a new game or continue an active classroom session."
        : "Join your class game or continue where you left off.";
    }
    document.body.classList.toggle("mp-teacher", signedIn && isTeacher);
    document.body.classList.toggle("mp-student",signedIn && !isTeacher);
    els.createGameForm.hidden = !isTeacher;
    els.joinGameForm.hidden = signedIn && isTeacher;
    if (els.gameListTitle) {
      els.gameListTitle.textContent = isTeacher ? "Moderate an ongoing game" : "Rejoin your game";
    }
    document.body.classList.toggle("mp-in-game", signedIn && Boolean(state.game));
    if (!signedIn) {
      els.workspace.hidden = true;
      els.gameList.innerHTML = "";
    }
    syncSubmitPuzzleButton();
  }

  function showHomeView() {
    if (!els.homeView || !els.myGamesView) return;
    // If a game is currently open, exit it using the
    // application's existing cleanup logic.
    if (state.game) {
      closeGameView();
    }
    // Show Home.
    els.homeView.hidden = false;
    els.myGamesView.hidden = true;
    // Game workspace should not be visible on Home.
    if (els.workspace) {
      els.workspace.hidden = true;
    }
    // // Puzzle/Shared Board only belongs inside a game.
    // if (els.showPuzzleButton) {
    //   els.showPuzzleButton.hidden = true;
    // }
    // Navigation state.
    els.homeNavButton?.classList.add("active");
    els.myGamesNavButton?.classList.remove("active");
    document.body.classList.add("mp-view-home");
    document.body.classList.remove("mp-view-my-games");
  }

  function showMyGamesView() {
    if (!els.homeView || !els.myGamesView) return;
    // If a game is currently open, exit it using the
    // application's existing cleanup logic.
    if (state.game) {
      closeGameView();
    }
    // Hide Home and show My Games.
    els.homeView.hidden = true;
    els.myGamesView.hidden = false;
    // Game workspace should not be visible here.
    if (els.workspace) {
      els.workspace.hidden = true;
    }
    // // Puzzle/Shared Board only belongs inside a game.
    // if (els.showPuzzleButton) {
    //   els.showPuzzleButton.hidden = true;
    // }
    // Navigation state.
    els.homeNavButton?.classList.remove("active");
    els.myGamesNavButton?.classList.add("active");
    document.body.classList.remove("mp-view-home");
    document.body.classList.add("mp-view-my-games");
    // Render the games already stored in state.
    renderGameList();
    // Refresh from the server so My Games is current.
    loadGames().catch((error) => {
      setStatus(error.message, true);
    });
  }
  function renderGameList() {
    els.gameList.innerHTML = "";
    const isTeacher = roleIsTeacher();
    // Change heading based on role.
    if (els.gameListTitle) {
      els.gameListTitle.textContent = isTeacher
        ? "Active Games"
        : "Your Active Games";
    }
    // Update active game count.
    const countBadge = document.querySelector("#mpActiveGameCount");
    if (countBadge) {
      countBadge.textContent =
        `${state.games.length} ${state.games.length === 1 ? "Game" : "Games"}`;
      countBadge.hidden = state.games.length === 0;
    }
    // Empty state.
    if (!state.games.length) {
      const empty = document.createElement("div");
      empty.className = "mp-games-empty";
      empty.innerHTML = `
        <div class="mp-games-empty-icon" aria-hidden="true">○</div>
        <strong>
          ${isTeacher
            ? "No active games"
            : "You haven't joined a game yet"}
        </strong>
        <p>
          ${isTeacher
            ? "Create a new game to start a classroom session."
            : "Enter the code from your teacher to join a game."}
        </p>
      `;
      els.gameList.append(empty);
      return;
    }
    state.games.forEach((game) => {
      const card = document.createElement("article");
      card.className = "mp-game-card";
      // Highlight currently selected game if there is one.
      if (game.id === state.selectedGameId) {
        card.classList.add("selected");
      }
      const content = document.createElement("div");
      content.className = "mp-game-card-content";


      // -----------------------------------------
      // Card heading
      // -----------------------------------------
      const heading = document.createElement("div");
      heading.className = "mp-game-card-heading";
      const titleGroup = document.createElement("div");
      titleGroup.className = "mp-game-card-title-group";
      const title = document.createElement("h4");
      title.textContent = game.title || "MOSAIC Game";
      const phase = document.createElement("p");
      phase.className = "mp-game-card-phase";
      phase.textContent = phaseLabel(game.phase);
      titleGroup.append(title, phase);
      // Active status
      const status = document.createElement("span");
      status.className = "mp-game-status";
      const statusDot = document.createElement("span");
      statusDot.className = "mp-game-status-dot";
      statusDot.setAttribute("aria-hidden", "true");
      const statusText = document.createElement("span");
      statusText.textContent = "Active";
      status.append(statusDot, statusText);
      heading.append(titleGroup, status);
      // -----------------------------------------
      // Card footer
      // -----------------------------------------

      const footer = document.createElement("div");
      footer.className = "mp-game-card-footer";
      const helper = document.createElement("span");
      helper.className = "mp-game-card-helper";
      helper.textContent = isTeacher
        ? "Classroom session"
        : "Continue your session";

      // Open / Continue button
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mp-open-game-button";
      button.textContent = isTeacher
        ? "Open Game →"
        : "Continue →";
      // IMPORTANT:
      // Keep your existing loadGame logic.
      button.addEventListener("click", async () => {
        const buttons =
          Array.from(els.gameList.querySelectorAll("button"));
        buttons.forEach((candidate) => {
          candidate.disabled = true;
        });
        button.classList.add("mp-btn-loading");
        try {
          await loadGame(game.id);
        } catch (error) {
          setStatus(error.message, true);
        } finally {
          button.classList.remove("mp-btn-loading");
          buttons.forEach((candidate) => {
            candidate.disabled = false;
          });
        }
      });
      footer.append(helper, button);
      content.append(heading, footer);
      card.append(content);
      els.gameList.append(card);
    });
  }
    function renderCompletedGameList() {
      if (!els.pastGamesList) return;

      els.pastGamesList.innerHTML = "";
      const games = state.completedGames || [];

      if (!games.length) {
        const empty = document.createElement("div");
        empty.className = "mp-games-empty";
        empty.innerHTML = `
          <div class="mp-games-empty-icon" aria-hidden="true">✓</div>
          <strong>No completed games yet</strong>
          <p>Completed MOSAIC sessions will appear here.</p>
        `;
        els.pastGamesList.append(empty);
        return;
      }

      games
        .slice()
        .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))
        .forEach((game) => {
          const card = document.createElement("article");
          card.className = "mp-game-card mp-completed-game-card";

          const content = document.createElement("div");
          content.className = "mp-game-card-content";

          const heading = document.createElement("div");
          heading.className = "mp-game-card-heading";

          const titleGroup = document.createElement("div");
          titleGroup.className = "mp-game-card-title-group";

          const title = document.createElement("h4");
          title.textContent = game.title || "MOSAIC Game";

          const phase = document.createElement("p");
          phase.className = "mp-game-card-phase";
          phase.textContent = "Final Results";

          titleGroup.append(title, phase);

          const status = document.createElement("span");
          status.className = "mp-game-status mp-game-status-completed";

          const statusDot = document.createElement("span");
          statusDot.className = "mp-game-status-dot";
          statusDot.setAttribute("aria-hidden", "true");

          const statusText = document.createElement("span");
          statusText.textContent = "Completed";

          status.append(statusDot, statusText);
          heading.append(titleGroup, status);

          const footer = document.createElement("div");
          footer.className = "mp-game-card-footer";

          const helper = document.createElement("span");
          helper.className = "mp-game-card-helper";

          const completedDate = new Date(game.completedAt);

          helper.textContent = Number.isNaN(completedDate.getTime())
            ? "Completed session"
            : `Completed ${completedDate.toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric"
              })}`;

          const button = document.createElement("button");
          button.type = "button";
          button.className = "mp-open-game-button";
          button.textContent = "View Results →";

          button.addEventListener("click", async () => {
            button.disabled = true;
            button.classList.add("mp-btn-loading");

            try {
              await loadGame(game.id);
            } catch (error) {
              setStatus(error.message, true);
            } finally {
              button.classList.remove("mp-btn-loading");
              button.disabled = false;
            }
          });

          footer.append(helper, button);
          content.append(heading, footer);
          card.append(content);
          els.pastGamesList.append(card);
        });
    }
  function renderPhaseProgress() {
    if (!els.phaseProgress) return;
    els.phaseProgress.innerHTML = "";
    if (!state.game?.phase) return;
    const phase = document.createElement("span");
    phase.className = "mp-current-phase-badge";
    phase.textContent = phaseLabel(state.game.phase);
    els.phaseProgress.append(phase);
  }

  // function renderMissionGuide() {
  //   const guide = document.querySelector("#mpMissionGuide");
  //   if (!guide) return;
  //   const phase = state.game?.phase;
  //   const role = roleIsTeacher() ? "teacher" : "student";
  //   const mission = PHASE_MISSIONS[phase]?.[role];
  //   // Only phases with configured missions display the guide.
  //   if (!state.game || !mission) {
  //     guide.hidden = true;
  //     return;
  //   }
  //   guide.hidden = false;
  //   document.querySelector("#mpMissionEyebrow").textContent =mission.eyebrow;
  //   document.querySelector("#mpMissionTitle").textContent =mission.title;
  //   document.querySelector("#mpMissionDescription").textContent =mission.description;
  //   document.querySelector("#mpMissionNextText").textContent = mission.next;
  //   const stepsContainer = document.querySelector("#mpMissionSteps");
  //   stepsContainer.replaceChildren();
  //   mission.steps.forEach((step, index) => {
  //     const item = document.createElement("article");
  //     item.className = "mp-mission-step";
  //     const icon = document.createElement("span");
  //     icon.className = "mp-mission-step-icon";
  //     icon.setAttribute("aria-hidden", "true");
  //     icon.textContent = step.icon;
  //     const content = document.createElement("div");

  //     const title = document.createElement("strong");
  //     title.textContent = `${index + 1}. ${step.title}`;
  //     const description = document.createElement("p");
  //     description.textContent = step.description;
  //     content.append(title, description);
  //     item.append(icon, content);
  //     stepsContainer.append(item);
  //   });
  // }
  function renderPhaseDropdown() {
    const dropdown =
      document.querySelector("#mpPhaseDropdown");

    if (!dropdown || !state.game) {
      return;
    }

    const currentPhaseIndex =
      PHASE_ORDER.indexOf(state.game.phase);

    dropdown.innerHTML = PHASE_ORDER
      .map((phase, index) => {

        const isCurrent =
          phase === state.game.phase;

        const isCompleted =
          index < currentPhaseIndex;

        const statusClass =
          isCurrent
            ? "current"
            : isCompleted
              ? "completed"
              : "upcoming";

        const statusIcon =
          isCompleted
            ? "✓"
            : isCurrent
              ? "●"
              : "○";

        return `
          <div
            class="mp-phase-dropdown-item ${statusClass}">

            <span class="mp-phase-dropdown-status">
              ${statusIcon}
            </span>

            <div class="mp-phase-dropdown-item-content">
              <span class="mp-phase-dropdown-number">
                Phase ${index + 1}
              </span>

              <strong>
                ${escapeHtml(phaseLabel(phase))}
              </strong>
            </div>

            ${
              isCurrent
                ? `<span class="mp-phase-current-label">Current</span>`
                : ""
            }

          </div>
        `;
      })
      .join("");
  }
  function renderPhaseHelp() {
  const help = PHASE_HELP[state.game?.phase];
  if (!help) return;

  const title = document.querySelector("#mpPhaseHelpTitle");
  const description = document.querySelector("#mpPhaseHelpDescription");
  const roleLabel = document.querySelector("#mpPhaseHelpRoleLabel");
  const roleText = document.querySelector("#mpPhaseHelpRoleText");

  if (title) title.textContent = help.title;
  if (description) description.textContent = help.description;

  if (roleIsTeacher()) {
    if (roleLabel) roleLabel.textContent = "Teacher guidance";
    if (roleText) roleText.textContent = help.teacher;
  } else {
    if (roleLabel) roleLabel.textContent = "Your task";
    if (roleText) roleText.textContent = help.student;
  }
}

function openPhaseHelp() {
  const popover = document.querySelector("#mpPhaseHelpPopover");
  const button = document.querySelector("#mpPhaseInfoButton");
  if (!popover || !button) return;

  renderPhaseHelp();
  popover.hidden = false;
  button.setAttribute("aria-expanded", "true");
}

function closePhaseHelp() {
  const popover = document.querySelector("#mpPhaseHelpPopover");
  const button = document.querySelector("#mpPhaseInfoButton");
  if (!popover || !button) return;

  popover.hidden = true;
  button.setAttribute("aria-expanded", "false");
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
    // A game is open.
    // Hide the Home and My Games views.
    if (els.homeView) {
      els.homeView.hidden = true;
    }
    if (els.myGamesView) {
      els.myGamesView.hidden = true;
    }
    // Neither Home nor My Games is selected while playing.
    els.homeNavButton?.classList.remove("active");
    els.myGamesNavButton?.classList.remove("active");
    // Show the existing game workspace.
    els.workspace.hidden = false;
    if (els.backToMenuButton) {
      els.backToMenuButton.hidden = false;
    }
    els.gameTitle.textContent = state.game.title;
    els.joinCode.textContent = state.game.joinCode;
    renderPhaseProgress();
    renderPhaseDropdown();
    //renderMissionGuide();
    renderWorkspaceTabs();
    const phaseIndex = PHASE_ORDER.indexOf(state.game.phase);
    const nextPhase = PHASE_ORDER[phaseIndex + 1];
    const prevPhase = phaseIndex > 0 ? PHASE_ORDER[phaseIndex - 1] : null;
    if (els.phaseControlRow) els.phaseControlRow.hidden = !roleIsTeacher() || !(prevPhase || nextPhase);
    els.nextPhaseButton.hidden = !roleIsTeacher() || !nextPhase;
    if (nextPhase) {
      els.nextPhaseButton.textContent = `Next Phase →`;
    }
    els.prevPhaseButton.hidden = !roleIsTeacher() || !prevPhase;
    if (prevPhase) {
      els.prevPhaseButton.textContent =`← Prev Phase`;

      els.prevPhaseButton.title =`Go back to ${phaseLabel(prevPhase)}`;
    }
    if (els.endGameButton) {
      els.endGameButton.hidden = !(
          roleIsTeacher() &&
          state.game?.phase === "final_results"
        );
      }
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


function renderWorkspaceTabs() {
  const tabBar = document.querySelector("#mpWorkspaceTabs");

  if (!tabBar || !state.game) {
    if (tabBar) tabBar.hidden = true;
    return;
  }

  const phase = state.game.phase;

  // Source & Assignments is available only during Setup.
  const availableTabs = getAvailableWorkspaceTabs().filter(
    tab => tab !== "source" || phase === "setup"
  );

  if (!availableTabs.length) {
    tabBar.hidden = true;
    return;
  }

  tabBar.hidden = false;

  if (
    previousWorkspacePhase !== phase ||
    !availableTabs.includes(activeWorkspaceTab)
  ) {
    const defaultTab = DEFAULT_PHASE_TAB[phase];

    activeWorkspaceTab = availableTabs.includes(defaultTab)
      ? defaultTab
      : availableTabs[0];

    previousWorkspacePhase = phase;
  }

  tabBar.querySelectorAll("[data-workspace-tab]").forEach(button => {
    const tabName = button.dataset.workspaceTab;
    const available = availableTabs.includes(tabName);

    // Teacher sees All Submissions; student sees Lenses.
    if (tabName === "lenses") {
      button.textContent = roleIsTeacher()
        ? "All Submissions"
        : "Lenses";
    }

    button.hidden = !available;

    const active = available && tabName === activeWorkspaceTab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
}

  function renderWorkspacePanels() {
    if (!state.game) return;
    const assignmentsWorkspace = document.querySelector("#mpAssignmentsWorkspace");
    const playersWorkspace = document.querySelector("#mpPlayersWorkspace");
    const sourceWorkspace = document.querySelector("#mpSourceWorkspace");
    const proposalsPanel = document.querySelector("#mpProposalsPanel");
    const sharedPanel = document.querySelector("#mpSharedGraphPanel");
    const scoringPanel = document.querySelector("#mpScoringPanel");
    const lensesPanel = document.querySelector("#mpLensesPanel");
    const correctionsPanel = document.querySelector("#mpCorrectionsPanel");
    const privateBoardPanel = document.querySelector("#mpPrivateBoardPanel");
    const assignmentsTitle = document.querySelector("#mpAssignmentsWorkspaceTitle");
    document.body.classList.toggle("mp-solution-workspace-active", activeWorkspaceTab === "solution");
    /* ============================
      HIDE ALL WORKSPACES
      ============================ */
    if (lensesPanel)
       lensesPanel.hidden = true;
    if (assignmentsWorkspace)
      assignmentsWorkspace.hidden = true;
    if (playersWorkspace)
      playersWorkspace.hidden = true;
    if (sourceWorkspace)
      sourceWorkspace.hidden = true;
    if (proposalsPanel)
      proposalsPanel.hidden = true;
    if (sharedPanel)
      sharedPanel.hidden = true;
    if (scoringPanel)
      scoringPanel.hidden = true;
    if (correctionsPanel)
      correctionsPanel.hidden = true;
    if (privateBoardPanel)
      privateBoardPanel.hidden = true;

    setPrivateBoardMode(null);


    /* ============================
      SOURCE
      ============================ */

    if (activeWorkspaceTab === "source") {
      if (assignmentsWorkspace)
        assignmentsWorkspace.hidden = false;

      if (sourceWorkspace)
        sourceWorkspace.hidden = false;

      if (assignmentsTitle) {
        assignmentsTitle.hidden = false;
        assignmentsTitle.textContent =
          "Source & Assignments";
      }

      return;
    }
    /* ============================
      PLAYERS
      ============================ */

    if (activeWorkspaceTab === "players") {
      if (assignmentsWorkspace)
        assignmentsWorkspace.hidden = false;

      if (playersWorkspace)
        playersWorkspace.hidden = false;

      if (assignmentsTitle)
        assignmentsTitle.hidden = true;

      return;
    }
    /* ============================
      PROPOSALS
      ============================ */

      if (activeWorkspaceTab === "proposals") {

        /* Teacher: review student submissions */
        if (roleIsTeacher()) {
          if (proposalsPanel) {
            proposalsPanel.hidden = false;
          }
          return;
        }

        /* Student: actively building proposal */
        if (state.game.phase === "initial_proposals") {
          const host = document.querySelector("#mpWorkspacePanelHost");

          if (privateBoardPanel && host) {
            host.appendChild(privateBoardPanel);
            privateBoardPanel.hidden = false;
          }

          setPrivateBoardMode("proposal");
          return;
        }

        /*
        * Student: proposal phase is over.
        * Show their saved submission instead.
        */
        if (proposalsPanel) {
          proposalsPanel.hidden = false;
        }

        return;
      }
    if (activeWorkspaceTab === "shared") {
      if (sharedPanel)
        sharedPanel.hidden = false;

      return;
    }

      /* ============================
        ALL SUBMISSIONS / LENSES
        ============================ */
      if (activeWorkspaceTab === "lenses") {
        if (lensesPanel) {
          lensesPanel.hidden = false;
        }

        renderComparisonView(state.game?.proposals || []);
        return;
      }
    if (activeWorkspaceTab === "solution" && roleIsTeacher()) {
      const host = document.querySelector("#mpWorkspacePanelHost");

      if (privateBoardPanel && host) {
        host.appendChild(privateBoardPanel);
        privateBoardPanel.hidden = false;
      }

      setPrivateBoardMode("solution");
      return;
    }
    if (activeWorkspaceTab === "results") {
      if (scoringPanel)
        scoringPanel.hidden = false;

      return;
    }
    if (activeWorkspaceTab === "corrections") {
      if (correctionsPanel)
        correctionsPanel.hidden = false;

      return;
    }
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

  function syncProposalFields() {
    if (!els.proposalForm) return;
    const action = els.proposalForm.elements.action.value;
    els.proposalForm.elements.edgeId.disabled = action === "add";
    els.proposalForm.elements.source.disabled = action === "remove";
    els.proposalForm.elements.target.disabled = action === "remove";
    els.proposalForm.elements.label.disabled = action === "remove";
  }

  function renderProposals() {
    const usePuzzleProposal =
      canSubmitProposal() &&
      Boolean(state.game.puzzleData?.events?.length);
    els.puzzleProposalTools.hidden = true;
    els.proposalForm.hidden =
      !canSubmitProposal() || usePuzzleProposal;
    els.proposalList.innerHTML = "";

    const visibleProposals =
      state.game.proposals || [];
    renderComparisonView(visibleProposals);

    /* =====================================================
      TEACHER + INITIAL PROPOSALS
      New master-detail review layout
      ===================================================== */
      if (roleIsTeacher() && state.game.phase !== "setup") {
        // Hide/clear the old proposal review UI.
        if (els.proposalReview) {
          els.proposalReview.hidden = true;
          els.proposalReview.innerHTML = "";
        }
        // Remove any layout classes left behind by the old review system.
        els.proposalsPanel?.classList.remove(
          "with-selected-proposal",
          "with-board-review"
        );
        els.proposalReview?.parentElement?.classList.remove(
          "with-review",
          "puzzle-board-review"
        );
        els.proposalsPanel?.classList.add(
          "teacher-proposal-workspace"
        );
        // Render the new permanent master-detail workspace.
        renderTeacherProposalWorkspace(visibleProposals);
        return;
      }

    /* =====================================================
      EXISTING STUDENT / OTHER PHASE BEHAVIOR
      ===================================================== */

    if (
      !visibleProposals.length &&
      !roleIsTeacher()
    ) {
      const boardPointer =
        document.body.classList.contains("mp-has-puzzle")
          ? " Build it on the proposal board above and click “Submit initial proposal”."
          : "";

      els.proposalList.innerHTML =
        state.game.phase === "initial_proposals"
          ? `<p>You have not yet submitted a proposal.${boardPointer}</p>`
          : "<p>You did not submit a proposal during Initial Proposals.</p>";

      return;
    }
    const playersToShow = roleIsTeacher()
      ? state.game.players.filter(
          (player) => player.role === "student"
        )
      : [
          {
            id: state.user.id,
            username: state.user.username,
            role: state.user.role
          }
        ];
    playersToShow.forEach((player) => {
      const playerProposals =
        visibleProposals.filter(
          (proposal) =>
            proposal.playerId === player.id
        );
      const section =
        document.createElement("section");
      section.className = "mp-student-work";
      const heading =
        document.createElement("div");
      heading.className =
        "mp-student-work-heading";
      if (roleIsTeacher()) {
        heading.innerHTML = `
          <strong>${escapeHtml(player.username)}</strong>
          <span>
            ${playerProposals.length}
            proposal${playerProposals.length === 1 ? "" : "s"}
          </span>
        `;
      } else {
        heading.innerHTML = `
          <strong>Your submitted proposal</strong>
        `;
      }
      const scoreTarget =
        latestScorableProposal(playerProposals);
      if (roleIsTeacher() && scoreTarget) {
        const scoreButton =
          document.createElement("button");
        scoreButton.type = "button";
        scoreButton.className = "secondary";
        scoreButton.textContent =
          scoreTarget.score
            ? "Rescore submission"
            : "Score submission";
        scoreButton.addEventListener(
          "click",
          () =>
            scoreProposal(
              scoreTarget.id,
              player.username
            ).catch((error) =>
              setStatus(error.message, true)
            )
        );
        heading.append(scoreButton);
      }
      section.append(heading);
      if (!playerProposals.length) {
        const empty =
          document.createElement("p");
        empty.textContent =
          "No proposals submitted yet.";
        section.append(empty);
      } else {
          const latestProposal =
            playerProposals[playerProposals.length - 1];
          if (latestProposal) {
            section.append(
              createProposalCard(latestProposal)
            );
          }
      }
      els.proposalList.append(section);
    });
    renderProposalReview(visibleProposals);
  }
  function renderTeacherProposalWorkspace(visibleProposals) {
    const students =
      state.game.players.filter(
        (player) => player.role === "student"
      );

    const submittedStudents =
      students.filter((student) =>
        visibleProposals.some(
          (proposal) =>
            proposal.playerId === student.id
        )
      );

    /* -----------------------------------------
      Select first submitted student initially
      ----------------------------------------- */

    const selectedStillExists =
      submittedStudents.some(
        (student) =>
          student.id ===
          selectedTeacherProposalPlayerId
      );

    if (!selectedStillExists) {
      selectedTeacherProposalPlayerId =
        submittedStudents[0]?.id || null;
    }

    const selectedStudent =
      students.find(
        (student) =>
          student.id ===
          selectedTeacherProposalPlayerId
      );

    const selectedProposals =
      selectedStudent
        ? visibleProposals.filter(
            (proposal) =>
              proposal.playerId ===
              selectedStudent.id
          )
        : [];

    const selectedProposal =
      latestScorableProposal(
        selectedProposals
      ) ||
      selectedProposals[
        selectedProposals.length - 1
      ];

    /* -----------------------------------------
      Main layout
      ----------------------------------------- */

    const workspace =
      document.createElement("div");

    workspace.className =
      "mp-proposals-review-layout";

    /* =========================================
      LEFT SIDE
      ========================================= */

    const studentPanel =
      document.createElement("aside");

    studentPanel.className =
      "mp-proposal-student-panel";

    const studentPanelHeader =
      document.createElement("div");

    studentPanelHeader.className =
      "mp-proposal-list-header";

    studentPanelHeader.innerHTML = `
      <div>
        <span class="mp-proposal-panel-kicker">
          STUDENTS
        </span>
        <strong>Submissions</strong>
      </div>

      <span class="mp-proposal-count">
        ${submittedStudents.length}/${students.length}
      </span>
    `;

    studentPanel.append(
      studentPanelHeader
    );

    const studentList =
      document.createElement("div");

    studentList.className =
      "mp-proposal-student-list";

    students.forEach((student) => {
      const proposals =
        visibleProposals.filter(
          (proposal) =>
            proposal.playerId === student.id
        );

      const latest =
        latestScorableProposal(proposals) ||
        proposals[proposals.length - 1];

      const hasSubmitted =
        Boolean(latest);

      const row =
        document.createElement("div");

      row.className =
        "mp-proposal-student-row";

      if (
        student.id ===
        selectedTeacherProposalPlayerId
      ) {
        row.classList.add("selected");
      }

      if (!hasSubmitted) {
        row.classList.add("not-submitted");
      }

      const info =
        document.createElement("div");

      info.className =
        "mp-proposal-student-info";

      const name =
        document.createElement("p");

      name.className =
        "mp-proposal-student-name";

      name.textContent =
        student.username;

      const meta =
        document.createElement("div");

      meta.className =
        "mp-proposal-student-meta";

      if (hasSubmitted) {
        meta.innerHTML = `
          <span class="mp-proposal-submitted">
            <span
              class="mp-proposal-submitted-dot"
              aria-hidden="true"
            ></span>
            Submitted
          </span>
        `;
      } else {
        meta.textContent =
          "Not submitted";
      }

      info.append(name, meta);
      row.append(info);

      if (hasSubmitted) {
        const viewButton =
          document.createElement("button");

        viewButton.type = "button";

        viewButton.className =
          "mp-proposal-view-button";

        viewButton.textContent =
          student.id ===
          selectedTeacherProposalPlayerId
            ? "Viewing"
            : "View →";

        viewButton.addEventListener(
          "click",
          (event) => {
            event.stopPropagation();

            selectedTeacherProposalPlayerId =
              student.id;

            renderProposals();
          }
        );

        row.append(viewButton);

        row.addEventListener(
          "click",
          () => {
            selectedTeacherProposalPlayerId =
              student.id;

            renderProposals();
          }
        );
      }

      studentList.append(row);
    });

    studentPanel.append(studentList);

    /* Progress */

    const progress =
      document.createElement("div");

    progress.className =
      "mp-proposal-progress";

    const percent =
      students.length
        ? (
            submittedStudents.length /
            students.length
          ) * 100
        : 0;

    progress.innerHTML = `
      <div class="mp-proposal-progress-row">
        <span>Submission progress</span>
        <strong>
          ${submittedStudents.length} of
          ${students.length}
        </strong>
      </div>

      <div class="mp-proposal-progress-track">
        <div
          class="mp-proposal-progress-bar"
          style="width:${percent}%"
        ></div>
      </div>
    `;

    studentPanel.append(progress);

    /* =========================================
      RIGHT SIDE
      ========================================= */
    const detailPanel =
      document.createElement("section");

    detailPanel.className =
      "mp-selected-proposal-panel";
    if (
      !selectedStudent ||
      !selectedProposal
    ) {
      detailPanel.innerHTML = `
        <div class="mp-proposal-empty-review">
          <div class="mp-proposal-empty-icon">
            ○
          </div>

          <strong>
            No proposals submitted yet
          </strong>

          <p>
            Student proposals will appear here
            after they are submitted.
          </p>
        </div>
      `;
    } else {
      const header =
        document.createElement("div");
      header.className =
        "mp-selected-proposal-header";
      const title =
        document.createElement("div");
      title.className =
        "mp-selected-proposal-title";
      title.innerHTML = `
        <span class="mp-proposal-panel-kicker">
          SELECTED PROPOSAL
        </span>
        <h3>
          ${escapeHtml(
            selectedStudent.username
          )}'s proposal
        </h3>
        <p>
          Review the student's submitted
          event graph.
        </p>
      `;
      const actions =
        document.createElement("div");
      actions.className =
        "mp-selected-proposal-actions";
      const submittedBadge =
        document.createElement("span");
      submittedBadge.className =
        "mp-selected-submitted-badge";
      submittedBadge.textContent =
        "✓ Submitted";
      actions.append(submittedBadge);
      const scoreTarget =
        latestScorableProposal(
          selectedProposals
        );
      if (scoreTarget) {
        const scoreButton =
          document.createElement("button");
        scoreButton.type = "button";
        scoreButton.className =
          "mp-selected-score-button";
        scoreButton.textContent =
          scoreTarget.score
            ? "Rescore submission"
            : "Score submission";

        scoreButton.addEventListener(
          "click",
          () =>
            scoreProposal(
              scoreTarget.id,
              selectedStudent.username
            ).catch((error) =>
              setStatus(
                error.message,
                true
              )
            )
        );
        actions.append(scoreButton);
      }
      header.append(title, actions);
      detailPanel.append(header);
      /* -----------------------------------------
        IMPORTANT:
        reuse your existing proposal card
        ----------------------------------------- */

      const graphWrapper =
        document.createElement("div");
      graphWrapper.className =
        "mp-selected-proposal-graph";
      const proposalCard =
        createProposalCard(
          selectedProposal
        );
      proposalCard.classList.add("mp-proposal-card-selected");
      graphWrapper.append(proposalCard);
      detailPanel.append(graphWrapper);
    }
    workspace.append(studentPanel,detailPanel);
    els.proposalList.append(workspace);
  }
  function latestScorableProposal(proposals) {
    return proposals
      .filter((proposal) => proposal.status === "submitted" || proposal.status === "executed")
      .slice()
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0] || null;
  }

  function createProposalCard(proposal) {
    const card = document.createElement("article");
    const isPuzzleSubmission = proposal.metadata?.type === "puzzle-board";
    card.className = `mp-proposal-card ${proposal.status === "executed" ? "executed" : ""} ${proposal.id === state.selectedProposalId ? "selected" : ""}`;
    if (roleIsTeacher()) {
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.addEventListener("click", (event) => {
        if (event.target.closest("button, input, select, textarea, a")) return;
        selectProposal(proposal.id, userName(proposal.playerId)).catch((error) => setStatus(error.message, true));
      });
      card.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        selectProposal(proposal.id, userName(proposal.playerId)).catch((error) => setStatus(error.message, true));
      });
    }
    if (isPuzzleSubmission) {
      // The Proposals page already identifies the submission.
      // Avoid repeating proposal ID, status, and "Puzzle proposal".
      card.innerHTML = "";
    } else {
      card.innerHTML = `
        <div class="mp-proposal-meta">
          <span>${escapeHtml(proposal.id)}</span>
          <span>${escapeHtml(proposal.status)}</span>
        </div>
        <strong>${escapeHtml(changeTitle(proposal.change))}</strong>
        ${proposal.executedAt
          ? `<p><strong>Executed:</strong> ${escapeHtml(new Date(proposal.executedAt).toLocaleString())}</p>`
          : ""}
      `;
    }
    if (isPuzzleSubmission) {
      card.append(createPuzzleSubmissionPreview(proposal));
    } else {
      card.insertAdjacentHTML("beforeend", proposalDetails(proposal.change));
      if (proposal.rationale) {
        card.insertAdjacentHTML("beforeend", `<p><strong>Rationale:</strong> ${escapeHtml(proposal.rationale)}</p>`);
      }
    }
    if (proposal.score) {
      card.append(createProposalScore(proposal.score));
    }
    return card;
  }

  async function selectProposal(proposalId, username) {
    if (!roleIsTeacher()) return;
    state.selectedProposalId = proposalId;
    state.comparisonRightId = `proposal:${proposalId}`;
    const proposal = state.game.proposals.find((candidate) => candidate.id === proposalId);
    renderProposals();
    if (proposal && !proposal.score) {
      await scoreProposal(proposalId, username, { silent: true });
      return;
    }
  }

  function renderProposalReview(visibleProposals) {
    if (!els.proposalReview) return;
    const layout = els.proposalReview.parentElement;
    const proposal = (visibleProposals || []).find((candidate) => candidate.id === state.selectedProposalId);
    if (!roleIsTeacher() || !proposal) {
      state.selectedProposalId = proposal ? state.selectedProposalId : "";
      layout?.classList.remove("with-review", "puzzle-board-review");
      els.proposalsPanel?.classList.remove("with-selected-proposal", "with-board-review");
      els.proposalReview.hidden = true;
      els.proposalReview.innerHTML = "";
      return;
    }

    const isPuzzleBoardReview = Boolean(proposal.metadata?.type === "puzzle-board" && proposal.metadata?.puzzle?.events?.length);
    layout?.classList.remove("with-review", "puzzle-board-review");
    els.proposalsPanel?.classList.remove(
      "with-selected-proposal",
      "with-board-review"
    );
    els.proposalReview.hidden = false;
    els.proposalReview.innerHTML = "";

    const heading = document.createElement("div");
    heading.className = "mp-proposal-review-heading";
    heading.innerHTML = `
      <div>
        <strong>${escapeHtml(userName(proposal.playerId))}'s proposal</strong>
        <p class="mp-proposal-review-description">
          Review this student's submitted puzzle and story connections.
        </p>
      </div>
    `;
    const close = document.createElement("button");
    close.type = "button";
    close.className = "secondary";
    close.textContent = "Close";
    close.addEventListener("click", () => {
      state.selectedProposalId = "";
      renderProposals();
    });
    heading.append(close);

    els.proposalReview.append(heading);
    els.proposalReview.append(createSelectedSubmissionPreview(proposal));
    if (proposal.score) {
      els.proposalReview.append(createProposalScore(proposal.score));
    } else {
      const empty = document.createElement("p");
      empty.textContent = "Scoring this submission...";
      els.proposalReview.append(empty);
    }
  }

  function setHighlightGuideOpen(open) {
    state.highlightGuideOpen = Boolean(open);
    if (state.highlightGuideOpen) {
      state.comparisonOverlayOpen = false;
      renderComparisonView(state.game?.proposals || []);
    }
    syncHighlightGuide();
  }

function syncHighlightGuide() {
  const available = Boolean(
    state.game &&
    state.game.phase === "collaborative_construction"
  );

  if (!available) {
    state.highlightGuideOpen = false;
  }

  const open = Boolean(
    available && state.highlightGuideOpen
  );

  if (els.highlightGuideButton) {
    els.highlightGuideButton.hidden = !available;
    els.highlightGuideButton.textContent = "Highlights";

    els.highlightGuideButton.classList.toggle(
      "mp-highlight-teacher",
      roleIsTeacher()
    );

    els.highlightGuideButton.setAttribute(
      "aria-expanded",
      String(open)
    );
  }

  if (els.highlightGuidePanel) {
    els.highlightGuidePanel.hidden = !open;
  }
}

  function renderComparisonView(
    visibleProposals = state.game?.proposals || []
  ) {
    const lensesPanel =
      document.querySelector("#mpLensesPanel");

    if (!lensesPanel) return;
    /*
    * Only render the comparison UI while the
    * Lenses workspace tab is active.
    */
    if (activeWorkspaceTab !== "lenses") {
      lensesPanel.innerHTML = "";
      lensesPanel.classList.remove("graph-lens-active");
      return;
    }

    const alternatives =
      comparisonAlternatives(visibleProposals);

    const proposalAlternatives =
      latestSubmissionAlternatives(
        alternatives.filter(
          (alternative) => alternative.type === "proposal"
        )
      );

    const sharedGraphVisible = Boolean(
      state.game &&
      !["setup", "initial_proposals"].includes(state.game.phase)
    );

    /*
    * Both teacher and student can use comparison lenses.
    */
    const graphShow =
      sharedGraphVisible &&
      alternatives.length >= 2;

    const submissionsShow =
      proposalAlternatives.length >= 2;
    if (roleIsTeacher()) {
      state.activeComparisonLens = "submissions";
    }

    const anyShow =
      graphShow || submissionsShow;

    /*
    * Lenses is now a workspace, not an overlay.
    */
    state.comparisonHost = "lenses";
    state.comparisonOverlayOpen = true;

    /*
    * Clear previous lens content before rebuilding.
    */
    lensesPanel.innerHTML = "";

      if (!anyShow  && !roleIsTeacher()) {
        const empty = document.createElement("div");
        empty.className = "mp-comparison-empty";
        empty.innerHTML = `
          <div>
            <span>Comparison Lenses</span>
            <h4>Comparison unavailable</h4>
            <p>At least two alternatives are required before comparison lenses are available.</p>
          </div>
        `;
        lensesPanel.append(empty);
        return;
      }

    /*
    * Make sure the currently selected lens
    * is actually available.
    */
    if (
      !roleIsTeacher() &&
      state.activeComparisonLens === "submissions"
    ) {
      state.activeComparisonLens = "graph";
    }

    if (
      !roleIsTeacher() &&
      ["graph", "event", "source"].includes(state.activeComparisonLens) &&
      !graphShow
    ) {
      state.activeComparisonLens = "graph";
    }

    /*
    * Prediction lens was previously removed from the UI.
    */
    if (state.activeComparisonLens === "prediction") {
      state.activeComparisonLens =
        submissionsShow ? "submissions" : "graph";
    }

    /*
    * Validate against the configured lenses.
    */
    if (
      !COMPARISON_LENSES.some(
        (lens) => lens.id === state.activeComparisonLens
      )
    ) {
      state.activeComparisonLens =
        submissionsShow ? "submissions" : COMPARISON_LENSES[0].id;
    }

      let left = null;
      let right = null;

      if (state.activeComparisonLens === "source") {
        syncComparisonSelection(alternatives);
        ({left, right} = selectedComparisonAlternatives(alternatives));

        if (!left || !right) return;

        state.comparisonLeftId = left.id;
        state.comparisonRightId = right.id;
      }

    /* ============================
      HEADING
      ============================ */

      const heading = document.createElement("div");
      heading.className = "mp-comparison-heading";

      const comparisonTitle =
        state.activeComparisonLens === "graph"
          ? "How Players Connected the Story"
          : state.activeComparisonLens === "event"
            ? "Explore Connections by Event"
            : state.activeComparisonLens === "submissions"
              ? "Player Submissions"
              : "Compare Alternatives";

      const comparisonDescription =
        state.activeComparisonLens === "graph"
          ? "See how each player connected story elements in their proposal. Each player's connections are shown in a different color."
          : state.activeComparisonLens === "event"
            ? "Select an event to see how each player connected story elements to it. Colors identify each player's connections."
            : "";

      heading.innerHTML = `
        <div class="mp-lens-heading-content">
          <span class="mp-lens-eyebrow">Comparison Lenses</span>
          <h4 id="mpComparisonTitle">${comparisonTitle}</h4>
          ${comparisonDescription ? `<p class="mp-lens-description">${comparisonDescription}</p>` : ""}
        </div>
      `;

    const headingActions =
      document.createElement("div");

    headingActions.className =
      "mp-comparison-heading-actions";

    /* ============================
      LENS TABS
      ============================ */

    const lensTabs =
      document.createElement("div");

    lensTabs.className =
      "mp-lens-tabs";

    COMPARISON_LENSES.forEach((lens) => {
      if (roleIsTeacher() && lens.id !== "submissions") return;
      if (!roleIsTeacher() && lens.id === "submissions") return;
      if (lens.id === "submissions" && (!roleIsTeacher() || !submissionsShow)) return;
      if (["graph", "event","source"].includes(lens.id) && !graphShow) return;

      const tab = document.createElement("button");

      tab.type = "button";

      tab.className =
        state.activeComparisonLens === lens.id
          ? "active"
          : "";

      tab.textContent = lens.label;

      tab.title = lens.description;

      tab.setAttribute(
        "aria-label",
        `${lens.label}: ${lens.description}`
      );

      tab.setAttribute(
        "aria-pressed",
        String(
          state.activeComparisonLens === lens.id
        )
      );

      tab.addEventListener("click", () => {
        state.activeComparisonLens = lens.id;

        renderComparisonView(
          state.game?.proposals || []
        );
      });

      lensTabs.append(tab);
    });

    /*
    * No Close button anymore.
    * The user leaves Lenses by selecting
    * another workspace tab.
    */
      if (!roleIsTeacher()) {
        headingActions.append(lensTabs);
        heading.append(headingActions);
      }

    /* ============================
      BODY
      ============================ */

    const body =
      document.createElement("div");

    body.className =
      "mp-comparison-body";

    /* ============================
      ALL SUBMISSIONS
      ============================ */

    if (
      state.activeComparisonLens === "submissions"
    ) {
      body.classList.add("single-board");

      body.append(
        createAllSubmissionsComparisonPreview(
          proposalAlternatives
        )
      );

    if (roleIsTeacher()) {
      lensesPanel.append(body);
    } else {
      lensesPanel.append(heading, body);
    }

      return;
    }
    /* ============================
      GRAPH LENS
      ============================ */

    if (state.activeComparisonLens === "graph") {
      lensesPanel.classList.add("graph-lens-active");
      body.classList.add("single-board", "mp-graph-lens-body");
      body.append(createGraphicalLens(proposalAlternatives));
      lensesPanel.append(heading, body);
      return;
    }
    /* ============================
      EVENT LENS
    ============================ */
    if (state.activeComparisonLens === "event") {
      lensesPanel.classList.add("event-lens-active");
      body.classList.add("single-board", "mp-event-lens-body");
      body.append(createEventLens(proposalAlternatives));
      lensesPanel.append(heading, body);
      return;
    }

    lensesPanel.classList.remove("graph-lens-active", "event-lens-active");

    /* ============================
      SOURCE LENS
      ============================ */

    const base = document.createElement("div");
    base.className = "mp-comparison-base-row";
    base.append(createComparisonBaseSelect(alternatives, left.id));

    body.append(
      createComparisonAlternativeList(alternatives, left.id, right.id),
      createComparisonPreview(left, right)
    );

    lensesPanel.append(heading, base, body);
  }

  function comparisonAlternatives(visibleProposals = []) {
    const alternatives = [];
    const sharedEdges = comparisonEdges(state.game?.sharedEdges || [], "shared");
    alternatives.push({
      id: "shared",
      type: "shared",
      label: state.game?.phase === "initial_proposals" ? "Starting graph" : "Puzzle board",
      meta: edgeCountText(sharedEdges.length),
      edges: sharedEdges,
    });

    visibleProposals
      .slice()
      .sort((left, right) => userName(left.playerId).localeCompare(userName(right.playerId)))
      .forEach((proposal) => {
        const rawEdges = proposal.metadata?.type === "puzzle-board"
          ? graphEdgesFromPuzzleSubmission(proposal)
          : graphEdgesFromChange(proposal.change);
        const edges = comparisonEdges(rawEdges, proposal.id);
        const scoreText = proposal.score ? ` · F1 ${Math.round(Number(proposal.score.f1 || 0) * 100)}%` : "";
        const filled = Number(proposal.metadata?.puzzle?.filledCount || proposal.metadata?.filledCount || 0);
        const total = Number(proposal.metadata?.puzzle?.totalSlots || proposal.metadata?.totalSlots || 0);
        const slotText = total ? ` · ${filled}/${total} slots` : "";
        alternatives.push({
          id: `proposal:${proposal.id}`,
          type: "proposal",
          proposalId: proposal.id,
          proposal,
          label: `${userName(proposal.playerId)} submission`,
          meta: `${edgeCountText(edges.length)}${slotText}${scoreText}`,
          edges,
        });
      });

    if ((state.game?.goldEdges || []).length) {
      const goldEdges = comparisonEdges(state.game.goldEdges, "gold");
      alternatives.push({
        id: "gold",
        type: "gold",
        label: "Solution graph",
        meta: edgeCountText(goldEdges.length),
        edges: goldEdges,
      });
    }

    return alternatives;
  }

  function latestSubmissionAlternatives(proposalAlternatives = []) {
    const latestByPlayer = new Map();
    proposalAlternatives.forEach((alternative) => {
      const playerId = alternative.proposal?.playerId || alternative.proposalId || alternative.id;
      const current = latestByPlayer.get(playerId);
      if (!current || String(alternative.proposal?.createdAt || "").localeCompare(String(current.proposal?.createdAt || "")) > 0) {
        latestByPlayer.set(playerId, alternative);
      }
    });
    return [...latestByPlayer.values()].sort((left, right) => (
      userName(left.proposal?.playerId).localeCompare(userName(right.proposal?.playerId))
    ));
  }

  function selectedComparisonAlternatives(alternatives) {
    const left = alternatives.find((alternative) => alternative.id === state.comparisonLeftId) || alternatives[0];
    const right = alternatives.find((alternative) => alternative.id === state.comparisonRightId && alternative.id !== left.id)
      || alternatives.find((alternative) => alternative.id !== left.id)
      || alternatives[1];
    return { left, right };
  }

  function comparisonEdges(edges = [], sourceId = "graph") {
    return edges
      .filter((edge) => edge?.source && edge?.target && edge?.label)
      .map((edge, index) => ({
        ...edge,
        id: edge.id || `${sourceId}-edge-${index + 1}`,
      }));
  }

  function edgeCountText(count) {
    return `${count} edge${count === 1 ? "" : "s"}`;
  }

  function syncComparisonSelection(alternatives) {
    const ids = new Set(alternatives.map((alternative) => alternative.id));
    const selectedProposalAlternativeId = state.selectedProposalId ? `proposal:${state.selectedProposalId}` : "";

    if (!ids.has(state.comparisonLeftId) || !ids.has(state.comparisonRightId)) {
      if (selectedProposalAlternativeId && ids.has(selectedProposalAlternativeId)) {
        state.comparisonRightId = selectedProposalAlternativeId;
        state.comparisonLeftId = firstComparisonAlternativeId(alternatives, selectedProposalAlternativeId, ["shared", "proposal", "gold"]);
      } else {
        const proposalIds = alternatives.filter((alternative) => alternative.type === "proposal").map((alternative) => alternative.id);
        if (proposalIds.length >= 2) {
          state.comparisonLeftId = proposalIds[0];
          state.comparisonRightId = proposalIds[1];
        } else {
          state.comparisonLeftId = alternatives.find((alternative) => alternative.type === "shared")?.id || alternatives[0]?.id || "";
          state.comparisonRightId = firstComparisonAlternativeId(alternatives, state.comparisonLeftId, ["proposal", "gold", "shared"]);
        }
      }
    }

    if (state.comparisonLeftId === state.comparisonRightId) {
      state.comparisonRightId = firstComparisonAlternativeId(alternatives, state.comparisonLeftId, ["proposal", "gold", "shared"]);
    }
  }

  function firstComparisonAlternativeId(alternatives, exceptId, preferredTypes = []) {
    for (const type of preferredTypes) {
      const match = alternatives.find((alternative) => alternative.type === type && alternative.id !== exceptId);
      if (match) return match.id;
    }
    return alternatives.find((alternative) => alternative.id !== exceptId)?.id || "";
  }

  function createComparisonBaseSelect(alternatives, selectedId) {
    const label = document.createElement("label");
    label.className = "mp-comparison-base-select";
    const span = document.createElement("span");
    span.textContent = "Compare from";

    const select = document.createElement("select");
    select.value = selectedId;
    select.innerHTML = alternatives.map((alternative) => `
      <option value="${escapeHtml(alternative.id)}" ${alternative.id === selectedId ? "selected" : ""}>
        ${escapeHtml(alternative.label)}
      </option>
    `).join("");
    select.addEventListener("change", () => {
      state.comparisonLeftId = select.value;
      if (state.comparisonLeftId === state.comparisonRightId) {
        state.comparisonRightId = firstComparisonAlternativeId(alternatives, state.comparisonLeftId, ["proposal", "gold", "shared"]);
      }
      renderComparisonView(state.game?.proposals || []);
    });

    label.append(span, select);
    return label;
  }

  function createComparisonAlternativeList(alternatives, baseId, selectedId) {
    const list = document.createElement("div");
    list.className = "mp-comparison-choice-list";
    const title = document.createElement("div");
    title.className = "mp-comparison-choice-heading";
    title.innerHTML = "<span>Alternatives</span><strong>Hover or focus to preview</strong>";
    list.append(title);

    alternatives
      .filter((alternative) => alternative.id !== baseId)
      .forEach((alternative) => {
        const base = alternatives.find((candidate) => candidate.id === baseId) || alternatives[0];
        const analysis = analyzeGraphAlternatives(base, alternative);
        const button = document.createElement("button");
        button.type = "button";
        button.className = `mp-comparison-choice ${alternative.id === selectedId ? "selected" : ""}`;
        button.dataset.comparisonAlternativeId = alternative.id;
        button.setAttribute("aria-pressed", String(alternative.id === selectedId));
        button.innerHTML = `
          <span>${escapeHtml(alternative.label)}</span>
          <small>${escapeHtml(alternative.meta)}</small>
          <em>${escapeHtml(analysis.rightDifferentEdgeCount)} differing edge${analysis.rightDifferentEdgeCount === 1 ? "" : "s"}</em>
        `;
        const preview = () => previewComparisonAlternative(alternatives, alternative.id);
        button.addEventListener("mouseenter", preview);
        button.addEventListener("focus", preview);
        button.addEventListener("click", () => {
          state.comparisonRightId = alternative.id;
          if (alternative.type === "proposal") state.selectedProposalId = alternative.proposalId;
          renderComparisonView(state.game?.proposals || []);
        });
        list.append(button);
      });

    return list;
  }

  function previewComparisonAlternative(alternatives, alternativeId) {
    if (state.comparisonRightId === alternativeId) return;
    state.comparisonRightId = alternativeId;
    const { left, right } = selectedComparisonAlternatives(alternatives);
    const preview = els.comparisonPanel?.querySelector(".mp-comparison-preview");
    if (preview) preview.replaceWith(createComparisonPreview(left, right));
    els.comparisonPanel?.querySelectorAll(".mp-comparison-choice").forEach((button) => {
      const selected = button.dataset.comparisonAlternativeId === alternativeId;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function createComparisonPreview(left, right) {
    const analysis = analyzeGraphAlternatives(left, right);
    const preview = document.createElement("div");
    preview.className = "mp-comparison-preview";

    if (state.activeComparisonLens === "source") {
      const summary = document.createElement("div");
      summary.className = "mp-comparison-summary";
      summary.innerHTML = [
        comparisonStat("Exact matches", analysis.sameEdgeCount),
        comparisonStat("Base differs", analysis.leftDifferentEdgeCount),
        comparisonStat("Alternative differs", analysis.rightDifferentEdgeCount),
        comparisonStat("Changed nodes", analysis.differentNodeCount),
      ].join("");
      preview.append(summary, createSourceLens(left, right, analysis));
      return preview;
    }

    const alternatives = latestSubmissionAlternatives(
      comparisonAlternatives(state.game?.proposals || []).filter((alternative) => alternative.type === "proposal")
    );
    preview.append(createGraphicalLens(alternatives));
    return preview;
  }

  function createAllSubmissionsComparisonPreview(proposalAlternatives) {
    const submissions = proposalAlternatives.map((alternative, index) => {
      const edges = comparisonEdges(edgesForSingleSubmissionBoard(alternative), alternative.id);
      const playerId = alternative.proposal?.playerId || alternative.proposalId || alternative.id;
      const submission = {
        ...alternative,
        playerId,
        color: comparisonAlternativeColor(alternative),
        edges,
      };
      submission.placements = submissionPuzzlePlacements(submission);
      return submission;
    });
    const edgeGroups = allSubmissionEdgeGroups(submissions);
    const placementGroups = allSubmissionPlacementGroups(submissions);
    const submissionCount = submissions.length;
    const sharedCount = placementGroups.filter((group) => group.contributors.length > 1).length;
    const conflictCount = allSubmissionSlotConflictCount(placementGroups);

    const preview = document.createElement("div");
    preview.className = "mp-comparison-preview mp-all-submissions-preview";

    const summary = document.createElement("div");
    summary.className = "mp-comparison-summary";
    const occupiedSlots = new Set(
      placementGroups.map(group => group.slotId)
    ).size;

    summary.innerHTML = [
      allSubmissionStat(
        "Player submissions",
        submissionCount,
        "Number of player proposals submitted."
      ),
      allSubmissionStat(
        "Occupied slots",
        occupiedSlots,
        "Puzzle slots containing at least one submitted piece."
      ),
      allSubmissionStat(
        "Shared placements",
        sharedCount,
        "Two or more players placed the same piece in the same slot."
      ),
      allSubmissionStat(
        "Slot conflicts",
        conflictCount,
        "Different pieces were placed in the same slot."
      ),
    ].join("");

    preview.append(summary, createPlayerLegend(submissions));
    if (!placementGroups.length && !edgeGroups.length) {
      preview.append(createLensEmptyState("No puzzle pieces were submitted."));
      return preview;
    }

    if (placementGroups.length) {
      preview.append(createAllSubmissionsPuzzleBoard(placementGroups, submissions));
    } else {
      const nodeIds = comparisonNodeIds(edgeGroups.map((group) => group.edge), []);
      const layout = comparisonGraphLayout(nodeIds);
      const labelByNodeId = allSubmissionNodeLabels(submissions);
      preview.append(createAllSubmissionsBoard(edgeGroups, submissions, layout, labelByNodeId));
    }
    if (edgeGroups.length) {
      const belowBoard = document.createElement("div");
      belowBoard.className = "mp-all-submissions-below-board";
      belowBoard.append(createAllSubmissionEdgeList(edgeGroups, submissionCount));
      preview.append(belowBoard);
    }
    return preview;
  }

  function edgesForSingleSubmissionBoard(alternative) {
    const proposal = alternative.proposal;
    if (proposal?.metadata?.type === "puzzle-board") {
      const progress = submittedPuzzleProgress(proposal);
      const progressEdges = (progress?.slots || [])
        .map((slot, index) => {
          const edge = edgeFromPuzzleSlot(slot);
          return edge ? {
            ...edge,
            id: `${proposal.id || alternative.id}:slot:${slot.slotId}:${slot.pieceId}:${index}`,
            slotId: slot.slotId,
            mode: slot.mode || "",
          } : null;
        })
        .filter(Boolean);
      if (progressEdges.length) return progressEdges;
    }
    return alternative.edges || [];
  }

  function allSubmissionEdgeGroups(submissions) {
    const groups = new Map();
    submissions.forEach((submission) => {
      submission.edges.forEach((edge) => {
        const key = comparisonEdgeKey(edge);
        if (!groups.has(key)) {
          groups.set(key, {
            key,
            edge,
            contributors: [],
          });
        }
        const group = groups.get(key);
        if (group.contributors.some((contributor) => contributor.id === submission.id)) return;
        group.contributors.push({
          id: submission.id,
          proposalId: submission.proposalId,
          playerId: submission.proposal?.playerId,
          label: userName(submission.proposal?.playerId),
          color: submission.color,
        });
      });
    });
    return [...groups.values()].sort((left, right) => (
      comparisonNodeSortKey(left.edge.source).join("|").localeCompare(comparisonNodeSortKey(right.edge.source).join("|"))
      || nodeLabel(left.edge.target).localeCompare(nodeLabel(right.edge.target))
      || String(left.edge.label || "").localeCompare(String(right.edge.label || ""))
    ));
  }

  function allSubmissionNodeLabels(submissions) {
    const labels = new Map((state.game?.nodes || []).map((node) => [node.id, node.label || node.id]));
    submissions.forEach((submission) => {
      const proposal = submission.proposal;
      (proposal?.metadata?.puzzle?.events || []).forEach((event) => {
        if (event.id) labels.set(`${event.id}:action`, event.trigger || event.id);
        (event.slots || []).forEach((slot) => {
          if (slot.slotId) labels.set(slot.slotId, slot.expectedValue || slot.value || slot.label || slot.slotId);
          if (slot.placedArgumentId) labels.set(slot.placedArgumentId, slot.placedValue || slot.placedLabel || slot.placedArgumentId);
        });
      });
      (proposal?.metadata?.puzzle?.unplacedPieces || []).forEach((piece) => {
        const pieceId = piece.argumentId || piece.pieceId;
        if (pieceId) labels.set(pieceId, piece.value || piece.label || pieceId);
      });
    });
    return labels;
  }

  function allSubmissionNodeLabel(nodeId, labelByNodeId) {
    return labelByNodeId.get(nodeId) || nodeLabel(nodeId);
  }

  function createAllSubmissionLegend(submissions) {
    const legend = document.createElement("div");
    legend.className = "mp-all-submission-legend";
    submissions.forEach((submission) => {
      const item = document.createElement("span");
      item.style.setProperty("--submission-color", submission.color);
      const placementCount = submission.placements?.length || submission.edges.length;
      item.innerHTML = `
        <i></i>
        <strong>${escapeHtml(userName(submission.proposal?.playerId))}</strong>
        <small>${escapeHtml(`${placementCount} piece${placementCount === 1 ? "" : "s"}`)}</small>
      `;
      legend.append(item);
    });
    return legend;
  }

  function submissionPuzzlePlacements(submission) {
    const proposal = submission.proposal;
    const hasPuzzleContext = Boolean(proposal?.metadata?.puzzle || state.game?.puzzleData?.events?.length);
    if (!proposal || !hasPuzzleContext) return [];

    const progress = submittedPuzzleProgress(proposal);
    const slotById = comparisonPuzzleSlotMap([submission]);
    const pieceInfoById = comparisonPieceInfoMap([submission]);
    const slots = submissionPlacementSlots(proposal, progress);
    const seen = new Set();

    return slots
      .map((slot) => {
        const slotId = String(slot.slotId || "").trim();
        const pieceId = String(slot.pieceId || slot.placedArgumentId || "").trim();
        if (!slotId || !pieceId) return null;
        const key = `${slotId}\u0000${pieceId}`;
        if (seen.has(key)) return null;
        seen.add(key);

        const slotInfo = slotById.get(slotId) || fallbackComparisonSlot(slotId);
        const pieceInfo = pieceInfoById.get(pieceId)
          || gameNodePieceInfo(pieceId)
          || fallbackComparisonPiece(pieceId, slotInfo);
        return {
          slotId,
          pieceId,
          mode: String(slot.mode || "").trim(),
          eventId: slotInfo.eventId || submittedEventIdForSlotId(slotId),
          slot: slotInfo,
          piece: pieceInfo,
        };
      })
      .filter(Boolean);
  }

  function submissionPlacementSlots(proposal, progress = null) {
    const slots = [];
    const seenSlots = new Set();
    const add = (input = {}) => {
      const slotId = String(input.slotId || input.expectedSlotId || input.slot || "").trim();
      const pieceId = String(input.pieceId || input.placedArgumentId || input.argumentId || "").trim();
      if (!slotId || !pieceId || seenSlots.has(slotId)) return;
      seenSlots.add(slotId);
      slots.push({
        slotId,
        pieceId,
        mode: String(input.mode || input.placement || "placed").trim() || "placed",
      });
    };

    (progress?.slots || []).forEach(add);
    fallbackSubmissionProgressSlots(proposal).forEach(add);
    return slots;
  }

  function fallbackSubmissionProgressSlots(proposal) {
    const slots = [];
    const seen = new Set();
    const add = (slot) => {
      const slotId = String(slot.slotId || slot.expectedSlotId || slot.slot || "").trim();
      const pieceId = String(slot.pieceId || slot.placedArgumentId || slot.argumentId || "").trim();
      if (!slotId || !pieceId) return;
      const key = `${slotId}\u0000${pieceId}`;
      if (seen.has(key)) return;
      seen.add(key);
      slots.push({
        slotId,
        pieceId,
        mode: String(slot.mode || "placed").trim(),
      });
    };

    (proposal.metadata?.puzzle?.events || []).forEach((event) => {
      (event.slots || []).forEach((slot) => {
        if (slot.filled || slot.placedArgumentId || slot.pieceId) add(slot);
      });
    });
    (proposal.metadata?.boardEdges || []).forEach((edge) => add(edge));
    (proposal.metadata?.skipped || []).forEach((slot) => add(slot));
    (proposal.metadata?.offGraphPlacements || []).forEach((slot) => add(slot));
    return slots;
  }

  function allSubmissionPlacementGroups(submissions) {
    const groups = new Map();
    submissions.forEach((submission) => {
      (submission.placements || []).forEach((placement) => {
        const key = `${placement.slotId}\u0000${placement.pieceId}`;
        if (!groups.has(key)) {
          groups.set(key, {
            ...placement,
            key,
            contributors: [],
          });
        }
        const group = groups.get(key);
        if (group.contributors.some((contributor) => contributor.id === submission.id)) return;
        group.contributors.push({
          id: submission.id,
          proposalId: submission.proposalId,
          playerId: submission.playerId,
          label: userName(submission.playerId),
          color: submission.color,
        });
      });
    });

    return [...groups.values()]
      .map((group) => ({
        ...group,
        contributors: group.contributors.sort(compareSubmissionContributors),
      }))
      .sort(compareAllSubmissionPlacementGroups);
  }

  function compareSubmissionContributors(left, right) {
    const playerIds = studentPlayers().map((player) => player.id);
    const leftIndex = playerIds.indexOf(left.playerId);
    const rightIndex = playerIds.indexOf(right.playerId);
    if (leftIndex !== rightIndex) {
      if (leftIndex < 0) return 1;
      if (rightIndex < 0) return -1;
      return leftIndex - rightIndex;
    }
    return String(left.label || "").localeCompare(String(right.label || ""), undefined, { numeric: true });
  }

  function compareAllSubmissionPlacementGroups(left, right) {
    const roleOrder = new Map(["agent", "location", "patient", "time"].map((role, index) => [role, index]));
    return (comparisonEventOrder(left.eventId) - comparisonEventOrder(right.eventId))
      || ((roleOrder.get(left.slot.role) ?? 99) - (roleOrder.get(right.slot.role) ?? 99))
      || String(left.slotId || "").localeCompare(String(right.slotId || ""), undefined, { numeric: true })
      || String(left.piece.value || "").localeCompare(String(right.piece.value || ""), undefined, { numeric: true });
  }

  function allSubmissionSlotConflictCount(placementGroups) {
    const pieceIdsBySlot = new Map();
    placementGroups.forEach((group) => {
      if (!pieceIdsBySlot.has(group.slotId)) pieceIdsBySlot.set(group.slotId, new Set());
      pieceIdsBySlot.get(group.slotId).add(group.pieceId);
    });
    return [...pieceIdsBySlot.values()].filter((pieceIds) => pieceIds.size > 1).length;
  }

  function createAllSubmissionsPuzzleBoard(placementGroups, submissions) {
    const proposalId = `all-submissions-${state.game?.id || "game"}`;
    const renderId = `${proposalId}-${submissionBoardRenderCount += 1}`;
    const events = allSubmissionComparisonEvents(submissions, placementGroups)
      .filter((event) => placementGroups.some((group) => group.eventId === event.id));
    const placementsBySlotId = allSubmissionPlacementsBySlotId(placementGroups);
    const filledSlotCount = placementsBySlotId.size;

    const wrapper = document.createElement("div");
    wrapper.className = "mp-submission-board-review solution-like-board mp-all-submissions-puzzle-review";
    wrapper.dataset.proposalId = proposalId;

    const toolbar = document.createElement("div");
    toolbar.className = "mp-submission-board-toolbar";
    const summary = document.createElement("div");
    summary.className = "mp-submitted-puzzle-summary";
    summary.textContent = `${filledSlotCount} slot${filledSlotCount === 1 ? "" : "s"} with submitted pieces`;
    toolbar.append(summary, createSubmissionBoardZoomControls(wrapper, proposalId));
    wrapper.append(toolbar);

    const viewport = document.createElement("div");
    viewport.className = "mp-submission-board-viewport mp-all-submissions-puzzle-viewport";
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
    graph.className = "argument-graph story-argument-graph solution-argument-graph mp-submission-argument-graph mp-all-submissions-puzzle-graph";
    graph.dataset.proposalId = proposalId;
    graph.style.setProperty("--submission-board-zoom", String(submissionReviewZoom(proposalId)));

    const edgeSpecs = [];
    const clusterGrid = document.createElement("div");
    clusterGrid.className = "story-event-grid mp-all-submissions-puzzle-grid";
    events.forEach((event) => {
      clusterGrid.append(createAllSubmissionsPuzzleCluster(
        event,
        graph,
        edgeSpecs,
        placementsBySlotId,
        submissions.length,
        submissions
      ));
    });
    const pieceLayer = document.createElement("div");
    pieceLayer.className = "argument-piece-layer";
    graph.append(clusterGrid, pieceLayer);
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

  function allSubmissionPlacementsBySlotId(placementGroups) {
    const bySlot = new Map();
    placementGroups.forEach((group) => {
      if (!bySlot.has(group.slotId)) bySlot.set(group.slotId, []);
      bySlot.get(group.slotId).push(group);
    });
    bySlot.forEach((groups) => groups.sort((left, right) => (
      right.contributors.length - left.contributors.length
      || String(left.piece.value || "").localeCompare(String(right.piece.value || ""), undefined, { numeric: true })
    )));
    return bySlot;
  }

  function createAllSubmissionsPuzzleCluster(event, graph, edgeSpecs, placementsBySlotId, submissionCount, submissions) {
    const cluster = document.createElement("div");
    cluster.className = "event-graph-cluster mp-submission-board-cluster mp-all-submissions-puzzle-cluster";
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
      const edgeId = submittedSlotEdgeId(event, slot, index);
      const placements = placementsBySlotId.get(slot.slotId) || [];

      const colors = [...new Set(
        placements.flatMap(group =>
          group.contributors.map(contributor => contributor.color)
        )
      )];

      edgeSpecs.push({
        id: edgeId,
        role: slot.role || "",
        colors,
      });

      const branch = document.createElement("div");
      branch.className = `argument-branch ${slot.role || "argument"}-branch`;

      const edgeLabel = document.createElement("span");
      edgeLabel.className = `argument-edge-label ${slot.role || "argument"}-edge-label`;
      edgeLabel.dataset.edgeId = edgeId;
      edgeLabel.dataset.eventId = event.id || "";
      edgeLabel.textContent = slot.relation || slot.label || slot.role || "relates to";

      const node = document.createElement("div");
      node.className = `argument-node argument-target-node ${slot.role || "argument"}-node`;
      node.dataset.submissionSlotId = edgeId;
      node.dataset.argumentId = edgeId;
      node.append(createAllSubmissionsPuzzleSlot(slot, placementsBySlotId.get(slot.slotId) || [], submissionCount));

      branch.append(node);
      cluster.append(branch);
      graph.append(edgeLabel);
    });

    return cluster;
  }

  function createAllSubmissionsPuzzleSlot(slot, placementGroups, submissionCount) {
    const dropzone = document.createElement("div");
    dropzone.className = `dropzone argument-dropzone mp-all-submissions-dropzone ${placementGroups.length ? "filled" : "empty"}`;

    if (!placementGroups.length) {
      const empty = document.createElement("span");
      empty.className = "mp-submission-empty-label";
      empty.textContent = "Empty";
      dropzone.append(empty);
      return dropzone;
    }

    const stack = document.createElement("div");
    stack.className = `mp-comparison-piece-stack ${placementGroups.length > 1 ? "has-conflicts" : ""}`;
    placementGroups.forEach((group) => {
      stack.append(createAllSubmissionPuzzlePiece(group, submissionCount));
    });
    dropzone.append(stack);
    return dropzone;
  }

  function createAllSubmissionPuzzlePiece(group, submissionCount) {
    const contributorCount = group.contributors.length;
    const consensusClass = contributorCount === submissionCount
      ? "full-consensus"
      : contributorCount > 1 ? "partial-consensus" : "single-student";
    const piece = document.createElement("div");
    piece.className = `argument-piece argument-node mp-all-submissions-puzzle-piece ${consensusClass} ${group.piece.graphNode ? "" : "nongraph"}`;
    piece.dataset.argumentId = group.pieceId;
    piece.dataset.submissionPlacedPieceId = group.pieceId;
    //piece.style.setProperty("--submission-color", allSubmissionGroupColor(group));

    const role = document.createElement("span");
    role.className = "argument-node-role";
    role.textContent = submittedRoleLabel(group.piece.label || group.piece.role || group.slot.role || "Piece");

    const value = createPuzzlePieceValue(group.piece.value || group.pieceId);

    piece.append(role, value);
    return piece;
  }

  function createPieceContributorDots(contributors) {
    const dots = document.createElement("span");
    dots.className = "mp-piece-player-dots";
    dots.setAttribute("aria-label", `Placed by ${contributors.map((contributor) => contributor.label).join(", ")}`);
    contributors.forEach((contributor) => {
      const dot = document.createElement("span");
      dot.className = "mp-piece-player-dot";
      dot.style.setProperty("--player-color", contributor.color);
      dot.title = contributor.label;
      dots.append(dot);
    });
    return dots;
  }

  function comparisonPuzzleSlotMap(submissions = []) {
    const slots = new Map();
    allSubmissionComparisonEvents(submissions, []).forEach((event) => {
      (event.slots || []).forEach((slot) => {
        slots.set(slot.slotId, slot);
      });
    });
    return slots;
  }

  function allSubmissionComparisonEvents(submissions = [], placementGroups = []) {
    const events = new Map();
    const addEvent = (event, index = events.size) => {
      const normalized = normalizeComparisonPuzzleEvent(event, index);
      if (!normalized.id) return;
      const existing = events.get(normalized.id);
      events.set(normalized.id, existing ? mergeComparisonPuzzleEvent(existing, normalized) : normalized);
    };

    (state.game?.puzzleData?.events || []).forEach(addEvent);
    submissions.forEach((submission) => {
      (submission.proposal?.metadata?.puzzle?.events || []).forEach(addEvent);
    });
    placementGroups.forEach((group) => {
      if (!events.has(group.eventId)) addEvent(submittedFallbackEvent(group.eventId, events.size));
    });

    return [...events.values()].sort((left, right) => (
      (Number(left.order) || 0) - (Number(right.order) || 0)
      || String(left.id || "").localeCompare(String(right.id || ""), undefined, { numeric: true })
    ));
  }

  function normalizeComparisonPuzzleEvent(event = {}, index = 0) {
    const id = String(event.id || `event-${index + 1}`).trim();
    const rawOrder = Number(event.order);
    const order = Number.isFinite(rawOrder) ? rawOrder : index;
    const sceneIndex = Number(event.scene_index ?? event.image_index ?? order);
    return {
      ...event,
      id,
      order,
      trigger: String(event.trigger || event.action || event.description || id).trim(),
      sceneLabel: String(event.sceneLabel || event.scene_label || `Scene ${Number.isFinite(sceneIndex) ? sceneIndex + 1 : order + 1}`).trim(),
      slots: comparisonPuzzleSlots(event, id),
    };
  }

  function mergeComparisonPuzzleEvent(existing, incoming) {
    const slotsById = new Map((existing.slots || []).map((slot) => [slot.slotId, slot]));
    (incoming.slots || []).forEach((slot) => {
      const current = slotsById.get(slot.slotId);
      slotsById.set(slot.slotId, current ? mergeComparisonPuzzleSlot(current, slot) : slot);
    });
    return {
      ...existing,
      ...incoming,
      order: Math.min(Number(existing.order) || 0, Number(incoming.order) || 0),
      trigger: incoming.trigger || existing.trigger,
      sceneLabel: incoming.sceneLabel || existing.sceneLabel,
      slots: [...slotsById.values()],
    };
  }

  function comparisonPuzzleSlots(event = {}, eventId = "") {
    const rawSlots = Array.isArray(event.slots) && event.slots.length
      ? event.slots
      : importedComparisonEventSlots(event, eventId);
    return rawSlots
      .map((slot) => normalizeComparisonPuzzleSlot(slot, eventId))
      .filter((slot) => slot.slotId);
  }

  function importedComparisonEventSlots(event = {}, eventId = "") {
    const valueFor = (role) => {
      if (role === "agent") return comparisonListValue(event.agent) || "Not specified";
      if (role === "patient") return comparisonListValue(event.patient) || "Not specified";
      if (role === "location") return String(event.location || "").trim() || "Not specified";
      if (role === "time") return String(event.time || "").trim() || "Not specified";
      return "Not specified";
    };
    return ["agent", "patient", "location", "time"].map((role) => ({
      slotId: `${eventId}:${role}`,
      role,
      label: submittedRoleLabel(role),
      relation: relationLabelForPuzzleRole(role),
      expectedValue: valueFor(role),
    }));
  }

  function comparisonListValue(value) {
    if (Array.isArray(value)) return value.filter(Boolean).join(", ");
    return String(value || "").trim();
  }

  function normalizeComparisonPuzzleSlot(slot = {}, eventId = "") {
    const slotId = String(slot.slotId || slot.expectedSlotId || "").trim();
    const role = String(slot.role || puzzleRoleFromSlotId(slotId) || "").trim();
    const resolvedSlotId = slotId || (eventId && role ? `${eventId}:${role}` : "");
    return {
      ...slot,
      slotId: resolvedSlotId,
      eventId: submittedEventIdForSlotId(resolvedSlotId) || eventId,
      role,
      label: String(slot.label || submittedRoleLabel(role || "Piece")).trim(),
      relation: String(slot.relation || relationLabelForPuzzleRole(role)).trim(),
      expectedValue: String(slot.expectedValue || slot.expected || slot.value || "").trim(),
    };
  }

  function mergeComparisonPuzzleSlot(existing, incoming) {
    return {
      ...existing,
      ...incoming,
      role: incoming.role || existing.role,
      label: incoming.label || existing.label,
      relation: incoming.relation || existing.relation,
      expectedValue: incoming.expectedValue || existing.expectedValue,
    };
  }

  function puzzleRoleFromSlotId(slotId) {
    const id = String(slotId || "").trim();
    const divider = id.lastIndexOf(":");
    return divider >= 0 ? id.slice(divider + 1) : "";
  }

  function fallbackComparisonSlot(slotId) {
    return normalizeComparisonPuzzleSlot({ slotId }, submittedEventIdForSlotId(slotId));
  }

  function comparisonPieceInfoMap(submissions = []) {
    const infos = new Map();
    const add = (pieceId, input = {}) => {
      const id = String(pieceId || input.pieceId || input.argumentId || "").trim();
      if (!id) return;
      const current = infos.get(id) || {};
      infos.set(id, {
        role: String(input.role || input.placedRole || current.role || "").trim(),
        label: String(input.label || input.placedLabel || current.label || "").trim(),
        value: String(input.value || input.placedValue || current.value || id).trim(),
        graphNode: input.graphNode === false ? false : current.graphNode !== false,
      });
    };

    (state.game?.nodes || []).forEach((node) => {
      add(node.id, {
        role: node.type,
        label: submittedRoleLabel(node.type),
        value: node.label,
        graphNode: true,
      });
    });
    submissions.forEach((submission) => {
      const proposal = submission.proposal;
      const puzzle = proposal?.metadata?.puzzle || { events: state.game?.puzzleData?.events || [] };
      const progress = submittedPuzzleProgress(proposal) || { loosePieces: [] };
      submittedPieceInfoById(puzzle, progress).forEach((info, pieceId) => add(pieceId, info));
      (proposal?.metadata?.boardEdges || []).forEach((edge) => {
        add(edge.placedArgumentId, {
          role: edge.placedRole,
          value: edge.placedValue,
          graphNode: true,
        });
      });
      (proposal?.metadata?.skipped || []).forEach((slot) => {
        add(slot.placedArgumentId || slot.pieceId || slot.argumentId, {
          role: slot.placedRole,
          label: slot.placedLabel,
          value: slot.placedValue || slot.placedLabel,
          graphNode: false,
        });
      });
    });
    return infos;
  }

  function gameNodePieceInfo(pieceId) {
    const node = (state.game?.nodes || []).find((candidate) => candidate.id === pieceId);
    if (!node) return null;
    return {
      role: node.type || "",
      label: submittedRoleLabel(node.type || "Piece"),
      value: node.label || pieceId,
      graphNode: true,
    };
  }

  function fallbackComparisonPiece(pieceId, slotInfo = {}) {
    const role = puzzleRoleFromSlotId(pieceId) || slotInfo.role || "Piece";
    return {
      role,
      label: submittedRoleLabel(role),
      value: nodeLabel(pieceId),
      graphNode: false,
    };
  }

  function comparisonEventOrder(eventId) {
    const event = (state.game?.puzzleData?.events || []).find((candidate) => candidate.id === eventId);
    const order = Number(event?.order);
    return Number.isFinite(order) ? order : Number.MAX_SAFE_INTEGER;
  }

  function createAllSubmissionsBoard(edgeGroups, submissions, layout, labelByNodeId) {
    const wrapper = document.createElement("div");
    wrapper.className = "mp-all-submissions-board";
    wrapper.append(createAllSubmissionsSvg(edgeGroups, submissions, layout, labelByNodeId));
    return wrapper;
  }

  function createAllSubmissionsSvg(edgeGroups, submissions, layout, labelByNodeId) {
    const svg = createSvgElement("svg", {
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: "img",
      "aria-label": "All student submissions on one comparison board",
    });
    const markerBase = `all-submissions-${String(state.game?.id || "game").replace(/[^a-zA-Z0-9_-]/g, "-")}`;
    const defs = createSvgElement("defs");
    edgeGroups.forEach((group, index) => {
      appendSvgArrowMarker(defs, `${markerBase}-${index}`, allSubmissionGroupColor(group));
    });
    svg.append(defs);

    const directionBuckets = new Map();
    edgeGroups.forEach((group) => {
      const key = comparisonDirectionKey(group.edge);
      if (!directionBuckets.has(key)) directionBuckets.set(key, []);
      directionBuckets.get(key).push(group);
    });

    const edgeLayer = createSvgElement("g", { class: "mp-all-submission-edge-layer" });
    edgeGroups.forEach((group, index) => {
      const source = layout.positions.get(group.edge.source);
      const target = layout.positions.get(group.edge.target);
      if (!source || !target) return;
      const bucket = directionBuckets.get(comparisonDirectionKey(group.edge)) || [group];
      const geometry = allSubmissionEdgeGeometry(source, target, layout, bucket.indexOf(group), bucket.length);
      const contributorCount = group.contributors.length;
      const className = contributorCount === submissions.length ? "full-consensus" : contributorCount > 1 ? "partial-consensus" : "single-student";
      const path = createSvgElement("path", {
        class: `mp-all-submission-edge ${className}`,
        d: geometry.path,
        stroke: allSubmissionGroupColor(group),
        "stroke-width": String(Math.min(6, 2.4 + contributorCount * 0.65)),
        "marker-end": `url(#${markerBase}-${index})`,
      });
      edgeLayer.append(path);

      const label = createSvgElement("text", {
        class: "mp-all-submission-edge-label",
        x: geometry.label.x,
        y: geometry.label.y,
      });
      label.textContent = `${group.edge.label} ${contributorCount}/${submissions.length}`;
      edgeLayer.append(label);

      group.contributors.slice(0, 5).forEach((contributor, contributorIndex) => {
        edgeLayer.append(createSvgElement("circle", {
          class: "mp-all-submission-contributor-dot",
          cx: geometry.label.x - 18 + contributorIndex * 9,
          cy: geometry.label.y + 13,
          r: 3,
          fill: contributor.color,
        }));
      });
    });
    svg.append(edgeLayer);

    const nodeCounts = allSubmissionNodeCounts(edgeGroups);
    const nodeLayer = createSvgElement("g", { class: "mp-all-submission-node-layer" });
    layout.nodeIds.forEach((nodeId) => {
      const position = layout.positions.get(nodeId);
      if (!position) return;
      const count = nodeCounts.get(nodeId)?.size || 0;
      const node = (state.game?.nodes || []).find((candidate) => candidate.id === nodeId);
      const group = createSvgElement("g", {
        class: `mp-comparison-node mp-all-submission-node ${count === submissions.length ? "full-consensus" : count > 1 ? "partial-consensus" : "single-student"}`,
        transform: `translate(${position.x} ${position.y})`,
      });
      group.append(createSvgElement("rect", {
        x: -layout.nodeWidth / 2,
        y: -layout.nodeHeight / 2,
        width: layout.nodeWidth,
        height: layout.nodeHeight,
        rx: 8,
      }));
      appendSvgLabel(group, allSubmissionNodeLabel(nodeId, labelByNodeId), 0, -5, {
        className: "mp-comparison-node-label",
        maxChars: 14,
        maxLines: 2,
      });
      const type = createSvgElement("text", {
        class: "mp-comparison-node-type",
        x: 0,
        y: 20,
        "text-anchor": "middle",
      });
      type.textContent = `${node?.type || String(nodeId).split(":").pop() || "node"} ${count}/${submissions.length}`;
      group.append(type);
      nodeLayer.append(group);
    });
    svg.append(nodeLayer);
    return svg;
  }

  function allSubmissionNodeCounts(edgeGroups) {
    const counts = new Map();
    const add = (nodeId, contributorId) => {
      if (!counts.has(nodeId)) counts.set(nodeId, new Set());
      counts.get(nodeId).add(contributorId);
    };
    edgeGroups.forEach((group) => {
      group.contributors.forEach((contributor) => {
        add(group.edge.source, contributor.id);
        add(group.edge.target, contributor.id);
      });
    });
    return counts;
  }

  function allSubmissionGroupColor(group) {
    if (group.contributors.length > 1) return "#0b6b57";
    return group.contributors[0]?.color || "#617189";
  }

  function allSubmissionEdgeGeometry(source, target, layout, laneIndex = 0, laneCount = 1) {
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const length = Math.hypot(dx, dy) || 1;
    const unitX = dx / length;
    const unitY = dy / length;
    const normalX = -unitY;
    const normalY = unitX;
    const laneOffset = (laneIndex - (laneCount - 1) / 2) * 24;
    const sourceGap = layout.nodeWidth / 2 + 10;
    const targetGap = layout.nodeWidth / 2 + 12;
    const start = {
      x: source.x + unitX * sourceGap + normalX * laneOffset,
      y: source.y + unitY * (layout.nodeHeight / 2 + 8) + normalY * laneOffset,
    };
    const end = {
      x: target.x - unitX * targetGap + normalX * laneOffset,
      y: target.y - unitY * (layout.nodeHeight / 2 + 9) + normalY * laneOffset,
    };
    const curveOffset = Math.min(70, Math.max(18, Math.abs(dx) * 0.12 + Math.abs(dy) * 0.04)) + Math.abs(laneOffset) * 0.35;
    const controlOne = {
      x: start.x + dx * 0.34 + normalX * curveOffset,
      y: start.y + dy * 0.08 + normalY * curveOffset,
    };
    const controlTwo = {
      x: end.x - dx * 0.34 + normalX * curveOffset,
      y: end.y - dy * 0.08 + normalY * curveOffset,
    };
    return {
      path: `M ${start.x} ${start.y} C ${controlOne.x} ${controlOne.y}, ${controlTwo.x} ${controlTwo.y}, ${end.x} ${end.y}`,
      label: {
        x: (start.x + end.x) / 2 + normalX * (curveOffset + 8),
        y: (start.y + end.y) / 2 + normalY * (curveOffset + 8),
      },
    };
  }

  function createAllSubmissionEdgeList(edgeGroups, submissionCount) {
    const list = document.createElement("div");
    list.className = "mp-all-submission-edge-list";
    edgeGroups
      .slice()
      .sort((left, right) => right.contributors.length - left.contributors.length || edgeLabel(left.edge).localeCompare(edgeLabel(right.edge)))
      .slice(0, 14)
      .forEach((group) => {
        const row = document.createElement("div");
        row.className = group.contributors.length > 1 ? "shared" : "unique";
        row.style.setProperty("--submission-color", allSubmissionGroupColor(group));
        row.innerHTML = `
          <i></i>
          <span>${escapeHtml(edgeLabel(group.edge))}</span>
          <small>${escapeHtml(`${group.contributors.length}/${submissionCount}: ${group.contributors.map((contributor) => contributor.label).join(", ")}`)}</small>
        `;
        list.append(row);
      });
    if (edgeGroups.length > 14) {
      const more = document.createElement("p");
      more.textContent = `${edgeGroups.length - 14} more connection${edgeGroups.length - 14 === 1 ? "" : "s"} not shown in the list.`;
      list.append(more);
    }
    return list;
  }

  function createComparisonLegend(options = {}) {
    const legend = document.createElement("div");
    legend.className = "mp-comparison-legend";
    legend.innerHTML = `
      <span><i class="same"></i> Exact match</span>
      <span><i class="unique"></i> Only here</span>
      <span><i class="changed"></i> Changed</span>
      <span><i class="ghost"></i> Absent here</span>
      ${options.includeContext ? `<span><i class="context"></i> Shared context</span>` : ""}
    `;
    return legend;
  }
  function createPlayerGraphNode(nodeId) {
    const node = document.createElement("div");
    node.className = "mp-player-graph-node";

    const event = comparisonEventForNode(nodeId);
    const scene = event ? sceneForSubmittedEvent(event) : null;
    const imageSrc = scene?.image_data_url || scene?.image_url || "";

    if (imageSrc) {
      const img = document.createElement("img");
      img.src = imageSrc;
      img.alt = scene?.title || nodeLabel(nodeId);
      node.append(img);
    }

    const content = document.createElement("div");
    content.className = "mp-player-graph-node-content";

    const title = document.createElement("strong");
    title.textContent = event?.trigger || nodeLabel(nodeId);

    const type = document.createElement("span");
    type.textContent = event ? "Action" : "Node";

    content.append(title, type);
    node.append(content);
    return node;
  }
  function createPlayerLegend(alternatives) {
  const legendBar = document.createElement("div");
  legendBar.className = "mp-player-legend-bar";

  const legendLabel = document.createElement("span");
  legendLabel.className = "mp-player-legend-label";
  legendLabel.textContent = "Player colors";

  const legend = document.createElement("div");
  legend.className = "mp-unified-player-legend";

  alternatives.forEach(alternative => {
    const edges = comparisonEdges(alternative.edges, alternative.id);
    const playerName = alternative.label.replace(/\s+submission$/i, "");

    const item = document.createElement("span");
    item.className = "mp-unified-player-legend-item";

    item.innerHTML = `
      <i style="--player-color:${comparisonAlternativeColor(alternative)}"></i>
      <strong>${escapeHtml(playerName)}</strong>
      <small>${edges.length} ${edges.length === 1 ? "connection" : "connections"}</small>
    `;

    legend.append(item);
  });

  legendBar.append(legendLabel, legend);
  return legendBar;
}
function createGraphicalLens(alternatives) {
  const lens = document.createElement("div");
  lens.className = "mp-unified-player-lens";

  const legendBar = createPlayerLegend(alternatives);

  const graph = createPlayerConnectionsSvg(alternatives);
  const zoomViewport = createGraphZoomViewport(graph.svg, graph.layout);

  const graphWrapper = document.createElement("div");
  graphWrapper.className = "mp-unified-player-graph";
  graphWrapper.append(zoomViewport);

  lens.append(legendBar, graphWrapper);
  return lens;
}
function createEventLens(alternatives) {
  const lens = document.createElement("div");
  lens.className = "mp-event-lens";

  const puzzle = alternatives
    .map(alternative => alternative.proposal?.metadata?.puzzle)
    .find(candidate => candidate?.events?.length);

  const events = puzzle?.events || [];

  if (!events.length) {
    lens.innerHTML = `<div class="mp-comparison-empty">No events are available for this puzzle.</div>`;
    return lens;
  }

  if (!selectedComparisonEventId || !events.some(event => event.id === selectedComparisonEventId)) {
    selectedComparisonEventId = events[0].id;
  }

  const sidebar = document.createElement("aside");
  sidebar.className = "mp-event-lens-sidebar";

  const sidebarHeading = document.createElement("div");
  sidebarHeading.className = "mp-event-lens-sidebar-heading";
  sidebarHeading.innerHTML = `
    <strong>Events</strong>
    <span>Select an event</span>
  `;
  sidebar.append(sidebarHeading);

  const eventList = document.createElement("div");
  eventList.className = "mp-event-lens-list";

  events
    .slice()
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    .forEach(event => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = event.id === selectedComparisonEventId ? "active" : "";

      const eventNumber = Number(event.order || 0) + 1;
      const eventName = event.trigger || event.sceneLabel || `Event ${eventNumber}`;

      const connectionCount = alternatives.reduce((total, alternative) => {
        return total + (alternative.edges || []).filter(edge =>
          edge.eventId === event.id
        ).length;
      }, 0);

      button.innerHTML = `
        <span class="mp-event-lens-number">${eventNumber}</span>
        <span class="mp-event-lens-event-text">
          <strong>${escapeHtml(eventName)}</strong>
          <small>Event ${eventNumber}</small>
        </span>
        <span class="mp-event-lens-count" title="${connectionCount} connection${connectionCount === 1 ? "" : "s"}">
          ${connectionCount}
        </span>
      `;

      button.addEventListener("click", () => {
        selectedComparisonEventId = event.id;
        renderComparisonView(state.game?.proposals || []);
      });

      eventList.append(button);
    });

  sidebar.append(eventList);

  const content = document.createElement("div");
  content.className = "mp-event-lens-content";

  const selectedEvent = events.find(event => event.id === selectedComparisonEventId);

  const title = document.createElement("div");
  title.className = "mp-event-lens-selected-heading";
  title.innerHTML = `
    <div>
      <span>Selected event</span>
      <strong>${escapeHtml(selectedEvent?.trigger || selectedEvent?.sceneLabel || "Event")}</strong>
    </div>
  `;

  const filteredAlternatives = alternatives.map(alternative => ({
    ...alternative,
    edges: (alternative.edges || [])
      .filter(edge => edge.eventId === selectedComparisonEventId)
      .map(edge => ({
        ...edge,
        event: selectedEvent
      }))
  }));

  content.append(title, createEventConnectionsGraph(filteredAlternatives, selectedEvent));

  lens.append(sidebar, content);
  return lens;
}
function createEventConnectionsGraph(alternatives, selectedEvent) {
  const container = document.createElement("div");
  container.className = "mp-event-connections-graph";

  const legendBar = document.createElement("div");
  legendBar.className = "mp-player-legend-bar";

  const legendLabel = document.createElement("span");
  legendLabel.className = "mp-player-legend-label";
  legendLabel.textContent = "Player colors";

  const legend = document.createElement("div");
  legend.className = "mp-unified-player-legend";

  alternatives.forEach(alternative => {
    const edges = comparisonEdges(alternative.edges, alternative.id);
    if (!edges.length) return;

    const playerName = alternative.label.replace(/\s+submission$/i, "");
    const item = document.createElement("span");
    item.className = "mp-unified-player-legend-item";
    item.innerHTML = `
      <i style="--player-color:${comparisonAlternativeColor(alternative)}"></i>
      <strong>${escapeHtml(playerName)}</strong>
      <small>${edges.length} ${edges.length === 1 ? "connection" : "connections"}</small>
    `;
    legend.append(item);
  });

  legendBar.append(legendLabel, legend);

  const graph = createPlayerConnectionsSvg(alternatives);
  const zoomViewport = createGraphZoomViewport(graph.svg, graph.layout);

  container.append(legendBar, zoomViewport);
  return container;
}
  function createEventConnectionsSvg(alternatives, selectedEvent) {
  const width = 1000;
  const height = Math.max(420, alternatives.reduce((count, alternative) => count + alternative.edges.length, 0) * 130 + 160);

  const svg = createSvgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": `Connections for ${selectedEvent?.trigger || "selected event"}`
  });

  const scene = selectedEvent ? sceneForSubmittedEvent(selectedEvent) : null;
  const imageSrc = scene?.image_data_url || scene?.image_url || "";
  const eventLabel = selectedEvent?.trigger || selectedEvent?.sceneLabel || "Event";
  const eventNumber = Number(selectedEvent?.order || 0) + 1;

  const defs = createSvgElement("defs");
  alternatives.forEach((alternative, index) => {
    appendSvgArrowMarker(
      defs,
      `event-player-${index}`,
      comparisonAlternativeColor(alternative)
    );
  });
  svg.append(defs);

  const eventX = 250;
  const eventY = height / 2;
  const eventWidth = 260;
  const eventHeight = imageSrc ? 190 : 120;

  const eventGroup = createSvgElement("g", {
    class: "mp-unified-player-node mp-event-image-node",
    transform: `translate(${eventX} ${eventY})`
  });

  eventGroup.append(createSvgElement("rect", {
    x: -eventWidth / 2,
    y: -eventHeight / 2,
    width: eventWidth,
    height: eventHeight,
    rx: 12
  }));

  if (imageSrc) {
    eventGroup.append(createSvgElement("image", {
      class: "mp-event-node-image",
      x: -eventWidth / 2 + 10,
      y: -eventHeight / 2 + 10,
      width: eventWidth - 20,
      height: 105,
      href: imageSrc,
      preserveAspectRatio: "xMidYMid slice"
    }));
  }

  const eventTitle = createSvgElement("text", {
    class: "mp-unified-player-node-title",
    x: 0,
    y: imageSrc ? 52 : -5,
    "text-anchor": "middle"
  });
  eventTitle.textContent = eventLabel;

  const eventType = createSvgElement("text", {
    class: "mp-unified-player-node-type",
    x: 0,
    y: imageSrc ? 72 : 20,
    "text-anchor": "middle"
  });
  eventType.textContent = `EVENT ${eventNumber}`;

  eventGroup.append(eventTitle, eventType);
  svg.append(eventGroup);

  const connections = [];

  alternatives.forEach((alternative, playerIndex) => {
    alternative.edges.forEach(edge => {
      connections.push({
        edge,
        alternative,
        playerIndex
      });
    });
  });

  const targetX = 750;
  const spacing = height / (connections.length + 1);

  connections.forEach((connection, index) => {
    const { edge, alternative, playerIndex } = connection;
    const color = comparisonAlternativeColor(alternative);
    const targetY = spacing * (index + 1);
    const targetWidth = 260;
    const targetHeight = 100;

    const startX = eventX + eventWidth / 2;
    const endX = targetX - targetWidth / 2;

    const path = createSvgElement("path", {
      class: "mp-unified-player-edge",
      d: `M ${startX} ${eventY} C ${startX + 100} ${eventY}, ${endX - 100} ${targetY}, ${endX} ${targetY}`,
      "marker-end": `url(#event-player-${playerIndex})`,
      style: `stroke:${color};`
    });

    svg.append(path);

    const edgeLabel = createSvgElement("text", {
      class: "mp-unified-player-edge-label",
      x: (startX + endX) / 2,
      y: (eventY + targetY) / 2 - 8,
      "text-anchor": "middle",
      style: `fill:${color};`
    });
    edgeLabel.textContent = edge.label || "relates to";
    svg.append(edgeLabel);

    const targetGroup = createSvgElement("g", {
      class: "mp-unified-player-node",
      transform: `translate(${targetX} ${targetY})`
    });

    targetGroup.append(createSvgElement("rect", {
      x: -targetWidth / 2,
      y: -targetHeight / 2,
      width: targetWidth,
      height: targetHeight,
      rx: 10
    }));

    const targetTitle = createSvgElement("text", {
      class: "mp-unified-player-node-title",
      x: 0,
      y: -3,
      "text-anchor": "middle"
    });

    targetTitle.textContent = edge.target;

    const targetType = createSvgElement("text", {
      class: "mp-unified-player-node-type",
      x: 0,
      y: 21,
      "text-anchor": "middle"
    });
    targetType.textContent = "STORY ELEMENT";

    targetGroup.append(targetTitle, targetType);
    svg.append(targetGroup);
  });

  return svg;
}

  function createPlayerProposalGraph(alternative, edges) {
    const card = document.createElement("section");
    card.className = "mp-player-proposal-graph";
    card.style.setProperty("--player-color", comparisonAlternativeColor(alternative));

    const header = document.createElement("div");
    header.className = "mp-player-proposal-graph-header";
    header.innerHTML = `<span><i></i><strong>${escapeHtml(alternative.label)}</strong></span><small>${edges.length} connection${edges.length === 1 ? "" : "s"}</small>`;

    const graph = document.createElement("div");
    graph.className = "mp-player-proposal-graph-body";

    edges.forEach(edge => {
      const row = document.createElement("div");
      row.className = "mp-player-connection-row";

      const source = createPlayerGraphNode(edge.source);
      const relationship = document.createElement("div");
      relationship.className = "mp-player-relationship";
      relationship.innerHTML = `<span>${escapeHtml(edge.label || "relates to")}</span><div class="mp-player-edge-line"></div>`;

      const target = createPlayerGraphNode(edge.target);
      row.append(source, relationship, target);
      graph.append(row);
    });

    card.append(header, graph);
    return card;
  }
  function createGraphLensEventCard(event, fallbackLabel) {
  const scene = sceneForSubmittedEvent(event);
  const card = document.createElement("article");
  card.className = "mp-graph-original-event-card";

  const art = document.createElement("div");
  art.className = "puzzle-event-art mp-graph-original-event-art";

  if (scene?.image_url || scene?.image_data_url) {
    const img = document.createElement("img");
    img.src = scene.image_url || scene.image_data_url;
    img.alt = scene.title || "Event scene";
    art.append(img);
  }


  const body = document.createElement("div");
  body.className = "mp-graph-original-event-body";

  const heading = document.createElement("div");
  heading.className = "mp-graph-original-event-heading";
  const sceneNumber = String(event?.sceneLabel || "").match(/\d+/)?.[0];
  const eventNumber = String(event?.id || "").match(/\d+$/)?.[0];

  heading.textContent = `SCENE ${sceneNumber || "—"} / EVENT ${eventNumber || "—"}`;

  const role = document.createElement("span");
  role.className = "argument-node-role";
  role.textContent = "ACTION";

  const title = document.createElement("strong");
  title.textContent = event?.trigger || nodeLabel(fallbackLabel);

  body.append(heading, role, title);
  card.append(art, body);
  return card;
}
function createGraphZoomViewport(graph, layout) {
  const wrapper = document.createElement("div");
  wrapper.className = "mp-graph-zoom-wrapper";

  const toolbar = document.createElement("div");
  toolbar.className = "mp-graph-zoom-toolbar";

  const viewport = document.createElement("div");
  viewport.className = "mp-graph-zoom-viewport";

  const stage = document.createElement("div");
  stage.className = "mp-graph-zoom-stage";

  const content = document.createElement("div");
  content.className = "mp-graph-zoom-content";
  content.append(graph);

  let scale = 1;

  const zoomOut = document.createElement("button");
  zoomOut.type = "button";
  zoomOut.className = "mp-graph-zoom-button";
  zoomOut.textContent = "−";
  zoomOut.title = "Zoom out";

  const slider = document.createElement("input");
  slider.type = "range";
  slider.className = "mp-graph-zoom-slider";
  slider.min = "40";
  slider.max = "200";
  slider.step = "10";
  slider.value = "100";
  slider.setAttribute("aria-label", "Graph zoom");

  const zoomIn = document.createElement("button");
  zoomIn.type = "button";
  zoomIn.className = "mp-graph-zoom-button";
  zoomIn.textContent = "+";
  zoomIn.title = "Zoom in";

  const zoomLabel = document.createElement("span");
  zoomLabel.className = "mp-graph-zoom-label";

  function updateZoom(nextScale) {
    scale = Math.max(0.4, Math.min(2, nextScale));

    stage.style.width = `${layout.width * scale}px`;
    stage.style.height = `${layout.height * scale}px`;
    content.style.transform = `scale(${scale})`;

    slider.value = String(Math.round(scale * 100));
    zoomLabel.textContent = `${Math.round(scale * 100)}%`;
  }

  zoomOut.addEventListener("click", () => updateZoom(scale - 0.1));
  zoomIn.addEventListener("click", () => updateZoom(scale + 0.1));
  slider.addEventListener("input", () => updateZoom(Number(slider.value) / 100));

  viewport.addEventListener("wheel", event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    updateZoom(scale + (event.deltaY < 0 ? 0.1 : -0.1));
  }, {passive: false});

  toolbar.append(zoomOut, slider, zoomIn, zoomLabel);
  stage.append(content);
  viewport.append(stage);
  wrapper.append(toolbar, viewport);

  updateZoom(1);
  requestAnimationFrame(() => {
    viewport.scrollLeft = Math.max(
      0,
      (viewport.scrollWidth - viewport.clientWidth) / 2
    );
  });
    // Two-finger trackpad scrolling moves the graph.
  viewport.addEventListener("wheel", event => {
    if (event.ctrlKey || event.metaKey) return;

    event.preventDefault();
    viewport.scrollLeft += event.deltaX;
    viewport.scrollTop += event.deltaY;
  }, {passive: false});

  // Drag an empty area to pan the graph.
  let isPanning = false;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let startScrollTop = 0;

  viewport.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    if (event.target.closest("button, input, a")) return;

    isPanning = true;
    startX = event.clientX;
    startY = event.clientY;
    startScrollLeft = viewport.scrollLeft;
    startScrollTop = viewport.scrollTop;

    viewport.setPointerCapture(event.pointerId);
    viewport.style.cursor = "grabbing";
  });

  viewport.addEventListener("pointermove", event => {
    if (!isPanning) return;

    viewport.scrollLeft = startScrollLeft - (event.clientX - startX);
    viewport.scrollTop = startScrollTop - (event.clientY - startY);
  });

  function stopPanning() {
    isPanning = false;
    viewport.style.cursor = "grab";
  }

  viewport.addEventListener("pointerup", stopPanning);
  viewport.addEventListener("pointercancel", stopPanning);
  return wrapper;
}
function createPlayerConnectionsSvg(alternatives) {
  const players = alternatives.map((alternative, playerIndex) => ({
    alternative,
    playerIndex,
    color: comparisonAlternativeColor(alternative),
    edges: comparisonEdges(alternative.edges, alternative.id)
  }));
  const connections = players.flatMap(player =>
    player.edges.map(edge => ({...edge, player}))
  );
  const width = 1200;
  const rowHeight = 440;
  const groups = new Map();

  connections.forEach((connection, index) => {
    const event = findGraphConnectionEvent(connection);
    const eventId = String(connection.eventId || event?.id || connection.source?.id || `event-${index}`);
    if (!groups.has(eventId)) groups.set(eventId, {event, source: connection.source, connections: []});
    groups.get(eventId).connections.push(connection);
  });

  const eventGroups = Array.from(groups.values());
  const groupHeights = eventGroups.map(group => Math.max(rowHeight, group.connections.length * 155 + 150));
  const height = Math.max(560, groupHeights.reduce((sum, value) => sum + value, 0) + 220);

  const container = document.createElement("div");
  container.className = "mp-graph-combined-container";
  container.style.width = `${width}px`;
  container.style.height = `${height}px`;

  const svg = createSvgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": "Combined player proposal connections"
  });

  const defs = createSvgElement("defs");
  players.forEach(player =>
    appendSvgArrowMarker(defs, `player-edge-${player.playerIndex}`, player.color)
  );
  svg.append(defs);

  if (!connections.length) {
    const empty = createSvgElement("text", {
      x: width / 2,
      y: height / 2,
      "text-anchor": "middle",
      class: "mp-comparison-empty-text"
    });
    empty.textContent = "No player connections submitted yet";
    svg.append(empty);
    container.append(svg);
    return {svg: container, layout: {width, height}};
  }

  let offsetY = 180;

  eventGroups.forEach((group, groupIndex) => {
    const groupHeight = groupHeights[groupIndex];
    const eventX = 280;
    const eventY = offsetY + groupHeight / 2;
    const targetX = 920;

    group.connections.forEach((connection, index) => {
      const targetY = offsetY + 90 + index * 155;
      const sourceY = eventY + (targetY - eventY) * 0.15;

      const path = createSvgElement("path", {
        d: `M 420 ${sourceY} C 590 ${sourceY}, 610 ${targetY}, 780 ${targetY}`,
        class: "mp-unified-player-edge",
        "marker-end": `url(#player-edge-${connection.player.playerIndex})`,
        style: `stroke:${connection.player.color}`
      });

      const pathTitle = createSvgElement("title");
      pathTitle.textContent = `${connection.player.alternative.label}: ${connection.label}`;
      path.append(pathTitle);
      svg.append(path);

      const label = createSvgElement("text", {
        x: 605,
        y: (sourceY + targetY) / 2 - 15,
        "text-anchor": "middle",
        class: "mp-unified-player-edge-label",
        style: `fill:${connection.player.color}`
      });
      label.textContent = connection.label;
      svg.append(label);

      appendUnifiedPlayerNode(
        svg,
        connection.target,
        targetX,
        targetY,
        graphConnectionNodeRole(connection)
      );
    });

    if (group.event) {
      const card = createGraphLensEventCard(group.event, group.source);
      card.style.left = `${eventX - 140}px`;
      card.style.top = `${eventY - 170}px`;
      container.append(card);
    } else {
      appendUnifiedPlayerNode(svg, group.source, eventX, eventY);
    }

    offsetY += groupHeight;
  });

  container.prepend(svg);
  return {svg: container, layout: {width, height}};
}
  function findGraphConnectionEvent(connection) {
    const eventId = String(connection.eventId || "").trim();
    if (!eventId) return null;

    const puzzle = connection.player?.alternative?.proposal?.metadata?.puzzle;
    return (puzzle?.events || []).find(event =>
      String(event.id || "") === eventId
    ) || null;
  }
function appendGraphEventNode(svg, fallbackLabel, event, x, y) {
  if (!event) {
    appendUnifiedPlayerNode(svg, fallbackLabel, x, y);
    return;
  }

  const scene = sceneForSubmittedEvent(event);
  const imageSrc = scene?.image_url || scene?.image_data_url || "";
  const sentence = event.source_text || event.description || "";
  const width = 280;
  const height = 250;

  const group = createSvgElement("g", {
    class: "mp-unified-player-node mp-graph-event-node",
    transform: `translate(${x} ${y})`
  });

  group.append(createSvgElement("rect", {
    x: -width / 2, y: -height / 2, width, height, rx: 12
  }));

  if (imageSrc) {
    group.append(createSvgElement("image", {
      x: -width / 2 + 10,
      y: -height / 2 + 10,
      width: width - 20,
      height: 125,
      href: imageSrc,
      preserveAspectRatio: "xMidYMid slice"
    }));
  }

  const caption = createSvgElement("text", {
    x: 0, y: 25, "text-anchor": "middle",
    class: "mp-graph-event-caption"
  });
  caption.textContent = sentence.length > 43
    ? `${sentence.slice(0, 40)}...`
    : sentence;

  const role = createSvgElement("text", {
    x: -width / 2 + 15, y: 65,
    class: "mp-unified-player-node-type"
  });
  role.textContent = "ACTION";

  const title = createSvgElement("text", {
    x: -width / 2 + 15, y: 95,
    class: "mp-unified-player-node-title"
  });
  title.textContent = event.trigger || fallbackLabel;

  group.append(caption, role, title);
  svg.append(group);
}
  function graphConnectionNodeRole(connection) {
    const event = findGraphConnectionEvent(connection);
    const targetId = String(connection.target || "");
    const puzzle = connection.player?.alternative?.proposal?.metadata?.puzzle;
    const eventData = puzzle?.events?.find(item => item.id === event?.id);

    const slot = eventData?.slots?.find(item =>
      item.placedArgumentId === targetId ||
      item.placedValue === nodeLabel(targetId) ||
      item.placedArgumentId === connection.targetId
    );

    return String(
      slot?.placedRole ||
      slot?.role ||
      slot?.label ||
      connection.targetRole ||
      connection.role ||
      ""
    ).trim();
  }
  function appendUnifiedPlayerNode(svg, nodeId, x, y, roleLabel = "") {
    const event = comparisonEventForNode(nodeId);
    if (event) {
      appendGraphEventNode(svg, nodeId, event, x, y);
      return;
    }
    const width = 240;
    const height = 110;
    const group = createSvgElement("g", {
      class: "mp-unified-player-node mp-graph-target-node",
      transform: `translate(${x} ${y})`
    });
    group.append(createSvgElement("rect", {
      x: -width / 2, y: -height / 2, width, height, rx: 10
    }));
    const role = createSvgElement("text", {
      x: -width / 2 + 16, y: -18,
      class: "mp-unified-player-node-type"
    });
    role.textContent = String(roleLabel || "").toUpperCase();
    const title = createSvgElement("text", {
      x: -width / 2 + 16, y: 12,
      class: "mp-unified-player-node-title"
    });
    title.textContent = nodeLabel(nodeId);
    group.append(role, title);
    svg.append(group);
  }

  function createCombinedComparisonSvg(left, right, analysis) {
    const layout = analysis.layout;
    const svg = createSvgElement("svg", {
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: "img",
      "aria-label": `${left.label} and ${right.label} combined graph`,
    });
    const markerBase = `comparison-combined-${String(left.id)}-${String(right.id)}`.replace(/[^a-zA-Z0-9_-]/g, "-");
    const colors = {
      left: comparisonAlternativeColor(left),
      right: comparisonAlternativeColor(right),
    };
    const defs = createSvgElement("defs");
    appendSvgArrowMarker(defs, `${markerBase}-left`, colors.left);
    appendSvgArrowMarker(defs, `${markerBase}-right`, colors.right);
    svg.append(defs);

    const entries = [
      ...analysis.left.edges.map((item) => ({ ...item, owner: "left" })),
      ...analysis.right.edges.map((item) => ({ ...item, owner: "right" })),
    ];
    const edgeGroups = new Map();
    entries.forEach((entry) => {
      const key = comparisonEdgeKey(entry.edge);
      if (!edgeGroups.has(key)) edgeGroups.set(key, []);
      edgeGroups.get(key).push(entry);
    });

    const edgeLayer = createSvgElement("g", { class: "mp-comparison-edge-layer" });
    edgeGroups.forEach((group) => {
      group.forEach((entry, laneIndex) => {
        const source = layout.positions.get(entry.edge.source);
        const target = layout.positions.get(entry.edge.target);
        if (!source || !target) return;
        const visualClass = comparisonVisualClass(entry.status);
        const edgeGeometry = comparisonEdgeGeometry(source, target, layout, laneIndex, group.length);
        const path = createSvgElement("path", {
          class: `mp-comparison-edge ${visualClass} ${entry.status}`,
          d: edgeGeometry.path,
          "marker-end": `url(#${markerBase}-${entry.owner})`,
          style: `stroke: ${colors[entry.owner]};`,
        });
        edgeLayer.append(path);

        const label = createSvgElement("text", {
          class: `mp-comparison-edge-label ${visualClass}`,
          x: edgeGeometry.label.x,
          y: edgeGeometry.label.y + (laneIndex - (group.length - 1) / 2) * 12,
        });
        label.textContent = entry.edge.label;
        edgeLayer.append(label);
      });
    });
    svg.append(edgeLayer);

    const nodeLayer = createSvgElement("g", { class: "mp-comparison-node-layer" });
    const leftNodeIds = new Set(analysis.left.edges.flatMap((item) => [item.edge.source, item.edge.target]));
    const rightNodeIds = new Set(analysis.right.edges.flatMap((item) => [item.edge.source, item.edge.target]));
    layout.nodeIds.forEach((nodeId) => {
      const position = layout.positions.get(nodeId);
      if (!position) return;
      const node = (state.game?.nodes || []).find((candidate) => candidate.id === nodeId);
      const status = leftNodeIds.has(nodeId) && rightNodeIds.has(nodeId) ? "same" : "unique";
      const group = createSvgElement("g", {
        class: `mp-comparison-node ${status}`,
        transform: `translate(${position.x} ${position.y})`,
      });
      group.append(createSvgElement("rect", {
        x: -layout.nodeWidth / 2,
        y: -layout.nodeHeight / 2,
        width: layout.nodeWidth,
        height: layout.nodeHeight,
        rx: 8,
      }));

      const event = comparisonEventForNode(nodeId);
      const scene = event ? sceneForSubmittedEvent(event) : null;
      const imageSrc = event && (nodeId === event.id || node?.type === "action")
        ? scene?.image_data_url || scene?.image_url || ""
        : "";
      if (imageSrc) {
        group.append(createSvgElement("image", {
          class: "mp-comparison-node-image",
          x: -layout.nodeWidth / 2 + 8,
          y: -layout.nodeHeight / 2 + 8,
          width: layout.nodeWidth - 16,
          height: 58,
          href: imageSrc,
          preserveAspectRatio: "xMidYMid slice",
        }));
      }
      appendSvgLabel(group, nodeLabel(nodeId), 0, imageSrc ? 42 : -5, {
        className: "mp-comparison-node-label",
        maxChars: 14,
        maxLines: 2,
      });
      const type = createSvgElement("text", {
        class: "mp-comparison-node-type",
        x: 0,
        y: imageSrc ? 57 : 20,
        "text-anchor": "middle",
      });
      type.textContent = node?.type || "node";
      group.append(type);
      nodeLayer.append(group);
    });
    svg.append(nodeLayer);
    return svg;
  }

  function createSourceLens(left, right, analysis) {
    const lens = document.createElement("div");
    lens.className = "mp-evidence-lens";
    lens.append(
      createSourceSide("left", left, analysis.left),
      createSourceSide("right", right, analysis.right),
    );
    return lens;
  }

  function createSourceSide(side, alternative, sideAnalysis) {
    const article = document.createElement("article");
    article.className = `mp-lens-side mp-evidence-side ${side}`;
    const differentEdges = sideAnalysis.edges.filter((analysis) => analysis.status !== "same");
    const edgesToShow = differentEdges.length ? differentEdges : sideAnalysis.edges;
    article.innerHTML = `
      <div class="mp-comparison-side-heading">
        <div>
          <strong>${escapeHtml(alternative.label)}</strong>
          <span>${escapeHtml(differentEdges.length ? "Disputed source links" : "Model-source links")}</span>
        </div>
      </div>
    `;

    const list = document.createElement("div");
    list.className = "mp-evidence-list";
    if (!edgesToShow.length) {
      list.append(createLensEmptyState("No graph edges to link to source materials."));
    } else {
      edgesToShow.slice(0, 8).forEach((edgeAnalysis) => {
        list.append(createSourceItem(edgeAnalysis));
      });
      if (edgesToShow.length > 8) {
        list.append(createLensEmptyState(`${edgesToShow.length - 8} more edge${edgesToShow.length - 8 === 1 ? "" : "s"} not shown.`));
      }
    }
    article.append(list);
    return article;
  }

  function createSourceItem(edgeAnalysis) {
    const visualClass = comparisonVisualClass(edgeAnalysis.status);
    const item = document.createElement("section");
    item.className = `mp-evidence-item ${visualClass}`;
    const heading = document.createElement("div");
    heading.className = "mp-evidence-item-heading";
    heading.innerHTML = `
      <strong>${escapeHtml(edgeLabel(edgeAnalysis.edge))}</strong>
      <small>${escapeHtml(comparisonStatusLabel(edgeAnalysis.status))}</small>
    `;
    item.append(heading);

    const snippets = sourceLinksForEdge(edgeAnalysis.edge).slice(0, 3);
    if (!snippets.length) {
      item.append(createLensEmptyState("No matching source material found."));
      return item;
    }

    snippets.forEach((snippet) => {
      const block = document.createElement("blockquote");
      block.className = "mp-evidence-snippet";
      block.innerHTML = `
        <span>${escapeHtml(snippet.title)}</span>
        <p>${escapeHtml(snippet.text)}</p>
      `;
      item.append(block);
    });
    return item;
  }

  function sourceLinksForEdge(edge) {
    const keywords = comparisonEvidenceKeywords(edge);
    const eventIds = new Set([edge?.source, edge?.target].map(discussionEventIdForNode).filter(Boolean));
    return comparisonEvidenceSources()
      .map((source) => {
        const score = comparisonEvidenceScore(source, keywords, eventIds);
        return {
          ...source,
          score,
          text: comparisonSnippet(source.text, keywords),
        };
      })
      .filter((source) => source.score > 0 && source.text)
      .sort((left, right) => right.score - left.score || left.title.localeCompare(right.title));
  }

  function comparisonEvidenceKeywords(edge) {
    const values = [
      nodeLabel(edge?.source),
      nodeLabel(edge?.target),
      edge?.label,
    ];
    return [...new Set(values
      .flatMap((value) => String(value || "").split(/\s*,\s*|\s+and\s+/i))
      .map((value) => normalizeComparisonText(value))
      .filter((value) => value && value.length > 1))];
  }

  function comparisonEvidenceSources() {
    const sources = [];
    (state.game?.puzzleData?.events || []).forEach((event) => {
      const text = [
        event.source_text,
        event.paragraph,
        event.sentence,
        event.description,
        event.text,
        event.scene_text,
      ].filter(Boolean).join(" ");
      if (!text) return;
      sources.push({
        id: `event:${event.id || sources.length}`,
        eventId: event.id || "",
        title: event.id ? discussionEventLabel(event.id) : event.trigger || "Event source",
        text,
      });
    });
    (state.game?.sourceTexts || []).forEach((sourceText) => {
      sources.push({
        id: `source:${sourceText.id}`,
        eventId: "",
        title: sourceText.title || "Source text",
        text: sourceText.body || "",
      });
    });
    (state.game?.puzzleData?.scenes || []).forEach((scene, index) => {
      const text = [
        scene.text,
        scene.description,
        scene.caption,
        scene.image_prompt,
      ].filter(Boolean).join(" ");
      if (!text) return;
      sources.push({
        id: `scene:${scene.id || index}`,
        eventId: scene.event_id || scene.eventId || "",
        title: scene.title || `Figure ${index + 1}`,
        text,
      });
    });
    if (state.game?.puzzleData?.story) {
      sources.push({
        id: "story",
        eventId: "",
        title: state.game.puzzleData.title || "Source story",
        text: state.game.puzzleData.story,
      });
    }
    return sources;
  }

  function comparisonEvidenceScore(source, keywords, eventIds) {
    const text = normalizeComparisonText(`${source.title || ""} ${source.text || ""}`);
    let score = source.eventId && eventIds.has(source.eventId) ? 5 : 0;
    keywords.forEach((keyword) => {
      if (!keyword) return;
      if (text.includes(keyword)) score += keyword.includes(" ") ? 2 : 1;
    });
    return score;
  }

  function comparisonSnippet(value, keywords, maxLength = 220) {
    const text = String(value || "").replace(/\s+/g, " ").trim();
    if (text.length <= maxLength) return text;
    const lower = text.toLowerCase();
    const matchIndexes = keywords
      .map((keyword) => lower.indexOf(keyword))
      .filter((index) => index >= 0);
    const matchIndex = matchIndexes.length ? Math.min(...matchIndexes) : 0;
    const start = Math.max(0, matchIndex - 70);
    const end = Math.min(text.length, start + maxLength);
    return `${start > 0 ? "... " : ""}${text.slice(start, end).trim()}${end < text.length ? " ..." : ""}`;
  }

  function createPredictionLens(left, right, analysis) {
    const candidates = comparisonScenarioNodeIds(analysis);
    syncComparisonScenarioNode(candidates);
    const scenarioNodeId = state.comparisonScenarioNodeId || candidates[0]?.id || "";
    const predictions = compareAlternativePredictions(left, right, scenarioNodeId);

    const lens = document.createElement("div");
    lens.className = "mp-prediction-lens";
    lens.append(
      createPredictionControls(candidates, scenarioNodeId),
      createPredictionSide("left", left, predictions.left),
      createPredictionSide("right", right, predictions.right),
    );
    return lens;
  }

  function comparisonScenarioNodeIds(analysis) {
    const changed = [];
    [analysis.left.nodeStatuses, analysis.right.nodeStatuses].forEach((statuses) => {
      statuses.forEach((status, nodeId) => {
        if (status !== "same" && !changed.includes(nodeId)) changed.push(nodeId);
      });
    });
    const all = analysis.layout.nodeIds.length
      ? analysis.layout.nodeIds
      : (state.game?.nodes || []).map((node) => node.id);
    return [...new Set([...changed, ...all])]
      .map((id) => ({ id, label: nodeLabel(id) }))
      .filter((node) => node.id);
  }

  function syncComparisonScenarioNode(candidates) {
    if (candidates.some((candidate) => candidate.id === state.comparisonScenarioNodeId)) return;
    state.comparisonScenarioNodeId = candidates[0]?.id || "";
  }

  function createPredictionControls(candidates, selectedId) {
    const controls = document.createElement("div");
    controls.className = "mp-prediction-controls";
    const label = document.createElement("label");
    label.className = "mp-comparison-base-select";
    const span = document.createElement("span");
    span.textContent = "Scenario";
    const select = document.createElement("select");
    select.value = selectedId;
    select.innerHTML = candidates.map((node) => `
      <option value="${escapeHtml(node.id)}" ${node.id === selectedId ? "selected" : ""}>
        If ${escapeHtml(node.label)} changes
      </option>
    `).join("");
    select.addEventListener("change", () => {
      state.comparisonScenarioNodeId = select.value;
      renderComparisonView(state.game?.proposals || []);
    });
    label.append(span, select);
    controls.append(label);
    return controls;
  }

  function compareAlternativePredictions(leftAlternative, rightAlternative, scenarioNodeId) {
    const leftItems = predictionItemsForAlternative(leftAlternative, scenarioNodeId);
    const rightItems = predictionItemsForAlternative(rightAlternative, scenarioNodeId);
    const leftKeys = new Set(leftItems.map((item) => item.key));
    const rightKeys = new Set(rightItems.map((item) => item.key));
    return {
      left: leftItems.map((item) => ({ ...item, status: rightKeys.has(item.key) ? "same" : "unique" })),
      right: rightItems.map((item) => ({ ...item, status: leftKeys.has(item.key) ? "same" : "unique" })),
    };
  }

  function predictionItemsForAlternative(alternative, scenarioNodeId) {
    if (!scenarioNodeId) return [];
    const edges = comparisonEdges(alternative.edges, alternative.id)
      .slice()
      .sort((left, right) => edgeLabel(left).localeCompare(edgeLabel(right)));
    const outgoing = new Map();
    edges.forEach((edge) => {
      if (!outgoing.has(edge.source)) outgoing.set(edge.source, []);
      outgoing.get(edge.source).push(edge);
    });

    const queue = [{ nodeId: scenarioNodeId, path: [] }];
    const expanded = new Set([scenarioNodeId]);
    const seenKeys = new Set();
    const items = [];
    while (queue.length && items.length < 16) {
      const current = queue.shift();
      (outgoing.get(current.nodeId) || []).forEach((edge) => {
        const path = [...current.path, edge];
        const key = path.map(comparisonEdgeKey).join(">");
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        items.push({
          key,
          depth: path.length,
          target: edge.target,
          text: predictionText(scenarioNodeId, path),
        });
        if (path.length < PREDICTION_MAX_DEPTH && !expanded.has(edge.target)) {
          expanded.add(edge.target);
          queue.push({ nodeId: edge.target, path });
        }
      });
    }
    return items;
  }

  function predictionText(startNodeId, path) {
    const last = path[path.length - 1];
    if (path.length === 1) {
      return `${nodeLabel(startNodeId)} may ${last.label} ${nodeLabel(last.target)}.`;
    }
    const route = path.map((edge) => `${nodeLabel(edge.source)} ${edge.label} ${nodeLabel(edge.target)}`).join(" -> ");
    return `${nodeLabel(startNodeId)} may reach ${nodeLabel(last.target)} through ${route}.`;
  }

  function createPredictionSide(side, alternative, predictions) {
    const article = document.createElement("article");
    article.className = `mp-lens-side mp-prediction-side ${side}`;
    article.innerHTML = `
      <div class="mp-comparison-side-heading">
        <div>
          <strong>${escapeHtml(alternative.label)}</strong>
          <span>${escapeHtml(`${predictions.length} prediction${predictions.length === 1 ? "" : "s"}`)}</span>
        </div>
      </div>
    `;
    const list = document.createElement("div");
    list.className = "mp-prediction-list";
    if (!predictions.length) {
      list.append(createLensEmptyState("No directed predictions start from this node."));
    } else {
      predictions.forEach((prediction) => {
        const row = document.createElement("div");
        row.className = `mp-prediction-row ${comparisonVisualClass(prediction.status)}`;
        row.innerHTML = `
          <span>${escapeHtml(prediction.text)}</span>
          <small>${escapeHtml(prediction.status === "same" ? "Shared prediction" : "Only here")}</small>
        `;
        list.append(row);
      });
    }
    article.append(list);
    return article;
  }

  function createContextLens(left, right) {
    const analysis = analyzeContextAlternatives(left, right);
    const lens = document.createElement("div");
    lens.className = "mp-context-lens";
    const graphLens = document.createElement("div");
    graphLens.className = "mp-graphical-lens";
    graphLens.append(
      createComparisonSide("left", { ...left, meta: `${left.meta} · with context` }, analysis.left, analysis.layout),
      createComparisonSide("right", { ...right, meta: `${right.meta} · with context` }, analysis.right, analysis.layout),
    );
    lens.append(graphLens);
    return lens;
  }

  function analyzeContextAlternatives(leftAlternative, rightAlternative) {
    const fragmentAnalysis = analyzeGraphAlternatives(leftAlternative, rightAlternative);
    const contextEdges = comparisonEdges(state.game?.sharedEdges || [], "context");
    const leftFragmentEdges = comparisonEdges(leftAlternative.edges, leftAlternative.id);
    const rightFragmentEdges = comparisonEdges(rightAlternative.edges, rightAlternative.id);
    const leftEdgeAnalyses = contextEdgeAnalyses(leftFragmentEdges, fragmentAnalysis.left.edges, contextEdges);
    const rightEdgeAnalyses = contextEdgeAnalyses(rightFragmentEdges, fragmentAnalysis.right.edges, contextEdges);
    const nodeIds = comparisonNodeIds(
      leftEdgeAnalyses.map((analysis) => analysis.edge),
      rightEdgeAnalyses.map((analysis) => analysis.edge),
    );
    return {
      layout: comparisonGraphLayout(nodeIds),
      left: {
        edges: leftEdgeAnalyses,
        nodeStatuses: comparisonContextNodeStatuses(nodeIds, leftEdgeAnalyses, fragmentAnalysis.left.nodeStatuses),
      },
      right: {
        edges: rightEdgeAnalyses,
        nodeStatuses: comparisonContextNodeStatuses(nodeIds, rightEdgeAnalyses, fragmentAnalysis.right.nodeStatuses),
      },
    };
  }

  function contextEdgeAnalyses(fragmentEdges, fragmentAnalyses, contextEdges) {
    const fragmentKeys = new Set(fragmentEdges.map(comparisonEdgeKey));
    const fragmentStatusByKey = new Map(fragmentAnalyses.map((analysis) => [comparisonEdgeKey(analysis.edge), analysis.status]));
    const seenContextKeys = new Set();
    const contextual = contextEdges
      .filter((edge) => {
        const key = comparisonEdgeKey(edge);
        if (fragmentKeys.has(key) || seenContextKeys.has(key)) return false;
        seenContextKeys.add(key);
        return true;
      })
      .map((edge) => ({ edge, status: "context" }));
    return [
      ...contextual,
      ...fragmentEdges.map((edge) => ({
        edge,
        status: fragmentStatusByKey.get(comparisonEdgeKey(edge)) || "unique",
      })),
    ];
  }

  function comparisonContextNodeStatuses(nodeIds, edgeAnalyses, fragmentNodeStatuses) {
    const displayNodeIds = new Set(comparisonNodeIds(edgeAnalyses.map((analysis) => analysis.edge), []));
    const statuses = new Map();
    nodeIds.forEach((nodeId) => {
      if (!displayNodeIds.has(nodeId)) {
        statuses.set(nodeId, "ghost");
        return;
      }
      const fragmentStatus = fragmentNodeStatuses.get(nodeId);
      statuses.set(nodeId, fragmentStatus && fragmentStatus !== "ghost" ? fragmentStatus : "context");
    });
    return statuses;
  }

  function createLensEmptyState(text) {
    const empty = document.createElement("p");
    empty.className = "mp-lens-empty";
    empty.textContent = text;
    return empty;
  }

  function comparisonStat(label, value) {
    return `<span class="mp-comparison-stat"><strong>${escapeHtml(value)}</strong>${escapeHtml(label)}</span>`;
  }
  function allSubmissionStat(label, value, description) {
    return `
      <div class="mp-all-submissions-stat" title="${escapeHtml(description)}">
        <strong>${value}</strong>
        <span>${escapeHtml(label)}</span>
        <span class="mp-all-submissions-stat-info"
              aria-label="${escapeHtml(description)}">ⓘ</span>
      </div>
    `;
  }

  function analyzeGraphAlternatives(leftAlternative, rightAlternative) {
    const leftEdges = comparisonEdges(leftAlternative.edges, leftAlternative.id);
    const rightEdges = comparisonEdges(rightAlternative.edges, rightAlternative.id);
    const leftEdgeAnalyses = leftEdges.map((edge) => ({
      edge,
      status: comparisonEdgeStatus(edge, rightEdges),
    }));
    const rightEdgeAnalyses = rightEdges.map((edge) => ({
      edge,
      status: comparisonEdgeStatus(edge, leftEdges),
    }));
    const nodeIds = comparisonNodeIds(leftEdges, rightEdges);
    const changedNodeIds = new Set();
    [...leftEdgeAnalyses, ...rightEdgeAnalyses]
      .filter((analysis) => analysis.status !== "same")
      .forEach((analysis) => {
        changedNodeIds.add(analysis.edge.source);
        changedNodeIds.add(analysis.edge.target);
      });

    return {
      sameEdgeCount: leftEdgeAnalyses.filter((analysis) => analysis.status === "same").length,
      leftDifferentEdgeCount: leftEdgeAnalyses.filter((analysis) => analysis.status !== "same").length,
      rightDifferentEdgeCount: rightEdgeAnalyses.filter((analysis) => analysis.status !== "same").length,
      differentNodeCount: [...changedNodeIds].length,
      layout: comparisonGraphLayout(nodeIds),
      left: {
        edges: leftEdgeAnalyses,
        nodeStatuses: comparisonNodeStatuses(nodeIds, leftEdges, rightEdges, changedNodeIds),
      },
      right: {
        edges: rightEdgeAnalyses,
        nodeStatuses: comparisonNodeStatuses(nodeIds, rightEdges, leftEdges, changedNodeIds),
      },
    };
  }

  function comparisonEdgeStatus(edge, otherEdges = []) {
    if (otherEdges.some((candidate) => comparisonEdgeKey(candidate) === comparisonEdgeKey(edge))) return "same";
    if (otherEdges.some((candidate) => comparisonDirectionKey(candidate) === comparisonDirectionKey(edge))) return "label-different";
    if (otherEdges.some((candidate) => comparisonReverseDirectionKey(candidate) === comparisonDirectionKey(edge))) {
      const sameLabel = otherEdges.some((candidate) => (
        comparisonReverseDirectionKey(candidate) === comparisonDirectionKey(edge)
        && normalizeComparisonText(candidate.label) === normalizeComparisonText(edge.label)
      ));
      return sameLabel ? "direction-different" : "structure-different";
    }
    return "unique";
  }

  function normalizeComparisonText(value) {
    return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function comparisonEdgeKey(edge) {
    return [edge.source, edge.target, edge.label].map(normalizeComparisonText).join("|");
  }

  function comparisonDirectionKey(edge) {
    return [edge.source, edge.target].map(normalizeComparisonText).join("|");
  }

  function comparisonReverseDirectionKey(edge) {
    return [edge.target, edge.source].map(normalizeComparisonText).join("|");
  }

  function comparisonNodeIds(leftEdges = [], rightEdges = []) {
    const ids = new Set();
    [...leftEdges, ...rightEdges].forEach((edge) => {
      ids.add(edge.source);
      ids.add(edge.target);
    });
    return [...ids].sort(compareComparisonNodes);
  }

  function compareComparisonNodes(leftId, rightId) {
    const left = comparisonNodeSortKey(leftId);
    const right = comparisonNodeSortKey(rightId);
    for (let index = 0; index < left.length; index += 1) {
      if (left[index] < right[index]) return -1;
      if (left[index] > right[index]) return 1;
    }
    return 0;
  }

  function comparisonNodeSortKey(nodeId) {
    const node = (state.game?.nodes || []).find((candidate) => candidate.id === nodeId);
    const eventId = discussionEventIdForNode(nodeId);
    const event = (state.game?.puzzleData?.events || []).find((candidate) => candidate.id === eventId);
    const roleOrder = {
      action: 0,
      agent: 1,
      location: 2,
      patient: 3,
      time: 4,
    };
    return [
      Number.isFinite(Number(event?.order)) ? Number(event.order) : 9999,
      eventId,
      roleOrder[node?.type] ?? roleOrder[String(nodeId).split(":").pop()] ?? 50,
      normalizeComparisonText(node?.label || nodeId),
    ];
  }

  function comparisonNodeStatuses(nodeIds, ownEdges, otherEdges, changedNodeIds) {
    const ownNodeIds = new Set(comparisonNodeIds(ownEdges, []));
    const otherNodeIds = new Set(comparisonNodeIds(otherEdges, []));
    const statuses = new Map();
    nodeIds.forEach((nodeId) => {
      if (!ownNodeIds.has(nodeId)) {
        statuses.set(nodeId, "ghost");
      } else if (!otherNodeIds.has(nodeId)) {
        statuses.set(nodeId, "unique");
      } else if (changedNodeIds.has(nodeId)) {
        statuses.set(nodeId, "changed");
      } else {
        statuses.set(nodeId, "same");
      }
    });
    return statuses;
  }

  function comparisonGraphLayout(nodeIds) {
    const width = 1040;
    const nodeWidth = 184;
    const nodeHeight = 128;
    const top = 100;
    const rowHeight = 238;
    const eventRows = new Map();
    const eventIds = [...new Set(nodeIds.map(discussionEventIdForNode))];
    eventIds.forEach((eventId, index) => eventRows.set(eventId, index));
    const positions = new Map();
    nodeIds.forEach((nodeId, index) => {
      const node = (state.game?.nodes || []).find((candidate) => candidate.id === nodeId);
      const eventId = discussionEventIdForNode(nodeId);
      const role = nodeId === eventId ? "action" : String(node?.type || "").toLowerCase();
      const row = eventRows.has(eventId) ? eventRows.get(eventId) : Math.floor(index / 3);
      const lane = {
        agent: { x: 150, y: -54 },
        patient: { x: 150, y: 54 },
        location: { x: 890, y: -54 },
        time: { x: 890, y: 54 },
        action: { x: 520, y: 0 },
      }[role] || { x: 520, y: (index % 2 ? 54 : -54) };
      positions.set(nodeId, {
        x: lane.x,
        y: top + row * rowHeight + lane.y,
      });
    });
    const rows = Math.max(eventRows.size, Math.ceil(nodeIds.length / 3));
    return {
      width,
      height: Math.max(360, top + rows * rowHeight + 92),
      nodeIds,
      positions,
      nodeWidth,
      nodeHeight,
    };
  }

  function createComparisonSide(side, alternative, sideAnalysis, layout) {
    const article = document.createElement("article");
    article.className = `mp-comparison-side ${side}`;

    const heading = document.createElement("div");
    heading.className = "mp-comparison-side-heading";
    heading.innerHTML = `
      <div>
        <strong>${escapeHtml(alternative.label)}</strong>
        <span>${escapeHtml(alternative.meta)}</span>
      </div>
    `;

    const graphWrapper = document.createElement("div");
    graphWrapper.className = "mp-comparison-graph";
    graphWrapper.append(createComparisonSvg(alternative, sideAnalysis, layout, side));

    const changedEdges = sideAnalysis.edges.filter((analysis) => !["same", "context"].includes(analysis.status));
    const diffList = document.createElement("div");
    diffList.className = "mp-comparison-edge-list";
    if (changedEdges.length) {
      changedEdges.slice(0, 6).forEach((analysis) => {
        const row = document.createElement("div");
        const visualClass = comparisonVisualClass(analysis.status);
        row.className = `mp-comparison-edge-row ${visualClass}`;
        row.innerHTML = `
          <i></i>
          <span>${escapeHtml(edgeLabel(analysis.edge))}</span>
          <small>${escapeHtml(comparisonStatusLabel(analysis.status))}</small>
        `;
        diffList.append(row);
      });
      if (changedEdges.length > 6) {
        const more = document.createElement("p");
        more.textContent = `${changedEdges.length - 6} more edge difference${changedEdges.length - 6 === 1 ? "" : "s"}.`;
        diffList.append(more);
      }
    } else {
      const empty = document.createElement("p");
      empty.textContent = "No edge differences on this side.";
      diffList.append(empty);
    }

    article.append(heading, graphWrapper, diffList);
    return article;
  }

  function createComparisonSvg(alternative, sideAnalysis, layout, side) {
    const svg = createSvgElement("svg", {
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: "img",
      "aria-label": `${alternative.label} graph fragment`,
    });
    const markerBase = `comparison-${side}-${String(alternative.id).replace(/[^a-zA-Z0-9_-]/g, "-")}`;
    const arrowColor = comparisonAlternativeColor(alternative);
    const defs = createSvgElement("defs");
    appendSvgArrowMarker(defs, `${markerBase}-player`, arrowColor);
    svg.append(defs);

    if (!layout.nodeIds.length) {
      const empty = createSvgElement("text", {
        class: "mp-comparison-empty-text",
        x: layout.width / 2,
        y: layout.height / 2,
        "text-anchor": "middle",
      });
      empty.textContent = "No graph edges";
      svg.append(empty);
      return svg;
    }

    const edgeLayer = createSvgElement("g", { class: "mp-comparison-edge-layer" });
    sideAnalysis.edges.forEach((analysis) => {
      const source = layout.positions.get(analysis.edge.source);
      const target = layout.positions.get(analysis.edge.target);
      if (!source || !target) return;
      const visualClass = comparisonVisualClass(analysis.status);
      const edgeGeometry = comparisonEdgeGeometry(source, target, layout);
      const path = createSvgElement("path", {
        class: `mp-comparison-edge ${visualClass} ${analysis.status}`,
        d: edgeGeometry.path,
        "marker-end": `url(#${markerBase}-player)`,
        style: `stroke: ${arrowColor};`,
      });
      edgeLayer.append(path);

      const label = createSvgElement("text", {
        class: `mp-comparison-edge-label ${visualClass}`,
        x: edgeGeometry.label.x,
        y: edgeGeometry.label.y,
      });
      label.textContent = analysis.edge.label;
      edgeLayer.append(label);
    });
    svg.append(edgeLayer);

    const nodeLayer = createSvgElement("g", { class: "mp-comparison-node-layer" });
    layout.nodeIds.forEach((nodeId) => {
      const position = layout.positions.get(nodeId);
      if (!position) return;
      const status = sideAnalysis.nodeStatuses.get(nodeId) || "ghost";
      const node = (state.game?.nodes || []).find((candidate) => candidate.id === nodeId);
      const group = createSvgElement("g", {
        class: `mp-comparison-node ${status}`,
        transform: `translate(${position.x} ${position.y})`,
      });
      group.append(createSvgElement("rect", {
        x: -layout.nodeWidth / 2,
        y: -layout.nodeHeight / 2,
        width: layout.nodeWidth,
        height: layout.nodeHeight,
        rx: 8,
      }));
      const event = comparisonEventForNode(nodeId);
      const scene = event ? sceneForSubmittedEvent(event) : null;
      const imageSrc = event && (nodeId === event.id || node?.type === "action")
        ? scene?.image_data_url || scene?.image_url || ""
        : "";
      if (imageSrc) {
        group.append(createSvgElement("image", {
          class: "mp-comparison-node-image",
          x: -layout.nodeWidth / 2 + 8,
          y: -layout.nodeHeight / 2 + 8,
          width: layout.nodeWidth - 16,
          height: 58,
          href: imageSrc,
          preserveAspectRatio: "xMidYMid slice",
        }));
      }
      appendSvgLabel(group, nodeLabel(nodeId), 0, imageSrc ? 42 : -5, {
        className: "mp-comparison-node-label",
        maxChars: 14,
        maxLines: 2,
      });
      const type = createSvgElement("text", {
        class: "mp-comparison-node-type",
        x: 0,
        y: imageSrc ? 57 : 20,
        "text-anchor": "middle",
      });
      type.textContent = status === "ghost" ? "absent" : node?.type || "node";
      group.append(type);
      nodeLayer.append(group);
    });
    svg.append(nodeLayer);
    return svg;
  }

  function comparisonEventForNode(nodeId) {
    const eventId = discussionEventIdForNode(nodeId);
    return (state.game?.puzzleData?.events || []).find((event) => event.id === eventId) || null;
  }

  function comparisonAlternativeColor(alternative) {
    if (alternative?.type !== "proposal") return "#617189";
    return playerColor(alternative.proposal?.playerId || alternative.proposalId || alternative.id);
  }

  function comparisonEdgeGeometry(source, target, layout, laneIndex = 0, laneCount = 1) {
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const length = Math.hypot(dx, dy) || 1;
    const sourceGap = layout.nodeWidth / 2 + 8;
    const targetGap = layout.nodeWidth / 2 + 10;
    const normalX = -dy / length;
    const normalY = dx / length;
    const laneOffset = (laneIndex - (laneCount - 1) / 2) * 24;
    const start = {
      x: source.x + (dx / length) * sourceGap + normalX * laneOffset,
      y: source.y + (dy / length) * (layout.nodeHeight / 2 + 6) + normalY * laneOffset,
    };
    const end = {
      x: target.x - (dx / length) * targetGap + normalX * laneOffset,
      y: target.y - (dy / length) * (layout.nodeHeight / 2 + 8) + normalY * laneOffset,
    };
    const curveOffset = Math.min(50, Math.abs(dx) * 0.12 + (Math.abs(dy) < 20 ? 30 : 12)) + Math.abs(laneOffset) * 0.3;
    return {
      path: `M ${start.x} ${start.y} C ${start.x + dx * 0.34} ${start.y - curveOffset}, ${end.x - dx * 0.34} ${end.y - curveOffset}, ${end.x} ${end.y}`,
      label: {
        x: (start.x + end.x) / 2,
        y: (start.y + end.y) / 2 - curveOffset * 0.5 - 5,
      },
    };
  }

  function comparisonVisualClass(status) {
    if (status === "same") return "same";
    if (status === "unique") return "unique";
    if (status === "context") return "context";
    return "changed";
  }

  function comparisonStatusLabel(status) {
    return {
      same: "Exact match",
      unique: "Only here",
      "label-different": "Changed label",
      "direction-different": "Reversed",
      "structure-different": "Changed direction and label",
      context: "Shared context",
    }[status] || "Changed";
  }

  function createProposalScore(score) {
    const wrapper = document.createElement("section");
    wrapper.className = "mp-proposal-score";
    wrapper.innerHTML = `
      <div class="mp-proposal-score-heading">
        <strong>Submission score</strong>
        ${score.scoredAt ? `<span>${escapeHtml(new Date(score.scoredAt).toLocaleString())}</span>` : ""}
      </div>
      <div class="mp-score-grid">
        ${stat("Precision", score.precision)}
        ${stat("Recall", score.recall)}
        ${stat("F1", score.f1)}
        ${stat("Correct", `${Number(score.correctEdgeCount || 0)}/${Number(score.goldEdgeCount || 0)}`)}
      </div>
      <p>
        ${Number(score.missingEdgeCount || 0)} missing,
        ${Number(score.incorrectEdgeCount || 0)} incorrect,
        ${Number(score.reversedEdgeCount || 0)} reversed,
        ${Number(score.wronglyLabeledEdgeCount || 0)} wrongly labeled
      </p>
    `;
    return wrapper;
  }

  function changeTitle(change) {
    return {
      add: "Add edge",
      remove: "Remove edge",
      update: "Update edge",
      batch: "Puzzle graph proposal",
    }[change.action] || "Graph change";
  }

  function createPuzzleSubmissionPreview(proposal) {
    const puzzle = proposal.metadata?.puzzle;
    if (!puzzle?.events?.length) return createProposalGraphPreview(proposal);
    const board = createSubmittedPuzzleGraph(proposal);
    board.classList.add("mp-submission-board-card");
    return board;
  }

  function createSelectedSubmissionPreview(proposal) {
    const puzzle = proposal.metadata?.puzzle;
    if (puzzle?.events?.length) return createSubmittedPuzzleGraph(proposal);
    return createProposalGraphPreview(proposal);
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

  function clampNumber(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function pointInDomRect(x, y, rect) {
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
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

  function submissionRectCenter(rect) {
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  }

  function submissionMidpoint(left, right) {
    return {
      x: (left.x + right.x) / 2,
      y: (left.y + right.y) / 2,
    };
  }

  function submissionRectAnchor(rect, toward, gap) {
    const center = submissionRectCenter(rect);
    const dx = toward.x - center.x;
    const dy = toward.y - center.y;
    const length = Math.hypot(dx, dy) || 1;
    const scale = Math.min(
      rect.width / 2 / Math.max(Math.abs(dx), 0.001),
      rect.height / 2 / Math.max(Math.abs(dy), 0.001),
    );
    return {
      x: center.x + (dx * scale) + (dx / length) * gap,
      y: center.y + (dy * scale) + (dy / length) * gap,
    };
  }

  function submissionConnectionAnchorPoint(rect, index, total) {
    const anchors = [
      { x: 0.5, y: 0 },
      { x: 1, y: 0.28 },
      { x: 1, y: 0.72 },
      { x: 0.5, y: 1 },
      { x: 0, y: 0.72 },
      { x: 0, y: 0.28 },
    ];

    if (total <= anchors.length) {
      const anchor = anchors[index % anchors.length];
      return {
        x: rect.left + rect.width * anchor.x,
        y: rect.top + rect.height * anchor.y,
      };
    }

    const angle = (-Math.PI / 2) + (Math.PI * 2 * index) / total;
    return {
      x: rect.left + rect.width / 2 + Math.cos(angle) * rect.width * 0.52,
      y: rect.top + rect.height / 2 + Math.sin(angle) * rect.height * 0.52,
    };
  }

  function submissionEdgeCurve(start, end, role) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const vertical = role === "agent" || role === "time";
    const bend = vertical ? 0 : Math.min(34, Math.abs(dx) * 0.16);
    if (vertical) {
      return {
        controlOne: { x: start.x, y: start.y + dy * 0.45 },
        controlTwo: { x: end.x, y: end.y - dy * 0.45 },
      };
    }
    return {
      controlOne: { x: start.x + dx * 0.48, y: start.y - bend },
      controlTwo: { x: end.x - dx * 0.48, y: end.y - bend },
    };
  }

  function submissionPointOnCubic(start, controlOne, controlTwo, end, t) {
    const oneMinusT = 1 - t;
    return {
      x: oneMinusT ** 3 * start.x
        + 3 * oneMinusT ** 2 * t * controlOne.x
        + 3 * oneMinusT * t ** 2 * controlTwo.x
        + t ** 3 * end.x,
      y: oneMinusT ** 3 * start.y
        + 3 * oneMinusT ** 2 * t * controlOne.y
        + 3 * oneMinusT * t ** 2 * controlTwo.y
        + t ** 3 * end.y,
    };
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

  function createSvgElement(tag, attrs = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    return node;
  }

  function appendSvgArrowMarker(defs, id, fill, orient = "auto") {
    const marker = createSvgElement("marker", {
      id,
      viewBox: "0 0 10 10",
      refX: "8",
      refY: "5",
      markerWidth: "6",
      markerHeight: "6",
      orient,
    });
    marker.append(createSvgElement("path", {
      d: "M 0 0 L 10 5 L 0 10 z",
      fill,
    }));
    defs.append(marker);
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

  function discussionEventIdForNode(nodeId) {
    const id = String(nodeId || "").trim();
    return id.includes(":") ? id.split(":")[0] : id;
  }

  function discussionEventLabel(eventId) {
    const event = (state.game?.puzzleData?.events || []).find((candidate) => candidate.id === eventId);
    if (event) {
      const order = Number(event.order ?? event.scene_index ?? event.image_index);
      const prefix = Number.isFinite(order) ? `Event ${order + 1}` : "Event";
      return `${prefix}: ${event.trigger || event.description || event.id}`;
    }
    return nodeLabel(eventId);
  }

  function discussionEventIdsForIssue(issue) {
    const edge = issue.edge || {};
    const expected = issue.expected || {};
    return [...new Set([edge.source, edge.target, expected.source, expected.target].map(discussionEventIdForNode).filter(Boolean))];
  }

  function missingDiscussionEdgeId(edge, index = 0) {
    return `missing:${edge?.id || `${edge?.source || "source"}:${edge?.label || "edge"}:${edge?.target || "target"}:${index}`}`;
  }

  function discussionItemsForScore(score) {
    const itemsByEvent = new Map();
    const ensureItem = (eventId) => {
      if (!itemsByEvent.has(eventId)) {
        itemsByEvent.set(eventId, {
          eventId,
          label: discussionEventLabel(eventId),
          count: 0,
          issues: [],
          edgeIds: new Set(),
        });
      }
      return itemsByEvent.get(eventId);
    };
    const addIssue = (issue) => {
      discussionEventIdsForIssue(issue).forEach((eventId) => {
        const item = ensureItem(eventId);
        item.count += 1;
        item.issues.push(issue);
        if (issue.edge?.id) item.edgeIds.add(issue.edge.id);
      });
    };
    (score?.edgeAnalyses || [])
      .filter((analysis) => analysis.status !== "correct")
      .forEach((analysis) => addIssue({ ...analysis, kind: "edge" }));
    (score?.missingEdges || [])
      .forEach((item, index) => addIssue({ ...item, kind: "missing", edgeId: missingDiscussionEdgeId(item.edge, index) }));
    return [...itemsByEvent.values()]
      .map((item) => ({
        ...item,
        issues: item.issues.slice(0, 5),
        edgeIds: [...item.edgeIds],
      }))
      .sort((left, right) => (right.count - left.count) || left.label.localeCompare(right.label));
  }

  function discussionFocusEventId(score = graphScoreForPhase()) {
    const stored = String(state.game?.discussion?.focusEventId || "").trim();
    if (stored) return stored;
    return discussionItemsForScore(score)[0]?.eventId || "";
  }

  function issueSummary(issue) {
    const status = scoreStatusLabel(issue.status || issue.kind) || issue.status || "Issue";
    const expected = issue.expected ? ` Expected: ${edgeLabel(issue.expected)}.` : "";
    return `${status}: ${edgeLabel(issue.edge)}.${expected}`;
  }

  function discussionItemForEvent(eventId, score = graphScoreForPhase()) {
    return discussionItemsForScore(score).find((item) => item.eventId === eventId) || null;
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

  function proposalDetails(change) {
    if (change.action === "batch") {
      return `
        <div class="mp-stack">
          ${(change.changes || []).map((childChange, index) => `
            <article class="mp-proposal-edge">
              <strong>Edge ${index + 1}</strong>
              ${proposalDetails(childChange)}
            </article>
          `).join("")}
        </div>
      `;
    }
    if (change.action === "add") return edgeDetailsTable(change.edge);
    if (change.action === "remove") {
      const edge = state.game.sharedEdges.find((candidate) => candidate.id === change.edgeId);
      return edge
        ? edgeDetailsTable(edge)
        : `<p><strong>Edge:</strong> ${escapeHtml(change.edgeId)}</p>`;
    }
    return `
      <p><strong>Original edge:</strong> ${escapeHtml(change.edgeId)}</p>
      ${edgeDetailsTable(change.edge)}
    `;
  }

  function edgeDetailsTable(edge) {
    if (!edge) return "<p>Unknown edge.</p>";
    return `
      <dl class="mp-edge-details">
        <div><dt>Source</dt><dd>${escapeHtml(nodeLabel(edge.source))}</dd></div>
        <div><dt>Label</dt><dd>${escapeHtml(edge.label)}</dd></div>
        <div><dt>Target</dt><dd>${escapeHtml(nodeLabel(edge.target))}</dd></div>
      </dl>
    `;
  }

  function renderScoring() {
    const phase = state.game.phase;
    const show = ["scoring_discussion", "corrections", "final_results"].includes(phase);
    els.scoringPanel.hidden = !show;
    if (!show) return;

    const score = graphScoreForPhase();
    els.scoringSummary.innerHTML = score ? [
      stat("Precision", score.precision),
      stat("Recall", score.recall),
      stat("F1", score.f1),
      stat("Correct", `${score.correctEdgeCount}/${score.goldEdgeCount}`),
    ].join("") : "<p>No score yet.</p>";

    if (phase === "scoring_discussion") {
      renderDiscussionPriorities(score);
      renderFinalResults();
      return;
    }

    renderFlatScoreIssues(score);
    renderFinalResults();
  }

  function renderFlatScoreIssues(score) {
    const issues = [];
    (score?.edgeAnalyses || [])
      .filter((item) => item.status !== "correct")
      .forEach((item) => {
        issues.push(`
          <article class="mp-issue-card">
            <strong>${escapeHtml(item.status.replace(/_/g, " "))}</strong>
            <p>${escapeHtml(edgeLabel(item.edge))}</p>
            ${item.expected ? `<p>Expected: ${escapeHtml(edgeLabel(item.expected))}</p>` : ""}
          </article>
        `);
      });
    (score?.missingEdges || []).forEach((item) => {
      issues.push(`
        <article class="mp-issue-card">
          <strong>missing</strong>
          <p>${escapeHtml(edgeLabel(item.edge))}</p>
        </article>
      `);
    });
    els.issueList.innerHTML = issues.join("") || "<p>No scoring issues.</p>";
  }

  function renderDiscussionPriorities(score) {
    const items = discussionItemsForScore(score);
    if (!items.length) {
      els.issueList.innerHTML = "<p>No scoring issues to discuss.</p>";
      return;
    }

    const focusEventId = discussionFocusEventId(score);
    const leaderId = state.game.discussion?.leaderUserId || "";
    const leaderName = leaderId ? userName(leaderId) : "Unassigned";
    const canChangeFocus = roleIsTeacher() || leaderId === state.user?.id;
    const leaderOptions = [
      `<option value="">Unassigned</option>`,
      ...(state.game.players || [])
        .filter((player) => player.role === "student")
        .map((player) => `<option value="${escapeHtml(player.id)}" ${player.id === leaderId ? "selected" : ""}>${escapeHtml(player.username)}</option>`),
    ].join("");

    els.issueList.innerHTML = `
      <section class="mp-discussion-focus">
        <div class="mp-discussion-focus-heading">
          <div>
            <strong>${escapeHtml(discussionEventLabel(focusEventId))}</strong>
            <span>Leader: ${escapeHtml(leaderName)}</span>
          </div>
          ${roleIsTeacher() ? `
            <label class="mp-discussion-leader">
              <span>Leader</span>
              <select id="mpDiscussionLeaderSelect">${leaderOptions}</select>
            </label>
          ` : ""}
        </div>
      </section>
      <div class="mp-discussion-priority-list">
        ${items.map((item, index) => `
          <article class="mp-issue-card mp-discussion-item ${item.eventId === focusEventId ? "focused" : ""}">
            <div class="mp-discussion-item-heading">
              <div>
                <span class="mp-discussion-rank">#${index + 1}</span>
                <strong>${escapeHtml(item.label)}</strong>
              </div>
              <span class="mp-badge">${item.count} issue${item.count === 1 ? "" : "s"}</span>
            </div>
            <div class="mp-discussion-issue-list">
              ${item.issues.map((issue) => `<p>${escapeHtml(issueSummary(issue))}</p>`).join("")}
            </div>
            <button type="button" data-discussion-focus="${escapeHtml(item.eventId)}" ${canChangeFocus || item.eventId === focusEventId ? "" : "disabled"}>
              ${item.eventId === focusEventId ? "Focused in graph" : "Focus graph"}
            </button>
          </article>
        `).join("")}
      </div>
    `;

    els.issueList.querySelectorAll("[data-discussion-focus]").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.dataset.discussionFocus === focusEventId) return;
        updateDiscussionFocus(button.dataset.discussionFocus).catch((error) => setStatus(error.message, true));
      });
    });
    const leaderSelect = els.issueList.querySelector("#mpDiscussionLeaderSelect");
    leaderSelect?.addEventListener("change", () => {
      updateDiscussionFocus(focusEventId, leaderSelect.value).catch((error) => setStatus(error.message, true));
    });
  }

  function stat(label, value) {
    const display = typeof value === "number" ? `${Math.round(value * 100)}%` : value;
    return `<div class="mp-stat"><strong>${escapeHtml(display)}</strong><span>${escapeHtml(label)}</span></div>`;
  }

  function renderFinalResults() {
    const results = state.game.finalResults;
    if (!results) {
      els.finalResults.innerHTML = "";
      return;
    }
    els.finalResults.innerHTML = `
      <article class="mp-final-card">
        <p>Phase 2 F1: ${Math.round(results.phase2Accuracy.f1 * 100)}%</p>
        <p>Final graph F1: ${Math.round(results.finalGraphAccuracy.f1 * 100)}%</p>
        <p>Hint penalties: ${results.hintPenalties}</p>
        <p>Correction points: ${results.correctionPoints}</p>
        <p>Team score: ${results.teamScore}</p>
      </article>
      ${results.individualParticipation.map((entry) => `
        <article class="mp-final-card">
          <strong>${escapeHtml(entry.user.username)}</strong>
          <p>Proposals: ${entry.proposalsSubmitted} submitted, ${entry.proposalsExecuted} executed</p>
          <p>Corrections: ${entry.correctionsSubmitted} submitted, ${entry.correctionsApplied} applied</p>
          <p>Approvals: ${entry.approvalsGiven}; chat messages: ${entry.chatsSent}; hints: ${entry.hintsUsed}</p>
        </article>
      `).join("")}
    `;
  }

  function renderCorrections() {
    const show = state.game.phase === "corrections";
    els.correctionsPanel.hidden = !show;
    if (!show) return;

    const canAct = state.user?.role === "student" && state.game.currentTurnUserId === state.user.id;
    const choices = state.game.correctionChoices.map((choice) => {
      const optionButtons = choice.options.map((option) => `
        <div class="mp-stack">
          <button type="button" data-choice-id="${escapeHtml(choice.id)}" data-option-id="${escapeHtml(option.id)}" ${canAct && choice.status === "open" ? "" : "disabled"}>
            ${escapeHtml(option.label)}
          </button>
          <details>
            <summary>Hint</summary>
            <p>${escapeHtml(option.hint || "No hint entered.")}</p>
          </details>
        </div>
      `).join("");
      return `
        <article class="mp-correction-card">
          <strong>${escapeHtml(choice.prompt)}</strong>
          <p>Status: ${escapeHtml(choice.status || "open")}</p>
          ${optionButtons}
        </article>
      `;
    }).join("");

    const pending = state.game.corrections.map((correction) => {
      const needsApproval = correction.status === "pending"
        && correction.requiredApprovals.includes(state.user.id)
        && !correction.approvals.includes(state.user.id);
      return `
        <article class="mp-correction-card">
          <strong>Correction by ${escapeHtml(userName(correction.requestedBy))}</strong>
          <p>Status: ${escapeHtml(correction.status)}; approvals ${correction.approvals.length}/${correction.requiredApprovals.length}</p>
          <p>Hint penalty: ${correction.hintPenalty}; score: ${correction.scoreAwarded}</p>
          ${needsApproval ? `<button type="button" data-approve-id="${escapeHtml(correction.id)}">Approve</button>` : ""}
        </article>
      `;
    }).join("");

    els.correctionList.innerHTML = `${choices || "<p>No correction choices.</p>"}${pending}`;
    els.correctionList.querySelectorAll("[data-choice-id]").forEach((button) => {
      button.addEventListener("click", () => {
        submitCorrection(button.dataset.choiceId, button.dataset.optionId).catch((error) => setStatus(error.message, true));
      });
    });
    els.correctionList.querySelectorAll("[data-approve-id]").forEach((button) => {
      button.addEventListener("click", () => {
        approveCorrection(button.dataset.approveId).catch((error) => setStatus(error.message, true));
      });
    });
  }

  function renderChat() {
    const show = phaseAllowsChat(state.game.phase);
    els.chatPanel.hidden = !show;
    syncChatDockState(show);
    if (!show) return;
    let lastDividerPhase = null;
    const fragment = document.createDocumentFragment();
    state.game.chat.forEach((message) => {
      if (message.phase !== lastDividerPhase) {
        const divider = document.createElement("div");
        divider.className = "mp-chat-divider";
        const label = document.createElement("span");
        label.textContent = phaseLabel(message.phase);
        divider.append(label);
        fragment.append(divider);
        lastDividerPhase = message.phase;
      }
      const author = (state.game.players || []).find((player) => player.id === message.userId);
      const item = document.createElement("div");
      item.className = "mp-chat-message";

      const meta = document.createElement("div");
      meta.className = "mp-chat-message-meta";
      const authorName = document.createElement("strong");
      authorName.textContent = userName(message.userId);
      meta.append(authorName);
      if (author?.role === "teacher") {
        const teacherBadge = document.createElement("small");
        teacherBadge.className = "mp-role-badge";
        teacherBadge.textContent = "teacher";
        authorName.append(" ", teacherBadge);
      }
      if (roleIsTeacher()) {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "mp-chat-delete-button";
        deleteButton.dataset.chatDeleteId = message.id;
        deleteButton.setAttribute("aria-label", `Delete chat from ${userName(message.userId)}`);
        deleteButton.title = "Delete chat";
        deleteButton.textContent = "x";
        meta.append(deleteButton);
      }

      const text = document.createElement("span");
      text.textContent = message.message;
      item.append(meta, text);
      fragment.append(item);
    });
    const nearBottom = els.chatLog.scrollHeight - els.chatLog.scrollTop - els.chatLog.clientHeight < 40;
    els.chatLog.innerHTML = "";
    if (state.game.chat.length) {
      els.chatLog.append(fragment);
    } else {
      const empty = document.createElement("p");
      empty.textContent = "No messages yet.";
      els.chatLog.append(empty);
    }
    // Follow new messages only when already at the bottom; don't yank the view
    // away from someone reading history.
    if (nearBottom) els.chatLog.scrollTop = els.chatLog.scrollHeight;
  }

  async function deleteChat(chatId, button = null) {
    if (!roleIsTeacher() || !state.game?.id || !chatId) return;
    if (button) button.disabled = true;
    try {
      const { game } = await api(`/api/games/${state.game.id}/chat/${encodeURIComponent(chatId)}`, {
        method: "DELETE",
      });
      state.game = game;
      renderGame();
      setStatus("Chat deleted.");
    } finally {
      if (button) button.disabled = false;
    }
  }

  function setChatCollapsed(collapsed) {
    state.chatCollapsed = Boolean(collapsed);
    syncChatDockState(phaseAllowsChat(state.game?.phase));
  }

  function syncChatDockState(show) {
    const docked = Boolean(show);
    const collapsed = Boolean(docked && state.chatCollapsed);
    const wasDocked = document.body.classList.contains("mp-chat-docked");
    const wasCollapsed = document.body.classList.contains("mp-chat-collapsed");

    document.body.classList.toggle("mp-chat-docked", docked);
    document.body.classList.toggle("mp-chat-collapsed", collapsed);
    if (els.chatBody) els.chatBody.hidden = collapsed;
    if (els.chatToggleButton) {
      els.chatToggleButton.hidden = !docked;
      els.chatToggleButton.textContent = collapsed ? "‹" : "›";
      els.chatToggleButton.setAttribute("aria-expanded", String(!collapsed));
      els.chatToggleButton.setAttribute("aria-label", collapsed ? "Show discussion" : "Hide discussion");
      els.chatToggleButton.title = collapsed ? "Show discussion" : "Hide discussion";
    }

    if (wasDocked !== docked || wasCollapsed !== collapsed) {
      syncLayoutAfterChatDockChange();
    }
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
