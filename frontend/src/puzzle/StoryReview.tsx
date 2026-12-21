import { eventSize } from "./eventSize";
import { useRef } from "react";
import { useGraphViewport } from "../submissions/useGraphViewport";
import { GraphViewport, ZoomControls } from "./GraphViewport";
import { ArgumentValue } from "./ArgumentCard";
import { StoryAction, StoryLine } from "./StoryLinks";
import type { Scene } from "./types";

export type ReviewPiece = { id: string; value: string; role?: string };
export type ReviewEvent = {
  id: string; trigger: string; scene?: Scene; description?: string;
  pieces: ReviewPiece[];
  contributors?: { id: string; label: string; color: string }[];
};

// Keep each event's actual arguments together. Repeating the first endpoint
// avoids making up links between the remaining context pieces.
export function reviewPairs(pieces: ReviewPiece[]) {
  const priority = ["agent", "patient", "location", "time"];
  const rank = (p: ReviewPiece) => {
    const index = priority.indexOf(p.role || "");
    return index < 0 ? priority.length : index;
  };
  const [first, ...others] = [...pieces].sort((a,b) => rank(a) - rank(b));
  return (others.length ? others : [undefined]).map(second => ({first,second}));
}

function Node({piece}: {piece?: ReviewPiece}) {
  return <div className={`argument-piece argument-node board-piece ${piece ? "connected-piece" : "missing-piece"}`}
    data-argument-id={piece?.id} title={piece?.value}>
    {piece ? <ArgumentValue value={piece.value}/> : <span>Not specified</span>}
  </div>;
}

export function StoryReview({events, identity, title, proposalId, loose = []}: {
  events: ReviewEvent[]; identity: string; title: string; proposalId?: string; loose?: ReviewPiece[];
}) {
  const root = useRef<HTMLDivElement>(null);
  const viewport = useGraphViewport(root, "story:"+identity, "story", events, {width: 744, height: 1});
  return <section ref={root} className="story-review" data-proposal-id={proposalId} data-native-submissions
    data-user-zoom={viewport.view.user} data-fit-scale={viewport.view.fit}>
    <div className="mp-submission-board-toolbar"><strong>{title}</strong>
      <ZoomControls variant="submission" value={viewport.view.user} change={viewport.change} label={proposalId ? "Submitted puzzle board zoom" : "Solution board zoom"}/>
    </div>
    <GraphViewport variant="submission" className={viewport.panning ? "panning" : ""} data-native-graph-viewport stageStyle={viewport.stageStyle} {...viewport.handlers}>
      <div data-native-graph-content style={viewport.contentStyle} className="initial-proposal-grid" data-story-pairs>
        <div className="story-review-rows">
          {!events.length && <p>No event connections to display.</p>}
          {events.map((event,index) => <div key={index} data-event-id={event.id} className="story-review-group">
            {event.description && <p>{event.description}</p>}
            {event.contributors?.map(c => <span key={c.id} className="mp-submission-contributor" data-contributor-id={c.id}><i style={{backgroundColor:c.color}}/>{c.label}</span>)}
            {reviewPairs(event.pieces).map(({first,second},i) => <div key={i} className="story-review-row">
              <Node piece={first}/>
              <div className="story-review-connection">
                <svg width="100%" height="100%" aria-hidden="true"><StoryLine x1="0" x2="100%" y1="50%" y2="50%"/></svg>
                <div className="story-midpoint" style={eventSize}><span className="story-action"><StoryAction scene={event.scene} trigger={event.trigger}/></span></div>
              </div>
              <Node piece={second}/>
            </div>)}
          </div>)}
          {loose.length > 0 && <><strong>Unconnected pieces</strong><div className="story-review-loose">{loose.map(piece => <Node key={piece.id} piece={piece}/>)}</div></>}
        </div>
      </div>
    </GraphViewport>
  </section>;
}
