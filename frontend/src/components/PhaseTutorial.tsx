import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useSession } from "../state/session";
import type { GamePhase } from "../types/contracts";
import { PHASE_LABELS } from "./workspace-model";
import { MOSAIC_INTRO_END, mosaicIntroPlaying } from "./PhaseMosaic";

type GuideStep = {
  title: string;
  body: string;
  target: string;
  motion: "tap" | "drag" | "point";
  /** CSS selectors tried in order; the first visible match is where the hand points. */
  selectors: string[];
  /** For drag steps: where the hand drags to. */
  dragTo?: string[];
  /** Which side of the drop target the hand should enter. */
  dropAnchor?: "left" | "center" | "right";
};

type GuideRole = "teacher" | "student";

export const PHASE_GUIDES: Record<GamePhase, Record<GuideRole, GuideStep[]>> = {
  setup: {
    teacher: [
      { title: "Check the story", body: "Open Reading and make sure the imported source is ready for the class.", target: "Reading", motion: "tap", selectors: ["[data-workspace-tab=\"source\"]"] },
      { title: "Gather the class", body: "Share the join code and use Players to confirm that every student has joined.", target: "Join Code → Players", motion: "point", selectors: [".mp-game-header-code", "#mpJoinCode"] },
      { title: "Start together", body: "When everyone has finished reading, select Next Phase.", target: "Next Phase", motion: "tap", selectors: ["#mpNextPhaseButton"] },
    ],
    student: [
      { title: "Read the source", body: "Open Reading and look for the important events, people, objects, places, and times.", target: "Reading", motion: "tap", selectors: ["[data-workspace-tab=\"source\"]"] },
      { title: "Plan your graph", body: "Think about which story elements belong with each event and what the arrows mean.", target: "Story Source", motion: "point", selectors: ["#mpAssignedTexts", "[data-workspace-tab=\"source\"]"] },
      { title: "Wait for the class", body: "The teacher will open Initial Proposals when everyone is ready.", target: "Initial Proposals", motion: "point", selectors: ["#mpPhaseDropdownButton"] },
    ],
  },
  initial_proposals: {
    teacher: [
      { title: "Let students build", body: "Each student now creates a private story graph. Their classmates cannot see it yet.", target: "Proposals", motion: "tap", selectors: ["[data-workspace-tab=\"proposals\"]"] },
      { title: "Review the solution", body: "Use Solution Board when you need to check the imported answer.", target: "Solution Board", motion: "tap", selectors: ["#mpSolutionBoardTab"] },
      { title: "Check submissions", body: "Wait for every student to submit before moving the class forward.", target: "Next Phase", motion: "point", selectors: ["#mpNextPhaseButton"] },
    ],
    student: [
      { title: "Add an event edge", body: "Choose an event card with its story image and place it on your private graph. The event supplies the arrows for its connections.", target: "Event Edge → Story Graph", motion: "drag", selectors: ["#reactPuzzleEventColumn .puzzle-event-card", ".puzzle-event-column", "[data-workspace-tab=\"proposals\"]"], dragTo: ["#reactPuzzleBoardViewport", "#reactPuzzleBoard", "#reactPuzzleLayout .puzzle-board-area"], dropAnchor: "left" },
      { title: "Connect node pieces", body: "Place a Who, Which, Where, or When node on the graph, then draw an event arrow to the node.", target: "Node Piece → Connection", motion: "drag", selectors: ["#reactPuzzleNodeColumn .argument-piece", ".puzzle-node-column", "[data-workspace-tab=\"proposals\"]"], dragTo: ["#reactPuzzleBoardViewport", "#reactPuzzleBoard", "#reactPuzzleLayout .puzzle-board-area"], dropAnchor: "right" },
      { title: "Support and submit", body: "Add story evidence when requested, then select Submit proposal. You may resubmit during this phase.", target: "Submit proposal", motion: "tap", selectors: ["#reactSubmitPuzzleButton", "[data-workspace-tab=\"proposals\"]"] },
    ],
  },
  collaborative_construction: {
    teacher: [
      { title: "Compare interpretations", body: "Use Lenses to help the class see agreements and alternatives.", target: "Lenses", motion: "tap", selectors: ["[data-workspace-tab=\"lenses\"]"] },
      { title: "Guide the turns", body: "Students take round-robin turns adding one connection to the shared graph.", target: "Collaborative Construct", motion: "tap", selectors: ["[data-workspace-tab=\"shared\"]"] },
      { title: "Guide the discussion", body: "Ask students to explain each connection before the class accepts it into the shared graph.", target: "Discussion", motion: "point", selectors: ["#mpChatPanel", "[data-workspace-tab=\"shared\"]"] },
    ],
    student: [
      { title: "Compare first", body: "Review Lenses, then discuss which connections have the strongest evidence.", target: "Lenses", motion: "tap", selectors: ["[data-workspace-tab=\"lenses\"]"] },
      { title: "Make one move", body: "When it is your turn, add or change one connection on the shared board.", target: "Argument → Connection", motion: "drag", selectors: ["#reactSharedArgumentColumn .argument-piece", "#reactSharedArgumentColumn", "[data-workspace-tab=\"shared\"]"], dragTo: ["#reactSharedPuzzleBoard .argument-edge-label", "#reactSharedPuzzleBoard"] },
      { title: "Pass the turn", body: "Select Submit move. Your accepted connection is shared and the next student's turn begins.", target: "Submit move", motion: "tap", selectors: ["#reactSubmitCollaborativeMoveButton", "#reactTurnSummary", "[data-workspace-tab=\"shared\"]"] },
    ],
  },
  scoring_discussion: {
    teacher: [
      { title: "Review the score", body: "Open Results to see precision, recall, F1, and the prioritized graph issues.", target: "Results", motion: "tap", selectors: ["[data-workspace-tab=\"results\"]"] },
      { title: "Focus the discussion", body: "Choose Focus graph and assign a discussion leader when useful.", target: "Focus graph", motion: "tap", selectors: ["[data-discussion-focus]", "#reactDiscussionPanel", "[data-workspace-tab=\"results\"]"] },
      { title: "Ask for evidence", body: "Guide students to explain why a connection is correct, reversed, mislabeled, or missing.", target: "Discussion", motion: "point", selectors: ["#mpChatPanel"] },
    ],
    student: [
      { title: "Read the results", body: "Open Results and inspect the score and prioritized graph issues.", target: "Results", motion: "tap", selectors: ["[data-workspace-tab=\"results\"]"] },
      { title: "Follow the focus", body: "Use the focused graph item to examine the connection under discussion.", target: "Focused in graph", motion: "point", selectors: [".mp-discussion-item.focused", "#reactResultsGraphViewport", "[data-workspace-tab=\"results\"]"] },
      { title: "Explain your reasoning", body: "Use the story evidence and Discussion chat to explain what should change.", target: "Discussion", motion: "tap", selectors: ["#mpChatPanel"] },
    ],
  },
  corrections: {
    teacher: [
      { title: "Monitor correction turns", body: "Students choose correction options in round-robin order.", target: "Corrections", motion: "tap", selectors: ["[data-workspace-tab=\"corrections\"]"] },
      { title: "Watch approvals", body: "A correction waits until every student who owns an affected node approves it.", target: "Approvals", motion: "point", selectors: ["#mpCorrectionList [data-correction-id]", "#mpCorrectionList", "[data-workspace-tab=\"corrections\"]"] },
      { title: "Finish the review", body: "Move to Final Results after the class resolves the corrections it wants to make.", target: "Next Phase", motion: "tap", selectors: ["#mpNextPhaseButton"] },
    ],
    student: [
      { title: "Choose on your turn", body: "Open Corrections, read an open issue, and compare its three options with the story.", target: "Correction options", motion: "point", selectors: ["#mpCorrectionList .mp-correction-card", "[data-workspace-tab=\"corrections\"]"] },
      { title: "Use hints carefully", body: "A recorded hint helps, but normally subtracts 3 points from a correct correction.", target: "Use hint", motion: "tap", selectors: ["#reactCorrectionsPanel .mp-check", "[data-workspace-tab=\"corrections\"]"] },
      { title: "Approve owned nodes", body: "If a pending correction affects a node you own, select Approve—even when it is not your turn.", target: "Approve", motion: "tap", selectors: ["[data-approve-id]", "#mpCorrectionList", "[data-workspace-tab=\"corrections\"]"] },
    ],
  },
  final_results: {
    teacher: [
      { title: "Review the outcome", body: "Open Results to see graph accuracy, correction points, badges, and participation.", target: "Results", motion: "tap", selectors: ["[data-workspace-tab=\"results\"]"] },
      { title: "Reflect as a class", body: "Compare the final graph with the early proposals and discuss what changed.", target: "Final Graph", motion: "point", selectors: ["#reactResultsGraphViewport", "[data-workspace-tab=\"results\"]"] },
      { title: "Complete the session", body: "Select End Game when the closing discussion is finished.", target: "End Game", motion: "tap", selectors: ["#mpEndGameButton"] },
    ],
    student: [
      { title: "See the team result", body: "Open Results to review the first shared score, final accuracy, and correction points.", target: "Results", motion: "tap", selectors: ["[data-workspace-tab=\"results\"]"] },
      { title: "Check your contribution", body: "Review your strengths and the badges you earned during the game.", target: "Your Game Report", motion: "point", selectors: ["#mpMyStrengths", "#mpBadgeResults", "[data-workspace-tab=\"results\"]"] },
      { title: "Reflect on the graph", body: "Compare the final graph with your proposal and identify which evidence changed the group's thinking.", target: "Final Graph", motion: "point", selectors: ["#reactResultsGraphViewport", "[data-workspace-tab=\"results\"]"] },
    ],
  },
};

