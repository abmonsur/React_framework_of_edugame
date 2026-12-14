import type { Point, Rect } from "./geometry";
// A shared ceiling keeps boards readable without making a compact graph wider
// than its viewport.
export const MAX_SCALE = 1.5;
export function userZoom(value: number) { return Math.round(Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 10000) / 10000; }
export function actualZoom(fit: number, user: number) { fit = Math.max(.01, fit); return fit + (Math.max(fit, MAX_SCALE) - fit) * user; }
export function userZoomForScale(fit: number, scale: number) { fit = Math.max(.01, fit); return MAX_SCALE > fit ? (scale - fit) / (MAX_SCALE - fit) : 0; }
export function fittedScale(width: number, height: number, contentWidth: number, contentHeight: number) { return Math.max(.01, Math.min(MAX_SCALE, (width - 48) / contentWidth, (height - 48) / contentHeight)); }
export function focalPoint(rect: Rect, width: number, height: number, scroll: Point, scale: number, client?: Point) {
    const inside = client && Number.isFinite(client.x) && Number.isFinite(client.y) && client.x >= rect.left && client.x <= rect.left + rect.width && client.y >= rect.top && client.y <= rect.top + rect.height;
    const offset = inside ? { x: client.x - rect.left, y: client.y - rect.top } : { x: width / 2, y: height / 2 };
    return { board: { x: (scroll.x + offset.x) / scale, y: (scroll.y + offset.y) / scale }, offset };
}
export function focalScroll(focus: ReturnType<typeof focalPoint>, scale: number): Point { return { x: Math.max(0, focus.board.x * scale - focus.offset.x), y: Math.max(0, focus.board.y * scale - focus.offset.y) }; }
