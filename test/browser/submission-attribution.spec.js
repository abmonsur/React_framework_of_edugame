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
          const piece = [...graph.querySelectorAll("[data-submission-placed-piece-id]")].find(el => path.dataset.placementTarget
            ? el.dataset.submissionPlacementTarget === path.dataset.placementTarget
            : el.dataset.submissionPlacedPieceId === path.dataset.targetPieceId);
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
    await expect(teacher.locator(`${panel} .mp-submission-board-zoom-controls button`).first()).toBeEnabled();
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
    await expect(student.locator("#mpStatus")).toContainText("Initial proposal submitted");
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
    await expect(student.locator("#mpStatus")).toContainText("Initial proposal submitted");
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

// A real imported story reproduces the vertically stacked WHEN conflict.
function attributionZip(exact = false) {
  const events = Array.from({ length: 8 }, (_, i) => ({
    id: `event-${i + 1}`, trigger: i === (exact ? 3 : 6) ? (exact ? "deliver" : "changes") : "observes",
    agent: ["Researchers"], patient: [i === (exact ? 3 : 6) ? "AI data centers" : "systems"],
    time: exact ? (i === 3 ? "data center" : "another AI data centers") : (i === 6 ? "a day" : "another data center"), scene_index: 0,
  }));
  const files = { "story.txt": "Researchers observe systems. Event 7 changes AI data centers in a day.", "events.json": JSON.stringify(events) };
  const locals = [], directory = []; let offset = 0;
  for (const [name, contents] of Object.entries(files)) {
    const filename = Buffer.from(name), data = Buffer.from(contents), local = Buffer.alloc(30), central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(filename.length, 26);
    central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(filename.length, 28); central.writeUInt32LE(offset, 42);
    locals.push(local, filename, data); directory.push(central, filename); offset += local.length + filename.length + data.length;
  }
  const central = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(2, 8); end.writeUInt16LE(2, 10); end.writeUInt32LE(central.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, end]);
}

