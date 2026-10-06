"use strict";
const { test, expect, api, game, tab, join, phase, createImported, placeAgent, register } = require("./fixtures");
const panel = "#mpLensesPanel";
const paths = `${panel} path[data-contributor-id]`;

async function setup(classroom, names) {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  const students = [];
  for (const name of names) {
    const student = await classroom.actor(name);
    await join(student, imported.joinCode); students.push(student);
  }
  await phase(teacher, "initial_proposals");
  return { teacher, students, imported };
}
async function show(teacher) {
  await phase(teacher, "collaborative_construction"); await tab(teacher, "lenses");
}
async function snapshot(page) {
  let data;
  await expect.poll(async () => {
    data = await page.locator(panel).evaluate(root => {
    const legends = Object.fromEntries([...root.querySelectorAll(".mp-unified-player-legend-item")].map(item =>
      [item.querySelector("strong").textContent, getComputedStyle(item.querySelector("i")).backgroundColor]));
    const edges = [...root.querySelectorAll("path[data-contributor-id]")].map(path => {
      const markerId = path.getAttribute("marker-end").slice(5, -1);
      const marker = document.getElementById(markerId);
      return { id: path.dataset.contributorId, name: path.getAttribute("aria-label").split(" — ")[0],
        color: getComputedStyle(path).stroke, markerColor: getComputedStyle(marker.querySelector("path")).fill,
        d: path.getAttribute("d"), title: path.querySelector("title").textContent,
        lane: Number(path.dataset.laneIndex), group: path.dataset.relationshipGroup || path.dataset.edgeId,
        attached: (() => {
          if (!path.dataset.targetPieceId) return true;
          const graph = path.closest(".mp-submission-argument-graph");
          const piece = [...graph.querySelectorAll("[data-submission-placed-piece-id]")].find(el => el.dataset.submissionPlacedPieceId === path.dataset.targetPieceId);
          const source = piece.closest(".event-graph-cluster").querySelector(".event-action-node");
          const ctm = path.getScreenCTM(), length = path.getTotalLength();
          if (!ctm || !path.getAttribute("d") || !length) return false;
          const distance = (point, element) => {
            const p = point.matrixTransform(ctm), rect = element.getBoundingClientRect();
            return Math.hypot(Math.max(rect.left - p.x, 0, p.x - rect.right), Math.max(rect.top - p.y, 0, p.y - rect.bottom));
          };
          const zoom = Number(graph.dataset.submissionBoardZoom || 1);
          return distance(path.getPointAtLength(0), source) <= 10 * zoom + 1 && distance(path.getPointAtLength(length), piece) <= 10 * zoom + 1;
        })() };
    });
    const pieces = [...root.querySelectorAll(".mp-all-submissions-puzzle-piece")].map(piece => ({
      id: piece.dataset.argumentId, value: piece.querySelector("strong")?.textContent || piece.textContent,
      contributors: [...piece.querySelectorAll(".mp-submission-contributor")].map(chip => ({
        id: chip.dataset.contributorId, name: chip.title, color: getComputedStyle(chip.querySelector("i")).backgroundColor,
      })),
    }));
    const stats = [...root.querySelectorAll(".mp-all-submissions-stat strong")].map(el => Number(el.textContent));
    const ids = [...document.querySelectorAll("[id]")].map(el => el.id);
    return { legends, edges, pieces, stats, duplicateIds: ids.filter((id, index) => ids.indexOf(id) !== index),
      labels: root.querySelectorAll(".argument-edge-label, .mp-all-submission-edge-label").length,
      markers: root.querySelectorAll("marker").length,
      rows: root.querySelectorAll(".mp-submission-contributors").length };
    });
    return data.edges.length > 0 && data.edges.every(edge => edge.d && edge.attached);
  }).toBe(true);
  return data;
}
function verifyColors(data) {
  for (const edge of data.edges) {
    expect(edge.color).toBe(data.legends[edge.name]); expect(edge.markerColor).toBe(edge.color);
    expect(edge.title).toContain(edge.name);
    expect(edge.attached, `${edge.name} connection endpoints attached`).toBe(true);
    expect(edge.d).not.toBe("M 0 0 C 0 0, 0 0, 0 0");
  }
  for (const piece of data.pieces) for (const contributor of piece.contributors)
    expect(contributor.color).toBe(data.legends[contributor.name]);
  expect(data.duplicateIds).toEqual([]);
}
function verifyLanes(data, count) {
  expect(data.edges).toHaveLength(count);
  expect(new Set(data.edges.map(edge => edge.d)).size).toBe(count);
  const curves = data.edges.map(edge => edge.d.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi).map(Number));
  for (const curve of curves) {
    expect(curve.slice(0, 2)).toEqual(curves[0].slice(0, 2));
    expect(curve.slice(-2)).toEqual(curves[0].slice(-2));
  }
  if (count === 3) for (let i = 2; i < 6; i++) expect((curves[0][i] + curves[2][i]) / 2).toBeCloseTo(curves[1][i], 6);
}

