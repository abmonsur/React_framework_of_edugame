export function createPuzzleRenderer({
  DISTRACTOR_OPTION_RATE,
  applyPuzzleBoardZoom,
  cancelActiveInteractions,
  clearSlotConnection,
  connectedPieceForTarget,
  connectedSlotsForPiece,
  connectionAnchorPoint,
  cssEscape,
  edgeCurve,
  els,
  enablePuzzlePieceMovement,
  escapeHtml,
  escapeRegExp,
  normalizeComparableText,
  normalizeList,
  notifyPuzzleProgressChanged,
  pointOnCubic,
  pointRect,
  rectAnchor,
  rectCenter,
  relativePoint,
  resetEmptyDropzones,
  state,
  scheduleArgumentGraphUpdate,
}) {
function shuffled(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function puzzleIsInteractive() {
  return Boolean(!state.puzzleRenderOptions.solutionMode && state.puzzleRenderOptions.interactionEnabled);
}

function chooseMissingArguments() {
  const args = sortedGameEvents().flatMap(eventArguments);
  state.missingArgumentIds = new Set(
    state.puzzleRenderOptions.solutionMode
      ? []
      : args.filter((arg) => arg.role !== "action").map((arg) => arg.id),
  );
}

function sortedGameEvents() {
  return state.game.events.slice().sort((a, b) => a.order - b.order);
}

function sceneForEvent(event) {
  return state.game.scenes.find((scene) => scene.order === event.scene_index) || state.game.scenes[event.scene_index] || null;
}

function renderStory() {
  els.storyTitle.textContent = state.puzzleRenderOptions.eventGridMode ? "Read the Story" : state.game.title || "Story";
  els.storyTitle.closest(".mode-view").classList.toggle("initial-proposal-presentation", state.puzzleRenderOptions.eventGridMode);
  const story = state.game.story || buildStoryFromEvents();
  els.storyText.innerHTML = story
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("");
}

function buildStoryFromEvents() {
  const paragraphs = sortedGameEvents()
    .map((event) => event.description)
    .filter(Boolean);
  return paragraphs.join("\n\n");
}

function sortedGameScenes() {
  return state.game.scenes.slice().sort((a, b) => a.order - b.order);
}

function renderStoryboard() {
  els.storyboard.innerHTML = "";
  sortedGameScenes().forEach((scene) => {
    const card = document.createElement("article");
    card.className = "storyboard-card";
    card.innerHTML = `
      <div class="storyboard-art"></div>
      <div class="storyboard-copy">
        <span>Image ${scene.order + 1}</span>
        <h3>${escapeHtml(scene.title)}</h3>
        <p>${escapeHtml(scene.text || "Generated visual clue for this part of the story.")}</p>
      </div>
    `;

    const art = card.querySelector(".storyboard-art");
    if (scene.image_url) {
      const img = document.createElement("img");
      img.alt = scene.title;
      img.src = scene.image_url;
      art.append(img);
    } else {
      const placeholder = document.createElement("span");
      placeholder.textContent = scene.title;
      art.append(placeholder);
    }
    els.storyboard.append(card);
  });
}

function renderPuzzle() {
  // A reset, phase change, or remote refresh can replace the board while a
  // pointer is down. Restore/cancel the live gesture before removing its DOM.
  cancelActiveInteractions();
  els.puzzleBoard.innerHTML = "";
  els.puzzleBoard.className = state.puzzleRenderOptions.solutionMode
    ? "puzzle-board argument-graph story-argument-graph solution-argument-graph solution-board"
    : "puzzle-board argument-graph story-argument-graph";
  els.puzzleBoard.classList.toggle("puzzle-board-readonly", !puzzleIsInteractive());
  els.puzzleLayout?.classList.toggle("puzzle-readonly", !puzzleIsInteractive());
  els.puzzleBoardViewport?.classList.toggle("puzzle-board-readonly", !puzzleIsInteractive());
  els.puzzleBoard.classList.toggle("initial-proposal-grid", state.puzzleRenderOptions.eventGridMode);
  els.puzzleLayout?.classList.toggle("initial-proposal-grid", state.puzzleRenderOptions.eventGridMode);
  renderOptions();
  renderStoryPuzzleBoard();
  applyPuzzleBoardZoom();

  if (puzzleIsInteractive() || state.puzzleRenderOptions.eventGridMode) {
    enablePuzzlePieceMovement();
  }
  scheduleArgumentGraphUpdate();
}

function renderStoryPuzzleBoard() {
  const events = sortedGameEvents();
  const args = events.flatMap((event) => (
    eventArguments(event).filter((arg) => arg.role !== "action")
  ));
  const puzzleOptions = state.puzzleRenderOptions.solutionMode
    ? []
    : [...args, ...createDistractorArguments(args)];

  renderPuzzleSideColumns(events, puzzleOptions);

  els.puzzleBoard.append(createStoryGraphEdges(args));

  const clusterGrid = document.createElement("div");
  clusterGrid.className = "story-event-grid";
  if (state.puzzleRenderOptions.eventGridMode) {
    clusterGrid.style.setProperty("--event-grid-rows", Math.max(1, events.length));
    const feedback = document.createElement("div");
    feedback.className = "story-grid-feedback";
    feedback.setAttribute("role", "status");
    els.puzzleBoard.append(feedback);
    events.forEach(() => {
      const cell = document.createElement("div");
      cell.className = "story-event-cell";
      clusterGrid.append(cell);
    });
  }
  const pieceLayer = document.createElement("div");
  pieceLayer.className = "argument-piece-layer";

  if (state.puzzleRenderOptions.solutionMode) {
    alphabetizedEvents(events).forEach((event) => {
      clusterGrid.append(createStoryEventCluster(event, els.puzzleBoard));
    });
  }

  els.puzzleBoard.append(clusterGrid, pieceLayer);
}

function renderOptions() {
  els.optionsList.innerHTML = "";
}

function renderPuzzleSideColumns(events, puzzleOptions) {
  if (els.puzzleEventColumn) {
    els.puzzleEventColumn.innerHTML = "";
    alphabetizedEvents(events).forEach((event) => {
      els.puzzleEventColumn.append(createPuzzleEventColumnCard(event));
    });
  }

  if (els.puzzleArgumentColumn) {
    els.puzzleArgumentColumn.innerHTML = "";
    if (!state.puzzleRenderOptions.solutionMode) {
      alphabetizedArguments(puzzleOptions).forEach((arg) => {
        els.puzzleArgumentColumn.append(createArgumentPiece(arg));
      });
    }
  }
}

function createPuzzleEventColumnCard(event) {
  const scene = sceneForEvent(event);
  const card = document.createElement("article");
  card.className = "puzzle-event-card";
  card.dataset.eventId = event.id;
  if (puzzleIsInteractive() || state.puzzleRenderOptions.eventGridMode) {
    card.tabIndex = puzzleIsInteractive() ? 0 : -1;
    card.setAttribute("aria-disabled", String(!puzzleIsInteractive()));
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Place event ${event.trigger || "Not specified"} on the puzzle board`);
  }

  const art = document.createElement("div");
  art.className = "puzzle-event-art";
  if (scene?.image_url) {
    const img = document.createElement("img");
    img.alt = scene.title;
    img.src = scene.image_url;
    art.append(img);
  } else {
    const placeholder = document.createElement("span");
    placeholder.textContent = scene?.title || `Scene ${event.scene_index + 1}`;
    art.append(placeholder);
  }

  const body = document.createElement("div");
  body.className = "puzzle-event-card-body";
  body.innerHTML = `
    <span class="argument-node-role">Action</span>
    <strong>${escapeHtml(event.trigger || "Not specified")}</strong>
  `;

  card.append(art, body);
  return card;
}

function createEventPuzzleCard(event, hideMissing = true, showDescription = false) {
  const scene = sceneForEvent(event);
  const card = document.createElement("article");
  card.className = "event-puzzle-card";
  card.dataset.order = event.order;

  const art = document.createElement("div");
  art.className = "piece-art";
  if (scene?.image_url) {
    const img = document.createElement("img");
    img.alt = scene.title;
    img.src = scene.image_url;
    art.append(img);
  } else {
    const placeholder = document.createElement("span");
    placeholder.textContent = scene?.title || `Scene ${event.scene_index + 1}`;
    art.append(placeholder);
  }

  const body = document.createElement("div");
  body.className = "event-puzzle-body";
  body.innerHTML = `
    ${showDescription ? `<h3>${escapeHtml(event.description)}</h3>` : ""}
  `;

  if (!showDescription) {
    const revealButton = document.createElement("button");
    revealButton.className = "event-reveal-button secondary";
    revealButton.type = "button";
    revealButton.textContent = "Show event";

    const description = document.createElement("h3");
    description.className = "event-description hidden";
    description.textContent = event.source_text || event.description;

    revealButton.addEventListener("click", () => {
      description.classList.toggle("hidden");
      revealButton.textContent = description.classList.contains("hidden") ? "Show event" : "Hide event";
    });

    body.append(revealButton, description);
  }

  body.append(createArgumentGraph(event, hideMissing));

  card.append(art, body);
  return card;
}

function createStoryEventCluster(event, graph) {
  const solutionMode = state.puzzleRenderOptions.solutionMode;
  const interactive = puzzleIsInteractive();
  const scene = sceneForEvent(event);
  const cluster = document.createElement("div");
  cluster.className = "event-graph-cluster";
  cluster.dataset.eventId = event.id;
  if (state.puzzleRenderOptions.eventGridMode) {
    const header = document.createElement("div");
    header.className = "story-event-header";
    const number = sortedGameEvents().findIndex(item => item.id === event.id) + 1;
    header.textContent = `Event ${number} — ${event.trigger}`;
    header.title = header.textContent;
    cluster.setAttribute("role", "group");
    cluster.setAttribute("aria-label", header.textContent);
    cluster.append(header);
  }

  const sceneArt = document.createElement("div");
  sceneArt.className = "event-action-art";
  if (scene?.image_url) {
    const img = document.createElement("img");
    img.alt = scene.title;
    img.src = scene.image_url;
    sceneArt.append(img);
  } else {
    const placeholder = document.createElement("span");
    placeholder.textContent = scene?.title || `Scene ${event.scene_index + 1}`;
    sceneArt.append(placeholder);
  }

  const actionNode = document.createElement("div");
  actionNode.className = solutionMode
    ? "argument-node action-node event-action-node"
    : `argument-node action-node event-action-node ${interactive && !state.puzzleRenderOptions.eventGridMode ? "movable-image-node" : ""}`;
  actionNode.innerHTML = `
    <span class="argument-node-role">Action</span>
    <strong>${escapeHtml(event.trigger)}</strong>
  `;
  actionNode.prepend(sceneArt);

  cluster.append(actionNode);

  eventArguments(event)
    .filter((arg) => arg.role !== "action")
    .forEach((arg) => {
      const branch = document.createElement("div");
      branch.className = `argument-branch ${arg.role}-branch`;

      const edgeLabel = document.createElement("span");
      edgeLabel.className = `argument-edge-label ${arg.role}-edge-label`;
      edgeLabel.dataset.edgeId = arg.id;
      edgeLabel.dataset.eventId = event.id;
      edgeLabel.textContent = relationLabel(arg.role);
      if (interactive) {
        edgeLabel.tabIndex = 0;
        edgeLabel.setAttribute("role", "button");
        edgeLabel.setAttribute("aria-label", `Drag ${arg.label} relation to a puzzle piece`);
      }

      const disconnectButton = document.createElement("button");
      disconnectButton.className = "disconnect-connection-button";
      disconnectButton.type = "button";
      disconnectButton.hidden = true;
      disconnectButton.dataset.argumentId = arg.id;
      disconnectButton.dataset.eventId = event.id;
      disconnectButton.setAttribute("aria-label", `Disconnect ${arg.label}`);
      disconnectButton.addEventListener("click", () => {
        if (!puzzleIsInteractive()) return;
        const slot = node.querySelector(".dropzone");
        if (!slot) return;
        clearSlotConnection(slot);
        resetEmptyDropzones();
        notifyPuzzleProgressChanged();
        scheduleArgumentGraphUpdate();
      });

      const node = document.createElement("div");
      node.className = solutionMode
        ? `argument-node solution-argument-node ${arg.role}-node`
        : `argument-node argument-target-node ${arg.role}-node`;
      node.dataset.argumentId = arg.id;
      if (state.puzzleRenderOptions.eventGridMode) {
        node.classList.add("argument-target-unlabelled");
      }
      node.append(solutionMode ? createArgumentNodeContent(arg, false) : createStoryDropzone(arg));

      branch.append(node);
      cluster.append(branch);
      graph.append(edgeLabel);
      if (interactive || state.puzzleRenderOptions.eventGridMode) graph.append(disconnectButton);
    });

  return cluster;
}

function createArgumentGraph(event, hideMissing) {
  const graph = document.createElement("div");
  graph.className = "argument-graph";
  graph.append(createArgumentGraphEdges());

  const actionNode = document.createElement("div");
  actionNode.className = "argument-node action-node";
  actionNode.innerHTML = `
    <span class="argument-node-role">Action</span>
    <strong>${escapeHtml(event.trigger)}</strong>
  `;
  graph.append(actionNode);

  const pieceLayer = document.createElement("div");
  pieceLayer.className = "argument-piece-layer";

  const movableArgs = [];
  eventArguments(event)
    .filter((arg) => arg.role !== "action")
    .forEach((arg, index) => {
      const branch = document.createElement("div");
      branch.className = `argument-branch ${arg.role}-branch`;

      const edgeLabel = document.createElement("span");
      edgeLabel.className = `argument-edge-label ${arg.role}-edge-label`;
      edgeLabel.dataset.edgeRole = arg.role;
      edgeLabel.textContent = relationLabel(arg.role);

      const node = document.createElement("div");
      node.className = `argument-node ${arg.role}-node`;
      if (hideMissing && state.missingArgumentIds.has(arg.id)) {
        node.classList.add("argument-target-node");
      }
      node.append(createArgumentNodeContent(arg, hideMissing));

      branch.append(node);
      graph.append(edgeLabel, branch);

      if (hideMissing && state.missingArgumentIds.has(arg.id)) {
        movableArgs.push({ arg, index });
      }
    });

  shuffled(movableArgs).forEach(({ arg }, index) => {
    const piece = createArgumentPiece(arg);
    piece.classList.add("board-piece");
    const position = initialBoardPiecePosition(index);
    piece.style.left = `${position.x}%`;
    piece.style.top = `${position.y}%`;
    pieceLayer.append(piece);
  });

  graph.append(pieceLayer);
  return graph;
}

function createStoryGraphEdges(args) {
  const markerId = `storyArgumentArrow-${Math.random().toString(36).slice(2)}`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("argument-edges");
  svg.setAttribute("aria-hidden", "true");

  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
  marker.setAttribute("id", markerId);
  marker.setAttribute("viewBox", "0 0 10 10");
  marker.setAttribute("refX", "8");
  marker.setAttribute("refY", "5");
  marker.setAttribute("markerWidth", "6");
  marker.setAttribute("markerHeight", "6");
  marker.setAttribute("orient", "auto");

  const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
  arrow.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
  arrow.setAttribute("class", "argument-edge-arrow");
  marker.append(arrow);
  defs.append(marker);
  svg.append(defs);

  args.forEach((arg) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.dataset.edgeId = arg.id;
    path.dataset.edgeRole = arg.role;
    path.setAttribute("class", `argument-edge-line ${arg.role}-edge-line`);
    path.setAttribute("marker-end", `url(#${markerId})`);
    svg.append(path);
  });

  return svg;
}

function createArgumentGraphEdges() {
  const markerId = `argumentArrow-${Math.random().toString(36).slice(2)}`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("argument-edges");
  svg.setAttribute("aria-hidden", "true");

  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
  marker.setAttribute("id", markerId);
  marker.setAttribute("viewBox", "0 0 10 10");
  marker.setAttribute("refX", "8");
  marker.setAttribute("refY", "5");
  marker.setAttribute("markerWidth", "6");
  marker.setAttribute("markerHeight", "6");
  marker.setAttribute("orient", "auto");

  const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
  arrow.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
  arrow.setAttribute("class", "argument-edge-arrow");
  marker.append(arrow);
  defs.append(marker);
  svg.append(defs);

  ["agent", "location", "patient", "time"].forEach((role) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.dataset.edgeRole = role;
    path.setAttribute("class", `argument-edge-line ${role}-edge-line`);
    path.setAttribute("marker-end", `url(#${markerId})`);
    svg.append(path);
  });

  return svg;
}

function updateAllArgumentGraphs() {
  document.querySelectorAll(".argument-graph").forEach(graph => { if (!graph.closest("[data-native-puzzle], [data-native-submissions]")) updateArgumentGraphEdges(graph); });
}

function updateArgumentGraphEdges(graph) {
  if (graph.classList.contains("story-argument-graph")) {
    updateStoryArgumentGraphEdges(graph);
    return;
  }

  const svg = graph.querySelector(".argument-edges");
  const action = graph.querySelector(".action-node");
  if (!svg || !action) return;

  const graphScale = argumentGraphScale(graph);
  const graphRect = graph.getBoundingClientRect();
  const graphWidth = graphRect.width / graphScale;
  const graphHeight = graphRect.height / graphScale;
  svg.setAttribute("viewBox", `0 0 ${graphWidth} ${graphHeight}`);

  ["agent", "patient", "location", "time"].forEach((role) => {
    const target = graph.querySelector(`.${role}-node`);
    const path = svg.querySelector(`[data-edge-role="${role}"]`);
    const label = graph.querySelector(`.argument-edge-label[data-edge-role="${role}"]`);

    if (!target || !path || !label) return;

    const sourceRect = relativeRect(action, graphRect, graphScale);
    const targetRect = relativeRect(edgeTargetElement(target), graphRect, graphScale);
    const sourceCenter = rectCenter(sourceRect);
    const targetCenter = rectCenter(targetRect);
    const start = rectAnchor(sourceRect, targetCenter, 8);
    const end = rectAnchor(targetRect, sourceCenter, 8);
    const curve = edgeCurve(start, end, role);
    const labelPoint = pointOnCubic(start, curve.controlOne, curve.controlTwo, end, 0.5);

    path.setAttribute(
      "d",
      `M ${start.x} ${start.y} C ${curve.controlOne.x} ${curve.controlOne.y}, ${curve.controlTwo.x} ${curve.controlTwo.y}, ${end.x} ${end.y}`,
    );
    label.style.left = `${labelPoint.x}px`;
    label.style.top = `${labelPoint.y}px`;
  });
}

function measureStoryArgumentGraph(graph, options = {}) {
  const svg = graph.querySelector(".argument-edges");
  if (!svg) return { viewBox: "", edges: [] };

  const graphScale = options.scale || argumentGraphScale(graph);
  const graphRect = graph.getBoundingClientRect();
  const graphWidth = graphRect.width / graphScale;
  const graphHeight = graphRect.height / graphScale;
  const viewBox = `0 0 ${graphWidth} ${graphHeight}`;
  const edges = [];

  graph.querySelectorAll(".event-graph-cluster .argument-branch > .argument-node[data-argument-id]").forEach((target) => {
    const cluster = target.closest(".event-graph-cluster");
    const action = cluster?.querySelector(".action-node");
    const argumentId = target.dataset.argumentId;
    const path = svg.querySelector(`[data-edge-id="${cssEscape(argumentId)}"]`);
    const label = graph.querySelector(`.argument-edge-label[data-edge-id="${cssEscape(argumentId)}"]`);
    const disconnectButton = graph.querySelector(`.disconnect-connection-button[data-argument-id="${cssEscape(argumentId)}"]`);
    if (!action || !path || !label) return;

    const role = path.dataset.edgeRole;
    const argumentRect = connectorTargetRect(target, graphRect, graphScale, argumentId, options);
    const actionRect = relativeRect(action, graphRect, graphScale);
    const agentToAction = graph.classList.contains("initial-proposal-grid") && role === "agent";
    const sourceRect = agentToAction ? argumentRect : actionRect;
    const targetRect = agentToAction ? actionRect : argumentRect;
    const sourceCenter = rectCenter(sourceRect);
    const targetCenter = rectCenter(targetRect);
    const start = rectAnchor(sourceRect, targetCenter, 8);
    const end = rectAnchor(targetRect, sourceCenter, 8);
    const curve = edgeCurve(start, end, role);
    const labelPoint = pointOnCubic(start, curve.controlOne, curve.controlTwo, end, 0.5);

    edges.push({ id: argumentId, target, end, label: labelPoint,
      d: `M ${start.x} ${start.y} C ${curve.controlOne.x} ${curve.controlOne.y}, ${curve.controlTwo.x} ${curve.controlTwo.y}, ${end.x} ${end.y}` });
  });
  return { viewBox, edges };
}

function updateStoryArgumentGraphEdges(graph) {
  const svg = graph.querySelector(".argument-edges");
  if (!svg) return;
  const geometry = measureStoryArgumentGraph(graph);
  svg.setAttribute("viewBox", geometry.viewBox);
  geometry.edges.forEach(edge => {
    const path = svg.querySelector(`[data-edge-id="${cssEscape(edge.id)}"]`);
    const label = graph.querySelector(`.argument-edge-label[data-edge-id="${cssEscape(edge.id)}"]`);
    path?.setAttribute("d", edge.d);
    if (label) { label.style.left = `${edge.label.x}px`; label.style.top = `${edge.label.y}px`; }
    updateDisconnectButton(graph.querySelector(`.disconnect-connection-button[data-argument-id="${cssEscape(edge.id)}"]`), edge.target, edge.end);
  });
}

function updateDisconnectButton(button, target, end) {
  if (!button) return;

  const slot = target.querySelector(".dropzone");
  const connected = Boolean(slot?.dataset.connectedPieceId);
  button.hidden = !connected;
  if (!connected) return;

  button.style.left = `${end.x}px`;
  button.style.top = `${end.y}px`;
}

function connectorTargetRect(target, graphRect, graphScale, argumentId, options = {}) {
  const connector = options.connector === undefined ? state.activeConnector : options.connector;
  if (connector?.argumentId === argumentId) {
    return pointRect(relativePoint(connector.x, connector.y, graphRect, graphScale));
  }

  const connectedPiece = (options.pieceForTarget || connectedPieceForTarget)(target);
  if (connectedPiece) {
    return connectedPieceAnchorRect(target, connectedPiece, graphRect, graphScale, options.slotsForPiece);
  }

  return relativeRect(edgeTargetElement(target), graphRect, graphScale);
}

function connectedPieceAnchorRect(target, piece, graphRect, graphScale, slotsForPiece = connectedSlotsForPiece) {
  const pieceRect = relativeRect(piece, graphRect, graphScale);
  const slot = target.querySelector(".dropzone");
  const connectedSlots = slotsForPiece(piece);
  const index = Math.max(0, connectedSlots.indexOf(slot));
  const point = connectionAnchorPoint(pieceRect, index, connectedSlots.length);
  return {
    left: point.x - 4,
    top: point.y - 4,
    width: 8,
    height: 8,
  };
}

function edgeTargetElement(target) {
  if (target.closest(".initial-proposal-grid")) return target;
  const placedPiece = target.querySelector(".argument-piece");
  if (placedPiece) return placedPiece;

  const connectedPiece = connectedPieceForTarget(target);
  if (connectedPiece) return connectedPiece;

  const activeSlot = state.activeDrag?.currentSlot;
  if (activeSlot && target.contains(activeSlot)) return state.activeDrag.piece;

  return target;
}

function argumentGraphScale(graph) {
  return graph === els.puzzleBoard || graph.closest(".puzzle-board") === els.puzzleBoard ? state.boardZoom : 1;
}

function relativeRect(element, parentRect, scale = 1) {
  const rect = element.getBoundingClientRect();
  return {
    left: (rect.left - parentRect.left) / scale,
    top: (rect.top - parentRect.top) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  };
}

function createArgumentNodeContent(arg, hideMissing) {
  const fragment = document.createDocumentFragment();

  if (hideMissing && state.missingArgumentIds.has(arg.id)) {
    fragment.append(createStoryDropzone(arg));
    return fragment;
  }

  const role = document.createElement("span");
  role.className = "argument-node-role";
  role.textContent = arg.label;
  fragment.append(role);

  const value = document.createElement("strong");
  value.textContent = arg.value;
  fragment.append(value);
  return fragment;
}

function createStoryDropzone(arg) {
  const dropzone = document.createElement("div");
  dropzone.className = "dropzone argument-dropzone";
  dropzone.tabIndex = 0;
  dropzone.textContent = state.puzzleRenderOptions.eventGridMode ? "Drop here" : "";
  dropzone.dataset.acceptArgumentId = arg.id;
  dropzone.dataset.argumentLabel = arg.label;
  dropzone.setAttribute("role", "button");
  dropzone.setAttribute("aria-label", `Place ${arg.label} node`);
  return dropzone;
}

function relationLabel(role) {
  return {
    agent: "does",
    patient: "acts on",
    location: "happens at",
    time: "happens when",
  }[role] || "relates to";
}

function eventArguments(event) {
  const agent = normalizeList(event.agent).join(", ");
  const patient = normalizeList(event.patient).join(", ");
  return [
    ["action", "Action", event.trigger || "Not specified"],
    ["agent", "Agent", agent || "Not specified"],
    ["patient", "Patient", patient || "Not specified"],
    ["location", "Where", event.location || "Not specified"],
    ["time", "When", event.time || "Not specified"],
  ]
    .map(([role, label, value]) => ({
      id: `${event.id}:${role}`,
      eventId: event.id,
      eventOrder: event.order,
      role,
      label,
      value,
    }));
}

function createDistractorArguments(args) {
  const validArgs = args.filter((arg) => arg.value && arg.value !== "Not specified");
  const distractorCount = Math.ceil(args.length * DISTRACTOR_OPTION_RATE);
  const usedValues = new Set(args.map((arg) => normalizeComparableText(arg.value)));
  const distractors = [];

  for (const arg of validArgs) {
    if (distractors.length >= distractorCount) break;
    const value = distractorValueForArgument(arg, usedValues);
    if (!value) continue;

    usedValues.add(normalizeComparableText(value));
    distractors.push({
      ...arg,
      id: `${arg.id}:distractor-${distractors.length + 1}`,
      value,
      isDistractor: true,
      sourceArgumentId: arg.id,
    });
  }

  return distractors;
}

function distractorValueForArgument(arg, usedValues) {
  const candidates = [
    mappedDistractorValue(arg.value),
    roleDistractorValue(arg),
    typoDistractorValue(arg.value),
    adjacentRoleDistractorValue(arg),
  ].filter(Boolean);

  return candidates.find((candidate) => (
    normalizeComparableText(candidate) !== normalizeComparableText(arg.value)
    && !usedValues.has(normalizeComparableText(candidate))
  )) || null;
}

function mappedDistractorValue(value) {
  const normalized = normalizeComparableText(value);
  const replacements = [
    ["plastic", "plythene"],
    ["polythene", "plastic"],
    ["sea", "ocean"],
    ["ocean", "sea"],
    ["water", "river water"],
    ["stone", "brick"],
    ["brick", "stone"],
    ["steps", "stairway"],
    ["mother", "aunt"],
    ["father", "uncle"],
    ["child", "younger sibling"],
    ["women", "girls"],
    ["men", "boys"],
    ["anger", "frustration"],
    ["breathing", "swimming"],
    ["underwater", "near the shore"],
    ["island", "coast"],
    ["school", "classroom"],
    ["home", "house"],
    ["city", "town"],
    ["morning", "afternoon"],
    ["night", "evening"],
  ];

  const replacement = replacements.find(([term]) => normalized.includes(term));
  if (!replacement) return null;

  const pattern = new RegExp(`\\b${escapeRegExp(replacement[0])}\\b`, "i");
  return String(value).replace(pattern, replacement[1]);
}

function roleDistractorValue(arg) {
  const value = String(arg.value || "").trim();
  if (!value) return null;

  if (arg.role === "location") return nearbyLocationLabel(value);
  if (arg.role === "time") return nearbyTimeLabel(value);
  if (arg.role === "agent") return nearbyActorLabel(value);
  if (arg.role === "patient") return nearbyObjectLabel(value);
  return null;
}

function nearbyLocationLabel(value) {
  if (/^(in|on|at|near)\b/i.test(value)) return value.replace(/^(in|on|at|near)\b/i, "near");
  return `near ${value}`;
}

function nearbyTimeLabel(value) {
  if (/morning/i.test(value)) return value.replace(/morning/i, "afternoon");
  if (/afternoon/i.test(value)) return value.replace(/afternoon/i, "evening");
  if (/evening|night/i.test(value)) return value.replace(/evening|night/i, "morning");
  return `later ${value}`;
}

function nearbyActorLabel(value) {
  if (/\bmother\b/i.test(value)) return value.replace(/\bmother\b/i, "aunt");
  if (/\bfather\b/i.test(value)) return value.replace(/\bfather\b/i, "uncle");
  if (/\bwomen\b/i.test(value)) return value.replace(/\bwomen\b/i, "girls");
  if (/\bmen\b/i.test(value)) return value.replace(/\bmen\b/i, "boys");
  return `another ${value}`;
}

function nearbyObjectLabel(value) {
  if (/\band\b/i.test(value)) return value.replace(/\band\b.*$/i, "");
  return `similar ${value}`;
}

function typoDistractorValue(value) {
  const text = String(value || "").trim();
  const words = text.match(/[A-Za-z]{5,}/g);
  if (!words?.length) return null;

  const word = words[0];
  if (/plastic/i.test(word)) return text.replace(word, "plythene");
  const typo = `${word.slice(0, 2)}${word.slice(3, 4)}${word.slice(2, 3)}${word.slice(4)}`;
  return text.replace(word, typo);
}

function adjacentRoleDistractorValue(arg) {
  const event = eventById(arg.eventId);
  if (!event) return null;
  const alternate = eventArguments(event).find((candidate) => (
    candidate.role !== "action"
    && candidate.role !== arg.role
    && candidate.value
    && candidate.value !== "Not specified"
  ));
  return alternate?.value || null;
}

function createArgumentPiece(arg, showLabel = true) {
  const node = els.template.content.firstElementChild.cloneNode(true);
  node.classList.add("argument-node", `${arg.role}-answer-node`);
  node.dataset.argumentId = arg.id;
  node.dataset.argumentLabel = arg.label;
  node.dataset.argumentRole = arg.role;
  node.dataset.argumentValue = arg.value;
  if (arg.isDistractor) {
    node.dataset.distractor = "true";
    node.dataset.sourceArgumentId = arg.sourceArgumentId;
  }
  const value = String(arg.value || "").trim();
  const valueMarkup = value === "Not specified"
    ? '<strong class="not-specified-value" aria-label="Not specified" title="Not specified"><span class="not-specified-icon" aria-hidden="true"></span></strong>'
    : `<strong>${escapeHtml(arg.value)}</strong>`;
  node.innerHTML = `
    ${showLabel ? `<span class="argument-node-role">${escapeHtml(arg.label)}</span>` : ""}
    ${valueMarkup}
  `;
  node.setAttribute("aria-pressed", "false");
  node.disabled = !puzzleIsInteractive();
  return node;
}

function initialBoardPiecePosition(index) {
  return [
    { x: 8, y: 70 },
    { x: 35, y: 72 },
    { x: 62, y: 70 },
    { x: 24, y: 12 },
    { x: 54, y: 12 },
  ][index % 5];
}

function alphabetizedEvents(events) {
  return [...events].sort((a, b) => (
    alphaCompare(eventSortLabel(a), eventSortLabel(b))
    || (a.order - b.order)
    || String(a.id || "").localeCompare(String(b.id || ""))
  ));
}

function eventSortLabel(event) {
  return `${event.trigger || ""} ${event.description || ""}`.trim();
}

function alphabetizedArguments(args) {
  return [...args].sort((a, b) => (
    alphaCompare(a.value, b.value)
    || alphaCompare(a.label, b.label)
    || alphaCompare(eventSortLabel(eventById(a.eventId) || {}), eventSortLabel(eventById(b.eventId) || {}))
    || alphaCompare(a.id, b.id)
  ));
}

function alphaCompare(a, b) {
  return String(a || "").localeCompare(String(b || ""), undefined, {
    sensitivity: "base",
    numeric: true,
  });
}

function clearSlotScore(slot) {
  slot.querySelector(".node-score-badge")?.remove();
  slot.removeAttribute("data-node-score");
}

function clearAllNodeScores() {
  document.querySelectorAll(".dropzone").forEach(slot => { if (!slot.closest("[data-native-puzzle], [data-native-submissions]")) clearSlotScore(slot); });
}

function renderNodeScore(slot, score) {
  clearSlotScore(slot);
  const badge = document.createElement("span");
  badge.className = "node-score-badge";
  badge.textContent = `${Math.round(score * 100)}%`;
  badge.title = `Node score: ${score.toFixed(3)}`;
  slot.dataset.nodeScore = score.toFixed(3);
  slot.append(badge);
}

function argumentById(argumentId) {
  return sortedGameEvents()
    .flatMap(eventArguments)
    .find((arg) => arg.id === argumentId) || null;
}

function eventById(eventId) {
  return state.game.events.find((event) => event.id === eventId) || null;
}

function renderReview() {
  els.reviewTimeline.innerHTML = "";
  sortedGameEvents().forEach((event) => {
    els.reviewTimeline.append(createEventPuzzleCard(event, false, true));
  });
  scheduleArgumentGraphUpdate();
}

  return {
    shuffled,
    puzzleIsInteractive,
    chooseMissingArguments,
    sortedGameEvents,
    sceneForEvent,
    renderStory,
    buildStoryFromEvents,
    sortedGameScenes,
    renderStoryboard,
    renderPuzzle,
    renderStoryPuzzleBoard,
    renderOptions,
    renderPuzzleSideColumns,
    createPuzzleEventColumnCard,
    createEventPuzzleCard,
    createStoryEventCluster,
    createArgumentGraph,
    createStoryGraphEdges,
    createArgumentGraphEdges,
    updateAllArgumentGraphs,
    updateArgumentGraphEdges,
    updateStoryArgumentGraphEdges,
    measureStoryArgumentGraph,
    updateDisconnectButton,
    connectorTargetRect,
    connectedPieceAnchorRect,
    edgeTargetElement,
    argumentGraphScale,
    relativeRect,
    createArgumentNodeContent,
    createStoryDropzone,
    relationLabel,
    eventArguments,
    createDistractorArguments,
    distractorValueForArgument,
    mappedDistractorValue,
    roleDistractorValue,
    nearbyLocationLabel,
    nearbyTimeLabel,
    nearbyActorLabel,
    nearbyObjectLabel,
    typoDistractorValue,
    adjacentRoleDistractorValue,
    createArgumentPiece,
    initialBoardPiecePosition,
    alphabetizedEvents,
    eventSortLabel,
    alphabetizedArguments,
    alphaCompare,
    clearSlotScore,
    clearAllNodeScores,
    renderNodeScore,
    argumentById,
    eventById,
    renderReview,
  };
}
