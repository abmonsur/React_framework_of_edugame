import { useSubmissionReference } from "./context";
import { useMemo, useRef, useId, type CSSProperties } from "react";
import { GraphCanvas, GraphArrow } from "../puzzle/GraphCanvas";
import { groupLensConnections } from "./lensConnections";
import { LensConnectionEdge } from "./LensConnectionEdge";
import { GraphNode } from "../puzzle/GraphNode";
import { GraphViewport, ZoomControls } from "../puzzle/GraphViewport";
import { SceneImage } from "../puzzle/StoryPanel";
import { useGraphViewport } from "./useGraphViewport";
import { type Alternative, type Connection, type SubmittedEvent, type Submission } from "./types";
export function ContributorLegend({ alternatives, onlyConnected = false }: {
    alternatives: (Alternative & {
        color?: string;
    })[];
    onlyConnected?: boolean;
}) {
    return <div className="mp-player-legend-bar"><span className="mp-player-legend-label">Player colors</span><div className="mp-unified-player-legend">{alternatives.filter(alt => !onlyConnected || alt.edges.length).map(alt => <span key={alt.id} className="mp-unified-player-legend-item"><i style={{ "--player-color": alt.color || "#617189" } as CSSProperties}/><strong>{alt.label.replace(/\s+submission$/i, "")}</strong><small>{alt.edges.length} {alt.edges.length === 1 ? "connection" : "connections"}</small></span>)}</div></div>;
}
export function graphConnections(alternatives: (Alternative & {
    color?: string;
})[], reference: import("./types").SubmissionReference) {
    const connections: Connection[] = alternatives.flatMap((alternative, playerIndex) => alternative.edges.map(edge => ({ ...edge, player: { alternative, playerIndex, color: alternative.color || "#617189" } })));
    const groups = new Map<string, {
        event: SubmittedEvent | null;
        source: string;
        connections: Connection[];
    }>();
    connections.forEach((connection, index) => {
        const event = reference.connectionEvent(connection);
        const id = String(connection.eventId || event?.id || `event-${index}`);
        if (!groups.has(id))
            groups.set(id, { event, source: connection.source, connections: [] });
        groups.get(id)!.connections.push(connection);
    });
    const rows = [...groups.entries()].map(([eventId, group]) => { const connections = groupLensConnections(group.connections, eventId); return { ...group, connections, height: Math.max(440, connections.length * 155 + 150) }; });
    return { rows, width: 1200, height: Math.max(560, rows.reduce((sum, row) => sum + row.height, 0) + 220) };
}
function TargetNode({ id, x, y, role }: {
    id: string;
    x: number;
    y: number;
    role: string;
}) {
 const reference = useSubmissionReference();

    const event = reference.eventForNode(id);
    const scene = event ? reference.scene(event) : null;
    const src = scene?.image_url || scene?.image_data_url;
    if (event) {
        const sentence = event.source_text || event.description || "";
        return <g className="mp-unified-player-node mp-graph-event-node" transform={`translate(${x} ${y})`}><rect x="-140" y="-125" width="280" height="250" rx="12"/>{src && <image x="-130" y="-115" width="260" height="125" href={src} preserveAspectRatio="xMidYMid slice"/>}<text x="0" y="25" textAnchor="middle" className="mp-graph-event-caption">{sentence.length > 43 ? `${sentence.slice(0, 40)}...` : sentence}</text><text x="-125" y="65" className="mp-unified-player-node-type">ACTION</text><text x="-125" y="95" className="mp-unified-player-node-title">{event.trigger || id}</text></g>;
    }
    return <g className="mp-unified-player-node mp-graph-target-node" transform={`translate(${x} ${y})`}><rect x="-120" y="-55" width="240" height="110" rx="10"/><text x="-104" y="-18" className="mp-unified-player-node-type">{role.toUpperCase()}</text><text x="-104" y="12" className="mp-unified-player-node-title">{reference.nodeLabel(id)}</text></g>;
}
export function ConnectionsGraph({ alternatives, identity }: {
    alternatives: (Alternative & {
        color?: string;
    })[];
    identity: string;
}) {
 const reference = useSubmissionReference();

    const root = useRef<HTMLDivElement>(null), marker = useId().replace(/[^a-z0-9]/gi, "");
    const model = useMemo(() => graphConnections(alternatives, reference), [alternatives, reference]);
    const viewport = useGraphViewport(root, identity, "lens", alternatives, model);
    let offset = 180;
    const rows = model.rows.map((row, rowIndex) => { const y = offset + row.height / 2; const top = offset; offset += row.height; return { row, y, top, rowIndex }; });
    return <div ref={root} className="mp-graph-zoom-wrapper" data-native-submissions="true" data-fit-scale={viewport.view.fit} data-user-zoom={viewport.view.user} data-max-scale="1.5"><ZoomControls variant="lens" value={viewport.view.user} change={viewport.change} label="Graph zoom"/><GraphViewport variant="lens" className={viewport.panning ? "panning" : undefined} data-native-graph-viewport stageStyle={viewport.stageStyle} {...viewport.handlers}><div className="mp-graph-zoom-content" data-native-graph-content style={viewport.contentStyle}><div className="mp-graph-combined-container" style={{ width: model.width, height: model.height }}>
  <GraphCanvas viewBox={`0 0 ${model.width} ${model.height}`} role="group" aria-label="Combined player proposal connections"><defs><GraphArrow id={`${marker}-shared`} color="#64748b"/>{alternatives.map((alt, index) => <GraphArrow key={alt.id} id={`${marker}-${index}`} color={alt.color || "#617189"}/>)}</defs>
   {!model.rows.length && <text x={model.width / 2} y={model.height / 2} textAnchor="middle" className="mp-comparison-empty-text">No player connections submitted yet</text>}
   {rows.flatMap(({ row, y, top, rowIndex }) => row.connections.map((group, index) => { const connection = group.connection, shared = group.contributors.length > 1, color = shared ? "#334155" : connection.player.color; const targetY = top + 90 + index * 155, sourceY = y + (targetY - y) * .15; return <g key={`${rowIndex}:${group.id}`}><LensConnectionEdge group={group} d={`M 420 ${sourceY} C 590 ${sourceY}, 610 ${targetY}, 780 ${targetY}`} marker={shared ? `${marker}-shared` : `${marker}-${connection.player.playerIndex}`} scale={viewport.scale}/><text x="605" y={(sourceY + targetY) / 2 - 15} textAnchor="middle" className="mp-unified-player-edge-label" style={{ fill: color }}>{connection.label}</text><TargetNode id={connection.target} x={920} y={targetY} role={reference.connectionRole(connection)}/></g>; }))}
   {rows.filter(({ row }) => !row.event).map(({ row, y, rowIndex }) => <TargetNode key={rowIndex} id={row.source} x={280} y={y} role=""/>)}
  </GraphCanvas>
  {rows.filter(({ row }) => row.event).map(({ row, y, rowIndex }) => { const event = row.event!, scene = reference.scene(event); return <GraphNode key={rowIndex} className="mp-graph-original-event-card" style={{ left: 140, top: y - 170 }}><div className="puzzle-event-art mp-graph-original-event-art">{scene && (scene.image_url || scene.image_data_url) && <SceneImage scene={{ ...scene, image_url: scene.image_url || scene.image_data_url }}/>}</div><div className="mp-graph-original-event-body"><div className="mp-graph-original-event-heading">SCENE {String(event.sceneLabel || "").match(/\d+/)?.[0] || "—"} / EVENT {String(event.id || "").match(/\d+$/)?.[0] || "—"}</div><span className="argument-node-role">ACTION</span><strong>{event.trigger || reference.nodeLabel(row.source)}</strong></div></GraphNode>; })}
 </div></div></GraphViewport></div>;
}
export function GraphLens({ submissions, identity }: {
    submissions: Submission[];
    identity: string;
}) { return <div className="mp-unified-player-lens"><ContributorLegend alternatives={submissions}/><div className="mp-unified-player-graph"><ConnectionsGraph alternatives={submissions} identity={identity}/></div></div>; }
