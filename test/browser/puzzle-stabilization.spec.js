"use strict";
const { test, expect, api, game, join, phase, tab, createImported, placeAgent, drag } = require("./fixtures");

test("puzzle layout and geometry requests coalesce; ResizeObserver settles", async ({ classroom }) => {
  const page = await classroom.page();
  const result = await page.evaluate(async () => {
    const { createPuzzleInteractions } = await import("/client/puzzle/interactions.js");
    const viewport = document.createElement("div"); viewport.style.cssText = "width:320px;height:240px;overflow:auto";
    const stage = document.createElement("div"), board = document.createElement("div");
    stage.append(board); viewport.append(stage); document.body.append(viewport);
    let updates = 0, writes = 0;
    const observer = new MutationObserver(records => { writes += records.filter(r => r.target === stage && r.attributeName === "style").length; });
    observer.observe(stage, { attributes: true });
    const interactions = createPuzzleInteractions({
      BOARD_MIN_SIDE: 2800, BOARD_ZOOM_FLOOR: 0.1, BOARD_ZOOM_MAX: 1.5, BOARD_ZOOM_STEP: 0.1,
      els: { puzzleBoard: board, puzzleBoardStage: stage, puzzleBoardViewport: viewport },
      state: { boardZoom: 1, game: { id: "scheduler-test" }, puzzleRenderOptions: {} },
      updateAllArgumentGraphs: () => { updates++; }, clamp: (n, a, b) => Math.max(a, Math.min(b, n)),
    });
    const frames = async count => { for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame); };
    for (let i = 0; i < 30; i++) { interactions.schedulePuzzleBoardLayout(); interactions.scheduleArgumentGraphUpdate(); }
    await frames(3); const first = { updates, writes };
    for (let i = 0; i < 30; i++) interactions.scheduleArgumentGraphUpdate();
    await frames(3); const graphOnly = updates - first.updates;
    interactions.observePuzzleLayout(); await frames(4);
    const beforeResize = updates; viewport.style.width = "350px"; await frames(8);
    const afterResize = updates; await frames(8);
    const settled = updates === afterResize;
    observer.disconnect(); viewport.remove();
    return { first, graphOnly, resizeUpdates: afterResize - beforeResize, settled };
  });
  expect(result.first.updates).toBe(1); expect(result.first.writes).toBe(2);
  expect(result.graphOnly).toBe(1); expect(result.resizeUpdates).toBeGreaterThan(0);
  expect(result.resizeUpdates).toBeLessThanOrEqual(2); expect(result.settled).toBe(true);
});

test("private puzzle keeps mounted content through fixed-target placement, zoom, and Refresh", async ({ classroom }, testInfo) => {
  const teacher = await classroom.actor(); const imported = await createImported(teacher);
  const student = await classroom.actor("maya"); await join(student, imported.joinCode); await phase(teacher, "initial_proposals");
  await expect(student.locator("#puzzleZoomSlider")).toBeVisible();
  await student.evaluate(() => { window.livePuzzleLayer = document.querySelector("#puzzleBoard .argument-piece-layer"); });
  await student.locator("#puzzleZoomSlider").fill("50"); await placeAgent(student);
  await drag(student, student.locator('#puzzleArgumentColumn .argument-piece[data-argument-id="event-1:patient"]'), student.locator('#puzzleBoard .dropzone[data-accept-argument-id="event-1:patient"]'));
  await expect.poll(async () => (await game(student)).puzzleProgress?.slots.some(slot => slot.slotId === "event-1:patient" && slot.mode === "placed")).toBe(true);
  await student.locator("#mpRefreshButton").click();
  expect(await student.evaluate(() => document.querySelector("#puzzleBoard .argument-piece-layer") === window.livePuzzleLayer)).toBe(true);
  await expect(student.locator("#puzzleZoomValue")).toHaveText("50%");
  for (const percent of [0, 50, 80, 100]) {
    await student.locator("#puzzleZoomSlider").fill(String(percent));
    await expect(student.locator("#puzzleZoomValue")).toHaveText(`${percent}%`);
    const fit = Number(await student.locator("#puzzleBoard").getAttribute("data-fit-scale"));
    await expect.poll(() => student.evaluate(() => window.getPuzzleBoardZoom())).toBeCloseTo(fit + (1.5 - fit) * percent / 100, 4);
  }
  await student.setViewportSize({ width: 1280, height: 900 });
  await expect(student.locator('#puzzleBoard path[data-edge-id="event-1:patient"]').first()).not.toHaveAttribute("d", "M 0 0 C 0 0, 0 0, 0 0");
  expect(await student.evaluate(() => window.livePuzzleLayer.isConnected)).toBe(true);
  await student.locator("#puzzleZoomSlider").fill("50");
  await student.locator('#puzzleBoard .event-action-node').first().scrollIntoViewIfNeeded();
  await student.locator("#puzzleLayout").screenshot({ path: testInfo.outputPath("private-stable.png") });
});

