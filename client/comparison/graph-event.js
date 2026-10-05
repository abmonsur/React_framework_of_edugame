// Includes active Graph/Event presentation and retained Context/Prediction presentation.
export function createGraphEventComparison({
  analyzeContextAlternatives,
  appendSvgArrowMarker,
  appendSvgLabel,
  compareAlternativePredictions,
  comparisonEdgeKey,
  comparisonEdges,
  comparisonScenarioNodeIds,
  comparisonStatusLabel,
  comparisonVisualClass,
  createSvgElement,
  discussionEventIdForNode,
  edgeLabel,
  escapeHtml,
  nodeLabel,
  playerColor,
  renderComparisonView,
  sceneForSubmittedEvent,
  state,
}) {
  let selectedComparisonEventId = "";

  function createComparisonLegend(options = {}) {
    const legend = document.createElement("div");
    legend.className = "mp-comparison-legend";
    legend.innerHTML = `
      <span><i class="same"></i> Exact match</span>
      <span><i class="unique"></i> Only here</span>
      <span><i class="changed"></i> Changed</span>
      <span><i class="ghost"></i> Absent here</span>
      ${options.includeContext ? `<span><i class="context"></i> Shared context</span>` : ""}
    `;
    return legend;
  }

  function createPlayerGraphNode(nodeId) {
    const node = document.createElement("div");
    node.className = "mp-player-graph-node";

    const event = comparisonEventForNode(nodeId);
    const scene = event ? sceneForSubmittedEvent(event) : null;
    const imageSrc = scene?.image_data_url || scene?.image_url || "";

    if (imageSrc) {
      const img = document.createElement("img");
      img.src = imageSrc;
      img.alt = scene?.title || nodeLabel(nodeId);
      node.append(img);
    }

    const content = document.createElement("div");
    content.className = "mp-player-graph-node-content";

    const title = document.createElement("strong");
    title.textContent = event?.trigger || nodeLabel(nodeId);

    const type = document.createElement("span");
    type.textContent = event ? "Action" : "Node";

    content.append(title, type);
    node.append(content);
    return node;
  }

  function createPlayerLegend(alternatives) {
  const legendBar = document.createElement("div");
  legendBar.className = "mp-player-legend-bar";

  const legendLabel = document.createElement("span");
  legendLabel.className = "mp-player-legend-label";
  legendLabel.textContent = "Player colors";

  const legend = document.createElement("div");
  legend.className = "mp-unified-player-legend";

  alternatives.forEach(alternative => {
    const edges = comparisonEdges(alternative.edges, alternative.id);
    const playerName = alternative.label.replace(/\s+submission$/i, "");

    const item = document.createElement("span");
    item.className = "mp-unified-player-legend-item";

    item.innerHTML = `
      <i style="--player-color:${comparisonAlternativeColor(alternative)}"></i>
      <strong>${escapeHtml(playerName)}</strong>
      <small>${edges.length} ${edges.length === 1 ? "connection" : "connections"}</small>
    `;

    legend.append(item);
  });

  legendBar.append(legendLabel, legend);
  return legendBar;
}

function createGraphicalLens(alternatives) {
  const lens = document.createElement("div");
  lens.className = "mp-unified-player-lens";

  const legendBar = createPlayerLegend(alternatives);

  const graph = createPlayerConnectionsSvg(alternatives);
  const zoomViewport = createGraphZoomViewport(graph.svg, graph.layout);

  const graphWrapper = document.createElement("div");
  graphWrapper.className = "mp-unified-player-graph";
  graphWrapper.append(zoomViewport);

  lens.append(legendBar, graphWrapper);
  return lens;
}

function createEventLens(alternatives) {
  const lens = document.createElement("div");
  lens.className = "mp-event-lens";

  const puzzle = alternatives
    .map(alternative => alternative.proposal?.metadata?.puzzle)
    .find(candidate => candidate?.events?.length);

  const events = puzzle?.events || [];

  if (!events.length) {
    lens.innerHTML = `<div class="mp-comparison-empty">No events are available for this puzzle.</div>`;
    return lens;
  }

  if (!selectedComparisonEventId || !events.some(event => event.id === selectedComparisonEventId)) {
    selectedComparisonEventId = events[0].id;
  }

  const sidebar = document.createElement("aside");
  sidebar.className = "mp-event-lens-sidebar";

  const sidebarHeading = document.createElement("div");
  sidebarHeading.className = "mp-event-lens-sidebar-heading";
  sidebarHeading.innerHTML = `
    <strong>Events</strong>
    <span>Select an event</span>
  `;
  sidebar.append(sidebarHeading);

  const eventList = document.createElement("div");
  eventList.className = "mp-event-lens-list";

  events
    .slice()
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    .forEach(event => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = event.id === selectedComparisonEventId ? "active" : "";

      const eventNumber = Number(event.order || 0) + 1;
      const eventName = event.trigger || event.sceneLabel || `Event ${eventNumber}`;

      const connectionCount = alternatives.reduce((total, alternative) => {
        return total + (alternative.edges || []).filter(edge =>
          edge.eventId === event.id
        ).length;
      }, 0);

      button.innerHTML = `
        <span class="mp-event-lens-number">${eventNumber}</span>
        <span class="mp-event-lens-event-text">
          <strong>${escapeHtml(eventName)}</strong>
          <small>Event ${eventNumber}</small>
        </span>
        <span class="mp-event-lens-count" title="${connectionCount} connection${connectionCount === 1 ? "" : "s"}">
          ${connectionCount}
        </span>
      `;

      button.addEventListener("click", () => {
        selectedComparisonEventId = event.id;
        renderComparisonView(state.game?.proposals || []);
      });

      eventList.append(button);
    });

  sidebar.append(eventList);

  const content = document.createElement("div");
  content.className = "mp-event-lens-content";

  const selectedEvent = events.find(event => event.id === selectedComparisonEventId);

  const title = document.createElement("div");
  title.className = "mp-event-lens-selected-heading";
  title.innerHTML = `
    <div>
      <span>Selected event</span>
      <strong>${escapeHtml(selectedEvent?.trigger || selectedEvent?.sceneLabel || "Event")}</strong>
    </div>
  `;

  const filteredAlternatives = alternatives.map(alternative => ({
    ...alternative,
    edges: (alternative.edges || [])
      .filter(edge => edge.eventId === selectedComparisonEventId)
      .map(edge => ({
        ...edge,
        event: selectedEvent
      }))
  }));

  content.append(title, createEventConnectionsGraph(filteredAlternatives, selectedEvent));

  lens.append(sidebar, content);
  return lens;
}

