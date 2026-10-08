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

for (const username of ["teacher", "maya"]) {
  test(`${username} explicit Refresh updates server UI, shows feedback and preserves game/tab/draft; polling stays conditional`, async ({ classroom }) => {
    const teacher = await classroom.actor();
    await openSample(teacher);
    const student = await classroom.actor("maya");
    await join(student);
    await phase(teacher, "scoring_discussion");
    const page = username === "teacher" ? teacher : student;
    const other = username === "teacher" ? student : teacher;
    await expect(page.locator('#mpWorkspaceTabs [data-workspace-tab="shared"]')).toBeVisible();
    await tab(page, "shared");
    const id = (await game(page)).id;
    const token = await page.evaluate(() => sessionStorage.getItem("mpToken"));
    const draft = page.locator('#mpChatForm [name="message"]');
    await draft.fill("Unsent local message");
    await api(other, `/games/${id}/chat`, { message: "Server-side update" });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const fetched = page.waitForResponse(response => response.url().endsWith(`/api/games/${id}`)
        && !response.request().headers()["if-none-match"]);
      await page.locator("#mpRefreshButton").click();
      expect((await fetched).status()).toBe(200);
      await expect(page.locator("#mpToast")).toBeVisible();
      await expect(page.locator("#mpToastMessage")).toHaveText("Game refreshed.");
      await expect(page.locator("#mpRefreshButton")).toBeEnabled();
      await expect(page.locator("#mpChatLog")).toContainText("Server-side update");
      await expect(draft).toHaveValue("Unsent local message");
      await expect(page.locator('#mpWorkspaceTabs [data-workspace-tab="shared"]')).toHaveClass(/active/);
      await expect(page.locator("#mpGameWorkspace")).toBeVisible();
      expect(await page.evaluate(() => sessionStorage.getItem("mpToken"))).toBe(token);
      expect((await game(page)).id).toBe(id);
      await page.locator("#mpToastClose").click();
    }
    const canvas = await page.locator("#mpGraph .mp-graph-canvas").elementHandle();
    const poll = await page.waitForResponse(response => response.url().endsWith(`/api/games/${id}`) && response.status() === 304);
    expect(poll.request().headers()["if-none-match"]).toBeTruthy();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await canvas.evaluate(el => el.isConnected)).toBe(true);
    await expect(page.locator("#mpToast")).toBeHidden();
    await expect(draft).toHaveValue("Unsent local message");
  });
}

for (const pendingEdit of [true, false]) {
 test(`Refresh response older than ${pendingEdit ? "pending" : "just-saved"} puzzle edits preserves event-2 work`, async ({ classroom }) => {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  const maya = await classroom.actor("maya");
  await join(maya, imported.joinCode);
  await phase(teacher, "initial_proposals");
  await expect(maya.locator("#mpSubmitPuzzleButton")).toBeVisible();
  // Establish a current server snapshot after the phase transition.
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
    expect(response.status()).toBe(200);
    expect(route.request().headers()["if-none-match"]).toBeUndefined();
    entered();
    await gate;
    await route.fulfill({ response });
  });
  let releaseSave;
  try {
    await maya.locator("#mpRefreshButton").click();
    await pending;
    const firstEvent = pendingEdit ? "event-1" : "event-2";
    await placeAgent(maya, firstEvent);
    await expect.poll(async () => (await game(maya)).puzzleProgress?.slots.some(slot => slot.slotId === `${firstEvent}:agent`)).toBe(true);
    // Hold the next save: the board has legitimate newer local edits while
    // the held game state still contains the first saved progress snapshot.
    if (pendingEdit) {
      const saveGate = new Promise(resolve => { releaseSave = resolve; });
      await maya.route(`**/api/games/${imported.id}/puzzle-progress`, async route => {
        await saveGate;
        await route.continue();
      });
      await placeAgent(maya, "event-2");
    }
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

}

test("explicit Refresh preserves an active agent drag and the drag can finish normally", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  const maya = await classroom.actor("maya");
  await join(maya, imported.joinCode);
  await phase(teacher, "initial_proposals");
  await expect(maya.locator("#mpSubmitPuzzleButton")).toBeVisible();
  await placeAgent(maya, "event-2");
  await expect.poll(async () => (await game(maya)).puzzleProgress?.slots.some(slot => slot.slotId === "event-2:agent")).toBe(true);
  const board = await maya.locator('#puzzleBoard .event-graph-cluster[data-event-id="event-2"]').elementHandle();
  const piece = maya.locator('#puzzleBoard .dropzone .argument-piece[data-argument-id="event-2:agent"]');
  await piece.scrollIntoViewIfNeeded();
  const from = await piece.boundingBox();
  await maya.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await maya.mouse.down();
  await maya.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2 + 5, { steps: 3 });
  try {
    await expect(maya.locator(".story-argument-drag-chip")).toBeVisible();
    await expect(piece).toBeVisible();
    // Keyboard activation lets the actual navbar button fire while the mouse
    // remains held in a real pointer drag; a mouse click would finish it first.
    await maya.locator("#mpRefreshButton").evaluate(button => button.focus({ preventScroll: true }));
    await maya.keyboard.press("Enter");
    await expect(maya.locator("#mpToastMessage")).toHaveText("Game refreshed.");
    await expect(maya.locator("#mpToast")).toBeVisible();
    expect(await board.evaluate(el => el.isConnected)).toBe(true);
    await expect(maya.locator(".story-argument-drag-chip")).toBeVisible();
    await expect(piece).toBeVisible();
    const slot = maya.locator('#puzzleBoard [data-accept-argument-id="event-2:agent"]');
    const to = await slot.boundingBox();
    await maya.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  } finally {
    await maya.mouse.up();
  }
  await expect(maya.locator('#puzzleBoard .dropzone .argument-piece[data-argument-id="event-2:agent"]')).toBeVisible();
});