test("deferred collaborative progress patches the mounted board after pointer release", async ({ classroom }, testInfo) => {
  const teacher = await classroom.actor(); const imported = await createImported(teacher);
  const maya = await classroom.actor("maya"), liam = await classroom.actor("liam");
  await join(maya, imported.joinCode); await join(liam, imported.joinCode); await phase(teacher, "collaborative_construction"); await tab(teacher, "shared");
  const viewport = teacher.locator("#mpGraph"); await viewport.scrollIntoViewIfNeeded();
  await teacher.evaluate(() => { window.liveSharedLayer = document.querySelector("#mpSharedPuzzleBoard .argument-piece-layer"); });
  const box = await viewport.boundingBox(); await teacher.mouse.move(box.x + 20, box.y + 160); await teacher.mouse.down();
  await expect(viewport).toHaveClass(/panning/);
  await api(maya, `/games/${imported.id}/construction/submit`, { puzzleProgress: { version: 2, placedEvents: [{ eventId: "event-2", left: "1500px", top: "1600px" }], slots: [], loosePieces: [] }, boardEdges: [] });
  await teacher.waitForResponse(r => r.url().endsWith(`/api/games/${imported.id}`) && r.status() === 200);
  expect(await teacher.evaluate(() => window.liveSharedLayer.isConnected)).toBe(true);
  await teacher.mouse.up();
  await expect(teacher.locator('#mpSharedPuzzleBoard .event-graph-cluster[data-event-id="event-2"]')).toHaveCount(1);
  expect(await teacher.evaluate(() => document.querySelector("#mpSharedPuzzleBoard .argument-piece-layer") === window.liveSharedLayer)).toBe(true);
  await expect(liam.locator("#mpSubmitCollaborativeMoveButton")).toBeVisible();
  await teacher.locator("#mpSharedGraphZoomSlider").fill("50");
  await teacher.locator('#mpSharedPuzzleBoard .event-action-node').first().scrollIntoViewIfNeeded();
  await teacher.locator("#mpGraph").screenshot({ path: testInfo.outputPath("collaborative-stable.png") });
  await phase(teacher, "scoring_discussion");
  await expect(liam.locator("#mpSubmitCollaborativeMoveButton")).toBeHidden();
});

test("changed polling cannot reconstruct an active private piece drag", async ({ classroom }) => {
  const teacher = await classroom.actor(); const imported = await createImported(teacher);
  const student = await classroom.actor("maya"), liam = await classroom.actor("liam");
  await join(student, imported.joinCode); await phase(teacher, "initial_proposals");
  await student.locator("#puzzleZoomSlider").fill("50"); await placeAgent(student);
  const source = student.locator('#puzzleBoard .dropzone .argument-piece[data-argument-id="event-1:agent"]');
  await source.scrollIntoViewIfNeeded();
  await student.evaluate(() => { window.dragLayer = document.querySelector("#puzzleBoard .argument-piece-layer"); });
  const bounds = await source.boundingBox();
  await student.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2); await student.mouse.down();
  await student.mouse.move(bounds.x + bounds.width / 2 + 8, bounds.y + bounds.height / 2, { steps: 2 });
  await expect(student.locator('.argument-piece.moving[data-argument-id="event-1:agent"]')).toHaveCount(1);
  const received = student.waitForResponse(r => r.url().endsWith(`/api/games/${imported.id}`) && r.status() === 200);
  await api(liam, "/games/join", { joinCode: imported.joinCode }); await received;
  await student.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await student.evaluate(() => window.dragLayer.isConnected)).toBe(true);
  await expect(student.locator('.argument-piece.moving[data-argument-id="event-1:agent"]')).toHaveCount(1);
  await student.mouse.up();
  await expect(source).toBeVisible();
  expect(await student.evaluate(() => document.querySelector("#puzzleBoard .argument-piece-layer") === window.dragLayer)).toBe(true);
});

