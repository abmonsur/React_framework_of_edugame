import type { StoryEvidenceSource } from "@mosaic/shared";
export interface StoryPassage { start: number; end: number; text: string }
// Preserve the original paragraphs AND the exact, nonvisual separator text nodes.
export function storySegments(text: string) {
  const segments: { text: string; start: number; paragraph: boolean }[] = [];
  const breaks = /\n\s*\n/g; let start = 0;
  for (const match of text.matchAll(breaks)) {
    const index = match.index!;
    if (index > start) segments.push({ text: text.slice(start, index), start, paragraph: true });
    segments.push({ text: match[0], start: index, paragraph: false });
    start = index + match[0].length;
  }
  if (start < text.length) segments.push({ text: text.slice(start), start, paragraph: true });
  return segments;
}
export function readStorySelection(root: HTMLElement, source: StoryEvidenceSource, selection: Selection | null): StoryPassage | null {
  if (!source.available || !selection || selection.rangeCount !== 1 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) throw new Error("Select text only within Story Source.");
  if (root.textContent !== source.text) throw new Error("Story text no longer matches its canonical source. Refresh before selecting evidence.");
  const prefix = root.ownerDocument.createRange(); prefix.selectNodeContents(root);
  prefix.setEnd(range.startContainer, range.startOffset); const start = prefix.toString().length;
  prefix.setEnd(range.endContainer, range.endOffset); const end = prefix.toString().length;
  const text = range.toString();
  if (!text.trim()) throw new Error("Select a passage containing story text.");
  if (source.text.slice(start, end) !== text) throw new Error("The selected range does not match the canonical story.");
  return { start, end, text };
}

export function ensureStoryCaret(root: HTMLElement, selection: Selection | null) {
  if (!selection || selection.rangeCount && root.contains(selection.anchorNode) && root.contains(selection.focusNode)) return;
  const first = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT).nextNode();
  const range = root.ownerDocument.createRange(); range.setStart(first || root, 0); range.collapse(true);
  selection.removeAllRanges(); selection.addRange(range);
}
// Native Selection.modify supplies caret movement in a focusable read-only region;
// no contentEditable surface, text mutation, or application-owned selection engine.
export function moveStorySelection(root: HTMLElement, key: string, extend: boolean, word: boolean, lineBoundary: boolean) {
  const selection = root.ownerDocument.defaultView?.getSelection();
  if (!selection || typeof selection.modify !== "function" || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return false;
  ensureStoryCaret(root, selection);
  const backward = ["ArrowLeft", "ArrowUp", "Home"].includes(key);
  const granularity = lineBoundary || key === "Home" || key === "End" ? "lineboundary" : key === "ArrowUp" || key === "ArrowDown" ? "line" : word ? "word" : "character";
  selection.modify(extend ? "extend" : "move", backward ? "backward" : "forward", granularity);
  return true;
}
