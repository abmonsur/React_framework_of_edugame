import { forwardRef, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
export const GraphViewport = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & {
    solution?: boolean;
    variant?: "submission" | "lens";
    stageStyle: CSSProperties;
    children: ReactNode;
}>(function GraphViewport({ children, solution = false, variant, stageStyle, id, className, ...props }, ref) {
    const viewportClass = variant === "submission" ? "mp-submission-board-viewport" : variant === "lens" ? "mp-graph-zoom-viewport" : `puzzle-board-viewport ${solution ? "puzzle-board-readonly" : ""}`;
    const stageClass = variant === "submission" ? "mp-submission-board-stage" : variant === "lens" ? "mp-graph-zoom-stage" : "puzzle-board-stage";
    return <div {...props} ref={ref} id={id || (!variant ? "reactPuzzleBoardViewport" : undefined)} className={`${viewportClass} ${className || ""}`} {...(!variant ? { "data-puzzle-viewport": true } : {})}><div className={stageClass} data-puzzle-stage={!variant || undefined} style={stageStyle}>{children}</div></div>;
});
export function ZoomControls({ value, change, variant, label = "Puzzle board zoom", idPrefix = "reactPuzzle", puzzleAttributes = true }: {
    value: number;
    change(value: number): void;
    variant?: "submission" | "lens";
    label?: string;
    idPrefix?: string;
    puzzleAttributes?: boolean;
}) {
    const buttonClass = variant ? "mp-graph-zoom-button" : "secondary icon-button";
    return <div className={variant === "lens" ? "mp-graph-zoom-toolbar" : `board-zoom-controls ${variant ? "mp-submission-board-zoom-controls mp-graph-zoom-toolbar" : ""}`} aria-label={`${label} controls`}><button className={buttonClass} data-puzzle-zoom-out={!variant && puzzleAttributes || undefined} aria-label="Zoom out" title="Zoom out" disabled={value <= 0} onClick={() => change(value - .1)}>{variant ? "−" : "-"}</button><input id={!variant ? `${idPrefix}ZoomSlider` : undefined} className={variant ? "mp-graph-zoom-slider" : undefined} type="range" data-puzzle-slider={!variant && puzzleAttributes || undefined} min="0" max="100" step={variant ? 10 : "any"} value={value * 100} onChange={event => change(Number(event.target.value) / 100)} aria-label={label}/>{!variant && <span className="zoom-value" data-puzzle-zoom-value={!variant && puzzleAttributes || undefined}>{Math.round(value * 100)}%</span>}<button className={buttonClass} data-puzzle-zoom-in={!variant && puzzleAttributes || undefined} aria-label="Zoom in" title="Zoom in" disabled={value >= 1} onClick={() => change(value + .1)}>+</button>{variant && <span className={variant === "submission" ? "zoom-value mp-graph-zoom-label" : "mp-graph-zoom-label"}>{Math.round(value * 100)}%</span>}<button className="secondary" data-puzzle-zoom-reset={!variant && puzzleAttributes || undefined} onClick={() => change(0)}>Reset</button></div>;
}
