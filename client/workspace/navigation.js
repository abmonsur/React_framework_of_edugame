export function createWorkspaceNavigation({
  state, els, roleIsTeacher, closeGameView, loadGames,
  renderGameList, setStatus, refreshSession, rememberWorkspacePuzzle, syncWorkspacePuzzle, setPrivateBoardMode, renderComparisonView,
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
          "lenses",
          "solution"
        ];

      case "scoring_discussion":
        return [
          "source",
          "proposals",
          "shared",
          "lenses",
          "results",
          "solution"
        ];

      case "corrections":
        return [
          "source",
          "proposals",
          "shared",
          "lenses",
          "results",
          "corrections",
          "solution"
        ];

      case "final_results":
        return [
          "source",
          "proposals",
          "shared",
          "lenses",
          "results",
          "solution"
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
    if (window.mosaicReactBridge?.ownsScreens) { window.mosaicReactBridge.navigation("/"); return; }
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
    // Navigation state.
    els.homeNavButton?.classList.add("active");
    els.myGamesNavButton?.classList.remove("active");
    document.body.classList.add("mp-view-home");
    document.body.classList.remove("mp-view-my-games");
    window.mosaicReactBridge?.navigation("/");
  }

  function showMyGamesView() {
    if (window.mosaicReactBridge?.ownsScreens) { window.mosaicReactBridge.navigation("/games"); return; }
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
    // Navigation state.
    els.homeNavButton?.classList.remove("active");
    els.myGamesNavButton?.classList.add("active");
    document.body.classList.remove("mp-view-home");
    document.body.classList.add("mp-view-my-games");
    window.mosaicReactBridge?.navigation("/games");
    // Render the games already stored in state.
    renderGameList();
    // Refresh from the server so My Games is current.
    loadGames().catch((error) => {
      setStatus(error.message, true);
    });
  }
function renderWorkspaceTabs({ preserveActiveTab = false } = {}) {
  const tabBar = window.mosaicReactBridge?.ownsScreens ? window.mosaicReactBridge.legacyElements.querySelector("#mpWorkspaceTabs") : document.querySelector("#mpWorkspaceTabs");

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
    (!preserveActiveTab && previousWorkspacePhase !== phase) ||
    !availableTabs.includes(workspace.activeWorkspaceTab)
  ) {
    const defaultTab = DEFAULT_PHASE_TAB[phase];

    workspace.activeWorkspaceTab = availableTabs.includes(defaultTab)
      ? defaultTab
      : availableTabs[0];
  }
  previousWorkspacePhase = phase;

  if (window.mosaicReactBridge?.ownsScreens) {
    window.mosaicReactBridge.workspace(workspace.activeWorkspaceTab, availableTabs);
    return;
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
    document.querySelectorAll("#mpSharedPuzzleLayout .puzzle-grid-instruction").forEach(instruction => {
      instruction.hidden = roleIsTeacher();
    });
    const sharedStory = document.querySelector("#mpCollaborativeStorySource");
    const sharedStoryText = document.querySelector("#mpCollaborativeStoryText");
    if (sharedStory && sharedStoryText) {
      sharedStory.hidden = state.game.phase !== "collaborative_construction";
      if (!sharedStory.hidden) {
        const story = state.game.puzzleData?.story || (state.game.sourceTexts || []).map(text => text.body || "").join("\n\n");
        const paragraphs = story.split(/\n\s*\n/).filter(Boolean);
        // Keep the story DOM mounted through ordinary collaborative updates.
        if (sharedStoryText.textContent !== paragraphs.join("")) {
          sharedStoryText.replaceChildren(...paragraphs.map(text => {
            const paragraph = document.createElement("p");
            paragraph.textContent = text;
            return paragraph;
          }));
        }
      }
    }
    const privateBoardHost = document.querySelector("#mpWorkspacePanelHost");
    // Progress saves/polling must not detach or hide the live Initial Proposal
    // scroller. Re-inserting the same panel resets its native scroll offsets.
    const keepInitialProposalBoard = state.user?.role === "student"
      && state.game.phase === "initial_proposals"
      && workspace.activeWorkspaceTab === "proposals"
      && privateBoardPanel?.parentElement === privateBoardHost
      && !privateBoardPanel.hidden;
    const keepSolutionBoard = roleIsTeacher()
      && workspace.activeWorkspaceTab === "solution"
      && privateBoardPanel?.parentElement === privateBoardHost
      && !privateBoardPanel.hidden;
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
    if (sharedPanel && !(workspace.activeWorkspaceTab === "shared"
      && state.game.phase === "collaborative_construction" && !sharedPanel.hidden))
      sharedPanel.hidden = true;
    if (scoringPanel)
      scoringPanel.hidden = true;
    if (correctionsPanel)
      correctionsPanel.hidden = true;
    if (privateBoardPanel && !keepInitialProposalBoard && !keepSolutionBoard)
      privateBoardPanel.hidden = true;

    if (!keepInitialProposalBoard && !keepSolutionBoard) setPrivateBoardMode(null);


    /* ============================
      SOURCE
      ============================ */

    if (workspace.activeWorkspaceTab === "source") {
      if (assignmentsWorkspace)
        assignmentsWorkspace.hidden = false;

      if (sourceWorkspace)
        sourceWorkspace.hidden = false;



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
            if (privateBoardPanel.parentElement !== host) host.appendChild(privateBoardPanel);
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
        if (privateBoardPanel.parentElement !== host) host.appendChild(privateBoardPanel);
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
      .querySelector("#mpWorkspaceTabs")
      ?.addEventListener("click", event => {

        const button =
          event.target.closest("[data-workspace-tab]");

        if (!button || button.hidden) return;

        rememberWorkspacePuzzle();
        workspace.activeWorkspaceTab =
          button.dataset.workspaceTab;

        renderWorkspaceTabs();
        renderWorkspacePanels();
        syncWorkspacePuzzle();
      });
  }

  function bindLobbyNavigation() {
    els.homeNavButton?.addEventListener("click", () => {
      showHomeView();
    });

    els.myGamesNavButton?.addEventListener("click", () => {
      showMyGamesView();
    });
    els.refreshButton.addEventListener("click", () => refreshSession({ explicit: true }));
  }

  function showGameWorkspace() {
    if (window.mosaicReactBridge?.ownsScreens) {
      els.workspace.hidden = window.location.pathname !== `/games/${encodeURIComponent(state.game.id)}`;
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
    window.mosaicReactBridge?.navigation(`/games/${encodeURIComponent(state.game.id)}`);
  }

  function selectWorkspaceTab(tab) {
    if (!getAvailableWorkspaceTabs().includes(tab)) return;
    rememberWorkspacePuzzle();
    workspace.activeWorkspaceTab = tab;
    renderWorkspaceTabs({ preserveActiveTab: true });
    renderWorkspacePanels(); syncWorkspacePuzzle();
  }
  return { selectWorkspaceTab, getActiveWorkspaceTab, bindJoinCodeCopy, showHomeView, showMyGamesView, renderWorkspaceTabs, renderWorkspacePanels,
    showGameWorkspace, bindWorkspaceNavigation, bindLobbyNavigation };
}
