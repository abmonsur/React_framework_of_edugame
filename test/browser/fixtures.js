"use strict";

const { test: base, expect } = require("@playwright/test");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../..");

// Each test owns a fresh real server and store. PORT=0 asks the OS for a free
// port. Never import server.js here: importing it also seeds/saves its store.
const test = base.extend({
  classroom: async ({ browser }, use, testInfo) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "mosaic-browser-"));
    const storePath = path.join(directory, "game_store.json");
    const contexts = [];
    const pageErrors = [];
    let logs = "";
    const server = spawn(process.execPath, [path.join(ROOT, "server.js")], {
      cwd: ROOT,
      env: { ...process.env, PORT: "0", GAME_STORE_PATH: storePath },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let startupTimer;
    try {
      const baseURL = await new Promise((resolve, reject) => {
        startupTimer = setTimeout(() => reject(new Error(`Server startup timed out:\n${logs}`)), 15_000);
        server.stdout.on("data", chunk => {
          logs += chunk.toString();
          const match = logs.match(/server listening at (http:\/\/localhost:\d+)/);
          if (match) resolve(match[1]);
        });
        server.stderr.on("data", chunk => { logs += chunk.toString(); });
        server.once("error", reject);
        server.once("exit", code => reject(new Error(`Server exited (${code}):\n${logs}`)));
      });
      clearTimeout(startupTimer);
      await use({
        baseURL,
        async page() {
          const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1000 } });
          contexts.push(context);
          context.on("page", page => page.on("pageerror", error => pageErrors.push(error.message)));
          const page = await context.newPage();
          await page.goto("/");
          await expect(page.locator("#mpShowLoginButton")).toBeVisible();
          return page;
        },
        async actor(username = "teacher", password = username === "teacher" ? "teacher123" : "student123") {
          const page = await this.page();
          await login(page, username, password);
          return page;
        },
      });
      expect(pageErrors, "Uncaught browser exceptions").toEqual([]);
    } finally {
      clearTimeout(startupTimer);
      // The Playwright runner captures traces/screenshots for these contexts.
      // Always proceed with server cleanup even if a browser already closed.
      await Promise.allSettled(contexts.map(context => context.close()));
      if (server.exitCode === null && server.signalCode === null) {
        await new Promise(resolve => {
          const timer = setTimeout(() => { server.kill("SIGKILL"); }, 3000);
          server.once("exit", () => { clearTimeout(timer); resolve(); });
          server.kill("SIGTERM");
        });
      }
      if (testInfo.status !== testInfo.expectedStatus) {
        await testInfo.attach("server.log", { body: logs, contentType: "text/plain" });
      }
      await fs.rm(directory, { recursive: true, force: true });
    }
  },
});

async function login(page, username, password) {
  await page.locator("#mpShowLoginButton").click();
  const form = page.locator("#mpLoginForm");
  await form.getByLabel("Username").fill(username);
  await form.getByLabel("Password").fill(password);
  await form.getByRole("button", { name: "Login", exact: true }).click();
  await expect(page.locator("#mpUserBadge")).toContainText(username);
  await expect(page.locator("#mpHomeView")).toBeVisible();
}

async function register(page, username, role) {
  await page.locator("#mpShowRegisterButton").click();
  const form = page.locator("#mpRegisterForm");
  await form.getByLabel("Username").fill(username);
  await form.getByLabel("Password").fill("baseline123");
  await form.getByLabel("Role").selectOption(role);
  await form.getByRole("button", { name: "Create account" }).click();
  await expect(page.locator("#mpUserBadge")).toContainText(username);
  await expect(page.locator("#mpHomeView")).toBeVisible();
}

