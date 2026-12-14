import type { GraphNode } from "@mosaic/shared";
import type { Point, Rect } from "../puzzle/geometry";

export type GraphEdgeLike = { source: string; target: string };
export type NodeSize = { width: number; height: number };
const PAD = 48, COLUMN_GAP = 128, ROW_GAP = 56;

const fallbackSize = (node: GraphNode): NodeSize => {
  // Used only for the first paint; ResizeObserver supplies the actual wrapped size.
  const lines = Math.max(1, Math.ceil((node.label || "").length / 20));
  return { width: Math.min(280, Math.max(150, 112 + Math.min(168, (node.label || "").length * 5))), height: 74 + (lines - 1) * 20 };
};

/** Cycles share an SCC rank, avoiding the old fixed-grid overlap and rank loops. */
function ranks(ids: string[], edges: GraphEdgeLike[]) {
  const outgoing = new Map(ids.map(id => [id, [] as string[]]));
  for (const edge of edges) if (outgoing.has(edge.source) && outgoing.has(edge.target)) outgoing.get(edge.source)!.push(edge.target);
  for (const list of outgoing.values()) list.sort();
  let index = 0, componentCount = 0; const stack: string[] = [], onStack = new Set<string>(), indexes = new Map<string, number>(), low = new Map<string, number>(), component = new Map<string, number>();
  const visit = (id: string) => { indexes.set(id, index); low.set(id, index++); stack.push(id); onStack.add(id); for (const next of outgoing.get(id) || []) { if (!indexes.has(next)) { visit(next); low.set(id, Math.min(low.get(id)!, low.get(next)!)); } else if (onStack.has(next)) low.set(id, Math.min(low.get(id)!, indexes.get(next)!)); } if (low.get(id) === indexes.get(id)) { let next: string; do { next = stack.pop()!; onStack.delete(next); component.set(next, componentCount); } while (next !== id); componentCount++; } };
  ids.forEach(id => { if (!indexes.has(id)) visit(id); });
  const incoming = Array.from({ length: componentCount }, () => new Set<number>()), out = Array.from({ length: componentCount }, () => new Set<number>());
  for (const edge of edges) { const a = component.get(edge.source), b = component.get(edge.target); if (a !== undefined && b !== undefined && a !== b) { out[a].add(b); incoming[b].add(a); } }
  const ready = [...Array(componentCount).keys()].filter(id => !incoming[id].size).sort((a,b) => a-b), levels = Array(componentCount).fill(0);
  while (ready.length) { const current = ready.shift()!; [...out[current]].sort((a,b) => a-b).forEach(next => { levels[next] = Math.max(levels[next], levels[current] + 1); incoming[next].delete(current); if (!incoming[next].size) ready.push(next); }); ready.sort((a,b) => a-b); }
  return new Map(ids.map(id => [id, levels[component.get(id)!]]));
}

/** Deterministic, dimension-aware layout for generated (non-draggable) boards. */
export function collaborativeLayout(nodes: GraphNode[], viewportWidth: number, edges: GraphEdgeLike[] = [], measured = new Map<string, NodeSize>()) {
  const ordered = [...nodes].sort((a,b) => a.id.localeCompare(b.id)), level = ranks(ordered.map(node => node.id), edges), layers = new Map<number, GraphNode[]>();
  ordered.forEach(node => { const rank = level.get(node.id) || 0; layers.set(rank, [...(layers.get(rank) || []), node]); });
  const layerIds = [...layers.keys()].sort((a,b) => a-b), sizes = new Map(ordered.map(node => [node.id, measured.get(node.id) || fallbackSize(node)])), positions = new Map<string, Point>(), rects = new Map<string, Rect>();
  let x = PAD;
  for (const rank of layerIds) { const members = layers.get(rank)!, columnWidth = Math.max(...members.map(node => sizes.get(node.id)!.width)); let y = PAD; for (const node of members) { const size = sizes.get(node.id)!, left = x + (columnWidth - size.width) / 2; rects.set(node.id, { left, top: y, ...size }); positions.set(node.id, { x: left + size.width / 2, y: y + size.height / 2 }); y += size.height + ROW_GAP; } x += columnWidth + COLUMN_GAP; }
  return { positions, rects, sizes, width: Math.max(viewportWidth, x - COLUMN_GAP + PAD), height: Math.max(420, ...[...rects.values()].map(rect => rect.top + rect.height + PAD)) };
}
