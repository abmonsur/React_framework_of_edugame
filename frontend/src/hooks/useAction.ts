import { useCallback, useEffect, useRef, useState } from "react";

// Lock synchronously (before React renders disabled buttons) to prevent duplicate
// writes. A completed request never updates an unmounted screen.
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(true); const locked = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const run = useCallback(async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setPending(true); setError("");
    try { await action(); }
    catch (failure) { if (active.current && !(failure instanceof DOMException && failure.name === "AbortError")) setError(failure instanceof Error ? failure.message : "Request failed."); }
    finally { locked.current = false; if (active.current) setPending(false); }
  }, []);
  return { pending, error, run };
}
