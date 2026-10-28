import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
export interface Gesture { pointerId: number; kind: "piece" | "connector"; id: string; startX: number; startY: number; x: number; y: number; moved: boolean; over: string | null }
export function usePuzzlePointer(root: RefObject<HTMLElement | null>, enabled: boolean, commit: (gesture: Pick<Gesture, "kind" | "id" | "over">) => void, interaction: (value: boolean) => boolean | void) {
  const live = useRef<Gesture | null>(null); const [gesture, setGesture] = useState<Gesture | null>(null); const [selected, setSelected] = useState<string | null>(null);
  const keyboard = useRef<string | null>(null); const [keyboardConnector, setKeyboardConnector] = useState<string | null>(null); const [feedback, setFeedback] = useState("");
  const callbacks = useRef({ enabled, commit, interaction }); callbacks.current = { enabled, commit, interaction };
  const hit = (kind: Gesture["kind"], x: number, y: number) => {
    const host = root.current; if (!host) return null;
    const viewport = host.querySelector(".puzzle-board-viewport")!.getBoundingClientRect();
    if (kind === "piece" && (x < viewport.left || x > viewport.right || y < viewport.top || y > viewport.bottom)) return null;
    for (const element of document.elementsFromPoint(x,y)) {
      const target = element.closest(kind === "piece" ? ".argument-target-node" : ".argument-piece");
      if (target && host.contains(target)) return kind === "piece" ? target.getAttribute("data-argument-id") : target.getAttribute("data-argument-id");
    }
    return null;
  };
  const clearKeyboard = () => { keyboard.current = null; setKeyboardConnector(null); };
  const select = (id: string | null) => {
    const source = keyboard.current;
    if (!source) { setSelected(id); return; }
    clearKeyboard(); setSelected(null);
    try {
      if (id && callbacks.current.enabled) {
        callbacks.current.commit({ kind: "connector", id: source, over: id });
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
    const next = { ...old, x: event.clientX, y: event.clientY, moved: old.moved || Math.hypot(event.clientX-old.startX,event.clientY-old.startY) >= 6, over: hit(old.kind,event.clientX,event.clientY) };
    live.current = next; setGesture(next);
  };
  const start = (event: ReactPointerEvent, kind: Gesture["kind"], id: string) => {
    if (!callbacks.current.enabled || event.button !== 0 || live.current || keyboard.current) return;
    if (callbacks.current.interaction(true) === false) return;
    event.preventDefault(); event.stopPropagation(); select(null);
    const next: Gesture = { pointerId: event.pointerId, kind, id, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: kind === "connector", over: null };
    live.current = next; setGesture(next);
    try { root.current?.setPointerCapture(event.pointerId); } catch { /* Synthetic pointers cannot capture. */ }
  };
  const finish = (event: ReactPointerEvent) => {
    const old = live.current; if (!old || old.pointerId !== event.pointerId) return;
    const next = { ...old, x: event.clientX, y: event.clientY, over: hit(old.kind,event.clientX,event.clientY) };
    live.current = null; setGesture(null);
    if (callbacks.current.enabled) {
      if (!next.moved && next.kind === "piece") select(next.id);
      else if (next.over) callbacks.current.commit(next);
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
