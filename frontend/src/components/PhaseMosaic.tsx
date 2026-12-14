import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { useSession } from "../state/session";
import { PHASES, PHASE_LABELS } from "./workspace-model";
import { ART_HEIGHT, ART_WIDTH, mosaicPieces, seeded, type MosaicPiece } from "./mosaicPuzzle";
import type { ResultsGame } from "../results/types";

/** Body data attribute + event other overlays (the phase walkthrough) use to wait for the arrival moment. */
export const MOSAIC_INTRO_END = "mosaic:intro-end";
const INTRO_FLAG = "mosaicIntro";
export const mosaicIntroPlaying = () => typeof document !== "undefined" && document.body.dataset[INTRO_FLAG] === "playing";

// Dark, low-glare tiles keep the phase puzzle part of the game backdrop instead of
// reading like a bright image behind the workspace. The word remains distinguishable
// through richer jewel tones rather than a light field.
const FIELD_COLORS = ["#101a2a", "#142338", "#173047", "#123837", "#202b43", "#2a2844", "#1c3440", "#222d3d"];
const LETTER_COLORS = ["#1e665f", "#245b79", "#30467e", "#4a3d70", "#68492d", "#663a30", "#45417b", "#1b5e5b"];

function tiles(seed: number, colors: string[], grid: number, size: number) {
  const random = seeded(seed);
  return Array.from({ length: grid * grid }, (_, index) => <rect key={index} x={(index % grid) * size + 1} y={Math.floor(index / grid) * size + 1} width={size - 2} height={size - 2} rx={2} fill={colors[Math.floor(random() * colors.length)]} />);
}
const fieldTiles = tiles(7, FIELD_COLORS, 10, 24);
const letterTiles = tiles(19, LETTER_COLORS, 8, 16);

function flyStyle(piece: MosaicPiece, index: number): CSSProperties {
  const random = seeded(101 + index);
  const spin = (random() * 2 - 1) * 28;
  return {
    "--fly-x": piece.middle ? "0px" : `${Math.round(piece.direction.x * 950)}px`,
    "--fly-y": piece.middle ? "-820px" : `${Math.round(piece.direction.y * 950)}px`,
    "--fly-r": `${piece.middle ? -12 : Math.round(spin)}deg`,
    "--fly-s": piece.middle ? 1.35 : 0.9,
    transformOrigin: `${Math.round(piece.centroid.x)}px ${Math.round(piece.centroid.y)}px`,
  } as CSSProperties;
}

