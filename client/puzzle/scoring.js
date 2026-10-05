export function createPuzzleScoring({
  clamp,
}) {
const embeddingCache = new Map();

let embeddingExtractorPromise = null;

const TRANSFORMERS_JS_URL = "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js";

const BROWSER_EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";

const DEFAULT_SENTENCE_TRANSFORMER_MODEL = "sentence-transformers/all-MiniLM-L6-v2";

function graphNodeLabel(graph, nodeRef) {
  if (!nodeRef) return "";
  if (typeof nodeRef === "object") return nodeRef.label || nodeRef.value || nodeRef.id || "";
  const node = graph.nodes?.find((candidate) => candidate.id === nodeRef);
  return node?.label || String(nodeRef);
}

function indexedEdgesById(edges) {
  const map = new Map();
  edges.forEach((edge) => {
    if (edge.id && !map.has(edge.id)) map.set(edge.id, edge);
  });
  return map;
}

function edgeOccurrenceKey(edge) {
  return edge.relation || edge.label || edge.type || "";
}

function occurrenceEdgeBuckets(edges) {
  const buckets = new Map();
  edges.forEach((edge) => {
    if (edge.id) return;
    const key = edgeOccurrenceKey(edge);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(edge);
  });
  return buckets;
}

function matchGraphEdges(groundTruthEdges, playerEdges) {
  const playerById = indexedEdgesById(playerEdges);
  const occurrenceBuckets = occurrenceEdgeBuckets(playerEdges);
  const occurrenceIndexes = new Map();
  const usedPlayerEdges = new Set();

  const matches = groundTruthEdges.map((groundTruthEdge) => {
    if (groundTruthEdge.id) {
      const playerEdge = playerById.get(groundTruthEdge.id) || null;
      if (playerEdge) usedPlayerEdges.add(playerEdge);
      return { groundTruthEdge, playerEdge };
    }

    const key = edgeOccurrenceKey(groundTruthEdge);
    const index = occurrenceIndexes.get(key) || 0;
    occurrenceIndexes.set(key, index + 1);
    const playerEdge = occurrenceBuckets.get(key)?.[index] || null;
    if (playerEdge) usedPlayerEdges.add(playerEdge);
    return { groundTruthEdge, playerEdge };
  });

  const playerExtraEdges = playerEdges.filter((edge) => !usedPlayerEdges.has(edge));
  return { matches, playerExtraEdges };
}

function normalizeComparableText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function tokenizeText(value) {
  return normalizeComparableText(value)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function lexicalSimilarity(left, right) {
  const normalizedLeft = normalizeComparableText(left);
  const normalizedRight = normalizeComparableText(right);
  if (!normalizedLeft && !normalizedRight) return 1;
  if (normalizedLeft === normalizedRight) return 1;

  const leftTokens = new Set(tokenizeText(normalizedLeft));
  const rightTokens = new Set(tokenizeText(normalizedRight));
  if (!leftTokens.size || !rightTokens.size) return 0;

  const intersectionSize = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  const unionSize = new Set([...leftTokens, ...rightTokens]).size;
  return unionSize ? intersectionSize / unionSize : 0;
}

async function loadEmbeddingExtractor() {
  if (!embeddingExtractorPromise) {
    embeddingExtractorPromise = import(TRANSFORMERS_JS_URL)
      .then(async ({ pipeline, env }) => {
        if (env?.allowLocalModels !== undefined) env.allowLocalModels = false;
        return pipeline("feature-extraction", BROWSER_EMBEDDING_MODEL);
      });
  }
  return embeddingExtractorPromise;
}

async function sentenceEmbedding(label) {
  const normalizedLabel = normalizeComparableText(label);
  if (embeddingCache.has(normalizedLabel)) return embeddingCache.get(normalizedLabel);

  const extractor = await loadEmbeddingExtractor();
  const output = await extractor(normalizedLabel || " ", { pooling: "mean", normalize: true });
  const embedding = Array.from(output.data);
  embeddingCache.set(normalizedLabel, embedding);
  return embedding;
}

function cosineSimilarity(leftVector, rightVector) {
  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;
  const length = Math.min(leftVector.length, rightVector.length);

  for (let index = 0; index < length; index += 1) {
    dot += leftVector[index] * rightVector[index];
    leftMagnitude += leftVector[index] ** 2;
    rightMagnitude += rightVector[index] ** 2;
  }

  if (!leftMagnitude || !rightMagnitude) return 0;
  return clamp(dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude)), 0, 1);
}