function createEventConnectionsGraph(alternatives, selectedEvent) {
  const container = document.createElement("div");
  container.className = "mp-event-connections-graph";

  const legendBar = document.createElement("div");
  legendBar.className = "mp-player-legend-bar";

  const legendLabel = document.createElement("span");
  legendLabel.className = "mp-player-legend-label";
  legendLabel.textContent = "Player colors";

  const legend = document.createElement("div");
  legend.className = "mp-unified-player-legend";

  alternatives.forEach(alternative => {
    const edges = comparisonEdges(alternative.edges, alternative.id);
    if (!edges.length) return;

    const playerName = alternative.label.replace(/\s+submission$/i, "");
    const item = document.createElement("span");
    item.className = "mp-unified-player-legend-item";
    item.innerHTML = `
      <i style="--player-color:${comparisonAlternativeColor(alternative)}"></i>
      <strong>${escapeHtml(playerName)}</strong>
      <small>${edges.length} ${edges.length === 1 ? "connection" : "connections"}</small>
    `;
    legend.append(item);
  });

  legendBar.append(legendLabel, legend);

  const graph = createPlayerConnectionsSvg(alternatives);
  const zoomViewport = createGraphZoomViewport(graph.svg, graph.layout);

  container.append(legendBar, zoomViewport);
  return container;
}

  function createEventConnectionsSvg(alternatives, selectedEvent) {
  const width = 1000;
  const height = Math.max(420, alternatives.reduce((count, alternative) => count + alternative.edges.length, 0) * 130 + 160);

  const svg = createSvgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": `Connections for ${selectedEvent?.trigger || "selected event"}`
  });

  const scene = selectedEvent ? sceneForSubmittedEvent(selectedEvent) : null;
  const imageSrc = scene?.image_data_url || scene?.image_url || "";
  const eventLabel = selectedEvent?.trigger || selectedEvent?.sceneLabel || "Event";
  const eventNumber = Number(selectedEvent?.order || 0) + 1;

  const defs = createSvgElement("defs");
  alternatives.forEach((alternative, index) => {
    appendSvgArrowMarker(
      defs,
      `event-player-${index}`,
      comparisonAlternativeColor(alternative)
    );
  });
  svg.append(defs);

  const eventX = 250;
  const eventY = height / 2;
  const eventWidth = 260;
  const eventHeight = imageSrc ? 190 : 120;

  const eventGroup = createSvgElement("g", {
    class: "mp-unified-player-node mp-event-image-node",
    transform: `translate(${eventX} ${eventY})`
  });

  eventGroup.append(createSvgElement("rect", {
    x: -eventWidth / 2,
    y: -eventHeight / 2,
    width: eventWidth,
    height: eventHeight,
    rx: 12
  }));

  if (imageSrc) {
    eventGroup.append(createSvgElement("image", {
      class: "mp-event-node-image",
      x: -eventWidth / 2 + 10,
      y: -eventHeight / 2 + 10,
      width: eventWidth - 20,
      height: 105,
      href: imageSrc,
      preserveAspectRatio: "xMidYMid slice"
    }));
  }

  const eventTitle = createSvgElement("text", {
    class: "mp-unified-player-node-title",
    x: 0,
    y: imageSrc ? 52 : -5,
    "text-anchor": "middle"
  });
  eventTitle.textContent = eventLabel;

  const eventType = createSvgElement("text", {
    class: "mp-unified-player-node-type",
    x: 0,
    y: imageSrc ? 72 : 20,
    "text-anchor": "middle"
  });
  eventType.textContent = `EVENT ${eventNumber}`;

  eventGroup.append(eventTitle, eventType);
  svg.append(eventGroup);

  const connections = [];

  alternatives.forEach((alternative, playerIndex) => {
    alternative.edges.forEach(edge => {
      connections.push({
        edge,
        alternative,
        playerIndex
      });
    });
  });

  const targetX = 750;
  const spacing = height / (connections.length + 1);

  connections.forEach((connection, index) => {
    const { edge, alternative, playerIndex } = connection;
    const color = comparisonAlternativeColor(alternative);
    const targetY = spacing * (index + 1);
    const targetWidth = 260;
    const targetHeight = 100;

    const startX = eventX + eventWidth / 2;
    const endX = targetX - targetWidth / 2;

    const path = createSvgElement("path", {
      class: "mp-unified-player-edge",
      d: `M ${startX} ${eventY} C ${startX + 100} ${eventY}, ${endX - 100} ${targetY}, ${endX} ${targetY}`,
      "marker-end": `url(#event-player-${playerIndex})`,
      style: `stroke:${color};`
    });

    svg.append(path);

    const edgeLabel = createSvgElement("text", {
      class: "mp-unified-player-edge-label",
      x: (startX + endX) / 2,
      y: (eventY + targetY) / 2 - 8,
      "text-anchor": "middle",
      style: `fill:${color};`
    });
    edgeLabel.textContent = edge.label || "relates to";
    svg.append(edgeLabel);

    const targetGroup = createSvgElement("g", {
      class: "mp-unified-player-node",
      transform: `translate(${targetX} ${targetY})`
    });

    targetGroup.append(createSvgElement("rect", {
      x: -targetWidth / 2,
      y: -targetHeight / 2,
      width: targetWidth,
      height: targetHeight,
      rx: 10
    }));

    const targetTitle = createSvgElement("text", {
      class: "mp-unified-player-node-title",
      x: 0,
      y: -3,
      "text-anchor": "middle"
    });

    targetTitle.textContent = edge.target;

    const targetType = createSvgElement("text", {
      class: "mp-unified-player-node-type",
      x: 0,
      y: 21,
      "text-anchor": "middle"
    });
    targetType.textContent = "STORY ELEMENT";

    targetGroup.append(targetTitle, targetType);
    svg.append(targetGroup);
  });

  return svg;
}

  function createPlayerProposalGraph(alternative, edges) {
    const card = document.createElement("section");
    card.className = "mp-player-proposal-graph";
    card.style.setProperty("--player-color", comparisonAlternativeColor(alternative));

    const header = document.createElement("div");
    header.className = "mp-player-proposal-graph-header";
    header.innerHTML = `<span><i></i><strong>${escapeHtml(alternative.label)}</strong></span><small>${edges.length} connection${edges.length === 1 ? "" : "s"}</small>`;

    const graph = document.createElement("div");
    graph.className = "mp-player-proposal-graph-body";

    edges.forEach(edge => {
      const row = document.createElement("div");
      row.className = "mp-player-connection-row";

      const source = createPlayerGraphNode(edge.source);
      const relationship = document.createElement("div");
      relationship.className = "mp-player-relationship";
      relationship.innerHTML = `<span>${escapeHtml(edge.label || "relates to")}</span><div class="mp-player-edge-line"></div>`;

      const target = createPlayerGraphNode(edge.target);
      row.append(source, relationship, target);
      graph.append(row);
    });

    card.append(header, graph);
    return card;
  }

  function createGraphLensEventCard(event, fallbackLabel) {
  const scene = sceneForSubmittedEvent(event);
  const card = document.createElement("article");
  card.className = "mp-graph-original-event-card";

  const art = document.createElement("div");
  art.className = "puzzle-event-art mp-graph-original-event-art";

  if (scene?.image_url || scene?.image_data_url) {
    const img = document.createElement("img");
    img.src = scene.image_url || scene.image_data_url;
    img.alt = scene.title || "Event scene";
    art.append(img);
  }


  const body = document.createElement("div");
  body.className = "mp-graph-original-event-body";

  const heading = document.createElement("div");
  heading.className = "mp-graph-original-event-heading";
  const sceneNumber = String(event?.sceneLabel || "").match(/\d+/)?.[0];
  const eventNumber = String(event?.id || "").match(/\d+$/)?.[0];

  heading.textContent = `SCENE ${sceneNumber || "—"} / EVENT ${eventNumber || "—"}`;

  const role = document.createElement("span");
  role.className = "argument-node-role";
  role.textContent = "ACTION";

  const title = document.createElement("strong");
  title.textContent = event?.trigger || nodeLabel(fallbackLabel);

  body.append(heading, role, title);
  card.append(art, body);
  return card;
}

