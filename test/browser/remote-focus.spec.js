"use strict";
const { test, expect, api, game, tab, join, phase, createImported, drag, placeAgent } = require("./fixtures");

async function setup(classroom) {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  const maya = await classroom.actor("maya"), liam = await classroom.actor("liam");
  await join(maya, imported.joinCode); await join(liam, imported.joinCode);
  await phase(teacher, "collaborative_construction"); await tab(teacher, "shared");
  await expect(maya.locator("#mpSubmitCollaborativeMoveButton")).toBeVisible();
  await teacher.locator("#mpSharedGraphZoomSlider").fill("80");
  await teacher.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return { teacher, maya, liam, imported };
}
async function view(page, selector = "#mpGraph") {
  return page.locator(selector).evaluate(v => ({ left: v.scrollLeft, top: v.scrollTop,
    zoom: v.querySelector(".mp-submission-argument-graph")?.dataset.submissionBoardZoom || window.getPuzzleBoardZoom(),
    pageX: window.scrollX, pageY: window.scrollY }));
}
async function inside(page, selector, viewport = "#mpGraph") {
  await expect.poll(() => page.locator(selector).evaluate((node, viewport) => {
    const r = node.getBoundingClientRect(), v = document.querySelector(viewport), b = v.getBoundingClientRect();
    return r.width >= 0 && r.height >= 0 && (r.width > 0 || r.height > 0) && r.left >= b.left + v.clientLeft - 1
      && r.right <= b.left + v.clientLeft + v.clientWidth + 1
      && r.top >= b.top + v.clientTop - 1 && r.bottom <= b.top + v.clientTop + v.clientHeight + 1;
  }, viewport)).toBe(true);
}
const action = id => `#mpSharedPuzzleBoard .event-graph-cluster[data-event-id="${id}"] .event-action-node`;
async function move(actor, progress, edges = []) {
  const current = await game(actor);
  await api(actor, `/games/${current.id}/construction/submit`, { puzzleProgress: progress, boardEdges: edges });
}
function progress(events, slots = [], loosePieces = []) {
  return { version: 2, placedEvents: events.map(([eventId, left, top]) => ({ eventId, left: `${left}px`, top: `${top}px` })), slots, loosePieces };
}

test("remote event and connection pan first; local action and unchanged polling do not jump", async ({ classroom }) => {
  const { teacher, maya, liam, imported } = await setup(classroom);
  await teacher.locator("#mpGraph").evaluate(v => { v.scrollLeft = 0; v.scrollTop = 0; });
  const before = await view(teacher);
  await maya.locator("#mpGraph").evaluate(v => { v.scrollLeft = 1200; v.scrollTop = 1400; });
  await drag(maya, maya.locator('#mpSharedPuzzleEventColumn [data-event-id="event-2"]'), maya.locator("#mpGraph"), { x: 170, y: 150 });
  const local = await view(maya);
  await maya.locator("#mpSubmitCollaborativeMoveButton").click();
  await expect(liam.locator("#mpSubmitCollaborativeMoveButton")).toBeVisible();
  await inside(teacher, action("event-2"));
  const focused = await view(teacher);
  expect(focused.zoom).toBe(before.zoom); expect(focused.left).toBeGreaterThan(before.left);
  expect([focused.pageX, focused.pageY]).toEqual([before.pageX, before.pageY]);
  expect(await view(maya)).toEqual(local);
  await teacher.locator("#mpGraph").evaluate(v => { v.scrollLeft = 0; v.scrollTop = 0; });
  const cluster = liam.locator('#mpSharedPuzzleBoard .event-graph-cluster[data-event-id="event-2"]');
  await drag(liam, liam.locator('#mpSharedPuzzleArgumentColumn .argument-piece[data-argument-id="event-2:agent"]'), cluster.locator('[data-accept-argument-id="event-2:agent"]'));
  await liam.locator("#mpSubmitCollaborativeMoveButton").click();
  await inside(teacher, action("event-2"));
  await inside(teacher, '#mpSharedPuzzleBoard .argument-branch.agent-branch .argument-target-node');
  await inside(teacher, '#mpSharedPuzzleBoard path[data-edge-id="event-2:agent"]');
  expect((await view(teacher)).zoom).toBe(before.zoom);
  // Move away deliberately: unchanged delivery must not pull the user back.
  await teacher.locator("#mpGraph").evaluate(v => { v.scrollLeft = 0; v.scrollTop = 0; });
  const connection = await view(teacher);
  await teacher.waitForResponse(r => r.url().endsWith(`/api/games/${imported.id}`) && r.status() === 304);
  expect(await view(teacher)).toEqual(connection);
  await teacher.locator("#mpRefreshButton").click();
  const refreshed = await view(teacher);
  expect([refreshed.left, refreshed.top, refreshed.zoom]).toEqual([connection.left, connection.top, connection.zoom]);
});

