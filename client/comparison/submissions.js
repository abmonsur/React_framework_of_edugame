export function createComparisonSubmissions({
  SUBMISSION_BOARD_ZOOM_STEP,
  analyzeGraphAlternatives,
  appendSvgArrowMarker,
  appendSvgLabel,
  applySubmissionReviewZoom,
  comparisonAlternativeColor,
  comparisonDirectionKey,
  comparisonEdgeKey,
  comparisonEdges,
  comparisonGraphLayout,
  comparisonNodeIds,
  comparisonNodeSortKey,
  createLensEmptyState,
  createPlayerLegend,
  createPuzzlePieceValue,
  createSubmissionBoardZoomControls,
  createSubmittedPuzzleEdges,
  createSvgElement,
  edgeFromPuzzleSlot,
  edgeLabel,
  els,
  escapeHtml,
  fallbackComparisonSlot,
  mergeComparisonPuzzleEvent,
  nodeLabel,
  nextSubmissionBoardRenderCount,
  normalizeComparisonPuzzleEvent,
  puzzleRoleFromSlotId,
  renderComparisonView,
  sceneForSubmittedEvent,
  setSubmissionReviewZoom,
  sortedSubmissionSlots,
  startSubmissionBoardPan,
  state,
  studentPlayers,
  submissionReviewZoom,
  submittedEventIdForSlotId,
  submittedFallbackEvent,
  submittedPieceInfoById,
  submittedPuzzleProgress,
  submittedRoleLabel,
  submittedSlotEdgeId,
  suppressSubmissionBoardClick,
  syncSubmittedPuzzleBoardStage,
  updateSubmittedPuzzleEdges,
  userName,
}) {
  function latestSubmissionAlternatives(proposalAlternatives = []) {
    const latestByPlayer = new Map();
    proposalAlternatives.forEach((alternative) => {
      const playerId = alternative.proposal?.playerId || alternative.proposalId || alternative.id;
      const current = latestByPlayer.get(playerId);
      if (!current || String(alternative.proposal?.createdAt || "").localeCompare(String(current.proposal?.createdAt || "")) > 0) {
        latestByPlayer.set(playerId, alternative);
      }
    });
    return [...latestByPlayer.values()].sort((left, right) => (
      userName(left.proposal?.playerId).localeCompare(userName(right.proposal?.playerId))
    ));
  }

  function selectedComparisonAlternatives(alternatives) {
    const left = alternatives.find((alternative) => alternative.id === state.comparisonLeftId) || alternatives[0];
    const right = alternatives.find((alternative) => alternative.id === state.comparisonRightId && alternative.id !== left.id)
      || alternatives.find((alternative) => alternative.id !== left.id)
      || alternatives[1];
    return { left, right };
  }

  function syncComparisonSelection(alternatives) {
    const ids = new Set(alternatives.map((alternative) => alternative.id));
    const selectedProposalAlternativeId = state.selectedProposalId ? `proposal:${state.selectedProposalId}` : "";

    if (!ids.has(state.comparisonLeftId) || !ids.has(state.comparisonRightId)) {
      if (selectedProposalAlternativeId && ids.has(selectedProposalAlternativeId)) {
        state.comparisonRightId = selectedProposalAlternativeId;
        state.comparisonLeftId = firstComparisonAlternativeId(alternatives, selectedProposalAlternativeId, ["shared", "proposal", "gold"]);
      } else {
        const proposalIds = alternatives.filter((alternative) => alternative.type === "proposal").map((alternative) => alternative.id);
        if (proposalIds.length >= 2) {
          state.comparisonLeftId = proposalIds[0];
          state.comparisonRightId = proposalIds[1];
        } else {
          state.comparisonLeftId = alternatives.find((alternative) => alternative.type === "shared")?.id || alternatives[0]?.id || "";
          state.comparisonRightId = firstComparisonAlternativeId(alternatives, state.comparisonLeftId, ["proposal", "gold", "shared"]);
        }
      }
    }

    if (state.comparisonLeftId === state.comparisonRightId) {
      state.comparisonRightId = firstComparisonAlternativeId(alternatives, state.comparisonLeftId, ["proposal", "gold", "shared"]);
    }
  }

  function firstComparisonAlternativeId(alternatives, exceptId, preferredTypes = []) {
    for (const type of preferredTypes) {
      const match = alternatives.find((alternative) => alternative.type === type && alternative.id !== exceptId);
      if (match) return match.id;
    }
    return alternatives.find((alternative) => alternative.id !== exceptId)?.id || "";
  }

  function createComparisonBaseSelect(alternatives, selectedId) {
    const label = document.createElement("label");
    label.className = "mp-comparison-base-select";
    const span = document.createElement("span");
    span.textContent = "Compare from";

    const select = document.createElement("select");
    select.value = selectedId;
    select.innerHTML = alternatives.map((alternative) => `
      <option value="${escapeHtml(alternative.id)}" ${alternative.id === selectedId ? "selected" : ""}>
        ${escapeHtml(alternative.label)}
      </option>
    `).join("");
    select.addEventListener("change", () => {
      state.comparisonLeftId = select.value;
      if (state.comparisonLeftId === state.comparisonRightId) {
        state.comparisonRightId = firstComparisonAlternativeId(alternatives, state.comparisonLeftId, ["proposal", "gold", "shared"]);
      }
      renderComparisonView(state.game?.proposals || []);
    });

    label.append(span, select);
    return label;
  }

  function createComparisonAlternativeList(alternatives, baseId, selectedId) {
    const list = document.createElement("div");
    list.className = "mp-comparison-choice-list";
    const title = document.createElement("div");
    title.className = "mp-comparison-choice-heading";
    title.innerHTML = "<span>Alternatives</span><strong>Hover or focus to preview</strong>";
    list.append(title);

    alternatives
      .filter((alternative) => alternative.id !== baseId)
      .forEach((alternative) => {
        const base = alternatives.find((candidate) => candidate.id === baseId) || alternatives[0];
        const analysis = analyzeGraphAlternatives(base, alternative);
        const button = document.createElement("button");
        button.type = "button";
        button.className = `mp-comparison-choice ${alternative.id === selectedId ? "selected" : ""}`;
        button.dataset.comparisonAlternativeId = alternative.id;
        button.setAttribute("aria-pressed", String(alternative.id === selectedId));
        button.innerHTML = `
          <span>${escapeHtml(alternative.label)}</span>
          <small>${escapeHtml(alternative.meta)}</small>
          <em>${escapeHtml(analysis.rightDifferentEdgeCount)} differing edge${analysis.rightDifferentEdgeCount === 1 ? "" : "s"}</em>
        `;
        const preview = () => previewComparisonAlternative(alternatives, alternative.id);
        button.addEventListener("mouseenter", preview);
        button.addEventListener("focus", preview);
        button.addEventListener("click", () => {
          state.comparisonRightId = alternative.id;
          if (alternative.type === "proposal") state.selectedProposalId = alternative.proposalId;
          renderComparisonView(state.game?.proposals || []);
        });
        list.append(button);
      });

    return list;
  }

  function previewComparisonAlternative(alternatives, alternativeId) {
    if (state.comparisonRightId === alternativeId) return;
    state.comparisonRightId = alternativeId;
  }

  function createAllSubmissionsComparisonPreview(proposalAlternatives) {
    const submissions = proposalAlternatives.map((alternative, index) => {
      const edges = comparisonEdges(edgesForSingleSubmissionBoard(alternative), alternative.id);
      const playerId = alternative.proposal?.playerId || alternative.proposalId || alternative.id;
      const submission = {
        ...alternative,
        playerId,
        color: comparisonAlternativeColor(alternative),
        edges,
      };
      submission.placements = submissionPuzzlePlacements(submission);
      return submission;
    });
    const edgeGroups = allSubmissionEdgeGroups(submissions);
    const placementGroups = allSubmissionPlacementGroups(submissions);
    const submissionCount = submissions.length;
    const sharedCount = placementGroups.filter((group) => group.contributors.length > 1).length;
    const conflictCount = allSubmissionSlotConflictCount(placementGroups);

    const preview = document.createElement("div");
    preview.className = "mp-comparison-preview mp-all-submissions-preview";

    const summary = document.createElement("div");
    summary.className = "mp-comparison-summary";
    const occupiedSlots = new Set(
      placementGroups.map(group => group.slotId)
    ).size;

    summary.innerHTML = [
      allSubmissionStat(
        "Player submissions",
        submissionCount,
        "Number of player proposals submitted."
      ),
      allSubmissionStat(
        "Occupied slots",
        occupiedSlots,
        "Puzzle slots containing at least one submitted piece."
      ),
      allSubmissionStat(
        "Shared placements",
        sharedCount,
        "Two or more players placed the same piece in the same slot."
      ),
      allSubmissionStat(
        "Slot conflicts",
        conflictCount,
        "Different pieces were placed in the same slot."
      ),
    ].join("");

    preview.append(summary, createPlayerLegend(submissions));
    if (!placementGroups.length && !edgeGroups.length) {
      preview.append(createLensEmptyState("No puzzle pieces were submitted."));
      return preview;
    }

    if (placementGroups.length) {
      preview.append(createAllSubmissionsPuzzleBoard(placementGroups, submissions));
    } else {
      const nodeIds = comparisonNodeIds(edgeGroups.map((group) => group.edge), []);
      const layout = comparisonGraphLayout(nodeIds);
      const labelByNodeId = allSubmissionNodeLabels(submissions);
      preview.append(createAllSubmissionsBoard(edgeGroups, submissions, layout, labelByNodeId));
    }
    if (edgeGroups.length) {
      const belowBoard = document.createElement("div");
      belowBoard.className = "mp-all-submissions-below-board";
      belowBoard.append(createAllSubmissionEdgeList(edgeGroups, submissionCount));
      preview.append(belowBoard);
    }
    return preview;
  }

  function edgesForSingleSubmissionBoard(alternative) {
    const proposal = alternative.proposal;
    if (proposal?.metadata?.type === "puzzle-board") {
      const progress = submittedPuzzleProgress(proposal);
      const progressEdges = (progress?.slots || [])
        .map((slot, index) => {
          const edge = edgeFromPuzzleSlot(slot);
          return edge ? {
            ...edge,
            id: `${proposal.id || alternative.id}:slot:${slot.slotId}:${slot.pieceId}:${index}`,
            slotId: slot.slotId,
            mode: slot.mode || "",
          } : null;
        })
        .filter(Boolean);
      if (progressEdges.length) return progressEdges;
    }
    return alternative.edges || [];
  }

  function allSubmissionEdgeGroups(submissions) {
    const groups = new Map();
    submissions.forEach((submission) => {
      submission.edges.forEach((edge) => {
        const key = comparisonEdgeKey(edge);
        if (!groups.has(key)) {
          groups.set(key, {
            key,
            edge,
            contributors: [],
          });
        }
        const group = groups.get(key);
        if (group.contributors.some((contributor) => contributor.id === submission.id)) return;
        group.contributors.push({
          id: submission.id,
          proposalId: submission.proposalId,
          playerId: submission.proposal?.playerId,
          label: userName(submission.proposal?.playerId),
          color: submission.color,
        });
      });
    });
    return [...groups.values()].map(group => ({
      ...group, contributors: group.contributors.sort(compareSubmissionContributors),
    })).sort((left, right) => (
      comparisonNodeSortKey(left.edge.source).join("|").localeCompare(comparisonNodeSortKey(right.edge.source).join("|"))
      || nodeLabel(left.edge.target).localeCompare(nodeLabel(right.edge.target))
      || String(left.edge.label || "").localeCompare(String(right.edge.label || ""))
    ));
  }

  function allSubmissionNodeLabels(submissions) {
    const labels = new Map((state.game?.nodes || []).map((node) => [node.id, node.label || node.id]));
    submissions.forEach((submission) => {
      const proposal = submission.proposal;
      (proposal?.metadata?.puzzle?.events || []).forEach((event) => {
        if (event.id) labels.set(`${event.id}:action`, event.trigger || event.id);
        (event.slots || []).forEach((slot) => {
          if (slot.slotId) labels.set(slot.slotId, slot.expectedValue || slot.value || slot.label || slot.slotId);
          if (slot.placedArgumentId) labels.set(slot.placedArgumentId, slot.placedValue || slot.placedLabel || slot.placedArgumentId);
        });
      });
      (proposal?.metadata?.puzzle?.unplacedPieces || []).forEach((piece) => {
        const pieceId = piece.argumentId || piece.pieceId;
        if (pieceId) labels.set(pieceId, piece.value || piece.label || pieceId);
      });
    });
    return labels;
  }

  function allSubmissionNodeLabel(nodeId, labelByNodeId) {
    return labelByNodeId.get(nodeId) || nodeLabel(nodeId);
  }


  function submissionPuzzlePlacements(submission) {
    const proposal = submission.proposal;
    const hasPuzzleContext = Boolean(proposal?.metadata?.puzzle || state.game?.puzzleData?.events?.length);
    if (!proposal || !hasPuzzleContext) return [];

    const progress = submittedPuzzleProgress(proposal);
    const slotById = comparisonPuzzleSlotMap([submission]);
    const pieceInfoById = comparisonPieceInfoMap([submission]);
    const slots = submissionPlacementSlots(proposal, progress);
    const seen = new Set();

    return slots
      .map((slot) => {
        const slotId = String(slot.slotId || "").trim();
        const pieceId = String(slot.pieceId || slot.placedArgumentId || "").trim();
        if (!slotId || !pieceId) return null;
        const key = `${slotId}\u0000${pieceId}`;
        if (seen.has(key)) return null;
        seen.add(key);

        const slotInfo = slotById.get(slotId) || fallbackComparisonSlot(slotId);
        const pieceInfo = pieceInfoById.get(pieceId)
          || gameNodePieceInfo(pieceId)
          || fallbackComparisonPiece(pieceId, slotInfo);
        return {
          slotId,
          pieceId,
          mode: String(slot.mode || "").trim(),
          eventId: slotInfo.eventId || submittedEventIdForSlotId(slotId),
          slot: slotInfo,
          piece: pieceInfo,
        };
      })
      .filter(Boolean);
  }

  function submissionPlacementSlots(proposal, progress = null) {
    const slots = [];
    const seenSlots = new Set();
    const add = (input = {}) => {
      const slotId = String(input.slotId || input.expectedSlotId || input.slot || "").trim();
      const pieceId = String(input.pieceId || input.placedArgumentId || input.argumentId || "").trim();
      if (!slotId || !pieceId || seenSlots.has(slotId)) return;
      seenSlots.add(slotId);
      slots.push({
        slotId,
        pieceId,
        mode: String(input.mode || input.placement || "placed").trim() || "placed",
      });
    };

    (progress?.slots || []).forEach(add);
    fallbackSubmissionProgressSlots(proposal).forEach(add);
    return slots;
  }

  function fallbackSubmissionProgressSlots(proposal) {
    const slots = [];
    const seen = new Set();
    const add = (slot) => {
      const slotId = String(slot.slotId || slot.expectedSlotId || slot.slot || "").trim();
      const pieceId = String(slot.pieceId || slot.placedArgumentId || slot.argumentId || "").trim();
      if (!slotId || !pieceId) return;
      const key = `${slotId}\u0000${pieceId}`;
      if (seen.has(key)) return;
      seen.add(key);
      slots.push({
        slotId,
        pieceId,
        mode: String(slot.mode || "placed").trim(),
      });
    };

    (proposal.metadata?.puzzle?.events || []).forEach((event) => {
      (event.slots || []).forEach((slot) => {
        if (slot.filled || slot.placedArgumentId || slot.pieceId) add(slot);
      });
    });
    (proposal.metadata?.boardEdges || []).forEach((edge) => add(edge));
    (proposal.metadata?.skipped || []).forEach((slot) => add(slot));
    (proposal.metadata?.offGraphPlacements || []).forEach((slot) => add(slot));
    return slots;
  }

  function allSubmissionPlacementGroups(submissions) {
    const groups = new Map();
    submissions.forEach((submission) => {
      (submission.placements || []).forEach((placement) => {
        const key = `${placement.slotId}\u0000${placement.pieceId}`;
        if (!groups.has(key)) {
          groups.set(key, {
            ...placement,
            key,
            contributors: [],
          });
        }
        const group = groups.get(key);
        if (group.contributors.some((contributor) => contributor.id === submission.id)) return;
        group.contributors.push({
          id: submission.id,
          proposalId: submission.proposalId,
          playerId: submission.playerId,
          label: userName(submission.playerId),
          color: submission.color,
        });
      });
    });

    return [...groups.values()]
      .map((group) => ({
        ...group,
        contributors: group.contributors.sort(compareSubmissionContributors),
      }))
      .sort(compareAllSubmissionPlacementGroups);
  }

  function compareSubmissionContributors(left, right) {
    const playerIds = studentPlayers().map((player) => player.id);
    const leftIndex = playerIds.indexOf(left.playerId);
    const rightIndex = playerIds.indexOf(right.playerId);
    if (leftIndex !== rightIndex) {
      if (leftIndex < 0) return 1;
      if (rightIndex < 0) return -1;
      return leftIndex - rightIndex;
    }
    return String(left.label || "").localeCompare(String(right.label || ""), undefined, { numeric: true });
  }

  function compareAllSubmissionPlacementGroups(left, right) {
    const roleOrder = new Map(["agent", "location", "patient", "time"].map((role, index) => [role, index]));
    return (comparisonEventOrder(left.eventId) - comparisonEventOrder(right.eventId))
      || ((roleOrder.get(left.slot.role) ?? 99) - (roleOrder.get(right.slot.role) ?? 99))
      || String(left.slotId || "").localeCompare(String(right.slotId || ""), undefined, { numeric: true })
      || String(left.piece.value || "").localeCompare(String(right.piece.value || ""), undefined, { numeric: true });
  }

  function allSubmissionSlotConflictCount(placementGroups) {
    const pieceIdsBySlot = new Map();
    placementGroups.forEach((group) => {
      if (!pieceIdsBySlot.has(group.slotId)) pieceIdsBySlot.set(group.slotId, new Set());
      pieceIdsBySlot.get(group.slotId).add(group.pieceId);
    });
    return [...pieceIdsBySlot.values()].filter((pieceIds) => pieceIds.size > 1).length;
  }

  function createAllSubmissionsPuzzleBoard(placementGroups, submissions) {
    const proposalId = `all-submissions-${state.game?.id || "game"}`;
    const renderId = `${proposalId}-${nextSubmissionBoardRenderCount()}`;
    const events = allSubmissionComparisonEvents(submissions, placementGroups)
      .filter((event) => placementGroups.some((group) => group.eventId === event.id));
    const placementsBySlotId = allSubmissionPlacementsBySlotId(placementGroups);
    const filledSlotCount = placementsBySlotId.size;

    const wrapper = document.createElement("div");
    wrapper.className = "mp-submission-board-review solution-like-board mp-all-submissions-puzzle-review";
    wrapper.dataset.proposalId = proposalId;

    const toolbar = document.createElement("div");
    toolbar.className = "mp-submission-board-toolbar";
    const summary = document.createElement("div");
    summary.className = "mp-submitted-puzzle-summary";
    summary.textContent = `${filledSlotCount} slot${filledSlotCount === 1 ? "" : "s"} with submitted pieces`;
    toolbar.append(summary, createSubmissionBoardZoomControls(wrapper, proposalId));
    wrapper.append(toolbar);

    const viewport = document.createElement("div");
    viewport.className = "mp-submission-board-viewport mp-all-submissions-puzzle-viewport";
    viewport.addEventListener("pointerdown", (event) => startSubmissionBoardPan(event, viewport));
    viewport.addEventListener("click", suppressSubmissionBoardClick, true);
    // viewport.addEventListener("wheel", (event) => {
    //   event.preventDefault();
    //   const wheelDelta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    //   const zoomFactor = Math.exp(-wheelDelta * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 0.0015 : 0.045));
    //   setSubmissionReviewZoom(wrapper, proposalId, submissionReviewZoom(proposalId) * zoomFactor, {
    //     clientX: event.clientX,
    //     clientY: event.clientY,
    //   });
    // }, { passive: false });
    viewport.addEventListener("wheel", (event) => {
      // Ctrl/Cmd + wheel zooms, like Graph Lens.
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();

        setSubmissionReviewZoom(
          wrapper,
          proposalId,
          submissionReviewZoom(proposalId) +
            (event.deltaY < 0
              ? SUBMISSION_BOARD_ZOOM_STEP
              : -SUBMISSION_BOARD_ZOOM_STEP),
          {
            clientX: event.clientX,
            clientY: event.clientY,
          }
        );

        return;
      }

      // Normal wheel/trackpad movement scrolls the board.
      event.preventDefault();
      viewport.scrollLeft += event.deltaX;
      viewport.scrollTop += event.deltaY;
    }, { passive: false });

    const stage = document.createElement("div");
    stage.className = "mp-submission-board-stage";

    const graph = document.createElement("div");
    graph.className = "argument-graph story-argument-graph solution-argument-graph mp-submission-argument-graph mp-all-submissions-puzzle-graph";
    graph.dataset.proposalId = proposalId;
    graph.style.setProperty("--submission-board-zoom", String(submissionReviewZoom(proposalId)));

    const edgeSpecs = [];
    const clusterGrid = document.createElement("div");
    clusterGrid.className = "story-event-grid mp-all-submissions-puzzle-grid";
    events.forEach((event) => {
      clusterGrid.append(createAllSubmissionsPuzzleCluster(
        event,
        graph,
        edgeSpecs,
        placementsBySlotId,
        submissions.length,
        submissions
      ));
    });
    const pieceLayer = document.createElement("div");
    pieceLayer.className = "argument-piece-layer";
    graph.append(clusterGrid, pieceLayer);
    const connections = createSubmittedPuzzleEdges(renderId, edgeSpecs);
    // This aggregate graph is owned by the submission renderer, not the
    // standalone puzzle renderer's document-wide .argument-edges scan.
    connections.classList.replace("argument-edges", "mp-submission-contributor-edges");
    graph.insertBefore(connections, graph.firstChild);

    stage.append(graph);
    viewport.append(stage);
    wrapper.append(viewport);
    requestAnimationFrame(() => {
      applySubmissionReviewZoom(wrapper, proposalId);
      updateSubmittedPuzzleEdges(graph);
    });
    return wrapper;
  }

  function allSubmissionPlacementsBySlotId(placementGroups) {
    const bySlot = new Map();
    placementGroups.forEach((group) => {
      if (!bySlot.has(group.slotId)) bySlot.set(group.slotId, []);
      bySlot.get(group.slotId).push(group);
    });
    bySlot.forEach((groups) => groups.sort((left, right) => (
      right.contributors.length - left.contributors.length
      || String(left.piece.value || "").localeCompare(String(right.piece.value || ""), undefined, { numeric: true })
    )));
    return bySlot;
  }

  function createAllSubmissionsPuzzleCluster(event, graph, edgeSpecs, placementsBySlotId, submissionCount, submissions) {
    const cluster = document.createElement("div");
    cluster.className = "event-graph-cluster mp-submission-board-cluster mp-all-submissions-puzzle-cluster";
    cluster.dataset.eventId = event.id || "";

    const scene = sceneForSubmittedEvent(event);
    const sceneArt = document.createElement("div");
    sceneArt.className = "event-action-art";
    const imageSrc = scene?.image_data_url || scene?.image_url || "";
    if (imageSrc) {
      const img = document.createElement("img");
      img.alt = scene.title || event.sceneLabel || "Scene";
      img.src = imageSrc;
      img.addEventListener("load", () => {
        const wrapper = graph.closest(".mp-submission-board-review");
        if (wrapper) syncSubmittedPuzzleBoardStage(wrapper);
        updateSubmittedPuzzleEdges(graph);
      }, { once: true });
      sceneArt.append(img);
    } else {
      const placeholder = document.createElement("span");
      placeholder.textContent = event.sceneLabel || scene?.title || "Scene";
      sceneArt.append(placeholder);
    }

    const actionNode = document.createElement("div");
    actionNode.className = "argument-node action-node event-action-node";
    actionNode.innerHTML = `
      <span class="piece-number">${escapeHtml(event.sceneLabel || "Scene")} / Event ${Number(event.order || 0) + 1}</span>
      <span class="argument-node-role">Action</span>
      <strong>${escapeHtml(event.trigger || "Action")}</strong>
    `;
    actionNode.prepend(sceneArt);
    cluster.append(actionNode);

    sortedSubmissionSlots(event.slots || []).forEach((slot, index) => {
      const edgeId = submittedSlotEdgeId(event, slot, index);
      const placements = placementsBySlotId.get(slot.slotId) || [];

      // Keep each distinct value's contributors separate within the slot.
      const groups = placements.length ? placements : [null];
      groups.forEach(group => edgeSpecs.push({
        id: edgeId,
        role: slot.role || "",
        label: slot.relation || slot.label || slot.role || "relates to",
        contributors: group?.contributors.slice(0, 4),
        targetPieceId: group?.pieceId,
        placementTarget: group && JSON.stringify([group.slotId, group.pieceId]),
        targetValue: group && (group.piece.value || group.pieceId),
        groupKey: group?.key,
      }));

      const branch = document.createElement("div");
      branch.className = `argument-branch ${slot.role || "argument"}-branch`;

      const edgeLabel = document.createElement("span");
      edgeLabel.className = `argument-edge-label ${slot.role || "argument"}-edge-label`;
      edgeLabel.dataset.edgeId = edgeId;
      edgeLabel.dataset.eventId = event.id || "";
      edgeLabel.textContent = slot.relation || slot.label || slot.role || "relates to";

      const node = document.createElement("div");
      node.className = `argument-node argument-target-node ${slot.role || "argument"}-node`;
      node.dataset.submissionSlotId = edgeId;
      node.dataset.argumentId = edgeId;
      node.append(createAllSubmissionsPuzzleSlot(slot, placementsBySlotId.get(slot.slotId) || [], submissionCount));

      branch.append(node);
      cluster.append(branch);
      graph.append(edgeLabel);
    });

    return cluster;
  }

  function createAllSubmissionsPuzzleSlot(slot, placementGroups, submissionCount) {
    const dropzone = document.createElement("div");
    dropzone.className = `dropzone argument-dropzone mp-all-submissions-dropzone ${placementGroups.length ? "filled" : "empty"}`;

    if (!placementGroups.length) {
      const empty = document.createElement("span");
      empty.className = "mp-submission-empty-label";
      empty.textContent = "Empty";
      dropzone.append(empty);
      return dropzone;
    }

    const stack = document.createElement("div");
    stack.className = `mp-comparison-piece-stack ${placementGroups.length > 1 ? "has-conflicts" : ""}`;
    placementGroups.forEach((group) => {
      stack.append(createAllSubmissionPuzzlePiece(group, submissionCount));
    });
    dropzone.append(stack);
    return dropzone;
  }

  function createAllSubmissionPuzzlePiece(group, submissionCount) {
    const contributorCount = group.contributors.length;
    const consensusClass = contributorCount === submissionCount
      ? "full-consensus"
      : contributorCount > 1 ? "partial-consensus" : "single-student";
    const piece = document.createElement("div");
    piece.className = `argument-piece argument-node mp-all-submissions-puzzle-piece ${consensusClass} ${group.piece.graphNode ? "" : "nongraph"}`;
    piece.dataset.argumentId = group.pieceId;
    piece.dataset.submissionPlacedPieceId = group.pieceId;
    piece.dataset.submissionPlacementTarget = JSON.stringify([group.slotId, group.pieceId]);
    //piece.style.setProperty("--submission-color", allSubmissionGroupColor(group));

    const role = document.createElement("span");
    role.className = "argument-node-role";
    role.textContent = submittedRoleLabel(group.piece.label || group.piece.role || group.slot.role || "Piece");

    const value = createPuzzlePieceValue(group.piece.value || group.pieceId);

    piece.append(role, value, createSubmissionContributors(group.contributors));
    return piece;
  }


  function createSubmissionContributors(contributors) {
    const row = document.createElement("div");
    row.className = "mp-submission-contributors";
    row.setAttribute("aria-label", "Contributors");
    contributors.forEach(contributor => {
      const chip = document.createElement("span");
      chip.className = "mp-submission-contributor";
      chip.dataset.contributorId = contributor.playerId || contributor.id;
      chip.title = contributor.label;
      const dot = document.createElement("i");
      dot.style.backgroundColor = contributor.color;
      dot.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.textContent = contributor.label;
      chip.append(dot, name);
      row.append(chip);
    });
    return row;
  }

  function comparisonPuzzleSlotMap(submissions = []) {
    const slots = new Map();
    allSubmissionComparisonEvents(submissions, []).forEach((event) => {
      (event.slots || []).forEach((slot) => {
        slots.set(slot.slotId, slot);
      });
    });
    return slots;
  }

  function allSubmissionComparisonEvents(submissions = [], placementGroups = []) {
    const events = new Map();
    const addEvent = (event, index = events.size) => {
      const normalized = normalizeComparisonPuzzleEvent(event, index);
      if (!normalized.id) return;
      const existing = events.get(normalized.id);
      events.set(normalized.id, existing ? mergeComparisonPuzzleEvent(existing, normalized) : normalized);
    };

    (state.game?.puzzleData?.events || []).forEach(addEvent);
    submissions.forEach((submission) => {
      (submission.proposal?.metadata?.puzzle?.events || []).forEach(addEvent);
    });
    placementGroups.forEach((group) => {
      if (!events.has(group.eventId)) addEvent(submittedFallbackEvent(group.eventId, events.size));
    });

    return [...events.values()].sort((left, right) => (
      (Number(left.order) || 0) - (Number(right.order) || 0)
      || String(left.id || "").localeCompare(String(right.id || ""), undefined, { numeric: true })
    ));
  }

  function comparisonPieceInfoMap(submissions = []) {
    const infos = new Map();
    const add = (pieceId, input = {}) => {
      const id = String(pieceId || input.pieceId || input.argumentId || "").trim();
      if (!id) return;
      const current = infos.get(id) || {};
      infos.set(id, {
        role: String(input.role || input.placedRole || current.role || "").trim(),
        label: String(input.label || input.placedLabel || current.label || "").trim(),
        value: String(input.value || input.placedValue || current.value || id).trim(),
        graphNode: input.graphNode === false ? false : current.graphNode !== false,
      });
    };

    (state.game?.nodes || []).forEach((node) => {
      add(node.id, {
        role: node.type,
        label: submittedRoleLabel(node.type),
        value: node.label,
        graphNode: true,
      });
    });
    submissions.forEach((submission) => {
      const proposal = submission.proposal;
      const puzzle = proposal?.metadata?.puzzle || { events: state.game?.puzzleData?.events || [] };
      const progress = submittedPuzzleProgress(proposal) || { loosePieces: [] };
      submittedPieceInfoById(puzzle, progress).forEach((info, pieceId) => add(pieceId, info));
      (proposal?.metadata?.boardEdges || []).forEach((edge) => {
        add(edge.placedArgumentId, {
          role: edge.placedRole,
          value: edge.placedValue,
          graphNode: true,
        });
      });
      (proposal?.metadata?.skipped || []).forEach((slot) => {
        add(slot.placedArgumentId || slot.pieceId || slot.argumentId, {
          role: slot.placedRole,
          label: slot.placedLabel,
          value: slot.placedValue || slot.placedLabel,
          graphNode: false,
        });
      });
    });
    return infos;
  }

  function gameNodePieceInfo(pieceId) {
    const node = (state.game?.nodes || []).find((candidate) => candidate.id === pieceId);
    if (!node) return null;
    return {
      role: node.type || "",
      label: submittedRoleLabel(node.type || "Piece"),
      value: node.label || pieceId,
      graphNode: true,
    };
  }

  function fallbackComparisonPiece(pieceId, slotInfo = {}) {
    const role = puzzleRoleFromSlotId(pieceId) || slotInfo.role || "Piece";
    return {
      role,
      label: submittedRoleLabel(role),
      value: nodeLabel(pieceId),
      graphNode: false,
    };
  }

  function comparisonEventOrder(eventId) {
    const event = (state.game?.puzzleData?.events || []).find((candidate) => candidate.id === eventId);
    const order = Number(event?.order);
    return Number.isFinite(order) ? order : Number.MAX_SAFE_INTEGER;
  }

  function createAllSubmissionsBoard(edgeGroups, submissions, layout, labelByNodeId) {
    const wrapper = document.createElement("div");
    wrapper.className = "mp-all-submissions-board";
    wrapper.append(createAllSubmissionsSvg(edgeGroups, submissions, layout, labelByNodeId));
    return wrapper;
  }

  function createAllSubmissionsSvg(edgeGroups, submissions, layout, labelByNodeId) {
    const svg = createSvgElement("svg", {
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: "img",
      "aria-label": "All student submissions on one comparison board",
    });
    const directionBuckets = new Map();
    edgeGroups.forEach((group) => {
      const key = comparisonDirectionKey(group.edge);
      if (!directionBuckets.has(key)) directionBuckets.set(key, []);
      directionBuckets.get(key).push(group);
    });

    const edgeLayer = createSvgElement("g", { class: "mp-all-submission-edge-layer" });
    edgeGroups.forEach((group, index) => {
      const source = layout.positions.get(group.edge.source);
      const target = layout.positions.get(group.edge.target);
      if (!source || !target) return;
      const bucket = directionBuckets.get(comparisonDirectionKey(group.edge)) || [group];
      const geometry = allSubmissionEdgeGeometry(source, target, layout, bucket.indexOf(group), bucket.length);
      const contributorCount = group.contributors.length;
      const className = contributorCount === submissions.length ? "full-consensus" : contributorCount > 1 ? "partial-consensus" : "single-student";
      const paths = createSubmittedPuzzleEdges(
        `all-submissions-${nextSubmissionBoardRenderCount()}-${index}`,
        [{ id: group.key, role: "comparison", label: group.edge.label,
          contributors: group.contributors.slice(0, 4), curve: geometry.curve }],
      );
      paths.querySelectorAll("path.argument-edge-line").forEach(path => {
        path.setAttribute("class", `mp-all-submission-edge ${className}`);
      });
      // Use the generic contributor renderer without nesting another SVG.
      edgeLayer.append(...paths.childNodes);

      const label = createSvgElement("text", {
        class: "mp-all-submission-edge-label",
        x: geometry.label.x,
        y: geometry.label.y,
      });
      label.textContent = `${group.edge.label} ${contributorCount}/${submissions.length}`;
      const title = createSvgElement("title");
      title.textContent = `${group.edge.label}: ${group.contributors.map(contributor => contributor.label).join(", ")}${contributorCount > 4 ? " (first four shown as parallel paths; all contributors listed below)" : ""}`;
      label.append(title);
      edgeLayer.append(label);

      group.contributors.slice(0, 5).forEach((contributor, contributorIndex) => {
        edgeLayer.append(createSvgElement("circle", {
          class: "mp-all-submission-contributor-dot",
          cx: geometry.label.x - 18 + contributorIndex * 9,
          cy: geometry.label.y + 13,
          r: 3,
          fill: contributor.color,
        }));
      });
    });
    svg.append(edgeLayer);

    const nodeCounts = allSubmissionNodeCounts(edgeGroups);
    const nodeLayer = createSvgElement("g", { class: "mp-all-submission-node-layer" });
    layout.nodeIds.forEach((nodeId) => {
      const position = layout.positions.get(nodeId);
      if (!position) return;
      const count = nodeCounts.get(nodeId)?.size || 0;
      const node = (state.game?.nodes || []).find((candidate) => candidate.id === nodeId);
      const group = createSvgElement("g", {
        class: `mp-comparison-node mp-all-submission-node ${count === submissions.length ? "full-consensus" : count > 1 ? "partial-consensus" : "single-student"}`,
        transform: `translate(${position.x} ${position.y})`,
      });
      group.append(createSvgElement("rect", {
        x: -layout.nodeWidth / 2,
        y: -layout.nodeHeight / 2,
        width: layout.nodeWidth,
        height: layout.nodeHeight,
        rx: 8,
      }));
      appendSvgLabel(group, allSubmissionNodeLabel(nodeId, labelByNodeId), 0, -5, {
        className: "mp-comparison-node-label",
        maxChars: 14,
        maxLines: 2,
      });
      const type = createSvgElement("text", {
        class: "mp-comparison-node-type",
        x: 0,
        y: 20,
        "text-anchor": "middle",
      });
      type.textContent = `${node?.type || String(nodeId).split(":").pop() || "node"} ${count}/${submissions.length}`;
      group.append(type);
      nodeLayer.append(group);
    });
    svg.append(nodeLayer);
    return svg;
  }

  function allSubmissionNodeCounts(edgeGroups) {
    const counts = new Map();
    const add = (nodeId, contributorId) => {
      if (!counts.has(nodeId)) counts.set(nodeId, new Set());
      counts.get(nodeId).add(contributorId);
    };
    edgeGroups.forEach((group) => {
      group.contributors.forEach((contributor) => {
        add(group.edge.source, contributor.id);
        add(group.edge.target, contributor.id);
      });
    });
    return counts;
  }

  function allSubmissionGroupColor(group) {
    if (group.contributors.length > 1) return "transparent";
    return group.contributors[0]?.color || "#617189";
  }

  function allSubmissionEdgeGeometry(source, target, layout, laneIndex = 0, laneCount = 1) {
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const length = Math.hypot(dx, dy) || 1;
    const unitX = dx / length;
    const unitY = dy / length;
    const normalX = -unitY;
    const normalY = unitX;
    const laneOffset = (laneIndex - (laneCount - 1) / 2) * 24;
    const sourceGap = layout.nodeWidth / 2 + 10;
    const targetGap = layout.nodeWidth / 2 + 12;
    const start = {
      x: source.x + unitX * sourceGap + normalX * laneOffset,
      y: source.y + unitY * (layout.nodeHeight / 2 + 8) + normalY * laneOffset,
    };
    const end = {
      x: target.x - unitX * targetGap + normalX * laneOffset,
      y: target.y - unitY * (layout.nodeHeight / 2 + 9) + normalY * laneOffset,
    };
    const curveOffset = Math.min(70, Math.max(18, Math.abs(dx) * 0.12 + Math.abs(dy) * 0.04)) + Math.abs(laneOffset) * 0.35;
    const controlOne = {
      x: start.x + dx * 0.34 + normalX * curveOffset,
      y: start.y + dy * 0.08 + normalY * curveOffset,
    };
    const controlTwo = {
      x: end.x - dx * 0.34 + normalX * curveOffset,
      y: end.y - dy * 0.08 + normalY * curveOffset,
    };
    return {
      path: `M ${start.x} ${start.y} C ${controlOne.x} ${controlOne.y}, ${controlTwo.x} ${controlTwo.y}, ${end.x} ${end.y}`,
      curve: { start, end, controlOne, controlTwo },
      label: {
        x: (start.x + end.x) / 2 + normalX * (curveOffset + 8),
        y: (start.y + end.y) / 2 + normalY * (curveOffset + 8),
      },
    };
  }

  function createAllSubmissionEdgeList(edgeGroups, submissionCount) {
    const list = document.createElement("div");
    list.className = "mp-all-submission-edge-list";
    edgeGroups
      .slice()
      .sort((left, right) => right.contributors.length - left.contributors.length || edgeLabel(left.edge).localeCompare(edgeLabel(right.edge)))
      .slice(0, 14)
      .forEach((group) => {
        const row = document.createElement("div");
        row.className = group.contributors.length > 1 ? "shared" : "unique";
        row.style.setProperty("--submission-color", allSubmissionGroupColor(group));
        row.innerHTML = `
          <i></i>
          <span>${escapeHtml(edgeLabel(group.edge))}</span>
          <small>${escapeHtml(`${group.contributors.length}/${submissionCount}`)}</small>
        `;
        row.append(createSubmissionContributors(group.contributors));
        list.append(row);
      });
    if (edgeGroups.length > 14) {
      const more = document.createElement("p");
      more.textContent = `${edgeGroups.length - 14} more connection${edgeGroups.length - 14 === 1 ? "" : "s"} not shown in the list.`;
      list.append(more);
    }
    return list;
  }

  function allSubmissionStat(label, value, description) {
    return `
      <div class="mp-all-submissions-stat" title="${escapeHtml(description)}">
        <strong>${value}</strong>
        <span>${escapeHtml(label)}</span>
        <span class="mp-all-submissions-stat-info"
              aria-label="${escapeHtml(description)}">ⓘ</span>
      </div>
    `;
  }

  return {
    latestSubmissionAlternatives,
    selectedComparisonAlternatives,
    syncComparisonSelection,
    firstComparisonAlternativeId,
    createComparisonBaseSelect,
    createComparisonAlternativeList,
    previewComparisonAlternative,
    createAllSubmissionsComparisonPreview,
    edgesForSingleSubmissionBoard,
    allSubmissionEdgeGroups,
    allSubmissionNodeLabels,
    allSubmissionNodeLabel,
    submissionPuzzlePlacements,
    submissionPlacementSlots,
    fallbackSubmissionProgressSlots,
    allSubmissionPlacementGroups,
    compareSubmissionContributors,
    compareAllSubmissionPlacementGroups,
    allSubmissionSlotConflictCount,
    createAllSubmissionsPuzzleBoard,
    allSubmissionPlacementsBySlotId,
    createAllSubmissionsPuzzleCluster,
    createAllSubmissionsPuzzleSlot,
    createAllSubmissionPuzzlePiece,
    comparisonPuzzleSlotMap,
    allSubmissionComparisonEvents,
    comparisonPieceInfoMap,
    gameNodePieceInfo,
    fallbackComparisonPiece,
    comparisonEventOrder,
    createAllSubmissionsBoard,
    createAllSubmissionsSvg,
    allSubmissionNodeCounts,
    allSubmissionGroupColor,
    allSubmissionEdgeGeometry,
    createAllSubmissionEdgeList,
    allSubmissionStat,
  };
}
