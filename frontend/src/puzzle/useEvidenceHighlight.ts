import { useEffect, type RefObject } from "react";
import type { EvidenceExcerpt, StoryEvidenceSource } from "@mosaic/shared";

// Paint ranges without wrapping, splitting, or changing canonical story text nodes.
export function useEvidenceHighlight(story: RefObject<HTMLDivElement | null>, source: StoryEvidenceSource, excerpts: EvidenceExcerpt[]) {
  useEffect(() => {
    const root = story.current;
    if (!root || root.textContent !== source.text || typeof CSS === "undefined" || !CSS.highlights || typeof Highlight === "undefined") return;
    const ranges: Range[] = [];
    for (const excerpt of excerpts) {
      if (excerpt.sourceId !== source.id || excerpt.sourceRevision !== source.revision || !Number.isSafeInteger(excerpt.start) || !Number.isSafeInteger(excerpt.end) || excerpt.start < 0 || excerpt.end <= excerpt.start || excerpt.end > source.text.length || source.text.slice(excerpt.start, excerpt.end) !== excerpt.text) continue;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let offset = 0, started = false, node: Node | null;
      while ((node = walker.nextNode())) {
        const end = offset + (node.textContent?.length || 0);
        if (!started && excerpt.start >= offset && excerpt.start < end) { range.setStart(node, excerpt.start - offset); started = true; }
        if (started && excerpt.end <= end) { range.setEnd(node, excerpt.end - offset); break; }
        offset = end;
      }
      if (started && range.toString() === excerpt.text) ranges.push(range);
    }
    const highlight = new Highlight(...ranges);
    CSS.highlights.set("mosaic-saved-evidence", highlight);
    return () => { if (CSS.highlights.get("mosaic-saved-evidence") === highlight) CSS.highlights.delete("mosaic-saved-evidence"); };
  }, [story, source, excerpts]);
}