function createGraphZoomViewport(graph, layout) {
  const wrapper = document.createElement("div");
  wrapper.className = "mp-graph-zoom-wrapper";

  const toolbar = document.createElement("div");
  toolbar.className = "mp-graph-zoom-toolbar";

  const viewport = document.createElement("div");
  viewport.className = "mp-graph-zoom-viewport";

  const stage = document.createElement("div");
  stage.className = "mp-graph-zoom-stage";

  const content = document.createElement("div");
  content.className = "mp-graph-zoom-content";
  content.append(graph);

  let scale = 1;

  const zoomOut = document.createElement("button");
  zoomOut.type = "button";
  zoomOut.className = "mp-graph-zoom-button";
  zoomOut.textContent = "−";
  zoomOut.title = "Zoom out";

  const slider = document.createElement("input");
  slider.type = "range";
  slider.className = "mp-graph-zoom-slider";
  slider.min = "40";
  slider.max = "200";
  slider.step = "10";
  slider.value = "100";
  slider.setAttribute("aria-label", "Graph zoom");

  const zoomIn = document.createElement("button");
  zoomIn.type = "button";
  zoomIn.className = "mp-graph-zoom-button";
  zoomIn.textContent = "+";
  zoomIn.title = "Zoom in";

  const zoomLabel = document.createElement("span");
  zoomLabel.className = "mp-graph-zoom-label";

  function updateZoom(nextScale) {
    scale = Math.max(0.4, Math.min(2, nextScale));

    stage.style.width = `${layout.width * scale}px`;
    stage.style.height = `${layout.height * scale}px`;
    content.style.transform = `scale(${scale})`;

    slider.value = String(Math.round(scale * 100));
    zoomLabel.textContent = `${Math.round(scale * 100)}%`;
  }

  zoomOut.addEventListener("click", () => updateZoom(scale - 0.1));
  zoomIn.addEventListener("click", () => updateZoom(scale + 0.1));
  slider.addEventListener("input", () => updateZoom(Number(slider.value) / 100));

  viewport.addEventListener("wheel", event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    updateZoom(scale + (event.deltaY < 0 ? 0.1 : -0.1));
  }, {passive: false});

  toolbar.append(zoomOut, slider, zoomIn, zoomLabel);
  stage.append(content);
  viewport.append(stage);
  wrapper.append(toolbar, viewport);

  updateZoom(1);
  requestAnimationFrame(() => {
    viewport.scrollLeft = Math.max(
      0,
      (viewport.scrollWidth - viewport.clientWidth) / 2
    );
  });
    // Two-finger trackpad scrolling moves the graph.
  viewport.addEventListener("wheel", event => {
    if (event.ctrlKey || event.metaKey) return;

    event.preventDefault();
    viewport.scrollLeft += event.deltaX;
    viewport.scrollTop += event.deltaY;
  }, {passive: false});

  // Drag an empty area to pan the graph.
  let isPanning = false;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let startScrollTop = 0;

  viewport.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    if (event.target.closest("button, input, a")) return;

    isPanning = true;
    startX = event.clientX;
    startY = event.clientY;
    startScrollLeft = viewport.scrollLeft;
    startScrollTop = viewport.scrollTop;

    viewport.setPointerCapture(event.pointerId);
    viewport.style.cursor = "grabbing";
  });

  viewport.addEventListener("pointermove", event => {
    if (!isPanning) return;

    viewport.scrollLeft = startScrollLeft - (event.clientX - startX);
    viewport.scrollTop = startScrollTop - (event.clientY - startY);
  });

  function stopPanning() {
    isPanning = false;
    viewport.style.cursor = "grab";
  }

  viewport.addEventListener("pointerup", stopPanning);
  viewport.addEventListener("pointercancel", stopPanning);
  return wrapper;
}

