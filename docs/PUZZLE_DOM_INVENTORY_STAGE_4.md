# Puzzle DOM inventory before Stage 4

This is the pre-change source inventory at `6c37388cf680879e923e43f11371767d616eb7d4` (Stage 3 working tree). Line numbers below refer to that snapshot, not the updated files. The original functional reference is `refactor/modular-structure` at `94dd468a697310409ad7f6375488701f85b80973`.

Every matching DOM access below was inspected for the native-private-board boundary. Read-only geometry and viewport work remain behind the adapter; native content is never passed to legacy placement/rendering handlers. Broader source/function ownership is explained in `FRONTEND_STAGE_4.md`.

## `app.js`

```text
166: els.demoButton.addEventListener("click", () => renderGame(demoGame));
```

## `client/puzzle/controller.js`

```text
37: if (els.timerClock) {
38: els.timerClock.textContent = formatElapsedTime(state.elapsedSeconds);
73: els.newPuzzleButton.textContent = "New Puzzle";
74: els.newPuzzleButton.hidden = !state.puzzleRenderOptions.interactionEnabled;
75: els.checkPuzzleButton.hidden = !state.puzzleRenderOptions.interactionEnabled;
76: els.puzzleModeTitle.textContent = state.puzzleRenderOptions.solutionMode
79: els.puzzleBoardTitle.textContent = state.puzzleRenderOptions.solutionMode
82: els.storyboard.closest(".storyboard-panel").hidden = state.puzzleRenderOptions.eventGridMode;
109: els.checkPuzzleButton.disabled = true;
110: els.newPuzzleButton.disabled = true;
112: const slots = els.puzzleBoard.querySelectorAll(".dropzone");
113: slots.forEach((slot) => slot.classList.remove("correct", "incorrect"));
126: const edgeScore = edgeScoresById.get(slot.dataset.acceptArgumentId);
128: slot.classList.toggle("correct", correct);
129: slot.classList.toggle("incorrect", !correct);
142: els.newPuzzleButton.textContent = "Reset Puzzle";
144: els.checkPuzzleButton.disabled = false;
145: els.newPuzzleButton.disabled = false;
160: els.newPuzzleButton.textContent = "New Puzzle";
165: document.body.classList.toggle("setup-collapsed", collapsed);
166: els.setupPanel.hidden = collapsed;
167: els.toggleSetupButton.textContent = collapsed ? "Single-player upload" : "Hide upload";
168: els.toggleSetupButton.setAttribute("aria-expanded", String(!collapsed));
173: document.body.classList.toggle("options-collapsed", collapsed);
174: els.optionsPanel.hidden = collapsed;
175: els.toggleOptionsButton.textContent = collapsed ? "Show options" : "Hide options";
176: els.toggleOptionsButton.setAttribute("aria-expanded", String(!collapsed));
185: panel: els.puzzleEventPanel,
186: content: els.puzzleEventColumn,
187: button: els.togglePuzzleEventsButton,
195: panel: els.puzzleArgumentPanel,
196: content: els.puzzleArgumentColumn,
197: button: els.togglePuzzleArgumentsButton,
207: els.puzzleLayout?.classList.toggle(config.layoutClass, collapsed);
208: config.panel?.classList.toggle("is-collapsed", collapsed);
210: config.content.hidden = collapsed;
211: config.content.setAttribute("aria-hidden", String(collapsed));
215: config.button?.setAttribute("aria-expanded", String(!collapsed));
216: config.button?.setAttribute("aria-label", `${action} ${config.label} panel`);
219: const icon = config.button?.querySelector(".puzzle-panel-toggle-icon");
220: if (icon) icon.textContent = collapsed ? config.collapsedIcon : config.expandedIcon;
226: els.toggleStoryboardButton.addEventListener("click", () => {
227: els.storyboard.classList.toggle("hidden");
228: els.toggleStoryboardButton.textContent = els.storyboard.classList.contains("hidden") ? "Show images" : "Hide images";
230: els.toggleSetupButton.addEventListener("click", () => {
231: setSetupCollapsed(!document.body.classList.contains("setup-collapsed"));
233: els.hideSetupPanelButton.addEventListener("click", () => setSetupCollapsed(true));
234: els.toggleOptionsButton.addEventListener("click", () => {
235: setOptionsCollapsed(!document.body.classList.contains("options-collapsed"));
237: els.hideOptionsPanelButton.addEventListener("click", () => setOptionsCollapsed(true));
238: els.togglePuzzleEventsButton.addEventListener("click", () => {
239: setPuzzleSidePanelCollapsed("events", !state.puzzlePanels.eventsCollapsed);
241: els.togglePuzzleArgumentsButton.addEventListener("click", () => {
242: setPuzzleSidePanelCollapsed("arguments", !state.puzzlePanels.argumentsCollapsed);
244: els.checkPuzzleButton.addEventListener("click", checkPuzzle);
245: els.newPuzzleButton.addEventListener("click", resetPuzzleBoard);
249: document.querySelectorAll(".mode-tab").forEach((button) => {
250: button.addEventListener("click", () => {
251: document.querySelectorAll(".mode-tab").forEach((tab) => tab.classList.remove("active"));
252: document.querySelectorAll(".mode-view").forEach((view) => view.classList.remove("active"));
253: button.classList.add("active");
254: document.querySelector(`#${button.dataset.mode}Mode`).classList.add("active");
```

## `client/puzzle/renderer.js`

```text
53: els.storyTitle.textContent = state.puzzleRenderOptions.eventGridMode ? "Read the Story" : state.game.title || "Story";
54: els.storyTitle.closest(".mode-view").classList.toggle("initial-proposal-presentation", state.puzzleRenderOptions.eventGridMode);
56: els.storyText.innerHTML = story
75: els.storyboard.innerHTML = "";
77: const card = document.createElement("article");
79: card.innerHTML = `
88: const art = card.querySelector(".storyboard-art");
90: const img = document.createElement("img");
93: art.append(img);
95: const placeholder = document.createElement("span");
96: placeholder.textContent = scene.title;
97: art.append(placeholder);
99: els.storyboard.append(card);
107: els.puzzleBoard.innerHTML = "";
108: els.puzzleBoard.className = state.puzzleRenderOptions.solutionMode
111: els.puzzleBoard.classList.toggle("puzzle-board-readonly", !puzzleIsInteractive());
112: els.puzzleLayout?.classList.toggle("puzzle-readonly", !puzzleIsInteractive());
113: els.puzzleBoardViewport?.classList.toggle("puzzle-board-readonly", !puzzleIsInteractive());
114: els.puzzleBoard.classList.toggle("initial-proposal-grid", state.puzzleRenderOptions.eventGridMode);
115: els.puzzleLayout?.classList.toggle("initial-proposal-grid", state.puzzleRenderOptions.eventGridMode);
137: els.puzzleBoard.append(createStoryGraphEdges(args));
139: const clusterGrid = document.createElement("div");
142: clusterGrid.style.setProperty("--event-grid-rows", Math.max(1, events.length));
143: const feedback = document.createElement("div");
145: feedback.setAttribute("role", "status");
146: els.puzzleBoard.append(feedback);
148: const cell = document.createElement("div");
150: clusterGrid.append(cell);
153: const pieceLayer = document.createElement("div");
158: clusterGrid.append(createStoryEventCluster(event, els.puzzleBoard));
162: els.puzzleBoard.append(clusterGrid, pieceLayer);
166: els.optionsList.innerHTML = "";
170: if (els.puzzleEventColumn) {
171: els.puzzleEventColumn.innerHTML = "";
173: els.puzzleEventColumn.append(createPuzzleEventColumnCard(event));
177: if (els.puzzleArgumentColumn) {
178: els.puzzleArgumentColumn.innerHTML = "";
181: els.puzzleArgumentColumn.append(createArgumentPiece(arg));
189: const card = document.createElement("article");
191: card.dataset.eventId = event.id;
193: card.tabIndex = puzzleIsInteractive() ? 0 : -1;
194: card.setAttribute("aria-disabled", String(!puzzleIsInteractive()));
195: card.setAttribute("role", "button");
196: card.setAttribute("aria-label", `Place event ${event.trigger || "Not specified"} on the puzzle board`);
199: const art = document.createElement("div");
202: const img = document.createElement("img");
205: art.append(img);
207: const placeholder = document.createElement("span");
208: placeholder.textContent = scene?.title || `Scene ${event.scene_index + 1}`;
209: art.append(placeholder);
212: const body = document.createElement("div");
214: body.innerHTML = `
219: card.append(art, body);
225: const card = document.createElement("article");
227: card.dataset.order = event.order;
229: const art = document.createElement("div");
232: const img = document.createElement("img");
235: art.append(img);
237: const placeholder = document.createElement("span");
238: placeholder.textContent = scene?.title || `Scene ${event.scene_index + 1}`;
239: art.append(placeholder);
242: const body = document.createElement("div");
244: body.innerHTML = `
249: const revealButton = document.createElement("button");
252: revealButton.textContent = "Show event";
254: const description = document.createElement("h3");
256: description.textContent = event.source_text || event.description;
258: revealButton.addEventListener("click", () => {
259: description.classList.toggle("hidden");
260: revealButton.textContent = description.classList.contains("hidden") ? "Show event" : "Hide event";
263: body.append(revealButton, description);
266: body.append(createArgumentGraph(event, hideMissing));
268: card.append(art, body);
276: const cluster = document.createElement("div");
278: cluster.dataset.eventId = event.id;
280: const header = document.createElement("div");
283: header.textContent = `Event ${number} — ${event.trigger}`;
284: header.title = header.textContent;
285: cluster.setAttribute("role", "group");
286: cluster.setAttribute("aria-label", header.textContent);
287: cluster.append(header);
290: const sceneArt = document.createElement("div");
293: const img = document.createElement("img");
296: sceneArt.append(img);
298: const placeholder = document.createElement("span");
299: placeholder.textContent = scene?.title || `Scene ${event.scene_index + 1}`;
300: sceneArt.append(placeholder);
303: const actionNode = document.createElement("div");
307: actionNode.innerHTML = `
313: cluster.append(actionNode);
318: const branch = document.createElement("div");
321: const edgeLabel = document.createElement("span");
323: edgeLabel.dataset.edgeId = arg.id;
324: edgeLabel.dataset.eventId = event.id;
325: edgeLabel.textContent = relationLabel(arg.role);
327: edgeLabel.tabIndex = 0;
328: edgeLabel.setAttribute("role", "button");
329: edgeLabel.setAttribute("aria-label", `Drag ${arg.label} relation to a puzzle piece`);
332: const disconnectButton = document.createElement("button");
335: disconnectButton.hidden = true;
336: disconnectButton.dataset.argumentId = arg.id;
337: disconnectButton.dataset.eventId = event.id;
338: disconnectButton.setAttribute("aria-label", `Disconnect ${arg.label}`);
339: disconnectButton.addEventListener("click", () => {
341: const slot = node.querySelector(".dropzone");
349: const node = document.createElement("div");
353: node.dataset.argumentId = arg.id;
355: node.classList.add("argument-target-unlabelled");
357: node.append(solutionMode ? createArgumentNodeContent(arg, false) : createStoryDropzone(arg));
359: branch.append(node);
360: cluster.append(branch);
361: graph.append(edgeLabel);
362: if (interactive || state.puzzleRenderOptions.eventGridMode) graph.append(disconnectButton);
369: const graph = document.createElement("div");
371: graph.append(createArgumentGraphEdges());
373: const actionNode = document.createElement("div");
375: actionNode.innerHTML = `
379: graph.append(actionNode);
381: const pieceLayer = document.createElement("div");
388: const branch = document.createElement("div");
391: const edgeLabel = document.createElement("span");
393: edgeLabel.dataset.edgeRole = arg.role;
394: edgeLabel.textContent = relationLabel(arg.role);
396: const node = document.createElement("div");
399: node.classList.add("argument-target-node");
401: node.append(createArgumentNodeContent(arg, hideMissing));
403: branch.append(node);
404: graph.append(edgeLabel, branch);
413: piece.classList.add("board-piece");
415: piece.style.left = `${position.x}%`;
416: piece.style.top = `${position.y}%`;
417: pieceLayer.append(piece);
420: graph.append(pieceLayer);
426: const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
427: svg.classList.add("argument-edges");
428: svg.setAttribute("aria-hidden", "true");
430: const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
431: const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
432: marker.setAttribute("id", markerId);
433: marker.setAttribute("viewBox", "0 0 10 10");
434: marker.setAttribute("refX", "8");
435: marker.setAttribute("refY", "5");
436: marker.setAttribute("markerWidth", "6");
437: marker.setAttribute("markerHeight", "6");
438: marker.setAttribute("orient", "auto");
440: const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
441: arrow.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
442: arrow.setAttribute("class", "argument-edge-arrow");
443: marker.append(arrow);
444: defs.append(marker);
445: svg.append(defs);
448: const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
449: path.dataset.edgeId = arg.id;
450: path.dataset.edgeRole = arg.role;
451: path.setAttribute("class", `argument-edge-line ${arg.role}-edge-line`);
452: path.setAttribute("marker-end", `url(#${markerId})`);
453: svg.append(path);
461: const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
462: svg.classList.add("argument-edges");
463: svg.setAttribute("aria-hidden", "true");
465: const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
466: const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
467: marker.setAttribute("id", markerId);
468: marker.setAttribute("viewBox", "0 0 10 10");
469: marker.setAttribute("refX", "8");
470: marker.setAttribute("refY", "5");
471: marker.setAttribute("markerWidth", "6");
472: marker.setAttribute("markerHeight", "6");
473: marker.setAttribute("orient", "auto");
475: const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
476: arrow.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
477: arrow.setAttribute("class", "argument-edge-arrow");
478: marker.append(arrow);
479: defs.append(marker);
480: svg.append(defs);
483: const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
484: path.dataset.edgeRole = role;
485: path.setAttribute("class", `argument-edge-line ${role}-edge-line`);
486: path.setAttribute("marker-end", `url(#${markerId})`);
487: svg.append(path);
494: document.querySelectorAll(".argument-graph").forEach(updateArgumentGraphEdges);
498: if (graph.classList.contains("story-argument-graph")) {
503: const svg = graph.querySelector(".argument-edges");
504: const action = graph.querySelector(".action-node");
508: const graphRect = graph.getBoundingClientRect();
511: svg.setAttribute("viewBox", `0 0 ${graphWidth} ${graphHeight}`);
514: const target = graph.querySelector(`.${role}-node`);
515: const path = svg.querySelector(`[data-edge-role="${role}"]`);
516: const label = graph.querySelector(`.argument-edge-label[data-edge-role="${role}"]`);
529: path.setAttribute(
533: label.style.left = `${labelPoint.x}px`;
534: label.style.top = `${labelPoint.y}px`;
539: const svg = graph.querySelector(".argument-edges");
543: const graphRect = graph.getBoundingClientRect();
546: svg.setAttribute("viewBox", `0 0 ${graphWidth} ${graphHeight}`);
548: graph.querySelectorAll(".event-graph-cluster .argument-branch > .argument-node[data-argument-id]").forEach((target) => {
549: const cluster = target.closest(".event-graph-cluster");
550: const action = cluster?.querySelector(".action-node");
551: const argumentId = target.dataset.argumentId;
552: const path = svg.querySelector(`[data-edge-id="${cssEscape(argumentId)}"]`);
553: const label = graph.querySelector(`.argument-edge-label[data-edge-id="${cssEscape(argumentId)}"]`);
554: const disconnectButton = graph.querySelector(`.disconnect-connection-button[data-argument-id="${cssEscape(argumentId)}"]`);
557: const role = path.dataset.edgeRole;
560: const agentToAction = graph.classList.contains("initial-proposal-grid") && role === "agent";
570: path.setAttribute(
574: label.style.left = `${labelPoint.x}px`;
575: label.style.top = `${labelPoint.y}px`;
583: const slot = target.querySelector(".dropzone");
584: const connected = Boolean(slot?.dataset.connectedPieceId);
585: button.hidden = !connected;
588: button.style.left = `${end.x}px`;
589: button.style.top = `${end.y}px`;
607: const slot = target.querySelector(".dropzone");
620: if (target.closest(".initial-proposal-grid")) return target;
621: const placedPiece = target.querySelector(".argument-piece");
628: if (activeSlot && target.contains(activeSlot)) return state.activeDrag.piece;
634: return graph === els.puzzleBoard || graph.closest(".puzzle-board") === els.puzzleBoard ? state.boardZoom : 1;
638: const rect = element.getBoundingClientRect();
648: const fragment = document.createDocumentFragment();
651: fragment.append(createStoryDropzone(arg));
655: const role = document.createElement("span");
657: role.textContent = arg.label;
658: fragment.append(role);
660: const value = document.createElement("strong");
661: value.textContent = arg.value;
662: fragment.append(value);
667: const dropzone = document.createElement("div");
669: dropzone.tabIndex = 0;
670: dropzone.textContent = state.puzzleRenderOptions.eventGridMode ? "Drop here" : "";
671: dropzone.dataset.acceptArgumentId = arg.id;
672: dropzone.dataset.argumentLabel = arg.label;
673: dropzone.setAttribute("role", "button");
674: dropzone.setAttribute("aria-label", `Place ${arg.label} node`);
839: const node = els.template.content.firstElementChild.cloneNode(true);
840: node.classList.add("argument-node", `${arg.role}-answer-node`);
841: node.dataset.argumentId = arg.id;
842: node.dataset.argumentLabel = arg.label;
843: node.dataset.argumentRole = arg.role;
844: node.dataset.argumentValue = arg.value;
846: node.dataset.distractor = "true";
847: node.dataset.sourceArgumentId = arg.sourceArgumentId;
853: node.innerHTML = `
857: node.setAttribute("aria-pressed", "false");
858: node.disabled = !puzzleIsInteractive();
901: slot.querySelector(".node-score-badge")?.remove();
902: slot.removeAttribute("data-node-score");
906: document.querySelectorAll(".dropzone").forEach(clearSlotScore);
911: const badge = document.createElement("span");
913: badge.textContent = `${Math.round(score * 100)}%`;
915: slot.dataset.nodeScore = score.toFixed(3);
916: slot.append(badge);
930: els.reviewTimeline.innerHTML = "";
932: els.reviewTimeline.append(createEventPuzzleCard(event, false, true));
```

## `client/puzzle/interactions.js`

```text
30: const target = document.body;
32: target.setPointerCapture?.(pointerId);
36: target.addEventListener("lostpointercapture", cancel);
42: target.removeEventListener("lostpointercapture", cancel);
44: if (target.hasPointerCapture?.(interaction.pointerId)) target.releasePointerCapture(interaction.pointerId);
51: selectedGridPiece.classList.remove("grid-piece-selected");
52: selectedGridPiece.setAttribute("aria-pressed", "false");
56: gridFeedback("Select a target to connect this argument. Escape cancels.");
57: piece.classList.add("grid-piece-selected");
58: piece.setAttribute("aria-pressed", "true");
60: els.puzzleBoard.querySelectorAll(".dropzone").forEach(slot => {
61: slot.classList.toggle("grid-slot-eligible", Boolean(piece));
65: const status = els.puzzleBoard.querySelector(".story-grid-feedback");
66: if (status) status.textContent = message;
70: if (!selectedGridPiece?.isConnected) { gridFeedback("Select an argument first."); return; }
81: const captureTarget = document.body;
82: captureTarget.setPointerCapture(id);
85: document.removeEventListener("pointermove", move);
86: document.removeEventListener("pointerup", end);
87: document.removeEventListener("pointercancel", cancel);
88: captureTarget.removeEventListener("lostpointercapture", cancel);
90: if (releaseCapture && captureTarget.hasPointerCapture(id)) captureTarget.releasePointerCapture(id);
98: if (e.pointerId !== id || Math.hypot(e.clientX-event.clientX,e.clientY-event.clientY) < 6) return;
104: captureTarget.addEventListener("lostpointercapture", cancel);
105: document.addEventListener("pointermove", move);
106: document.addEventListener("pointerup", end);
107: document.addEventListener("pointercancel", cancel);
110: let zoom = boardZooms.get(els.puzzleBoard);
114: boardZooms.set(els.puzzleBoard, zoom);
161: if (!els.puzzleBoard) return;
164: els.puzzleBoard.style.setProperty("--board-zoom", String(state.boardZoom));
165: if (focalPoint && !pendingFocalPoint) pendingFocalPoint = { board: els.puzzleBoard, value: focalPoint, scrollLeft: els.puzzleBoardViewport.scrollLeft, scrollTop: els.puzzleBoardViewport.scrollTop };
181: if (!els.puzzleBoardViewport) return BOARD_ZOOM_FLOOR;
182: const viewportWidth = els.puzzleBoardViewport.clientWidth;
183: const viewportHeight = els.puzzleBoardViewport.clientHeight;
191: const grid = state.puzzleRenderOptions.eventGridMode && els.puzzleBoard.querySelector(".story-event-grid");
192: if (grid && grid.offsetWidth && grid.offsetHeight && els.puzzleBoardViewport?.clientWidth && els.puzzleBoardViewport.clientHeight) {
194: (els.puzzleBoardViewport.clientWidth - 48) / grid.offsetWidth,
195: (els.puzzleBoardViewport.clientHeight - 48) / (650 + 56)));
199: zoom.fitted = fitZoomToElements(zoom, els.puzzleBoardViewport, els.puzzleBoard,
201: if (!zoom.fitted && els.puzzleBoardViewport?.clientWidth && els.puzzleBoardViewport.clientHeight) {
218: els.puzzleBoard.dataset.fitScale = String(zoom.fitScale);
219: els.puzzleBoard.dataset.maxScale = String(zoom.maxScale);
220: els.puzzleBoard.dataset.userZoom = String(zoom.userZoom);
221: if (els.puzzleZoomSlider) {
222: els.puzzleZoomSlider.min = "0";
223: els.puzzleZoomSlider.max = "100";
224: els.puzzleZoomSlider.step = "any";
225: els.puzzleZoomSlider.value = zoomControlPercent(zoom.userZoom);
227: if (els.puzzleZoomValue) els.puzzleZoomValue.textContent = `${zoomPercent}%`;
228: if (els.zoomOutButton) els.zoomOutButton.disabled = zoom.userZoom <= 0;
229: if (els.zoomInButton) els.zoomInButton.disabled = zoom.userZoom >= 1;
233: if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value);
236: if (!els.puzzleBoardViewport || !els.puzzleBoardStage || !els.puzzleBoard) return;
237: const board = els.puzzleBoard, stage = els.puzzleBoardStage;
240: const grid = state.puzzleRenderOptions.eventGridMode && board.querySelector(".story-event-grid");
241: const boardWidth = grid ? grid.offsetWidth : Math.ceil(Math.max(BOARD_MIN_SIDE, els.puzzleBoardViewport.clientWidth / zoom, board.scrollWidth, board.offsetWidth));
242: const boardHeight = grid ? grid.offsetHeight : Math.ceil(Math.max(BOARD_MIN_SIDE, els.puzzleBoardViewport.clientHeight / zoom, board.scrollHeight, board.offsetHeight));
255: if (!els.puzzleBoard?.isConnected) return;
259: const restoreFocalPoint = focalPoint?.board === els.puzzleBoard && !state.activeBoardPan
260: && Math.abs(els.puzzleBoardViewport.scrollLeft - focalPoint.scrollLeft) < 1
261: && Math.abs(els.puzzleBoardViewport.scrollTop - focalPoint.scrollTop) < 1;
263: writeStyle(els.puzzleBoard, "--board-zoom", String(state.boardZoom));
266: if (focalPoint?.board === els.puzzleBoard) {
270: const rects = [...els.puzzleBoard.querySelectorAll(".event-action-node, .argument-branch > .argument-node")].map(el => el.getBoundingClientRect());
272: const viewport = els.puzzleBoardViewport, bounds = viewport.getBoundingClientRect();
273: viewport.scrollLeft += (Math.min(...rects.map(r => r.left)) + Math.max(...rects.map(r => r.right))) / 2 - bounds.left - viewport.clientWidth / 2;
274: viewport.scrollTop += (Math.min(...rects.map(r => r.top)) + Math.max(...rects.map(r => r.bottom))) / 2 - bounds.top - viewport.clientHeight / 2;
286: if (!els.puzzleBoardViewport) return null;
287: const rect = els.puzzleBoardViewport.getBoundingClientRect();
288: const hasClientPoint = Number.isFinite(options.clientX)
289: && Number.isFinite(options.clientY)
290: && pointInRect(options.clientX, options.clientY, rect);
291: const offsetX = hasClientPoint ? options.clientX - rect.left : els.puzzleBoardViewport.clientWidth / 2;
292: const offsetY = hasClientPoint ? options.clientY - rect.top : els.puzzleBoardViewport.clientHeight / 2;
295: boardX: (els.puzzleBoardViewport.scrollLeft + offsetX) / state.boardZoom,
296: boardY: (els.puzzleBoardViewport.scrollTop + offsetY) / state.boardZoom,
303: if (!els.puzzleBoardViewport || !focalPoint) return;
304: els.puzzleBoardViewport.scrollLeft = Math.max(0, (focalPoint.boardX * state.boardZoom) - focalPoint.offsetX);
305: els.puzzleBoardViewport.scrollTop = Math.max(0, (focalPoint.boardY * state.boardZoom) - focalPoint.offsetY);
314: els.puzzleBoardViewport.setPointerCapture?.(event.pointerId);
317: startX: event.clientX,
318: startY: event.clientY,
319: startScrollLeft: els.puzzleBoardViewport.scrollLeft,
320: startScrollTop: els.puzzleBoardViewport.scrollTop,
323: document.body.classList.add("board-panning");
324: els.puzzleBoardViewport.addEventListener("pointermove", moveBoardPan);
325: els.puzzleBoardViewport.addEventListener("pointerup", finishBoardPan, { once: true });
326: els.puzzleBoardViewport.addEventListener("pointercancel", cancelBoardPan, { once: true });
327: els.puzzleBoardViewport.addEventListener("lostpointercapture", cancelBoardPan, { once: true });
334: els.puzzleBoardViewport.scrollLeft = pan.startScrollLeft - (event.clientX - pan.startX);
335: els.puzzleBoardViewport.scrollTop = pan.startScrollTop - (event.clientY - pan.startY);
349: els.puzzleBoardViewport.removeEventListener("pointermove", moveBoardPan);
350: els.puzzleBoardViewport.removeEventListener("pointerup", finishBoardPan);
351: els.puzzleBoardViewport.removeEventListener("pointercancel", cancelBoardPan);
352: els.puzzleBoardViewport.removeEventListener("lostpointercapture", cancelBoardPan);
354: els.puzzleBoardViewport.releasePointerCapture?.(pointerId);
358: document.body.classList.remove("board-panning");
363: if (state.puzzleRenderOptions.eventGridMode && target.closest(".grid-event-cluster")) return false;
365: if (!els.puzzleBoardViewport?.contains(target)) return false;
366: if (target.closest([
377: return !target.closest([
388: if (selectedGridPiece && !selectedGridPiece.isConnected) selectGridPiece(null);
391: document.addEventListener("keydown", event => {
398: const scope = els.puzzleLayout || document;
399: scope.querySelectorAll(".argument-piece").forEach(enableArgumentPiece);
400: scope.querySelectorAll(".puzzle-event-card").forEach(enablePuzzleEventCard);
401: els.puzzleBoard?.querySelectorAll(".story-argument-graph .event-graph-cluster")
406: piece.addEventListener("pointerdown", event => {
410: piece.addEventListener("click", event => {
413: piece.addEventListener("keydown", event => {
423: card.addEventListener("click", () => placeEventInNextGridSlot(card));
424: card.addEventListener("keydown", (event) => {
430: card.addEventListener("pointerdown", (event) => startEventMove(event, card));
436: cluster.addEventListener("pointerdown", event => {
441: const graph = cluster.closest(".story-argument-graph");
442: const event = eventById(cluster.dataset.eventId);
449: cluster.querySelectorAll(".movable-image-node").forEach((node) => {
450: node.addEventListener("pointerdown", (event) => startImageBoxMove(event, node));
453: graph?.querySelectorAll(`.argument-edge-label[data-event-id="${cssEscape(cluster.dataset.eventId || "")}"]`).forEach((label) => {
454: label.addEventListener("pointerdown", (event) => startConnectorDrag(event, label.dataset.edgeId));
457: graph?.querySelectorAll(".argument-edge-line[data-edge-id]").forEach((path) => {
458: if (!argumentIds.has(path.dataset.edgeId)) return;
459: path.addEventListener("pointerdown", (event) => startConnectorDrag(event, path.dataset.edgeId));
462: cluster.querySelectorAll(".argument-target-node[data-argument-id]").forEach((target) => {
463: target.addEventListener("pointerdown", (event) => {
464: if (event.target.closest(".argument-piece")) return;
466: startConnectorDrag(event, target.dataset.argumentId);
470: cluster.querySelectorAll(".dropzone").forEach((slot) => {
472: slot.addEventListener("click", event => {
473: if (!event.target.closest(".argument-piece")) connectSelectedGridPiece(slot);
476: slot.addEventListener("keydown", (event) => {
493: startX: Number(node.dataset.moveX) || 0,
494: startY: Number(node.dataset.moveY) || 0,
495: pointerX: event.clientX,
496: pointerY: event.clientY,
501: node.classList.add("moving");
502: document.addEventListener("pointermove", moveImageBox);
503: document.addEventListener("pointerup", finishImageBoxMove, { once: true });
504: document.addEventListener("pointercancel", cancelImageBoxMove, { once: true });
511: const nextX = drag.startX + (event.clientX - drag.pointerX) / state.boardZoom;
512: const nextY = drag.startY + (event.clientY - drag.pointerY) / state.boardZoom;
520: document.removeEventListener("pointermove", moveImageBox);
521: document.removeEventListener("pointercancel", cancelImageBoxMove);
523: state.activeImageDrag.node.classList.remove("moving");
532: document.removeEventListener("pointermove", moveImageBox);
533: document.removeEventListener("pointerup", finishImageBoxMove);
534: document.removeEventListener("pointercancel", cancelImageBoxMove);
537: drag.node.classList.remove("moving");
543: node.dataset.moveX = String(x);
544: node.dataset.moveY = String(y);
545: node.style.transform = `translate(${x}px, ${y}px)`;
546: syncClusterArgumentTargets(node.closest(".event-graph-cluster"));
550: if (!cluster || cluster.classList.contains("grid-event-cluster")) return;
552: const action = cluster.querySelector(".movable-image-node");
553: const x = Number(action?.dataset.moveX) || 0;
554: const y = Number(action?.dataset.moveY) || 0;
556: cluster.querySelectorAll(".argument-target-node[data-argument-id]").forEach((target) => {
557: const slot = target.querySelector(".dropzone");
558: const hasPlacedPiece = Boolean(target.querySelector(".argument-piece"));
559: const hasConnectedPiece = Boolean(slot?.dataset.connectedPieceId);
560: target.style.transform = hasPlacedPiece || hasConnectedPiece ? "" : `translate(${x}px, ${y}px)`;
572: x: event.clientX,
573: y: event.clientY,
579: document.body.classList.add("connector-dragging");
580: setCurrentConnectorPiece(pieceFromPoint(event.clientX, event.clientY));
583: document.addEventListener("pointermove", moveConnector);
584: document.addEventListener("pointerup", finishConnectorDrag, { once: true });
585: document.addEventListener("pointercancel", cancelConnectorDrag, { once: true });
592: connector.x = event.clientX;
593: connector.y = event.clientY;
594: setCurrentConnectorPiece(pieceFromPoint(event.clientX, event.clientY));
602: document.removeEventListener("pointermove", moveConnector);
603: document.removeEventListener("pointercancel", cancelConnectorDrag);
605: const piece = pieceFromPoint(event.clientX, event.clientY) || connector.currentPiece;
619: document.removeEventListener("pointermove", moveConnector);
620: document.removeEventListener("pointerup", finishConnectorDrag);
621: document.removeEventListener("pointercancel", cancelConnectorDrag);
630: document.body.classList.remove("connector-dragging");
637: if (connector.currentPiece) connector.currentPiece.classList.remove("connector-over");
639: if (connector.currentPiece) connector.currentPiece.classList.add("connector-over");
643: return document.elementsFromPoint(x, y)
644: .map((element) => element.closest(".argument-piece"))
649: return Array.from(els.puzzleBoard.querySelectorAll(".dropzone"))
650: .find((slot) => slot.dataset.acceptArgumentId === argumentId) || null;
656: slot.dataset.connectedPieceId = piece.dataset.argumentId;
657: slot.classList.add("connected");
658: slot.classList.remove("correct", "incorrect");
659: slot.setAttribute("aria-label", `${slot.dataset.argumentLabel || "Argument"} connected.`);
660: piece.classList.add("connected-piece");
661: syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
666: document.querySelectorAll(".dropzone.connected").forEach((slot) => {
667: if (slot.dataset.connectedPieceId !== piece.dataset.argumentId) return;
668: delete slot.dataset.connectedPieceId;
669: slot.classList.remove("connected", "correct", "incorrect");
671: syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
673: piece.classList.remove("connected-piece");
678: delete slot.dataset.connectedPieceId;
679: slot.classList.remove("connected", "correct", "incorrect");
681: slot.setAttribute("aria-label", `Place ${slot.dataset.argumentLabel || "argument"} node`);
682: syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
686: if (!stillConnected) connectedPiece.classList.remove("connected-piece");
690: const slot = target.querySelector(".dropzone");
695: const connectedPieceId = slot.dataset.connectedPieceId;
698: .find((piece) => piece.dataset.argumentId === connectedPieceId) || null;
702: return Array.from(els.puzzleBoard.querySelectorAll(".dropzone.connected"))
703: .filter((slot) => slot.dataset.connectedPieceId === piece.dataset.argumentId);
708: ...Array.from(els.puzzleBoard?.querySelectorAll(".argument-piece") || []),
709: ...Array.from(els.puzzleArgumentColumn?.querySelectorAll(".argument-piece") || []),
714: if (!puzzleIsInteractive() || !card.isConnected) return;
715: const event = eventById(card.dataset.eventId);
729: const originParent = card.parentElement;
730: const originNextSibling = card.nextSibling;
731: const rect = card.getBoundingClientRect();
732: const placeholder = document.createElement("div");
734: placeholder.style.height = `${rect.height}px`;
735: originParent.insertBefore(placeholder, originNextSibling);
737: card.classList.add("moving");
738: card.style.position = "fixed";
739: card.style.left = `${rect.left}px`;
740: card.style.top = `${rect.top}px`;
741: card.style.width = `${rect.width}px`;
742: card.style.zIndex = "50";
743: card.style.pointerEvents = "none";
744: document.body.append(card);
751: offsetX: event.clientX - rect.left,
752: offsetY: event.clientY - rect.top,
758: document.addEventListener("pointermove", moveEventCard);
759: document.addEventListener("pointerup", finishEventMove, { once: true });
760: document.addEventListener("pointercancel", cancelEventMove, { once: true });
767: drag.card.style.left = `${event.clientX - drag.offsetX}px`;
768: drag.card.style.top = `${event.clientY - drag.offsetY}px`;
775: document.removeEventListener("pointermove", moveEventCard);
776: document.removeEventListener("pointercancel", cancelEventMove);
778: const graph = storyBoardGraphFromPoint(event.clientX, event.clientY);
783: event.clientX - drag.offsetX,
784: event.clientY - drag.offsetY,
797: document.removeEventListener("pointermove", moveEventCard);
798: document.removeEventListener("pointerup", finishEventMove);
799: document.removeEventListener("pointercancel", cancelEventMove);
806: const event = eventById(card.dataset.eventId);
811: const graphRect = graph.getBoundingClientRect();
812: const clusterRect = cluster.getBoundingClientRect();
825: card.remove();
831: const existing = graph.querySelector(`.event-graph-cluster[data-event-id="${cssEscape(event.id)}"]`);
835: cluster.classList.add("board-event-cluster");
837: cluster.classList.add("grid-event-cluster");
838: const grid = graph.querySelector(".story-event-grid");
839: const cell = [...grid.querySelectorAll(".story-event-cell")].find(cell => !cell.firstElementChild);
840: (cell || grid).append(cluster);
844: const pieceLayer = graph.querySelector(".argument-piece-layer");
845: graph.insertBefore(cluster, pieceLayer || null);
853: if (cluster.classList.contains("grid-event-cluster")) return;
854: cluster.style.left = left;
855: cluster.style.top = top;
859: els.puzzleEventColumn
860: ?.querySelector(`.puzzle-event-card[data-event-id="${cssEscape(eventId)}"]`)
861: ?.remove();
865: if (drag.originNextSibling?.parentElement === drag.originParent) {
866: drag.originParent.insertBefore(drag.card, drag.originNextSibling);
868: drag.originParent.append(drag.card);
877: drag.placeholder.remove();
879: drag.card.classList.remove("moving");
880: drag.card.removeAttribute("style");
891: const originParent = piece.parentElement;
892: const originNextSibling = piece.nextSibling;
893: const originSlot = originParent?.classList.contains("dropzone") ? originParent : null;
894: const originLeft = piece.style.left;
895: const originTop = piece.style.top;
896: const rect = piece.getBoundingClientRect();
899: const preview = document.createElement("div");
901: preview.textContent = piece.querySelector("strong")?.textContent || piece.dataset.label || piece.textContent;
902: preview.setAttribute("aria-hidden", "true");
903: document.body.append(preview);
904: piece.classList.add("moving");
905: state.activeDrag = { piece, preview, board: els.puzzleBoard, originParent, originNextSibling, originLeft, originTop,
909: document.addEventListener("pointermove", movePiece);
910: document.addEventListener("pointerup", finishPieceMove);
911: document.addEventListener("pointercancel", cancelPieceMove);
912: document.addEventListener("scroll", refreshDragDropTarget, true);
913: window.addEventListener("resize", refreshDragDropTarget);
917: const placeholder = originSlot ? document.createElement("div") : null;
921: placeholder.style.width = `${rect.width}px`;
922: placeholder.style.height = `${rect.height}px`;
923: originParent.insertBefore(placeholder, originNextSibling);
927: originSlot.classList.remove("correct", "incorrect");
929: originSlot.textContent = "";
930: originSlot.append(placeholder);
933: piece.classList.add("moving");
934: piece.style.position = "fixed";
935: piece.style.left = `${rect.left}px`;
936: piece.style.top = `${rect.top}px`;
937: const previewScale = state.puzzleRenderOptions.eventGridMode && originSlot ? argumentGraphScale(els.puzzleBoard) : 1;
938: piece.style.width = `${rect.width / previewScale}px`;
940: piece.style.height = `${rect.height / previewScale}px`;
941: piece.style.transformOrigin = "top left";
942: piece.style.transform = `scale(${previewScale})`;
944: piece.style.zIndex = "50";
945: piece.style.pointerEvents = "none";
946: document.body.append(piece);
955: offsetX: event.clientX - rect.left,
956: offsetY: event.clientY - rect.top,
961: document.addEventListener("pointermove", movePiece);
962: document.addEventListener("pointerup", finishPieceMove);
963: document.addEventListener("pointercancel", cancelPieceMove);
970: drag.clientX = event.clientX;
971: drag.clientY = event.clientY;
973: preview.style.left = `${event.clientX - drag.offsetX}px`;
974: preview.style.top = `${event.clientY - drag.offsetY}px`;
981: if (!drag || drag.pending || !Number.isFinite(drag.clientX)) return;
982: setCurrentDropTarget(puzzleIsInteractive() ? dropzoneFromPoint(drag.clientX, drag.clientY) : null);
989: document.removeEventListener("pointermove", movePiece);
990: document.removeEventListener("pointercancel", cancelPieceMove);
993: drag.clientX = event.clientX;
994: drag.clientY = event.clientY;
996: const allowed = puzzleIsInteractive() && drag.piece.isConnected
997: && (!drag.board || drag.board === els.puzzleBoard);
999: const graph = allowed ? storyBoardGraphFromPoint(event.clientX, event.clientY) : null;
1004: placePieceOnBoard(drag.piece, graph, event.clientX - drag.offsetX, event.clientY - drag.offsetY);
1018: document.removeEventListener("pointermove", movePiece);
1019: document.removeEventListener("pointerup", finishPieceMove);
1030: const existing = slot.querySelector(".argument-piece");
1035: existing.classList.remove("board-piece");
1036: els.puzzleArgumentColumn.append(existing);
1038: const slotRect = slot.getBoundingClientRect();
1039: placePieceOnBoard(existing, slot.closest(".argument-graph"), slotRect.left, slotRect.top);
1042: slot.textContent = "";
1043: slot.append(piece);
1044: piece.classList.remove("board-piece");
1046: slot.classList.remove("correct", "incorrect");
1048: syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
1053: piece.style.left = "";
1054: piece.style.top = "";
1055: piece.style.position = "";
1056: piece.style.width = "";
1057: if (state.puzzleRenderOptions.eventGridMode) { piece.style.height = ""; piece.style.transform = ""; piece.style.transformOrigin = ""; }
1058: piece.style.zIndex = "";
1059: piece.style.pointerEvents = "";
1063: const layer = graph?.querySelector(".argument-piece-layer");
1067: const graphRect = graph.getBoundingClientRect();
1068: const pieceRect = piece.getBoundingClientRect();
1080: layer.append(piece);
1081: piece.classList.add("board-piece");
1082: piece.style.left = `${left}px`;
1083: piece.style.top = `${top}px`;
1089: if (drag.originNextSibling?.parentElement === drag.originParent) {
1090: drag.originParent.insertBefore(drag.piece, drag.originNextSibling);
1092: drag.originParent.append(drag.piece);
1095: if (drag.originParent?.classList.contains("argument-piece-layer")) {
1096: drag.piece.classList.add("board-piece");
1097: drag.piece.style.left = drag.originLeft;
1098: drag.piece.style.top = drag.originTop;
1106: document.removeEventListener("pointermove", movePiece);
1107: document.removeEventListener("pointerup", finishPieceMove);
1108: document.removeEventListener("pointercancel", cancelPieceMove);
1109: document.removeEventListener("scroll", refreshDragDropTarget, true);
1110: window.removeEventListener("resize", refreshDragDropTarget);
1112: drag.preview?.remove();
1113: drag.placeholder?.remove();
1114: drag.piece.classList.remove("moving");
1117: } else if (!drag.piece.classList.contains("board-piece")) {
1118: drag.piece.removeAttribute("style");
1120: drag.piece.style.zIndex = "";
1121: drag.piece.style.pointerEvents = "";
1122: drag.piece.style.position = "";
1123: drag.piece.style.width = "";
1133: if (drag.currentSlot) drag.currentSlot.classList.remove("piece-over");
1135: if (drag.currentSlot) drag.currentSlot.classList.add("piece-over");
1139: return document.elementsFromPoint(x, y)
1140: .map((element) => element.closest(".dropzone") || (state.puzzleRenderOptions.eventGridMode ? element.closest(".argument-target-node")?.querySelector(".dropzone") : null))
1141: .find(slot => slot && (!state.puzzleRenderOptions.eventGridMode || els.puzzleBoard.contains(slot) && slot.closest(".grid-event-cluster"))) || null;
1145: if (els.puzzleBoard?.classList.contains("story-argument-graph")) return els.puzzleBoard;
1146: return els.puzzleBoard?.querySelector(".story-argument-graph") || null;
1153: const graphRect = graph.getBoundingClientRect();
1156: const stageRect = els.puzzleBoardStage?.getBoundingClientRect();
1159: const viewportRect = els.puzzleBoardViewport?.getBoundingClientRect();
1167: const piece = document.activeElement?.classList.contains("argument-piece") ? document.activeElement : null;
1169: slot.classList.add("needs-selection");
1170: slot.textContent = "Focus a node first";
1179: document.querySelectorAll(".dropzone").forEach((slot) => {
1180: if (!slot.querySelector(".argument-piece") && !slot.dataset.connectedPieceId) slot.textContent = slot.closest(".grid-event-cluster") ? "Drop here" : "";
1181: slot.classList.remove("piece-over", "needs-selection");
1195: els.zoomOutButton.addEventListener("click", () => {
1198: els.zoomInButton.addEventListener("click", () => {
1201: els.resetZoomButton.addEventListener("click", () => {
1204: els.puzzleZoomSlider.addEventListener("input", () => {
1205: setPuzzleUserZoom(Number(els.puzzleZoomSlider.value) / 100);
1207: bindZoomWheel(els.puzzleBoardViewport, boardZoomModel, setPuzzleUserZoom);
1208: els.puzzleBoardViewport.addEventListener("pointerdown", startBoardPan);
1209: window.addEventListener("blur", cancelActiveInteractions);
1215: window.addEventListener("resize", schedulePuzzleBoardLayout);
1218: if (!window.ResizeObserver || !els.puzzleBoardViewport) return;
1220: if (!observedPuzzleViewports.has(els.puzzleBoardViewport)) {
1221: observedPuzzleViewports.add(els.puzzleBoardViewport);
1222: puzzleBoardResizeObserver.observe(els.puzzleBoardViewport);
```

## `client/puzzle/imports.js`

```text
274: els.zipInput.addEventListener("change", async (event) => {
283: els.buildButton.addEventListener("click", () => {
```

## `client/puzzle/progress.js`

```text
65: const slots = els.puzzleBoard.querySelectorAll(".dropzone");
67: const piece = slot.querySelector(".argument-piece") || connectedPieceForSlot(slot);
70: const expectedArg = argumentById(slot.dataset.acceptArgumentId);
75: const playerTargetNodeId = `player:${slot.dataset.acceptArgumentId}:${piece.dataset.argumentId}`;
84: label: piece.dataset.argumentValue || piece.textContent.trim(),
85: role: piece.dataset.argumentRole || expectedArg.role,
88: id: slot.dataset.acceptArgumentId,
92: pieceArgumentId: piece.dataset.argumentId,
100: const slots = Array.from(els.puzzleBoard.querySelectorAll(".dropzone"))
102: const placedPiece = slot.querySelector(".argument-piece");
106: slotId: slot.dataset.acceptArgumentId || "",
107: pieceId: piece.dataset.argumentId || "",
113: const loosePieces = Array.from(els.puzzleBoard.querySelectorAll(".argument-piece.board-piece"))
115: pieceId: piece.dataset.argumentId || "",
116: left: piece.style.left || "",
117: top: piece.style.top || "",
121: const placedEvents = Array.from(els.puzzleBoard.querySelectorAll(".event-graph-cluster.board-event-cluster"))
123: eventId: cluster.dataset.eventId || "",
124: left: cluster.style.left || "",
125: top: cluster.style.top || "",
141: .map((piece) => [piece.dataset.argumentId, piece]),
144: const layer = graph?.querySelector(".argument-piece-layer");
185: if (!piece.closest(".dropzone")) {
186: els.puzzleArgumentColumn.append(piece);
187: piece.classList.remove("board-piece");
188: piece.removeAttribute("style");
192: layer.append(piece);
193: piece.classList.add("board-piece");
194: piece.style.left = entry.left || piece.style.left || "8%";
195: piece.style.top = entry.top || piece.style.top || "70%";
204: if (state.puzzleRenderOptions.eventGridMode && !piece.closest(".dropzone")) {
```

## `client/puzzle/multiplayer-bridge.js`

```text
30: const slots = Array.from(els.puzzleBoard.querySelectorAll(".dropzone"));
34: const piece = slot.querySelector(".argument-piece") || connectedPieceForSlot(slot);
35: const expectedArg = argumentById(slot.dataset.acceptArgumentId);
41: slot: slot.dataset.acceptArgumentId,
48: const placedArg = argumentById(piece.dataset.argumentId);
51: slot: slot.dataset.acceptArgumentId,
52: placedArgumentId: piece.dataset.argumentId,
53: placedLabel: piece.dataset.argumentValue || piece.textContent.trim(),
90: const placedPiece = slot?.querySelector(".argument-piece") || null;
93: const placedArg = piece ? argumentById(piece.dataset.argumentId) : null;
99: placedArgumentId: piece?.dataset.argumentId || "",
100: placedRole: placedArg?.role || piece?.dataset.argumentRole || "",
101: placedValue: piece?.dataset.argumentValue || piece?.textContent.trim() || "",
112: .map((slot) => slot.querySelector(".argument-piece") || connectedPieceForSlot(slot))
114: .map((piece) => piece.dataset.argumentId),
117: .filter((piece) => !slottedPieceIds.has(piece.dataset.argumentId))
119: argumentId: piece.dataset.argumentId || "",
120: role: piece.dataset.argumentRole || "",
121: value: piece.dataset.argumentValue || piece.textContent.trim(),
195: return Boolean(runtime && els.graph?.contains(runtime.els.puzzleBoard) && hasActivePuzzleInteraction(runtime));
216: document.addEventListener("pointerup", complete);
217: document.addEventListener("pointercancel", complete);
252: runtime.els.puzzleBoard.classList.toggle("puzzle-board-readonly", readonly);
253: runtime.els.puzzleLayout?.classList.toggle("puzzle-readonly", readonly);
254: runtime.els.puzzleBoardViewport?.classList.toggle("puzzle-board-readonly", readonly);
260: && els.graph.contains(protectedRefreshPuzzle.runtime.els.puzzleBoard);
281: const buttons = [els.submitPuzzleButton, els.submitPuzzleHeaderButton].filter(Boolean);
290: button.hidden = false;
291: button.classList.toggle("secondary", !ready);
304: const submitButton = document.querySelector("#mpSubmitPuzzleButton");
305: const infoButton = document.querySelector("#mpProposalInfoButton");
306: const checkButton = document.querySelector("#checkPuzzleButton");
307: const title = document.querySelector("#puzzleModeTitle");
316: title.textContent = canEdit
322: submitButton.hidden = !canEdit;
326: infoButton.hidden = !canEdit;
330: checkButton.hidden = true;
338: title.textContent = "Solution Board";
341: submitButton.hidden = true;
344: infoButton.hidden = true;
347: checkButton.hidden = true;
352: if (submitButton) submitButton.hidden = true;
353: if (infoButton) infoButton.hidden = true;
354: if (checkButton) checkButton.hidden = true;
381: if (!runtime || !runtime.els.puzzleBoard?.isConnected || hasActivePuzzleInteraction(runtime)) return false;
398: const viewport = runtime?.els.puzzleBoardViewport;
400: if (!roleIsTeacher() || !mountedPuzzleKey || !viewport?.clientHeight) return;
403: left: viewport.scrollLeft,
404: top: viewport.scrollTop,
444: const structureUnchanged = mountedPuzzleKey === key && runtime?.els.puzzleBoard?.isConnected;
448: runtime.els.puzzleBoard.classList.toggle("puzzle-board-readonly", !interactionEnabled);
449: runtime.els.puzzleLayout?.classList.toggle("puzzle-readonly", !interactionEnabled);
450: runtime.els.puzzleBoardViewport?.classList.toggle("puzzle-board-readonly", !interactionEnabled);
451: runtime.els.puzzleLayout?.querySelectorAll(".argument-piece").forEach(piece => {
452: piece.disabled = !interactionEnabled;
454: runtime.els.puzzleLayout?.querySelectorAll(".puzzle-event-card").forEach(card => {
455: card.tabIndex = interactionEnabled ? 0 : -1;
456: card.setAttribute("aria-disabled", String(!interactionEnabled));
484: const puzzleBoard = collaborativeBoard ? els.sharedPuzzleBoard : document.querySelector("#puzzleBoard");
485: if (!puzzleBoard?.children.length) {
491: const viewport = puzzleRuntimes.get(window.renderGame)?.els.puzzleBoardViewport;
493: if (mountedPuzzleKey !== key || !viewport?.isConnected) return;
494: viewport.scrollLeft = savedViewport.left;
495: viewport.scrollTop = savedViewport.top;
516: puzzleLayout: els.sharedPuzzleLayout,
517: puzzleEventPanel: els.sharedPuzzleEventPanel,
518: puzzleArgumentPanel: els.sharedPuzzleArgumentPanel,
519: puzzleBoardViewport: els.graph,
520: puzzleBoardStage: els.sharedPuzzleBoardStage,
521: puzzleBoard: els.sharedPuzzleBoard,
522: puzzleEventColumn: els.sharedPuzzleEventColumn,
523: puzzleArgumentColumn: els.sharedPuzzleArgumentColumn,
524: togglePuzzleEventsButton: els.toggleSharedPuzzleEventsButton,
525: togglePuzzleArgumentsButton: els.toggleSharedPuzzleArgumentsButton,
526: puzzleZoomSlider: els.sharedGraphZoomSlider,
527: puzzleZoomValue: els.sharedGraphZoomValue,
528: zoomOutButton: els.sharedGraphZoomOutButton,
529: zoomInButton: els.sharedGraphZoomInButton,
530: resetZoomButton: els.sharedGraphResetZoomButton,
531: puzzleBoardTitle: document.querySelector("#mpSharedPuzzleBoardTitle"),
538: const collapsed = !els.sharedPuzzleLayout?.classList.contains(layoutClass);
```
