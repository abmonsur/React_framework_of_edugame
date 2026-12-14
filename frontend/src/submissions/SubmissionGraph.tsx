import { useSubmissionReference } from "./context";
import { Fragment, useId, useMemo, useRef, type CSSProperties } from "react";
import { GraphCanvas, GraphEdge, GraphArrow } from "../puzzle/GraphCanvas";
import { GraphNode } from "../puzzle/GraphNode";
import { GraphViewport, ZoomControls } from "../puzzle/GraphViewport";
import { ArgumentValue } from "../puzzle/ArgumentCard";
import { SceneImage } from "../puzzle/StoryPanel";
import { useGraphViewport } from "./useGraphViewport";
import { useSubmissionGeometry, type EdgeSpec } from "./useSubmissionGeometry";
import { referenceGridColumns } from "../puzzle/usePuzzleViewport";
import { type Proposal, type IndividualData, type SubmittedEvent, type SubmittedSlot, type PlacementGroup, type Contributor } from "./types";
import { useSession } from "../state/session";
export function ContributorNames({ contributors }: {
    contributors: Contributor[];
}) { return <div className="mp-submission-contributors" aria-label="Contributors">{contributors.map(c => <span key={c.id} className="mp-submission-contributor" data-contributor-id={c.playerId || c.id} title={c.label}><i style={{ backgroundColor: c.color }} aria-hidden="true"/><span>{c.label}</span></span>)}</div>; }
export function SubmissionArt({ event }: {
    event: SubmittedEvent;
}) {
 const reference = useSubmissionReference();
 const scene = reference.scene(event); return <div className="event-action-art">{scene?.image_data_url || scene?.image_url ? <SceneImage scene={{ ...scene, image_url: scene.image_data_url || scene.image_url }}/> : <span>{event.sceneLabel || scene?.title || "Scene"}</span>}</div>; }