function createPlayerConnectionsSvg(alternatives) {
  const players = alternatives.map((alternative, playerIndex) => ({
    alternative,
    playerIndex,
    color: comparisonAlternativeColor(alternative),
    edges: comparisonEdges(alternative.edges, alternative.id)
  }));
  const connections = players.flatMap(player =>
    player.edges.map(edge => ({...edge, player}))
  );
  const width = 1200;
  const rowHeight = 440;
  const groups = new Map();

  connections.forEach((connection, index) => {
    const event = findGraphConnectionEvent(connection);
    const eventId = String(connection.eventId || event?.id || connection.source?.id || `event-${index}`);
    if (!groups.has(eventId)) groups.set(eventId, {event, source: connection.source, connections: []});
    groups.get(eventId).connections.push(connection);
  });

  const eventGroups = Array.from(groups.values());
  const groupHeights = eventGroups.map(group => Math.max(rowHeight, group.connections.length * 155 + 150));
  const height = Math.max(560, groupHeights.reduce((sum, value) => sum + value, 0) + 220);

  const container = document.createElement("div");
  container.className = "mp-graph-combined-container";
  container.style.width = `${width}px`;
  container.style.height = `${height}px`;

  const svg = createSvgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": "Combined player proposal connections"
  });

  const defs = createSvgElement("defs");
  players.forEach(player =>
    appendSvgArrowMarker(defs, `player-edge-${player.playerIndex}`, player.color)
  );
  svg.append(defs);

  if (!connections.length) {
    const empty = createSvgElement("text", {
      x: width / 2,
      y: height / 2,
      "text-anchor": "middle",
      class: "mp-comparison-empty-text"
    });
    empty.textContent = "No player connections submitted yet";
    svg.append(empty);
    container.append(svg);
    return {svg: container, layout: {width, height}};
  }

  let offsetY = 180;

  eventGroups.forEach((group, groupIndex) => {
    const groupHeight = groupHeights[groupIndex];
    const eventX = 280;
    const eventY = offsetY + groupHeight / 2;
    const targetX = 920;

    group.connections.forEach((connection, index) => {
      const targetY = offsetY + 90 + index * 155;
      const sourceY = eventY + (targetY - eventY) * 0.15;

      const path = createSvgElement("path", {
        d: `M 420 ${sourceY} C 590 ${sourceY}, 610 ${targetY}, 780 ${targetY}`,
        class: "mp-unified-player-edge",
        "marker-end": `url(#player-edge-${connection.player.playerIndex})`,
        style: `stroke:${connection.player.color}`
      });

      const pathTitle = createSvgElement("title");
      pathTitle.textContent = `${connection.player.alternative.label}: ${connection.label}`;
      path.append(pathTitle);
      svg.append(path);

      const label = createSvgElement("text", {
        x: 605,
        y: (sourceY + targetY) / 2 - 15,
        "text-anchor": "middle",
        class: "mp-unified-player-edge-label",
        style: `fill:${connection.player.color}`
      });
      label.textContent = connection.label;
      svg.append(label);

      appendUnifiedPlayerNode(
        svg,
        connection.target,
        targetX,
        targetY,
        graphConnectionNodeRole(connection)
      );
    });

    if (group.event) {
      const card = createGraphLensEventCard(group.event, group.source);
      card.style.left = `${eventX - 140}px`;
      card.style.top = `${eventY - 170}px`;
      container.append(card);
    } else {
      appendUnifiedPlayerNode(svg, group.source, eventX, eventY);
    }

    offsetY += groupHeight;
  });

  container.prepend(svg);
  return {svg: container, layout: {width, height}};
}

  function findGraphConnectionEvent(connection) {
    const eventId = String(connection.eventId || "").trim();
    if (!eventId) return null;

    const puzzle = connection.player?.alternative?.proposal?.metadata?.puzzle;
    return (puzzle?.events || []).find(event =>
      String(event.id || "") === eventId
    ) || null;
  }