for (const count of [1, 2, 3]) test(`puzzle All Submissions: ${count} contributors retain grouped values, lane identity and legend colors`, async ({ classroom }, testInfo) => {
  const names = ["maya", "noah", "liam"].slice(0, count);
  const { teacher, students } = await setup(classroom, names);
  for (const student of students) {
    await expect(student.locator("#mpSubmitPuzzleButton")).toBeVisible();
    await placeAgent(student); await student.locator("#mpSubmitPuzzleButton").click();
    await expect(student.locator("#mpStatus")).toContainText("Initial proposal submitted");
    // Individual student and teacher proposal views must not gain attribution UI.
    expect(await student.locator(".mp-submission-contributors").count()).toBe(0);
  }
  await tab(teacher, "proposals");
  await expect(teacher.locator("#mpProposalList .mp-submission-board-review")).toHaveCount(1);
  expect(await teacher.locator("#mpProposalList [data-contributor-id]").count()).toBe(0);
  await show(teacher);
  await expect(teacher.locator(paths)).toHaveCount(count);
  await expect.poll(async () => (await snapshot(teacher)).edges.every(edge => edge.d)).toBe(true);
  const initial = await snapshot(teacher);
  verifyColors(initial); verifyLanes(initial, count);
  expect(initial.pieces).toHaveLength(1);
  expect(initial.pieces[0].value).toContain("Ada");
  expect(initial.pieces[0].contributors.map(item => item.name).sort()).toEqual(names.slice().sort());
  expect(initial.stats).toEqual([count, 1, count > 1 ? 1 : 0, 0]);
  expect(await teacher.locator(`${panel} .event-graph-cluster`).count()).toBe(1);
  expect(await teacher.locator(`${panel} .argument-edge-label`).filter({ hasText: "does" }).count()).toBe(1);
  for (let i = 0; i < 2; i++) {
    await teacher.locator("#mpRefreshButton").click();
    await expect(teacher.locator(paths)).toHaveCount(count);
    const next = await snapshot(teacher);
    expect(next.stats).toEqual(initial.stats); expect(next.edges.map(e => [e.id, e.lane])).toEqual(initial.edges.map(e => [e.id, e.lane]));
    expect(next.pieces).toEqual(initial.pieces); verifyColors(next);
    expect([next.markers, next.rows, next.labels]).toEqual([initial.markers, initial.rows, initial.labels]);
  }
  if (count === 3) {
    const slider = teacher.locator(`${panel} .mp-graph-zoom-slider`);
    if (await teacher.locator("#mpChatToggleButton").isVisible()) await teacher.locator("#mpChatToggleButton").click();
    const dismiss = teacher.getByRole("button", { name: "Dismiss", exact: true });
    if (await dismiss.isVisible()) await dismiss.click();
    for (const zoom of [100, 80, 60, 50]) {
      await slider.fill(String(zoom));
      await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText(`${zoom}%`);
      await teacher.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      verifyColors(await snapshot(teacher)); verifyLanes(await snapshot(teacher), count);
      await teacher.locator(`${panel} .mp-submission-board-viewport`).evaluate(v => {
        const cluster = v.querySelector(".event-graph-cluster"), r = cluster.getBoundingClientRect(), b = v.getBoundingClientRect();
        v.scrollLeft += r.left + r.width / 2 - b.left - v.clientWidth / 2;
        v.scrollTop += r.top + r.height / 2 - b.top - v.clientHeight / 2;
      });
      await teacher.locator(`${panel} .mp-all-submissions-preview`).screenshot({ path: testInfo.outputPath(`attribution-${zoom}.png`) });
    }
    await expect(teacher.locator(`${panel} .mp-submission-board-zoom-controls button`).first()).toBeDisabled();
    await teacher.locator(`${panel} .mp-submission-board-zoom-controls button`).nth(1).click();
    await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText("60%");
    await teacher.locator(`${panel} .mp-submission-board-zoom-controls button`).first().click();
    await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText("50%");
    const viewport = teacher.locator(`${panel} .mp-submission-board-viewport`);
    await slider.fill("100"); await viewport.hover();
    const before = await viewport.evaluate(v => v.scrollTop);
    await teacher.mouse.wheel(0, 120);
    await expect.poll(() => viewport.evaluate(v => v.scrollTop)).toBeGreaterThan(before);
    const rect = await viewport.boundingBox(), panBefore = await viewport.evaluate(v => v.scrollTop);
    await teacher.mouse.move(rect.x + 15, rect.y + 90); await teacher.mouse.down();
    await teacher.mouse.move(rect.x + 15, rect.y + 140, { steps: 8 }); await teacher.mouse.up();
    await expect.poll(() => viewport.evaluate(v => v.scrollTop)).toBeLessThan(panBefore);
    await tab(teacher, "shared"); await tab(teacher, "lenses");
    await expect(teacher.locator(paths)).toHaveCount(3); verifyColors(await snapshot(teacher));
  }
});

