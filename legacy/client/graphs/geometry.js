// Numeric geometry and SVG factories only. No application state, viewport
// policy, graph rendering or DOM measurement is owned by this module.

export function connectionAnchorPoint(rect, index, total) {
  const anchors = [
    { x: 0.5, y: 0 },
    { x: 1, y: 0.28 },
    { x: 1, y: 0.72 },
    { x: 0.5, y: 1 },
    { x: 0, y: 0.72 },
    { x: 0, y: 0.28 },
  ];

  if (total <= anchors.length) {
    const anchor = anchors[index % anchors.length];
    return {
      x: rect.left + rect.width * anchor.x,
      y: rect.top + rect.height * anchor.y,
    };
  }

  const angle = (-Math.PI / 2) + (Math.PI * 2 * index) / total;
  return {
    x: rect.left + rect.width / 2 + Math.cos(angle) * rect.width * 0.52,
    y: rect.top + rect.height / 2 + Math.sin(angle) * rect.height * 0.52,
  };
}

export function relativePoint(clientX, clientY, parentRect, scale = 1) {
  return {
    x: (clientX - parentRect.left) / scale,
    y: (clientY - parentRect.top) / scale,
  };
}

export function pointRect(point) {
  return {
    left: point.x,
    top: point.y,
    width: 0,
    height: 0,
  };
}

export function rectCenter(rect) {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export function rectAnchor(rect, toward, gap) {
  const center = rectCenter(rect);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  const length = Math.hypot(dx, dy) || 1;
  const scale = Math.min(
    rect.width / 2 / Math.max(Math.abs(dx), 0.001),
    rect.height / 2 / Math.max(Math.abs(dy), 0.001),
  );

  return {
    x: center.x + (dx * scale) + (dx / length) * gap,
    y: center.y + (dy * scale) + (dy / length) * gap,
  };
}

export function edgeCurve(start, end, role) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const bend = role === "agent" || role === "time" ? 0 : Math.min(34, Math.abs(dx) * 0.16);
  const vertical = role === "agent" || role === "time";

  if (vertical) {
    return {
      controlOne: { x: start.x, y: start.y + dy * 0.45 },
      controlTwo: { x: end.x, y: end.y - dy * 0.45 },
    };
  }

  return {
    controlOne: { x: start.x + dx * 0.48, y: start.y - bend },
    controlTwo: { x: end.x - dx * 0.48, y: end.y - bend },
  };
}

export function pointOnCubic(start, controlOne, controlTwo, end, t) {
  const oneMinusT = 1 - t;
  return {
    x: oneMinusT ** 3 * start.x
      + 3 * oneMinusT ** 2 * t * controlOne.x
      + 3 * oneMinusT * t ** 2 * controlTwo.x
      + t ** 3 * end.x,
    y: oneMinusT ** 3 * start.y
      + 3 * oneMinusT ** 2 * t * controlOne.y
      + 3 * oneMinusT * t ** 2 * controlTwo.y
      + t ** 3 * end.y,
  };
}

