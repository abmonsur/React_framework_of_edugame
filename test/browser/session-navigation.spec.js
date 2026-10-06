"use strict";

const { test, expect, login, register, api, game, join, openSample, tab, phase, createImported, placeAgent } = require("./fixtures");

for (const role of ["teacher", "student"]) {
  test(`${role} registration, login errors, reload and logout`, async ({ classroom }) => {
    const page = await classroom.page();
    const username = `baseline_${role}`;
    await register(page, username, role);
    await expect(page.locator(role === "teacher" ? "#mpCreateGameForm" : "#mpJoinGameForm")).toBeVisible();
    await expect(page.locator(role === "teacher" ? "#mpJoinGameForm" : "#mpCreateGameForm")).toBeHidden();
    await page.reload();
    await expect(page.locator("#mpUserBadge")).toContainText(username);
    await expect(page.locator("#mpGameWorkspace")).toBeHidden();
    await page.locator("#mpLogoutButton").click();
    await expect(page.locator("#mpAuthView")).toBeVisible();

    await page.locator("#mpShowLoginButton").click();
    const form = page.locator("#mpLoginForm");
    await form.getByLabel("Username").fill(username);
    await form.getByLabel("Password").fill("incorrect");
    await form.getByRole("button", { name: "Login", exact: true }).click();
    await expect(page.locator("#mpLoginDialogStatus")).toContainText("Invalid username or password");
    await form.getByLabel("Password").fill("baseline123");
    await form.getByRole("button", { name: "Login", exact: true }).click();
    await expect(page.locator("#mpUserBadge")).toContainText(username);
    await expect(page.locator("#mpHomeView")).toBeVisible();
    await page.locator("#mpLogoutButton").click();
    await page.reload();
    await expect(page.locator("#mpAuthView")).toBeVisible();
  });
}

test("Home/My Games, invalid join retry, reopening, and leaving during polling", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const student = await classroom.actor("maya");
  await expect(teacher.locator("#mpCreateGameForm")).toBeVisible();
  await openSample(teacher);
  await teacher.locator("#mpHomeNavButton").click();
  await expect(teacher.locator("#mpHomeView")).toBeVisible();
  await expect(teacher.locator("#mpGameWorkspace")).toBeHidden();

  await student.locator('#mpJoinGameForm [name="joinCode"]').fill("INVALID");
  await student.locator("#mpJoinGameForm").getByRole("button", { name: /Join Game/ }).click();
  await expect(student.locator("#mpStatus")).toContainText(/join code|not found/i);
  await expect(student.locator("#mpJoinGameForm").getByRole("button", { name: /Join Game/ })).toBeEnabled();
  await join(student);
  await expect(student.locator("#mpNextPhaseButton")).toBeHidden();
  await student.locator("#mpMyGamesNavButton").click();
  await expect(student.locator("#mpMyGamesView")).toBeVisible();
  await expect(student.locator("#mpGameWorkspace")).toBeHidden();
  await student.locator("#mpGameList").getByRole("button", { name: /Continue/ }).first().click();
  await expect(student.locator("#mpGameWorkspace")).toBeVisible();

  // Hold a real poll response in flight, leave, then deliver it. A late response
  // must not reopen the game or replace the Home view.
  const id = (await game(student)).id;
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const pending = new Promise(resolve => { entered = resolve; });
  await student.route(`**/api/games/${id}`, async route => {
    // Force a full response: a 304 would return without rendering even if the
    // application's stale-response guard were broken.
    const headers = route.request().headers();
    delete headers["if-none-match"];
    const response = await route.fetch({ headers });
    entered();
    await gate;
    await route.fulfill({ response });
  });
  try {
    await pending;
    await student.locator("#mpHomeNavButton").click();
  } finally {
    release();
  }
  await student.unrouteAll({ behavior: "wait" });
  await expect(student.locator("#mpHomeView")).toBeVisible();
  await expect(student.locator("#mpGameWorkspace")).toBeHidden();
});

test("expired server session returns to login without affecting another context", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const student = await classroom.actor("maya");
  await join(student);
  await api(student, "/logout", {});
  await student.locator("#mpRefreshButton").click();
  await expect(student.locator("#mpAuthView")).toBeVisible();
  await expect(student.locator("#mpGameWorkspace")).toBeHidden();
  await expect(teacher.locator("#mpUserBadge")).toContainText("teacher");
  await expect(teacher.locator("#mpHomeView")).toBeVisible();
  await login(student, "maya", "student123");
});

