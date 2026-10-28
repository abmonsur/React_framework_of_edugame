export function createChat({
  state, els, api, renderGame, setStatus, roleIsTeacher, userName, phaseLabel,
  formData, resetForm, syncLayoutAfterChatDockChange,
}) {
  function renderChat() {
    if (window.mosaicReactBridge?.ownsDiscussion) return;
    const show = phaseAllowsChat(state.game.phase);
    els.chatPanel.hidden = !show;
    syncChatDockState(show);
    if (!show) return;
    let lastDividerPhase = null;
    const fragment = document.createDocumentFragment();
    state.game.chat.forEach((message) => {
      if (message.phase !== lastDividerPhase) {
        const divider = document.createElement("div");
        divider.className = "mp-chat-divider";
        const label = document.createElement("span");
        label.textContent = phaseLabel(message.phase);
        divider.append(label);
        fragment.append(divider);
        lastDividerPhase = message.phase;
      }
      const author = (state.game.players || []).find((player) => player.id === message.userId);
      const item = document.createElement("div");
      item.className = "mp-chat-message";

      const meta = document.createElement("div");
      meta.className = "mp-chat-message-meta";
      const authorName = document.createElement("strong");
      authorName.textContent = userName(message.userId);
      meta.append(authorName);
      if (author?.role === "teacher") {
        const teacherBadge = document.createElement("small");
        teacherBadge.className = "mp-role-badge";
        teacherBadge.textContent = "teacher";
        authorName.append(" ", teacherBadge);
      }
      if (roleIsTeacher()) {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "mp-chat-delete-button";
        deleteButton.dataset.chatDeleteId = message.id;
        deleteButton.setAttribute("aria-label", `Delete chat from ${userName(message.userId)}`);
        deleteButton.title = "Delete chat";
        deleteButton.textContent = "x";
        meta.append(deleteButton);
      }

      const text = document.createElement("span");
      text.textContent = message.message;
      item.append(meta, text);
      fragment.append(item);
    });
    const nearBottom = els.chatLog.scrollHeight - els.chatLog.scrollTop - els.chatLog.clientHeight < 40;
    els.chatLog.innerHTML = "";
    if (state.game.chat.length) {
      els.chatLog.append(fragment);
    } else {
      const empty = document.createElement("p");
      empty.textContent = "No messages yet.";
      els.chatLog.append(empty);
    }
    // Follow new messages only when already at the bottom; don't yank the view
    // away from someone reading history.
    if (nearBottom) els.chatLog.scrollTop = els.chatLog.scrollHeight;
  }

  async function deleteChat(chatId, button = null) {
    if (!roleIsTeacher() || !state.game?.id || !chatId) return;
    if (button) button.disabled = true;
    try {
      const { game } = await api(`/api/games/${state.game.id}/chat/${encodeURIComponent(chatId)}`, {
        method: "DELETE",
      });
      state.game = game;
      renderGame();
      setStatus("Chat deleted.");
    } finally {
      if (button) button.disabled = false;
    }
  }

  function setChatCollapsed(collapsed) {
    state.chatCollapsed = Boolean(collapsed);
    syncChatDockState(phaseAllowsChat(state.game?.phase));
  }

  function syncChatDockState(show) {
    const docked = Boolean(show);
    const collapsed = Boolean(docked && state.chatCollapsed);
    const wasDocked = document.body.classList.contains("mp-chat-docked");
    const wasCollapsed = document.body.classList.contains("mp-chat-collapsed");

    document.body.classList.toggle("mp-chat-docked", docked);
    document.body.classList.toggle("mp-chat-collapsed", collapsed);
    if (els.chatBody) els.chatBody.hidden = collapsed;
    if (els.chatToggleButton) {
      els.chatToggleButton.hidden = !docked;
      els.chatToggleButton.textContent = collapsed ? "‹" : "›";
      els.chatToggleButton.setAttribute("aria-expanded", String(!collapsed));
      els.chatToggleButton.setAttribute("aria-label", collapsed ? "Show discussion" : "Hide discussion");
      els.chatToggleButton.title = collapsed ? "Show discussion" : "Hide discussion";
    }

    if (wasDocked !== docked || wasCollapsed !== collapsed) {
      syncLayoutAfterChatDockChange();
    }
  }

  function phaseAllowsChat(phase) {
    return ["collaborative_construction", "scoring_discussion", "corrections", "final_results"].includes(phase);
  }

  function bindChatToggle() {
    if (window.mosaicReactBridge?.ownsDiscussion) return;
    els.chatToggleButton?.addEventListener("click", () => {
      setChatCollapsed(!state.chatCollapsed);
    });

  }

  function bindChatMessages() {
    if (window.mosaicReactBridge?.ownsDiscussion) return;
    els.chatForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = formData(els.chatForm);
      if (!data.message) return;
      const { game } = await api(`/api/games/${state.game.id}/chat`, {
        method: "POST",
        body: { message: data.message },
      });
      state.game = game;
      resetForm(els.chatForm);
      renderGame();
    });
    els.chatLog?.addEventListener("click", (event) => {
      const button = event.target instanceof Element
        ? event.target.closest("[data-chat-delete-id]")
        : null;
      if (!button) return;
      deleteChat(button.dataset.chatDeleteId, button).catch((error) => setStatus(error.message, true));
    });
  }

  return { renderChat, deleteChat, setChatCollapsed, syncChatDockState, phaseAllowsChat,
    bindChatToggle, bindChatMessages };
}
