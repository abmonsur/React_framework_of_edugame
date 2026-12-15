import { useSubmissionReference } from "./context";
import { useSession } from "../state/session";
import { StoryReview, type ReviewEvent, type ReviewPiece } from "../puzzle/StoryReview";
import { usePuzzleImages } from "../puzzle/usePuzzleImages";
import type { PuzzleData } from "../puzzle/types";
import type { Proposal, IndividualData, SubmittedEvent, PlacementGroup, Contributor } from "./types";

export function submittedPieces(event: SubmittedEvent): ReviewPiece[] {
  return event.slots.flatMap(slot => {
    const id = slot.placedArgumentId || slot.connectedPieceId;
    if (!id || slot.filled === false) return [];
    return [{id, value: slot.placedValue || id, role: slot.role}];
  });
}

// Compare each contributor's complete answer. Combining independent slot
// majorities could show a relationship that no student actually proposed.
export function groupedAnswers(groups: PlacementGroup[]) {
  const answers = new Map<string, {pieces: ReviewPiece[]; contributors: Contributor[]}>();
  for (const group of groups) for (const contributor of group.contributors) {
    const answer = answers.get(contributor.id) || {pieces: [], contributors: [contributor]};
    answer.pieces.push({id:group.pieceId, value:group.piece.value || group.pieceId, role:group.slot.role});
    answers.set(contributor.id, answer);
  }
  const unique = new Map<string, {pieces: ReviewPiece[]; contributors: Contributor[]}>();
  for (const answer of answers.values()) {
    const key = JSON.stringify(answer.pieces.map(p => [p.role,p.id]).sort());
    const prior = unique.get(key);
    if (prior) prior.contributors.push(...answer.contributors);
    else unique.set(key,answer);
  }
  return [...unique.values()];
}

export function SubmissionBoard({identity, proposalId, data, groups, pending = []}: {
  identity: string; proposalId: string; data: IndividualData;
  groups?: PlacementGroup[]; count?: number; pending?: {a:string; b:string}[];
}) {
  const reference = useSubmissionReference();
  const { game } = useSession();
  const puzzle = game?.puzzleData as PuzzleData | undefined;
  const scenes = usePuzzleImages(puzzle?.scenes || []);
  const events: ReviewEvent[] = [];
  const used = new Set<string>();
  for (const event of [...data.events].sort((a,b) => a.order-b.order)) {
    const source = puzzle?.events.find(item => item.id === event.id);
    const index = source?.scene_index ?? reference.scene(event)?.order ?? event.order;
    const scene = scenes.find(s => s.order === index) || scenes[index];
    const answers = groups ? groupedAnswers(groups.filter(g => g.eventId === event.id)) : [{pieces:submittedPieces(event)}];
    for (const answer of answers) {
      if (!answer.pieces.length) continue;
      answer.pieces.forEach(p => used.add(p.id));
      events.push({...answer, id:event.id, trigger:event.trigger || source?.trigger || "Event", scene});
    }
  }
  const loose = new Map(data.loosePieces.map(p => [p.pieceId, {id:p.pieceId,value:p.value || p.pieceId}]));
  for (const {a,b} of pending) {
    const first = loose.get(a), second = loose.get(b);
    if (!first || !second || a === b) continue;
    events.push({id:JSON.stringify([a,b]),trigger:"No event assigned",pieces:[first,second]});
    used.add(a);
    used.add(b);
  }
  return <StoryReview key={identity} identity={identity} proposalId={proposalId} events={events}
    loose={[...loose.values()].filter(p => !used.has(p.id))}
    title={groups ? "Submitted connections" : `${data.filled} of ${data.total} slots filled`}/>;
}

export function SubmissionGraph({proposal, identity}: {proposal: Proposal; identity: string; selected?: boolean}) {
  const reference = useSubmissionReference();
  const { game } = useSession();
  // Keep loose pieces available for unassigned pairs, even if a node is also
  // connected elsewhere. The review layout ignores saved canvas coordinates.
  const data = reference.individual(game!.id, proposal, false);
  const progress = proposal.metadata?.puzzleProgress || proposal.metadata?.puzzle?.progress;
  const pending = (progress as {pendingLinks?: {a:string; b:string}[]} | undefined)?.pendingLinks;
  return data ? <SubmissionBoard identity={identity+":"+proposal.id} proposalId={proposal.id} data={data}
    pending={Array.isArray(pending) ? pending : []}/> : <p>No puzzle board was included in this submission.</p>;
}