/** The MOSAIC artwork with the first `arrived` pieces in place and the rest waiting off-canvas. */
export const MosaicArt = memo(function MosaicArt({ pieces, arrived, className = "" }: { pieces: MosaicPiece[]; arrived: number; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const complete = arrived >= pieces.length;
  const word = (props: Record<string, unknown>) => <text x={ART_WIDTH / 2} y={388} textAnchor="middle" textLength={1040} lengthAdjust="spacingAndGlyphs" fontSize={214} fontWeight={900} fontFamily="'Arial Black', 'Segoe UI', system-ui, sans-serif" {...props}>MOSAIC</text>;
  return <svg className={`mosaic-art ${complete ? "is-complete" : ""} ${className}`} viewBox={`0 0 ${ART_WIDTH} ${ART_HEIGHT}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
    <defs>
      <pattern id={`${uid}-field`} width={240} height={240} patternUnits="userSpaceOnUse"><rect width={240} height={240} fill="#0b1422" />{fieldTiles}</pattern>
      <pattern id={`${uid}-letters`} width={128} height={128} patternUnits="userSpaceOnUse"><rect width={128} height={128} fill="#111827" />{letterTiles}</pattern>
      <pattern id={`${uid}-art`} width={ART_WIDTH} height={ART_HEIGHT} patternUnits="userSpaceOnUse">
        <rect width={ART_WIDTH} height={ART_HEIGHT} fill={`url(#${uid}-field)`} />
        {word({ fill: `url(#${uid}-letters)`, stroke: "#91a8bf", strokeWidth: 7, paintOrder: "stroke", strokeLinejoin: "round" })}
      </pattern>
    </defs>
    {pieces.map((piece, index) => <path key={`ghost-${index}`} className="mosaic-ghost" d={piece.path} />)}
    {pieces.map((piece, index) => <path key={index} className={`mosaic-piece ${index < arrived ? "is-in" : ""} ${piece.middle ? "is-middle" : ""}`} d={piece.path} fill={`url(#${uid}-art)`} style={flyStyle(piece, index)} />)}
    {word({ className: "mosaic-word-glow", fill: "none", stroke: "#5fc6bb", strokeWidth: 5, strokeLinejoin: "round" })}
  </svg>;
});

function seenKey(userId: string, gameId: string, phase: string) {
  return `mosaic:phase-piece:${userId}:${gameId}:${phase}`;
}

type Moment = { index: number; arrived: number };

/**
 * Phase-progress theme: a faint background puzzle that gains one piece per phase, plus a
 * short foreground moment the first time a player reaches each phase. The final phase
 * brings in the centre piece, completing the word MOSAIC.
 */
export function PhaseMosaic() {
  const { game, user } = useSession();
  const pieces = useMemo(() => mosaicPieces(PHASES.length), []);
  const [moment, setMoment] = useState<Moment | null>(null);
  const timers = useRef<number[]>([]);
  const phase = game?.phase;
  const index = phase ? PHASES.indexOf(phase) : -1;

  const finish = useCallback(() => {
    timers.current.forEach(window.clearTimeout); timers.current = [];
    setMoment(null);
    if (mosaicIntroPlaying()) {
      delete document.body.dataset[INTRO_FLAG];
      window.dispatchEvent(new Event(MOSAIC_INTRO_END));
    }
  }, []);

  useEffect(() => {
    if (!game || !user || !phase || index < 0) return;
    const key = seenKey(user.id, game.id, phase);
    let seen = false;
    try { seen = localStorage.getItem(key) === "seen"; localStorage.setItem(key, "seen"); } catch { /* Storage is optional. */ }
    if (seen) return;
    const final = index === PHASES.length - 1;
    document.body.dataset[INTRO_FLAG] = "playing";
    setMoment({ index, arrived: index });
    timers.current = [
      window.setTimeout(() => setMoment(current => current && { ...current, arrived: index + 1 }), 450),
      window.setTimeout(finish, final ? 7000 : 3600),
    ];
    return finish;
  }, [game?.id, phase, user?.id]);

  useEffect(() => {
    if (!moment) return;
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" || event.key === "Enter") finish(); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [Boolean(moment), finish]);

  if (!game || !user || index < 0) return null;
  const final = moment?.index === PHASES.length - 1;
  const results = (game as ResultsGame).finalResults;
  const myBadges = results?.individualParticipation?.find(entry => entry.user.id === user.id)?.badges || [];
  const classBadges = (results?.individualParticipation || []).reduce((sum, entry) => sum + (entry.badges?.length || 0), 0);
  return <>
    <div className={`mosaic-backdrop ${index === PHASES.length - 1 ? "is-complete" : ""}`} aria-hidden="true"><MosaicArt pieces={pieces} arrived={moment ? moment.arrived : index + 1} /></div>
    {moment && <div className={`mosaic-moment ${final ? "is-final" : ""}`} role="status" aria-live="polite" onClick={finish}>
      <div className="mosaic-moment-card">
        <MosaicArt pieces={pieces} arrived={moment.arrived} />
        <div className="mosaic-moment-caption">
          {final
            ? <><strong>MOSAIC complete!</strong><span>Every piece is in place — you finished the game together.</span>
              {user.role === "student" && myBadges.length > 0 && <div className="mosaic-moment-badges" aria-label="Badges you earned">{myBadges.map((badge, index) => <span key={badge.key} className="mosaic-moment-badge" style={{ animationDelay: `${2.6 + index * .25}s` } as CSSProperties}><span aria-hidden="true">{badge.icon || "🏅"}</span>{badge.label}</span>)}</div>}
              {user.role === "student" && results && <span className="mosaic-moment-hint">{myBadges.length ? "Open Results to see your full game report." : "Open Results to see your strengths and what to try next."}</span>}
              {user.role === "teacher" && results && <span className="mosaic-moment-hint">{classBadges} badge{classBadges === 1 ? "" : "s"} earned across the class — see Results for each student's strengths.</span>}</>
            : <><span className="mosaic-moment-step">Piece {moment.index + 1} of {PHASES.length}</span><strong>{PHASE_LABELS[PHASES[moment.index]]}</strong><span>A new piece joins the mosaic. Keep building together.</span></>}
        </div>
        <button type="button" className="mosaic-moment-continue" onClick={event => { event.stopPropagation(); finish(); }}>{final ? "Celebrate & continue" : "Continue"}</button>
      </div>
    </div>}
  </>;
}
