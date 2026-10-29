import { useEffect, useRef, useState } from "react";
import type { PuzzleProgress } from "../types/contracts";
import { retainConnectionEvidence } from "./evidence";
import { draftIdentity, emptySnapshot, normalizeSnapshot, signature } from "./model";
import type { PuzzleModel, Snapshot } from "./types";

export function usePuzzleDraft(model: PuzzleModel, identity: string, remote: PuzzleProgress | null, save: (snapshot: Snapshot) => Promise<{ progress: PuzzleProgress }>, editable: boolean) {
  const key = `mosaic:puzzle-draft:${identity}`; const structure = draftIdentity(model);
  const [initial] = useState(() => {
    try { const draft = JSON.parse(sessionStorage.getItem(key) || "null"); if (draft?.structure === structure) return { snapshot: normalizeSnapshot(model, draft.snapshot), dirty: true }; } catch { /* Unavailable/corrupt local cache must not prevent loading saved server progress. */ }
    return { snapshot: normalizeSnapshot(model, remote), dirty: false };
  });
  const [snapshot, setSnapshot] = useState(initial.snapshot);
  const [status, setStatus] = useState(initial.dirty ? "Unsaved changes" : "Saved");
  const [error, setError] = useState("");
  const current = useRef(snapshot); const revision = useRef(initial.dirty ? 1 : 0); const acknowledged = useRef(0);
  const active = useRef(false); const mounted = useRef(true); const request = useRef<Promise<PuzzleProgress> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const savedTime = (value: PuzzleProgress | null) => Date.parse(String((value as (PuzzleProgress & { savedAt?: string }) | null)?.savedAt || "")) || 0;
  const serverTime = useRef(savedTime(remote));
  const fence = useRef<string | null>(null); const latestRemote = useRef(remote);
  const options = useRef({ model, save, editable }); options.current = { model, save, editable };
  const cache = (value: Snapshot) => { try { sessionStorage.setItem(key, JSON.stringify({ structure, snapshot: value })); } catch { /* Server saving remains available. */ } };
  const receive = (value: PuzzleProgress) => {
    if (savedTime(value) && savedTime(value) < serverTime.current) return;
    latestRemote.current = value;
    if (revision.current !== acknowledged.current || active.current || request.current) return;
    const next = normalizeSnapshot(options.current.model, value);
    if (fence.current && signature(next) !== fence.current && savedTime(value) <= serverTime.current) return;
    fence.current = null; serverTime.current = Math.max(serverTime.current, savedTime(value));
    if (signature(next) !== signature(current.current)) { current.current = next; setSnapshot(next); }
  };
  const flush = async (): Promise<PuzzleProgress> => {
    clearTimeout(timer.current);
    if (request.current) { await request.current; if (revision.current === acknowledged.current || !mounted.current) return current.current; }
    if (revision.current === acknowledged.current) return current.current;
    const operation = (async () => {
      while (mounted.current && revision.current !== acknowledged.current) {
        const version = revision.current; const outgoing = current.current;
        if (mounted.current) { setStatus("Saving…"); setError(""); }
        try {
          const result = await options.current.save(outgoing);
          if (!mounted.current) return outgoing;
          acknowledged.current = version;
          serverTime.current = Math.max(serverTime.current, savedTime(result.progress));
          fence.current = signature(normalizeSnapshot(options.current.model, result.progress));
          if (revision.current === version) {
            setStatus("Saved");
            try { sessionStorage.removeItem(key); } catch { /* Optional cache. */ }
            if (signature(normalizeSnapshot(options.current.model, latestRemote.current)) === fence.current) fence.current = null;
          }
        } catch (failure) {
          if (mounted.current) { setStatus("Unsaved changes"); setError(failure instanceof Error ? failure.message : "Could not save puzzle progress."); }
          throw failure;
        }
      }
      return current.current;
    })();
    request.current = operation;
    try { return await operation; } finally { if (request.current === operation) request.current = null; }
  };
  const flushRef = useRef(flush); flushRef.current = flush;
  const change = (updater: (snapshot: Snapshot) => Snapshot) => {
    if (!options.current.editable) return;
    const next = retainConnectionEvidence(updater(current.current));
    if (signature(next) === signature(current.current)) return;
    revision.current++; current.current = next; cache(next); setSnapshot(next); setStatus("Unsaved changes");
    clearTimeout(timer.current); timer.current = setTimeout(() => { void flushRef.current().catch(() => {}); }, 450);
  };
  useEffect(() => { if (remote) receive(remote); }, [remote]);
  useEffect(() => {
    mounted.current = true;
    if (initial.dirty && editable) timer.current = setTimeout(() => { void flushRef.current().catch(() => {}); }, 450);
    return () => { mounted.current = false; clearTimeout(timer.current); };
  }, []);
  return { snapshot, status, error, change, flush, receive, current, interaction: (value: boolean) => { active.current = value; if (!value && latestRemote.current) receive(latestRemote.current); }, reset: () => change(() => emptySnapshot()) };
}
