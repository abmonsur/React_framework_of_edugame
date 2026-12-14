import { connectionAnchorPoint, graphEdge, pointRect, relativePoint, relativeRect, type Rect } from "./geometry";
import type { Connector, Geometry } from "./types";
type Measurement = { id: string; role: string; action: Rect; argument: Rect };

function laneKey(rect: Rect) { return `${Math.round(rect.left)}:${Math.round(rect.top)}:${Math.round(rect.width)}:${Math.round(rect.height)}`; }
function overlapsLabel(point: { x: number; y: number }, rect: Rect) {
    // Labels are pills; reserve a conservative area so text never sits on a card.
    return point.x + 68 > rect.left && point.x - 68 < rect.left + rect.width && point.y + 20 > rect.top && point.y - 20 < rect.top + rect.height;
}
function routedEdges(measurements: Measurement[], initialGrid: boolean): Geometry["edges"] {
    const groups = new Map<string, Measurement[]>();
    for (const edge of measurements) {
        const key = laneKey(initialGrid && edge.role === "agent" ? edge.argument : edge.action);
        groups.set(key, [...(groups.get(key) || []), edge]);
    }
    const obstacles = measurements.flatMap(edge => [edge.action, edge.argument]);
    const labels: { x: number; y: number }[] = [];
    return measurements.map(edge => {
        const siblings = groups.get(laneKey(initialGrid && edge.role === "agent" ? edge.argument : edge.action)) || [edge];
        const lane = siblings.indexOf(edge) - (siblings.length - 1) / 2;
        const routed = graphEdge(edge.id, edge.role, edge.action, edge.argument, initialGrid, lane);
        const dx = edge.argument.left + edge.argument.width / 2 - (edge.action.left + edge.action.width / 2);
        const dy = edge.argument.top + edge.argument.height / 2 - (edge.action.top + edge.action.height / 2);
        const length = Math.hypot(dx, dy) || 1;
        const normal = { x: -dy / length, y: dx / length };
        // Move a label out of any card or previously placed label, while keeping it
        // visibly attached to its own curve.
        const candidates = [0, 28, -28, 56, -56, 84, -84].map(offset => ({ x: routed.label.x + normal.x * offset, y: routed.label.y + normal.y * offset }));
        const label = candidates.find(point => !obstacles.some(rect => overlapsLabel(point, rect)) && !labels.some(other => Math.abs(point.x - other.x) < 128 && Math.abs(point.y - other.y) < 34)) || routed.label;
        labels.push(label);
        return { ...routed, label };
    });
}
// One read phase. Each DOM rectangle is read once; all subsequent work is pure.
export function measureGraph(board: HTMLElement, scale: number, connector: Connector | null): Geometry | null {
    const bounds = board.getBoundingClientRect();
    if (!bounds.width || !bounds.height)
        return null; // Hidden graphs retain their last valid geometry.
    const rects = new Map<Element, Rect>();
    const read = (element: Element) => { let rect = rects.get(element); if (!rect) {
        rect = relativeRect(element.getBoundingClientRect(), bounds, scale);
        rects.set(element, rect);
    } return rect; };
    const layout = board.closest(".puzzle-layout")!;
    // Reusable (version 2) cards also stay listed in the Node Pieces tray; arrows must
    // land on the board copy, so board cards are read last and win.
    const pieces = new Map([...layout.querySelectorAll<HTMLElement>(".argument-piece")].sort((a, b) => Number(board.contains(a)) - Number(board.contains(b))).map(piece => [piece.dataset.argumentId, piece]));
    const freeHandles = [...board.querySelectorAll<HTMLElement>(".graph-event-handle[data-edge-id], .graph-event-edge-anchor[data-edge-id]")];
    if (freeHandles.length) {
        const measurements = freeHandles.flatMap(source => {
            const id = source.dataset.edgeId!;
            const piece = pieces.get(source.dataset.connectedPieceId);
            let argument: Rect;
            if (connector?.argumentId === id) argument = pointRect(relativePoint(connector.x, connector.y, bounds, scale));
            else if (piece && board.contains(piece)) {
                const pieceRect = read(piece);
                const x = Number(source.dataset.targetAnchorX), y = Number(source.dataset.targetAnchorY);
                argument = Number.isFinite(x) && Number.isFinite(y) ? pointRect({ x: pieceRect.left + pieceRect.width * x, y: pieceRect.top + pieceRect.height * y }) : pieceRect;
            }
            else return [];
            return [{ id, role: source.dataset.edgeRole || "", action: read(source), argument }];
        });
        // Free-form handles are always the visual source. The legacy fixed grid
        // reverses Agent edges for its sentence layout, which does not apply here.
        return { viewBox: `0 0 ${bounds.width / scale} ${bounds.height / scale}`, edges: routedEdges(measurements, false) };
    }
    const slots = [...board.querySelectorAll<HTMLElement>(".dropzone.connected")];
    const paths = new Map([...board.querySelectorAll<SVGPathElement>("path[data-edge-id]")].map(path => [path.dataset.edgeId, path.dataset.edgeRole || ""]));
    const measurements = [...board.querySelectorAll<HTMLElement>(".event-graph-cluster .argument-branch > .argument-node[data-argument-id]")].flatMap(target => {
        const action = target.closest(".event-graph-cluster")?.querySelector(".action-node");
        const id = target.dataset.argumentId!;
        const role = paths.get(id);
        if (!action || role === undefined)
            return [];
        const slot = target.querySelector<HTMLElement>(".dropzone");
        const piece = pieces.get(slot?.dataset.connectedPieceId);
        let argument: Rect;
        if (connector?.argumentId === id)
            argument = pointRect(relativePoint(connector.x, connector.y, bounds, scale));
        else if (piece) {
            const connected = slots.filter(entry => entry.dataset.connectedPieceId === piece.dataset.argumentId);
            const anchor = connectionAnchorPoint(read(piece), Math.max(0, connected.indexOf(slot!)), connected.length);
            argument = { left: anchor.x - 4, top: anchor.y - 4, width: 8, height: 8 };
        }
        else
            argument = read(target);
        return [{ id, role, action: read(action), argument }];
    });
    return { viewBox: `0 0 ${bounds.width / scale} ${bounds.height / scale}`, edges: routedEdges(measurements, board.classList.contains("initial-proposal-grid")) };
}