test("Refresh updates roster while unsaved event-2 work exists; request failure preserves work and permits retry", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  const maya = await classroom.actor("maya");
  await join(maya, imported.joinCode);
  await phase(teacher, "initial_proposals");
  await expect(maya.locator("#mpSubmitPuzzleButton")).toBeVisible();
  let releaseSave, releasePoll;
  const saveGate = new Promise(resolve => { releaseSave = resolve; });
  const pollGate = new Promise(resolve => { releasePoll = resolve; });
  let fail = false;
  await maya.route(`**/api/games/${imported.id}/puzzle-progress`, async route => {
    await saveGate;
    await route.continue();
  });
  await maya.route(`**/api/games/${imported.id}`, async route => {
    if (route.request().headers()["if-none-match"]) {
      await pollGate;
      await route.continue();
    } else if (fail) {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Refresh test unavailable" }) });
    } else {
      await route.continue();
    }
  });
  try {
    await placeAgent(maya, "event-2");
    const local = await maya.evaluate(() => window.exportPuzzleProgress());
    expect((await game(maya)).puzzleProgress?.slots || []).toHaveLength(0);
    const liam = await classroom.actor("liam");
    await join(liam, imported.joinCode);
    await maya.locator("#mpRefreshButton").click();
    await expect(maya.locator("#mpToastMessage")).toHaveText("Game refreshed.");
    await expect(maya.locator("#mpToast")).toBeVisible();
    await expect(maya.locator("#mpHeaderPlayerCount")).toHaveText("2");
    await maya.locator("#mpHeaderPlayersButton").click();
    await expect(maya.locator("#mpHeaderPlayersCard")).toBeVisible();
    await expect(maya.locator("#mpHeaderPlayersList")).toContainText("liam");
    expect(await maya.evaluate(() => window.exportPuzzleProgress())).toEqual(local);
    fail = true;
    await maya.locator("#mpRefreshButton").click();
    await expect(maya.locator("#mpToastMessage")).toHaveText("Refresh test unavailable");
    await expect(maya.locator("#mpToast")).toBeVisible();
    await expect(maya.locator("#mpRefreshButton")).toBeEnabled();
    await expect(maya.locator("#mpGameWorkspace")).toBeVisible();
    await expect(maya.locator('#mpWorkspaceTabs [data-workspace-tab="proposals"]')).toHaveClass(/active/);
    expect((await game(maya)).id).toBe(imported.id);
    expect(await maya.evaluate(() => window.exportPuzzleProgress())).toEqual(local);
    fail = false;
    await maya.locator("#mpRefreshButton").click();
    await expect(maya.locator("#mpToastMessage")).toHaveText("Game refreshed.");
    await expect(maya.locator("#mpRefreshButton")).toBeEnabled();
    await expect(maya.locator('#puzzleBoard .dropzone .argument-piece[data-argument-id="event-2:agent"]')).toBeVisible();
  } finally {
    releaseSave();
    releasePoll();
    await maya.unrouteAll({ behavior: "wait" });
  }
});

test("Refresh reconciles server chat while retaining unsubmitted collaborative board work", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  const maya = await classroom.actor("maya");
  await join(maya, imported.joinCode);
  await phase(teacher, "collaborative_construction");
  await expect(maya.locator("#mpSubmitCollaborativeMoveButton")).toBeVisible();
  let releasePoll;
  const pollGate = new Promise(resolve => { releasePoll = resolve; });
  await maya.route(`**/api/games/${imported.id}`, async route => {
    if (route.request().headers()["if-none-match"]) await pollGate;
    await route.continue();
  });
  try {
    await placeAgent(maya, "event-2", true);
    const local = await maya.evaluate(() => window.exportPuzzleProgress());
    const cluster = await maya.locator('#mpSharedPuzzleBoard .event-graph-cluster[data-event-id="event-2"]').elementHandle();
    expect((await game(maya)).collaborativePuzzleProgress?.slots || []).toHaveLength(0);
    await api(teacher, `/games/${imported.id}/chat`, { message: "Teacher update during local construction" });
    await maya.locator("#mpRefreshButton").click();
    await expect(maya.locator("#mpToast")).toBeVisible();
    await expect(maya.locator("#mpToastMessage")).toHaveText("Game refreshed.");
    await expect(maya.locator("#mpChatLog")).toContainText("Teacher update during local construction");
    expect(await cluster.evaluate(el => el.isConnected)).toBe(true);
    expect(await maya.evaluate(() => window.exportPuzzleProgress())).toEqual(local);
    await expect(maya.locator('#mpWorkspaceTabs [data-workspace-tab="shared"]')).toHaveClass(/active/);
    await maya.locator("#mpToastClose").click();
    releasePoll();
    const poll = await maya.waitForResponse(response => response.url().endsWith(`/api/games/${imported.id}`) && response.status() === 304);
    expect(poll.request().headers()["if-none-match"]).toBeTruthy();
    await maya.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await cluster.evaluate(el => el.isConnected)).toBe(true);
    expect(await maya.evaluate(() => window.exportPuzzleProgress())).toEqual(local);
    await expect(maya.locator("#mpToast")).toBeHidden();
    await maya.locator("#mpSubmitCollaborativeMoveButton").click();
    await expect.poll(async () => (await game(maya)).sharedEdges.length).toBe(1);
  } finally {
    releasePoll();
    await maya.unrouteAll({ behavior: "wait" });
  }
});
