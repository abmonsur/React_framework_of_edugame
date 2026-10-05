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
