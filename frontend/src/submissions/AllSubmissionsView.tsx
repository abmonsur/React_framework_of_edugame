import { useMemo, useState } from "react";
import { useSubmissionReference } from "./context";
import { aggregate, visibleConnections, type Filter } from "./allConnections";
import { ConnectionBoard, Name } from "./ConnectionBoard";
import type { ComparisonData } from "./types";
export { ConnectionStroke } from "./ConnectionBoard";

const filters: Filter[] = ["All Connections","Shared Connections","Relationship Variations"];
export function AllSubmissionsView({data,identity}: {data:ComparisonData; identity:string}) {
  const reference = useSubmissionReference();
  const graph = useMemo(() => aggregate(data.submissions,reference.userName),[data,reference]);
  const [mode,setMode] = useState<Filter>("All Connections");
  const [excluded,setExcluded] = useState(new Set<string>());
  const visible = useMemo(() => visibleConnections(graph.edges,excluded,mode),[graph,excluded,mode]);
  const stats = [
    ["Player Submissions",graph.metrics.players,"Distinct students who submitted a proposal, including empty submissions."],
    ["Unique Connections",graph.metrics.unique,"Distinct unordered node pairs and events across all students."],
    ["Shared Connections",graph.metrics.shared,"Connections submitted by at least two different students."],
    ["Relationship Variations",graph.metrics.variations,"Node pairs connected by more than one distinct event."],
  ];
  const count = graph.students.filter(s=>!excluded.has(s.id)).length;
  return <ConnectionBoard graph={graph} visible={visible} events={data.events} identity={identity}
    count={count} className="mp-comparison-preview mp-all-submissions-preview" zoomLabel="All submissions graph zoom"
    controls={(clearSelection, fit) => {
      function reset() { setExcluded(new Set()); setMode("All Connections"); clearSelection(); fit(); }
      return <>
        <strong>Classroom totals</strong>
        <div className="mp-comparison-summary">{stats.map(([label,value,description]) =>
          <div key={label} className="mp-all-submissions-stat" title={String(description)} tabIndex={0} aria-description={String(description)}>
            <strong>{value}</strong><span>{label}</span><span aria-hidden="true">ⓘ</span>
          </div>)}</div>
        <div className="all-controls" role="group" aria-label="Connection filters">
          {filters.map(f => <button key={f} className="secondary" aria-pressed={mode===f} onClick={()=>{setMode(f);clearSelection();}}>{f}</button>)}
          <button className="secondary" onClick={reset}>Reset filters</button>
        </div>
        <div className="all-controls all-players" role="group" aria-label="Filter by student">
          {graph.students.map(s => <button key={s.id} className="secondary" aria-pressed={!excluded.has(s.id)}
            onClick={() => {
              const next = new Set(excluded);
              if (next.has(s.id)) next.delete(s.id); else next.add(s.id);
              setExcluded(next); clearSelection();
            }}><Name student={s}/></button>)}
        </div>
      </>;
    }}/>;
}