test("already-visible remote event does not adjust scroll or zoom", async ({ classroom }) => {
  const { teacher, maya } = await setup(classroom);
  const before = await view(teacher);
  const position = await teacher.locator("#mpGraph").evaluate(v => {
    const zoom = window.getPuzzleBoardZoom();
    return { left: (v.scrollLeft + v.clientWidth / 2) / zoom - 460, top: (v.scrollTop + v.clientHeight / 2) / zoom - 220 };
  });
  await move(maya, progress([["event-2", position.left, position.top]]));
  await inside(teacher, action("event-2"));
  expect(await view(teacher)).toEqual(before);
});

test("remote update retains a real active pan and skips that focus batch", async ({ classroom }) => {
  const { teacher, maya, imported } = await setup(classroom);
  const viewport = teacher.locator("#mpGraph");
  await viewport.scrollIntoViewIfNeeded();
  const bounds = await viewport.boundingBox();
  await teacher.mouse.move(bounds.x + 20, bounds.y + 160); await teacher.mouse.down();
  await expect(viewport).toHaveClass(/panning/);
  const before = await view(teacher);
  await move(maya, progress([["event-2", 1500, 1600]]));
  await teacher.waitForResponse(r => r.url().endsWith(`/api/games/${imported.id}`) && r.status() === 200);
  expect(await view(teacher)).toEqual(before);
  await expect(viewport).toHaveClass(/panning/);
  await teacher.mouse.move(bounds.x + 20, bounds.y + 180); await teacher.mouse.up();
  await expect(teacher.locator(action("event-2"))).toHaveCount(1);
  const after = await view(teacher);
  expect(after.zoom).toBe(before.zoom); expect(after.left).toBe(before.left);
  await teacher.waitForResponse(r => r.url().endsWith(`/api/games/${imported.id}`) && r.status() === 304);
  expect(await view(teacher)).toEqual(after);
});

test("batched oversized content performs one fitting focus without zooming in", async ({ classroom }) => {
  const { teacher, maya } = await setup(classroom);
  await teacher.evaluate(() => {
    window.focusScrolls = [];
    const v = document.querySelector("#mpGraph");
    v.addEventListener("scroll", () => window.focusScrolls.push([v.scrollLeft, v.scrollTop]));
  });
  await move(maya, progress([["event-1", 100, 180], ["event-2", 2000, 180]]));
  await inside(teacher, action("event-1")); await inside(teacher, action("event-2"));
  const final = await view(teacher);
  expect(final.zoom).toBeLessThan(0.8);
  const min = await teacher.locator("#mpGraph").evaluate(v => Math.max(0.1, Math.min(v.clientWidth / 2800, v.clientHeight / 2800, 1)));
  expect(final.zoom).toBeGreaterThanOrEqual(min - 0.001);
  const scrolls = await teacher.evaluate(() => window.focusScrolls);
  expect(scrolls.length).toBeLessThanOrEqual(2); // owner zoom focal-point restoration, then one union pan
});

