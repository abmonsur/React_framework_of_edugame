// The compatibility island owns these scrollers. React never reads or edits
// board contents; this adapter only preserves browser viewports across hiding.
export function createGameplayViewportBoundary({ state, getActiveTab, workspace }) {
  const views = new Map();
  let generation = 0;
  const key = () => `${state.game?.id}:${state.game?.phase}:${getActiveTab()}`;
  function remember() {
    if (!state.game || workspace.hidden) return;
    const scrollers = [...document.querySelectorAll("#mpGameWorkspace [id], #mpPrivateBoardPanel [id]")]
      .filter(element => !element.closest("[data-react-slot]") && element.clientHeight && (element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth));
    views.set(key(), {
      scrollers: scrollers.map(element => ({ element, left: element.scrollLeft, top: element.scrollTop })),
      left: window.scrollX, top: window.scrollY,
    });
  }
  function restore() {
    const selected = key(); const version = ++generation;
    const view = views.get(selected);
    if (!view) return;
    // Allow the legacy ResizeObservers to size a revealed island first.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (version !== generation || selected !== key() || workspace.hidden) return;
      for (const { element, left, top } of view.scrollers) {
        if (element.isConnected && element.clientHeight) { element.scrollLeft = left; element.scrollTop = top; }
      }
      window.scrollTo(view.left, view.top);
    }));
  }
  function clear() { generation++; views.clear(); }
  return { remember, restore, clear };
}
