import { useEffect, useMemo, useRef, useState } from "react";
import { ArgumentValue } from "../puzzle/ArgumentCard";
import { StoryAction } from "../puzzle/StoryLinks";
import { GraphViewport, ZoomControls } from "../puzzle/GraphViewport";
import { usePuzzleImages } from "../puzzle/usePuzzleImages";
import { useGraphViewport } from "../submissions/useGraphViewport";
import { reviewEdges, reviewLayout, relationshipSegments, statusLabels, type ReviewStatus, type ReviewScore } from "./reviewLayout";
import type { ResultsGame } from "./types";
import "../submissions/allSubmissions.css";
import "./collaborativeResults.css";

const strokes: Record<ReviewStatus,string> = {Correct:"#147342", Incorrect:"#b42318", Missing:"#955700"};
const reviewStatuses = ["Correct","Incorrect"] as const;
const finalStatuses = ["Correct","Incorrect","Missing"] as const;


export function CollaborativeResults({game,userId,teacher,score}: {game:ResultsGame; userId:string; teacher:boolean; score:ReviewScore}) {
  const final = game.phase === "final_results";
  const projection = final ? game.finalReview : teacher ? game.collaborativeReview : undefined;
  const statuses = final ? finalStatuses : reviewStatuses;
  const filters = ["All",...statuses] as const;
  const nodes = projection?.nodes ?? game.nodes;
  const edges = useMemo(() => reviewEdges(nodes,score),[nodes,score]);
  const layout = useMemo(() => reviewLayout(nodes,edges),[nodes,edges]);
  const scenes = usePuzzleImages(projection?.scenes ?? (game.puzzleData?.scenes || []));
  const root = useRef<HTMLDivElement>(null);
  const viewport = useGraphViewport(root, "review:"+userId+":"+game.id+(final ? ":final" : ""), "aggregate", layout, layout);
  const count = (status:string) => edges.filter(e => e.status===status).length;
  const [filter,setFilter] = useState<typeof filters[number]>("All");
  const [selection,select] = useState("");
  const visible = edges.filter(e => filter==="All" || e.status===filter);
  const selected = visible.find(e => e.id===selection);
  const endpoints = selected && new Set([selected.a, selected.b]);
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
  return <div className="collaborative-results">
    <section className="review-summary">
      <div>
        <h3>{final ? "Final graph and solution" : "Collaborative Construct"}</h3>
        <div className="review-counts">
          {statuses.map(status=><strong key={status} data-status={status}>
            <span aria-hidden="true">{statusLabels[status].split(" ")[0]}</span> {count(status)} {status.toLowerCase()}
          </strong>)}
        </div>
        {score.assignments && <p>{final ? "Graph scores are based on individual assignments." : "A connection is correct when both assignments are correct. Precision, recall and F1 count each assignment separately."}</p>}
        {final && Boolean(game.finalReview?.ambiguous) && <p>Some legacy assignments could not be mapped to complete relationships and are omitted from this graph.</p>}
      </div>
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
                  return <g key={e.id} opacity={selected && selected.id!==e.id ? .25 : 1}
                    onPointerDown={ev=>ev.stopPropagation()} onClick={()=>toggle(e.id)}>
                    {relationshipSegments(line).map((half,i)=>
                      <line key={i} {...half} stroke={strokes[e.status]} strokeDasharray={e.status==="Missing" ? "9 7" : undefined} strokeWidth={selected?.id===e.id ? 6 : 4}/>)}
                    <line {...line} stroke="transparent" strokeWidth={18/viewport.scale} pointerEvents="stroke">
                      <title>{e.label}</title>
                    </line>
                  </g>;
                })}
              </svg>
              {nodes.filter(n=>ids.has(n.id)).map(n=>
                <div key={n.id} className="argument-piece argument-node board-piece"
                  data-focused={endpoints?.has(n.id)} data-dim={!!endpoints && !endpoints.has(n.id)}
                  style={layout.nodes.get(n.id)}>
                  <ArgumentValue value={n.label}/>
                </div>)}
              {visible.map(e=><button key={e.id} ref={selected?.id===e.id ? card : null}
                className="story-midpoint all-event" style={layout.paths.get(e.id)!.label}
                data-status={e.status} data-dim={!!selected && selected.id!==e.id} aria-pressed={selected?.id===e.id}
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
          {!!selected.alternatives?.length && <span>Accepted alternatives for {selected.second}: {selected.alternatives.join(", ")}</span>}
        </div>}
        <div className="review-list">
          {!visible.length && <p role="status">No connections match this filter.</p>}
          {visible.map(e=><button key={e.id} ref={selected?.id===e.id ? row : null} data-status={e.status}
            aria-pressed={selected?.id===e.id} onClick={()=>toggle(e.id)}>
            <b>{statusLabels[e.status]}</b>{e.label}
          </button>)}
        </div>
      </aside>
    </div>}
  </div>;
}
