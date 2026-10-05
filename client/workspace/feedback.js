// Feedback functions receive their DOM/state dependencies from the entries.

export function createPuzzleFeedback(els, state) {
  function setStatus(message) {
    els.loadStatus.textContent = message;
  }

  function setScore(value) {
    state.score = value;
    els.score.textContent = String(value);
  }

  return { setStatus, setScore };
}

export function createMultiplayerFeedback(els) {
  let toastTimer = null;

  function showToast(message) {
    if (!els.toast) return;
    els.toastMessage.textContent = message;
    els.toast.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { els.toast.hidden = true; }, 12000);
  }

  function setStatus(message, isError = false) {
    els.status.textContent = message || "";
    els.status.classList.toggle("error", isError);
    // The page status line is hidden behind an open auth modal, so mirror it there.
    [[els.loginDialog, els.loginDialogStatus], [els.registerDialog, els.registerDialogStatus]]
      .forEach(([dialog, line]) => {
        if (dialog?.open && line) {
          line.textContent = message || "";
          line.classList.toggle("error", isError);
        }
      });
  }

  function updateBuildBadge() {
    if (!els.buildBadge) return;
    els.buildBadge.hidden = true;
    els.buildBadge.textContent = "";
  }

  function closeToast() {
    if (toastTimer) window.clearTimeout(toastTimer);
    els.toast.hidden = true;
  }

  return { setStatus, showToast, closeToast, updateBuildBadge };
}

export function sharedServerStatus(prefix) {
  // Deployment diagnostics hidden from end users; restore if needed for debugging.
  // const api = state.apiBase || window.location.origin;
  // const serverBuild = state.apiInfo?.build || "unknown";
  // const source = state.apiInfo?.root ? ` Source ${state.apiInfo.root}.` : "";
  // return `${prefix} API ${api}. Client ${CLIENT_BUILD_ID}; server ${serverBuild}.${source}`;
  return prefix;
}