test("proposal selection is retained; selected additions focus and same-preview viewport survives recreation", async ({ classroom }) => {
  const teacher = await classroom.actor(), imported = await createImported(teacher);
  const maya = await classroom.actor("maya"), liam = await classroom.actor("liam");
  await join(maya, imported.joinCode); await join(liam, imported.joinCode);
  await phase(teacher, "initial_proposals"); await tab(teacher, "proposals");
  await expect(maya.locator("#mpSubmitPuzzleButton")).toBeVisible();
  await placeAgent(maya); await maya.locator("#mpSubmitPuzzleButton").click();
  const preview = "#mpProposalList .mp-submission-board-viewport";
  await expect(teacher.locator(preview)).toHaveCount(1);
  const mayaId = await teacher.locator("#mpProposalList .mp-submission-board-review").getAttribute("data-proposal-id");
  await teacher.locator('#mpProposalList input[type="range"]').fill("70");
  const review = teacher.locator("#mpProposalList .mp-submission-board-review");
  await expect(review).toHaveAttribute("data-user-zoom", "0.7");
  const fitted = Number(await review.getAttribute("data-fit-scale"));
  const maximum = Number(await review.getAttribute("data-max-scale"));
  await expect.poll(async () => Number((await view(teacher, preview)).zoom)).toBeCloseTo(fitted + (maximum - fitted) * 0.7, 6);
  await teacher.locator(preview).evaluate(v => { v.scrollLeft = 320; v.scrollTop = 400; });
  const before = await view(teacher, preview);
  // A hidden recreation must keep the same viewport state until it is visible.
  await teacher.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await tab(teacher, "solution");
  await teacher.locator("#mpRefreshButton").click();
  await tab(teacher, "proposals");
  await expect.poll(async () => { const v = await view(teacher, preview); return [v.left, v.top, v.zoom]; }).toEqual([before.left, before.top, before.zoom]);
  await placeAgent(liam, "event-2"); await liam.locator("#mpSubmitPuzzleButton").click();
  await expect(teacher.locator("#mpProposalList")).toContainText("liam");
  await expect(teacher.locator("#mpProposalList .mp-submission-board-review")).toHaveAttribute("data-proposal-id", mayaId);
  await expect.poll(async () => { const v = await view(teacher, preview); return [v.left, v.top, v.zoom]; }).toEqual([before.left, before.top, before.zoom]);
  await maya.locator("#puzzleBoardViewport").evaluate(v => { v.scrollLeft = 1200; v.scrollTop = 1400; });
  await placeAgent(maya, "event-2"); await maya.locator("#mpSubmitPuzzleButton").click();
  await expect(teacher.locator("#mpProposalList .mp-submission-board-review")).not.toHaveAttribute("data-proposal-id", mayaId);
  await inside(teacher, '#mpProposalList .event-graph-cluster[data-event-id="event-2"] .event-action-node', preview);
  expect(Number((await view(teacher, preview)).zoom)).toBeLessThanOrEqual(Number(before.zoom));
  const saved = await view(teacher, preview);
  await teacher.locator("#mpRefreshButton").click();
  await expect.poll(async () => { const v = await view(teacher, preview); return [v.left, v.top, v.zoom]; }).toEqual([saved.left, saved.top, saved.zoom]);
});

test("pure focus calculations validate bounds and preserve exact pan-first scales", async () => {
  const fs = require("node:fs"), path = require("node:path");
  const code = fs.readFileSync(path.resolve(__dirname, "../../client/graphs/geometry.js"), "utf8");
  const { graphFocusAdjustment: focus, unionFocusRects: union } = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  const viewport = { left: 0, top: 0, width: 400, height: 300 };
  expect(focus({ left: -100, top: 20, width: 100, height: 100 }, viewport, 0.8, 0.1)).toEqual({ zoom: 0.8, dx: -116, dy: 0 });
  expect(focus({ left: 20, top: 20, width: 100, height: 100 }, viewport, 0.8, 0.1)).toEqual({ zoom: 0.8, dx: 0, dy: 0 });
  expect(focus({ left: 0, top: 0, width: 800, height: 600 }, viewport, 1, 0.5).zoom).toBe(0.5);
  expect(focus({ left: 0, top: 0, width: 1, height: 1 }, viewport, 0.05, 0.1).zoom).toBe(0.05);
  expect(focus({ left: NaN, top: 0, width: 1, height: 1 }, viewport, 1, 0.1)).toBeNull();
  expect(focus({ left: 0, top: 0, width: 0, height: 0 }, { ...viewport, width: 0 }, 1, 0.1)).toBeNull();
  expect(union([{ left: -20, top: -10, width: 20, height: 10 }, { left: 30, top: 40, width: 10, height: 10 }])).toEqual({ left: -20, top: -10, right: 40, bottom: 50, width: 60, height: 60 });
  expect(union([{ left: Infinity, top: 0, width: 1, height: 1 }])).toBeNull();
  expect(focus({ left: 20, top: 20, width: 10, height: 10 }, viewport, 3, 0.1, 16, 2.4).zoom).toBe(2.4);
  expect(focus({ left: 20, top: 20, width: 0, height: 0 }, viewport, 1, 0.1)).toEqual({ zoom: 1, dx: 0, dy: 0 });
  expect(union([{ left: 1e308, top: 0, width: 1e308, height: 1 }])).toBeNull();
});

test("oversized remote connection fits its loose endpoint and path within existing zoom limits", async ({ classroom }) => {
  const { teacher, maya } = await setup(classroom);
  const board = progress([["event-1", 100, 180]],
    [{ slotId: "event-1:agent", pieceId: "event-2:agent", mode: "connected" }],
    [{ pieceId: "event-2:agent", left: "2100px", top: "1700px" }]);
  await move(maya, board, [{ source: "event-1:action", target: "event-2:agent", label: "does" }]);
  await inside(teacher, action("event-1"));
  await inside(teacher, '#mpSharedPuzzleBoard .board-piece[data-argument-id="event-2:agent"]');
  await inside(teacher, '#mpSharedPuzzleBoard path[data-edge-id="event-1:agent"]');
  const final = await view(teacher);
  expect(final.zoom).toBeLessThan(0.8);
  expect(final.zoom).toBeGreaterThanOrEqual(0.1);
});

