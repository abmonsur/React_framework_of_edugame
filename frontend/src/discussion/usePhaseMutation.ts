import { useEffect, useRef, useState } from "react";
import { useSession } from "../state/session";
// These endpoints have no comparable server revision. A write response is an
// acknowledgement, never a replacement for a potentially newer session view.
export function usePhaseMutation() {
  const session=useSession();const live=useRef(session);live.current=session;
  const busy=useRef(false),mounted=useRef(true);
  const [pending,setPending]=useState(false),[error,setError]=useState("");
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  async function run(path: string,body?: unknown,method="POST") {
    if(busy.current)return false;
    const s=live.current,gameId=s.game!.id,bridge=s;
    busy.current=true;setPending(true);setError("");bridge.invalidateGameReads(gameId);
    let accepted=false;
    try {
      await bridge.request(`/api/games/${encodeURIComponent(gameId)}/${path}`,{method,body});
      accepted=true;
    } catch(error) {
      if(mounted.current)setError(error instanceof Error ? error.message : "Request failed.");
    } finally {
      bridge.invalidateGameReads(gameId);
      if(mounted.current && live.current.game?.id===gameId && live.current.token===s.token) {
        try { await s.refresh(); }
        catch(error) { if(mounted.current)setError(`State refresh failed: ${error instanceof Error ? error.message : "Please refresh again."}`); }
      }
      busy.current=false;if(mounted.current)setPending(false);
    }
    return accepted && mounted.current;
  }
  return {pending,error,run};
}
