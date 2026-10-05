export function createWorkspaceNavigation({
  state, els, roleIsTeacher, closeGameView, loadGames,
  renderGameList, setStatus, refreshSession, setPrivateBoardMode, renderComparisonView,
}) {
  const workspace = { activeWorkspaceTab: null };

  function getActiveWorkspaceTab() {
    return workspace.activeWorkspaceTab;
  }

  function bindJoinCodeCopy() {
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
  }

  let previousWorkspacePhase = null;
  const DEFAULT_PHASE_TAB = {
    setup: "source",
    initial_proposals: "proposals",
    collaborative_construction: "shared",
    scoring_discussion: "results",
    corrections: "corrections",
    final_results: "results"
  };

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
    !availableTabs.includes(workspace.activeWorkspaceTab)
  ) {
    const defaultTab = DEFAULT_PHASE_TAB[phase];

    workspace.activeWorkspaceTab = availableTabs.includes(defaultTab)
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

    const active = available && tabName === workspace.activeWorkspaceTab;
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
    document.body.classList.toggle("mp-solution-workspace-active", workspace.activeWorkspaceTab === "solution");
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

    if (workspace.activeWorkspaceTab === "source") {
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

    if (workspace.activeWorkspaceTab === "players") {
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

      if (workspace.activeWorkspaceTab === "proposals") {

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
    if (workspace.activeWorkspaceTab === "shared") {
      if (sharedPanel)
        sharedPanel.hidden = false;

      return;
    }

      /* ============================
        ALL SUBMISSIONS / LENSES
        ============================ */
      if (workspace.activeWorkspaceTab === "lenses") {
        if (lensesPanel) {
          lensesPanel.hidden = false;
        }

        renderComparisonView(state.game?.proposals || []);
        return;
      }
    if (workspace.activeWorkspaceTab === "solution" && roleIsTeacher()) {
      const host = document.querySelector("#mpWorkspacePanelHost");

      if (privateBoardPanel && host) {
        host.appendChild(privateBoardPanel);
        privateBoardPanel.hidden = false;
      }

      setPrivateBoardMode("solution");
      return;
    }
    if (workspace.activeWorkspaceTab === "results") {
      if (scoringPanel)
        scoringPanel.hidden = false;

      return;
    }
    if (workspace.activeWorkspaceTab === "corrections") {
      if (correctionsPanel)
        correctionsPanel.hidden = false;

      return;
    }
  }
  function bindWorkspaceNavigation() {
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

        workspace.activeWorkspaceTab =
          button.dataset.workspaceTab;

        renderWorkspaceTabs();
        renderWorkspacePanels();
      });
  }

  function bindLobbyNavigation() {
    els.homeNavButton?.addEventListener("click", () => {
      showHomeView();
    });

    els.myGamesNavButton?.addEventListener("click", () => {
      showMyGamesView();
    });
    els.refreshButton.addEventListener("click", () => refreshSession());
  }

  function showGameWorkspace() {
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
  }

  return { getActiveWorkspaceTab, bindJoinCodeCopy, showHomeView, showMyGamesView, renderWorkspaceTabs, renderWorkspacePanels,
    showGameWorkspace, bindWorkspaceNavigation, bindLobbyNavigation };
}
