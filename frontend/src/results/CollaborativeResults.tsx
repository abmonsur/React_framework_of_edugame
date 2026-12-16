import { useEffect, useMemo, useRef, useState } from "react";
import { usePhaseMutation } from "../discussion/usePhaseMutation";
import { ArgumentValue } from "../puzzle/ArgumentCard";
import { StoryAction } from "../puzzle/StoryLinks";
import { GraphViewport, ZoomControls } from "../puzzle/GraphViewport";
import { usePuzzleImages } from "../puzzle/usePuzzleImages";
import { useGraphViewport } from "../submissions/useGraphViewport";
import { reviewEdges, reviewLayout, scoredSegments, statusLabels, type ReviewScore } from "./reviewLayout";
import type { ResultsGame } from "./types";
import "../submissions/allSubmissions.css";
import "./collaborativeResults.css";

const filters = ["All","Correct","Partial","Incorrect"] as const;


export function CollaborativeResults({game,userId,teacher,score}: {game:ResultsGame; userId:string; teacher:boolean; score:ReviewScore}) {
  const projection = teacher ? game.collaborativeReview : undefined;
  const nodes = projection?.nodes ?? game.nodes;
  const edges = useMemo(() => reviewEdges(nodes,score),[nodes,score]);
  const layout = useMemo(() => reviewLayout(nodes,edges),[nodes,edges]);
  const scenes = usePuzzleImages(projection?.scenes ?? (game.puzzleData?.scenes || []));
  const root = useRef<HTMLDivElement>(null);
  const viewport = useGraphViewport(root, "review:"+userId+":"+game.id, "aggregate", layout, layout);
  const mutation = usePhaseMutation();
  const leader = game.players.find(p => p.id === game.discussion?.leaderUserId);
  const focus = game.discussion?.focusEventId;
  // A saved event ID alone does not identify an active relationship.
  const index = game.discussion?.connectionIndex;
  const shared = index != null && focus && edges[index]?.focusIds.includes(focus) ? edges[index] : undefined;
  const count = (status:string) => edges.filter(e => e.status===status).length;
  const [filter,setFilter] = useState<typeof filters[number]>("All");
  const [selection,select] = useState("");
  const visible = edges.filter(e => filter==="All" || e.status===filter);
  const selected = visible.find(e => e.id===selection);
  const ids = new Set(visible.flatMap(e => [e.a,e.b]));
  const card = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    for (const element of [card.current,row.current]) {
      const host = element?.closest<HTMLElement>("[data-native-graph-viewport],.review-list");
      if (!host || !element || !host.clientWidth) continue;
      const r = element.getBoundingClientRect(), h = host.getBoundingClientRect();
      host.scrollBy({left:r.left+r.width/2-h.left-h.width/2, top:r.top+r.height/2-h.top-h.height/2});
    }
  },[selected?.id]);
  const toggle = (id:string) => select(selection===id ? "" : id);
  const discussionPhase = game.phase === "scoring_discussion";
  const canDiscuss = discussionPhase && (teacher || leader?.id === userId);
  return <div className="collaborative-results">
    <section className="review-summary">
      <div>
        <h3>Collaborative Construct</h3>
        <div className="review-counts">
          <strong data-status="Correct">{count("Correct")} correct</strong>
          <strong data-status="Partial">{count("Partial")} partially correct</strong>
          <strong data-status="Incorrect">{count("Incorrect")} incorrect</strong>
        </div>
        {score.assignments && <p>Each node assignment earns credit separately. Both must be correct for the connection to pass.</p>}
      </div>
      {discussionPhase && <div className="review-discussion" id="reactDiscussionPanel">
        <div className="review-leader">
          <strong>Discussion leader</strong>
          {teacher ? <select id="mpDiscussionLeaderSelect" aria-label="Discussion leader"
            value={leader?.id || ""} disabled={mutation.pending}
            onChange={e=>void mutation.run("discussion",{leaderUserId:e.target.value})}>
            <option value="">Unassigned</option>
            {game.players.filter(p=>p.role==="student").map(p=><option key={p.id} value={p.id}>{p.username}</option>)}
          </select> : <span>{leader?.username || "Unassigned"}</span>}
        </div>
        {shared && <div className="review-current" role="status">
          <strong>Currently discussing</strong>
          <p>{shared.label}</p>
          {canDiscuss && <button className="secondary" disabled={mutation.pending}
            onClick={()=>void mutation.run("discussion",{focusEventId:""})}>End discussion</button>}
        </div>}
        {mutation.error && <span role="alert">{mutation.error}</span>}
      </div>}
    </section>
    {!edges.length ? <p role="status">No complete connections were submitted.</p> :
    <div className="review-grid">
      <div className="all-board" ref={root} data-native-submissions>
        <div className="all-controls all-toolbar">
          <button className="secondary" onClick={viewport.fitToView}>Fit to View</button>
          <ZoomControls variant="lens" label="Results graph zoom" value={viewport.view.user} change={viewport.change}/>
        </div>
        <div className="all-surface">
          <GraphViewport id="reactResultsGraphViewport" variant="lens" data-native-graph-viewport
            className={viewport.panning ? "panning" : ""} stageStyle={viewport.stageStyle} {...viewport.handlers}
            onClick={event=>{
              if (!(event.target as Element).closest("button, .board-piece, svg g")) select("");
            }}>
            <div data-native-graph-content data-story-pairs className="initial-proposal-grid all-canvas" style={viewport.contentStyle}>
              <svg className="story-line" width="100%" height="100%">
                {visible.map(e => {
                  const {line} = layout.paths.get(e.id)!;
                  return <g key={e.id} opacity={selected && selected!==e ? .25 : 1}
                    onPointerDown={ev=>ev.stopPropagation()} onClick={()=>toggle(e.id)}>
                    {scoredSegments(line,layout.nodes.get(e.a)!,e).map(({correct,...half},i)=>
                      <line key={i} {...half} stroke={correct ? "#147342" : "#b42318"} strokeWidth={selected===e ? 6 : 4}/>)}
                    <line {...line} stroke="transparent" strokeWidth={18/viewport.scale} pointerEvents="stroke">
                      <title>{e.label}</title>
                    </line>
                  </g>;
                })}
              </svg>
              {nodes.filter(n=>ids.has(n.id)).map(n=>
                <div key={n.id} className="argument-piece argument-node board-piece"
                  data-focused={selected && (selected.a===n.id || selected.b===n.id)} style={layout.nodes.get(n.id)}>
                  <ArgumentValue value={n.label}/>
                </div>)}
              {visible.map(e=><button key={e.id} ref={selected===e ? card : null}
                className="story-midpoint all-event" style={layout.paths.get(e.id)!.label}
                data-status={e.status} data-dim={!!selected && selected!==e} aria-pressed={selected===e}
                aria-label={e.label+" "+statusLabels[e.status]} onClick={()=>toggle(e.id)}>
                <span className="story-action"><StoryAction trigger={e.action} scene={e.scene==null ? undefined : scenes[e.scene]}/></span>
                <b>{statusLabels[e.status]}</b>
              </button>)}
            </div>
          </GraphViewport>
        </div>
      </div>
      <aside aria-label="Connection review">
        <div className="all-controls review-filters" role="group" aria-label="Filter connections">{filters.map(f=><button className="secondary" key={f} aria-pressed={filter===f}
          onClick={()=>{setFilter(f);select("");}}>{f}</button>)}</div>
        {selected && <div className="review-inspection">
          <strong>Your selection</strong>
          <span>{selected.label}</span>
          {canDiscuss && selected.focusIds.length > 0 && selected !== shared &&
            <button disabled={mutation.pending} onClick={()=>void mutation.run("discussion",{
              focusEventId:selected.focusIds[0], connectionIndex:Number(selected.id),
            })}>Discuss this connection</button>}
        </div>}
        <div className="review-list">
          {!visible.length && <p role="status">No connections match this filter.</p>}
          {visible.map(e=><button key={e.id} ref={selected===e ? row : null} data-status={e.status}
            aria-pressed={selected===e} onClick={()=>toggle(e.id)}>
            <b>{statusLabels[e.status]}</b>{e.label}
            {e.status==="Partial" && <small>1/2 assignments correct · {e.endpoints?.[0] ? e.first : e.second} ✓</small>}
          </button>)}
        </div>
      </aside>
    </div>}
  </div>;
}
