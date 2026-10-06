"use strict";

const { test, expect, api, game, tab, join, phase, createImported, drag, placeAgent } = require("./fixtures");

test("teacher import and solution; private progress, connection, submission and resubmission", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  await expect(teacher.locator("#mpAssignedTexts")).toContainText("Ada carries a basket");
  await tab(teacher, "solution");
  await expect(teacher.locator("#puzzleBoardTitle")).toContainText("Teacher Solution Board");
  await expect(teacher.locator("#puzzleBoard img").first()).toBeVisible();
  await expect(teacher.locator("#mpSubmitPuzzleButton")).toBeHidden();
  await expect(teacher.locator("#puzzleBoard")).toContainText("Ada");
  await expect(teacher.locator("#newPuzzleButton")).toBeHidden();

  const maya = await classroom.actor("maya"), liam = await classroom.actor("liam");
  await join(maya, imported.joinCode); await join(liam, imported.joinCode);
  await tab(teacher, "players");
  await expect(teacher.locator("#mpPlayerList")).toContainText("maya");
  await expect(teacher.locator("#mpPlayerList")).toContainText("liam");
  await teacher.locator("#mpNextPhaseButton").click();
  await expect(maya.locator("#mpSubmitPuzzleButton")).toBeVisible();
  await expect(maya.locator('#mpWorkspaceTabs [data-workspace-tab="solution"]')).toBeHidden();
  await expect(maya.locator("#mpChatPanel")).toBeHidden();
  await placeAgent(maya);

  // Place a loose patient and connect it using the same pointer interaction as
  // a player. Preserve the difference between placed and connected slots.
  await drag(maya, maya.locator('#puzzleArgumentColumn .argument-piece[data-argument-id="event-1:patient"]'), maya.locator("#puzzleBoardViewport"), { x: 320, y: 420 });
  await drag(maya, maya.locator('#puzzleBoard .argument-edge-label[data-edge-id="event-1:patient"]'), maya.locator('#puzzleBoard .board-piece[data-argument-id="event-1:patient"]'));
  await expect.poll(async () => (await game(maya)).puzzleProgress?.slots.map(slot => `${slot.slotId}:${slot.mode}`)).toContain("event-1:patient:connected");
  const saved = (await game(maya)).puzzleProgress;
  await maya.reload();
  await expect(maya.locator("#mpHomeView")).toBeVisible();
  await maya.locator("#mpMyGamesNavButton").click();
  await maya.locator("#mpGameList .mp-game-card").filter({ hasText: "Regression story" }).getByRole("button", { name: /Continue/ }).click();
  await expect(maya.locator('#puzzleBoard .dropzone .argument-piece[data-argument-id="event-1:agent"]')).toBeVisible();
  await expect(maya.locator('#puzzleBoard .board-piece[data-argument-id="event-1:patient"]')).toBeVisible();
  expect((await game(maya)).puzzleProgress.slots).toEqual(saved.slots);
  await maya.locator("#mpSubmitPuzzleButton").click();
  await expect(maya.locator("#mpStatus")).toContainText("Initial proposal submitted");
  let proposals = (await game(maya)).proposals;
  expect(proposals).toHaveLength(1);
  const firstId = proposals[0].id;
  expect((await game(liam)).proposals).toHaveLength(0);
  expect((await game(liam)).goldEdges).toHaveLength(0);
  await expect(teacher.locator("#mpProposalList")).toContainText("maya");

  await placeAgent(maya, "event-2");
  await maya.locator("#mpSubmitPuzzleButton").click();
  await expect.poll(async () => (await game(maya)).proposals[0]?.id).not.toBe(firstId);
  proposals = (await game(maya)).proposals;
  expect(proposals).toHaveLength(1);
  expect(proposals[0].metadata.filledCount).toBe(3);
  await expect.poll(async () => (await game(teacher)).proposals[0]?.id).toBe(proposals[0].id);
  await expect(teacher.locator("#mpProposalList")).toContainText("maya");
  await teacher.locator("#mpProposalList").getByRole("button", { name: "Score submission", exact: true }).click();
  await expect(teacher.locator("#mpStatus")).toContainText("Scored maya's submission");
  expect((await game(teacher)).proposals[0].score).toBeTruthy();
});

test("shared construction, turn locking, cross-client updates, undo and teacher reset", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  const maya = await classroom.actor("maya"), liam = await classroom.actor("liam");
  await join(maya, imported.joinCode); await join(liam, imported.joinCode);
  await phase(teacher, "collaborative_construction");
  await expect(maya.locator("#mpSubmitCollaborativeMoveButton")).toBeVisible();
  await expect(liam.locator("#mpSubmitCollaborativeMoveButton")).toBeHidden();
  await expect(liam.locator("#mpTurnSummary")).toContainText("maya");
  await placeAgent(maya, "event-1", true);
  await maya.locator("#mpSubmitCollaborativeMoveButton").click();
  await expect(liam.locator("#mpSubmitCollaborativeMoveButton")).toBeVisible();
  await expect(maya.locator("#mpSubmitCollaborativeMoveButton")).toBeHidden();
  await expect(liam.locator('#mpSharedPuzzleBoard .dropzone .argument-piece[data-argument-id="event-1:agent"]')).toBeVisible();
  await expect.poll(async () => (await game(teacher)).sharedEdges.length).toBe(1);
  expect((await game(teacher)).sharedEdges[0]).toMatchObject({ source: "event-1:action", target: "event-1:agent", label: "does" });

  liam.once("dialog", dialog => dialog.accept());
  await liam.locator("#mpResetConstructionButton").click();
  await expect(maya.locator("#mpSubmitCollaborativeMoveButton")).toBeVisible();
  await expect.poll(async () => (await game(teacher)).sharedEdges.length).toBe(0);
  await expect(liam.locator('#mpSharedPuzzleBoard .dropzone .argument-piece[data-argument-id="event-1:agent"]')).toHaveCount(0);

  await placeAgent(maya, "event-2", true);
  await maya.locator("#mpSubmitCollaborativeMoveButton").click();
  await expect.poll(async () => (await game(teacher)).sharedEdges.length).toBe(1);
  teacher.once("dialog", dialog => dialog.accept());
  await teacher.locator("#mpResetConstructionButton").click();
  await expect.poll(async () => (await game(teacher)).sharedEdges.length).toBe(0);
  await expect(maya.locator("#mpSubmitCollaborativeMoveButton")).toBeVisible();
  await expect(teacher.locator("#mpSubmitCollaborativeMoveButton")).toBeHidden();
  await expect(maya.locator('#mpSharedPuzzleBoard .dropzone .argument-piece')).toHaveCount(0);
});

