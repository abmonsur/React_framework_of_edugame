// Player/session presentation; shared colors retain the existing roster order.
export function createSessionPlayers({
  state, els, api, loadGames, renderGame, setStatus, roleIsTeacher, escapeHtml,
}) {
  const SUBMISSION_COMPARISON_COLORS = [
    "#0b6b57",
    "#b7791f",
    "#2563eb",
    "#c026d3",
    "#dc2626",
    "#0f766e",
    "#7c3aed",
    "#4d7c0f",
  ];

  function studentPlayers() {
    return (state.game?.players || []).filter((user) => user.role === "student");
  }

  function playerColor(playerId, fallbackIndex = 0) {
    const index = studentPlayers().findIndex((user) => user.id === playerId);
    const colorIndex = index >= 0 ? index : fallbackColorIndex(playerId || fallbackIndex);
    return SUBMISSION_COMPARISON_COLORS[colorIndex % SUBMISSION_COMPARISON_COLORS.length];
  }

  function fallbackColorIndex(value) {
    const text = String(value || "");
    let hash = 0;
    for (let index = 0; index < text.length; index += 1) {
      hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0;
    }
    return Math.abs(hash);
  }

  function renderHeaderPlayers() {
  if (!els.headerPlayersWrapper || !state.game) return;

  const shouldShow =
    Boolean(state.user) &&
    state.game.phase !== "setup";

  els.headerPlayersWrapper.hidden = !shouldShow;

  if (!shouldShow) {
    if (els.headerPlayersCard) {
      els.headerPlayersCard.hidden = true;
    }
    return;
  }

  /*
   * IMPORTANT:
   * Use the same player collection that your existing
   * Players panel uses if yours is stored somewhere else.
   */
  const allPlayers = state.game.players || [];

  // Students only — do not include teacher/facilitator.
  const players = allPlayers.filter(player => {
    const role = String(player.role || "").toLowerCase();

    return (
      role !== "teacher" &&
      role !== "facilitator"
    );
  });

  const count = players.length;

  if (els.headerPlayerCount) {
    els.headerPlayerCount.textContent = players.length;
  }

  if (els.headerPlayersSubtitle) {
    els.headerPlayersSubtitle.textContent =
      `${count} ${count === 1 ? "student" : "students"} in this game`;
  }

  /*
   * Small overlapping avatars in header.
   */
  if (els.headerPlayerAvatars) {
    els.headerPlayerAvatars.innerHTML = "";

    players.slice(0, 3).forEach(player => {
      const name =
        player.name ||
        player.username ||
        "Player";

      const avatar = document.createElement("span");
      avatar.className = "mp-header-mini-avatar";
      avatar.textContent = name.charAt(0).toUpperCase();

      els.headerPlayerAvatars.appendChild(avatar);
    });
  }

  /*
   * Roster card.
   */
  if (els.headerPlayersList) {
    els.headerPlayersList.innerHTML = "";

    players.forEach(player => {
      const name =
        player.name ||
        player.username ||
        "Player";

      const row = document.createElement("div");
      row.className = "mp-header-player-row";

      const avatar = document.createElement("div");
      avatar.className = "mp-header-player-avatar";
      avatar.textContent = name.charAt(0).toUpperCase();

      const details = document.createElement("div");
      details.className = "mp-header-player-details";

      const playerName = document.createElement("strong");
      playerName.textContent = name;

      const status = document.createElement("span");
      status.textContent = "Student";

      details.append(playerName, status);
      row.append(avatar, details);

      els.headerPlayersList.appendChild(row);
    });
  }
}

  function renderAssignments() {
    els.playerList.innerHTML = "";
    const students =
    state.game.players.filter(
      (user) => user.role === "student"
    );
    const studentCount =
      document.querySelector("#mpStudentCount");
    if (studentCount) {
      studentCount.textContent = students.length;
    }
    state.game.players
      .filter((user) => user.role === "student")
      .forEach((user) => {
      const chip = document.createElement("span");
      chip.className = "mp-chip mp-player-chip";
      chip.style.setProperty("--player-color", playerColor(user.id));

      const marker = document.createElement("span");
      marker.className = "mp-player-color-dot";
      marker.setAttribute("aria-hidden", "true");

      const name = document.createElement("span");
      name.textContent = user.username;

      chip.append(marker, name);
      if (roleIsTeacher() && state.game.phase === "setup") {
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

  function bindHeaderPlayerToggle() {
    els.headerPlayersButton?.addEventListener("click", event => {
      event.stopPropagation();
      const isOpen = !els.headerPlayersCard.hidden;
      els.headerPlayersCard.hidden = isOpen;
      els.headerPlayersButton.setAttribute(
        "aria-expanded",
        String(!isOpen)
      );
    });
  }

  function bindPlayerOutsideClick() {
    document.addEventListener("click", event => {
      if (
        !els.headerPlayersCard ||
        els.headerPlayersCard.hidden
      ) {
        return;
      }
      if (
        !event.target.closest(".mp-header-players-wrapper")
      ) {
        els.headerPlayersCard.hidden = true;
        els.headerPlayersButton?.setAttribute(
          "aria-expanded",
          "false"
        );
      }
    });
  }

  return {
    studentPlayers, playerColor, renderHeaderPlayers, renderAssignments,
    bindHeaderPlayerToggle, bindPlayerOutsideClick,
  };
}