export function pointInRect(x, y, rect) {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function submissionRectCenter(rect) {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export function submissionMidpoint(left, right) {
  return {
    x: (left.x + right.x) / 2,
    y: (left.y + right.y) / 2,
  };
}

export function submissionRectAnchor(rect, toward, gap) {
  const center = submissionRectCenter(rect);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  const length = Math.hypot(dx, dy) || 1;
  const scale = Math.min(
    rect.width / 2 / Math.max(Math.abs(dx), 0.001),
    rect.height / 2 / Math.max(Math.abs(dy), 0.001),
  );
  return {
    x: center.x + (dx * scale) + (dx / length) * gap,
    y: center.y + (dy * scale) + (dy / length) * gap,
  };
}

export function submissionConnectionAnchorPoint(rect, index, total) {
  const anchors = [
    { x: 0.5, y: 0 },
    { x: 1, y: 0.28 },
    { x: 1, y: 0.72 },
    { x: 0.5, y: 1 },
    { x: 0, y: 0.72 },
    { x: 0, y: 0.28 },
  ];

  if (total <= anchors.length) {
    const anchor = anchors[index % anchors.length];
    return {
      x: rect.left + rect.width * anchor.x,
      y: rect.top + rect.height * anchor.y,
    };
  }

  const angle = (-Math.PI / 2) + (Math.PI * 2 * index) / total;
  return {
    x: rect.left + rect.width / 2 + Math.cos(angle) * rect.width * 0.52,
    y: rect.top + rect.height / 2 + Math.sin(angle) * rect.height * 0.52,
  };
}

export function submissionEdgeCurve(start, end, role) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const vertical = role === "agent" || role === "time";
  const bend = vertical ? 0 : Math.min(34, Math.abs(dx) * 0.16);
  if (vertical) {
    return {
      controlOne: { x: start.x, y: start.y + dy * 0.45 },
      controlTwo: { x: end.x, y: end.y - dy * 0.45 },
    };
  }
  return {
    controlOne: { x: start.x + dx * 0.48, y: start.y - bend },
    controlTwo: { x: end.x - dx * 0.48, y: end.y - bend },
  };
}

export function submissionPointOnCubic(start, controlOne, controlTwo, end, t) {
  const oneMinusT = 1 - t;
  return {
    x: oneMinusT ** 3 * start.x
      + 3 * oneMinusT ** 2 * t * controlOne.x
      + 3 * oneMinusT * t ** 2 * controlTwo.x
      + t ** 3 * end.x,
    y: oneMinusT ** 3 * start.y
      + 3 * oneMinusT ** 2 * t * controlOne.y
      + 3 * oneMinusT * t ** 2 * controlTwo.y
      + t ** 3 * end.y,
  };
}

export function createSvgElement(tag, attrs = {}) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
  return node;
}

export function appendSvgArrowMarker(defs, id, fill, orient = "auto") {
  const marker = createSvgElement("marker", {
    id,
    viewBox: "0 0 10 10",
    refX: "8",
    refY: "5",
    markerWidth: "6",
    markerHeight: "6",
    orient,
  });
  marker.append(createSvgElement("path", {
    d: "M 0 0 L 10 5 L 0 10 z",
    fill,
  }));
  defs.append(marker);
}

export function clampNumber(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function pointInDomRect(x, y, rect) {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

// Viewport focus math consumes rendered rectangles; it never measures DOM.
export function unionFocusRects(rects) {
  const valid = rects.filter(rect => rect && [rect.left, rect.top, rect.width, rect.height].every(Number.isFinite)
    && rect.width >= 0 && rect.height >= 0 && (rect.width || rect.height));
  if (!valid.length) return null;
  const left = Math.min(...valid.map(rect => rect.left));
  const top = Math.min(...valid.map(rect => rect.top));
  const right = Math.max(...valid.map(rect => rect.left + rect.width));
  const bottom = Math.max(...valid.map(rect => rect.top + rect.height));
  if (![left, top, right, bottom, right - left, bottom - top].every(Number.isFinite)) return null;
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

export function graphFocusAdjustment(region, viewport, zoom, minZoom, padding = 16, maxZoom = zoom) {
  if (!region || !viewport || ![region.left, region.top, region.width, region.height,
    viewport.left, viewport.top, viewport.width, viewport.height, zoom, minZoom, maxZoom, padding,
    region.left + region.width, region.top + region.height].every(Number.isFinite)
    || viewport.width <= 0 || viewport.height <= 0 || region.width < 0 || region.height < 0
    || zoom <= 0 || minZoom <= 0 || maxZoom <= 0) return null;
  const inset = Math.max(0, Math.min(padding, viewport.width / 4, viewport.height / 4));
  const width = viewport.width - 2 * inset;
  const height = viewport.height - 2 * inset;
  const fit = Math.min(1, region.width ? width / region.width : 1, region.height ? height / region.height : 1);
  const nextZoom = Math.min(zoom, maxZoom, Math.max(minZoom, zoom * fit));
  const delta = (start, size, visibleStart, visibleSize) => {
    if (size > visibleSize) return start + size / 2 - visibleStart - visibleSize / 2;
    if (start < visibleStart) return start - visibleStart;
    if (start + size > visibleStart + visibleSize) return start + size - visibleStart - visibleSize;
    return 0;
  };
  return {
    zoom: nextZoom,
    dx: delta(region.left, region.width, viewport.left + inset, width),
    dy: delta(region.top, region.height, viewport.top + inset, height),
  };
}
