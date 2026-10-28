import { useSubmissionReference } from "./context";
import { useMemo, useState } from "react";
import { useSession } from "../state/session";
import { GraphLens } from "./GraphLens";
import { EventLens } from "./EventLens";
import { SourceLens } from "./SourceLens";
import { AllSubmissionsView } from "./AllSubmissionsView";
const lenses = [{ id: "graph", label: "Graph lens", description: "Displays model structure and the predictions that follow from each alternative." }, { id: "event", label: "Event lens", description: "Explore how players connected story elements to a selected event." }, { id: "source", label: "Source lens", description: "Highlights relationships between model components and links to teacher-provided passages, figures, or data." }];
export function ComparisonWorkspace() {
 const reference = useSubmissionReference();

    const { game, user, activeTab } = useSession();
    const identity = `${user!.id}:${game!.id}`;
    const data = useMemo(() => reference.describe(game!.id), [game]);
    const [selected, setSelected] = useState(() => {
        try {
            return sessionStorage.getItem(`mosaic:lens-selection:${identity}`) || "graph";
        }
        catch {
            return "graph";
        }
    });
    const lens = lenses.some(l => l.id === selected) ? selected : "graph";
    const graphShow = !["setup", "initial_proposals"].includes(game!.phase) && data.alternatives.length >= 2;
    const submissions = useMemo(() => data.submissions.map(sub => ({ ...sub, edges: data.alternatives.find(alt => alt.id === sub.id)?.edges || [] })), [data]);
    if (user!.role === "teacher")
        return <section id="mpLensesPanel" className="mp-workspace-panel mp-lenses-panel" data-workspace-panel="lenses" hidden={activeTab !== "lenses"}><div className="mp-comparison-body single-board" data-native-submissions="true"><AllSubmissionsView data={data} identity={`${identity}:all-submissions`}/></div></section>;
    if (!graphShow)
        return <section id="mpLensesPanel" className="mp-workspace-panel mp-lenses-panel" data-workspace-panel="lenses" hidden={activeTab !== "lenses"}><div className="mp-comparison-empty"><div><span>Comparison Lenses</span><h4>Comparison unavailable</h4><p>At least two alternatives are required before comparison lenses are available.</p></div></div></section>;
    const titles = { graph: "How Players Connected the Story", event: "Explore Connections by Event", source: "Compare Alternatives" };
    return <section id="mpLensesPanel" data-workspace-panel="lenses" hidden={activeTab !== "lenses"} data-native-submissions="true" className={lens === "graph" ? "mp-workspace-panel mp-lenses-panel graph-lens-active" : lens === "event" ? "mp-workspace-panel mp-lenses-panel event-lens-active" : "mp-workspace-panel mp-lenses-panel"}><div className="mp-comparison-heading"><div className="mp-lens-heading-content"><span className="mp-lens-eyebrow">Comparison Lenses</span><h4 id="mpComparisonTitle">{titles[lens as keyof typeof titles]}</h4>{lens !== "source" && <p className="mp-lens-description">{lens === "graph" ? "See how each player connected story elements in their proposal. Each player's connections are shown in a different color." : "Select an event to see how each player connected story elements to it. Colors identify each player's connections."}</p>}</div><div className="mp-comparison-heading-actions"><div className="mp-lens-tabs">{lenses.map(item => <button key={item.id} className={lens === item.id ? "active" : ""} title={item.description} aria-label={`${item.label}: ${item.description}`} aria-pressed={lens === item.id} onClick={() => {
                setSelected(item.id);
                try {
                    sessionStorage.setItem(`mosaic:lens-selection:${identity}`, item.id);
                }
                catch { /* Optional. */ }
            }}>{item.label}</button>)}</div></div></div>
 {lens === "graph" && <div className="mp-comparison-body single-board mp-graph-lens-body"><GraphLens submissions={submissions} identity={`${identity}:graph`}/></div>}
 {lens === "event" && <div className="mp-comparison-body single-board mp-event-lens-body"><EventLens submissions={submissions} identity={`${identity}:event`}/></div>}
 {lens === "source" && <div><SourceLens alternatives={data.alternatives} identity={`${identity}:source`}/></div>}
 </section>;
}