async function expectDecodedImage(image, source) {
  await expect(image).toHaveCount(1);
  await expect(image).toHaveAttribute("src", source);
  await expect.poll(() => image.evaluate(img => ({
    decoded: img.naturalWidth > 0 && img.naturalHeight > 0,
    visible: img.getBoundingClientRect().width > 0 && img.getBoundingClientRect().height > 0,
  }))).toEqual({ decoded: true, visible: true });
}

test("canonical scene zero image survives construction to scoring; missing image stays a placeholder", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  expect(imported.puzzleData.events[0].scene_index).toBe(0);
  expect(imported.puzzleData.events[0].sceneLabel).toBeUndefined();
  const source = imported.puzzleData.scenes[0].image_data_url;
  expect(source).toMatch(/^data:image\/png;base64,/);
  const maya = await classroom.actor("maya");
  await join(maya, imported.joinCode);
  await phase(teacher, "collaborative_construction");
  await expect(maya.locator("#mpSubmitCollaborativeMoveButton")).toBeVisible();
  await placeAgent(maya, "event-1", true);
  const action = maya.locator('#mpSharedPuzzleBoard .event-graph-cluster[data-event-id="event-1"] .event-action-art img');
  // The puzzle renderer hydrates embedded image data into a Blob URL.
  await expectDecodedImage(action, /^(blob:|data:image\/png;base64,)/);
  const constructionBytes = await action.evaluate(async img =>
    Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())));
  expect(Buffer.from(constructionBytes)).toEqual(Buffer.from(source.split(",")[1], "base64"));
  await maya.locator("#mpSubmitCollaborativeMoveButton").click();
  await expect.poll(async () => (await game(teacher)).sharedEdges.length).toBe(1);
  await phase(teacher, "scoring_discussion");
  await tab(teacher, "shared");
  await expectDecodedImage(teacher.locator('#mpGraph [data-node-id="event-1:action"] img'), source);
  const missing = teacher.locator('#mpGraph [data-node-id="event-2:action"] .event-action-art');
  await expect(missing.locator("img")).toHaveCount(0);
  await expect(missing.locator("span")).toHaveText("Scene 2");
});

test("shared Mosaic Board uses native wheel scrolling and controls-only zoom, with pointer pan", async ({ classroom }) => {
  const teacher = await classroom.actor();
  await createImported(teacher);
  await phase(teacher, "scoring_discussion");
  await tab(teacher, "shared");
  const viewport = teacher.locator("#mpGraph");
  const slider = teacher.locator("#mpSharedGraphZoomSlider");
  await expect(viewport).toHaveClass(/mp-puzzle-shared-graph/);
  expect(await viewport.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  const zoom = await slider.inputValue();
  await viewport.hover();
  const before = await viewport.evaluate(el => el.scrollTop);
  await teacher.mouse.wheel(0, 220);
  await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBeGreaterThan(before);
  await expect(slider).toHaveValue(zoom);
  // Synthetic modifier events avoid Chromium's own page zoom while checking
  // that application listeners neither cancel wheel nor change graph scale.
  for (const modifier of [{}, { ctrlKey: true }, { metaKey: true }]) {
    const prevented = await viewport.evaluate((el, modifier) => {
      const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 120, ...modifier });
      el.dispatchEvent(event);
      return event.defaultPrevented;
    }, modifier);
    expect(prevented).toBe(false);
    await expect(slider).toHaveValue(zoom);
  }
  await teacher.locator("#mpSharedGraphZoomOutButton").click();
  expect(Number(await slider.inputValue())).toBeLessThan(Number(zoom));
  await teacher.locator("#mpSharedGraphZoomInButton").click();
  await expect(slider).toHaveValue(zoom);
  await slider.fill("130");
  await expect(teacher.locator("#mpSharedGraphZoomValue")).toHaveText("130%");
  await teacher.locator("#mpSharedGraphResetZoomButton").click();
  await expect(slider).toHaveValue("100");
  await viewport.evaluate(el => { el.scrollTop = 450; el.scrollLeft = 600; });
  await viewport.scrollIntoViewIfNeeded();
  const bounds = await viewport.boundingBox();
  const panBefore = await viewport.evaluate(el => el.scrollTop);
  // At this offset the left viewport margin is empty board background.
  await teacher.mouse.move(bounds.x + 15, bounds.y + 150);
  await teacher.mouse.down();
  await teacher.mouse.move(bounds.x + 15, bounds.y + 240, { steps: 12 });
  await teacher.mouse.up();
  await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBeLessThan(panBefore);
  await expect(slider).toHaveValue("100");
});