test("proposal preview stays mounted during pointer pan and reveals a selected resubmission after release", async ({ classroom }) => {
  const teacher = await classroom.actor(), imported = await createImported(teacher);
  const maya = await classroom.actor("maya"); await join(maya, imported.joinCode);
  await phase(teacher, "initial_proposals"); await tab(teacher, "proposals");
  await expect(maya.locator("#mpSubmitPuzzleButton")).toBeVisible();
  await placeAgent(maya); await maya.locator("#mpSubmitPuzzleButton").click();
  const viewport = teacher.locator("#mpProposalList .mp-submission-board-viewport");
  await expect(viewport).toHaveCount(1);
  await viewport.evaluate(v => { v.dataset.panAudit = "original"; v.scrollLeft = 400; v.scrollTop = 400; });
  await viewport.scrollIntoViewIfNeeded();
  const bounds = await viewport.boundingBox();
  await teacher.mouse.move(bounds.x + 10, bounds.y + 100); await teacher.mouse.down();
  await expect(viewport).toHaveClass(/panning/);
  const before = await view(teacher, "#mpProposalList .mp-submission-board-viewport");
  await maya.locator("#puzzleBoardViewport").evaluate(v => { v.scrollLeft = 1200; v.scrollTop = 1400; });
  await placeAgent(maya, "event-2");
  const received = teacher.waitForResponse(r => r.url().endsWith(`/api/games/${imported.id}`) && r.status() === 200);
  await maya.locator("#mpSubmitPuzzleButton").click(); await received;
  await expect(viewport).toHaveAttribute("data-pan-audit", "original");
  await expect(viewport).toHaveClass(/panning/);
  expect(await view(teacher, "#mpProposalList .mp-submission-board-viewport")).toEqual(before);
  await teacher.mouse.up();
  await expect(viewport).not.toHaveAttribute("data-pan-audit", "original");
  await inside(teacher, '#mpProposalList .event-graph-cluster[data-event-id="event-2"] .event-action-node', "#mpProposalList .mp-submission-board-viewport");
});

test("reopening an existing game establishes a baseline instead of focusing additions made while away", async ({ classroom }) => {
  const { teacher, maya } = await setup(classroom);
  await teacher.locator("#mpGraph").evaluate(v => { v.scrollLeft = 0; v.scrollTop = 0; });
  const before = await view(teacher);
  await teacher.locator("#mpHomeNavButton").click();
  await expect(teacher.locator("#mpHomeView")).toBeVisible();
  await move(maya, progress([["event-2", 1500, 1600]]));
  await teacher.locator("#mpMyGamesNavButton").click();
  await teacher.locator("#mpGameList .mp-game-card").filter({ hasText: "Regression story" }).getByRole("button", { name: /Open Game|Continue/ }).click();
  await tab(teacher, "shared");
  await expect(teacher.locator(action("event-2"))).toHaveCount(1);
  await teacher.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const after = await view(teacher);
  expect([after.left, after.top, after.zoom]).toEqual([before.left, before.top, before.zoom]);
});

test("explicit Refresh retains draft viewport when incoming graph content cannot yet be rendered safely", async ({ classroom }) => {
  const { maya, imported } = await setup(classroom);
  await placeAgent(maya, "event-1", true);
  await maya.locator("#mpGraph").evaluate(v => { v.scrollLeft = 1000; v.scrollTop = 1200; });
  const before = await view(maya);
  let release;
  const heldPoll = new Promise(resolve => { release = resolve; });
  await maya.route(`**/api/games/${imported.id}`, async route => {
    if (route.request().headers()["if-none-match"]) await heldPoll;
    await route.continue();
  });
  try {
    await move(maya, progress([["event-1", 1500, 1600]],
      [{ slotId: "event-1:agent", pieceId: "event-1:agent", mode: "placed" }]),
      [{ source: "event-1:action", target: "event-1:agent", label: "does" }]);
    const received = maya.waitForResponse(r => r.url().endsWith(`/api/games/${imported.id}`)
      && !r.request().headers()["if-none-match"] && r.status() === 200);
    await maya.locator("#mpRefreshButton").click(); await received;
    await expect(maya.locator("#mpToastMessage")).toContainText("refreshed");
    await maya.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const after = await view(maya);
    expect([after.left, after.top, after.zoom]).toEqual([before.left, before.top, before.zoom]);
    expect(await maya.evaluate(() => window.exportPuzzleProgress().placedEvents[0].left)).not.toBe("1500px");
  } finally { release(); await maya.unrouteAll({ behavior: "wait" }); }
});
