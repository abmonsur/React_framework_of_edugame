"use strict";

(() => {
  const CLIENT_BUILD_ID = "proposal-solution-v39";
  const LOCAL_STORE_KEY = "mpLocalStoreV1";
  const SUBMISSION_BOARD_ZOOM_MIN = 0.5;
  const SUBMISSION_BOARD_ZOOM_MAX = 2.4;
  const SUBMISSION_BOARD_ZOOM_STEP = 0.1;
  const SUBMISSION_BOARD_BASE_SIDE = 1920;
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
    renderedPuzzleKey: "",
    puzzleSaveTimer: null,
    pendingPuzzleProgress: null,
    submissionReviewZooms: {},
    pollId: null,
  };

  const els = {
    authView: document.querySelector("#mpAuthView"),
    sessionView: document.querySelector("#mpSessionView"),
    status: document.querySelector("#mpStatus"),
    userBadge: document.querySelector("#mpUserBadge"),
    buildBadge: document.querySelector("#mpBuildBadge"),
    showPuzzleButton: document.querySelector("#mpShowPuzzleButton"),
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
    joinCode: document.querySelector("#mpJoinCode"),
    phaseProgress: document.querySelector("#mpPhaseProgress"),
    nextPhaseButton: document.querySelector("#mpNextPhaseButton"),
    prevPhaseButton: document.querySelector("#mpPrevPhaseButton"),
    playerList: document.querySelector("#mpPlayerList"),
    assignedTexts: document.querySelector("#mpAssignedTexts"),
    assignedNodes: document.querySelector("#mpAssignedNodes"),
    turnSummary: document.querySelector("#mpTurnSummary"),
    sharedGraphPanel: document.querySelector("#mpSharedGraphPanel"),
    nodeDetail: document.querySelector("#mpNodeDetail"),
    proposalsPanel: document.querySelector("#mpProposalsPanel"),
    proposalsTitle: document.querySelector("#mpProposalsTitle"),
    belowBoard: document.querySelector("#mpBelowBoard"),
    graph: document.querySelector("#mpGraph"),
    puzzleProposalTools: document.querySelector("#mpPuzzleProposalTools"),
    submitPuzzleProposalButton: document.querySelector("#mpSubmitPuzzleProposalButton"),
    proposalForm: document.querySelector("#mpProposalForm"),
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
    chatLog: document.querySelector("#mpChatLog"),
    chatForm: document.querySelector("#mpChatForm"),
    boardBanner: document.querySelector("#boardBanner"),
    boardBannerTitle: document.querySelector("#boardBannerTitle"),
    boardBannerHint: document.querySelector("#boardBannerHint"),
    puzzleSubmitStatus: document.querySelector("#puzzleSubmitStatus"),
    toast: document.querySelector("#mpToast"),
    toastMessage: document.querySelector("#mpToastMessage"),
    toastClose: document.querySelector("#mpToastClose"),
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
    const serverBuild = state.apiInfo?.build || "server unknown";
    els.buildBadge.textContent = `Build ${CLIENT_BUILD_ID} / ${serverBuild}`;
  }

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (char) => ({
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
      const shouldTryAnotherApiBase = [404, 405, 501].includes(response.status)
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

  function syncSubmitPuzzleButton() {
    const buttons = [els.submitPuzzleButton, els.submitPuzzleHeaderButton].filter(Boolean);
    if (!buttons.length) return;
    const ready = Boolean(
      state.user?.role === "student"
      && state.game
      && state.game.phase === "initial_proposals"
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

  function renderBoardBanner() {
    if (!els.boardBanner) return;
    const hasPuzzle = Boolean(
      state.user
      && state.game?.puzzleData?.events?.length
      && (roleIsTeacher() || state.game.phase !== "setup"),
    );
    els.boardBanner.hidden = !hasPuzzle;
    if (!hasPuzzle) return;
    if (roleIsTeacher()) {
      els.boardBannerTitle.textContent = "Solution board (teacher only)";
      els.boardBannerHint.textContent =
        "Ground-truth graph from the imported game file. Students see a puzzle version with missing pieces.";
    } else if (state.game.phase === "initial_proposals") {
      els.boardBannerTitle.textContent = "Your proposal board";
      els.boardBannerHint.textContent =
        "Build your event graph below using the story and images, then click \"Submit initial proposal\". "
        + "You can resubmit until the phase ends; only your latest submission counts.";
    } else {
      els.boardBannerTitle.textContent = "Your puzzle board";
      els.boardBannerHint.textContent =
        "Initial proposal submissions are closed. The game continues in the shared graph above.";
    }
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
    window.onPuzzleProgressChange = (progress) => schedulePuzzleProgressSave(progress);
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
        finalResults: null,
        puzzleData: null,
        puzzleProgress: {},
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
        title: String(game.title || "Untitled graph game").trim() || "Untitled graph game",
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
        finalResults: game.finalResults || null,
        puzzleData: game.puzzleData || null,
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
      finalResults: game.finalResults,
      puzzleData: game.puzzleData,
      puzzleProgress: game.puzzleProgress?.[user.id] || null,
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
    game.finalResults = null;
    game.puzzleProgress = {};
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
        title: "Imported source story",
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
      localInitRoundRobin(game, phase);
    }
    if (phase === "scoring_discussion") game.scoring.phase2 = localScoreGraph(game.sharedEdges, game.goldEdges);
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
        .map((slot) => ({
          slotId: String(slot.slotId || "").trim(),
          pieceId: String(slot.pieceId || "").trim(),
        }))
        .filter((slot) => slot.slotId && slot.pieceId),
      loosePieces: (Array.isArray(progress.loosePieces) ? progress.loosePieces : [])
        .map((piece) => ({
          pieceId: String(piece.pieceId || piece.argumentId || "").trim(),
          left: String(piece.left || "").trim(),
          top: String(piece.top || "").trim(),
        }))
        .filter((piece) => piece.pieceId),
      savedAt: nowIso(),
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
        title: String(body.title || "Untitled graph game").trim() || "Untitled graph game",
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
        finalResults: null,
        puzzleData: null,
        puzzleProgress: {},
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
        localApplyGraphChange(game, proposal.change);
        proposal.status = "executed";
        proposal.executedAt = nowIso();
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

    els.graph?.addEventListener("click", (event) => {
      const nodeEl = event.target.closest(".mp-node");
      if (!nodeEl) return;
      const nodeId = nodeEl.dataset.nodeId || "";
      state.selectedNodeId = state.selectedNodeId === nodeId ? "" : nodeId;
      renderGame();
    });

    function setFormPending(form, pending) {
      form.classList.toggle("pending", pending);
      form.querySelectorAll("button").forEach((button) => {
        button.disabled = pending;
      });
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
      state.renderedPuzzleKey = "";
      state.pendingPuzzleProgress = null;
      if (state.puzzleSaveTimer) window.clearTimeout(state.puzzleSaveTimer);
      state.puzzleSaveTimer = null;
      safeStorageRemove("mpToken");
      safeStorageRemove("mpGameId");
      stopPolling();
      renderGame();
      renderAuthState();
      setStatus("Logged out.");
    });

    els.backToMenuButton?.addEventListener("click", () => {
      closeGameView();
      loadGames().catch((error) => setStatus(error.message, true));
    });

    els.refreshButton.addEventListener("click", () => loadGames().catch((error) => setStatus(error.message, true)));
    els.showPuzzleButton.addEventListener("click", () => {
      document.querySelector(".game-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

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
      setFormPending(els.joinGameForm, true);
      try {
        const data = formData(els.joinGameForm);
        const { game } = await api("/api/games/join", { method: "POST", body: { joinCode: data.joinCode } });
        resetForm(els.joinGameForm);
        await loadGame(game.id);
        setStatus("Joined game.");
      } catch (error) {
        setStatus(error.message, true);
      } finally {
        setFormPending(els.joinGameForm, false);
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
    state.games = payload.games || [];
    renderGameList();

    if (state.selectedGameId && !state.games.some((game) => game.id === state.selectedGameId)) {
      closeGameView();
    }
    // Never auto-open a game: the game view only opens on an explicit click/join/create.
  }

  // Generation counter: leaving a game (or losing the session) invalidates any
  // game fetch still in flight, so a slow response can't reopen the game view.
  let gameLoadSeq = 0;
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
    state.renderedPuzzleKey = "";
    state.pendingPuzzleProgress = null;
    if (state.puzzleSaveTimer) window.clearTimeout(state.puzzleSaveTimer);
    state.puzzleSaveTimer = null;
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
    state.renderedPuzzleKey = "";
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
    els.userBadge.textContent = signedIn ? `${state.user.username} (${state.user.role})` : "Not signed in";
    const isTeacher = state.user?.role === "teacher";
    document.body.classList.toggle("mp-teacher", signedIn && isTeacher);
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

  function renderGameList() {
    els.gameList.innerHTML = "";
    if (!state.games.length) {
      els.gameList.innerHTML = "<p>No games yet.</p>";
      return;
    }
    state.games.forEach((game) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = game.id === state.selectedGameId ? "" : "secondary";
      button.textContent = `${game.title} (${phaseLabel(game.phase)})`;
      button.addEventListener("click", async () => {
        const buttons = Array.from(els.gameList.querySelectorAll("button"));
        buttons.forEach((candidate) => { candidate.disabled = true; });
        button.classList.add("mp-btn-loading");
        try {
          await loadGame(game.id);
        } catch (error) {
          setStatus(error.message, true);
        } finally {
          button.classList.remove("mp-btn-loading");
          buttons.forEach((candidate) => { candidate.disabled = false; });
        }
      });
      els.gameList.append(button);
    });
  }

  function renderPhaseProgress() {
    if (!els.phaseProgress) return;
    els.phaseProgress.innerHTML = "";
    const currentIndex = PHASE_ORDER.indexOf(state.game?.phase);
    PHASE_ORDER.forEach((phase, index) => {
      const step = document.createElement("span");
      const position = index < currentIndex ? "done" : index === currentIndex ? "current" : "upcoming";
      step.className = `mp-phase-step ${position}`;
      step.textContent = phaseLabel(phase);
      els.phaseProgress.append(step);
    });
  }

  function renderGame() {
    document.body.classList.toggle("mp-in-game", Boolean(state.user && state.game));
    // Students get the board only once the game has started (teachers can
    // always preview their solution board, including during Setup).
    const boardVisible = Boolean(
      state.user
      && state.game?.puzzleData?.events?.length
      && (roleIsTeacher() || state.game.phase !== "setup"),
    );
    document.body.classList.toggle("mp-has-puzzle", boardVisible);
    document.body.classList.toggle("mp-phase-final", state.game?.phase === "final_results");
    renderBoardBanner();
    // Students must not sit on the Review tab (the answer key) during live play.
    if (state.user?.role === "student" && state.game && state.game.phase !== "final_results") {
      const reviewActive = document.querySelector("#reviewMode")?.classList.contains("active");
      if (reviewActive) document.querySelector('.mode-tab[data-mode="puzzle"]')?.click();
    }
    if (!state.game) {
      els.workspace.hidden = true;
      document.body.classList.remove("mp-chat-docked");
      syncSubmitPuzzleButton();
      return;
    }

    els.workspace.hidden = false;
    els.gameTitle.textContent = state.game.title;
    els.joinCode.textContent = state.game.joinCode;
    renderPhaseProgress();
    const phaseIndex = PHASE_ORDER.indexOf(state.game.phase);
    const nextPhase = PHASE_ORDER[phaseIndex + 1];
    const prevPhase = phaseIndex > 0 ? PHASE_ORDER[phaseIndex - 1] : null;
    els.nextPhaseButton.hidden = !roleIsTeacher() || !nextPhase;
    if (nextPhase) {
      els.nextPhaseButton.textContent = `Next phase: ${phaseLabel(nextPhase)} →`;
    }
    els.prevPhaseButton.hidden = !roleIsTeacher() || !prevPhase;
    if (prevPhase) {
      els.prevPhaseButton.textContent = `← Previous phase: ${phaseLabel(prevPhase)}`;
    }
    els.showPuzzleButton.hidden = !state.game.puzzleData?.events?.length;
    syncSubmitPuzzleButton();
    // The shared graph is only built from Collaborative Construction onward,
    // and turns only exist in the two round-robin phases.
    if (els.sharedGraphPanel) {
      els.sharedGraphPanel.hidden = ["setup", "initial_proposals"].includes(state.game.phase);
    }
    if (els.proposalsPanel) {
      // Teacher-only proposal review/scoring. Students submit from the board
      // controls and execute later from node detail in the shared graph.
      els.proposalsPanel.hidden = state.game.phase === "setup" || !roleIsTeacher();
    }
    // Students read the story on their board, so the duplicated source text is
    // teacher-only (kept for students in graph-only games where it is the only
    // copy of their assigned texts).
    els.assignedTexts.hidden = !roleIsTeacher() && boardVisible;
    if (els.proposalsPanel && els.belowBoard && proposalsHome) {
      if (els.proposalsPanel.parentElement === els.belowBoard) {
        proposalsHome.insertBefore(els.proposalsPanel, els.scoringPanel);
      }
      els.belowBoard.hidden = true;
    }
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
        : "Your turn — select a node in the shared graph to make a move";
    } else {
      els.turnSummary.textContent = turnPhase && state.game.currentTurnUserId
        ? `Waiting for ${userName(state.game.currentTurnUserId)}`
        : "";
    }

    renderAssignments();
    populateNodeAndEdgeControls();
    renderGraph();
    renderNodeDetail();
    renderProposals();
    renderScoring();
    renderCorrections();
    renderChat();
    syncImportedPuzzleBoard();
  }

  function syncImportedPuzzleBoard() {
    const puzzleData = state.game?.puzzleData;
    if (!puzzleData?.events?.length) return;
    if (typeof window.renderGame !== "function") {
      setStatus("Imported ZIP was saved, but the local puzzle renderer is not available. Refresh the page and select the game again.", true);
      return;
    }
    const key = [
      state.game.id,
      state.game.title,
      puzzleData.events.length,
      puzzleData.scenes?.length || 0,
      roleIsTeacher() ? "teacher-solution" : "student-puzzle",
    ].join("|");
    if (state.renderedPuzzleKey === key) return;
    try {
      window.renderGame(puzzleData, { solutionMode: roleIsTeacher() });
      if (typeof window.setSetupCollapsed === "function") window.setSetupCollapsed(true);
      if (typeof window.setOptionsCollapsed === "function") window.setOptionsCollapsed(true);
      const puzzleBoard = document.querySelector("#puzzleBoard");
      if (!puzzleBoard?.children.length) {
        throw new Error("The imported puzzle board rendered with no puzzle content.");
      }
      if (!roleIsTeacher()) restorePuzzleProgress();
      state.renderedPuzzleKey = key;
    } catch (error) {
      state.renderedPuzzleKey = "";
      setStatus(`Imported ZIP was saved, but the puzzle could not render: ${error.message}`, true);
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

  function renderAssignments() {
    els.playerList.innerHTML = "";
    state.game.players.forEach((user) => {
      const chip = document.createElement("span");
      chip.className = "mp-chip mp-player-chip";

      const name = document.createElement("span");
      name.textContent = user.username;

      const role = document.createElement("small");
      role.textContent = user.role;

      chip.append(name, role);
      if (roleIsTeacher() && user.role === "student") {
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
    const usePuzzleProposal = canSubmitProposal() && Boolean(state.game.puzzleData?.events?.length);
    els.puzzleProposalTools.hidden = true;
    els.proposalForm.hidden = !canSubmitProposal() || usePuzzleProposal;
    els.proposalList.innerHTML = "";

    const visibleProposals = state.game.proposals || [];
    if (!visibleProposals.length && !roleIsTeacher()) {
      const boardPointer = document.body.classList.contains("mp-has-puzzle")
        ? " Build it on the proposal board above and click “Submit initial proposal”."
        : "";
      els.proposalList.innerHTML = state.game.phase === "initial_proposals"
        ? `<p>You have not yet submitted a proposal.${boardPointer}</p>`
        : "<p>You did not submit a proposal during Initial Proposals.</p>";
      return;
    }

    const playersToShow = roleIsTeacher()
      ? state.game.players.filter((player) => player.role === "student")
      : [{ id: state.user.id, username: state.user.username, role: state.user.role }];

    playersToShow.forEach((player) => {
      const playerProposals = visibleProposals.filter((proposal) => proposal.playerId === player.id);
      const section = document.createElement("section");
      section.className = "mp-student-work";
      const heading = document.createElement("div");
      heading.className = "mp-student-work-heading";
      heading.innerHTML = `
        <strong>${escapeHtml(player.username)}</strong>
        <span>${playerProposals.length} proposal${playerProposals.length === 1 ? "" : "s"}</span>
      `;

      const scoreTarget = latestScorableProposal(playerProposals);
      if (roleIsTeacher() && scoreTarget) {
        const scoreButton = document.createElement("button");
        scoreButton.type = "button";
        scoreButton.className = "secondary";
        scoreButton.textContent = scoreTarget.score ? "Rescore submission" : "Score submission";
        scoreButton.addEventListener("click", () => scoreProposal(scoreTarget.id, player.username).catch((error) => setStatus(error.message, true)));
        heading.append(scoreButton);
      }
      section.append(heading);

      if (!playerProposals.length) {
        const empty = document.createElement("p");
        empty.textContent = "No proposals submitted yet.";
        section.append(empty);
      } else {
        playerProposals.forEach((proposal) => section.append(createProposalCard(proposal)));
      }

      els.proposalList.append(section);
    });
    renderProposalReview(visibleProposals);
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
    card.innerHTML = `
      <div class="mp-proposal-meta">
        <span>${escapeHtml(proposal.id)}</span>
        <span>${escapeHtml(proposal.status)}</span>
      </div>
      <strong>${escapeHtml(isPuzzleSubmission ? "Puzzle proposal" : changeTitle(proposal.change))}</strong>
    ${proposal.executedAt ? `<p><strong>Executed:</strong> ${escapeHtml(new Date(proposal.executedAt).toLocaleString())}</p>` : ""}
    `;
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
    layout?.classList.add("with-review");
    layout?.classList.toggle("puzzle-board-review", isPuzzleBoardReview);
    els.proposalsPanel?.classList.add("with-selected-proposal");
    els.proposalsPanel?.classList.toggle("with-board-review", isPuzzleBoardReview);
    els.proposalReview.hidden = false;
    els.proposalReview.innerHTML = "";

    const heading = document.createElement("div");
    heading.className = "mp-proposal-review-heading";
    heading.innerHTML = `
      <div>
        <span>Selected submission</span>
        <strong>${escapeHtml(userName(proposal.playerId))}</strong>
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
    const progress = submittedPuzzleProgress(proposal);
    const exactLayout = Boolean(progress?.placedEvents?.length || progress?.loosePieces?.length);
    const wrapper = document.createElement("div");
    wrapper.className = `mp-submission-board-review ${exactLayout ? "exact-board" : ""}`;
    wrapper.dataset.proposalId = proposalId;

    const toolbar = document.createElement("div");
    toolbar.className = "mp-submission-board-toolbar";
    const summary = document.createElement("div");
    summary.className = "mp-submitted-puzzle-summary";
    summary.textContent = `${Number(puzzle.filledCount || 0)}/${Number(puzzle.totalSlots || 0)} slots filled`;
    toolbar.append(summary, createSubmissionBoardZoomControls(wrapper, proposalId));
    wrapper.append(toolbar);

    const viewport = document.createElement("div");
    viewport.className = "mp-submission-board-viewport";
    viewport.addEventListener("pointerdown", (event) => startSubmissionBoardPan(event, viewport));
    viewport.addEventListener("click", suppressSubmissionBoardClick, true);
    viewport.addEventListener("wheel", (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const zoomFactor = event.deltaY < 0 ? 1.08 : 0.92;
      setSubmissionReviewZoom(wrapper, proposalId, submissionReviewZoom(proposalId) * zoomFactor, {
        clientX: event.clientX,
        clientY: event.clientY,
      });
    });
    const stage = document.createElement("div");
    stage.className = "mp-submission-board-stage";

    const graph = document.createElement("div");
    graph.className = `argument-graph story-argument-graph mp-submission-argument-graph ${exactLayout ? "mp-submission-exact-board" : ""}`;
    graph.dataset.proposalId = proposalId;
    graph.style.setProperty("--submission-board-zoom", String(submissionReviewZoom(proposalId)));

    const edgeSpecs = [];
    const clusterGrid = document.createElement("div");
    clusterGrid.className = "story-event-grid";
    const pieceLayer = document.createElement("div");
    pieceLayer.className = "argument-piece-layer";

    if (exactLayout) {
      submittedPuzzleEventPlacements(puzzle, progress).forEach((entry, index) => {
        const cluster = createSubmittedPuzzleCluster(entry.event, graph, edgeSpecs);
        const fallback = fallbackSubmissionEventPosition(index);
        cluster.classList.add("board-event-cluster", "mp-submission-board-cluster");
        cluster.style.left = entry.left || fallback.left;
        cluster.style.top = entry.top || fallback.top;
        graph.append(cluster);
      });
      appendSubmittedLoosePieces(pieceLayer, puzzle, progress);
      graph.append(pieceLayer);
    } else {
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
    controls.className = "board-zoom-controls mp-submission-board-zoom-controls";
    controls.setAttribute("aria-label", "Submitted puzzle board zoom controls");

    const zoomOut = document.createElement("button");
    zoomOut.type = "button";
    zoomOut.className = "secondary icon-button";
    zoomOut.textContent = "-";
    zoomOut.setAttribute("aria-label", "Zoom out submitted puzzle board");
    zoomOut.addEventListener("click", () => {
      setSubmissionReviewZoom(wrapper, proposalId, submissionReviewZoom(proposalId) - SUBMISSION_BOARD_ZOOM_STEP);
    });

    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = String(Math.round(SUBMISSION_BOARD_ZOOM_MIN * 100));
    slider.max = String(Math.round(SUBMISSION_BOARD_ZOOM_MAX * 100));
    slider.step = "10";
    slider.value = String(Math.round(submissionReviewZoom(proposalId) * 100));
    slider.setAttribute("aria-label", "Submitted puzzle board zoom");
    slider.addEventListener("input", () => {
      setSubmissionReviewZoom(wrapper, proposalId, Number(slider.value) / 100);
    });

    const zoomIn = document.createElement("button");
    zoomIn.type = "button";
    zoomIn.className = "secondary icon-button";
    zoomIn.textContent = "+";
    zoomIn.setAttribute("aria-label", "Zoom in submitted puzzle board");
    zoomIn.addEventListener("click", () => {
      setSubmissionReviewZoom(wrapper, proposalId, submissionReviewZoom(proposalId) + SUBMISSION_BOARD_ZOOM_STEP);
    });

    const value = document.createElement("span");
    value.className = "zoom-value";
    value.textContent = `${Math.round(submissionReviewZoom(proposalId) * 100)}%`;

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
    const exactLayout = graph.classList.contains("mp-submission-exact-board");
    const minWidth = Math.max(exactLayout ? SUBMISSION_BOARD_BASE_SIDE : 1160, viewport.clientWidth / zoom);
    const minHeight = Math.max(exactLayout ? SUBMISSION_BOARD_BASE_SIDE : 760, viewport.clientHeight / zoom);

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
    if (proposal.metadata?.puzzleProgress && typeof proposal.metadata.puzzleProgress === "object") {
      return proposal.metadata.puzzleProgress;
    }
    return state.game?.puzzleProgressByUser?.[proposal.playerId] || null;
  }

  function submittedPuzzleEventPlacements(puzzle, progress) {
    const eventsById = new Map((puzzle.events || []).map((event) => [event.id, event]));
    const placements = Array.isArray(progress?.placedEvents) ? progress.placedEvents : [];
    const placedIds = new Set();
    const placedEvents = placements
      .map((entry) => {
        const event = eventsById.get(entry.eventId);
        if (!event) return null;
        placedIds.add(event.id);
        return {
          event,
          left: String(entry.left || "").trim(),
          top: String(entry.top || "").trim(),
        };
      })
      .filter(Boolean);

    (puzzle.events || [])
      .filter((event) => !placedIds.has(event.id) && (event.slots || []).some((slot) => slot.filled))
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
      .forEach((event, index) => {
        const fallback = fallbackSubmissionEventPosition(placedEvents.length + index);
        placedEvents.push({ event, ...fallback });
      });

    return placedEvents;
  }

  function fallbackSubmissionEventPosition(index) {
    const column = index % 2;
    const row = Math.floor(index / 2);
    return {
      left: `${8 + column * 940}px`,
      top: `${8 + row * 390}px`,
    };
  }

  function appendSubmittedLoosePieces(pieceLayer, puzzle, progress) {
    const unplacedById = new Map((puzzle.unplacedPieces || []).map((piece) => [piece.argumentId, piece]));
    (progress?.loosePieces || []).forEach((entry) => {
      const pieceData = unplacedById.get(entry.pieceId) || {
        argumentId: entry.pieceId || "",
        role: "Piece",
        value: entry.pieceId || "Piece",
      };
      const piece = document.createElement("div");
      piece.className = "argument-piece argument-node mp-submitted-piece board-piece mp-submission-loose-piece";
      piece.style.left = String(entry.left || "8px");
      piece.style.top = String(entry.top || "8px");
      piece.innerHTML = `
        <span class="argument-node-role">${escapeHtml(pieceData.role || "Piece")}</span>
        <strong>${escapeHtml(pieceData.value || pieceData.argumentId || "Piece")}</strong>
      `;
      pieceLayer.append(piece);
    });
  }

  function clampNumber(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function pointInDomRect(x, y, rect) {
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  function createSubmittedPuzzleCluster(event, graph, edgeSpecs) {
    const cluster = document.createElement("div");
    cluster.className = "event-graph-cluster";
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
      edgeSpecs.push({
        id: edgeId,
        role: slot.role || "",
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
      node.append(createSubmittedPuzzleSlot(slot));

      branch.append(node);
      cluster.append(branch);
      graph.append(edgeLabel);
    });

    return cluster;
  }

  function createSubmittedPuzzleSlot(slot) {
    const dropzone = document.createElement("div");
    dropzone.className = `dropzone argument-dropzone ${slot.filled ? "filled" : "empty"} ${slot.graphNode ? "" : "nongraph"}`;
    if (!slot.filled) {
      const empty = document.createElement("span");
      empty.className = "mp-submission-empty-label";
      empty.textContent = "Empty";
      dropzone.append(empty);
      return dropzone;
    }

    const piece = document.createElement("div");
    piece.className = `argument-piece argument-node mp-submitted-piece ${slot.graphNode ? "" : "nongraph"}`;
    piece.innerHTML = `
      <span class="argument-node-role">${escapeHtml(slot.placedRole || slot.role || "Piece")}</span>
      <strong>${escapeHtml(slot.placedValue || "Piece")}</strong>
    `;
    dropzone.append(piece);
    return dropzone;
  }

  function createSubmittedPuzzleEdges(renderId, edgeSpecs) {
    const svg = createSvgElement("svg", {
      class: "argument-edges",
      "aria-hidden": "true",
    });
    const defs = createSvgElement("defs");
    const markerId = `submitted-arrow-${String(renderId || "proposal").replace(/[^a-zA-Z0-9_-]/g, "")}`;
    appendSvgArrowMarker(defs, markerId, "#617189");
    svg.append(defs);

    edgeSpecs.forEach((edge) => {
      svg.append(createSvgElement("path", {
        class: `argument-edge-line ${edge.role}-edge-line`,
        "data-edge-id": edge.id,
        "data-edge-role": edge.role,
        "marker-end": `url(#${markerId})`,
      }));
    });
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
    const sourceEvent = (state.game.puzzleData?.events || []).find((candidate) => candidate.id === event.id);
    const sceneIndex = Number(sourceEvent?.scene_index ?? sourceEvent?.image_index ?? sourceEvent?.order ?? event.order ?? 0);
    return (state.game.puzzleData?.scenes || []).find((scene) => Number(scene.order) === sceneIndex)
      || (state.game.puzzleData?.scenes || [])[sceneIndex]
      || null;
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
      const targetRect = relativeSubmissionRect(target.querySelector(".argument-piece") || target, graphRect, zoom);
      const sourceCenter = submissionRectCenter(sourceRect);
      const targetCenter = submissionRectCenter(targetRect);
      const start = submissionRectAnchor(sourceRect, targetCenter, 8);
      const end = submissionRectAnchor(targetRect, sourceCenter, 8);
      const curve = submissionEdgeCurve(start, end, role);
      const labelPoint = submissionPointOnCubic(start, curve.controlOne, curve.controlTwo, end, 0.5);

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

  function submissionRectCenter(rect) {
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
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
    return statuses;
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
    renderFinalResults();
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
    document.body.classList.toggle("mp-chat-docked", show);
    if (!show) return;
    let lastDividerPhase = null;
    const parts = [];
    state.game.chat.forEach((message) => {
      if (message.phase !== lastDividerPhase) {
        parts.push(`<div class="mp-chat-divider"><span>${escapeHtml(phaseLabel(message.phase))}</span></div>`);
        lastDividerPhase = message.phase;
      }
      const author = (state.game.players || []).find((player) => player.id === message.userId);
      const teacherBadge = author?.role === "teacher" ? ' <small class="mp-role-badge">teacher</small>' : "";
      parts.push(`
        <div class="mp-chat-message">
          <strong>${escapeHtml(userName(message.userId))}${teacherBadge}</strong>
          <span>${escapeHtml(message.message)}</span>
        </div>
      `);
    });
    const nearBottom = els.chatLog.scrollHeight - els.chatLog.scrollTop - els.chatLog.clientHeight < 40;
    els.chatLog.innerHTML = parts.length ? parts.join("") : "<p>No messages yet.</p>";
    // Follow new messages only when already at the bottom; don't yank the view
    // away from someone reading history.
    if (nearBottom) els.chatLog.scrollTop = els.chatLog.scrollHeight;
  }

  function renderGraph() {
    const nodes = state.game.nodes || [];
    const edges = state.game.sharedEdges || [];
    if (!nodes.length) {
      els.graph.innerHTML = "<p>No visible graph nodes.</p>";
      return;
    }

    const statusByEdgeId = scoreStatusByEdgeId(graphScoreForPhase());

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
    const dimOthers = actionableClusters.size > 0;

    els.graph.innerHTML = `
      <div class="mp-graph-canvas" style="width:${canvasWidth}px;height:${canvasHeight}px;min-width:${canvasWidth}px;min-height:${canvasHeight}px">
        <svg class="mp-edge-svg" aria-hidden="true"></svg>
        ${nodes.map((node) => {
          const position = positions.get(node.id);
          const owned = node.ownerIds?.includes(state.user.id);
          const actionable = actionableNodeIds.has(node.id);
          const dimmed = dimOthers && !actionableClusters.has(clusterKey(node.id));
          return `
            <div class="mp-node ${owned ? "owned" : ""} ${node.id === state.selectedNodeId ? "selected" : ""} ${actionable ? "actionable" : ""} ${dimmed ? "dimmed" : ""}" data-node-id="${escapeHtml(node.id)}" style="left:${position.left}px;top:${position.top}px">
              <strong>${escapeHtml(node.label)}</strong>
              <small>${escapeHtml((node.ownerNames || []).join(", ") || node.type)}</small>
            </div>
          `;
        }).join("")}
      </div>
    `;

    requestAnimationFrame(() => drawGraphEdges(edges, statusByEdgeId));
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
      "In the shared graph",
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

  function drawGraphEdges(edges, statusByEdgeId) {
    const canvas = els.graph.querySelector(".mp-graph-canvas");
    const svg = els.graph.querySelector(".mp-edge-svg");
    if (!canvas || !svg) return;
    const canvasRect = canvas.getBoundingClientRect();
    const width = Math.max(canvas.scrollWidth, canvasRect.width);
    const height = Math.max(canvas.scrollHeight, canvasRect.height);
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
      const start = {
        x: sourceRect.left - canvasRect.left + sourceRect.width / 2,
        y: sourceRect.top - canvasRect.top + sourceRect.height / 2,
      };
      const end = {
        x: targetRect.left - canvasRect.left + targetRect.width / 2,
        y: targetRect.top - canvasRect.top + targetRect.height / 2,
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
      const status = statusByEdgeId.get(edge.id) || "";
      const statusClass = scoreStatusClass(status);
      const markerKey = statusClass || "neutral";
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", `mp-edge-line ${status} ${statusClass}`);
      path.setAttribute("marker-end", `url(#mpArrow-${markerKey})`);
      path.setAttribute(
        "d",
        `M ${lineStart.x} ${lineStart.y} C ${lineStart.x + dx * 0.35} ${lineStart.y - curveOffset}, ${lineEnd.x - dx * 0.35} ${lineEnd.y - curveOffset}, ${lineEnd.x} ${lineEnd.y}`,
      );
      svg.append(path);

      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("class", "mp-edge-label");
      label.setAttribute("x", String((lineStart.x + lineEnd.x) / 2));
      label.setAttribute("y", String(((lineStart.y + lineEnd.y) / 2) - curveOffset - 4));
      label.textContent = edge.label;
      svg.append(label);

      const statusLabel = scoreStatusLabel(status);
      if (statusLabel) {
        const scoreLabel = document.createElementNS("http://www.w3.org/2000/svg", "text");
        scoreLabel.setAttribute("class", `mp-edge-score-label ${statusClass}`);
        scoreLabel.setAttribute("x", String((lineStart.x + lineEnd.x) / 2));
        scoreLabel.setAttribute("y", String(((lineStart.y + lineEnd.y) / 2) - curveOffset + 12));
        scoreLabel.textContent = statusLabel;
        svg.append(scoreLabel);
      }
    });
  }

  window.addEventListener("resize", () => {
    document.querySelectorAll(".mp-submission-board-review").forEach((wrapper) => {
      syncSubmittedPuzzleBoardStage(wrapper);
      const graph = wrapper.querySelector(".mp-submission-argument-graph");
      if (graph) updateSubmittedPuzzleEdges(graph);
    });
  });

  boot();
})();