function seenKey(userId: string, gameId: string, phase: GamePhase) {
  return `mosaic:phase-tutorial:${userId}:${gameId}:${phase}`;
}

type Box = { top: number; left: number; width: number; height: number };

export function dragDestination(drop: Box, anchor: GuideStep["dropAnchor"] = "center") {
  const inset = Math.min(96, drop.width / 2);
  const x = anchor === "left" ? drop.left + inset : anchor === "right" ? drop.left + drop.width - inset : drop.left + drop.width / 2;
  return { x, y: drop.top + Math.min(drop.height / 2, 96) };
}

export function horizontalDragDistance(sourceX: number, destinationX: number, anchor: GuideStep["dropAnchor"] = "center") {
  const distance = destinationX - sourceX;
  // A right-edge entry comes from the right panel and must move left; a
  // left-edge entry comes from the left panel and must move right.
  if (anchor === "right") return Math.min(distance, -64);
  if (anchor === "left") return Math.max(distance, 64);
  return distance;
}

/** Begin at the side of the card that faces the board, not its arbitrary top edge. */
export function dragStart(source: Box, destination: { x: number; y: number }) {
  const centerX = source.left + source.width / 2;
  const centerY = source.top + source.height / 2;
  const horizontal = Math.abs(destination.x - centerX) >= Math.abs(destination.y - centerY);
  const insetX = Math.min(34, source.width / 3);
  const insetY = Math.min(28, source.height / 3);
  if (horizontal) return {
    x: destination.x >= centerX ? source.left + source.width - insetX : source.left + insetX,
    y: centerY,
  };
  return {
    x: centerX,
    y: destination.y >= centerY ? source.top + source.height - insetY : source.top + insetY,
  };
}