// API helpers prepare later-phase fixtures and verify persisted results. The
// browser actions being tested still use the UI and its normal HTTP requests.
async function api(page, route, body, method = body === undefined ? "GET" : "POST") {
  const token = await page.evaluate(() => sessionStorage.getItem("mpToken"));
  const response = await page.request.fetch(`/api${route}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    ...(body === undefined ? {} : { data: body }),
  });
  expect(response.ok(), `${method} ${route}: ${await response.text()}`).toBeTruthy();
  return response.json();
}

async function game(page) {
  const id = await page.evaluate(() => sessionStorage.getItem("mpGameId"));
  expect(id, "A game is open").toBeTruthy();
  return (await api(page, `/games/${id}`)).game;
}

async function tab(page, name) {
  await page.locator(`#mpWorkspaceTabs [data-workspace-tab="${name}"]`).click();
}

async function join(page, code = "RIVER7") {
  await page.locator("#mpHomeNavButton").click();
  await page.locator('#mpJoinGameForm [name="joinCode"]').fill(code);
  await page.locator("#mpJoinGameForm").getByRole("button", { name: /Join Game/ }).click();
  await expect(page.locator("#mpGameWorkspace")).toBeVisible();
  await expect(page.locator("#mpJoinCode")).toHaveText(code);
}

async function openSample(page) {
  await page.locator("#mpMyGamesNavButton").click();
  await page.locator("#mpGameList").getByRole("button", { name: /Open Game|Continue/ }).first().click();
  await expect(page.locator("#mpJoinCode")).toHaveText("RIVER7");
}

async function phase(page, name) {
  const current = await game(page);
  await api(page, `/games/${current.id}/phase`, { phase: name });
  await page.locator("#mpRefreshButton").click();
  await expect.poll(async () => (await game(page)).phase).toBe(name);
  await expect(page.locator("#mpPhaseProgress")).toContainText({
    setup: "Reading", initial_proposals: "Initial Proposals",
    collaborative_construction: "Collaborative Construction", scoring_discussion: "Scoring",
    corrections: "Corrections", final_results: "Final Results",
  }[name]);
}

function storedZip(files) {
  const locals = [], directory = [];
  let offset = 0;
  for (const [name, contents] of Object.entries(files)) {
    const filename = Buffer.from(name), data = Buffer.from(contents);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(filename.length, 26);
    locals.push(local, filename, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(filename.length, 28); central.writeUInt32LE(offset, 42);
    directory.push(central, filename);
    offset += local.length + filename.length + data.length;
  }
  const central = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(central.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, end]);
}

function storyZip(eventCount = 2) {
  return storedZip({
    "story.txt": "Ada carries a basket in the garden. Ben opens the gate in the morning.",
    "events.json": JSON.stringify([
      { id: "event-1", trigger: "carries", description: "Ada carries a basket in the garden.", agent: ["Ada"], patient: ["basket"], location: "garden", scene_index: 0 },
      { id: "event-2", trigger: "opens", description: "Ben opens the gate in the morning.", agent: ["Ben"], patient: ["gate"], time: "morning", scene_index: 1 },
      ...(eventCount > 2 ? [{ id: "event-3", trigger: "reads", description: "Cara reads a book.", agent: ["Cara"], patient: ["book"], location: "library", time: "evening", scene_index: 2 }] : []),
    ]),
    "images/scene0.png": Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGNQaDgARAwQCgAkDgWBfAdHdAAAAABJRU5ErkJggg==", "base64"),
  });
}

async function createImported(page, eventCount = 2) {
  await page.locator('#mpCreateGameForm [name="title"]').fill("Regression story");
  await page.locator('#mpCreateGameForm [name="zipFile"]').setInputFiles({ name: "story.zip", mimeType: "application/zip", buffer: storyZip(eventCount) });
  await page.locator("#mpCreateGameForm").getByRole("button", { name: /Create Game/ }).click();
  await expect(page.locator("#mpGameTitle")).toHaveText("Regression story");
  return game(page);
}

async function drag(page, source, target, offset = null) {
  await target.scrollIntoViewIfNeeded();
  await source.scrollIntoViewIfNeeded();
  const from = await source.boundingBox(), to = await target.boundingBox();
  expect(from).toBeTruthy(); expect(to).toBeTruthy();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + (offset?.x ?? to.width / 2), to.y + (offset?.y ?? to.height / 2), { steps: 16 });
  await page.mouse.up();
}

async function placeAgent(page, eventId = "event-1", shared = false) {
  const viewport = page.locator(shared ? "#mpGraph" : "#puzzleBoardViewport");
  const board = page.locator(shared ? "#mpSharedPuzzleBoard" : "#puzzleBoard");
  const events = page.locator(shared ? "#mpSharedPuzzleEventColumn" : "#puzzleEventColumn");
  const argumentsPanel = page.locator(shared ? "#mpSharedPuzzleArgumentColumn" : "#puzzleArgumentColumn");
  if (await board.evaluate(element => element.classList.contains("initial-proposal-grid"))) {
    await events.locator(`[data-event-id="${eventId}"]`).click();
  } else {
    await drag(page, events.locator(`[data-event-id="${eventId}"]`), viewport, { x: 170, y: 150 });
  }
  const cluster = board.locator(`.event-graph-cluster[data-event-id="${eventId}"]`);
  await expect(cluster).toBeVisible();
  const discussion = page.locator("#mpChatToggleButton");
  const restoreDiscussion = shared && await discussion.isVisible()
    && await discussion.getAttribute("aria-expanded") === "true";
  // The existing floating discussion may cover lower argument cards.
  if (restoreDiscussion) await discussion.click();
  await drag(page, argumentsPanel.locator(`.argument-piece[data-argument-id="${eventId}:agent"]`), cluster.locator(`[data-accept-argument-id="${eventId}:agent"]`));
  await expect(cluster.locator(`.dropzone .argument-piece[data-argument-id="${eventId}:agent"]`)).toBeVisible();
  if (restoreDiscussion) await discussion.click();
}

module.exports = { test, expect, login, register, api, game, tab, join, openSample, phase, createImported, drag, placeAgent };
