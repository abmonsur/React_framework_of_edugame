import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
// originX/Y is the dragged element's client top-left at pointerdown; fromBoard marks a
// piece already on the board (it moves in place), fromSlot the slot it was embedded in.
export interface Gesture { pointerId: number; kind: "piece" | "connector" | "relation" | "event"; id: string; startX: number; startY: number; x: number; y: number; moved: boolean; over: string | null; originX: number; originY: number; fromBoard: boolean; fromSlot: string | null }
// Drop target for a piece released over the Node Pieces tray: take it off the board.
export const TRAY = "\u0000tray";
export const EDGE = "\u0000edge:";
export type Commit = Pick<Gesture, "kind" | "id" | "over" | "x" | "y"> & Partial<Omit<Gesture, "kind" | "id" | "over" | "x" | "y">>;
export function usePuzzlePointer(root: RefObject<HTMLElement | null>, enabled: boolean, commit: (gesture: Commit) => void, interaction: (value: boolean) => boolean | void) {
  const live = useRef<Gesture | null>(null); const [gesture, setGesture] = useState<Gesture | null>(null); const [selected, setSelected] = useState<string | null>(null);
  const keyboard = useRef<string | null>(null); const [keyboardConnector, setKeyboardConnector] = useState<string | null>(null); const [feedback, setFeedback] = useState("");
  const callbacks = useRef({ enabled, commit, interaction }); callbacks.current = { enabled, commit, interaction };
  // "piece" drags resolve to a slot id, "" for an open board drop (still inside the
  // board viewport, just not over a slot — the piece should park there), TRAY over the
  // Node Pieces tray, or null anywhere else (no-op). "connector" drags always need a
  // real target piece, so they stay null outside a hit.
  const inside = (rect: DOMRect | undefined, x: number, y: number) => Boolean(rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);
  const hit = (kind: Gesture["kind"], x: number, y: number, fromBoard = false) => {
    const host = root.current; if (!host) return null;
    if (kind === "event") return inside(host.querySelector(".puzzle-board-viewport")?.getBoundingClientRect(), x, y) ? "" : null;
    if (kind === "piece" && inside(host.querySelector(".puzzle-argument-column")?.getBoundingClientRect(), x, y)) return TRAY;
    if (kind === "piece" && inside(host.querySelector(".puzzle-piece-column")?.getBoundingClientRect(), x, y)) return TRAY;
    if (kind === "piece" && !inside(host.querySelector(".puzzle-board-viewport")!.getBoundingClientRect(), x, y)) return null;
    for (const element of document.elementsFromPoint(x,y)) {
      if (kind === "piece" && !fromBoard && host.getAttribute("data-piece-relations") !== "false") {
        const edge = element.closest<HTMLElement>("[data-edge-id]");
        if (edge && host.contains(edge)) return `${EDGE}${edge.dataset.edgeId}`;
      }
      if (kind === "relation") {
        const edge = element.closest<HTMLElement>("[data-edge-id]");
        if (edge && host.contains(edge)) return `edge:${edge.dataset.edgeId}`;
        const piece = element.closest<HTMLElement>(".argument-piece");
        if (piece && host.contains(piece)) return `piece:${piece.dataset.argumentId}`;
        continue;
      }
      const target = element.closest(kind === "piece" ? ".argument-target-node" : ".argument-piece");
      if (target && host.contains(target)) return target.getAttribute("data-argument-id");
    }
    return kind === "piece" ? "" : null;
  };
  const clearKeyboard = () => { keyboard.current = null; setKeyboardConnector(null); };
  const select = (id: string | null) => {
    const source = keyboard.current;
    if (!source) { setSelected(id); return; }
    clearKeyboard(); setSelected(null);
    try {
      if (id && callbacks.current.enabled) {
        callbacks.current.commit({ kind: "connector", id: source, over: id, x: 0, y: 0 });
        setFeedback("Connection selected. Your board changes are saved through the existing workflow.");
      }
    } finally { callbacks.current.interaction(false); }
  };
  const beginConnector = (id: string) => {
    if (!callbacks.current.enabled || live.current) return;
    if (!keyboard.current && callbacks.current.interaction(true) === false) return;
    keyboard.current = id; setKeyboardConnector(id); setSelected(null);
    setFeedback("Relation selected. Tab to an argument card and press Enter or Space to connect. Escape cancels.");
  };
  const cancel = () => {
    const old = live.current; const wasKeyboard = Boolean(keyboard.current); live.current = null; clearKeyboard(); setGesture(null); setSelected(null); if (wasKeyboard) setFeedback("Connection cancelled."); callbacks.current.interaction(false);
    if (old && root.current?.hasPointerCapture(old.pointerId)) root.current.releasePointerCapture(old.pointerId);
  };
  const move = (event: { pointerId: number; clientX: number; clientY: number }) => {
    const old = live.current; if (!old || old.pointerId !== event.pointerId) return;
    const next = { ...old, x: event.clientX, y: event.clientY, moved: old.moved || Math.hypot(event.clientX-old.startX,event.clientY-old.startY) >= 6, over: hit(old.kind,event.clientX,event.clientY,old.fromBoard) };
    live.current = next; setGesture(next);
  };
  const start = (event: ReactPointerEvent, kind: Gesture["kind"], id: string) => {
    if (!callbacks.current.enabled || event.button !== 0 || live.current || keyboard.current) return;
    if (callbacks.current.interaction(true) === false) return;
    event.preventDefault(); event.stopPropagation(); select(null);
    const element = event.currentTarget as Element; const origin = element.getBoundingClientRect();
    const next: Gesture = { pointerId: event.pointerId, kind, id, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: kind === "connector" || kind === "relation", over: null, originX: origin.left, originY: origin.top, fromBoard: Boolean(element.closest("[data-puzzle-board]")), fromSlot: element.closest<HTMLElement>("[data-accept-argument-id]")?.dataset.acceptArgumentId || null };
    live.current = next; setGesture(next);
    try { root.current?.setPointerCapture(event.pointerId); } catch { /* Synthetic pointers cannot capture. */ }
  };
  const finish = (event: ReactPointerEvent) => {
    const old = live.current; if (!old || old.pointerId !== event.pointerId) return;
    const next = { ...old, x: event.clientX, y: event.clientY, over: hit(old.kind,event.clientX,event.clientY,old.fromBoard) };
    live.current = null; setGesture(null);
    if (callbacks.current.enabled) {
      if (!next.moved && next.kind === "piece") select(next.id);
      else if (next.over !== null) {
        callbacks.current.commit(next);
        if (next.kind === "relation") setFeedback(next.over.startsWith("edge:") ? "Arrow label drop complete." : "Labeled arrow created.");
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
  return { gesture, selected, select, start, cancel, keyboardConnector, beginConnector, feedback, handlers: { onPointerMove: move, onPointerUp: finish, onPointerCancel: (event: ReactPointerEvent) => { if (live.current?.pointerId === event.pointerId) cancel(); }, onLostPointerCapture: (event: ReactPointerEvent) => { if (live.current?.pointerId === event.pointerId) cancel(); } } };
}
