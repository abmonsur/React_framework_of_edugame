export function createComparisonController({
  analyzeGraphAlternatives,
  comparisonAlternatives,
  comparisonStat,
  createAllSubmissionsComparisonPreview,
  createComparisonAlternativeList,
  createComparisonBaseSelect,
  createEventLens,
  createGraphicalLens,
  createSourceLens,
  els,
  getActiveWorkspaceTab,
  latestSubmissionAlternatives,
  roleIsTeacher,
  selectedComparisonAlternatives,
  state,
  syncComparisonSelection,
}) {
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
    if (getActiveWorkspaceTab() !== "lenses") {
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

  function bindComparisonControls() {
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





  }

  return {
    setHighlightGuideOpen,
    syncHighlightGuide,
    renderComparisonView,
    createComparisonPreview,
    toggleComparisonHost,
    preferredPuzzleComparisonLens,
    bindComparisonControls,
  };
}
