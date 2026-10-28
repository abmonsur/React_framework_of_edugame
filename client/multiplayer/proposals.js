export function createProposals({
  preserveProposalViewports,
  api,
  createProposalGraphPreview,
  createSubmittedPuzzleGraph,
  els,
  escapeHtml,
  formData,
  nodeLabel,
  edgeLabel,
  renderComparisonView,
  renderGame,
  roleIsTeacher,
  saveCurrentPuzzleProgress,
  setStatus,
  showToast,
  stat,
  state,
  userName,
}) {
  function resetForm(form) {
    form.reset();
    syncProposalFields();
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

  let selectedTeacherProposalPlayerId = null;

  function canSubmitProposal() {
    return state.user?.role === "student" && state.game?.phase === "initial_proposals";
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
    // Acknowledge the saved submission without exposing development/off-graph notes.
    setStatus("Initial proposal submitted. You can resubmit until the phase ends.");
  }

  async function scoreProposal(proposalId, username, options = {}) {
    const gameId = state.game.id, token = state.token;
    state.selectedProposalId = proposalId;
    const { game } = await api(`/api/games/${gameId}/proposals/${proposalId}/score`, {
      method: "POST",
      body: {},
    });
    // A delayed review request must not reopen a game after navigation/logout.
    if (state.game?.id !== gameId || state.token !== token) return;
    state.game = game;
    renderGame();
    if (!options.silent) setStatus(`Scored ${username}'s submission.`);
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
    if (!window.mosaicReactBridge?.ownsSubmissions && preserveProposalViewports()) return;
    const usePuzzleProposal =
      canSubmitProposal() &&
      Boolean(state.game.puzzleData?.events?.length);
    els.puzzleProposalTools.hidden = true;
    els.proposalForm.hidden =
      !canSubmitProposal() || usePuzzleProposal;
    if (window.mosaicReactBridge?.ownsSubmissions) {
      els.proposalsPanel?.classList.toggle("teacher-proposal-workspace", roleIsTeacher() && state.game.phase !== "setup");
      return;
    }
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
            const proposalCard = createProposalCard(latestProposal, {
              selectedReview: !roleIsTeacher(),
            });
            if (!roleIsTeacher()) proposalCard.classList.add("mp-student-submitted-proposal");
            section.append(proposalCard);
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
          selectedProposal, { selectedReview: true }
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

  function createProposalCard(proposal, { selectedReview = false } = {}) {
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
      card.append(createPuzzleSubmissionPreview(proposal, { selectedReview }));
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

  function createPuzzleSubmissionPreview(proposal, { selectedReview = false } = {}) {
    const puzzle = proposal.metadata?.puzzle;
    if (!puzzle?.events?.length) return createProposalGraphPreview(proposal);
    const board = createSubmittedPuzzleGraph(proposal, { selectedReview });
    if (!selectedReview) board.classList.add("mp-submission-board-card");
    return board;
  }

  function createSelectedSubmissionPreview(proposal) {
    const puzzle = proposal.metadata?.puzzle;
    if (puzzle?.events?.length) return createSubmittedPuzzleGraph(proposal);
    return createProposalGraphPreview(proposal);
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

  function bindProposalHelp() {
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
  }

  function bindProposalForms() {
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

  }

  return {
    resetForm,
    populateNodeAndEdgeControls,
    canSubmitProposal,
    submitProposal,
    submitPuzzleProposal,
    scoreProposal,
    syncProposalFields,
    renderProposals,
    renderTeacherProposalWorkspace,
    latestScorableProposal,
    createProposalCard,
    selectProposal,
    renderProposalReview,
    createProposalScore,
    changeTitle,
    createPuzzleSubmissionPreview,
    createSelectedSubmissionPreview,
    proposalDetails,
    edgeDetailsTable,
    bindProposalHelp,
    bindProposalForms,
  };
}
