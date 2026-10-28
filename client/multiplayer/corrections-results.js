export function createCorrectionsResults({
  state, els, api, renderGame, setStatus, userName, edgeLabel, escapeHtml,
  graphScoreForPhase, renderDiscussionPriorities,
}) {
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

  function renderScoring() {
    if (window.mosaicReactBridge?.ownsResults) return;
    if (window.mosaicReactBridge?.ownsDiscussion) els.issueList.hidden = state.game.phase === "scoring_discussion";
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
    if (window.mosaicReactBridge?.ownsDiscussion) return;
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

  return { submitCorrection, approveCorrection, renderScoring, renderFlatScoreIssues,
    stat, renderFinalResults, renderCorrections };
}
