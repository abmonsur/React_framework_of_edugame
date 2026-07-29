"use strict";

(() => {
  const PHASE_LABELS = {
    setup: "Setup",
    initial_proposals: "Initial Proposals",
    collaborative_construction: "Collaborative Construction",
    scoring_discussion: "Scoring and Discussion",
    corrections: "Corrections",
    final_results: "Final Results",
  };

  const state = {
    token: window.localStorage.getItem("mpToken") || "",
    apiBase: window.localStorage.getItem("mpApiBase") || "",
    apiReady: false,
    user: null,
    games: [],
    game: null,
    selectedGameId: window.localStorage.getItem("mpGameId") || "",
    pollId: null,
  };

  const els = {
    authView: document.querySelector("#mpAuthView"),
    sessionView: document.querySelector("#mpSessionView"),
    status: document.querySelector("#mpStatus"),
    userBadge: document.querySelector("#mpUserBadge"),
    logoutButton: document.querySelector("#mpLogoutButton"),
    refreshButton: document.querySelector("#mpRefreshButton"),
    loginForm: document.querySelector("#mpLoginForm"),
    registerForm: document.querySelector("#mpRegisterForm"),
    createGameForm: document.querySelector("#mpCreateGameForm"),
    joinGameForm: document.querySelector("#mpJoinGameForm"),
    gameList: document.querySelector("#mpGameList"),
    workspace: document.querySelector("#mpGameWorkspace"),
    phaseName: document.querySelector("#mpPhaseName"),
    gameTitle: document.querySelector("#mpGameTitle"),
    joinCode: document.querySelector("#mpJoinCode"),
    phaseForm: document.querySelector("#mpPhaseForm"),
    playerList: document.querySelector("#mpPlayerList"),
    assignedTexts: document.querySelector("#mpAssignedTexts"),
    assignedNodes: document.querySelector("#mpAssignedNodes"),
    teacherSetup: document.querySelector("#mpTeacherSetup"),
    textForm: document.querySelector("#mpTextForm"),
    nodeForm: document.querySelector("#mpNodeForm"),
    startingEdgeForm: document.querySelector("#mpStartingEdgeForm"),
    goldEdgeForm: document.querySelector("#mpGoldEdgeForm"),
    turnSummary: document.querySelector("#mpTurnSummary"),
    graph: document.querySelector("#mpGraph"),
    proposalForm: document.querySelector("#mpProposalForm"),
    proposalList: document.querySelector("#mpProposalList"),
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
  };

  if (!els.authView) return;

  function setStatus(message, isError = false) {
    els.status.textContent = message || "";
    els.status.classList.toggle("error", isError);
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
        throw new Error("Multiplayer API is not reachable. Run npm start and open the URL it prints.");
      }
    }

    const headers = {
      ...(options.headers || {}),
    };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    if (options.body !== undefined) headers["content-type"] = "application/json";

    let response;
    try {
      response = await fetch(apiUrl(path), {
        method: options.method || "GET",
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      });
    } catch {
      throw new Error("Multiplayer server is not reachable. Start it with npm start.");
    }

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
      if (!state.apiBase && [404, 405, 501].includes(response.status)) {
        state.apiReady = false;
        const rediscovered = await discoverApiBase(true);
        if (rediscovered && state.apiBase) return api(path, options);
      }
      const textDetail = responseText && !payload.error
        ? ` ${responseText.slice(0, 120).replace(/\s+/g, " ")}`
        : "";
      throw new Error(payload.error || `HTTP ${response.status} from ${apiUrl(path)}.${textDetail}`);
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

  function canExecuteProposal(proposal) {
    return state.user?.role === "student"
      && state.game?.phase === "collaborative_construction"
      && state.game.currentTurnUserId === state.user.id
      && proposal.playerId === state.user.id
      && proposal.status === "submitted";
  }

  async function boot() {
    bindEvents();
    const apiReady = await discoverApiBase();
    if (!apiReady) {
      renderAuthState();
      setStatus("Multiplayer API is not reachable. Run npm start and open the URL it prints, or refresh this page after the server starts.", true);
      return;
    }

      if (!state.token) {
      renderAuthState();
      setStatus(`Log in or create an account. API connected at ${state.apiBase || window.location.origin}.`);
      return;
    }

    try {
      const { user } = await api("/api/me");
      state.user = user;
      await loadGames();
      renderAuthState();
      startPolling();
    } catch (error) {
      state.token = "";
      window.localStorage.removeItem("mpToken");
      renderAuthState();
      setStatus(error.message, true);
    }
  }

  async function discoverApiBase() {
    return discoverApiBaseFromCandidates(apiBaseCandidates());
  }

  async function discoverApiBaseFromCandidates(candidates) {
    for (const candidate of candidates) {
      try {
        const response = await fetch(`${candidate}/api/health`, {
          method: "GET",
          cache: "no-store",
        });
        if (!response.ok) continue;
        await response.json();
        state.apiBase = candidate;
        if (candidate) {
          window.localStorage.setItem("mpApiBase", candidate);
        } else {
          window.localStorage.removeItem("mpApiBase");
        }
        state.apiReady = true;
        return true;
      } catch {
        // Try the next likely local server.
      }
    }
    state.apiReady = false;
    return false;
  }

  function apiBaseCandidates() {
    const candidates = [];
    const add = (value) => {
      if (!candidates.includes(value)) candidates.push(value);
    };

    add(state.apiBase || "");
    add("");

    const protocol = window.location.protocol === "https:" ? "https:" : "http:";
    const hosts = [
      window.location.hostname,
      "localhost",
      "127.0.0.1",
    ].filter(Boolean);

    [...new Set(hosts)].forEach((host) => {
      for (let port = 8000; port <= 8010; port += 1) {
        const candidate = `${protocol}//${host}:${port}`;
        if (candidate !== window.location.origin) add(candidate);
      }
    });
    return candidates;
  }

  function bindEvents() {
    els.loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      await submitAuth("/api/login", formData(els.loginForm));
    });

    els.registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      await submitAuth("/api/register", formData(els.registerForm));
    });

    els.logoutButton.addEventListener("click", async () => {
      try {
        await api("/api/logout", { method: "POST", body: {} });
      } catch {
        // Local cleanup still matters if the server session was already gone.
      }
      state.token = "";
      state.user = null;
      state.game = null;
      state.games = [];
      window.localStorage.removeItem("mpToken");
      window.localStorage.removeItem("mpGameId");
      stopPolling();
      renderAuthState();
      setStatus("Logged out.");
    });

    els.refreshButton.addEventListener("click", () => loadGames().catch((error) => setStatus(error.message, true)));

    els.createGameForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        const data = formData(els.createGameForm);
        const { game } = await api("/api/games", { method: "POST", body: { title: data.title } });
        state.selectedGameId = game.id;
        window.localStorage.setItem("mpGameId", game.id);
        await loadGames();
        resetForm(els.createGameForm);
        setStatus("Created game.");
      } catch (error) {
        setStatus(error.message, true);
      }
    });

    els.joinGameForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        const data = formData(els.joinGameForm);
        const { game } = await api("/api/games/join", { method: "POST", body: { joinCode: data.joinCode } });
        state.selectedGameId = game.id;
        window.localStorage.setItem("mpGameId", game.id);
        await loadGames();
        resetForm(els.joinGameForm);
        setStatus("Joined game.");
      } catch (error) {
        setStatus(error.message, true);
      }
    });

    els.phaseForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        const data = formData(els.phaseForm);
        const { game } = await api(`/api/games/${state.game.id}/phase`, {
          method: "POST",
          body: { phase: data.phase },
        });
        state.game = game;
        renderGame();
        setStatus(`Phase set to ${phaseLabel(game.phase)}.`);
      } catch (error) {
        setStatus(error.message, true);
      }
    });

    [
      [els.textForm, submitText],
      [els.nodeForm, submitNode],
      [els.startingEdgeForm, (form) => submitEdge(form, "start")],
      [els.goldEdgeForm, (form) => submitEdge(form, "gold")],
    ].forEach(([form, handler]) => {
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        await handler(form).catch((error) => setStatus(error.message, true));
      });
    });

    els.proposalForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      await submitProposal().catch((error) => setStatus(error.message, true));
    });
    els.proposalForm.elements.action.addEventListener("change", syncProposalFields);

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

  async function submitAuth(path, body) {
    try {
      const result = await api(path, { method: "POST", body });
      state.token = result.token;
      state.user = result.user;
      window.localStorage.setItem("mpToken", state.token);
      await loadGames();
      renderAuthState();
      startPolling();
      setStatus(`Signed in as ${state.user.username}.`);
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  async function submitText(form) {
    const data = formData(form);
    const { game } = await api(`/api/games/${state.game.id}/texts`, {
      method: "POST",
      body: data,
    });
    state.game = game;
    resetForm(form);
    renderGame();
    setStatus("Added source text.");
  }

  async function submitNode(form) {
    const data = formData(form);
    const { game } = await api(`/api/games/${state.game.id}/nodes`, {
      method: "POST",
      body: data,
    });
    state.game = game;
    resetForm(form);
    renderGame();
    setStatus("Added graph node.");
  }

  async function submitEdge(form, kind) {
    const data = formData(form);
    const { game } = await api(`/api/games/${state.game.id}/edges/${kind}`, {
      method: "POST",
      body: data,
    });
    state.game = game;
    resetForm(form);
    renderGame();
    setStatus(kind === "gold" ? "Added gold edge." : "Added starting edge.");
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

  async function executeProposal(proposalId) {
    const { game } = await api(`/api/games/${state.game.id}/proposals/${proposalId}/execute`, {
      method: "POST",
      body: {},
    });
    state.game = game;
    renderGame();
    setStatus("Proposal executed.");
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

    if (!state.selectedGameId && state.games.length) {
      state.selectedGameId = state.games[0].id;
      window.localStorage.setItem("mpGameId", state.selectedGameId);
    }

    if (state.selectedGameId) await loadGame(state.selectedGameId);
  }

  async function loadGame(gameId = state.selectedGameId) {
    if (!gameId) return;
    const { game } = await api(`/api/games/${gameId}`);
    state.game = game;
    state.selectedGameId = game.id;
    window.localStorage.setItem("mpGameId", game.id);
    renderGame();
  }

  function startPolling() {
    stopPolling();
    state.pollId = window.setInterval(() => {
      if (state.selectedGameId) {
        loadGame(state.selectedGameId).catch((error) => setStatus(error.message, true));
      }
    }, 3000);
  }

  function stopPolling() {
    if (state.pollId) window.clearInterval(state.pollId);
    state.pollId = null;
  }

  function renderAuthState() {
    const signedIn = Boolean(state.user);
    els.authView.hidden = signedIn;
    els.sessionView.hidden = !signedIn;
    els.logoutButton.hidden = !signedIn;
    els.userBadge.textContent = signedIn ? `${state.user.username} (${state.user.role})` : "Not signed in";
    els.createGameForm.hidden = state.user?.role !== "teacher";
    if (!signedIn) {
      els.workspace.hidden = true;
      els.gameList.innerHTML = "";
    }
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
        await loadGame(game.id).catch((error) => setStatus(error.message, true));
      });
      els.gameList.append(button);
    });
  }

  function renderGame() {
    if (!state.game) {
      els.workspace.hidden = true;
      return;
    }

    els.workspace.hidden = false;
    els.phaseName.textContent = phaseLabel(state.game.phase);
    els.gameTitle.textContent = state.game.title;
    els.joinCode.textContent = `Join code ${state.game.joinCode}`;
    els.phaseForm.hidden = !roleIsTeacher();
    els.phaseForm.elements.phase.value = state.game.phase;
    els.teacherSetup.hidden = !roleIsTeacher();
    els.turnSummary.textContent = state.game.currentTurnUserId
      ? `Turn: ${userName(state.game.currentTurnUserId)}`
      : "No active turn";

    renderAssignments();
    populateNodeAndEdgeControls();
    renderGraph();
    renderProposals();
    renderScoring();
    renderCorrections();
    renderChat();
  }

  function renderAssignments() {
    els.playerList.innerHTML = state.game.players.map((user) => (
      `<span class="mp-chip">${escapeHtml(user.username)} <small>${escapeHtml(user.role)}</small></span>`
    )).join("");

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
      els.startingEdgeForm.elements.source,
      els.startingEdgeForm.elements.target,
      els.goldEdgeForm.elements.source,
      els.goldEdgeForm.elements.target,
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
    els.proposalForm.hidden = !canSubmitProposal();
    els.proposalList.innerHTML = "";
    if (!state.game.proposals.length) {
      els.proposalList.innerHTML = "<p>No proposals visible.</p>";
      return;
    }

    state.game.proposals.forEach((proposal) => {
      const card = document.createElement("article");
      card.className = "mp-proposal-card";
      card.innerHTML = `
        <strong>${escapeHtml(userName(proposal.playerId))}</strong>
        <p>${escapeHtml(changeLabel(proposal.change))}</p>
        <p>Status: ${escapeHtml(proposal.status)}</p>
        ${proposal.rationale ? `<p>${escapeHtml(proposal.rationale)}</p>` : ""}
      `;
      if (canExecuteProposal(proposal)) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Execute";
        button.addEventListener("click", () => executeProposal(proposal.id).catch((error) => setStatus(error.message, true)));
        card.append(button);
      }
      els.proposalList.append(card);
    });
  }

  function changeLabel(change) {
    if (change.action === "add") return `Add ${edgeLabel(change.edge)}`;
    if (change.action === "remove") return `Remove ${edgeLabel(state.game.sharedEdges.find((edge) => edge.id === change.edgeId))}`;
    return `Update ${change.edgeId} to ${edgeLabel(change.edge)}`;
  }

  function renderScoring() {
    const phase = state.game.phase;
    const show = ["scoring_discussion", "corrections", "final_results"].includes(phase);
    els.scoringPanel.hidden = !show;
    if (!show) return;

    const score = phase === "final_results"
      ? state.game.finalResults?.finalGraphAccuracy || state.game.scoring.final
      : state.game.scoring.phase2;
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
    if (!show) return;
    els.chatLog.innerHTML = state.game.chat.length
      ? state.game.chat.map((message) => `
        <div class="mp-chat-message">
          <strong>${escapeHtml(userName(message.userId))} <small>${escapeHtml(phaseLabel(message.phase))}</small></strong>
          <span>${escapeHtml(message.message)}</span>
        </div>
      `).join("")
      : "<p>No messages yet.</p>";
    els.chatLog.scrollTop = els.chatLog.scrollHeight;
  }

  function renderGraph() {
    const nodes = state.game.nodes || [];
    const edges = state.game.sharedEdges || [];
    if (!nodes.length) {
      els.graph.innerHTML = "<p>No visible graph nodes.</p>";
      return;
    }

    const statusByEdgeId = new Map(
      (state.game.scoring?.phase2?.edgeAnalyses || [])
        .map((analysis) => [analysis.edge.id, analysis.status]),
    );

    const width = 760;
    const height = 420;
    const centerX = width / 2;
    const centerY = height / 2;
    const radiusX = nodes.length < 4 ? 190 : 280;
    const radiusY = nodes.length < 4 ? 105 : 150;

    const positions = new Map();
    nodes.forEach((node, index) => {
      const angle = nodes.length === 1 ? 0 : (-Math.PI / 2) + ((Math.PI * 2 * index) / nodes.length);
      positions.set(node.id, {
        left: centerX + Math.cos(angle) * radiusX,
        top: centerY + Math.sin(angle) * radiusY,
      });
    });

    els.graph.innerHTML = `
      <div class="mp-graph-canvas">
        <svg class="mp-edge-svg" aria-hidden="true"></svg>
        ${nodes.map((node) => {
          const position = positions.get(node.id);
          const owned = node.ownerIds?.includes(state.user.id);
          return `
            <div class="mp-node ${owned ? "owned" : ""}" data-node-id="${escapeHtml(node.id)}" style="left:${position.left}px;top:${position.top}px">
              <strong>${escapeHtml(node.label)}</strong>
              <small>${escapeHtml((node.ownerNames || []).join(", ") || node.type)}</small>
            </div>
          `;
        }).join("")}
      </div>
    `;

    requestAnimationFrame(() => drawGraphEdges(edges, statusByEdgeId));
  }

  function drawGraphEdges(edges, statusByEdgeId) {
    const canvas = els.graph.querySelector(".mp-graph-canvas");
    const svg = els.graph.querySelector(".mp-edge-svg");
    if (!canvas || !svg) return;
    const canvasRect = canvas.getBoundingClientRect();
    const width = Math.max(canvas.scrollWidth, canvasRect.width);
    const height = Math.max(canvas.scrollHeight, canvasRect.height);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.innerHTML = `
      <defs>
        <marker id="mpArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#617189"></path>
        </marker>
      </defs>
    `;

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
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", `mp-edge-line ${status}`);
      path.setAttribute("marker-end", "url(#mpArrow)");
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
    });
  }

  boot();
})();
