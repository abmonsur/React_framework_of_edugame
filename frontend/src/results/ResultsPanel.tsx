import { useLocation } from "react-router-dom";
import { useSession } from "../state/session";
import { DiscussionPanel } from "../discussion/DiscussionPanel";
import { laterPhase, scoreForPhase, number, percent, type GraphScore, type FinalResults, type Participation, type ResultsGame } from "./types";
export function ScorePanel({ score }: { score: GraphScore | null }) {
  return <div id="mpScoringSummary" className="mp-score-grid">{score ? [["Precision",percent(score.precision)],["Recall",percent(score.recall)],["F1",percent(score.f1)],["Correct",`${number(score.correctEdgeCount)}/${number(score.goldEdgeCount)}`]].map(([label,value]) => <div key={label} className="mp-stat"><strong>{value}</strong><span>{label}</span></div>) : <p>No score yet.</p>}</div>;
}
export function ScoreBreakdown({ results }: { results: FinalResults }) {
  return <article className="mp-final-card"><p>Phase 2 F1: {percent(results.phase2Accuracy?.f1)}</p><p>Final graph F1: {percent(results.finalGraphAccuracy?.f1)}</p><p>Hint penalties: {number(results.hintPenalties)}</p><p>Correction points: {number(results.correctionPoints)}</p><p>Team score: {number(results.teamScore)}</p></article>;
}
export function PlayerResults({ entry }: { entry: Participation }) {
  return <article className="mp-final-card" data-results-player-id={entry.user.id}><strong>{entry.user.username}</strong><p>Proposals: {number(entry.proposalsSubmitted)} submitted, {number(entry.proposalsExecuted)} executed</p><p>Corrections: {number(entry.correctionsSubmitted)} submitted, {number(entry.correctionsApplied)} applied</p><p>Approvals: {number(entry.approvalsGiven)}; chat messages: {number(entry.chatsSent)}; hints: {number(entry.hintsUsed)}</p></article>;
}
// Both roles receive the same server participation fields; no teacher-only score or hidden individual totals exist.
export function TeacherResults({ results }: { results: FinalResults }) {
  return <><ScoreBreakdown results={results}/>{results.individualParticipation?.map(entry => <PlayerResults key={entry.user.id} entry={entry}/>)}{!results.individualParticipation?.length && <p>Participation results unavailable.</p>}</>;
}
export function FeedbackPanel({ game, score }: { game: ResultsGame; score: GraphScore | null }) {
  const label=(edge: {source:string;target:string;label:string}) => `${game.nodes.find(node=>node.id===edge.source)?.label || edge.source} ${edge.label} ${game.nodes.find(node=>node.id===edge.target)?.label || edge.target}`;
  const issues=(score?.edgeAnalyses || []).filter(issue=>issue.status!=="correct");
  const missing=score?.missingEdges || [];
  return <div id="mpIssueList" className="mp-stack" hidden={game.phase==="scoring_discussion"}>{issues.map((issue,index)=><article className="mp-issue-card" key={`edge:${issue.edge.id || index}`}><strong>{issue.status?.replace(/_/g," ") || "incorrect"}</strong><p>{label(issue.edge)}</p>{issue.expected && <p>Expected: {label(issue.expected)}</p>}</article>)}{missing.map((issue,index)=><article className="mp-issue-card" key={`missing:${issue.edge.id || index}`}><strong>missing</strong><p>{label(issue.edge)}</p></article>)}{!issues.length && !missing.length && <p>{score ? "No scoring issues." : "Scoring feedback unavailable."}</p>}</div>;
}
export function ResultsPanel() {
  const {game: raw,user,activeTab}=useSession();const {pathname}=useLocation();
  if(!raw || !user)return null;const game=raw as ResultsGame;
  const visible=laterPhase(game.phase)&&activeTab==="results"&&pathname===`/games/${encodeURIComponent(game.id)}`;
  return <section id="reactScoringPanel" className="mp-panel" data-workspace-panel="results" data-native-results hidden={!visible}><h3>Scoring and Results</h3><ScorePanel score={scoreForPhase(game)}/><DiscussionPanel/><FeedbackPanel game={game} score={scoreForPhase(game)}/><div id="mpFinalResults" className="mp-stack">{game.finalResults ? <TeacherResults results={game.finalResults}/> : game.phase==="final_results" ? <p role="status">Final results unavailable.</p> : null}</div></section>;
}