for (const count of [1, 2, 3]) test(`fallback All Submissions: ${count} contributors have distinct colored accessible paths`, async ({ classroom }) => {
  const { teacher, students, imported } = await setup(classroom, ["maya", "noah", "liam"].slice(0, count));
  for (const student of students) await api(student, `/games/${imported.id}/proposals`, {
    change: { action: "add", source: "event-1:action", target: "event-1:agent", label: "does" }, rationale: "Attribution regression",
  });
  await show(teacher);
  await expect(teacher.locator(`${panel} .mp-all-submissions-board`)).toBeVisible();
  await expect(teacher.locator(paths)).toHaveCount(count);
  const initial = await snapshot(teacher); verifyColors(initial); verifyLanes(initial, count);
  expect(initial.stats).toEqual([count, 0, 0, 0]);
  expect(await teacher.locator(`${panel} .mp-all-submission-edge-label`).count()).toBe(1);
  for (let i = 0; i < 2; i++) {
    await teacher.locator("#mpRefreshButton").click();
    await expect(teacher.locator(paths)).toHaveCount(count);
    const next = await snapshot(teacher); verifyColors(next);
    expect(next.edges.map(e => [e.id, e.lane, e.d])).toEqual(initial.edges.map(e => [e.id, e.lane, e.d]));
    expect(next.stats).toEqual(initial.stats);
    expect([next.markers, next.rows, next.labels]).toEqual([initial.markers, initial.rows, initial.labels]);
  }
});

test("same slot different values retain only actual contributors and unchanged conflict statistics", async ({ classroom }) => {
  const { teacher, students, imported } = await setup(classroom, ["maya", "noah", "liam"]);
  for (const [index, student] of students.entries()) {
    await expect(student.locator("#mpSubmitPuzzleButton")).toBeVisible();
    await placeAgent(student);
    if (index === 2) await student.evaluate(() => {
      const progress = window.exportPuzzleProgress();
      progress.slots[0].pieceId = "event-2:agent"; window.applyPuzzleProgress(progress);
    });
    await student.locator("#mpSubmitPuzzleButton").click();
  }
  await show(teacher); await expect(teacher.locator(paths)).toHaveCount(3);
  const data = await snapshot(teacher); verifyColors(data);
  expect(data.pieces).toHaveLength(2);
  expect(data.stats).toEqual([3, 1, 1, 1]);
  expect(data.pieces.find(p => p.id === "event-1:agent").contributors.map(c => c.name).sort()).toEqual(["maya", "noah"]);
  expect(data.pieces.find(p => p.id === "event-2:agent").contributors.map(c => c.name)).toEqual(["liam"]);
  expect(await teacher.locator(`${panel} .mp-comparison-piece-stack.has-conflicts`).count()).toBe(1);
  // A real polling-triggered update must recreate, rather than accumulate, markup.
  await api(students[0], `/games/${imported.id}/chat`, { message: "Attribution rerender" });
  await teacher.waitForResponse(r => r.url().endsWith(`/api/games/${imported.id}`) && r.status() === 200);
  await expect(teacher.locator(paths)).toHaveCount(3);
  const updated = await snapshot(teacher);
  expect(updated.pieces).toEqual(data.pieces);
  expect([updated.markers, updated.rows, updated.labels]).toEqual([data.markers, data.rows, data.labels]);
});

for (const puzzle of [false, true]) test(`large ${puzzle ? "puzzle" : "fallback"} relationship keeps a bounded bundle and identifies every contributor`, async ({ classroom }) => {
  const { teacher, students, imported } = await setup(classroom, ["maya", "noah", "liam"]);
  for (const name of ["extra-one", "extra-two"]) {
    const student = await classroom.page(); await register(student, name, "student");
    await join(student, imported.joinCode); students.push(student);
  }
  for (const student of students) {
    if (puzzle) {
      await expect(student.locator("#mpSubmitPuzzleButton")).toBeVisible();
      await placeAgent(student); await student.locator("#mpSubmitPuzzleButton").click();
    } else await api(student, `/games/${imported.id}/proposals`, {
      change: { action: "add", source: "event-1:action", target: "event-1:agent", label: "does" },
    });
  }
  await show(teacher); await expect(teacher.locator(paths)).toHaveCount(4);
  const data = await snapshot(teacher); verifyColors(data);
  expect(data.stats).toEqual(puzzle ? [5, 1, 1, 0] : [5, 0, 0, 0]);
  await expect(teacher.locator(`${panel} .mp-all-submission-edge-list .mp-submission-contributor`)).toHaveCount(5);
  if (puzzle) expect(data.pieces[0].contributors).toHaveLength(5);
  else {
    await expect(teacher.locator(`${panel} .mp-all-submission-edge-label title`)).toContainText("extra-two");
    await expect(teacher.locator(`${panel} .mp-all-submission-edge-label title`)).toContainText("first four");
  }
});
