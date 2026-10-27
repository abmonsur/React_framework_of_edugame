export function createSourceComparison({
  comparisonEvidenceKeywords,
  comparisonEvidenceScore,
  comparisonEvidenceSources,
  comparisonSnippet,
  comparisonStatusLabel,
  comparisonVisualClass,
  createLensEmptyState,
  discussionEventIdForNode,
  edgeLabel,
  escapeHtml,
}) {
  function createSourceLens(left, right, analysis) {
    const lens = document.createElement("div");
    lens.className = "mp-evidence-lens";
    lens.append(
      createSourceSide("left", left, analysis.left),
      createSourceSide("right", right, analysis.right),
    );
    return lens;
  }

  function createSourceSide(side, alternative, sideAnalysis) {
    const article = document.createElement("article");
    article.className = `mp-lens-side mp-evidence-side ${side}`;
    const differentEdges = sideAnalysis.edges.filter((analysis) => analysis.status !== "same");
    const edgesToShow = differentEdges.length ? differentEdges : sideAnalysis.edges;
    article.innerHTML = `
      <div class="mp-comparison-side-heading">
        <div>
          <strong>${escapeHtml(alternative.label)}</strong>
          <span>${escapeHtml(differentEdges.length ? "Disputed source links" : "Model-source links")}</span>
        </div>
      </div>
    `;

    const list = document.createElement("div");
    list.className = "mp-evidence-list";
    if (!edgesToShow.length) {
      list.append(createLensEmptyState("No graph edges to link to source materials."));
    } else {
      edgesToShow.slice(0, 8).forEach((edgeAnalysis) => {
        list.append(createSourceItem(edgeAnalysis));
      });
      if (edgesToShow.length > 8) {
        list.append(createLensEmptyState(`${edgesToShow.length - 8} more edge${edgesToShow.length - 8 === 1 ? "" : "s"} not shown.`));
      }
    }
    article.append(list);
    return article;
  }

  function createSourceItem(edgeAnalysis) {
    const visualClass = comparisonVisualClass(edgeAnalysis.status);
    const item = document.createElement("section");
    item.className = `mp-evidence-item ${visualClass}`;
    const heading = document.createElement("div");
    heading.className = "mp-evidence-item-heading";
    heading.innerHTML = `
      <strong>${escapeHtml(edgeLabel(edgeAnalysis.edge))}</strong>
      <small>${escapeHtml(comparisonStatusLabel(edgeAnalysis.status))}</small>
    `;
    item.append(heading);

    const snippets = sourceLinksForEdge(edgeAnalysis.edge).slice(0, 3);
    if (!snippets.length) {
      item.append(createLensEmptyState("No matching source material found."));
      return item;
    }

    snippets.forEach((snippet) => {
      const block = document.createElement("blockquote");
      block.className = "mp-evidence-snippet";
      block.innerHTML = `
        <span>${escapeHtml(snippet.title)}</span>
        <p>${escapeHtml(snippet.text)}</p>
      `;
      item.append(block);
    });
    return item;
  }

  function sourceLinksForEdge(edge) {
    const keywords = comparisonEvidenceKeywords(edge);
    const eventIds = new Set([edge?.source, edge?.target].map(discussionEventIdForNode).filter(Boolean));
    return comparisonEvidenceSources()
      .map((source) => {
        const score = comparisonEvidenceScore(source, keywords, eventIds);
        return {
          ...source,
          score,
          text: comparisonSnippet(source.text, keywords),
        };
      })
      .filter((source) => source.score > 0 && source.text)
      .sort((left, right) => right.score - left.score || left.title.localeCompare(right.title));
  }

  return {
    createSourceLens,
    createSourceSide,
    createSourceItem,
    sourceLinksForEdge,
  };
}
