import { useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@mosaic/shared";
import { connectRealtime, LEGACY_REALTIME_EVENT } from "../services/realtime";

export function prepareLegacyBody(html: string) {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  parsed.body.querySelectorAll("script").forEach((script) => script.remove());
  parsed.body.querySelectorAll<HTMLElement>("[src]").forEach((element) => {
    const value = element.getAttribute("src");
    if (value && !/^(?:[a-z]+:|\/|#)/i.test(value)) element.setAttribute("src", `/legacy/${value.replace(/^\.\//, "")}`);
  });
  return { markup: parsed.body.innerHTML, classes: parsed.body.className };
}

export function LegacyGameHost() {
  const host = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;
    let joinedGameId = "";
    let activeToken = "";
    const dispatchChange = (payload: { gameId: string }) => window.dispatchEvent(new CustomEvent(
      LEGACY_REALTIME_EVENT,
      { detail: payload },
    ));
    const synchronize = () => {
      const token = window.sessionStorage.getItem("mpToken") || "";
      const gameId = window.sessionStorage.getItem("mpGameId") || "";
      if (token !== activeToken) {
        socket?.disconnect(); socket = null; joinedGameId = ""; activeToken = token;
        if (token) {
          socket = connectRealtime(token);
          socket.on("game:changed", dispatchChange);
          socket.on("phase:changed", dispatchChange);
          socket.on("graph:state", dispatchChange);
        }
      }
      if (socket && gameId !== joinedGameId) {
        if (joinedGameId) socket.emit("game:leave", { gameId: joinedGameId });
        joinedGameId = gameId;
        if (gameId) socket.emit("game:join", { gameId }, () => undefined);
      }
    };
    synchronize();
    const timer = window.setInterval(synchronize, 500);
    return () => { window.clearInterval(timer); socket?.disconnect(); };
  }, []);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let active = true;
    fetch("/legacy/index.html", { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error(`Could not load gameplay shell (${response.status}).`); return response.text(); })
      .then(async (html) => {
        if (!active || !host.current) return;
        const prepared = prepareLegacyBody(html);
        document.body.className = prepared.classes;
        host.current.innerHTML = prepared.markup;
        const gameplayEntry = "/legacy/multiplayer.js?v=80";
        await import(/* @vite-ignore */ gameplayEntry);
      })
      .catch((cause: Error) => active && setError(cause.message));
    return () => { active = false; };
  }, []);
  if (error) return <main className="migration-error"><h1>MOSAIC GAME</h1><p>{error}</p></main>;
  return <div ref={host} data-react-component="LegacyGameHost" aria-busy={!error ? undefined : false} />;
}
