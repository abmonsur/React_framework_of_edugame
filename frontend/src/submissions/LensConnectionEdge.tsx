import { useLayoutEffect, useRef, useState } from "react";
import type { LensConnectionGroup } from "./lensConnections";

// SVG arc-length sampling keeps dots evenly spaced on curved paths. Inverse zoom
// preserves a 10px dot diameter, rather than shrinking colors out of fitted views.
export function LensConnectionEdge({ group, d, marker, scale }: { group: LensConnectionGroup; d: string; marker: string; scale: number }) {
  const path = useRef<SVGPathElement>(null);
  const [dots, setDots] = useState<{ x: number; y: number }[]>([]);
  const shared = group.contributors.length > 1;
  const zoom = Math.max(.01, scale);
  useLayoutEffect(() => {
    if (!shared || !path.current) { setDots([]); return; }
    const length = path.current.getTotalLength();
    const inset = Math.min(length / 4, 9 / zoom);
    const count = Math.max(group.contributors.length, Math.floor(length * zoom / 24));
    setDots(Array.from({ length: count }, (_, index) => {
      const point = path.current!.getPointAtLength(inset + (length - inset * 2) * index / Math.max(1, count - 1));
      return { x: point.x, y: point.y };
    }));
  }, [d, zoom, shared, group.contributors.length]);
  const names = group.contributors.map(item => item.player.alternative.label.replace(/\s+submission$/i, ""));
  const attribution = `${names.join(", ")}: ${group.connection.label} ${group.connection.target}`;
  return <g role="img" aria-label={attribution} data-lens-connection={group.id} data-contributor-count={group.contributors.length}>
    <title>{attribution}</title>
    <path ref={path} className="mp-unified-player-edge" d={d} markerEnd={`url(#${marker})`} style={{ stroke: shared ? "#94a3b8" : group.connection.player.color, strokeWidth: shared ? 2 : 4 }} data-contributor-id={!shared ? group.connection.player.alternative.proposal?.playerId : undefined} data-contributor-ids={JSON.stringify(group.contributors.map(item => item.player.alternative.proposal?.playerId || item.player.alternative.id))} data-relationship-label={group.connection.label} />
    {shared && dots.map((point, index) => <circle key={index} className="mp-shared-connection-dot" cx={point.x} cy={point.y} r={5 / zoom} fill={group.contributors[index % group.contributors.length].player.color} stroke="white" strokeWidth={1 / zoom} pointerEvents="none" aria-hidden="true" />)}
  </g>;
}
