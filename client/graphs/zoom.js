// 0% is this view's fitted scale; 100% is its maximum magnification.
export function createFitZoom(fitScale = 1, maxScale = 1.5) {
  return {
    fitScale,
    maxScale,
    userZoom: 0
  };
}

export function setUserZoom(zoom, value) {
  zoom.userZoom =
    Math.round(
      Math.max(
        0,
        Math.min(
          1,
          Number.isFinite(Number(value)) ? Number(value) : 0
        )
      ) * 10000
    ) / 10000;
}

export function actualZoom(zoom) {
  const fitScale = Math.max(0.01, zoom.fitScale);
  const maxScale = Math.max(fitScale, zoom.maxScale);

  return fitScale +
    (maxScale - fitScale) * zoom.userZoom;
}
export function fitZoomToElements(zoom, viewport, content, selector, scale = 1) {
  if (!viewport?.clientWidth || !viewport.clientHeight) return false;
  const rects = [...content.querySelectorAll(selector)].map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
  if (!rects.length) return false;
  const width = (Math.max(...rects.map(r => r.right)) - Math.min(...rects.map(r => r.left))) / scale;
  const height = (Math.max(...rects.map(r => r.bottom)) - Math.min(...rects.map(r => r.top))) / scale;
  zoom.fitScale = Math.max(0.01, Math.min(1, (viewport.clientWidth - 48) / width, (viewport.clientHeight - 48) / height));
  return true;
}

export function userZoomForScale(zoom, scale) {
  const fit = Math.max(0.01, zoom.fitScale);
  const max = Math.max(fit, zoom.maxScale);
  return max > fit ? (scale - fit) / (max - fit) : 0;
}

// Coalesce pinch events into one viewport update per animation frame.
// Ordinary two-finger scrolling takes only the pan path.
export function bindZoomWheel(viewport, getZoom, applyUserZoom) {
  let pending = null;
  let frame = null;
  const wheel = event => {
    if (!event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      viewport.scrollLeft += event.deltaX;
      viewport.scrollTop += event.deltaY;
      return;
    }
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 30 : event.deltaMode === 2 ? viewport.clientHeight : 1);
    pending = { delta: (pending?.delta || 0) + pixels, clientX: event.clientX, clientY: event.clientY };
    if (frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      const change = pending;
      pending = null;
      if (!viewport.isConnected) return;
      const zoom = getZoom();
      if (!zoom) return;
      const nextScale = actualZoom(zoom) * Math.exp(-change.delta * 0.0015);
      applyUserZoom(userZoomForScale(zoom, nextScale), change);
    });
  };
  viewport.addEventListener("wheel", wheel, { passive: false });
  return () => { viewport.removeEventListener("wheel", wheel); if (frame !== null) cancelAnimationFrame(frame); pending = null; };
}
