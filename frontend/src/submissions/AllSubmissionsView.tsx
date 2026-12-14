import { useSubmissionReference } from "./context";
import { useId, useMemo, useRef } from "react";
import { GraphCanvas, GraphArrow, GraphEdge } from "../puzzle/GraphCanvas";
import { GraphViewport, ZoomControls } from "../puzzle/GraphViewport";
import { contributorPath, routedComparisonCurve } from "./geometry";
import { ContributorLegend } from "./GraphLens";
import { SubmissionBoard } from "./SubmissionGraph";
import { useGraphViewport } from "./useGraphViewport";
import { type ComparisonData, type EdgeGroup } from "./types";
export function AggregateEdges({ data, identity }: {
    data: ComparisonData;
    identity: string;
}) {
 const reference = useSubmissionReference();

    const root = useRef<HTMLDivElement>(null), marker = useId().replace(/[^a-z0-9]/gi, "");
    const layout = useMemo(() => reference.genericLayout(data.edgeGroups.map(g => g.edge)), [data.edgeGroups]);
    const viewport = useGraphViewport(root, identity, "lens", data, layout);
    const buckets = new Map<string, EdgeGroup[]>();
    for (const group of data.edgeGroups) {
        const key = [group.edge.source, group.edge.target].map(s => s.trim().toLowerCase().replace(/\s+/g, " ")).join("|");
        const bucket = buckets.get(key) || [];
        bucket.push(group);
        buckets.set(key, bucket);
    }
    const nodeCounts = new Map<string, Set<string>>();
    for (const g of data.edgeGroups)
        for (const c of g.contributors)
            for (const id of [g.edge.source, g.edge.target]) {
                const set = nodeCounts.get(id) || new Set<string>();
                set.add(c.id);
                nodeCounts.set(id, set);
            }
    const edgeLabels: { x: number; y: number }[] = [];
    return <div ref={root} className="mp-graph-zoom-wrapper" data-native-submissions="true" data-user-zoom={viewport.view.user} data-fit-scale={viewport.view.fit} data-max-scale="1.5"><ZoomControls variant="lens" label="All submissions graph zoom" value={viewport.view.user} change={viewport.change}/><GraphViewport variant="lens" className={viewport.panning ? "panning" : undefined} data-native-graph-viewport stageStyle={viewport.stageStyle} {...viewport.handlers}><div data-native-graph-content className="mp-all-submissions-board" style={viewport.contentStyle}><GraphCanvas viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label="All student submissions on one comparison board"><defs>{data.edgeGroups.flatMap((g, index) => g.contributors.slice(0, 4).map((c, lane) => <GraphArrow key={`${index}:${lane}`} id={`${marker}-${index}-${lane}`} color={c.color}/>))}</defs><g className="mp-all-submission-edge-layer">{data.edgeGroups.map((group, index) => {
            const from = layout.positions.get(group.edge.source), to = layout.positions.get(group.edge.target);
            if (!from || !to)
                return null;
            const key = [group.edge.source, group.edge.target].map(s => s.trim().toLowerCase().replace(/\s+/g, " ")).join("|");
            const bucket = buckets.get(key)!;
            const obstacles = layout.nodeIds.filter(id => id !== group.edge.source && id !== group.edge.target).map(id => { const point = layout.positions.get(id)!; return { left: point.x - layout.nodeWidth / 2, top: point.y - layout.nodeHeight / 2, width: layout.nodeWidth, height: layout.nodeHeight }; });
            const shape = routedComparisonCurve(from, to, layout, bucket.indexOf(group), bucket.length, obstacles, edgeLabels);
            edgeLabels.push(shape.label);
            const cls = group.contributors.length === data.submissions.length ? "full-consensus" : group.contributors.length > 1 ? "partial-consensus" : "single-student";
            return <g key={group.key}>{group.contributors.slice(0, 4).map((c, lane) => <GraphEdge key={c.id} className={`mp-all-submission-edge ${cls}`} data-edge-id={group.key} data-contributor-id={c.playerId} data-lane-index={lane} data-lane-count={Math.min(4, group.contributors.length)} marker={`${marker}-${index}-${lane}`} d={contributorPath(shape.curve, lane, Math.min(4, group.contributors.length))} style={{ stroke: c.color, strokeWidth: 3, fill: "none" }}><title>{c.label} — {group.edge.label}</title></GraphEdge>)}<text className="mp-all-submission-edge-label" x={shape.label.x} y={shape.label.y}>{group.edge.label} {group.contributors.length}/{data.submissions.length}<title>{group.edge.label}: {group.contributors.map(c => c.label).join(", ")}</title></text>{group.contributors.slice(0, 5).map((c, i) => <circle key={c.id} className="mp-all-submission-contributor-dot" cx={shape.label.x - 18 + i * 9} cy={shape.label.y + 13} r="3" fill={c.color}/>)}</g>;
        })}</g><g className="mp-all-submission-node-layer">{layout.nodeIds.map(id => { const p = layout.positions.get(id)!; const count = nodeCounts.get(id)?.size || 0; return <g key={id} className={`mp-comparison-node mp-all-submission-node ${count === data.submissions.length ? "full-consensus" : count > 1 ? "partial-consensus" : "single-student"}`} transform={`translate(${p.x} ${p.y})`}><rect x={-layout.nodeWidth / 2} y={-layout.nodeHeight / 2} width={layout.nodeWidth} height={layout.nodeHeight} rx="8"/><text className="mp-comparison-node-label" textAnchor="middle" y="-5">{reference.wrappedLabel(data.labels.get(id) || reference.nodeLabel(id), 14, 2).map((line, index) => <tspan key={index} x="0" dy={index === 0 ? "0" : "1.15em"}>{line}</tspan>)}</text><text className="mp-comparison-node-type" x="0" y="20" textAnchor="middle">{id.split(":").pop() || "node"} {count}/{data.submissions.length}</text></g>; })}</g></GraphCanvas></div></GraphViewport></div>;
}
export function AllSubmissionsView({ data, identity }: {
    data: ComparisonData;
    identity: string;
}) {

    const events = useMemo(() => { const order = ["agent", "location", "patient", "time"]; return data.events.map(event => ({ ...event, slots: [...event.slots].sort((a, b) => (order.indexOf(a.role) < 0 ? 99 : order.indexOf(a.role)) - (order.indexOf(b.role) < 0 ? 99 : order.indexOf(b.role))) })); }, [data.events]);
    const occupied = new Set(data.placements.map(g => g.slotId)).size;
    const shared = data.placements.filter(g => g.contributors.length > 1).length;
    const stats = [["Player submissions", data.submissions.length, "Number of player proposals submitted."], ["Occupied slots", occupied, "Puzzle slots containing at least one submitted piece."], ["Shared placements", shared, "Two or more players placed the same piece in the same slot."], ["Slot conflicts", data.conflicts, "Different pieces were placed in the same slot."]];
    return <div className="mp-comparison-preview mp-all-submissions-preview" data-native-submissions="true"><div className="mp-comparison-summary">{stats.map(([label, value, description]) => <div key={label} className="mp-all-submissions-stat" title={String(description)}><strong>{value}</strong><span>{label}</span><span className="mp-all-submissions-stat-info" aria-label={String(description)}>ⓘ</span></div>)}</div><ContributorLegend alternatives={data.submissions}/>{!data.placements.length && !data.edgeGroups.length ? <div className="mp-lens-empty">No puzzle pieces were submitted.</div> : data.placements.length ? <SubmissionBoard identity={identity} proposalId={`all-submissions-${identity}`} data={{ events, exact: false, loosePieces: [], filled: occupied, total: occupied }} groups={data.placements} count={data.submissions.length}/> : <AggregateEdges data={data} identity={identity}/>}</div>;
}
