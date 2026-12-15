import { useMemo, type CSSProperties } from "react";
import { ConnectionBoard } from "./ConnectionBoard";
import { useSubmissionReference } from "./context";
import { lensGraph } from "./lensGraph";
import type { Submission } from "./types";
import "./lensBoard.css";

type Props = { submissions: Submission[]; identity: string };

export function LensGraph({ submissions, identity, eventId, source = false }: Props & {
  eventId?: string;
  source?: boolean;
}) {
  const reference = useSubmissionReference();
  const graph = useMemo(() => lensGraph(submissions, reference.userName, eventId, source),
    [submissions, reference, eventId, source]);
  const events = submissions.flatMap(s => s.proposal.metadata?.puzzle?.events || []);
  const counts = new Map<string, number>();
  for (const edge of graph.edges) {
    for (const student of edge.students) counts.set(student.id, (counts.get(student.id) || 0) + 1);
  }
  return <>
    {!source && <div className="mp-player-legend-bar">
      <span className="mp-player-legend-label">Player colors</span>
      <div className="mp-unified-player-legend">{graph.students.map(student => {
        const count = counts.get(student.id) || 0;
        if (eventId && !count) return null;
        return <span key={student.id} className="mp-unified-player-legend-item">
          <i style={{ "--player-color": student.color } as CSSProperties}/>
          <strong>{student.name}</strong><small>{count} {count === 1 ? "connection" : "connections"}</small>
        </span>;
      })}</div>
    </div>}
    {graph.edges.length ? <ConnectionBoard parallel={!source && !eventId} key={identity} graph={graph} visible={graph.edges}
      events={events} identity={identity} count={graph.students.length}
      className="mp-graph-zoom-wrapper lens-board" zoomLabel="Lens graph zoom"/>
      : <div className="mp-lens-empty">No complete connections to display.</div>}
  </>;
}

export function GraphLens(props: Props) {
  return <div className="mp-unified-player-lens"><LensGraph {...props}/></div>;
}
