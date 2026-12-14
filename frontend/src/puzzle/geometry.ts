// Exact private-board formulas from client/graphs/geometry.js (refactor baseline).
// Pure values only: measurement and React rendering live outside this module.
export interface Point { x: number; y: number }
export interface Rect { left: number; top: number; width: number; height: number }
export function connectionAnchorPoint(rect: Rect, index: number, total: number): Point {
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

export function relativePoint(clientX: number, clientY: number, parentRect: Rect, scale = 1): Point {
  return {
    x: (clientX - parentRect.left) / scale,
    y: (clientY - parentRect.top) / scale,
  };
}

export function pointRect(point: Point): Rect {
  return {
    left: point.x,
    top: point.y,
    width: 0,
    height: 0,
  };
}

export function rectCenter(rect: Rect): Point {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export function rectAnchor(rect: Rect, toward: Point, gap: number): Point {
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

export function edgeCurve(start: Point, end: Point, role: string) {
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

export function pointOnCubic(start: Point, controlOne: Point, controlTwo: Point, end: Point, t: number): Point {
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


export function relativeRect(rect: Rect, parent: Rect, scale: number): Rect {
  return { left: (rect.left-parent.left)/scale, top: (rect.top-parent.top)/scale, width: rect.width/scale, height: rect.height/scale };
}
export function graphEdge(id: string, role: string, action: Rect, argument: Rect, initialGrid: boolean, lane = 0) {
  const source = initialGrid && role === "agent" ? argument : action;
  const target = initialGrid && role === "agent" ? action : argument;
  const start = rectAnchor(source, rectCenter(target), 8);
  const end = rectAnchor(target, rectCenter(source), 8);
  const base = edgeCurve(start,end,role);
  // Connections leaving the same event use separate curved lanes. This keeps
  // arrowheads and the labels placed on those arrows from sitting on top of one
  // another when several puzzle pieces are attached to one event.
  const dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx, dy) || 1;
  const laneOffset = lane * 28;
  const normal = { x: -dy / length, y: dx / length };
  const controlOne = { x: base.controlOne.x + normal.x * laneOffset, y: base.controlOne.y + normal.y * laneOffset };
  const controlTwo = { x: base.controlTwo.x + normal.x * laneOffset, y: base.controlTwo.y + normal.y * laneOffset };
  return { id, end, label: pointOnCubic(start,controlOne,controlTwo,end,0.5),
    d: `M ${start.x} ${start.y} C ${controlOne.x} ${controlOne.y}, ${controlTwo.x} ${controlTwo.y}, ${end.x} ${end.y}` };
}
