import { useState, type FormEvent } from "react";
import { useSession } from "../state/session";
import { usePhaseMutation } from "../discussion/usePhaseMutation";
export function GenericProposalForm() {
    const { game, user, feedback } = useSession();
    const mutation = usePhaseMutation();
    const [action, setAction] = useState("add");
    if (!game || user?.role !== "student" || game.phase !== "initial_proposals" || game.puzzleData?.events.length)
        return null;
    async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget, data = new FormData(form); const change = { action, ...(action === "add" ? {} : { edgeId: data.get("edgeId") }), ...(action === "remove" ? {} : { source: data.get("source"), target: data.get("target"), label: data.get("label") }) }; if (await mutation.run("proposals", { change, rationale: data.get("rationale") })) {
        form.reset();
        setAction("add");
        feedback("status", "Proposal submitted privately.");
    } }
    return <><form id="mpProposalForm" className="mp-inline-form" onSubmit={submit}><select name="action" aria-label="Proposal action" value={action} onChange={event => setAction(event.target.value)}><option value="add">Add edge</option><option value="remove">Remove edge</option><option value="update">Update edge</option></select><select name="edgeId" aria-label="Existing connection" disabled={action === "add"}>{game.sharedEdges.map(edge => <option key={edge.id} value={edge.id}>{game.nodes.find(n => n.id === edge.source)?.label || edge.source} {edge.label} {game.nodes.find(n => n.id === edge.target)?.label || edge.target}</option>)}</select><select name="source" aria-label="Source node" disabled={action === "remove"}>{game.nodes.map(node => <option key={node.id} value={node.id}>{node.label}</option>)}</select><input name="label" aria-label="Relationship label" placeholder="Relationship label" disabled={action === "remove"}/><select name="target" aria-label="Target node" disabled={action === "remove"}>{game.nodes.map(node => <option key={node.id} value={node.id}>{node.label}</option>)}</select><textarea name="rationale" aria-label="Proposal rationale" placeholder="Rationale"/><button type="submit" disabled={mutation.pending}>Submit proposal</button></form>{mutation.error && <p role="alert">{mutation.error}</p>}</>;
}
