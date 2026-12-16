import { AnswerKey } from "./AnswerKey";
import { CollaborativeResults } from "./CollaborativeResults";
import type { ReviewScore } from "./reviewLayout";
import { useLocation } from "react-router-dom";
import { useSession } from "../state/session";
import { DiscussionPanel } from "../discussion/DiscussionPanel";
import { ResultsGraph } from "./ResultsGraph";
import { laterPhase, scoreForPhase, number, percent, type BadgeAward, type GraphScore, type FinalResults, type Participation, type ResultsGame } from "./types";
export function ScorePanel({ score, review }: { score: GraphScore | null; review?: ReviewScore }) {
  return <div id="mpScoringSummary" className="mp-score-grid">{score ? [["Precision",percent(score.precision)],["Recall",percent(score.recall)],[review ? "F1 Score" : "F1",percent(score.f1)],[review?.assignments ? "Correct assignments" : "Correct",review ? number(score.correctEdgeCount) : `${number(score.correctEdgeCount)}/${number(score.goldEdgeCount)}`]].map(([label,value]) => <div key={label} className="mp-stat"><strong>{value}</strong><span>{label}</span></div>) : <p>No score yet.</p>}</div>;
}
export function ScoreBreakdown({ results }: { results: FinalResults }) {
  const metrics = [
    ["Starting graph", percent(results.phase2Accuracy?.f1)],
    ["Final graph", percent(results.finalGraphAccuracy?.f1)],
    ["Correction points", number(results.correctionPoints)],
    ["Hint penalties", number(results.hintPenalties)],
  ];
  return <section className="mp-final-scorecard" aria-labelledby="mpFinalScoreTitle">
    <div className="mp-final-score-hero"><span>TEAM SCORE</span><strong id="mpFinalScoreTitle">{number(results.teamScore)}</strong><p>points</p></div>
    <div className="mp-final-score-metrics">{metrics.map(([label,value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
  </section>;
}
const AREA_LABELS: Record<string, string> = { reading: "Reading", evidence: "Evidence", building: "Building", fixing: "Fixing", independence: "Independence", teamwork: "Teamwork", discussion: "Discussion" };
export function BadgeTile({ badge, earned = true }: { badge: { key: string; label: string; icon?: string; detail?: string; description?: string }; earned?: boolean }) {
  return <div className={`mp-badge-tile ${earned ? "is-earned" : "is-locked"}`} data-badge-key={badge.key}><span className="mp-badge-tile-icon" aria-hidden="true">{badge.icon || "🏅"}</span><div><strong>{badge.label}</strong>{(badge.detail || badge.description) && <p>{badge.detail || badge.description}</p>}</div></div>;
}
export function AreaBars({ areas }: { areas?: Record<string, number> }) {
  const entries = Object.entries(areas || {});
  if (!entries.length) return null;
  return <div className="mp-strength-bars" aria-label="Strength by area">{entries.map(([key, value]) => <div key={key} className="mp-strength-bar"><span>{AREA_LABELS[key] || key}</span><div className="mp-strength-bar-track"><div style={{ width: `${Math.round(value * 100)}%` }} /></div><em>{Math.round(value * 100)}%</em></div>)}</div>;
}
/** A student's own end-of-game card: earned badges, their main strength, and one thing to try next time. */
export function MyStrengths({ entry }: { entry: Participation }) {
  const badges = entry.badges || [];
  const { strength, tip, areas } = entry.profile || {};
  return <section id="mpMyStrengths" className="mp-strengths-card" aria-labelledby="mpMyStrengthsTitle">
    <div className="mp-strengths-heading"><span>YOUR GAME REPORT</span><h4 id="mpMyStrengthsTitle">{badges.length ? `You earned ${badges.length} badge${badges.length === 1 ? "" : "s"}!` : "Your strengths"}</h4></div>
    {badges.length ? <div className="mp-badge-tiles">{badges.map(badge => <BadgeTile key={badge.key} badge={badge} />)}</div> : <p className="mp-strengths-empty">No badges this game — but here is where you did best and what to try next.</p>}
    <div className="mp-strengths-notes">
      {strength && <p className="mp-strength-note is-strength"><span aria-hidden="true">⭐</span><span><strong>Your strength: {strength.label}.</strong> {strength.text}</span></p>}
      {tip && <p className="mp-strength-note is-tip"><span aria-hidden="true">🎯</span><span><strong>Try next time: {tip.label}.</strong> {tip.text}</span></p>}
    </div>
    <AreaBars areas={areas} />
  </section>;
}
export function PlayerResults({ entry }: { entry: Participation }) {
  return <article className="mp-final-card" data-results-player-id={entry.user.id}><strong>{entry.user.username}</strong>{Boolean(entry.badges?.length) && <div className="mp-badge-row">{entry.badges!.map(badge => <span key={badge.key} className="mp-badge mp-earned-badge" data-badge-key={badge.key} title={badge.detail}>{badge.icon ? `${badge.icon} ` : ""}{badge.label}</span>)}</div>}<p>Proposals: {number(entry.proposalsSubmitted)} submitted, {number(entry.proposalsExecuted)} executed</p><p>Corrections: {number(entry.correctionsSubmitted)} submitted, {number(entry.correctionsApplied)} applied</p><p>Approvals: {number(entry.approvalsGiven)}; chat messages: {number(entry.chatsSent)}; hints: {number(entry.hintsUsed)}</p></article>;
}
/** Teacher overview: who earned what, and each student's main strength and growth area. */
export function ClassStrengths({ entries, badges }: { entries: Participation[]; badges: Record<string, BadgeAward> }) {
  const awards = Object.values(badges);
  return <section className="mp-class-strengths" aria-labelledby="mpClassStrengthsTitle"><h4 id="mpClassStrengthsTitle">Class strengths</h4><div className="mp-class-strengths-scroll"><table>
    <thead><tr><th scope="col">Student</th>{awards.map(award => <th key={award.key} scope="col" title={award.label}><span aria-hidden="true">{award.icon || "🏅"}</span><span className="mp-visually-hidden">{award.label}</span></th>)}<th scope="col">Strength</th><th scope="col">Try next time</th></tr></thead>
    <tbody>{entries.map(entry => <tr key={entry.user.id} data-results-player-id={entry.user.id}><th scope="row">{entry.user.username}</th>{awards.map(award => { const badge = entry.badges?.find(item => item.key === award.key); return <td key={award.key} className={`mp-badge-cell ${badge ? "is-earned" : ""}`} title={badge?.detail || `${award.label}: not earned`}>{badge ? "✓" : "·"}</td>; })}<td>{entry.profile?.strength?.label || "—"}</td><td>{entry.profile?.tip?.label || "—"}</td></tr>)}</tbody>
  </table></div></section>;
}
export function BadgeResults({ badges }: { badges: Record<string, BadgeAward> }) {
  const awards = Object.values(badges || {});
  if (!awards.length) return null;
  return <div id="mpBadgeResults" className="mp-stack"><h4>Badges</h4><div className="mp-badge-board">{awards.map(award => <article className={`mp-badge-award ${award.winners.length ? "is-awarded" : ""}`} key={award.key} data-badge-key={award.key}><div className="mp-badge-award-heading"><span className="mp-badge-tile-icon" aria-hidden="true">{award.icon || "🏅"}</span><strong>{award.label}</strong></div><p>{award.description}</p>{award.criteria && <p className="mp-badge-criteria">{award.criteria}</p>}<p className="mp-badge-winners">{award.winners.length ? award.winners.map(winner => winner.username).join(", ") : "Not earned this game."}</p></article>)}</div></div>;
}
// Both roles receive the same server participation fields; no teacher-only score or hidden individual totals exist.
export function TeacherResults({ results, userId, teacher = true }: { results: FinalResults; userId?: string; teacher?: boolean }) {
  const entries = results.individualParticipation || [];
  const mine = entries.find(entry => entry.user.id === userId);
  return <><ScoreBreakdown results={results}/>{!teacher && mine && <MyStrengths entry={mine} />}{teacher && entries.length > 0 && <ClassStrengths entries={entries} badges={results.badges || {}} />}{teacher && <BadgeResults badges={results.badges || {}}/>}{teacher && <details className="mp-participation-details"><summary>Participation details</summary>{entries.map(entry => <PlayerResults key={entry.user.id} entry={entry}/>)}</details>}{!entries.length && <p>Participation results unavailable.</p>}</>;
}
export function FeedbackPanel({ game, score }: { game: ResultsGame; score: GraphScore | null }) {
  const label=(edge: {source:string;target:string;label:string}) => `${game.nodes.find(node=>node.id===edge.source)?.label || edge.source} ${edge.label} ${game.nodes.find(node=>node.id===edge.target)?.label || edge.target}`;
  const issues=(score?.edgeAnalyses || []).filter(issue=>issue.status!=="correct");
  const missing=score?.missingEdges || [];
  return <div id="mpIssueList" className="mp-stack">{issues.map((issue,index)=><article className="mp-issue-card" key={`edge:${issue.edge.id || index}`}><strong>{issue.status?.replace(/_/g," ") || "incorrect"}</strong><p>{label(issue.edge)}</p>{issue.expected && <p>Expected: {label(issue.expected)}</p>}</article>)}{missing.map((issue,index)=><article className="mp-issue-card" key={`missing:${issue.edge.id || index}`}><strong>missing</strong><p>{label(issue.edge)}</p></article>)}{!issues.length && !missing.length && <p>{score ? "No scoring issues." : "Scoring feedback unavailable."}</p>}</div>;
}
export function ResultsPanel() {
  const {game: raw,user,activeTab}=useSession();const {pathname}=useLocation();
  if(!raw || !user)return null;const game=raw as ResultsGame;
  const visible=laterPhase(game.phase)&&activeTab==="results"&&pathname===`/games/${encodeURIComponent(game.id)}`;
  const teacher = user.role === "teacher";
  const score = scoreForPhase(game);
  const review = teacher ? game.collaborativeReview : score as ReviewScore | null;
  const final = game.phase === "final_results";
  return <section id="reactScoringPanel" className={`mp-panel ${final ? "mp-final-results-panel" : ""}`} data-workspace-panel="results" data-native-results hidden={!visible}>
    {game.phase === "scoring_discussion" ? <>
      <ScorePanel score={score} review={review || undefined}/>
      {review?.connections && <CollaborativeResults game={game} userId={user.id} teacher={teacher} score={review}/>}
      {teacher && game.collaborativeReview && <details className="review-key">
        <summary>Answer Key <span>Teacher only</span></summary>
        <AnswerKey game={game}/>
      </details>}
    </> : final ? <>
      <header className="mp-final-results-heading"><span>ACTIVITY COMPLETE</span><h3>Final Results</h3><p>See how the team improved its story graph and celebrate everyone’s contributions.</p></header>
      <div id="mpFinalResults" className="mp-stack">{game.finalResults ? <TeacherResults results={game.finalResults} userId={user.id} teacher={user.role==="teacher"}/> : <p role="status">Final results unavailable.</p>}<ResultsGraph visibleOn="results" /></div>
    </> : <><h3>Scoring and Results</h3><ScorePanel score={scoreForPhase(game)}/><DiscussionPanel/><FeedbackPanel game={game} score={scoreForPhase(game)}/><ResultsGraph visibleOn="results" /><div id="mpFinalResults" className="mp-stack" /></>}
  </section>;
}