test("Refresh updates changed HTTP state and preserves session, game, tab and chat draft; polling 304 is a no-op", async ({ classroom }) => {
  const teacher = await classroom.actor();
  await openSample(teacher);
  await phase(teacher, "scoring_discussion");
  await tab(teacher, "shared");
  const id = (await game(teacher)).id;
  const token = await teacher.evaluate(() => sessionStorage.getItem("mpToken"));
  const draft = teacher.locator('#mpChatForm [name="message"]');
  await draft.fill("Unsent local message");
  await api(teacher, `/games/${id}/chat`, { message: "Server-side update" });
  await teacher.locator("#mpRefreshButton").click();
  await expect(teacher.locator("#mpStatus")).toContainText("Game refreshed");
  await expect(teacher.locator("#mpChatLog")).toContainText("Server-side update");
  await expect(draft).toHaveValue("Unsent local message");
  await expect(teacher.locator('#mpWorkspaceTabs [data-workspace-tab="shared"]')).toHaveClass(/active/);
  await expect(teacher.locator("#mpGameWorkspace")).toBeVisible();
  expect(await teacher.evaluate(() => sessionStorage.getItem("mpToken"))).toBe(token);
  expect((await game(teacher)).id).toBe(id);

  const canvas = await teacher.locator("#mpGraph .mp-graph-canvas").elementHandle();
  const unchanged = teacher.waitForResponse(response => response.url().endsWith(`/api/games/${id}`) && response.status() === 304);
  await teacher.locator("#mpRefreshButton").click();
  const response = await unchanged;
  expect(response.request().headers()["if-none-match"]).toBeTruthy();
  await expect(teacher.locator("#mpStatus")).toContainText("Game refreshed");
  // Explicit 304 repaint is deliberately deferred because of the draft race
  // covered below. Preserve the existing no-op until reconciliation is safe.
  expect(await canvas.evaluate(el => el.isConnected)).toBe(true);
  const poll = await teacher.waitForResponse(response => response.url().endsWith(`/api/games/${id}`) && response.status() === 304);
  expect(poll.request().headers()["if-none-match"]).toBeTruthy();
  expect(await canvas.evaluate(el => el.isConnected)).toBe(true);
  await expect(draft).toHaveValue("Unsent local message");
});

test("unchanged Refresh arriving after a progress save preserves newer unsaved puzzle edits", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  const maya = await classroom.actor("maya");
  await join(maya, imported.joinCode);
  await phase(teacher, "initial_proposals");
  await expect(maya.locator("#mpSubmitPuzzleButton")).toBeVisible();
  // Warm the client's conditional GET after the phase transition.
  await maya.locator("#mpRefreshButton").click();
  await expect(maya.locator("#mpStatus")).toContainText("Game refreshed");
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const pending = new Promise(resolve => { entered = resolve; });
  let releasePolls;
  const pollGate = new Promise(resolve => { releasePolls = resolve; });
  let heldRefresh = false;
  await maya.route(`**/api/games/${imported.id}`, async route => {
    if (heldRefresh) {
      await pollGate;
      await route.continue();
      return;
    }
    heldRefresh = true;
    const response = await route.fetch();
    expect(response.status()).toBe(304);
    expect(route.request().headers()["if-none-match"]).toBeTruthy();
    entered();
    await gate;
    await route.fulfill({ response });
  });
  let releaseSave;
  try {
    await maya.locator("#mpRefreshButton").click();
    await pending;
    await placeAgent(maya);
    await expect.poll(async () => (await game(maya)).puzzleProgress?.slots.some(slot => slot.slotId === "event-1:agent")).toBe(true);
    // Hold the next save: the board has legitimate newer local edits while
    // the held game state still contains the first saved progress snapshot.
    const saveGate = new Promise(resolve => { releaseSave = resolve; });
    await maya.route(`**/api/games/${imported.id}/puzzle-progress`, async route => {
      await saveGate;
      await route.continue();
    });
    await placeAgent(maya, "event-2");
    const localProgress = await maya.evaluate(() => window.exportPuzzleProgress());
    const board = await maya.locator("#puzzleBoard .event-graph-cluster").first().elementHandle();
    release();
    await expect(maya.locator("#mpStatus")).toContainText("Game refreshed");
    expect(await maya.evaluate(() => window.exportPuzzleProgress())).toEqual(localProgress);
    expect(await board.evaluate(el => el.isConnected)).toBe(true);
    await expect(maya.locator('#puzzleBoard .dropzone .argument-piece[data-argument-id="event-2:agent"]')).toBeVisible();
  } finally {
    release();
    releaseSave?.();
    releasePolls();
    await maya.unrouteAll({ behavior: "wait" });
  }
});
