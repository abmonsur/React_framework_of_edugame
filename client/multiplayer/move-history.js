// Read-only history updates never replace the graph or its viewport.
export function renderMoveHistory(game) {
  if (window.mosaicReactBridge?.ownsCollaboration) return;
  const panel = document.querySelector("#mpRecentMoves");
  if (!panel) return;
  panel.hidden = game?.phase !== "collaborative_construction";
  const records = game?.collaborativeRecentMoves || [];
  const signature = JSON.stringify([game?.id, records]);
  if (panel.dataset.historySignature === signature) return;
  panel.dataset.historySignature = signature;
  const list = panel.querySelector("ol");
  const label = id => game?.nodes?.find(node => node.id === id)?.label
    || game?.puzzleData?.events?.find(event => event.id === id)?.trigger || id;
  const describe = change => {
    if (change.type.startsWith("event_")) return `${change.type === "event_added" ? "Added" : "Removed"} event “${label(`${change.eventId}:action`)}”`;
    if (change.type.startsWith("argument_")) {
      const action = { argument_placed: "Placed", argument_removed: "Removed", argument_replaced: "Replaced", argument_connection_changed: "Changed connection for" }[change.type];
      const piece = change.pieceId || change.previousPieceId;
      return `${action} “${label(piece)}” in ${label(change.slotId)}${change.eventId ? ` of event “${label(`${change.eventId}:action`)}”` : ""} (${change.mode || "removed"})${change.type === "argument_replaced" ? `; previously “${label(change.previousPieceId)}”` : ""}`;
    }
    return `${change.type.replaceAll("_", " ")}: ${label(change.source)} → ${label(change.target)} (${change.label})`;
  };
  const openDetails = new Set([...list.querySelectorAll("li[data-sequence] details[open]")].map(details => details.closest("li[data-sequence]").dataset.sequence));
  list.replaceChildren();
  const ordered = records.slice().sort((a, b) => b.sequence - a.sequence);
  for (const [index, move] of ordered.entries()) {
    const item = document.createElement("li");
    item.className = "mp-move-card";
    item.dataset.sequence = String(move.sequence);
    item.classList.toggle("mp-move-latest", index === 0);
    item.classList.toggle("mp-move-undone", Boolean(move.undone));
    const changes = move.changes || [];
    const header = document.createElement("div");
    header.className = "mp-move-heading";
    const player = document.createElement("strong");
    player.textContent = move.actorName;
    header.append(player);
    if (index === 0) {
      const badge = document.createElement("span");
      badge.className = "mp-move-latest-label";
      badge.textContent = "Latest";
      header.append(badge);
    }
    const metadata = document.createElement("span");
    metadata.className = "mp-move-meta";
    metadata.textContent = `Turn ${move.sequence} · ${changes.length} accepted ${changes.length === 1 ? "change" : "changes"}`;
    const summary = document.createElement("p");
    summary.className = "mp-move-summary";
    summary.textContent = changes.length
      ? changes.slice(0, 2).map(describe).join("; ") + (changes.length > 2 ? `; +${changes.length - 2} more` : "")
      : "Submitted turn without board changes";
    item.append(header, metadata, summary);
    if (move.undone) {
      const status = document.createElement("span");
      status.className = "mp-move-undo-status";
      status.textContent = move.undone.actorName ? `Undone by ${move.undone.actorName}` : "Undone";
      item.append(status);
    }
    if (changes.length > 1) {
      const details = document.createElement("details");
      details.open = openDetails.has(String(move.sequence));
      const heading = document.createElement("summary");
      heading.textContent = "Change details";
      details.append(heading);
      const entries = document.createElement("ul");
      changes.forEach(change => { const entry = document.createElement("li"); entry.textContent = describe(change); entries.append(entry); });
      details.append(entries); item.append(details);
    }
    list.append(item);
  }
  panel.querySelector("[data-history-empty]").hidden = records.length > 0;
}
