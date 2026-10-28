import { safeStorageSet, safeStorageRemove } from "../core/storage.js";
import { setFormPending } from "./authentication.js";

export function createGameSession({
  state, els, api, setStatus, showToast, renderGame, renderAuthState, showHomeView,
  prepareExplicitPuzzleRefresh,
  roleIsTeacher, phaseLabel, formData, resetForm,
}) {
  async function loadGames({ preserveOpenGame = false } = {}) {
    if (!state.user) return;
    if (window.mosaicReactBridge?.ownsScreens) return window.mosaicReactBridge.gamesChanged();
    const payload = await api("/api/games");
    const games = payload.games || [];

    state.games = games.filter((game) => !game.completedAt);
    state.completedGames = games.filter((game) => game.completedAt);

    window.mosaicReactBridge?.publish({
      token: state.token, user: state.user, gameId: state.game?.id || "", game: state.game,
      games: [...state.games, ...(state.completedGames || [])],
    });
    renderGameList();
    renderCompletedGameList();

    if (!preserveOpenGame && state.selectedGameId && !state.games.some((game) => game.id === state.selectedGameId)) {
      closeGameView();
    }
    // Never auto-open a game: the game view only opens on an explicit click/join/create.
  }

  // Generation counter: leaving a game (or losing the session) invalidates any
  // game fetch still in flight, so a slow response can't reopen the game view.
  let gameLoadSeq = 0;
  let gameReadController = null;
  // Generation counter for join attempts: Refresh can abandon a slow join
  // request so its late response does not reopen the loading state.
  let joinSubmitSeq = 0;
  // Last-seen etag per game: unchanged games poll as cheap 304s.
  const gameEtags = new Map();

  // React owns the Socket.IO connection during the incremental migration.
  // Reuse the established load/render path when it reports a server change.
  window.addEventListener("mosaic:game-changed", (event) => {
    const gameId = String(event.detail?.gameId || "");
    if (!gameId || gameId !== state.selectedGameId) return;
    loadGame(gameId, { conditional: false }).catch((error) => setStatus(error.message, true));
  });

  // A socket refresh/poll for the previous game cannot cancel or replace the
  // game explicitly selected by the native router while its fetch is pending.
  function routeAllowsGame(gameId) {
    if (!window.mosaicReactBridge?.ownsScreens) return true;
    const match = window.location.pathname.match(/^\/games\/([^/]+)\/?$/);
    return !match || decodeURIComponent(match[1]) === gameId;
  }

  async function loadGame(gameId = state.selectedGameId, { conditional = true, explicitRefresh = false } = {}) {
    if (!gameId || !routeAllowsGame(gameId)) return;
    gameReadController?.abort();
    const controller = new AbortController();
    gameReadController = controller;
    const seq = gameLoadSeq;
    try {
      const readEpoch = window.mosaicReactBridge?.gameReadEpoch(gameId);
      const sameGameOpen = state.game?.id === gameId;
      const progressAtRequest = sameGameOpen
        ? JSON.stringify([state.game.puzzleProgress, state.game.collaborativePuzzleProgress])
        : "";
      const payload = await api(`/api/games/${gameId}`, {
        ifNoneMatch: conditional && sameGameOpen ? gameEtags.get(gameId) : undefined,
        signal: controller.signal,
      });
      if (seq !== gameLoadSeq || controller !== gameReadController || !routeAllowsGame(gameId)) return;
      if (window.mosaicReactBridge && readEpoch !== window.mosaicReactBridge.gameReadEpoch(gameId)) return;
      if (payload.notModified) return;
      gameEtags.set(gameId, api.lastEtag);
      const { game } = payload;
      if (game.id === state.game?.id && game.constructionRevision < state.game.constructionRevision) return;
      if (state.game?.id && state.game.id !== game.id) {
        state.selectedProposalId = "";
        state.comparisonLeftId = "";
        state.comparisonRightId = "";
        state.comparisonOverlayOpen = false;
        state.comparisonHost = "graph";
      }
      if (sameGameOpen && state.game.phase === game.phase) {
        prepareExplicitPuzzleRefresh(state.game, {
          progressChangedDuringFetch: progressAtRequest !== JSON.stringify([state.game.puzzleProgress, state.game.collaborativePuzzleProgress]),
        });
      }
      state.game = game;
      state.selectedGameId = game.id;
      safeStorageSet("mpGameId", game.id);
      renderGame({ explicitRefresh });
      if (!state.pollId) startPolling();
    } catch (error) {
      // A removed player must leave the visible workspace. Keep normal draft
      // preservation for all successful same-game refreshes.
      if (window.mosaicReactBridge?.ownsScreens && [403, 404].includes(error.status)
          && controller === gameReadController && state.selectedGameId === gameId) {
        closeGameView();
        // A delayed denial must not redirect someone who already left for Home.
        if (window.location.pathname === `/games/${encodeURIComponent(gameId)}`) window.mosaicReactBridge.navigation("/games");
      }
      if (error.name !== "AbortError") throw error;
    } finally {
      if (gameReadController === controller) gameReadController = null;
    }
  }

  function closeGameView() {
    gameReadController?.abort();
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

  function renderGameList() {
    if (window.mosaicReactBridge?.ownsScreens) return;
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
      if (window.mosaicReactBridge?.ownsScreens) return;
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
    function resetJoinFormForRetry() {
      setFormPending(els.joinGameForm, false);
      const joinInput = els.joinGameForm?.elements?.joinCode;
      if (joinInput) {
        joinInput.value = "";
        if (!els.joinGameForm.hidden) joinInput.focus();
      }
    }

    async function refreshSession({ explicit = false } = {}) {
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
      if (explicit) els.refreshButton.disabled = true;
      try {
        await loadGames({ preserveOpenGame: explicit && Boolean(openGameId) });
        if (openGameId) {
          await loadGame(openGameId, { conditional: !explicit, explicitRefresh: explicit });
          setStatus("Game refreshed.");
          if (explicit && state.game?.id === openGameId) showToast("Game refreshed.");
          return;
        }
        state.selectedGameId = "";
        safeStorageRemove("mpGameId");
        renderGame();
        renderGameList();
        setStatus("");
        if (explicit) showToast("Up to date.");
      } catch (error) {
        setStatus(error.message, true);
        if (explicit) showToast(error.message);
      } finally {
        if (explicit) els.refreshButton.disabled = false;
      }
    }

  function bindGameSessionForms() {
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

  }

  function bindEndGameButton() {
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

  }

  function invalidateGameLoads() { gameReadController?.abort(); gameLoadSeq += 1; }

  return { loadGames, loadGame, closeGameView, startPolling, stopPolling,
    renderGameList, renderCompletedGameList, refreshSession,
    bindGameSessionForms, bindEndGameButton, invalidateGameLoads };
}
