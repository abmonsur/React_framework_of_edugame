import { connectionAnchorPoint, graphEdge, pointRect, relativePoint, relativeRect, type Rect } from "./geometry";
import type { Connector, Geometry } from "./types";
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
    const pieces = new Map([...layout.querySelectorAll<HTMLElement>(".argument-piece")].map(piece => [piece.dataset.argumentId, piece]));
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
    return { viewBox: `0 0 ${bounds.width / scale} ${bounds.height / scale}`, edges: measurements.map(edge => graphEdge(edge.id, edge.role, edge.action, edge.argument, board.classList.contains("initial-proposal-grid"))) };
}