async function nodeLabelSimilarity(groundTruthLabel, playerLabel, options) {
  if (normalizeComparableText(groundTruthLabel) === normalizeComparableText(playerLabel)) return 1;
  if (options.useLexicalFallback) return lexicalSimilarity(groundTruthLabel, playerLabel);

  try {
    const [groundTruthEmbedding, playerEmbedding] = await Promise.all([
      sentenceEmbedding(groundTruthLabel),
      sentenceEmbedding(playerLabel),
    ]);
    return cosineSimilarity(groundTruthEmbedding, playerEmbedding);
  } catch (error) {
    options.useLexicalFallback = true;
    return lexicalSimilarity(groundTruthLabel, playerLabel);
  }
}

async function scoreMatchedEdge(groundTruth, player, groundTruthEdge, playerEdge, options) {
  if (!playerEdge) {
    return {
      edgeId: groundTruthEdge.id || null,
      relation: edgeOccurrenceKey(groundTruthEdge),
      score: 0,
      sourceSimilarity: 0,
      targetSimilarity: 0,
      missing: true,
    };
  }

  const sourceSimilarity = await nodeLabelSimilarity(
    graphNodeLabel(groundTruth, groundTruthEdge.source),
    graphNodeLabel(player, playerEdge.source),
    options,
  );
  const targetSimilarity = await nodeLabelSimilarity(
    graphNodeLabel(groundTruth, groundTruthEdge.target),
    graphNodeLabel(player, playerEdge.target),
    options,
  );

  let score = (sourceSimilarity + targetSimilarity) / 2;
  let direction = "directed";
  if (options.undirected) {
    const swappedSourceSimilarity = await nodeLabelSimilarity(
      graphNodeLabel(groundTruth, groundTruthEdge.source),
      graphNodeLabel(player, playerEdge.target),
      options,
    );
    const swappedTargetSimilarity = await nodeLabelSimilarity(
      graphNodeLabel(groundTruth, groundTruthEdge.target),
      graphNodeLabel(player, playerEdge.source),
      options,
    );
    const swappedScore = (swappedSourceSimilarity + swappedTargetSimilarity) / 2;
    if (swappedScore > score) {
      score = swappedScore;
      direction = "swapped";
      return {
        edgeId: groundTruthEdge.id || null,
        relation: edgeOccurrenceKey(groundTruthEdge),
        score,
        sourceSimilarity: swappedSourceSimilarity,
        targetSimilarity: swappedTargetSimilarity,
        missing: false,
        direction,
      };
    }
  }

  return {
    edgeId: groundTruthEdge.id || null,
    relation: edgeOccurrenceKey(groundTruthEdge),
    score,
    sourceSimilarity,
    targetSimilarity,
    missing: false,
    direction,
  };
}

async function scoreGraphs(input, options = {}) {
  const groundTruth = input.groundTruth || { nodes: [], edges: [] };
  const player = input.player || { nodes: [], edges: [] };
  const scoringOptions = {
    undirected: Boolean(options.undirected),
    useLexicalFallback: false,
  };

  const { matches, playerExtraEdges } = matchGraphEdges(groundTruth.edges || [], player.edges || []);
  const edgeScores = [];
  for (const match of matches) {
    edgeScores.push(await scoreMatchedEdge(
      groundTruth,
      player,
      match.groundTruthEdge,
      match.playerEdge,
      scoringOptions,
    ));
  }

  const total = edgeScores.reduce((sum, edgeScore) => sum + edgeScore.score, 0);
  const overallScore = edgeScores.length ? total / edgeScores.length : 0;
  const correctEdgeCount = edgeScores.filter((edgeScore) => edgeScore.score === 1).length;

  return {
    model: scoringOptions.useLexicalFallback ? "lexical-fallback" : DEFAULT_SENTENCE_TRANSFORMER_MODEL,
    browserModel: scoringOptions.useLexicalFallback ? null : BROWSER_EMBEDDING_MODEL,
    overallScore,
    edgeScores,
    correctEdgeCount,
    groundTruthEdgeCount: groundTruth.edges?.length || 0,
    playerEdgeCount: player.edges?.length || 0,
    playerExtraEdgeCount: playerExtraEdges.length,
    missingEdgeCount: edgeScores.filter((edgeScore) => edgeScore.missing).length,
  };
}

  return {
    graphNodeLabel,
    indexedEdgesById,
    edgeOccurrenceKey,
    occurrenceEdgeBuckets,
    matchGraphEdges,
    normalizeComparableText,
    tokenizeText,
    lexicalSimilarity,
    loadEmbeddingExtractor,
    sentenceEmbedding,
    cosineSimilarity,
    nodeLabelSimilarity,
    scoreMatchedEdge,
    scoreGraphs,
  };
}

