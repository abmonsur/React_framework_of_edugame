"use strict";
const { test, expect, createImported, phase, tab, join, placeAgent } = require("./fixtures");

async function checkZoom(page, slider, label, board) {
  await expect(slider).toHaveAttribute("min", "0");
  await expect(slider).toHaveAttribute("max", "100");
  await expect(label).toHaveText("0%");
  await board.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const fit = Number(await board.getAttribute("data-fit-scale"));
  expect(fit).toBeGreaterThan(0); expect(fit).toBeLessThanOrEqual(1);
  await slider.locator("..").locator("button").filter({ hasText: "+" }).click();
  await expect(label).toHaveText("10%");
  await slider.locator("..").locator("button").first().click();
  await expect(label).toHaveText("0%");
  for (const percent of [80, 50, 0, 100]) {
    await slider.fill(String(percent));
    await expect(label).toHaveText(`${percent}%`);
    await expect.poll(() => board.evaluate(el => Number(el.style.getPropertyValue("--board-zoom") || el.querySelector(".mp-graph-zoom-content")?.style.transform.match(/[\d.]+/)?.[0]))).toBeCloseTo(fit + (1.5 - fit) * percent / 100, 4);
    expect(Number(await board.getAttribute("data-fit-scale"))).toBe(fit);
    const controls = slider.locator("..");
    if (percent === 0) await expect(controls.locator("button").first()).toBeDisabled();
    if (percent === 100) await expect(controls.locator("button").filter({ hasText: "+" })).toBeDisabled();
  }
}

test("private Mosaic and Collaborative Construction keep separate fitted user zoom", async ({ classroom }) => {
  const teacher = await classroom.actor();
  const imported = await createImported(teacher);
  const student = await classroom.actor("maya"); await join(student, imported.joinCode);
  await phase(teacher, "initial_proposals");
  await expect(student.locator("#puzzleZoomSlider")).toBeVisible();
  await checkZoom(student, student.locator("#puzzleZoomSlider"), student.locator("#puzzleZoomValue"), student.locator("#puzzleBoard"));
  await phase(teacher, "collaborative_construction"); await tab(teacher, "shared");
  await checkZoom(teacher, teacher.locator("#mpSharedGraphZoomSlider"), teacher.locator("#mpSharedGraphZoomValue"), teacher.locator("#mpSharedPuzzleBoard"));
  await teacher.locator("#mpSharedGraphZoomSlider").fill("50");
  await checkPinch(teacher, teacher.locator("#mpGraph"), 'return Number(el.querySelector("#mpSharedPuzzleBoard").style.getPropertyValue("--board-zoom"));');
  await teacher.locator("#mpSharedGraphZoomSlider").fill("50");
  await teacher.locator("#mpRefreshButton").click();
  await expect(teacher.locator("#mpSharedGraphZoomValue")).toHaveText("50%");
});

test("Graph and Event lens controls use their own fit baseline", async ({ classroom }) => {
  const teacher = await classroom.actor(); const imported = await createImported(teacher);
  const student = await classroom.actor("maya"); await join(student, imported.joinCode);
  await phase(teacher, "initial_proposals"); await placeAgent(student);
  await student.locator("#mpSubmitPuzzleButton").click(); await expect(student.locator("#mpStatus")).toContainText("Initial proposal submitted");
  await phase(teacher, "collaborative_construction"); await tab(student, "lenses");
  const panel = student.locator("#mpLensesPanel");
  for (const lens of ["Graph", "Event"]) {
    await panel.getByRole("button", { name: `${lens} lens`, exact: false }).click();
    await checkZoom(student, panel.locator(".mp-graph-zoom-slider"), panel.locator(".mp-graph-zoom-label"), panel.locator(".mp-graph-zoom-wrapper"));
    await panel.locator(".mp-graph-zoom-slider").fill("50");
    await checkPinch(student, panel.locator(".mp-graph-zoom-viewport"), 'return Number(el.querySelector(".mp-graph-zoom-content").style.transform.match(/[\\d.]+/)[0]);');
    await panel.locator(".mp-graph-zoom-slider").fill("50");
    await student.locator("#mpRefreshButton").click();
    await expect(panel.locator(".mp-graph-zoom-label")).toHaveText("50%");
  }
});

async function checkPinch(page, viewport, getScale) {
  const result = await viewport.evaluate(async (el, code) => {
    el.scrollLeft = 250; el.scrollTop = 300;
    const rect = el.getBoundingClientRect(), x = 120, y = 140;
    const scale = new Function("el", code);
    const old = scale(el);
    const point = { x: (el.scrollLeft + x) / old, y: (el.scrollTop + y) / old };
    el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -8, clientX: rect.left + el.clientLeft + x, clientY: rect.top + el.clientTop + y }));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const next = scale(el);
    const error = { x: (el.scrollLeft + x) / next - point.x, y: (el.scrollTop + y) / next - point.y };
    const beforePan = { x: el.scrollLeft, y: el.scrollTop };
    el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX: 20, deltaY: 25 }));
    return { old, next, error, afterPan: { x: el.scrollLeft, y: el.scrollTop }, beforePan, panScale: scale(el) };
  }, getScale);
  expect(result.next).toBeGreaterThan(result.old);
  expect(result.next - result.old).toBeLessThan(0.05);
  expect(Math.abs(result.error.x * result.next)).toBeLessThan(2);
  expect(Math.abs(result.error.y * result.next)).toBeLessThan(2);
  expect(result.panScale).toBe(result.next);
  expect(result.afterPan.x).toBeGreaterThan(result.beforePan.x);
  expect(result.afterPan.y).toBeGreaterThan(result.beforePan.y);
}

test("Mosaic pinch anchors the cursor and placement preserves zoom and pan", async ({ classroom }) => {
  const teacher = await classroom.actor(); const imported = await createImported(teacher);
  const student = await classroom.actor("maya"); await join(student, imported.joinCode); await phase(teacher, "initial_proposals");
  const slider = student.locator("#puzzleZoomSlider"); await slider.fill("50");
  await checkPinch(student, student.locator("#puzzleBoardViewport"), 'return Number(el.querySelector("#puzzleBoard").style.getPropertyValue("--board-zoom"));');
  const selected = await slider.inputValue();
  await placeAgent(student);
  await expect(slider).toHaveValue(selected);
  const before = await student.locator("#puzzleBoardViewport").evaluate(el => [el.scrollLeft, el.scrollTop]);
  await student.locator("#mpRefreshButton").click();
  await expect(slider).toHaveValue(selected);
  await expect.poll(() => student.locator("#puzzleBoardViewport").evaluate(el => [el.scrollLeft, el.scrollTop])).toEqual(before);
  expect(await student.locator('#puzzleBoard path.argument-edge-line').first().getAttribute("d")).not.toBe("M 0 0 C 0 0, 0 0, 0 0");
});
