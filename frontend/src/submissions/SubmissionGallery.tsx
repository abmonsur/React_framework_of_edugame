import { useSubmissionReference } from "./context";
import { useState } from "react";
import { useSession } from "../state/session";
import { useAction } from "../hooks/useAction";
import { SubmissionGraph } from "./SubmissionGraph";
import { type Proposal, type Score, type Change, type Edge, type SubmissionGame } from "./types";
function EdgeDetails({ edge }: {
    edge?: Edge;
}) {
 const reference = useSubmissionReference();
 return edge ? <dl className="mp-edge-details">{[["Source", reference.nodeLabel(edge.source)], ["Label", edge.label], ["Target", reference.nodeLabel(edge.target)]].map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl> : <p>Unknown edge.</p>; }
function ChangeDetails({ change }: {
    change: Change;
}) {
    const { game } = useSession();
    if (change.action === "batch")
        return <div className="mp-stack">{change.changes?.map((item, i) => <article key={i} className="mp-proposal-edge"><strong>Edge {i + 1}</strong><ChangeDetails change={item}/></article>)}</div>;
    if (change.action === "remove") {
        const edge = game?.sharedEdges.find(edge => edge.id === change.edgeId);
        return edge ? <EdgeDetails edge={edge}/> : <p><strong>Edge:</strong> {change.edgeId}</p>;
    }
    return <>{change.action === "update" && <p><strong>Original edge:</strong> {change.edgeId}</p>}<EdgeDetails edge={change.edge}/></>;
}
export function SubmissionScore({ score }: {
    score: Score;
}) { return <section className="mp-proposal-score"><div className="mp-proposal-score-heading"><strong>Submission score</strong>{score.scoredAt && <span>{new Date(score.scoredAt).toLocaleString()}</span>}</div><div className="mp-score-grid">{[["Precision", `${Math.round(score.precision * 100)}%`], ["Recall", `${Math.round(score.recall * 100)}%`], ["F1", `${Math.round(score.f1 * 100)}%`], ["Correct", `${Number(score.correctEdgeCount || 0)}/${Number(score.goldEdgeCount || 0)}`]].map(([label, value]) => <div className="mp-stat" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div><p>{Number(score.missingEdgeCount || 0)} missing, {Number(score.incorrectEdgeCount || 0)} incorrect, {Number(score.reversedEdgeCount || 0)} reversed, {Number(score.wronglyLabeledEdgeCount || 0)} wrongly labeled</p></section>; }
function ProposalCard({ proposal, identity, teacher = false, selected = true }: {
    proposal: Proposal;
    identity: string;
    teacher?: boolean;
    selected?: boolean;
}) {
 const reference = useSubmissionReference();

    const { game } = useSession();
    const action = useAction();
    const puzzle = proposal.metadata?.type === "puzzle-board";
    return <article className={`mp-proposal-card ${proposal.status === "executed" ? "executed" : ""} ${teacher ? "mp-proposal-card-selected" : "mp-student-submitted-proposal"}`} tabIndex={teacher ? 0 : undefined} role={teacher ? "button" : undefined} aria-label={teacher ? "Select proposal" : undefined} onClick={teacher ? event => {
            if (!(event.target as Element).closest("button,input,select,textarea,a"))
                void action.run(() => reference.select(game!.id, proposal.id, reference.userName(proposal.playerId)));
        } : undefined} onKeyDown={teacher ? event => {
            if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                void action.run(() => reference.select(game!.id, proposal.id, reference.userName(proposal.playerId)));
            }
        } : undefined}>
  {puzzle ? <SubmissionGraph proposal={proposal} identity={identity} selected={selected}/> : <><div className="mp-proposal-meta"><span>{proposal.id}</span><span>{proposal.status}</span></div><strong>{{ add: "Add edge", remove: "Remove edge", update: "Update edge", batch: "Puzzle graph proposal" }[proposal.change.action] || "Graph change"}</strong>{proposal.executedAt && <p><strong>Executed:</strong> {new Date(proposal.executedAt).toLocaleString()}</p>}<ChangeDetails change={proposal.change}/>{proposal.rationale && <p><strong>Rationale:</strong> {proposal.rationale}</p>}</>}
  {proposal.score && <SubmissionScore score={proposal.score}/>} {action.error && <p role="alert">{action.error}</p>}
 </article>;
}
export function TeacherSubmissionReview({ game }: {
    game: SubmissionGame;
}) {
 const reference = useSubmissionReference();

    const { user } = useSession();
    const students = game.players.filter(p => p.role === "student"), proposals = game.proposals || [];
    const identity = `${user!.id}:${game.id}:teacher-review`;
    const [selected, setSelected] = useState(() => {
        try {
            return sessionStorage.getItem(`mosaic:teacher-selection:${identity}`) || "";
        }
        catch {
            return "";
        }
    });
    const action = useAction();
    const submitted = students.filter(player => proposals.some(p => p.playerId === player.id));
    const current = submitted.find(p => p.id === selected) || submitted[0];
    const forPlayer = current ? proposals.filter(p => p.playerId === current.id) : [];
    const scorable = reference.latestScorable(forPlayer);
    const proposal = scorable || forPlayer[forPlayer.length - 1];
    const choose = (id: string) => {
        setSelected(id);
        try {
            sessionStorage.setItem(`mosaic:teacher-selection:${identity}`, id);
        }
        catch { /* Optional. */ }
    };
    return <div className="mp-proposals-review-layout"><aside className="mp-proposal-student-panel"><div className="mp-proposal-list-header"><div><span className="mp-proposal-panel-kicker">STUDENTS</span><strong>Submissions</strong></div><span className="mp-proposal-count">{submitted.length}/{students.length}</span></div><div className="mp-proposal-student-list">{students.map(student => { const has = proposals.some(p => p.playerId === student.id); return <div key={student.id} className={`mp-proposal-student-row ${current?.id === student.id ? "selected" : ""} ${has ? "" : "not-submitted"}`} onClick={() => has && choose(student.id)}><div className="mp-proposal-student-info"><p className="mp-proposal-student-name">{student.username}</p><div className="mp-proposal-student-meta">{has ? <span className="mp-proposal-submitted"><span className="mp-proposal-submitted-dot" aria-hidden="true"/>Submitted</span> : "Not submitted"}</div></div>{has && <button className="mp-proposal-view-button" onClick={event => { event.stopPropagation(); choose(student.id); }}>{student.id === current?.id ? "Viewing" : "View →"}</button>}</div>; })}</div><div className="mp-proposal-progress"><div className="mp-proposal-progress-row"><span>Submission progress</span><strong>{submitted.length} of {students.length}</strong></div><div className="mp-proposal-progress-track"><div className="mp-proposal-progress-bar" style={{ width: `${students.length ? submitted.length / students.length * 100 : 0}%` }}/></div></div></aside><section className="mp-selected-proposal-panel">{current && proposal ? <><div className="mp-selected-proposal-header"><div className="mp-selected-proposal-title"><span className="mp-proposal-panel-kicker">SELECTED PROPOSAL</span><h3>{current.username}'s proposal</h3><p>Review the student's submitted event graph.</p></div><div className="mp-selected-proposal-actions"><span className="mp-selected-submitted-badge">✓ Submitted</span>{scorable && <button className="mp-selected-score-button" disabled={action.pending} onClick={() => void action.run(() => reference.score(game.id, scorable.id, current.username))}>{scorable.score ? "Rescore submission" : "Score submission"}</button>}</div></div>{action.error && <p role="alert">{action.error}</p>}<div className="mp-selected-proposal-graph"><ProposalCard key={current.id} proposal={proposal} identity={`${identity}:${current.id}`} teacher/></div></> : <div className="mp-proposal-empty-review"><div className="mp-proposal-empty-icon">○</div><strong>No proposals submitted yet</strong><p>Student proposals will appear here after they are submitted.</p></div>}</section></div>;
}
export function SubmissionGallery() {
    const { game: raw, user } = useSession();
    if (!raw || !user)
        return null;
    const game = raw as SubmissionGame;
    return <div id="mpProposalList" className="mp-stack" data-native-submissions="true">{user.role === "teacher" && game.phase !== "setup" ? <TeacherSubmissionReview key={`${user.id}:${game.id}`} game={game}/> : user.role === "teacher" ? <TeacherSetupGallery game={game}/> : <StudentSubmission game={game}/>}</div>;
}
function StudentSubmission({ game }: {
    game: SubmissionGame;
}) { const { user } = useSession(); const own = (game.proposals || []).filter(p => p.playerId === user!.id); const proposal = own[own.length - 1]; return proposal ? <section className="mp-student-work"><div className="mp-student-work-heading"><strong>Your submitted proposal</strong></div><ProposalCard proposal={proposal} identity={`${user!.id}:${game.id}:individual:${user!.id}`}/></section> : <p>{game.phase === "initial_proposals" ? `You have not yet submitted a proposal.${game.puzzleData ? " Build it on the proposal board above and click “Submit initial proposal”." : ""}` : "You did not submit a proposal during Initial Proposals."}</p>; }
function TeacherSetupGallery({ game }: {
    game: SubmissionGame;
}) { return <>{game.players.filter(player => player.role === "student").map(player => <TeacherSetupPlayer key={player.id} game={game} player={player}/>)}</>; }
function TeacherSetupPlayer({ game, player }: {
    game: SubmissionGame;
    player: SubmissionGame["players"][number];
}) {
 const reference = useSubmissionReference();

    const { user } = useSession();
    const action = useAction();
    const proposals = (game.proposals || []).filter(p => p.playerId === player.id), latest = proposals[proposals.length - 1], scorable = reference.latestScorable(proposals);
    return <section className="mp-student-work"><div className="mp-student-work-heading"><strong>{player.username}</strong><span>{proposals.length} proposal{proposals.length === 1 ? "" : "s"}</span>{scorable && <button className="secondary" disabled={action.pending} onClick={() => void action.run(() => reference.score(game.id, scorable.id, player.username))}>{scorable.score ? "Rescore submission" : "Score submission"}</button>}</div>{action.error && <p role="alert">{action.error}</p>}{latest ? <ProposalCard proposal={latest} identity={`${user!.id}:${game.id}:setup-submission:${player.id}`} teacher selected={false}/> : <p>No proposals submitted yet.</p>}</section>;
}