/** The hand glyph points upward by default, so rotate it toward its destination. */
export function handAngle(start: { x: number; y: number }, destination: { x: number; y: number }) {
  return Math.round(Math.atan2(destination.y - start.y, destination.x - start.x) * 180 / Math.PI + 90);
}

function visibleBox(element: Element): Box | null {
  if (element.closest("[hidden]")) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return null;
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}

export function findTarget(selectors: string[] = []): { element: Element; box: Box } | null {
  for (const selector of selectors) {
    let matches: NodeListOf<Element>;
    try { matches = document.querySelectorAll(selector); } catch { continue; }
    for (const element of matches) {
      const box = visibleBox(element);
      if (box) return { element, box };
    }
  }
  return null;
}

const sameBox = (a: Box | null, b: Box | null) => a === b || Boolean(a && b && Math.round(a.top) === Math.round(b.top) && Math.round(a.left) === Math.round(b.left) && Math.round(a.width) === Math.round(b.width) && Math.round(a.height) === Math.round(b.height));
const CARD_WIDTH = 340;
const GAP = 16;

export function PhaseTutorial() {
  const { game, user } = useSession();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [target, setTarget] = useState<Box | null>(null);
  const [drop, setDrop] = useState<Box | null>(null);
  const [cardHeight, setCardHeight] = useState(220);
  const nextButton = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const phase = game?.phase;
  const guideRole: GuideRole = user?.role === "student" ? "student" : "teacher";
  const guide = phase && user ? PHASE_GUIDES[phase][guideRole] : [];
  const current = open ? guide[step] : undefined;

  useEffect(() => {
    if (!game || !user || !phase) return;
    setStep(0);
    const show = () => {
      try {
        setOpen(localStorage.getItem(seenKey(user.id, game.id, phase)) !== "seen");
      } catch {
        setOpen(true);
      }
    };
    // Let the phase's mosaic piece arrive first; the guide opens once that moment ends.
    if (!mosaicIntroPlaying()) { show(); return; }
    setOpen(false);
    window.addEventListener(MOSAIC_INTRO_END, show, { once: true });
    return () => window.removeEventListener(MOSAIC_INTRO_END, show);
  }, [game?.id, phase, user?.id]);

  useEffect(() => {
    const replay = () => { setStep(0); setOpen(true); };
    window.addEventListener("mosaic:phase-tutorial", replay);
    return () => window.removeEventListener("mosaic:phase-tutorial", replay);
  }, []);

  const close = useCallback(() => {
    if (game && user && phase) {
      try { localStorage.setItem(seenKey(user.id, game.id, phase), "seen"); } catch { /* Storage is optional. */ }
    }
    setOpen(false);
  }, [game?.id, user?.id, phase]);

  // Follow the real interface element while the guide is open: it can move on scroll, resize, or re-render.
  useEffect(() => {
    if (!current) return;
    const measure = () => {
      const found = findTarget(current.selectors);
      const next = found?.box ?? null;
      const nextDrop = current.motion === "drag" ? findTarget(current.dragTo)?.box ?? null : null;
      setTarget(previous => sameBox(previous, next) ? previous : next);
      setDrop(previous => sameBox(previous, nextDrop) ? previous : nextDrop);
    };
    const found = findTarget(current.selectors);
    found?.element.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "smooth" });
    measure();
    const timer = window.setInterval(measure, 300);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [current]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => nextButton.current?.focus({ preventScroll: true }), 0);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", escape);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", escape); };
  }, [open, close]);

  useLayoutEffect(() => {
    const height = card.current?.offsetHeight;
    if (height && height !== cardHeight) setCardHeight(height);
  });

  if (!game || !user || !phase || !current) return null;
  const final = step === guide.length - 1;

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const width = Math.min(CARD_WIDTH, viewportWidth - 32);
  let cardStyle: CSSProperties;
  if (target) {
    const anchor = drop && current.motion === "drag" ? { top: Math.min(target.top, drop.top), bottom: Math.max(target.top + target.height, drop.top + drop.height) } : { top: target.top, bottom: target.top + target.height };
    const below = anchor.bottom + GAP + 40;
    const above = anchor.top - GAP - cardHeight;
    const top = below + cardHeight <= viewportHeight - 16 ? below : above >= 16 ? above : Math.max(16, viewportHeight - cardHeight - 16);
    const left = Math.min(Math.max(16, target.left + target.width / 2 - width / 2), viewportWidth - width - 16);
    cardStyle = { top, left, width };
  } else {
    cardStyle = { bottom: 24, left: Math.max(16, viewportWidth / 2 - width / 2), width };
  }

  const pad = 6;
  const ringStyle: CSSProperties | undefined = target ? { top: target.top - pad, left: target.left - pad, width: target.width + pad * 2, height: target.height + pad * 2 } : undefined;
  const dropStyle: CSSProperties | undefined = drop ? { top: drop.top - pad, left: drop.left - pad, width: drop.width + pad * 2, height: drop.height + pad * 2 } : undefined;
  const destination = drop ? dragDestination(drop, current.dropAnchor) : null;
  const handPoint = target
    ? current.motion === "drag" && destination
      ? dragStart(target, destination)
      : { x: target.left + target.width / 2, y: target.top + Math.min(target.height / 2, 28) }
    : null;
  const handStyle = handPoint ? {
    top: handPoint.y,
    left: handPoint.x,
    "--drag-x": destination ? `${horizontalDragDistance(handPoint.x, destination.x, current.dropAnchor)}px` : "0px",
    "--drag-y": destination ? `${destination.y - handPoint.y}px` : "0px",
    "--hand-angle": destination ? `${handAngle(handPoint, destination)}deg` : "0deg",
  } as CSSProperties : undefined;

  // Darken everything except the spots the hand is pointing at (the target, and the drop zone on drag steps).
  const holes = [ringStyle, dropStyle].filter((hole): hole is CSSProperties => Boolean(hole));
  return <div className={`phase-coach motion-${current.motion}${drop ? " has-drop" : ""}`}>
    <svg className="phase-coach-dim" width="100%" height="100%" aria-hidden="true">
      <defs><mask id="phaseCoachMask"><rect width="100%" height="100%" fill="white" />{holes.map((hole, index) => <rect key={index} className="phase-coach-hole" x={Number(hole.left)} y={Number(hole.top)} width={Number(hole.width)} height={Number(hole.height)} rx={12} fill="black" />)}</mask></defs>
      <rect width="100%" height="100%" mask="url(#phaseCoachMask)" />
    </svg>
    {ringStyle && <span key={`ring-${step}`} className="phase-coach-ring" style={ringStyle} aria-hidden="true" />}
    {dropStyle && <span key={`drop-${step}`} className="phase-coach-ring phase-coach-drop" style={dropStyle} aria-hidden="true" />}
    {handStyle && <span key={`hand-${step}`} className="phase-coach-hand" style={handStyle} aria-hidden="true"><span className="phase-coach-ripple" /><span className="phase-coach-glyph">👆</span></span>}
    <section ref={card} key={`card-${step}`} className="phase-tutorial phase-coach-card" style={cardStyle} role="dialog" aria-modal="false" aria-labelledby="phaseTutorialTitle" aria-describedby="phaseTutorialBody">
      <div className="phase-tutorial-heading">
        <div><span>HOW TO PLAY · {PHASE_LABELS[phase]} · {step + 1}/{guide.length}</span><strong id="phaseTutorialTitle">{current.title}</strong></div>
        <button className="phase-tutorial-close" type="button" aria-label="Close phase guide" onClick={close}>×</button>
      </div>
      <p id="phaseTutorialBody">{current.body}</p>
      {!target && <p className="phase-coach-missing">Look for <strong>{current.target}</strong> — it appears once that part of the workspace is open.</p>}
      <div className="phase-tutorial-progress" aria-label={`Step ${step + 1} of ${guide.length}`}>
        {guide.map((item, index) => <span key={item.title} className={index === step ? "active" : ""} />)}
      </div>
      <div className="phase-tutorial-actions">
        <button type="button" className="secondary" onClick={close}>{final ? "Close" : "Skip"}</button>
        <div>
          {step > 0 && <button type="button" className="secondary" onClick={() => setStep(value => value - 1)}>Back</button>}
          <button ref={nextButton} type="button" onClick={() => final ? close() : setStep(value => value + 1)}>{final ? "Got it" : "Next"}</button>
        </div>
      </div>
    </section>
  </div>;
}
