import { memo, type PointerEvent, type SVGProps } from "react";
import type { Argument, Geometry } from "./types";
type EdgeProps = SVGProps<SVGPathElement> & {
    argument?: Argument;
    marker?: string;
    connect?(event: PointerEvent, id: string): void;
};
export const GraphEdge = memo(function GraphEdge({ argument, marker, connect, ...props }: EdgeProps) {
    return <path {...props} className={props.className || `argument-edge-line ${argument?.role || ""}-edge-line`} {...(argument ? { "data-edge-id": argument.id, "data-edge-role": argument.role } : {})} markerEnd={marker ? `url(#${marker})` : props.markerEnd} onPointerDown={connect && argument ? event => connect(event, argument.id) : props.onPointerDown}/>;
});
interface PrivateCanvas {
    arguments: Argument[];
    geometry: Geometry;
    marker: string;
    connect(event: PointerEvent, id: string): void;
}
export function GraphCanvas(props: PrivateCanvas | SVGProps<SVGSVGElement>) {
    if (!("arguments" in props))
        return <svg {...props}/>;
    const { arguments: args, geometry, marker, connect } = props;
    const edges = new Map(geometry.edges.map(edge => [edge.id, edge]));
    return <svg className="argument-edges" aria-hidden="true" viewBox={geometry.viewBox || undefined}><defs><marker id={marker} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" className="argument-edge-arrow"/></marker></defs>{args.map(arg => <GraphEdge key={arg.id} argument={arg} d={edges.get(arg.id)?.d || ""} marker={marker} connect={connect}/>)}</svg>;
}
export function GraphArrow({ id, color }: {
    id: string;
    color: string;
}) { return <marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill={color}/></marker>; }
