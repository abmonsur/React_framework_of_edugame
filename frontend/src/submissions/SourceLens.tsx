import { useSubmissionReference } from "./context";
import { useState } from "react";
import { type Alternative, type EdgeAnalysis } from "./types";
export function EvidenceItem({ analysis }: {
    analysis: EdgeAnalysis;
}) {
 const reference = useSubmissionReference();
 const links = reference.evidence(analysis.edge).slice(0, 3); return <section className={`mp-evidence-item ${reference.visualClass(analysis.status)}`}><div className="mp-evidence-item-heading"><strong>{reference.edgeLabel(analysis.edge)}</strong><small>{reference.statusLabel(analysis.status)}</small></div>{links.length ? links.map(link => <blockquote key={link.id} className="mp-evidence-snippet"><span>{link.title}</span><p>{link.text}</p></blockquote>) : <div className="mp-lens-empty">No matching source material found.</div>}</section>; }
export function SourceLens({ alternatives, identity }: {
    alternatives: Alternative[];
    identity: string;
}) {
 const reference = useSubmissionReference();

    const [selection, setSelection] = useState<{
        left: string;
        right: string;
    }>(() => {
        try {
            return JSON.parse(sessionStorage.getItem(`mosaic:source-selection:${identity}`) || "null") || { left: "", right: "" };
        }
        catch {
            return { left: "", right: "" };
        }
    });
    const proposals = alternatives.filter(alt => alt.type === "proposal");
    const left = alternatives.find(alt => alt.id === selection.left) || (proposals.length >= 2 ? proposals[0] : alternatives.find(alt => alt.type === "shared")) || alternatives[0];
    const right = alternatives.find(alt => alt.id === selection.right && alt.id !== left?.id) || proposals.find(alt => alt.id !== left?.id) || alternatives.find(alt => alt.id !== left?.id);
    if (!left || !right)
        return <div className="mp-comparison-empty">At least two alternatives are required before comparison lenses are available.</div>;
    const analysis = reference.analyze(left, right);
    const choose = (next: {
        left: string;
        right: string;
    }) => {
        setSelection(next);
        try {
            sessionStorage.setItem(`mosaic:source-selection:${identity}`, JSON.stringify(next));
        }
        catch { /* Optional. */ }
    };
    return <><div className="mp-comparison-base-row"><label className="mp-comparison-base-select"><span>Compare from</span><select value={left.id} onChange={event => choose({ left: event.target.value, right: right.id === event.target.value ? left.id : right.id })}>{alternatives.map(alt => <option key={alt.id} value={alt.id}>{alt.label}</option>)}</select></label></div><div className="mp-comparison-body"><div className="mp-comparison-choice-list"><div className="mp-comparison-choice-heading"><span>Alternatives</span><strong>Hover or focus to preview</strong></div>{alternatives.filter(alt => alt.id !== left.id).map(alt => <button key={alt.id} className={`mp-comparison-choice ${alt.id === right.id ? "selected" : ""}`} data-comparison-alternative-id={alt.id} aria-pressed={alt.id === right.id} onMouseEnter={() => choose({ left: left.id, right: alt.id })} onFocus={() => choose({ left: left.id, right: alt.id })} onClick={() => choose({ left: left.id, right: alt.id })}><span>{alt.label}</span><small>{alt.meta}</small><em>{reference.analyze(left, alt).rightDifferentEdgeCount} differing edges</em></button>)}</div><div className="mp-comparison-preview"><div className="mp-comparison-summary">{[["Exact matches", analysis.sameEdgeCount], ["Base differs", analysis.leftDifferentEdgeCount], ["Alternative differs", analysis.rightDifferentEdgeCount], ["Changed nodes", analysis.differentNodeCount]].map(([label, value]) => <span className="mp-comparison-stat" key={label}><strong>{value}</strong>{label}</span>)}</div><div className="mp-evidence-lens">{(["left", "right"] as const).map(side => { const alternative = side === "left" ? left : right; const edges = analysis[side].edges; const different = edges.filter(item => item.status !== "same"); const show = different.length ? different : edges; return <article key={side} className={`mp-lens-side mp-evidence-side ${side}`}><div className="mp-comparison-side-heading"><div><strong>{alternative.label}</strong><span>{different.length ? "Disputed source links" : "Model-source links"}</span></div></div><div className="mp-evidence-list">{show.length ? show.slice(0, 8).map((item, index) => <EvidenceItem key={`${item.edge.id}:${index}`} analysis={item}/>) : <div className="mp-lens-empty">No graph edges to link to source materials.</div>}{show.length > 8 && <div className="mp-lens-empty">{show.length - 8} more edges not shown.</div>}</div></article>; })}</div></div></div></>;
}
