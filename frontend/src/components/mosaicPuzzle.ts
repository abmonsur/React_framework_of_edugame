// Geometry for the phase-progress background: a 1200×600 "MOSAIC" artwork cut into
// `count` jigsaw pieces — one centre piece (covering the middle of the word, so the word
// only reads once it arrives) surrounded by `count - 1` wedges. Shared edges get
// interlocking tabs; each edge is built once and reversed for the neighbouring piece.

export const ART_WIDTH = 1200;
export const ART_HEIGHT = 600;
const CENTER = { x: ART_WIDTH / 2, y: ART_HEIGHT / 2 };
/** Half-size of the centre piece: covers the "SA" of MOSAIC. */
const INNER = { hw: 180, hh: 120 };
const OUTER = { hw: ART_WIDTH / 2, hh: ART_HEIGHT / 2 };

type Point = { x: number; y: number };
/** One cubic segment [start, control1, control2, end]; straight lines use their endpoints as controls. */
type Cubic = [Point, Point, Point, Point];
type Edge = Cubic[];

export interface MosaicPiece {
  /** SVG path in artwork coordinates. */
  path: string;
  /** Point used as the rotation origin while the piece flies in. */
  centroid: Point;
  /** Unit vector pointing away from the artwork centre; outer pieces fly in along it. */
  direction: Point;
  middle: boolean;
}

const line = (a: Point, b: Point): Cubic => [a, a, b, b];
const reverse = (edge: Edge): Edge => [...edge].reverse().map(([a, b, c, d]) => [d, c, b, a] as Cubic);

/** A straight edge with a jigsaw knob in the middle; `sign` picks which side the knob bulges to. */
function tabbedEdge(p: Point, q: Point, sign: 1 | -1): Edge {
  const dx = q.x - p.x, dy = q.y - p.y, length = Math.hypot(dx, dy);
  if (length < 70) return [line(p, q)];
  const u = { x: dx / length, y: dy / length }, n = { x: -u.y * sign, y: u.x * sign };
  const at = (along: number, out: number): Point => ({ x: p.x + u.x * along + n.x * out, y: p.y + u.y * along + n.y * out });
  const s = Math.min(length, 220), m = length / 2;
  const neckIn = at(m - 0.12 * s, 0), top = at(m, 0.2 * s), neckOut = at(m + 0.12 * s, 0);
  return [
    line(p, neckIn),
    [neckIn, at(m - 0.06 * s, 0.04 * s), at(m - 0.2 * s, 0.2 * s), top],
    [top, at(m + 0.2 * s, 0.2 * s), at(m + 0.06 * s, 0.04 * s), neckOut],
    line(neckOut, q),
  ];
}

/** Where a ray from the centre at `angle` leaves a centred rectangle of the given half-size. */
function rayHit(angle: number, box: { hw: number; hh: number }): Point {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const t = Math.min(dx ? box.hw / Math.abs(dx) : Infinity, dy ? box.hh / Math.abs(dy) : Infinity);
  return { x: CENTER.x + dx * t, y: CENTER.y + dy * t };
}

const TAU = Math.PI * 2;
const norm = (angle: number) => ((angle % TAU) + TAU) % TAU;
const angleOf = (point: Point) => norm(Math.atan2(point.y - CENTER.y, point.x - CENTER.x));
const corners = (box: { hw: number; hh: number }) => [
  { x: CENTER.x + box.hw, y: CENTER.y + box.hh }, { x: CENTER.x - box.hw, y: CENTER.y + box.hh },
  { x: CENTER.x - box.hw, y: CENTER.y - box.hh }, { x: CENTER.x + box.hw, y: CENTER.y - box.hh },
];
/** Rectangle corners strictly between two angles, walking clockwise (increasing angle in screen space). */
function cornersBetween(box: { hw: number; hh: number }, from: number, to: number) {
  const span = norm(to - from) || TAU;
  return corners(box).map(point => ({ point, offset: norm(angleOf(point) - from) })).filter(entry => entry.offset > 1e-6 && entry.offset < span - 1e-6).sort((a, b) => a.offset - b.offset).map(entry => entry.point);
}

function toPath(edges: Edge[]) {
  const cubics = edges.flat();
  const f = (value: number) => Math.round(value * 10) / 10;
  return `M${f(cubics[0][0].x)} ${f(cubics[0][0].y)}` + cubics.map(([a, b, c, d]) => b === a && c === d ? `L${f(d.x)} ${f(d.y)}` : `C${f(b.x)} ${f(b.y)} ${f(c.x)} ${f(c.y)} ${f(d.x)} ${f(d.y)}`).join("") + "Z";
}

function centroidOf(edges: Edge[]): Point {
  const points = edges.flat().map(cubic => cubic[0]);
  return { x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length };
}

/** Pieces in arrival order: the `count - 1` outer wedges clockwise from the top, then the centre piece. */
export function mosaicPieces(count: number): MosaicPiece[] {
  const wedges = Math.max(1, count - 1);
  if (count < 2) return [{ path: toPath([[line({ x: 0, y: 0 }, { x: ART_WIDTH, y: 0 })], [line({ x: ART_WIDTH, y: 0 }, { x: ART_WIDTH, y: ART_HEIGHT })], [line({ x: ART_WIDTH, y: ART_HEIGHT }, { x: 0, y: ART_HEIGHT })], [line({ x: 0, y: ART_HEIGHT }, { x: 0, y: 0 })]]), centroid: CENTER, direction: { x: 0, y: -1 }, middle: true }];
  const angles = Array.from({ length: wedges }, (_, i) => norm(-Math.PI / 2 + Math.PI / wedges + (TAU * i) / wedges));
  const inner = angles.map(angle => rayHit(angle, INNER));
  const outer = angles.map(angle => rayHit(angle, OUTER));
  const rays: Edge[] = inner.map((point, i) => tabbedEdge(point, outer[i], i % 2 ? 1 : -1));

  // Inner boundary of wedge i, walked clockwise from ray i to ray i+1. Each sub-segment
  // (split at the centre piece's corners) gets its own tab, shared with the centre piece.
  const innerEdges: Edge[][] = angles.map((angle, i) => {
    const next = (i + 1) % wedges;
    const points = [inner[i], ...cornersBetween(INNER, angle, angles[next]), inner[next]];
    return points.slice(1).map((point, j) => tabbedEdge(points[j], point, (i + j) % 2 ? -1 : 1));
  });

  const pieces: MosaicPiece[] = angles.map((angle, i) => {
    const next = (i + 1) % wedges;
    const outerPoints = [outer[i], ...cornersBetween(OUTER, angle, angles[next]), outer[next]];
    const outerEdges: Edge[] = outerPoints.slice(1).map((point, j) => [line(outerPoints[j], point)]);
    const edges = [rays[i], ...outerEdges, reverse(rays[next]), ...[...innerEdges[i]].reverse().map(reverse)];
    const mid = angle + norm(angles[next] - angle) / 2;
    return { path: toPath(edges), centroid: centroidOf(edges), direction: { x: Math.cos(mid), y: Math.sin(mid) }, middle: false };
  });
  const centreEdges = innerEdges.flat();
  pieces.push({ path: toPath(centreEdges), centroid: CENTER, direction: { x: 0, y: -1 }, middle: true });
  return pieces;
}

/** Small deterministic PRNG so the tile colours are identical on every render and client. */
export function seeded(seed: number) {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 2 ** 32; };
}
