import { forwardRef, type HTMLAttributes } from "react";
// Keeps the original element and CSS structure, with React owning node identity.
export const GraphNode = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & {
    "data-argument-id"?: string;
}>(function GraphNode(props, ref) { return <div {...props} ref={ref}/>; });
