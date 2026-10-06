"use strict";

const { test, expect, api, game, tab, join, openSample, phase, createImported, placeAgent } = require("./fixtures");

test("teacher submissions and student graph/event/source lenses, zoom and pan", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  const maya = await classroom.actor("maya"), liam = await classroom.actor("liam");
  await join(maya, imported.joinCode); await join(liam, imported.joinCode);
  await phase(teacher, "initial_proposals");
  for (const student of [maya, liam]) {
    await expect(student.locator("#mpSubmitPuzzleButton")).toBeVisible();
    await placeAgent(student);
    await student.locator("#mpSubmitPuzzleButton").click();
    await expect(student.locator("#mpStatus")).toContainText("Initial proposal submitted");
  }
  await phase(teacher, "collaborative_construction");
  await tab(teacher, "lenses");
  await expect(teacher.locator("#mpLensesPanel")).toContainText("Player submissions");
  await expect(teacher.locator("#mpLensesPanel")).toContainText("maya");
  await expect(teacher.locator("#mpLensesPanel")).toContainText("liam");
  await expect(teacher.locator("#mpLensesPanel .mp-submission-board-viewport")).toBeVisible();

  await expect(maya.locator('#mpWorkspaceTabs [data-workspace-tab="lenses"]')).toBeVisible();
  await tab(maya, "lenses");
  const panel = maya.locator("#mpLensesPanel");
  await expect(panel.getByRole("button", { name: "Graph lens", exact: false })).toBeVisible();
  await expect(panel).toContainText("maya"); await expect(panel).toContainText("liam");
  await expect(panel.locator("svg").first()).toBeVisible();
  await expect(panel).toContainText("Ada");
  const slider = panel.locator(".mp-graph-zoom-slider");
  await slider.fill("80");
  await expect(panel.locator(".mp-graph-zoom-label")).toHaveText("80%");
  const viewport = panel.locator(".mp-graph-zoom-viewport");
  await viewport.hover();
  const before = await viewport.evaluate(el => el.scrollTop);
  await maya.mouse.wheel(0, 150);
  await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBeGreaterThanOrEqual(before);
  const bounds = await viewport.boundingBox();
  const scrollBeforeDrag = await viewport.evaluate(el => el.scrollTop);
  await maya.mouse.move(bounds.x + 20, bounds.y + 120);
  await maya.mouse.down();
  await maya.mouse.move(bounds.x + 20, bounds.y + 200, { steps: 12 });
  await maya.mouse.up();
  await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBeLessThanOrEqual(scrollBeforeDrag);

  await panel.getByRole("button", { name: "Event lens", exact: false }).click();
  await expect(panel.locator(".mp-event-lens-list button")).toHaveCount(2);
  await panel.locator(".mp-event-lens-list button").filter({ hasText: "opens" }).click();
  await expect(panel.locator(".mp-event-lens-list button.active")).toContainText("opens");
  await expect(panel.locator("svg").first()).toBeVisible();
  await panel.getByRole("button", { name: "Source lens", exact: false }).click();
  await expect(panel).toContainText("Ada carries a basket");
  await expect(panel.getByRole("button", { name: "All submissions", exact: false })).toHaveCount(0);
});