const position = (value: string | undefined, fallback: string) => /^-?\d+(?:\.\d+)?(?:px|%)$/.test(value || "") ? value : fallback;
// Individual review labels reserve their original space so card bounds and edge anchors stay unchanged.
function SlotContent({ slot, groups, count }: {
    slot: SubmittedSlot;
    groups?: PlacementGroup[];
    count: number;
}) {
 const reference = useSubmissionReference();

    if (groups) {
        return <div className={`dropzone argument-dropzone mp-all-submissions-dropzone ${groups.length ? "filled" : "empty"}`}>{groups.length ? <div className={`mp-comparison-piece-stack ${groups.length > 1 ? "has-conflicts" : ""}`}>{groups.map(group => <GraphNode key={group.key} className={`argument-piece argument-node mp-all-submissions-puzzle-piece ${group.contributors.length === count ? "full-consensus" : group.contributors.length > 1 ? "partial-consensus" : "single-student"} ${group.piece.graphNode ? "" : "nongraph"}`} data-argument-id={group.pieceId} data-submission-placed-piece-id={group.pieceId} data-submission-placement-target={JSON.stringify([group.slotId, group.pieceId])}><span className="argument-node-role">{reference.roleLabel(group.piece.label || group.piece.role || slot.role || "Piece")}</span><ArgumentValue value={group.piece.value || group.pieceId}/><ContributorNames contributors={group.contributors}/></GraphNode>)}</div> : <span className="mp-submission-empty-label">Empty</span>}</div>;
    }
    if (slot.connectedPieceId)
        return <div className="dropzone argument-dropzone connected"/>;
    if (!slot.filled)
        return <div className="dropzone argument-dropzone empty"><span className="mp-submission-empty-label">Empty</span></div>;
    return <><ArgumentValue value={slot.placedValue || "Piece"}/></>;
}
export function SubmissionBoard({ identity, proposalId, data, selected = false, groups, count = 0 }: {
    identity: string;
    proposalId: string;
    data: IndividualData;
    selected?: boolean;
    groups?: PlacementGroup[];
    count?: number;
}) {
 const reference = useSubmissionReference();

    const { user } = useSession();
    const root = useRef<HTMLDivElement>(null);
    const marker = useId().replace(/[^a-z0-9]/gi, "");
    const revision = JSON.stringify(data) + JSON.stringify(groups);
    const bySlot = useMemo(() => {
        const result = new Map<string, PlacementGroup[]>();
        for (const group of groups || []) {
            const list = result.get(group.slotId) || [];
            list.push(group);
            result.set(group.slotId, list);
        }
        for (const list of result.values())
            list.sort((a, b) => b.contributors.length - a.contributors.length || String(a.piece.value || "").localeCompare(String(b.piece.value || ""), undefined, { numeric: true }));
        return result;
    }, [groups]);
    const specs: EdgeSpec[] = useMemo(() => data.events.flatMap(event => event.slots.flatMap((slot, index) => {
        const id = slot.edgeId || `${event.id || "event"}:${slot.slotId || slot.role || "slot"}:${index}`;
        const placements = groups ? (bySlot.get(slot.slotId) || []) : [];
        return (placements.length ? placements : [undefined]).map(group => ({ id, key: `${id}:${group?.key || "default"}`, role: slot.role || "", label: slot.relation || slot.label || slot.role || "relates to", contributors: group?.contributors.slice(0, 4), placementTarget: group ? JSON.stringify([group.slotId, group.pieceId]) : undefined, targetPieceId: group?.pieceId, targetValue: group?.piece.value || group?.pieceId, groupKey: group?.key }));
    })), [data, groups, bySlot]);
    const viewport = useGraphViewport(root, identity, selected ? "selected" : "submission", revision);
    const referenceColumns = referenceGridColumns(data.events.length);
    const geometry = useSubmissionGeometry(root, viewport.scale, specs, revision);
    const renderCluster = (event: SubmittedEvent) => <div key={event.id} className={`event-graph-cluster mp-submission-board-cluster ${groups ? "mp-all-submissions-puzzle-cluster" : ""} ${data.exact ? "board-event-cluster" : ""}`} data-event-id={event.id} style={data.exact && !selected ? event.position || undefined : undefined}>
  <GraphNode className="argument-node action-node event-action-node" role={!groups ? "group" : undefined} aria-label={!groups ? `Event ${Number(event.order || 0) + 1}: ${event.trigger || "Action"}` : undefined}><SubmissionArt event={event}/><span className="piece-number" aria-hidden={!groups || undefined} style={!groups ? { visibility: "hidden" } : undefined}>{event.sceneLabel || "Scene"} / Event {Number(event.order || 0) + 1}</span><span className="argument-node-role">Action</span><strong>{event.trigger || "Action"}</strong></GraphNode>
  {event.slots.map((slot, index) => { const id = slot.edgeId || `${event.id || "event"}:${slot.slotId || slot.role || "slot"}:${index}`; const filled = slot.filled && !slot.connectedPieceId && !groups; return <div key={id} className={`argument-branch ${slot.role || "argument"}-branch`}><GraphNode className={`argument-node ${filled ? `solution-argument-node ${slot.graphNode ? "" : "nongraph-filled"}` : "argument-target-node"} ${slot.role || "argument"}-node`} role={filled ? "group" : undefined} aria-label={filled ? `Argument: ${slot.placedValue || "Piece"}` : undefined} data-submission-slot-id={id} data-argument-id={id} data-submission-connected-piece-id={slot.connectedPieceId || undefined} data-submission-placed-piece-id={slot.placedArgumentId && !slot.connectedPieceId ? slot.placedArgumentId : undefined}><SlotContent slot={slot} groups={groups ? (bySlot.get(slot.slotId) || []) : undefined} count={count}/></GraphNode></div>; })}
 </div>;
    return <div ref={root} data-native-submissions="true" className={`mp-submission-board-review solution-like-board ${!groups ? "mp-individual-proposal-cards" : ""} ${selected ? "mp-selected-proposal-review" : ""} ${groups ? "mp-all-submissions-puzzle-review" : ""} ${user?.role === "teacher" ? "mp-zoom-teacher" : "mp-zoom-student"}`} data-proposal-id={proposalId} data-submission-zoom-key={identity} data-fit-scale={viewport.view.fit} data-user-zoom={viewport.view.user} data-max-scale="1.5">
  <div className="mp-submission-board-toolbar"><div className="mp-submitted-puzzle-summary">{groups ? `${bySlot.size} slot${bySlot.size === 1 ? "" : "s"} with submitted pieces` : `${data.filled} of ${data.total} slots filled`}</div><ZoomControls variant="submission" value={viewport.view.user} change={viewport.change} label="Submitted puzzle board zoom"/></div>
  <GraphViewport variant="submission" className={`${groups ? "mp-all-submissions-puzzle-viewport" : ""} ${viewport.panning ? "panning" : ""}`} data-native-graph-viewport stageStyle={viewport.stageStyle} {...viewport.handlers}>
   <div data-native-graph-content data-proposal-id={proposalId} data-selected-review={selected || undefined} data-submission-board-zoom={viewport.scale} className={`argument-graph story-argument-graph solution-argument-graph mp-submission-argument-graph ${data.exact ? "mp-submission-exact-board" : ""} ${groups ? "mp-all-submissions-puzzle-graph" : ""}`} style={{...viewport.contentStyle,"--reference-columns":referenceColumns} as CSSProperties}>
    <GraphCanvas className={groups ? "mp-submission-contributor-edges" : "argument-edges"} viewBox={`0 0 ${viewport.view.width} ${viewport.view.height}`} style={{ width: viewport.view.width, height: viewport.view.height }} role={groups ? "img" : undefined} aria-label={groups ? "Submitted connections by player" : undefined} aria-hidden={groups ? undefined : true}>
     <defs>{specs.flatMap((spec, index) => (spec.contributors?.length ? spec.contributors : [null]).map((c, lane) => <GraphArrow key={`${index}:${lane}`} id={`${marker}-${index}-${lane}`} color={c?.color || "#617189"}/>))}</defs>
     {specs.flatMap((spec, index) => (spec.contributors?.length ? spec.contributors : [null]).map((c, lane) => { const label = c ? `${c.label} — ${spec.label}${spec.targetValue ? ` — ${spec.targetValue}` : ""}` : undefined; return <GraphEdge key={`${spec.key}:${lane}`} className={`argument-edge-line ${spec.role}-edge-line`} data-edge-id={spec.id} data-edge-role={spec.role} data-contributor-id={c?.playerId || c?.id} data-target-piece-id={spec.targetPieceId} data-placement-target={spec.placementTarget} data-relationship-group={spec.groupKey} data-lane-index={c ? lane : undefined} data-lane-count={c ? spec.contributors?.length : undefined} d={geometry.paths[spec.key]?.[lane] || ""} marker={`${marker}-${index}-${lane}`} style={{ stroke: c?.color || "#617189", strokeWidth: 3, fill: "none" }} role={c ? "img" : undefined} aria-label={label}>{label && <title>{label}</title>}</GraphEdge>; }))}
    </GraphCanvas>
    {data.exact && !selected ? data.events.map(renderCluster) : <div className={`story-event-grid ${groups ? "mp-all-submissions-puzzle-grid" : ""}`}>{data.events.map(renderCluster)}</div>}
    <div className="argument-piece-layer">{data.loosePieces.map(piece => <GraphNode key={piece.pieceId} className={`argument-piece argument-node board-piece mp-submission-loose-piece ${piece.graphNode === false ? "nongraph" : ""}`} data-argument-id={piece.pieceId} data-submission-piece-id={piece.pieceId} role={!groups ? "group" : undefined} aria-label={!groups ? `Argument: ${piece.value || piece.pieceId}` : undefined} style={{ left: position(piece.left, "8%"), top: position(piece.top, "70%") }}>{groups && <span className="argument-node-role">{reference.roleLabel(piece.label || piece.role || "Piece")}</span>}<strong>{piece.value || piece.pieceId}</strong></GraphNode>)}</div>
    {data.events.flatMap(event => event.slots.map((slot, index) => { const id = slot.edgeId || `${event.id || "event"}:${slot.slotId || slot.role || "slot"}:${index}`; const point = geometry.labels[id]; return <Fragment key={id}><span className={`argument-edge-label ${slot.role || "argument"}-edge-label`} data-edge-id={id} data-event-id={event.id} style={point ? { left: point.x, top: point.y } as CSSProperties : undefined}>{slot.relation || slot.label || slot.role || "relates to"}</span></Fragment>; }))}
   </div>
  </GraphViewport>
 </div>;
}
export function SubmissionGraph({ proposal, identity, selected = true }: {
    proposal: Proposal;
    identity: string;
    selected?: boolean;
}) {
 const reference = useSubmissionReference();

    const { game } = useSession();
    const data = useMemo(() => reference.individual(game!.id, proposal, selected), [game, proposal, selected]);
    return data ? <SubmissionBoard key={identity} identity={identity} proposalId={proposal.id} data={data} selected={selected}/> : <p>No puzzle board was included in this submission.</p>;
}