test("piece and connector gestures clean up on cancel, outside release, and reset", async ({ classroom }) => {
  const teacher = await classroom.actor(); const imported = await createImported(teacher);
  const student = await classroom.actor("maya"); await join(student, imported.joinCode); await phase(teacher, "initial_proposals");

  await student.locator('#puzzleEventColumn [data-event-id="event-1"]').click();
  const agent = student.locator('#puzzleArgumentColumn .argument-piece[data-argument-id="event-1:agent"]');
  const patient = student.locator('#puzzleArgumentColumn .argument-piece[data-argument-id="event-1:patient"]');
  const agentBox = await agent.boundingBox();
  await student.evaluate(() => {
    window.lastPuzzlePointerId = null;
    document.addEventListener("pointerdown", event => { window.lastPuzzlePointerId = event.pointerId; }, { capture: true, once: true });
  });
  await student.mouse.move(agentBox.x + agentBox.width / 2, agentBox.y + agentBox.height / 2);
  await student.mouse.down();
  await student.mouse.move(agentBox.x + agentBox.width / 2 + 12, agentBox.y + agentBox.height / 2, { steps: 2 });
  await expect(student.locator(".story-argument-drag-chip")).toHaveCount(1);

  // A second pointer must not replace the active gesture.
  await patient.dispatchEvent("pointerdown", { pointerId: 99, pointerType: "touch", button: 0, isPrimary: false });
  await expect(student.locator(".story-argument-drag-chip")).toHaveCount(1);
  await student.evaluate(() => document.dispatchEvent(new PointerEvent("pointercancel", {
    bubbles: true, pointerId: window.lastPuzzlePointerId, pointerType: "mouse",
  })));
  await expect(student.locator(".story-argument-drag-chip")).toHaveCount(0);
  await expect(agent).not.toHaveClass(/moving/);
  await student.mouse.up();

  // Releasing away from the board is an invalid move, not a stranded piece.
  const patientBox = await patient.boundingBox();
  await student.mouse.move(patientBox.x + patientBox.width / 2, patientBox.y + patientBox.height / 2);
  await student.mouse.down();
  await student.mouse.move(4, 4, { steps: 8 });
  await student.mouse.up();
  await expect(patient).toBeVisible();
  await expect(student.locator(".story-argument-drag-chip")).toHaveCount(0);

  // Reset while a piece is moving must remove body-level previews/listeners.
  await student.mouse.move(agentBox.x + agentBox.width / 2, agentBox.y + agentBox.height / 2);
  await student.mouse.down();
  await student.mouse.move(agentBox.x + agentBox.width / 2 + 12, agentBox.y + agentBox.height / 2, { steps: 2 });
  await expect(student.locator(".story-argument-drag-chip")).toHaveCount(1);
  await student.evaluate(() => document.querySelector("#newPuzzleButton").click());
  await expect(student.locator(".story-argument-drag-chip, .argument-piece.moving")).toHaveCount(0);
  await student.mouse.up();

  // A connector is a rendered arrow while held; reset must cancel it as well.
  await student.locator('#puzzleEventColumn [data-event-id="event-1"]').click();
  const label = student.locator('#puzzleBoard .argument-edge-label[data-edge-id="event-1:agent"]');
  await label.dispatchEvent("pointerdown", { pointerId: 77, pointerType: "touch", button: 0, isPrimary: true });
  await expect(student.locator("body")).toHaveClass(/connector-dragging/);
  await student.evaluate(() => document.querySelector("#newPuzzleButton").click());
  await expect(student.locator("body")).not.toHaveClass(/connector-dragging/);

  // Normal movement remains available after every interrupted gesture.
  await placeAgent(student);
});
