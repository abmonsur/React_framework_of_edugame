"use strict";

const { test, expect, login, register, api, game, join, openSample } = require("./fixtures");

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
