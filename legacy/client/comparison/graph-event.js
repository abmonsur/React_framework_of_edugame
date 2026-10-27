import { createFitZoom, setUserZoom, actualZoom, bindZoomWheel } from "../graphs/zoom.js";

// Active Graph/Event comparison presentation.
export function createGraphEventComparison({
  appendSvgArrowMarker,
  comparisonEdges,
  createSvgElement,
  discussionEventIdForNode,
  escapeHtml,
  nodeLabel,
  playerColor,
  renderComparisonView,
  sceneForSubmittedEvent,
  state,
}) {
  let selectedComparisonEventId = "";
  const zoomModels = new Map();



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

  const key = `${state.game?.id}:${state.activeComparisonLens || ""}:${selectedComparisonEventId}`;
  if (!zoomModels.has(key)) zoomModels.set(key, createFitZoom());
  const zoom = zoomModels.get(key);
  let scale = actualZoom(zoom);

  const zoomOut = document.createElement("button");
  zoomOut.type = "button";
  zoomOut.className = "mp-graph-zoom-button";
  zoomOut.textContent = "−";
  zoomOut.title = "Zoom out";

  const slider = document.createElement("input");
  slider.type = "range";
  slider.className = "mp-graph-zoom-slider";
  slider.min = "0";
  slider.max = "100";
  slider.step = "10";
  slider.value = "0";
  slider.setAttribute("aria-label", "Graph zoom");

  const zoomIn = document.createElement("button");
  zoomIn.type = "button";
  zoomIn.className = "mp-graph-zoom-button";
  zoomIn.textContent = "+";
  zoomIn.title = "Zoom in";

  const zoomLabel = document.createElement("span");
  zoomLabel.className = "mp-graph-zoom-label";

  function updateZoom(nextScale) {
    setUserZoom(zoom, nextScale);
    scale = actualZoom(zoom);
    wrapper.dataset.fitScale = String(zoom.fitScale);
    wrapper.dataset.maxScale = String(zoom.maxScale);
    wrapper.dataset.userZoom = String(zoom.userZoom);
    zoomOut.disabled = zoom.userZoom <= 0;
    zoomIn.disabled = zoom.userZoom >= 1;

    stage.style.width = `${layout.width * scale}px`;
    stage.style.height = `${layout.height * scale}px`;
    content.style.transform = `scale(${scale})`;

    slider.value = String(Math.round(zoom.userZoom * 100));
    zoomLabel.textContent = `${Math.round(zoom.userZoom * 100)}%`;
  }

  zoomOut.addEventListener("click", () => updateZoom(zoom.userZoom - 0.1));
  zoomIn.addEventListener("click", () => updateZoom(zoom.userZoom + 0.1));
  slider.addEventListener("input", () => updateZoom(Number(slider.value) / 100));

  bindZoomWheel(viewport, () => zoom, (value, options) => {
    const rect = viewport.getBoundingClientRect();
    const x = options.clientX - rect.left - viewport.clientLeft;
    const y = options.clientY - rect.top - viewport.clientTop;
    const graphX = (viewport.scrollLeft + x) / scale;
    const graphY = (viewport.scrollTop + y) / scale;
    updateZoom(value);
    viewport.scrollLeft = graphX * scale - x;
    viewport.scrollTop = graphY * scale - y;
  });

  toolbar.append(zoomOut, slider, zoomIn, zoomLabel);
  stage.append(content);
  viewport.append(stage);
  wrapper.append(toolbar, viewport);

  viewport.addEventListener("scroll", () => {
    if (wrapper.isConnected) zoom.scroll = { left: viewport.scrollLeft, top: viewport.scrollTop };
  });
  updateZoom(zoom.userZoom);
  requestAnimationFrame(() => {
    if (!zoom.fitted && viewport.clientWidth && viewport.clientHeight) {
      zoom.fitScale = Math.max(0.01, Math.min(1, viewport.clientWidth / layout.width, viewport.clientHeight / layout.height));
      zoom.fitted = true;
      setUserZoom(zoom, 0);
      updateZoom(0);
    }
    viewport.scrollLeft = zoom.scroll?.left ?? Math.max(0, (viewport.scrollWidth - viewport.clientWidth) / 2);
    viewport.scrollTop = zoom.scroll?.top ?? 0;
  });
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



  function comparisonEventForNode(nodeId) {
    const eventId = discussionEventIdForNode(nodeId);
    return (state.game?.puzzleData?.events || []).find((event) => event.id === eventId) || null;
  }

  function comparisonAlternativeColor(alternative) {
    if (alternative?.type !== "proposal") return "#617189";
    return playerColor(alternative.proposal?.playerId || alternative.proposalId || alternative.id);
  }


  return {
    createPlayerLegend,
    createGraphicalLens,
    createEventLens,
    createEventConnectionsGraph,
    createGraphLensEventCard,
    createGraphZoomViewport,
    createPlayerConnectionsSvg,
    findGraphConnectionEvent,
    appendGraphEventNode,
    graphConnectionNodeRole,
    appendUnifiedPlayerNode,
    createLensEmptyState,
    comparisonStat,
    comparisonGraphLayout,
    comparisonEventForNode,
    comparisonAlternativeColor,
  };
}