function appendGraphEventNode(svg, fallbackLabel, event, x, y) {
  if (!event) {
    appendUnifiedPlayerNode(svg, fallbackLabel, x, y);
    return;
  }

  const scene = sceneForSubmittedEvent(event);
  const imageSrc = scene?.image_url || scene?.image_data_url || "";
  const sentence = event.source_text || event.description || "";
  const width = 280;
  const height = 250;

  const group = createSvgElement("g", {
    class: "mp-unified-player-node mp-graph-event-node",
    transform: `translate(${x} ${y})`
  });

  group.append(createSvgElement("rect", {
    x: -width / 2, y: -height / 2, width, height, rx: 12
  }));

  if (imageSrc) {
    group.append(createSvgElement("image", {
      x: -width / 2 + 10,
      y: -height / 2 + 10,
      width: width - 20,
      height: 125,
      href: imageSrc,
      preserveAspectRatio: "xMidYMid slice"
    }));
  }

  const caption = createSvgElement("text", {
    x: 0, y: 25, "text-anchor": "middle",
    class: "mp-graph-event-caption"
  });
  caption.textContent = sentence.length > 43
    ? `${sentence.slice(0, 40)}...`
    : sentence;

  const role = createSvgElement("text", {
    x: -width / 2 + 15, y: 65,
    class: "mp-unified-player-node-type"
  });
  role.textContent = "ACTION";

  const title = createSvgElement("text", {
    x: -width / 2 + 15, y: 95,
    class: "mp-unified-player-node-title"
  });
  title.textContent = event.trigger || fallbackLabel;

  group.append(caption, role, title);
  svg.append(group);
}

  function graphConnectionNodeRole(connection) {
    const event = findGraphConnectionEvent(connection);
    const targetId = String(connection.target || "");
    const puzzle = connection.player?.alternative?.proposal?.metadata?.puzzle;
    const eventData = puzzle?.events?.find(item => item.id === event?.id);

    const slot = eventData?.slots?.find(item =>
      item.placedArgumentId === targetId ||
      item.placedValue === nodeLabel(targetId) ||
      item.placedArgumentId === connection.targetId
    );

    return String(
      slot?.placedRole ||
      slot?.role ||
      slot?.label ||
      connection.targetRole ||
      connection.role ||
      ""
    ).trim();
  }

  function appendUnifiedPlayerNode(svg, nodeId, x, y, roleLabel = "") {
    const event = comparisonEventForNode(nodeId);
    if (event) {
      appendGraphEventNode(svg, nodeId, event, x, y);
      return;
    }
    const width = 240;
    const height = 110;
    const group = createSvgElement("g", {
      class: "mp-unified-player-node mp-graph-target-node",
      transform: `translate(${x} ${y})`
    });
    group.append(createSvgElement("rect", {
      x: -width / 2, y: -height / 2, width, height, rx: 10
    }));
    const role = createSvgElement("text", {
      x: -width / 2 + 16, y: -18,
      class: "mp-unified-player-node-type"
    });
    role.textContent = String(roleLabel || "").toUpperCase();
    const title = createSvgElement("text", {
      x: -width / 2 + 16, y: 12,
      class: "mp-unified-player-node-title"
    });
    title.textContent = nodeLabel(nodeId);
    group.append(role, title);
    svg.append(group);
  }

  function createCombinedComparisonSvg(left, right, analysis) {
    const layout = analysis.layout;
    const svg = createSvgElement("svg", {
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: "img",
      "aria-label": `${left.label} and ${right.label} combined graph`,
    });
    const markerBase = `comparison-combined-${String(left.id)}-${String(right.id)}`.replace(/[^a-zA-Z0-9_-]/g, "-");
    const colors = {
      left: comparisonAlternativeColor(left),
      right: comparisonAlternativeColor(right),
    };
    const defs = createSvgElement("defs");
    appendSvgArrowMarker(defs, `${markerBase}-left`, colors.left);
    appendSvgArrowMarker(defs, `${markerBase}-right`, colors.right);
    svg.append(defs);

    const entries = [
      ...analysis.left.edges.map((item) => ({ ...item, owner: "left" })),
      ...analysis.right.edges.map((item) => ({ ...item, owner: "right" })),
    ];
    const edgeGroups = new Map();
    entries.forEach((entry) => {
      const key = comparisonEdgeKey(entry.edge);
      if (!edgeGroups.has(key)) edgeGroups.set(key, []);
      edgeGroups.get(key).push(entry);
    });

    const edgeLayer = createSvgElement("g", { class: "mp-comparison-edge-layer" });
    edgeGroups.forEach((group) => {
      group.forEach((entry, laneIndex) => {
        const source = layout.positions.get(entry.edge.source);
        const target = layout.positions.get(entry.edge.target);
        if (!source || !target) return;
        const visualClass = comparisonVisualClass(entry.status);
        const edgeGeometry = comparisonEdgeGeometry(source, target, layout, laneIndex, group.length);
        const path = createSvgElement("path", {
          class: `mp-comparison-edge ${visualClass} ${entry.status}`,
          d: edgeGeometry.path,
          "marker-end": `url(#${markerBase}-${entry.owner})`,
          style: `stroke: ${colors[entry.owner]};`,
        });
        edgeLayer.append(path);

        const label = createSvgElement("text", {
          class: `mp-comparison-edge-label ${visualClass}`,
          x: edgeGeometry.label.x,
          y: edgeGeometry.label.y + (laneIndex - (group.length - 1) / 2) * 12,
        });
        label.textContent = entry.edge.label;
        edgeLayer.append(label);
      });
    });
    svg.append(edgeLayer);

    const nodeLayer = createSvgElement("g", { class: "mp-comparison-node-layer" });
    const leftNodeIds = new Set(analysis.left.edges.flatMap((item) => [item.edge.source, item.edge.target]));
    const rightNodeIds = new Set(analysis.right.edges.flatMap((item) => [item.edge.source, item.edge.target]));
    layout.nodeIds.forEach((nodeId) => {
      const position = layout.positions.get(nodeId);
      if (!position) return;
      const node = (state.game?.nodes || []).find((candidate) => candidate.id === nodeId);
      const status = leftNodeIds.has(nodeId) && rightNodeIds.has(nodeId) ? "same" : "unique";
      const group = createSvgElement("g", {
        class: `mp-comparison-node ${status}`,
        transform: `translate(${position.x} ${position.y})`,
      });
      group.append(createSvgElement("rect", {
        x: -layout.nodeWidth / 2,
        y: -layout.nodeHeight / 2,
        width: layout.nodeWidth,
        height: layout.nodeHeight,
        rx: 8,
      }));

      const event = comparisonEventForNode(nodeId);
      const scene = event ? sceneForSubmittedEvent(event) : null;
      const imageSrc = event && (nodeId === event.id || node?.type === "action")
        ? scene?.image_data_url || scene?.image_url || ""
        : "";
      if (imageSrc) {
        group.append(createSvgElement("image", {
          class: "mp-comparison-node-image",
          x: -layout.nodeWidth / 2 + 8,
          y: -layout.nodeHeight / 2 + 8,
          width: layout.nodeWidth - 16,
          height: 58,
          href: imageSrc,
          preserveAspectRatio: "xMidYMid slice",
        }));
      }
      appendSvgLabel(group, nodeLabel(nodeId), 0, imageSrc ? 42 : -5, {
        className: "mp-comparison-node-label",
        maxChars: 14,
        maxLines: 2,
      });
      const type = createSvgElement("text", {
        class: "mp-comparison-node-type",
        x: 0,
        y: imageSrc ? 57 : 20,
        "text-anchor": "middle",
      });
      type.textContent = node?.type || "node";
      group.append(type);
      nodeLayer.append(group);
    });
    svg.append(nodeLayer);
    return svg;
  }

  function createPredictionLens(left, right, analysis) {
    const candidates = comparisonScenarioNodeIds(analysis);
    syncComparisonScenarioNode(candidates);
    const scenarioNodeId = state.comparisonScenarioNodeId || candidates[0]?.id || "";
    const predictions = compareAlternativePredictions(left, right, scenarioNodeId);

    const lens = document.createElement("div");
    lens.className = "mp-prediction-lens";
    lens.append(
      createPredictionControls(candidates, scenarioNodeId),
      createPredictionSide("left", left, predictions.left),
      createPredictionSide("right", right, predictions.right),
    );
    return lens;
  }

  function syncComparisonScenarioNode(candidates) {
    if (candidates.some((candidate) => candidate.id === state.comparisonScenarioNodeId)) return;
    state.comparisonScenarioNodeId = candidates[0]?.id || "";
  }

  function createPredictionControls(candidates, selectedId) {
    const controls = document.createElement("div");
    controls.className = "mp-prediction-controls";
    const label = document.createElement("label");
    label.className = "mp-comparison-base-select";
    const span = document.createElement("span");
    span.textContent = "Scenario";
    const select = document.createElement("select");
    select.value = selectedId;
    select.innerHTML = candidates.map((node) => `
      <option value="${escapeHtml(node.id)}" ${node.id === selectedId ? "selected" : ""}>
        If ${escapeHtml(node.label)} changes
      </option>
    `).join("");
    select.addEventListener("change", () => {
      state.comparisonScenarioNodeId = select.value;
      renderComparisonView(state.game?.proposals || []);
    });
    label.append(span, select);
    controls.append(label);
    return controls;
  }

  function createPredictionSide(side, alternative, predictions) {
    const article = document.createElement("article");
    article.className = `mp-lens-side mp-prediction-side ${side}`;
    article.innerHTML = `
      <div class="mp-comparison-side-heading">
        <div>
          <strong>${escapeHtml(alternative.label)}</strong>
          <span>${escapeHtml(`${predictions.length} prediction${predictions.length === 1 ? "" : "s"}`)}</span>
        </div>
      </div>
    `;
    const list = document.createElement("div");
    list.className = "mp-prediction-list";
    if (!predictions.length) {
      list.append(createLensEmptyState("No directed predictions start from this node."));
    } else {
      predictions.forEach((prediction) => {
        const row = document.createElement("div");
        row.className = `mp-prediction-row ${comparisonVisualClass(prediction.status)}`;
        row.innerHTML = `
          <span>${escapeHtml(prediction.text)}</span>
          <small>${escapeHtml(prediction.status === "same" ? "Shared prediction" : "Only here")}</small>
        `;
        list.append(row);
      });
    }
    article.append(list);
    return article;
  }

  function createContextLens(left, right) {
    const analysis = analyzeContextAlternatives(left, right);
    const lens = document.createElement("div");
    lens.className = "mp-context-lens";
    const graphLens = document.createElement("div");
    graphLens.className = "mp-graphical-lens";
    graphLens.append(
      createComparisonSide("left", { ...left, meta: `${left.meta} · with context` }, analysis.left, analysis.layout),
      createComparisonSide("right", { ...right, meta: `${right.meta} · with context` }, analysis.right, analysis.layout),
    );
    lens.append(graphLens);
    return lens;
  }

  function createLensEmptyState(text) {
    const empty = document.createElement("p");
    empty.className = "mp-lens-empty";
    empty.textContent = text;
    return empty;
  }

  function comparisonStat(label, value) {
    return `<span class="mp-comparison-stat"><strong>${escapeHtml(value)}</strong>${escapeHtml(label)}</span>`;
  }

  function comparisonGraphLayout(nodeIds) {
    const width = 1040;
    const nodeWidth = 184;
    const nodeHeight = 128;
    const top = 100;
    const rowHeight = 238;
    const eventRows = new Map();
    const eventIds = [...new Set(nodeIds.map(discussionEventIdForNode))];
    eventIds.forEach((eventId, index) => eventRows.set(eventId, index));
    const positions = new Map();
    nodeIds.forEach((nodeId, index) => {
      const node = (state.game?.nodes || []).find((candidate) => candidate.id === nodeId);
      const eventId = discussionEventIdForNode(nodeId);
      const role = nodeId === eventId ? "action" : String(node?.type || "").toLowerCase();
      const row = eventRows.has(eventId) ? eventRows.get(eventId) : Math.floor(index / 3);
      const lane = {
        agent: { x: 150, y: -54 },
        patient: { x: 150, y: 54 },
        location: { x: 890, y: -54 },
        time: { x: 890, y: 54 },
        action: { x: 520, y: 0 },
      }[role] || { x: 520, y: (index % 2 ? 54 : -54) };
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

  function createComparisonSide(side, alternative, sideAnalysis, layout) {
    const article = document.createElement("article");
    article.className = `mp-comparison-side ${side}`;

    const heading = document.createElement("div");
    heading.className = "mp-comparison-side-heading";
    heading.innerHTML = `
      <div>
        <strong>${escapeHtml(alternative.label)}</strong>
        <span>${escapeHtml(alternative.meta)}</span>
      </div>
    `;

    const graphWrapper = document.createElement("div");
    graphWrapper.className = "mp-comparison-graph";
    graphWrapper.append(createComparisonSvg(alternative, sideAnalysis, layout, side));

    const changedEdges = sideAnalysis.edges.filter((analysis) => !["same", "context"].includes(analysis.status));
    const diffList = document.createElement("div");
    diffList.className = "mp-comparison-edge-list";
    if (changedEdges.length) {
      changedEdges.slice(0, 6).forEach((analysis) => {
        const row = document.createElement("div");
        const visualClass = comparisonVisualClass(analysis.status);
        row.className = `mp-comparison-edge-row ${visualClass}`;
        row.innerHTML = `
          <i></i>
          <span>${escapeHtml(edgeLabel(analysis.edge))}</span>
          <small>${escapeHtml(comparisonStatusLabel(analysis.status))}</small>
        `;
        diffList.append(row);
      });
      if (changedEdges.length > 6) {
        const more = document.createElement("p");
        more.textContent = `${changedEdges.length - 6} more edge difference${changedEdges.length - 6 === 1 ? "" : "s"}.`;
        diffList.append(more);
      }
    } else {
      const empty = document.createElement("p");
      empty.textContent = "No edge differences on this side.";
      diffList.append(empty);
    }

    article.append(heading, graphWrapper, diffList);
    return article;
  }

  function createComparisonSvg(alternative, sideAnalysis, layout, side) {
    const svg = createSvgElement("svg", {
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: "img",
      "aria-label": `${alternative.label} graph fragment`,
    });
    const markerBase = `comparison-${side}-${String(alternative.id).replace(/[^a-zA-Z0-9_-]/g, "-")}`;
    const arrowColor = comparisonAlternativeColor(alternative);
    const defs = createSvgElement("defs");
    appendSvgArrowMarker(defs, `${markerBase}-player`, arrowColor);
    svg.append(defs);

    if (!layout.nodeIds.length) {
      const empty = createSvgElement("text", {
        class: "mp-comparison-empty-text",
        x: layout.width / 2,
        y: layout.height / 2,
        "text-anchor": "middle",
      });
      empty.textContent = "No graph edges";
      svg.append(empty);
      return svg;
    }

    const edgeLayer = createSvgElement("g", { class: "mp-comparison-edge-layer" });
    sideAnalysis.edges.forEach((analysis) => {
      const source = layout.positions.get(analysis.edge.source);
      const target = layout.positions.get(analysis.edge.target);
      if (!source || !target) return;
      const visualClass = comparisonVisualClass(analysis.status);
      const edgeGeometry = comparisonEdgeGeometry(source, target, layout);
      const path = createSvgElement("path", {
        class: `mp-comparison-edge ${visualClass} ${analysis.status}`,
        d: edgeGeometry.path,
        "marker-end": `url(#${markerBase}-player)`,
        style: `stroke: ${arrowColor};`,
      });
      edgeLayer.append(path);

      const label = createSvgElement("text", {
        class: `mp-comparison-edge-label ${visualClass}`,
        x: edgeGeometry.label.x,
        y: edgeGeometry.label.y,
      });
      label.textContent = analysis.edge.label;
      edgeLayer.append(label);
    });
    svg.append(edgeLayer);

    const nodeLayer = createSvgElement("g", { class: "mp-comparison-node-layer" });
    layout.nodeIds.forEach((nodeId) => {
      const position = layout.positions.get(nodeId);
      if (!position) return;
      const status = sideAnalysis.nodeStatuses.get(nodeId) || "ghost";
      const node = (state.game?.nodes || []).find((candidate) => candidate.id === nodeId);
      const group = createSvgElement("g", {
        class: `mp-comparison-node ${status}`,
        transform: `translate(${position.x} ${position.y})`,
      });
      group.append(createSvgElement("rect", {
        x: -layout.nodeWidth / 2,
        y: -layout.nodeHeight / 2,
        width: layout.nodeWidth,
        height: layout.nodeHeight,
        rx: 8,
      }));
      const event = comparisonEventForNode(nodeId);
      const scene = event ? sceneForSubmittedEvent(event) : null;
      const imageSrc = event && (nodeId === event.id || node?.type === "action")
        ? scene?.image_data_url || scene?.image_url || ""
        : "";
      if (imageSrc) {
        group.append(createSvgElement("image", {
          class: "mp-comparison-node-image",
          x: -layout.nodeWidth / 2 + 8,
          y: -layout.nodeHeight / 2 + 8,
          width: layout.nodeWidth - 16,
          height: 58,
          href: imageSrc,
          preserveAspectRatio: "xMidYMid slice",
        }));
      }
      appendSvgLabel(group, nodeLabel(nodeId), 0, imageSrc ? 42 : -5, {
        className: "mp-comparison-node-label",
        maxChars: 14,
        maxLines: 2,
      });
      const type = createSvgElement("text", {
        class: "mp-comparison-node-type",
        x: 0,
        y: imageSrc ? 57 : 20,
        "text-anchor": "middle",
      });
      type.textContent = status === "ghost" ? "absent" : node?.type || "node";
      group.append(type);
      nodeLayer.append(group);
    });
    svg.append(nodeLayer);
    return svg;
  }

  function comparisonEventForNode(nodeId) {
    const eventId = discussionEventIdForNode(nodeId);
    return (state.game?.puzzleData?.events || []).find((event) => event.id === eventId) || null;
  }

  function comparisonAlternativeColor(alternative) {
    if (alternative?.type !== "proposal") return "#617189";
    return playerColor(alternative.proposal?.playerId || alternative.proposalId || alternative.id);
  }

  function comparisonEdgeGeometry(source, target, layout, laneIndex = 0, laneCount = 1) {
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const length = Math.hypot(dx, dy) || 1;
    const sourceGap = layout.nodeWidth / 2 + 8;
    const targetGap = layout.nodeWidth / 2 + 10;
    const normalX = -dy / length;
    const normalY = dx / length;
    const laneOffset = (laneIndex - (laneCount - 1) / 2) * 24;
    const start = {
      x: source.x + (dx / length) * sourceGap + normalX * laneOffset,
      y: source.y + (dy / length) * (layout.nodeHeight / 2 + 6) + normalY * laneOffset,
    };
    const end = {
      x: target.x - (dx / length) * targetGap + normalX * laneOffset,
      y: target.y - (dy / length) * (layout.nodeHeight / 2 + 8) + normalY * laneOffset,
    };
    const curveOffset = Math.min(50, Math.abs(dx) * 0.12 + (Math.abs(dy) < 20 ? 30 : 12)) + Math.abs(laneOffset) * 0.3;
    return {
      path: `M ${start.x} ${start.y} C ${start.x + dx * 0.34} ${start.y - curveOffset}, ${end.x - dx * 0.34} ${end.y - curveOffset}, ${end.x} ${end.y}`,
      label: {
        x: (start.x + end.x) / 2,
        y: (start.y + end.y) / 2 - curveOffset * 0.5 - 5,
      },
    };
  }

  return {
    createComparisonLegend,
    createPlayerGraphNode,
    createPlayerLegend,
    createGraphicalLens,
    createEventLens,
    createEventConnectionsGraph,
    createEventConnectionsSvg,
    createPlayerProposalGraph,
    createGraphLensEventCard,
    createGraphZoomViewport,
    createPlayerConnectionsSvg,
    findGraphConnectionEvent,
    appendGraphEventNode,
    graphConnectionNodeRole,
    appendUnifiedPlayerNode,
    createCombinedComparisonSvg,
    createPredictionLens,
    syncComparisonScenarioNode,
    createPredictionControls,
    createPredictionSide,
    createContextLens,
    createLensEmptyState,
    comparisonStat,
    comparisonGraphLayout,
    createComparisonSide,
    createComparisonSvg,
    comparisonEventForNode,
    comparisonAlternativeColor,
    comparisonEdgeGeometry,
  };
}
