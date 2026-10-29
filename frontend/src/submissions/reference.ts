import type { GameView, PublicUser } from "../types/contracts";
import type { SubmissionReference } from "./types";
import { COLORS } from "../components/workspace-model";
// Imported metadata has multiple historical JSON shapes. Keep these mechanical
// compatibility internals isolated; the public service uses SubmissionReference.
// No DOM, globals, subscriptions or application initialization are permitted here.
type RawRecord = Record<string, any>;
export interface SubmissionCommands { score(proposalId:string,name:string):Promise<void>; select(proposalId:string,name:string):Promise<void> }
export function createSubmissionReference(game: GameView, user: PublicUser, commands: SubmissionCommands): SubmissionReference {
    const state = { game: game as RawRecord, user };
    const SUBMISSION_COMPARISON_COLORS = COLORS;
    const nodeLabel = (id: string) => game.nodes.find((node: any) => node.id === id)?.label || id;
    const userName = (id: string) => game.players.find((player: any) => player.id === id)?.username || id;
    const edgeLabel = (edge?: {source:string;target:string;label:string}) => edge ? `${nodeLabel(edge.source)} ${edge.label} ${nodeLabel(edge.target)}` : "Unknown edge";
    const discussionEventIdForNode = (nodeId: unknown) => {const id=String(nodeId || "").trim();return id.includes(":")?id.split(":")[0]:id;};
    const discussionEventLabel = (eventId: string) => {const event=(state.game?.puzzleData?.events || []).find((candidate: RawRecord)=>candidate.id===eventId);if(event){const order=Number(event.order??event.scene_index??event.image_index);const prefix=Number.isFinite(order)?`Event ${order+1}`:"Event";return `${prefix}: ${event.trigger||event.description||event.id}`;}return nodeLabel(eventId);};
    const requireGame = (id: string) => { if (id !== game.id)
        throw new Error("Game changed. Reload the current view."); };
    function comparisonAlternatives(visibleProposals: any = []): any {
        const alternatives: any[] = [];
        const sharedEdges = comparisonEdges(state.game?.sharedEdges || [], "shared");
        alternatives.push({
            id: "shared",
            type: "shared",
            label: state.game?.phase === "initial_proposals" ? "Starting graph" : "Puzzle board",
            meta: edgeCountText(sharedEdges.length),
            edges: sharedEdges,
        });
        visibleProposals
            .slice()
            .sort((left: any, right: any) => userName(left.playerId).localeCompare(userName(right.playerId)))
            .forEach((proposal: any) => {
            const rawEdges = proposal.metadata?.type === "puzzle-board"
                ? graphEdgesFromPuzzleSubmission(proposal)
                : graphEdgesFromChange(proposal.change);
            const edges = comparisonEdges(rawEdges, proposal.id);
            const scoreText = proposal.score ? ` · F1 ${Math.round(Number(proposal.score.f1 || 0) * 100)}%` : "";
            const filled = Number(proposal.metadata?.puzzle?.filledCount || proposal.metadata?.filledCount || 0);
            const total = Number(proposal.metadata?.puzzle?.totalSlots || proposal.metadata?.totalSlots || 0);
            const slotText = total ? ` · ${filled}/${total} slots` : "";
            alternatives.push({
                id: `proposal:${proposal.id}`,
                type: "proposal",
                proposalId: proposal.id,
                proposal,
                label: `${userName(proposal.playerId)} submission`,
                meta: `${edgeCountText(edges.length)}${slotText}${scoreText}`,
                edges,
            });
        });
        if ((state.game?.goldEdges || []).length) {
            const goldEdges = comparisonEdges(state.game.goldEdges, "gold");
            alternatives.push({
                id: "gold",
                type: "gold",
                label: "Solution graph",
                meta: edgeCountText(goldEdges.length),
                edges: goldEdges,
            });
        }
        return alternatives;
    }
    function comparisonEdges(edges: any = [], sourceId: any = "graph"): any {
        return edges
            .filter((edge: any) => edge?.source && edge?.target && edge?.label)
            .map((edge: any, index: any) => ({
            ...edge,
            id: edge.id || `${sourceId}-edge-${index + 1}`,
        }));
    }
    function edgeCountText(count: any): any {
        return `${count} edge${count === 1 ? "" : "s"}`;
    }
    function graphEdgesFromPuzzleSubmission(proposal: any): any {
        const puzzle = proposal.metadata?.puzzle;
        const progress = submittedPuzzleProgress(proposal);
        if (!puzzle?.events?.length || !progress)
            return [];
        const pieceInfoById = submittedPieceInfoById(puzzle, progress);
        const slotProgressById = new Map<any, any>(progress.slots.map((slot: any) => [slot.slotId, slot]));
        const loosePieceIds = new Set<any>(progress.loosePieces.map((piece: any) => piece.pieceId));
        const edges: any[] = [];
        puzzle.events.forEach((event: any) => {
            const actionId = String(event.trigger || event.id || "").trim();
            sortedSubmissionSlots(event.slots || []).forEach((slot: any) => {
                const progressSlot = slotProgressById.get(slot.slotId);
                if (!progressSlot)
                    return;
                const slotState = submittedSlotState(slot, { pieceInfoById, slotProgressById, loosePieceIds });
                const pieceId = String(slotState.connectedPieceId || slotState.placedArgumentId || "").trim();
                const pieceInfo = pieceInfoById.get(pieceId) || {};
                const pieceNodeId = String(pieceInfo.value || slotState.placedValue || pieceId).trim();
                if (!slotState.filled || !pieceId || !pieceNodeId)
                    return;
                const role = String(slotState.role || slotState.placedRole || pieceInfo.role || "").trim().toLowerCase();
                const label = String(slotState.relation || slotState.label || role || "relates to").trim();
                edges.push({
                    id: `${proposal.id}-${progressSlot.slotId}`,
                    ...(proposal.metadata?.argumentModelVersion === 2 ? { connectionId: JSON.stringify([progressSlot.slotId, pieceId]) } : {}),
                    source: event.trigger || event.id,
                    target: pieceNodeId,
                    eventId: event.id,
                    sourceEventId: event.id,
                    label: slotState.relation || slotState.label || slotState.role || "relates to"
                });
            });
        });
        return edges;
    }
    function submittedPuzzleProgress(proposal: any): any {
        const progress = proposal.metadata?.puzzleProgress || proposal.metadata?.puzzle?.progress;
        if (!progress || typeof progress !== "object")
            return null;
        const loosePieces = (Array.isArray(progress.loosePieces) ? progress.loosePieces : [])
            .map((piece: any) => ({
            pieceId: String(piece.pieceId || piece.argumentId || "").trim(),
            left: String(piece.left || "").trim(),
            top: String(piece.top || "").trim(),
        }))
            .filter((piece: any) => piece.pieceId);
        const loosePieceIds = new Set<any>(loosePieces.map((piece: any) => piece.pieceId));
        const placedPieceIds = new Set<any>();
        return {
            version: Number(progress.version) || 1,
            placedEvents: (Array.isArray(progress.placedEvents) ? progress.placedEvents : [])
                .map((event: any) => ({
                eventId: String(event.eventId || "").trim(),
                left: String(event.left || "").trim(),
                top: String(event.top || "").trim(),
            }))
                .filter((event: any) => event.eventId),
            slots: (Array.isArray(progress.slots) ? progress.slots : [])
                .map((slot: any) => {
                const slotId = String(slot.slotId || "").trim();
                const pieceId = String(slot.pieceId || slot.placedArgumentId || "").trim();
                const explicitMode = String(slot.mode || slot.placement || "").trim();
                let mode = explicitMode === "connected" || explicitMode === "placed" ? explicitMode : "";
                if (!mode && loosePieceIds.has(pieceId))
                    mode = "connected";
                if (!mode && placedPieceIds.has(pieceId))
                    mode = "connected";
                if (!mode)
                    mode = "placed";
                if (mode === "placed")
                    placedPieceIds.add(pieceId);
                return { slotId, pieceId, mode };
            })
                .filter((slot: any) => slot.slotId && slot.pieceId),
            loosePieces,
        };
    }
    function submittedPieceInfoById(puzzle: any, progress: any): any {
        const infos = new Map<any, any>();
        const add = (pieceId: any, input: any = {}) => {
            const id = String(pieceId || input.pieceId || input.argumentId || "").trim();
            if (!id || infos.has(id))
                return;
            infos.set(id, {
                role: String(input.role || input.placedRole || "").trim(),
                label: String(input.label || input.placedLabel || "").trim(),
                value: String(input.value || input.placedValue || id).trim(),
                graphNode: input.graphNode !== false,
            });
        };
        (puzzle.events || []).forEach((event: any) => {
            (event.slots || []).forEach((slot: any) => {
                add(slot.placedArgumentId, {
                    role: slot.placedRole,
                    label: slot.placedLabel || slot.label,
                    value: slot.placedValue,
                    graphNode: slot.graphNode,
                });
            });
        });
        (puzzle.unplacedPieces || []).forEach((piece: any) => {
            add(piece.argumentId || piece.pieceId, {
                role: piece.role,
                label: piece.label,
                value: piece.value,
                graphNode: piece.graphNode,
            });
        });
        progress.loosePieces.forEach((piece: any) => add(piece.pieceId, { value: piece.pieceId }));
        return infos;
    }
    function sortedSubmissionSlots(slots: any): any {
        const order = new Map<any, any>(["agent", "location", "patient", "time"].map((role: any, index: any) => [role, index]));
        return slots.slice().sort((left: any, right: any) => ((order.get(left.role) ?? 99) - (order.get(right.role) ?? 99)));
    }
    function submittedSlotState(slot: any, options: any = {}): any {
        if (!options.slotProgressById)
            return slot;
        const progressSlot = options.slotProgressById.get(slot.slotId);
        if (!progressSlot) {
            return {
                ...slot,
                filled: false,
                placedArgumentId: "",
                placedRole: "",
                placedValue: "",
                graphNode: true,
            };
        }
        const pieceInfo = options.pieceInfoById?.get(progressSlot.pieceId) || {};
        return {
            ...slot,
            filled: true,
            placedArgumentId: progressSlot.pieceId,
            placedRole: pieceInfo.role || slot.placedRole || "",
            placedValue: pieceInfo.value || slot.placedValue || progressSlot.pieceId,
            graphNode: pieceInfo.graphNode !== false,
            connectedPieceId: progressSlot.mode === "connected" || options.loosePieceIds?.has(progressSlot.pieceId)
                ? progressSlot.pieceId
                : "",
        };
    }
    function graphEdgesFromChange(change: any): any {
        if (!change)
            return [];
        if (change.action === "batch")
            return (change.changes || []).flatMap(graphEdgesFromChange);
        if (["add", "update"].includes(change.action) && change.edge)
            return [change.edge];
        if (change.action === "remove") {
            const edge = state.game.sharedEdges.find((candidate: any) => candidate.id === change.edgeId);
            return edge ? [edge] : [];
        }
        return [];
    }
    function latestSubmissionAlternatives(proposalAlternatives: any = []): any {
        const latestByPlayer = new Map<any, any>();
        proposalAlternatives.forEach((alternative: any) => {
            const playerId = alternative.proposal?.playerId || alternative.proposalId || alternative.id;
            const current = latestByPlayer.get(playerId);
            if (!current || String(alternative.proposal?.createdAt || "").localeCompare(String(current.proposal?.createdAt || "")) > 0) {
                latestByPlayer.set(playerId, alternative);
            }
        });
        return [...latestByPlayer.values()].sort((left: any, right: any) => (userName(left.proposal?.playerId).localeCompare(userName(right.proposal?.playerId))));
    }
    function comparisonAlternativeColor(alternative: any): any {
        if (alternative?.type !== "proposal")
            return "#617189";
        return playerColor(alternative.proposal?.playerId || alternative.proposalId || alternative.id);
    }
    function playerColor(playerId: any, fallbackIndex: any = 0): any {
        const index = studentPlayers().findIndex((user: any) => user.id === playerId);
        const colorIndex = index >= 0 ? index : fallbackColorIndex(playerId || fallbackIndex);
        return SUBMISSION_COMPARISON_COLORS[colorIndex % SUBMISSION_COMPARISON_COLORS.length];
    }
    function studentPlayers(): any {
        return (state.game?.players || []).filter((user: any) => user.role === "student");
    }
    function fallbackColorIndex(value: any): any {
        const text = String(value || "");
        let hash = 0;
        for (let index = 0; index < text.length; index += 1) {
            hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0;
        }
        return Math.abs(hash);
    }
    function edgesForSingleSubmissionBoard(alternative: any): any {
        const proposal = alternative.proposal;
        if (proposal?.metadata?.type === "puzzle-board") {
            const progress = submittedPuzzleProgress(proposal);
            const progressEdges = (progress?.slots || [])
                .map((slot: any, index: any) => {
                const edge = edgeFromPuzzleSlot(slot);
                return edge ? {
                    ...edge,
                    id: `${proposal.id || alternative.id}:slot:${slot.slotId}:${slot.pieceId}:${index}`,
                    ...(proposal.metadata?.argumentModelVersion === 2 ? { connectionId: JSON.stringify([slot.slotId, slot.pieceId]) } : {}),
                    slotId: slot.slotId,
                    mode: slot.mode || "",
                } : null;
            })
                .filter(Boolean);
            if (progressEdges.length)
                return progressEdges;
        }
        return alternative.edges || [];
    }
    function edgeFromPuzzleSlot(slot: any): any {
        const slotId = String(slot?.slotId || "").trim();
        const pieceId = String(slot?.pieceId || "").trim();
        const divider = slotId.lastIndexOf(":");
        if (divider < 0 || !pieceId)
            return null;
        const eventId = slotId.slice(0, divider);
        const role = slotId.slice(divider + 1);
        if (!eventId || !role)
            return null;
        return {
            source: `${eventId}:action`,
            target: pieceId,
            label: relationLabelForPuzzleRole(role),
        };
    }
    function relationLabelForPuzzleRole(role: any): any {
        return ({
            agent: "does",
            patient: "acts on",
            location: "happens at",
            time: "happens when",
        } as RawRecord)[role] || "relates to";
    }
    function submissionPuzzlePlacements(submission: any): any {
        const proposal = submission.proposal;
        const hasPuzzleContext = Boolean(proposal?.metadata?.puzzle || state.game?.puzzleData?.events?.length);
        if (!proposal || !hasPuzzleContext)
            return [];
        const progress = submittedPuzzleProgress(proposal);
        const slotById = comparisonPuzzleSlotMap([submission]);
        const pieceInfoById = comparisonPieceInfoMap([submission]);
        const slots = submissionPlacementSlots(proposal, progress);
        const seen = new Set<any>();
        return slots
            .map((slot: any) => {
            const slotId = String(slot.slotId || "").trim();
            const pieceId = String(slot.pieceId || slot.placedArgumentId || "").trim();
            if (!slotId || !pieceId)
                return null;
            const key = `${slotId}\u0000${pieceId}`;
            if (seen.has(key))
                return null;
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
    function comparisonPuzzleSlotMap(submissions: any = []): any {
        const slots = new Map<any, any>();
        allSubmissionComparisonEvents(submissions, []).forEach((event: any) => {
            (event.slots || []).forEach((slot: any) => {
                slots.set(slot.slotId, slot);
            });
        });
        return slots;
    }
    function allSubmissionComparisonEvents(submissions: any = [], placementGroups: any = []): any {
        const events = new Map<any, any>();
        const addEvent = (event: any, index: any = events.size) => {
            const normalized = normalizeComparisonPuzzleEvent(event, index);
            if (!normalized.id)
                return;
            const existing = events.get(normalized.id);
            events.set(normalized.id, existing ? mergeComparisonPuzzleEvent(existing, normalized) : normalized);
        };
        (state.game?.puzzleData?.events || []).forEach(addEvent);
        submissions.forEach((submission: any) => {
            (submission.proposal?.metadata?.puzzle?.events || []).forEach(addEvent);
        });
        placementGroups.forEach((group: any) => {
            if (!events.has(group.eventId))
                addEvent(submittedFallbackEvent(group.eventId, events.size));
        });
        return [...events.values()].sort((left: any, right: any) => ((Number(left.order) || 0) - (Number(right.order) || 0)
            || String(left.id || "").localeCompare(String(right.id || ""), undefined, { numeric: true })));
    }
    function normalizeComparisonPuzzleEvent(event: any = {}, index: any = 0): any {
        const id = String(event.id || `event-${index + 1}`).trim();
        const rawOrder = Number(event.order);
        const order = Number.isFinite(rawOrder) ? rawOrder : index;
        const sceneIndex = Number(event.scene_index ?? event.image_index ?? order);
        return {
            ...event,
            id,
            order,
            trigger: String(event.trigger || event.action || event.description || id).trim(),
            sceneLabel: String(event.sceneLabel || event.scene_label || `Scene ${Number.isFinite(sceneIndex) ? sceneIndex + 1 : order + 1}`).trim(),
            slots: comparisonPuzzleSlots(event, id),
        };
    }
    function comparisonPuzzleSlots(event: any = {}, eventId: any = ""): any {
        const rawSlots = Array.isArray(event.slots) && event.slots.length
            ? event.slots
            : importedComparisonEventSlots(event, eventId);
        return rawSlots
            .map((slot: any) => normalizeComparisonPuzzleSlot(slot, eventId))
            .filter((slot: any) => slot.slotId);
    }
    function importedComparisonEventSlots(event: any = {}, eventId: any = ""): any {
        const valueFor = (role: any) => {
            if (role === "agent")
                return comparisonListValue(event.agent) || "Not specified";
            if (role === "patient")
                return comparisonListValue(event.patient) || "Not specified";
            if (role === "location")
                return String(event.location || "").trim() || "Not specified";
            if (role === "time")
                return String(event.time || "").trim() || "Not specified";
            return "Not specified";
        };
        return ["agent", "patient", "location", "time"].map((role: any) => ({
            slotId: `${eventId}:${role}`,
            role,
            label: submittedRoleLabel(role),
            relation: relationLabelForPuzzleRole(role),
            expectedValue: valueFor(role),
        }));
    }
    function comparisonListValue(value: any): any {
        if (Array.isArray(value))
            return value.filter(Boolean).join(", ");
        return String(value || "").trim();
    }
    function submittedRoleLabel(value: any): any {
        return ({
            agent: "Agent",
            patient: "Patient",
            location: "Where",
            time: "When",
        } as RawRecord)[value] || value || "Piece";
    }
    function normalizeComparisonPuzzleSlot(slot: any = {}, eventId: any = ""): any {
        const slotId = String(slot.slotId || slot.expectedSlotId || "").trim();
        const role = String(slot.role || puzzleRoleFromSlotId(slotId) || "").trim();
        const resolvedSlotId = slotId || (eventId && role ? `${eventId}:${role}` : "");
        return {
            ...slot,
            slotId: resolvedSlotId,
            eventId: submittedEventIdForSlotId(resolvedSlotId) || eventId,
            role,
            label: String(slot.label || submittedRoleLabel(role || "Piece")).trim(),
            relation: String(slot.relation || relationLabelForPuzzleRole(role)).trim(),
            expectedValue: String(slot.expectedValue || slot.expected || slot.value || "").trim(),
        };
    }
    function puzzleRoleFromSlotId(slotId: any): any {
        const id = String(slotId || "").trim();
        const divider = id.lastIndexOf(":");
        return divider >= 0 ? id.slice(divider + 1) : "";
    }
    function submittedEventIdForSlotId(slotId: any): any {
        const id = String(slotId || "").trim();
        const divider = id.lastIndexOf(":");
        return divider > 0 ? id.slice(0, divider) : "";
    }
    function mergeComparisonPuzzleEvent(existing: any, incoming: any): any {
        const slotsById = new Map<any, any>((existing.slots || []).map((slot: any) => [slot.slotId, slot]));
        (incoming.slots || []).forEach((slot: any) => {
            const current = slotsById.get(slot.slotId);
            slotsById.set(slot.slotId, current ? mergeComparisonPuzzleSlot(current, slot) : slot);
        });
        return {
            ...existing,
            ...incoming,
            order: Math.min(Number(existing.order) || 0, Number(incoming.order) || 0),
            trigger: incoming.trigger || existing.trigger,
            sceneLabel: incoming.sceneLabel || existing.sceneLabel,
            slots: [...slotsById.values()],
        };
    }
    function mergeComparisonPuzzleSlot(existing: any, incoming: any): any {
        return {
            ...existing,
            ...incoming,
            role: incoming.role || existing.role,
            label: incoming.label || existing.label,
            relation: incoming.relation || existing.relation,
            expectedValue: incoming.expectedValue || existing.expectedValue,
        };
    }
    function submittedFallbackEvent(eventId: any, index: any): any {
        return {
            id: eventId,
            order: index,
            trigger: eventId,
            sceneLabel: `Event ${index + 1}`,
            slots: [],
        };
    }
    function comparisonPieceInfoMap(submissions: any = []): any {
        const infos = new Map<any, any>();
        const add = (pieceId: any, input: any = {}) => {
            const id = String(pieceId || input.pieceId || input.argumentId || "").trim();
            if (!id)
                return;
            const current = infos.get(id) || {};
            infos.set(id, {
                role: String(input.role || input.placedRole || current.role || "").trim(),
                label: String(input.label || input.placedLabel || current.label || "").trim(),
                value: String(input.value || input.placedValue || current.value || id).trim(),
                graphNode: input.graphNode === false ? false : current.graphNode !== false,
            });
        };
        (state.game?.nodes || []).forEach((node: any) => {
            add(node.id, {
                role: node.type,
                label: submittedRoleLabel(node.type),
                value: node.label,
                graphNode: true,
            });
        });
        submissions.forEach((submission: any) => {
            const proposal = submission.proposal;
            const puzzle = proposal?.metadata?.puzzle || { events: state.game?.puzzleData?.events || [] };
            const progress = submittedPuzzleProgress(proposal) || { loosePieces: [] };
            submittedPieceInfoById(puzzle, progress).forEach((info: any, pieceId: any) => add(pieceId, info));
            (proposal?.metadata?.boardEdges || []).forEach((edge: any) => {
                add(edge.placedArgumentId, {
                    role: edge.placedRole,
                    value: edge.placedValue,
                    graphNode: true,
                });
            });
            (proposal?.metadata?.skipped || []).forEach((slot: any) => {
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
    function submissionPlacementSlots(proposal: any, progress: any = null): any {
        const slots: any[] = [];
        const seenSlots = new Set<any>();
        const add = (input: any = {}) => {
            const slotId = String(input.slotId || input.expectedSlotId || input.slot || "").trim();
            const pieceId = String(input.pieceId || input.placedArgumentId || input.argumentId || "").trim();
            if (!slotId || !pieceId || seenSlots.has(slotId))
                return;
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
    function fallbackSubmissionProgressSlots(proposal: any): any {
        const slots: any[] = [];
        const seen = new Set<any>();
        const add = (slot: any) => {
            const slotId = String(slot.slotId || slot.expectedSlotId || slot.slot || "").trim();
            const pieceId = String(slot.pieceId || slot.placedArgumentId || slot.argumentId || "").trim();
            if (!slotId || !pieceId)
                return;
            const key = `${slotId}\u0000${pieceId}`;
            if (seen.has(key))
                return;
            seen.add(key);
            slots.push({
                slotId,
                pieceId,
                mode: String(slot.mode || "placed").trim(),
            });
        };
        (proposal.metadata?.puzzle?.events || []).forEach((event: any) => {
            (event.slots || []).forEach((slot: any) => {
                if (slot.filled || slot.placedArgumentId || slot.pieceId)
                    add(slot);
            });
        });
        (proposal.metadata?.boardEdges || []).forEach((edge: any) => add(edge));
        (proposal.metadata?.skipped || []).forEach((slot: any) => add(slot));
        (proposal.metadata?.offGraphPlacements || []).forEach((slot: any) => add(slot));
        return slots;
    }
    function fallbackComparisonSlot(slotId: any): any {
        return normalizeComparisonPuzzleSlot({ slotId }, submittedEventIdForSlotId(slotId));
    }
    function gameNodePieceInfo(pieceId: any): any {
        const node = (state.game?.nodes || []).find((candidate: any) => candidate.id === pieceId);
        if (!node)
            return null;
        return {
            role: node.type || "",
            label: submittedRoleLabel(node.type || "Piece"),
            value: node.label || pieceId,
            graphNode: true,
        };
    }
    function fallbackComparisonPiece(pieceId: any, slotInfo: any = {}): any {
        const role = puzzleRoleFromSlotId(pieceId) || slotInfo.role || "Piece";
        return {
            role,
            label: submittedRoleLabel(role),
            value: nodeLabel(pieceId),
            graphNode: false,
        };
    }
    function allSubmissionPlacementGroups(submissions: any): any {
        const groups = new Map<any, any>();
        submissions.forEach((submission: any) => {
            (submission.placements || []).forEach((placement: any) => {
                const key = `${placement.slotId}\u0000${placement.pieceId}`;
                if (!groups.has(key)) {
                    groups.set(key, {
                        ...placement,
                        key,
                        contributors: [],
                    });
                }
                const group = groups.get(key);
                if (group.contributors.some((contributor: any) => contributor.id === submission.id))
                    return;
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
            .map((group: any) => ({
            ...group,
            contributors: group.contributors.sort(compareSubmissionContributors),
        }))
            .sort(compareAllSubmissionPlacementGroups);
    }
    function compareSubmissionContributors(left: any, right: any): any {
        const playerIds = studentPlayers().map((player: any) => player.id);
        const leftIndex = playerIds.indexOf(left.playerId);
        const rightIndex = playerIds.indexOf(right.playerId);
        if (leftIndex !== rightIndex) {
            if (leftIndex < 0)
                return 1;
            if (rightIndex < 0)
                return -1;
            return leftIndex - rightIndex;
        }
        return String(left.label || "").localeCompare(String(right.label || ""), undefined, { numeric: true });
    }
    function compareAllSubmissionPlacementGroups(left: any, right: any): any {
        const roleOrder = new Map<any, any>(["agent", "location", "patient", "time"].map((role: any, index: any) => [role, index]));
        return (comparisonEventOrder(left.eventId) - comparisonEventOrder(right.eventId))
            || ((roleOrder.get(left.slot.role) ?? 99) - (roleOrder.get(right.slot.role) ?? 99))
            || String(left.slotId || "").localeCompare(String(right.slotId || ""), undefined, { numeric: true })
            || String(left.piece.value || "").localeCompare(String(right.piece.value || ""), undefined, { numeric: true });
    }
    function comparisonEventOrder(eventId: any): any {
        const event = (state.game?.puzzleData?.events || []).find((candidate: any) => candidate.id === eventId);
        const order = Number(event?.order);
        return Number.isFinite(order) ? order : Number.MAX_SAFE_INTEGER;
    }
    function allSubmissionEdgeGroups(submissions: any): any {
        const groups = new Map<any, any>();
        submissions.forEach((submission: any) => {
            submission.edges.forEach((edge: any) => {
                const key = comparisonEdgeKey(edge);
                if (!groups.has(key)) {
                    groups.set(key, {
                        key,
                        edge,
                        contributors: [],
                    });
                }
                const group = groups.get(key);
                if (group.contributors.some((contributor: any) => contributor.id === submission.id))
                    return;
                group.contributors.push({
                    id: submission.id,
                    proposalId: submission.proposalId,
                    playerId: submission.proposal?.playerId,
                    label: userName(submission.proposal?.playerId),
                    color: submission.color,
                });
            });
        });
        return [...groups.values()].map((group: any) => ({
            ...group, contributors: group.contributors.sort(compareSubmissionContributors),
        })).sort((left: any, right: any) => (comparisonNodeSortKey(left.edge.source).join("|").localeCompare(comparisonNodeSortKey(right.edge.source).join("|"))
            || nodeLabel(left.edge.target).localeCompare(nodeLabel(right.edge.target))
            || String(left.edge.label || "").localeCompare(String(right.edge.label || ""))));
    }
    function comparisonEdgeKey(edge: any): any {
        return [edge.source, edge.target, edge.label].map(normalizeComparisonText).join("|");
    }
    function normalizeComparisonText(value: any): any {
        return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
    }
    function comparisonNodeSortKey(nodeId: any): any {
        const node = (state.game?.nodes || []).find((candidate: any) => candidate.id === nodeId);
        const eventId = discussionEventIdForNode(nodeId);
        const event = (state.game?.puzzleData?.events || []).find((candidate: any) => candidate.id === eventId);
        const roleOrder: RawRecord = {
            action: 0,
            agent: 1,
            location: 2,
            patient: 3,
            time: 4,
        };
        return [
            Number.isFinite(Number(event?.order)) ? Number(event.order) : 9999,
            eventId,
            roleOrder[node?.type] ?? roleOrder[String(nodeId).split(":").pop() || ""] ?? 50,
            normalizeComparisonText(node?.label || nodeId),
        ];
    }
    function allSubmissionSlotConflictCount(placementGroups: any): any {
        const pieceIdsBySlot = new Map<any, any>();
        placementGroups.forEach((group: any) => {
            if (!pieceIdsBySlot.has(group.slotId))
                pieceIdsBySlot.set(group.slotId, new Set<any>());
            pieceIdsBySlot.get(group.slotId).add(group.pieceId);
        });
        return [...pieceIdsBySlot.values()].filter((pieceIds: any) => pieceIds.size > 1).length;
    }
    function allSubmissionNodeLabels(submissions: any): any {
        const labels = new Map<any, any>((state.game?.nodes || []).map((node: any) => [node.id, node.label || node.id]));
        submissions.forEach((submission: any) => {
            const proposal = submission.proposal;
            (proposal?.metadata?.puzzle?.events || []).forEach((event: any) => {
                if (event.id)
                    labels.set(`${event.id}:action`, event.trigger || event.id);
                (event.slots || []).forEach((slot: any) => {
                    if (slot.slotId)
                        labels.set(slot.slotId, slot.expectedValue || slot.value || slot.label || slot.slotId);
                    if (slot.placedArgumentId)
                        labels.set(slot.placedArgumentId, slot.placedValue || slot.placedLabel || slot.placedArgumentId);
                });
            });
            (proposal?.metadata?.puzzle?.unplacedPieces || []).forEach((piece: any) => {
                const pieceId = piece.argumentId || piece.pieceId;
                if (pieceId)
                    labels.set(pieceId, piece.value || piece.label || pieceId);
            });
        });
        return labels;
    }
    function submittedPositionValue(value: any, fallback: any): any {
        const text = String(value || "").trim();
        return /^-?\d+(?:\.\d+)?(?:px|%)$/.test(text) ? text : fallback;
    }
    function defaultSubmittedEventPosition(index: any): any {
        const column = index % 2;
        const row = Math.floor(index / 2);
        return {
            left: `${32 + column * 480}px`,
            top: `${32 + row * 360}px`,
        };
    }
    function submittedSlotEdgeId(event: any, slot: any, index: any): any {
        return `${event.id || "event"}:${slot.slotId || slot.role || "slot"}:${index}`;
    }
    function sceneForSubmittedEvent(event: any): any {
        if (!event)
            return null;
        const puzzle = state.game?.puzzleData;
        const scenes = puzzle?.scenes || [];
        const sceneNumber = Number(String(event.sceneLabel || "").match(/\d+/)?.[0]);
        if (!Number.isInteger(sceneNumber) || sceneNumber < 1)
            return null;
        const sceneIndex = sceneNumber - 1;
        return scenes.find((scene: any) => Number(scene.order) === sceneIndex) || scenes[sceneIndex] || null;
    }
    function wrappedLabel(value: any, maxChars: any = 18, maxLines: any = 2): any {
        const words = String(value || "").trim().split(/\s+/).filter(Boolean);
        const lines: any[] = [];
        words.forEach((word: any) => {
            const current = lines[lines.length - 1] || "";
            if (!current) {
                lines.push(word);
            }
            else if (`${current} ${word}`.length <= maxChars) {
                lines[lines.length - 1] = `${current} ${word}`;
            }
            else {
                lines.push(word);
            }
        });
        if (!lines.length)
            lines.push("");
        const clipped = lines.slice(0, maxLines);
        if (lines.length > maxLines)
            clipped[maxLines - 1] = `${clipped[maxLines - 1].replace(/\.+$/, "")}...`;
        return clipped;
    }
    function findGraphConnectionEvent(connection: any): any {
        const eventId = String(connection.eventId || "").trim();
        if (!eventId)
            return null;
        const puzzle = connection.player?.alternative?.proposal?.metadata?.puzzle;
        return (puzzle?.events || []).find((event: any) => String(event.id || "") === eventId) || null;
    }
    function graphConnectionNodeRole(connection: any): any {
        const event = findGraphConnectionEvent(connection);
        const targetId = String(connection.target || "");
        const puzzle = connection.player?.alternative?.proposal?.metadata?.puzzle;
        const eventData = puzzle?.events?.find((item: any) => item.id === event?.id);
        const slot = eventData?.slots?.find((item: any) => item.placedArgumentId === targetId ||
            item.placedValue === nodeLabel(targetId) ||
            item.placedArgumentId === connection.targetId);
        return String(slot?.placedRole ||
            slot?.role ||
            slot?.label ||
            connection.targetRole ||
            connection.role ||
            "").trim();
    }
    function comparisonEventForNode(nodeId: any): any {
        const eventId = discussionEventIdForNode(nodeId);
        return (state.game?.puzzleData?.events || []).find((event: any) => event.id === eventId) || null;
    }
    function analyzeGraphAlternatives(leftAlternative: any, rightAlternative: any): any {
        const leftEdges = comparisonEdges(leftAlternative.edges, leftAlternative.id);
        const rightEdges = comparisonEdges(rightAlternative.edges, rightAlternative.id);
        const leftEdgeAnalyses = leftEdges.map((edge: any) => ({
            edge,
            status: comparisonEdgeStatus(edge, rightEdges),
        }));
        const rightEdgeAnalyses = rightEdges.map((edge: any) => ({
            edge,
            status: comparisonEdgeStatus(edge, leftEdges),
        }));
        const nodeIds = comparisonNodeIds(leftEdges, rightEdges);
        const changedNodeIds = new Set<any>();
        [...leftEdgeAnalyses, ...rightEdgeAnalyses]
            .filter((analysis: any) => analysis.status !== "same")
            .forEach((analysis: any) => {
            changedNodeIds.add(analysis.edge.source);
            changedNodeIds.add(analysis.edge.target);
        });
        return {
            sameEdgeCount: leftEdgeAnalyses.filter((analysis: any) => analysis.status === "same").length,
            leftDifferentEdgeCount: leftEdgeAnalyses.filter((analysis: any) => analysis.status !== "same").length,
            rightDifferentEdgeCount: rightEdgeAnalyses.filter((analysis: any) => analysis.status !== "same").length,
            differentNodeCount: [...changedNodeIds].length,
            layout: comparisonGraphLayout(nodeIds),
            left: {
                edges: leftEdgeAnalyses,
                nodeStatuses: comparisonNodeStatuses(nodeIds, leftEdges, rightEdges, changedNodeIds),
            },
            right: {
                edges: rightEdgeAnalyses,
                nodeStatuses: comparisonNodeStatuses(nodeIds, rightEdges, leftEdges, changedNodeIds),
            },
        };
    }
    function comparisonEdgeStatus(edge: any, otherEdges: any = []): any {
        if (otherEdges.some((candidate: any) => comparisonEdgeKey(candidate) === comparisonEdgeKey(edge)))
            return "same";
        if (otherEdges.some((candidate: any) => comparisonDirectionKey(candidate) === comparisonDirectionKey(edge)))
            return "label-different";
        if (otherEdges.some((candidate: any) => comparisonReverseDirectionKey(candidate) === comparisonDirectionKey(edge))) {
            const sameLabel = otherEdges.some((candidate: any) => (comparisonReverseDirectionKey(candidate) === comparisonDirectionKey(edge)
                && normalizeComparisonText(candidate.label) === normalizeComparisonText(edge.label)));
            return sameLabel ? "direction-different" : "structure-different";
        }
        return "unique";
    }
    function comparisonDirectionKey(edge: any): any {
        return [edge.source, edge.target].map(normalizeComparisonText).join("|");
    }
    function comparisonReverseDirectionKey(edge: any): any {
        return [edge.target, edge.source].map(normalizeComparisonText).join("|");
    }
    function comparisonNodeIds(leftEdges: any = [], rightEdges: any = []): any {
        const ids = new Set<any>();
        [...leftEdges, ...rightEdges].forEach((edge: any) => {
            ids.add(edge.source);
            ids.add(edge.target);
        });
        return [...ids].sort(compareComparisonNodes);
    }
    function compareComparisonNodes(leftId: any, rightId: any): any {
        const left = comparisonNodeSortKey(leftId);
        const right = comparisonNodeSortKey(rightId);
        for (let index = 0; index < left.length; index += 1) {
            if (left[index] < right[index])
                return -1;
            if (left[index] > right[index])
                return 1;
        }
        return 0;
    }
    function comparisonGraphLayout(nodeIds: any): any {
        const width = 1040;
        const nodeWidth = 184;
        const nodeHeight = 128;
        const top = 100;
        const rowHeight = 238;
        const eventRows = new Map<any, any>();
        const eventIds: any[] = [...new Set<any>(nodeIds.map(discussionEventIdForNode))];
        eventIds.forEach((eventId: any, index: any) => eventRows.set(eventId, index));
        const positions = new Map<any, any>();
        nodeIds.forEach((nodeId: any, index: any) => {
            const node = (state.game?.nodes || []).find((candidate: any) => candidate.id === nodeId);
            const eventId = discussionEventIdForNode(nodeId);
            const role = nodeId === eventId ? "action" : String(node?.type || "").toLowerCase();
            const row = eventRows.has(eventId) ? eventRows.get(eventId) : Math.floor(index / 3);
            const lane = ({
                agent: { x: 150, y: -54 },
                patient: { x: 150, y: 54 },
                location: { x: 890, y: -54 },
                time: { x: 890, y: 54 },
                action: { x: 520, y: 0 },
            } as RawRecord)[role] || { x: 520, y: (index % 2 ? 54 : -54) };
            positions.set(nodeId, {
                x: lane.x,
                y: top + row * rowHeight + lane.y,
            });
        });
        const rows = Math.max(eventRows.size, Math.ceil(nodeIds.length / 3));
        return {
            width,
            height: Math.max(360, top + rows * rowHeight + 92),
            nodeIds,
            positions,
            nodeWidth,
            nodeHeight,
        };
    }
    function comparisonNodeStatuses(nodeIds: any, ownEdges: any, otherEdges: any, changedNodeIds: any): any {
        const ownNodeIds = new Set<any>(comparisonNodeIds(ownEdges, []));
        const otherNodeIds = new Set<any>(comparisonNodeIds(otherEdges, []));
        const statuses = new Map<any, any>();
        nodeIds.forEach((nodeId: any) => {
            if (!ownNodeIds.has(nodeId)) {
                statuses.set(nodeId, "ghost");
            }
            else if (!otherNodeIds.has(nodeId)) {
                statuses.set(nodeId, "unique");
            }
            else if (changedNodeIds.has(nodeId)) {
                statuses.set(nodeId, "changed");
            }
            else {
                statuses.set(nodeId, "same");
            }
        });
        return statuses;
    }
    function sourceLinksForEdge(edge: any): any {
        const keywords = comparisonEvidenceKeywords(edge);
        const eventIds = new Set<any>([edge?.source, edge?.target].map(discussionEventIdForNode).filter(Boolean));
        return comparisonEvidenceSources()
            .map((source: any) => {
            const score = comparisonEvidenceScore(source, keywords, eventIds);
            return {
                ...source,
                score,
                text: comparisonSnippet(source.text, keywords),
            };
        })
            .filter((source: any) => source.score > 0 && source.text)
            .sort((left: any, right: any) => right.score - left.score || left.title.localeCompare(right.title));
    }
    function comparisonEvidenceKeywords(edge: any): any {
        const values: any[] = [
            nodeLabel(edge?.source),
            nodeLabel(edge?.target),
            edge?.label,
        ];
        return [...new Set<any>(values
                .flatMap((value: any) => String(value || "").split(/\s*,\s*|\s+and\s+/i))
                .map((value: any) => normalizeComparisonText(value))
                .filter((value: any) => value && value.length > 1))];
    }
    function comparisonEvidenceSources(): any {
        const sources: any[] = [];
        (state.game?.puzzleData?.events || []).forEach((event: any) => {
            const text = [
                event.source_text,
                event.paragraph,
                event.sentence,
                event.description,
                event.text,
                event.scene_text,
            ].filter(Boolean).join(" ");
            if (!text)
                return;
            sources.push({
                id: `event:${event.id || sources.length}`,
                eventId: event.id || "",
                title: event.id ? discussionEventLabel(event.id) : event.trigger || "Event source",
                text,
            });
        });
        (state.game?.sourceTexts || []).forEach((sourceText: any) => {
            sources.push({
                id: `source:${sourceText.id}`,
                eventId: "",
                title: sourceText.title || "Source text",
                text: sourceText.body || "",
            });
        });
        (state.game?.puzzleData?.scenes || []).forEach((scene: any, index: any) => {
            const text = [
                scene.text,
                scene.description,
                scene.caption,
                scene.image_prompt,
            ].filter(Boolean).join(" ");
            if (!text)
                return;
            sources.push({
                id: `scene:${scene.id || index}`,
                eventId: scene.event_id || scene.eventId || "",
                title: scene.title || `Figure ${index + 1}`,
                text,
            });
        });
        if (state.game?.puzzleData?.story) {
            sources.push({
                id: "story",
                eventId: "",
                title: state.game.puzzleData.title || "Source story",
                text: state.game.puzzleData.story,
            });
        }
        return sources;
    }
    function comparisonEvidenceScore(source: any, keywords: any, eventIds: any): any {
        const text = normalizeComparisonText(`${source.title || ""} ${source.text || ""}`);
        let score = source.eventId && eventIds.has(source.eventId) ? 5 : 0;
        keywords.forEach((keyword: any) => {
            if (!keyword)
                return;
            if (text.includes(keyword))
                score += keyword.includes(" ") ? 2 : 1;
        });
        return score;
    }
    function comparisonSnippet(value: any, keywords: any, maxLength: any = 220): any {
        const text = String(value || "").replace(/\s+/g, " ").trim();
        if (text.length <= maxLength)
            return text;
        const lower = text.toLowerCase();
        const matchIndexes = keywords
            .map((keyword: any) => lower.indexOf(keyword))
            .filter((index: any) => index >= 0);
        const matchIndex = matchIndexes.length ? Math.min(...matchIndexes) : 0;
        const start = Math.max(0, matchIndex - 70);
        const end = Math.min(text.length, start + maxLength);
        return `${start > 0 ? "... " : ""}${text.slice(start, end).trim()}${end < text.length ? " ..." : ""}`;
    }
    function comparisonStatusLabel(status: any): any {
        return ({
            same: "Exact match",
            unique: "Only here",
            "label-different": "Changed label",
            "direction-different": "Reversed",
            "structure-different": "Changed direction and label",
            context: "Shared context",
        } as RawRecord)[status] || "Changed";
    }
    function comparisonVisualClass(status: any): any {
        if (status === "same")
            return "same";
        if (status === "unique")
            return "unique";
        if (status === "context")
            return "context";
        return "changed";
    }
    function allSubmissionEdgeGeometry(source: any, target: any, layout: any, laneIndex: any = 0, laneCount: any = 1): any {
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
    function latestScorableProposal(proposals: any): any {
        return proposals
            .filter((proposal: any) => proposal.status === "submitted" || proposal.status === "executed")
            .slice()
            .sort((a: any, b: any) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0] || null;
    }
    return {
        describe(gameId: any) {
            requireGame(gameId);
            const alternatives = comparisonAlternatives(state.game.proposals || []);
            const latest = latestSubmissionAlternatives(alternatives.filter((alt: any) => alt.type === "proposal"));
            const players = latest.map((alt: any) => {
                const submission = { ...alt, playerId: alt.proposal.playerId, color: comparisonAlternativeColor(alt), edges: comparisonEdges(edgesForSingleSubmissionBoard(alt), alt.id) };
                submission.placements = submissionPuzzlePlacements(submission);
                return submission;
            });
            const placements = allSubmissionPlacementGroups(players);
            return { alternatives, submissions: players, placements, edgeGroups: allSubmissionEdgeGroups(players),
                events: allSubmissionComparisonEvents(players, placements).filter((event: any) => placements.some((group: any) => group.eventId === event.id)),
                conflicts: allSubmissionSlotConflictCount(placements), labels: allSubmissionNodeLabels(players) };
        },
        individual(gameId: any, proposal: any, selectedReview: any) {
            requireGame(gameId);
            const puzzle = proposal.metadata?.puzzle;
            if (!puzzle?.events?.length)
                return null;
            const progress = submittedPuzzleProgress(proposal);
            const exact = Boolean(progress && (progress.placedEvents.length || progress.loosePieces.length || progress.slots.length));
            const info = submittedPieceInfoById(puzzle, progress || { loosePieces: [] });
            const events: any[] = [];
            const seen = new Set<any>();
            const add = (eventId: any, position: any = {}, index: any = events.length) => {
                if (!eventId || seen.has(eventId))
                    return;
                seen.add(eventId);
                const event = puzzle.events.find((event: any) => event.id === eventId) || submittedFallbackEvent(eventId, index);
                const options = exact ? { pieceInfoById: info, slotProgressById: new Map<any, any>(progress.slots.map((slot: any) => [slot.slotId, slot])), loosePieceIds: new Set<any>(progress.loosePieces.map((piece: any) => piece.pieceId)) } : {};
                events.push({ ...event, position: selectedReview ? null : {
                        left: submittedPositionValue(position.left, defaultSubmittedEventPosition(index).left),
                        top: submittedPositionValue(position.top, defaultSubmittedEventPosition(index).top)
                    },
                    slots: sortedSubmissionSlots(event.slots || []).map((slot: any, index: any) => ({ ...submittedSlotState(slot, options), edgeId: submittedSlotEdgeId(event, slot, index), ...(selectedReview ? { connectedPieceId: "" } : {}) })) });
            };
            if (exact) {
                progress.placedEvents.forEach((event: any, index: any) => add(event.eventId, event, index));
                progress.slots.forEach((slot: any) => add(submittedEventIdForSlotId(slot.slotId)));
            }
            else
                [...puzzle.events].sort((a: any, b: any) => (Number(a.order) || 0) - (Number(b.order) || 0)).forEach((event: any) => add(event.id));
            return { events, exact, loosePieces: (exact ? progress.loosePieces : []).filter((piece: any) => !selectedReview || !progress.slots.some((slot: any) => slot.pieceId === piece.pieceId)).map((piece: any) => ({ ...piece, ...info.get(piece.pieceId) })), filled: Number(puzzle.filledCount || 0), total: Number(puzzle.totalSlots || 0) };
        },
        scene: (event: any) => sceneForSubmittedEvent(event),
        nodeLabel, edgeLabel, userName,
        roleLabel: submittedRoleLabel,
        wrappedLabel: (value: string, maxChars?: number, maxLines?: number) => wrappedLabel(value,maxChars,maxLines),
        connectionEvent: (connection: any) => findGraphConnectionEvent(connection),
        connectionRole: (connection: any) => graphConnectionNodeRole(connection),
        eventForNode: (id: any) => comparisonEventForNode(id),
        analyze: (left: any, right: any) => analyzeGraphAlternatives(left, right),
        evidence: (edge: any) => sourceLinksForEdge(edge),
        statusLabel: (status: any) => comparisonStatusLabel(status),
        visualClass: (status: any) => comparisonVisualClass(status),
        genericLayout: (edges: any) => comparisonGraphLayout(comparisonNodeIds(edges, [])),
        genericCurve: (source, target, layout, index, count) => allSubmissionEdgeGeometry(source,target,layout,index,count),
        latestScorable: (list: any) => latestScorableProposal(list),
        score(gameId: any, proposalId: any, username: any) { requireGame(gameId); if (state.user?.role !== "teacher")
            return Promise.reject(new Error("Teacher access required.")); return commands.score(proposalId, username); },
        select(gameId: any, proposalId: any, username: any) { requireGame(gameId); return commands.select(proposalId, username); },
    };
}
