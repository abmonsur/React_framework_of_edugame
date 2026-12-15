import { eventTarget } from "./eventTarget";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
// originX/Y is the dragged element's client top-left at pointerdown; fromBoard marks a
// piece already on the board (it moves in place), fromSlot the slot it was embedded in.
export interface Gesture { pointerId: number; kind: "piece" | "connector" | "relation" | "event"; id: string; startX: number; startY: number; x: number; y: number; moved: boolean; over: string | null; originX: number; originY: number; fromBoard: boolean; fromSlot: string | null }
// Drop target for a piece released over the Node Pieces tray: take it off the board.
export const TRAY = "\u0000tray";
export type Commit = Pick<Gesture, "kind" | "id" | "over" | "x" | "y"> & Partial<Omit<Gesture, "kind" | "id" | "over" | "x" | "y">>;
export function usePuzzlePointer(root: RefObject<HTMLElement | null>, enabled: boolean, commit: (gesture: Commit) => void, interaction: (value: boolean) => boolean | void) {
  const live = useRef<Gesture | null>(null); const [gesture, setGesture] = useState<Gesture | null>(null); const [selected, setSelected] = useState<string | null>(null);
  const [selectedEvent,setEvent] = useState<string | null>(null);
  const callbacks = useRef({ enabled, commit, interaction }); callbacks.current = { enabled, commit, interaction };
  const inside = (rect: DOMRect | undefined, x: number, y: number) => Boolean(rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);
  const hit = (kind: Gesture["kind"], x: number, y: number) => {
    const host = root.current; if (!host) return null;
    if (kind === "event") return eventTarget(host,x,y);
    if (inside(host.querySelector(".puzzle-argument-column")?.getBoundingClientRect(), x, y)) return TRAY;
    return inside(host.querySelector(".puzzle-board-viewport")?.getBoundingClientRect(), x, y) ? "" : null;
  };
  const select = (id: string | null) => {
    setEvent(null);
    if (!selected || !id) { setSelected(id); return; }
    setSelected(null);
    if (callbacks.current.enabled) callbacks.current.commit({kind:"connector", id:selected, over:id, x:0, y:0});
  };
  const cancel = () => {
    const old = live.current;
    live.current = null;
    setGesture(null);
    setSelected(null);
    setEvent(null);
    callbacks.current.interaction(false);
    if (old && root.current?.hasPointerCapture(old.pointerId)) root.current.releasePointerCapture(old.pointerId);
  };
  const move = (event: { pointerId: number; clientX: number; clientY: number }) => {
    const old = live.current; if (!old || old.pointerId !== event.pointerId) return;
    const next = { ...old, x: event.clientX, y: event.clientY, moved: old.moved || Math.hypot(event.clientX-old.startX,event.clientY-old.startY) >= 6, over: hit(old.kind,event.clientX,event.clientY) };
    live.current = next; setGesture(next);
  };
  const start = (event: ReactPointerEvent, kind: Gesture["kind"], id: string) => {
    if (!callbacks.current.enabled || event.button !== 0 || live.current) return;
    if (callbacks.current.interaction(true) === false) return;
    event.preventDefault(); event.stopPropagation(); setEvent(null); if (kind !== "piece") select(null);
    const element = event.currentTarget as Element; const origin = element.getBoundingClientRect();
    const next: Gesture = { pointerId: event.pointerId, kind, id, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: kind === "connector" || kind === "relation", over: null, originX: origin.left, originY: origin.top, fromBoard: Boolean(element.closest("[data-puzzle-board]")), fromSlot: element.closest<HTMLElement>("[data-accept-argument-id]")?.dataset.acceptArgumentId || null };
    live.current = next; setGesture(next);
    try { root.current?.setPointerCapture(event.pointerId); } catch { /* Synthetic pointers cannot capture. */ }
  };
  const finish = (event: ReactPointerEvent) => {
    const old = live.current; if (!old || old.pointerId !== event.pointerId) return;
    const next = { ...old, x: event.clientX, y: event.clientY, over: hit(old.kind,event.clientX,event.clientY) };
    live.current = null; setGesture(null);
    if (callbacks.current.enabled) {
      if (!next.moved && next.kind === "piece") select(next.fromBoard ? next.id : null);
      else if (next.over !== null) {
        select(null);
        callbacks.current.commit(next);
      }
    }
    callbacks.current.interaction(false);
    if (root.current?.hasPointerCapture(next.pointerId)) root.current.releasePointerCapture(next.pointerId);
  };
  const moveRef = useRef(move); moveRef.current = move;
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") cancel(); };
    const scroll = () => { const current = live.current; if (current) moveRef.current({ pointerId: current.pointerId, clientX: current.x, clientY: current.y }); };
    const blur = () => cancel();
    document.addEventListener("keydown", escape); document.addEventListener("scroll", scroll, true); window.addEventListener("resize", scroll); window.addEventListener("blur", blur);
    return () => { document.removeEventListener("keydown", escape); document.removeEventListener("scroll", scroll, true); window.removeEventListener("resize", scroll); window.removeEventListener("blur", blur); const old = live.current; live.current = null; if (old && root.current?.hasPointerCapture(old.pointerId)) root.current.releasePointerCapture(old.pointerId); };
  }, []);
  useEffect(() => { if (!enabled) cancel(); }, [enabled]);
  return { gesture, selected, select, start, cancel, selectedEvent, selectEvent: (id:string | null) => { setSelected(null); setEvent(id); }, handlers: { onPointerMove: move, onPointerUp: finish, onPointerCancel: (event: ReactPointerEvent) => { if (live.current?.pointerId === event.pointerId) cancel(); }, onLostPointerCapture: (event: ReactPointerEvent) => { if (live.current?.pointerId === event.pointerId) cancel(); } } };
}
