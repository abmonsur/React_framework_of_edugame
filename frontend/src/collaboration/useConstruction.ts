import { useEffect, useRef, useState } from "react";
import { useSession } from "../state/session";
import { buildProposal, emptySnapshot, normalizeSnapshot, signature } from "../puzzle/model";
import type { PuzzleModel, Snapshot } from "../puzzle/types";
import type { CollaborationGame, Edge, TurnBody } from "./types";

// The only committed graph is the session's server projection. This controller
// owns provisional edits, not a second shared graph or a client undo history.
export function useConstruction(game: CollaborationGame, model: PuzzleModel | null) {
  const session = useSession();
  const key = `mosaic:construction-draft:${session.user!.id}:${game.id}`;
  const [draft, setDraft] = useState(() => {
    const server = model ? normalizeSnapshot(model,game.collaborativePuzzleProgress) : emptySnapshot();
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || "null");
      if (model && saved?.revision === game.constructionRevision && game.currentTurnUserId === session.user!.id) return { snapshot: normalizeSnapshot(model,saved.snapshot), revision: saved.revision as number };
    } catch { /* Optional recovery storage. */ }
    return { snapshot: server, revision: game.constructionRevision };
  });
  const current = useRef(draft); current.current = draft;
  const server = useRef({ game, model, session }); server.current = { game, model, session };
  const busy = useRef(false); const active = useRef(false); const mounted = useRef(true);
  const retry = useRef<{ signature: string; body: TurnBody } | null>(null);
  const [pending,setPending] = useState(false); const [feedback,setFeedback] = useState("");
  const [error,setError] = useState("");
  const ownsTurn = session.user?.role === "student" && game.phase === "collaborative_construction" && game.currentTurnUserId === session.user.id;
  const canEdit = ownsTurn && !pending;
  function update(value: typeof draft) { current.current = value; setDraft(value); }
  function reconcile() {
    const { game: latest, model } = server.current;
    if (active.current || busy.current || current.current.revision >= latest.constructionRevision) return;
    const changed = Boolean(model && signature(current.current.snapshot) !== signature(latest.collaborativePuzzleProgress));
    update({ snapshot: model ? normalizeSnapshot(model,latest.collaborativePuzzleProgress) : emptySnapshot(), revision: latest.constructionRevision });
    if (changed) setFeedback("Construction updated. Showing the latest accepted board.");
  }
  useEffect(() => { reconcile(); }, [game.constructionRevision,model]);
  useEffect(() => {
    try { sessionStorage.setItem(key,JSON.stringify(draft)); } catch { /* Draft remains available in memory. */ }
  }, [draft,key]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const interaction = (value: boolean) => { active.current = value; if (!value) reconcile(); };
  const change = (apply: (value: Snapshot) => Snapshot) => {
    const { game: latest, session: s } = server.current;
    if (busy.current || latest.currentTurnUserId !== s.user?.id || s.user.role !== "student" || latest.phase !== "collaborative_construction") return;
    if (current.current.revision !== latest.constructionRevision) { reconcile(); return; }
    update({ ...current.current, snapshot: apply(current.current.snapshot) });
    setFeedback("");
  };
  async function send(path: string, body: unknown, accepted: string) {
    if (busy.current) return;
    busy.current = true; setPending(true); setError(""); setFeedback("Submitting…");
    const { game: requested, session: s } = server.current;
    s.invalidateGameReads(requested.id);
    try {
      const result = await s.request<{ game: CollaborationGame }>(`/api/games/${encodeURIComponent(requested.id)}/${path}`,{ method: "POST", body });
      const acceptedGame = result.data.game;
      if (!mounted.current) return;
      // Construction acknowledgements can contain older chat/correction arrays.
      // Reconcile the entire view from the existing authoritative read path.
      s.invalidateGameReads(requested.id);
      await s.refresh();
      if (!mounted.current) return;
      if (acceptedGame.constructionRevision >= Math.max(current.current.revision,server.current.game.constructionRevision)) update({ snapshot: model ? normalizeSnapshot(model,acceptedGame.collaborativePuzzleProgress) : emptySnapshot(), revision: acceptedGame.constructionRevision });
      retry.current = null; setFeedback(accepted);
    } catch (error) {
      if (!mounted.current) return;
      const message = error instanceof Error ? error.message : "Construction request failed.";
      setError(message); setFeedback(message);
      // Never replay undo/reset/moves automatically after an uncertain response.
      // Refresh through the existing actor-specific recovery path instead.
      await s.refresh().catch(() => {});
    } finally {
      s.invalidateGameReads(requested.id);
      busy.current = false;
      if (mounted.current) { setPending(false); reconcile(); }
    }
  }
  async function submit() {
    if (busy.current || !canEdit) return;
    const value = current.current;
    const payload = { puzzleProgress: model ? value.snapshot : null, boardEdges: model ? buildProposal(model,value.snapshot).boardEdges : [], constructionRevision: value.revision };
    const identity = JSON.stringify([game.id,session.user!.id,payload]);
    if (retry.current?.signature !== identity) retry.current = { signature: identity, body: { ...payload, requestId: Array.from(crypto.getRandomValues(new Uint8Array(16)),byte => byte.toString(16).padStart(2,"0")).join("") } };
    await send("construction/submit",retry.current.body,"Move added to the collaborative puzzle board. The turn passes to the next player.");
  }
  async function reset() {
    if (busy.current) return;
    const teacher = session.user!.role === "teacher";
    if (!window.confirm(teacher ? "Reset the entire collaborative board to its initial state?" : "Undo the most recent collaborative construction move?")) return;
    await send("construction/reset",{},teacher ? "The collaborative board was reset to its initial state." : "The most recent collaborative construction move was undone.");
  }
  const execute = (edge: Edge, origin: "proposal" | "board") => send("moves",{ source: edge.source, target: edge.target, label: edge.label, origin },"Move made — the turn passes to the next player.");
  return { snapshot: draft.snapshot, change, interaction, pending, feedback, error, ownsTurn, canEdit, submit, reset, execute };
}
export type Construction = ReturnType<typeof useConstruction>;
