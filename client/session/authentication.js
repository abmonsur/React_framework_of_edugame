import { LOCAL_STORE_KEY, safeStorageGet, safeStorageSet, safeStorageRemove } from "../core/storage.js";
import { sharedServerStatus } from "../workspace/feedback.js";

export function setFormPending(form, pending) {
      if (!form) return;
      form.classList.toggle("pending", pending);
      form.querySelectorAll("button").forEach((button) => {
        button.disabled = pending;
      });
    }

export function createAuthentication({
  state, els, api, setStatus, loadGames, stopPolling, invalidateGameLoads,
  renderGame, showHomeView, syncSubmitPuzzleButton, formData,
}) {
  function normalizeLocalUsername(username) {
    return String(username || "").trim().toLowerCase();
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

  function handleSessionExpired() {
    invalidateGameLoads();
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

  async function restoreAuthentication() {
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

  function bindAuthenticationDialogs() {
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
  }

  function bindAuthenticationForms() {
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
      invalidateGameLoads();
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
  }

  return { renderAuthState, handleSessionExpired, restoreAuthentication,
    bindAuthenticationDialogs, bindAuthenticationForms };
}