test("sample graph scoring, discussion/chat, owner approvals, hints and completed results", async ({ classroom }) => {
  const teacher = await classroom.actor();
  await openSample(teacher);
  const maya = await classroom.actor("maya"), liam = await classroom.actor("liam"), noah = await classroom.actor("noah");
  await join(maya); await join(liam); await join(noah);
  await phase(teacher, "scoring_discussion");
  await expect(teacher.locator("#mpScoringSummary")).toContainText("F1");
  await expect(teacher.locator("#mpIssueList")).toContainText("Leader");
  await tab(teacher, "shared");
  await expect(teacher.locator("#mpGraph .mp-node").first()).toBeVisible();
  await tab(teacher, "results");
  const choices = teacher.locator("#mpIssueList [data-discussion-focus]");
  const focusId = await choices.last().getAttribute("data-discussion-focus");
  await choices.last().click();
  await expect.poll(async () => (await game(maya)).discussion.focusEventId).toBe(focusId);
  const liamId = (await api(liam, "/me")).user.id;
  await teacher.locator("#mpDiscussionLeaderSelect").selectOption(liamId);
  await expect.poll(async () => (await game(maya)).discussion.leaderUserId).toBe(liamId);

  await maya.locator('#mpChatForm [name="message"]').fill("The spill should pollute the river.");
  await maya.locator("#mpChatForm").getByRole("button", { name: "Send" }).click();
  await expect(liam.locator("#mpChatLog")).toContainText("The spill should pollute the river.");
  await expect(liam.locator("#mpChatLog [data-chat-delete-id]")).toHaveCount(0);
  await teacher.locator("#mpChatLog").getByRole("button", { name: "Delete chat from maya" }).click();
  await expect(liam.locator("#mpChatLog")).not.toContainText("The spill should pollute the river.");

  await phase(teacher, "corrections");
  await expect(maya.locator('#mpWorkspaceTabs [data-workspace-tab="corrections"]')).toBeVisible();
  for (const page of [maya, liam, noah]) await tab(page, "corrections");
  await maya.locator("#mpHintToggle").check();
  await maya.locator('[data-choice-id="cc-spill-label"][data-option-id="pollutes"]').click();
  await expect(maya.locator("#mpCorrectionList")).toContainText("approvals 1/3");
  await expect(liam.locator("#mpCorrectionList").getByRole("button", { name: "Approve", exact: true })).toBeVisible();
  await liam.locator("#mpCorrectionList").getByRole("button", { name: "Approve", exact: true }).click();
  await expect(liam.locator("#mpCorrectionList")).toContainText("approvals 2/3");
  expect((await game(teacher)).sharedEdges.find(edge => edge.id === "e-start-2").label).toBe("protects");
  await noah.locator("#mpCorrectionList").getByRole("button", { name: "Approve", exact: true }).click();
  await expect.poll(async () => (await game(teacher)).sharedEdges.find(edge => edge.id === "e-start-2").label).toBe("pollutes");
  await expect(noah.locator("#mpCorrectionList")).toContainText("Hint penalty: 3; score: 7");
  await phase(teacher, "final_results");
  await expect(teacher.locator("#mpFinalResults")).toContainText("Correction points: 7");
  await expect(teacher.locator("#mpFinalResults")).toContainText("Hint penalties: 3");
  for (const name of ["maya", "liam", "noah"]) await expect(teacher.locator("#mpFinalResults")).toContainText(name);
  await expect(maya.locator("#mpSubmitCollaborativeMoveButton")).toBeHidden();
  teacher.once("dialog", dialog => dialog.accept());
  await teacher.locator("#mpEndGameButton").click();
  await expect(teacher.locator("#mpHomeView")).toBeVisible();
  await teacher.locator("#mpMyGamesNavButton").click();
  await expect(teacher.locator("#mpPastGamesList")).toContainText("River");
  await expect(teacher.locator("#mpGameList .mp-game-card")).toHaveCount(0);
});

test("sample shared graph draws visible arrows when first opened @known-defect", async ({ classroom }, testInfo) => {
  testInfo.annotations.push({ type: "known-defect", description: "Shared graph paths are measured while their panel is hidden, producing zero-sized arrows on initial tab opening. Application code intentionally unchanged." });
  const teacher = await classroom.actor();
  await openSample(teacher);
  await phase(teacher, "scoring_discussion");
  await tab(teacher, "shared");
  await expect(teacher.locator("#mpGraph .mp-node").first()).toBeVisible();
  await testInfo.attach("graph-geometry", {
    body: JSON.stringify(await teacher.locator("#mpGraph .mp-edge-line").evaluateAll(paths => paths.map(edge => ({ path: edge.getAttribute("d"), width: edge.getBoundingClientRect().width, height: edge.getBoundingClientRect().height }))), null, 2),
    contentType: "application/json",
  });
  await expect(teacher.locator("#mpGraph .mp-edge-line").first()).toBeVisible();
});
