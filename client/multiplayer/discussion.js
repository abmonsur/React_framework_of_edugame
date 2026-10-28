export function createDiscussion({
  state, els, api, renderGame, setStatus, roleIsTeacher, userName,
  nodeLabel, edgeLabel, scoreStatusLabel, graphScoreForPhase, missingDiscussionEdgeId, escapeHtml,
}) {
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

  function renderDiscussionPriorities(score) {
    if (window.mosaicReactBridge?.ownsDiscussion) return;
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

  return { updateDiscussionFocus, discussionEventIdForNode, discussionEventLabel,
    discussionFocusEventId, discussionItemForEvent, renderDiscussionPriorities };
}