for (const scenario of ["different WHEN and shared PATIENT", "mixed consensus and conflict", "Event 4 Maya/Noah conflict"]) test(`placement endpoints: ${scenario}`, async ({ classroom }, testInfo) => {
  const mixed = scenario === "mixed consensus and conflict", exact = scenario.startsWith("Event 4");
  const teacher = await classroom.actor();
  await teacher.locator('#mpCreateGameForm [name="title"]').fill("Event 7 attribution");
  await teacher.locator('#mpCreateGameForm [name="zipFile"]').setInputFiles({ name: "attribution.zip", mimeType: "application/zip", buffer: attributionZip(exact) });
  await teacher.locator("#mpCreateGameForm").getByRole("button", { name: /Create Game/ }).click();
  await expect(teacher.locator("#mpGameTitle")).toHaveText("Event 7 attribution");
  const imported = await game(teacher), students = [];
  for (const name of (exact ? ["maya", "liam", "noah"] : mixed ? ["maya", "noah", "liam"] : ["maya", "liam"])) {
    const student = await classroom.actor(name); await join(student, imported.joinCode); students.push(student);
  }
  await phase(teacher, "initial_proposals");
  for (const [index, student] of students.entries()) {
    if (exact && index === 1) continue;
    await expect(student.locator("#mpSubmitPuzzleButton")).toBeVisible();
    await student.evaluate(({ index, mixed, exact }) => {
      const progress = window.exportPuzzleProgress();
      const event = exact ? "event-4" : "event-7";
      progress.slots = [
        ...(!exact || index === 2 ? [{ slotId: `${event}:patient`, pieceId: `${event}:patient`, mode: "placed" }] : []),
        { slotId: `${event}:time`, pieceId: (mixed ? index === 1 : index === 0) ? "event-1:time" : `${event}:time`, mode: "placed" },
      ];
      window.applyPuzzleProgress(progress);
    }, { index, mixed, exact });
    await student.locator("#mpSubmitPuzzleButton").click();
    await expect(student.locator("#mpStatus")).toContainText("Initial proposal submitted");
  }
  await show(teacher);
  const count = exact ? 3 : students.length * 2;
  await expect(teacher.locator(paths)).toHaveCount(count);
  const check = async () => {
    const data = await snapshot(teacher); verifyColors(data);
    expect(data.pieces).toHaveLength(3);
    const patient = data.pieces.find(p => p.value === "AI data centers");
    expect(patient.contributors).toHaveLength(exact ? 1 : students.length);
    const time = data.pieces.filter(p => p.value !== "AI data centers");
    expect(time.map(p => p.value).sort()).toEqual(exact ? ["another AI data centers", "data center"] : ["a day", "another data center"]);
    let geometry;
    await expect.poll(async () => {
      geometry = await teacher.locator(paths).evaluateAll(elements => elements.map(path => {
      const graph = path.closest(".mp-submission-argument-graph"), ctm = path.getScreenCTM();
      if (!ctm || !path.getAttribute("d") || !path.getTotalLength()) return null;
      const piece = [...graph.querySelectorAll("[data-submission-placed-piece-id]")].find(el => path.dataset.placementTarget ? el.dataset.submissionPlacementTarget === path.dataset.placementTarget : el.dataset.submissionPlacedPieceId === path.dataset.targetPieceId);
      const length = path.getTotalLength(), point = path.getPointAtLength(length).matrixTransform(ctm), previous = path.getPointAtLength(Math.max(0, length - 3)).matrixTransform(ctm), rect = piece?.getBoundingClientRect();
      return { name: path.getAttribute("aria-label"), key: path.dataset.placementTarget, x: point.x, y: point.y,
        value: piece?.querySelector("strong")?.textContent, bounds: rect && { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
        dx: point.x - previous.x, dy: point.y - previous.y, markerOrient: document.getElementById(path.getAttribute("marker-end").slice(5, -1)).getAttribute("orient") };
      }));
      return geometry.length === count && geometry.every(Boolean);
    }).toBe(true);
    const when = geometry.filter(e => e.name.includes("happens when"));
    expect(when).toHaveLength(exact ? 2 : students.length);
    expect(new Set(when.map(e => e.key)).size).toBe(2);
    expect(new Set(when.map(e => e.y)).size).toBe(2);
    for (const edge of when) {
      expect(edge.name).toContain(edge.value);
      // Only the first card has an unobstructed top edge. Lower cards
      // receive an inward diagonal at their exposed source-facing corner.
      expect(edge.dy).toBeGreaterThan(0);
      if (Math.abs(edge.y - edge.bounds.top) < 0.1) {
        expect(edge.x).toBeGreaterThan(edge.bounds.left);
        expect(edge.x).toBeLessThan(edge.bounds.right);
        expect(Math.abs(edge.dx)).toBeLessThan(edge.dy * 0.2);
      } else {
        expect(edge.x).toBeCloseTo(edge.bounds.right, 1);
        expect(edge.y).toBeGreaterThan(edge.bounds.top);
        expect(edge.y).toBeLessThan(edge.bounds.top + (edge.bounds.bottom - edge.bounds.top) / 3);
        expect(edge.dx).toBeLessThan(0);
        expect(Math.abs(edge.dy / edge.dx)).toBeGreaterThan(0.4);
        expect(Math.abs(edge.dy / edge.dx)).toBeLessThan(2.5);
      }
      expect(edge.markerOrient).toBe("auto");
      const expected = exact ? (edge.name.startsWith("maya") ? "another AI data centers" : "data center") : mixed ? (edge.name.startsWith("noah") ? "another data center" : "a day") : (edge.name.startsWith("maya") ? "another data center" : "a day");
      expect(edge.value).toBe(expected);
      const card = data.pieces.find(p => p.value === expected);
      expect(card.contributors.map(c => c.name)).toContain(edge.name.split(" — ")[0]);
    }
    const shared = data.edges.filter(e => e.title.includes("acts on")); verifyLanes({ edges: shared }, exact ? 1 : students.length);
    await expect(teacher.locator(`${panel} .argument-edge-label`).filter({ hasText: "happens when" })).toHaveCount(1);
    await expect(teacher.locator(`${panel} .argument-edge-label`).filter({ hasText: "acts on" })).toHaveCount(1);
    const wrapper = teacher.locator(`${panel} .mp-comparison-piece-stack.has-conflicts`);
    expect(await wrapper.evaluate(el => getComputedStyle(el).borderTopColor)).toBe("rgb(203, 213, 225)");
    return data;
  };
  const initial = await check();
  const review = teacher.locator(`${panel} .mp-all-submissions-puzzle-review`);
  await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText("0%");
  const fit = Number(await review.getAttribute("data-fit-scale"));
  expect(fit).toBeGreaterThan(0); expect(fit).toBeLessThan(1);
  const slider = teacher.locator(`${panel} .mp-graph-zoom-slider`);
  await expect(slider).toHaveAttribute("min", "0"); await expect(slider).toHaveAttribute("max", "100");
  await expect(teacher.locator(`${panel} .mp-submission-board-zoom-controls button`).first()).toBeDisabled();
  await teacher.locator("#mpChatToggleButton").click();
  for (const zoom of [100, 80, 60, 50]) {
    await teacher.locator(`${panel} .mp-graph-zoom-slider`).fill(String(zoom));
    await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText(`${zoom}%`);
    await check();
    expect(Number(await review.getAttribute("data-fit-scale"))).toBe(fit);
    await expect.poll(() => teacher.locator(`${panel} .mp-submission-argument-graph`).getAttribute("data-submission-board-zoom").then(Number)).toBeCloseTo(fit + (1.5 - fit) * zoom / 100, 6);
    await teacher.locator(`${panel} .event-action-node`).filter({ hasText: exact ? "deliver" : "changes" }).evaluate(el => el.scrollIntoView({ block: "center", inline: "center" }));
    await teacher.screenshot({ path: testInfo.outputPath(`event-${exact ? 4 : 7}-${zoom}.png`) });
  }
  await slider.fill("0"); await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText("0%");
  await check();
  expect(Number(await teacher.locator(`${panel} .mp-submission-argument-graph`).getAttribute("data-submission-board-zoom"))).toBeCloseTo(fit, 6);
  await expect(teacher.locator(`${panel} .mp-submission-board-zoom-controls button`).first()).toBeDisabled();
  await teacher.locator("#mpRefreshButton").click(); await check();
  await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText("0%");
  await teacher.locator(`${panel} .mp-submission-board-zoom-controls button`).nth(1).click();
  await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText("10%");
  await slider.fill("50"); await check();
  const viewport = teacher.locator(`${panel} .mp-submission-board-viewport`);
  await viewport.hover(); await teacher.mouse.wheel(0, 120); await check();
  const rect = await viewport.boundingBox();
  await teacher.mouse.move(rect.x + 15, rect.y + 90); await teacher.mouse.down();
  await teacher.mouse.move(rect.x + 15, rect.y + 140, { steps: 8 }); await teacher.mouse.up(); await check();
  await teacher.setViewportSize({ width: 1280, height: 900 }); await check();
  for (let i = 0; i < 2; i++) {
    await teacher.locator("#mpRefreshButton").click(); const next = await check();
    expect([next.markers, next.rows, next.labels, next.edges.length]).toEqual([initial.markers, initial.rows, initial.labels, count]);
  }
  await api(students[0], `/games/${imported.id}/chat`, { message: "Placement endpoint polling" });
  await teacher.waitForResponse(r => r.url().endsWith(`/api/games/${imported.id}`) && r.status() === 200);
  const polled = await check(); expect(polled.pieces).toEqual(initial.pieces);
  await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText("50%");
  expect(Number(await review.getAttribute("data-fit-scale"))).toBe(fit);
  expect(Number(await teacher.locator(`${panel} .mp-submission-argument-graph`).getAttribute("data-submission-board-zoom"))).toBeCloseTo(fit + (1.5 - fit) * 0.5, 6);
  expect([polled.markers, polled.rows, polled.labels]).toEqual([initial.markers, initial.rows, initial.labels]);
});

test("All Submissions initially fits every event and connection at user 0%, independent of actual scale", async ({ classroom }) => {
  const { teacher, students } = await setup(classroom, ["maya"]);
  await expect(students[0].locator("#mpSubmitPuzzleButton")).toBeVisible();
  await students[0].evaluate(() => {
    const progress = window.exportPuzzleProgress();
    progress.slots = ["event-1:agent", "event-2:agent"].map(id => ({ slotId: id, pieceId: id, mode: "placed" }));
    window.applyPuzzleProgress(progress);
  });
  await students[0].locator("#mpSubmitPuzzleButton").click();
  await expect(students[0].locator("#mpStatus")).toContainText("Initial proposal submitted");
  await show(teacher); verifyColors(await snapshot(teacher));
  await expect(teacher.locator(`${panel} .event-graph-cluster`)).toHaveCount(2);
  await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText("0%");
  const review = teacher.locator(`${panel} .mp-all-submissions-puzzle-review`);
  const fit = Number(await review.getAttribute("data-fit-scale"));
  expect(fit).toBeGreaterThan(0); expect(fit).toBeLessThan(0.5);
  await expect.poll(() => review.evaluate(wrapper => {
    const viewport = wrapper.querySelector(".mp-submission-board-viewport").getBoundingClientRect();
    return [...wrapper.querySelectorAll(".event-action-node, .argument-branch > .argument-node, .argument-edge-label, path.argument-edge-line")].every(element => {
      const rect = element.getBoundingClientRect();
      return rect.left >= viewport.left - 1 && rect.right <= viewport.right + 1 && rect.top >= viewport.top - 1 && rect.bottom <= viewport.bottom + 1;
    });
  })).toBe(true);
  for (let i = 0; i < 5; i++) await teacher.locator(`${panel} .mp-submission-board-zoom-controls button`).nth(1).click();
  await expect(teacher.locator(`${panel} .mp-graph-zoom-label`)).toHaveText("50%");
  expect(Number(await teacher.locator(`${panel} .mp-submission-argument-graph`).getAttribute("data-submission-board-zoom"))).toBeCloseTo(fit + (1.5 - fit) * 0.5, 6);
  verifyColors(await snapshot(teacher));
});
