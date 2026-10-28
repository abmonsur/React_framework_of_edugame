// Stage 6 read-only data boundary. No DOM renderer is called through this API.
// Preserve the established comparison semantics until their domain helpers move
// into shared TypeScript. React alone owns selection, viewports and rendered UI.
export function createReactSubmissionReference({ state, model, submissions, graphEvent, source, graph, proposals, userName, nodeLabel, edgeLabel, shared }) {
  const requireGame = gameId => { if (state.game?.id !== gameId) throw new Error("Game changed. Reload the current view."); };
  return {
    describe(gameId) {
      requireGame(gameId);
      const alternatives = model.comparisonAlternatives(state.game.proposals || []);
      const latest = submissions.latestSubmissionAlternatives(alternatives.filter(alt => alt.type === "proposal"));
      const players = latest.map(alt => {
        const submission = { ...alt, playerId: alt.proposal.playerId, color: graphEvent.comparisonAlternativeColor(alt), edges: model.comparisonEdges(submissions.edgesForSingleSubmissionBoard(alt), alt.id) };
        submission.placements = submissions.submissionPuzzlePlacements(submission);
        return submission;
      });
      const placements = submissions.allSubmissionPlacementGroups(players);
      return { alternatives, submissions: players, placements, edgeGroups: submissions.allSubmissionEdgeGroups(players),
        events: submissions.allSubmissionComparisonEvents(players, placements).filter(event => placements.some(group => group.eventId === event.id)),
        conflicts: submissions.allSubmissionSlotConflictCount(placements), labels: submissions.allSubmissionNodeLabels(players) };
    },
    individual(gameId, proposal, selectedReview) {
      requireGame(gameId);
      const puzzle = proposal.metadata?.puzzle;
      if (!puzzle?.events?.length) return null;
      const progress = graph.submittedPuzzleProgress(proposal);
      const exact = Boolean(progress && (progress.placedEvents.length || progress.loosePieces.length || progress.slots.length));
      const info = graph.submittedPieceInfoById(puzzle, progress || { loosePieces: [] });
      const events = []; const seen = new Set();
      const add = (eventId, position = {}, index = events.length) => {
        if (!eventId || seen.has(eventId)) return;
        seen.add(eventId);
        const event = puzzle.events.find(event => event.id === eventId) || graph.submittedFallbackEvent(eventId,index);
        const options = exact ? { pieceInfoById: info, slotProgressById: new Map(progress.slots.map(slot => [slot.slotId,slot])), loosePieceIds: new Set(progress.loosePieces.map(piece => piece.pieceId)) } : {};
        events.push({ ...event, position: selectedReview ? null : {
          left: graph.submittedPositionValue(position.left, graph.defaultSubmittedEventPosition(index).left),
          top: graph.submittedPositionValue(position.top, graph.defaultSubmittedEventPosition(index).top) },
          slots: graph.sortedSubmissionSlots(event.slots || []).map((slot,index) => ({...graph.submittedSlotState(slot,options), edgeId:graph.submittedSlotEdgeId(event,slot,index), ...(selectedReview ? {connectedPieceId:""} : {})})) });
      };
      if (exact) {
        progress.placedEvents.forEach((event,index) => add(event.eventId,event,index));
        progress.slots.forEach(slot => add(graph.submittedEventIdForSlotId(slot.slotId)));
      } else [...puzzle.events].sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0)).forEach(event=>add(event.id));
      return {events, exact, loosePieces:(exact ? progress.loosePieces : []).filter(piece => !selectedReview || !progress.slots.some(slot=>slot.pieceId===piece.pieceId)).map(piece => ({...piece,...info.get(piece.pieceId)})), filled:Number(puzzle.filledCount||0), total:Number(puzzle.totalSlots||0)};
    },
    scene: event => graph.sceneForSubmittedEvent(event),
    nodeLabel, edgeLabel, userName,
    roleLabel: graph.submittedRoleLabel,
    wrappedLabel: (...args) => shared.wrappedLabel(...args),
    connectionEvent: connection => graphEvent.findGraphConnectionEvent(connection),
    connectionRole: connection => graphEvent.graphConnectionNodeRole(connection),
    eventForNode: id => graphEvent.comparisonEventForNode(id),
    analyze: (left,right) => model.analyzeGraphAlternatives(left,right),
    evidence: edge => source.sourceLinksForEdge(edge),
    statusLabel: status => model.comparisonStatusLabel(status),
    visualClass: status => model.comparisonVisualClass(status),
    genericLayout: edges => graphEvent.comparisonGraphLayout(model.comparisonNodeIds(edges,[])),
    genericCurve: (...args) => submissions.allSubmissionEdgeGeometry(...args),
    latestScorable: list => proposals.latestScorableProposal(list),
    score(gameId,proposalId,username) {requireGame(gameId);if(state.user?.role!=="teacher")return Promise.reject(new Error("Teacher access required."));return proposals.scoreProposal(proposalId,username);},
    select(gameId,proposalId,username) {requireGame(gameId);return proposals.selectProposal(proposalId,username);},
  };
}
