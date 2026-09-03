const state = {
  score: 0,
  story: "",
  combined: null,
  events: null,
  images: null,
  imageFiles: new Map(),
  game: null,
  missingArgumentIds: new Set(),
  activeDrag: null,
  activeConnector: null,
  activeImageDrag: null,
  activeEventDrag: null,
  activeBoardPan: null,
  applyingProgress: false,
  puzzleRenderOptions: {
    solutionMode: false,
    interactionEnabled: true,
  },
  puzzlePanels: {
    eventsCollapsed: false,
    argumentsCollapsed: false,
  },
  boardZoom: 1,
  boardSide: 0,
  timerStartedAt: null,
  timerIntervalId: null,
  elapsedSeconds: 0,
};

const els = {
  zipInput: document.querySelector("#zipInput"),
  buildButton: document.querySelector("#buildButton"),
  demoButton: document.querySelector("#demoButton"),
  loadStatus: document.querySelector("#loadStatus"),
  score: document.querySelector("#score"),
  timerClock: document.querySelector("#timerClock"),
  storyTitle: document.querySelector("#storyTitle"),
  storyText: document.querySelector("#storyText"),
  storyboard: document.querySelector("#storyboard"),
  toggleStoryboardButton: document.querySelector("#toggleStoryboardButton"),
  toggleSetupButton: document.querySelector("#toggleSetupButton"),
  toggleOptionsButton: document.querySelector("#toggleOptionsButton"),
  hideSetupPanelButton: document.querySelector("#hideSetupPanelButton"),
  hideOptionsPanelButton: document.querySelector("#hideOptionsPanelButton"),
  setupPanel: document.querySelector("#setupPanel"),
  optionsPanel: document.querySelector("#optionsPanel"),
  optionsList: document.querySelector("#optionsList"),
  puzzleLayout: document.querySelector("#puzzleLayout"),
  puzzleEventPanel: document.querySelector("#puzzleEventPanel"),
  puzzleArgumentPanel: document.querySelector("#puzzleArgumentPanel"),
  puzzleBoardViewport: document.querySelector("#puzzleBoardViewport"),
  puzzleBoardStage: document.querySelector("#puzzleBoardStage"),
  puzzleBoard: document.querySelector("#puzzleBoard"),
  puzzleEventColumn: document.querySelector("#puzzleEventColumn"),
  puzzleArgumentColumn: document.querySelector("#puzzleArgumentColumn"),
  togglePuzzleEventsButton: document.querySelector("#togglePuzzleEventsButton"),
  togglePuzzleArgumentsButton: document.querySelector("#togglePuzzleArgumentsButton"),
  puzzleZoomSlider: document.querySelector("#puzzleZoomSlider"),
  puzzleZoomValue: document.querySelector("#puzzleZoomValue"),
  zoomOutButton: document.querySelector("#zoomOutButton"),
  zoomInButton: document.querySelector("#zoomInButton"),
  resetZoomButton: document.querySelector("#resetZoomButton"),
  reviewTimeline: document.querySelector("#reviewTimeline"),
  puzzleModeTitle: document.querySelector("#puzzleModeTitle"),
  puzzleBoardTitle: document.querySelector("#puzzleBoardTitle"),
  checkPuzzleButton: document.querySelector("#checkPuzzleButton"),
  newPuzzleButton: document.querySelector("#newPuzzleButton"),
  template: document.querySelector("#argumentPieceTemplate"),
};

const defaultPuzzleTargets = {
  puzzleLayout: els.puzzleLayout,
  puzzleEventPanel: els.puzzleEventPanel,
  puzzleArgumentPanel: els.puzzleArgumentPanel,
  puzzleBoardViewport: els.puzzleBoardViewport,
  puzzleBoardStage: els.puzzleBoardStage,
  puzzleBoard: els.puzzleBoard,
  puzzleEventColumn: els.puzzleEventColumn,
  puzzleArgumentColumn: els.puzzleArgumentColumn,
  togglePuzzleEventsButton: els.togglePuzzleEventsButton,
  togglePuzzleArgumentsButton: els.togglePuzzleArgumentsButton,
  puzzleZoomSlider: els.puzzleZoomSlider,
  puzzleZoomValue: els.puzzleZoomValue,
  zoomOutButton: els.zoomOutButton,
  zoomInButton: els.zoomInButton,
  resetZoomButton: els.resetZoomButton,
  puzzleBoardTitle: els.puzzleBoardTitle,
};

function resolvePuzzleTarget(target) {
  if (typeof target === "string") return document.querySelector(target);
  return target || null;
}

function setPuzzleRenderTargets(targets = {}) {
  const source = targets || {};
  Object.entries(defaultPuzzleTargets).forEach(([key, defaultTarget]) => {
    const target = Object.prototype.hasOwnProperty.call(source, key)
      ? resolvePuzzleTarget(source[key])
      : defaultTarget;
    els[key] = target || defaultTarget;
  });
}

const BOARD_ZOOM_FLOOR = 0.1;
const BOARD_ZOOM_MAX = 2.4;
const BOARD_ZOOM_STEP = 0.1;
const BOARD_MIN_SIDE = 2800;
const DISTRACTOR_OPTION_RATE = 0.2;
const DEFAULT_SENTENCE_TRANSFORMER_MODEL = "sentence-transformers/all-MiniLM-L6-v2";
const BROWSER_EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
const TRANSFORMERS_JS_URL = "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js";

let embeddingExtractorPromise = null;
const embeddingCache = new Map();

const demoGame = {
  title: "Haenyeo",
  story: "On an island called Jeju, barnacled women pull cockle and seaweed up from the sea earth.\n\nGrandmothers, aunts, cousins, and mothers learn to breathe underwater.\n\nA mother teaches the narrator how to take anger out on the brick of the front steps.",
  events: [
    {
      id: "event-1",
      order: 0,
      trigger: "pull",
      description: "Barnacled women pull cockle and seaweed up from the sea earth.",
      agent: ["barnacled women"],
      patient: ["cockle and seaweed"],
      location: "Jeju",
      time: "",
      paragraph_index: 0,
      image_index: 0,
      scene_index: 0,
    },
    {
      id: "event-2",
      order: 1,
      trigger: "learn",
      description: "Grandmothers, aunts, cousins, and mothers learn to breathe underwater.",
      agent: ["grandmothers", "aunts", "cousins", "mothers"],
      patient: ["breathing underwater"],
      location: "underwater",
      time: "",
      paragraph_index: 1,
      image_index: 1,
      scene_index: 1,
    },
    {
      id: "event-3",
      order: 2,
      trigger: "teach",
      description: "The mother teaches the narrator how to take anger out on stone.",
      agent: ["mother"],
      patient: ["the narrator"],
      location: "front steps",
      time: "childhood",
      paragraph_index: 2,
      image_index: 2,
      scene_index: 2,
    },
  ],
  scenes: [
    { id: "scene-1", order: 0, title: "Sea harvest", image_path: "", text: "Women harvest from the sea." },
    { id: "scene-2", order: 1, title: "Learning breath", image_path: "", text: "Generations learn underwater skill." },
    { id: "scene-3", order: 2, title: "Anger lesson", image_path: "", text: "A mother teaches a child how to hold anger." },
  ],
};

function setStatus(message) {
  els.loadStatus.textContent = message;
}

function setScore(value) {
  state.score = value;
  els.score.textContent = String(value);
}

function formatElapsedTime(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const minuteText = String(minutes).padStart(2, "0");
  const secondText = String(seconds).padStart(2, "0");
  return hours ? `${hours}:${minuteText}:${secondText}` : `${minuteText}:${secondText}`;
}

function updateTimerClock() {
  if (state.timerStartedAt) {
    state.elapsedSeconds = Math.floor((Date.now() - state.timerStartedAt) / 1000);
  }
  if (els.timerClock) {
    els.timerClock.textContent = formatElapsedTime(state.elapsedSeconds);
  }
}

function startPuzzleTimer() {
  stopPuzzleTimer();
  state.elapsedSeconds = 0;
  state.timerStartedAt = Date.now();
  updateTimerClock();
  state.timerIntervalId = window.setInterval(updateTimerClock, 1000);
}

function stopPuzzleTimer() {
  if (state.timerIntervalId) {
    window.clearInterval(state.timerIntervalId);
    state.timerIntervalId = null;
  }
  updateTimerClock();
  state.timerStartedAt = null;
}

function resetLoadedData() {
  state.story = "";
  state.combined = null;
  state.events = null;
  state.images = null;
  state.imageFiles.clear();
}

function normalizeZipPath(path) {
  return path.replace(/\\/g, "/").replace(/^\/+/, "");
}

function zipBaseName(path) {
  return normalizeZipPath(path).split("/").pop();
}

function findZipEntry(entries, names) {
  const normalizedNames = names.map((name) => name.toLowerCase());
  return entries.find((entry) => normalizedNames.includes(normalizeZipPath(entry.name).toLowerCase()))
    || entries.find((entry) => normalizedNames.includes(zipBaseName(entry.name).toLowerCase()));
}

function imageMimeType(name) {
  const ext = zipBaseName(name).split(".").pop().toLowerCase();
  return {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
  }[ext] || "application/octet-stream";
}

function rawEventsFromData(eventsData) {
  return Array.isArray(eventsData) ? eventsData : eventsData?.events || [];
}

function integerValue(value) {
  if (Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) return Number(value);
  return null;
}

function eventImageIndex(event) {
  return integerValue(event.image_index) ?? integerValue(event.scene_index);
}

function imageSceneIndex(imageEntry, imageEntries, eventsData) {
  const imageNumbers = imageEntries
    .map((entry) => zipBaseName(entry.name).match(/\d+/)?.[0])
    .filter(Boolean)
    .map(Number);
  const imageIndexes = rawEventsFromData(eventsData)
    .map(eventImageIndex)
    .filter(Number.isInteger);
  const eventOffset = imageIndexes.length && Math.min(...imageIndexes) === 0 ? 1 : 0;
  const offset = imageNumbers.length && Math.min(...imageNumbers) === 1 ? eventOffset : 0;
  const number = zipBaseName(imageEntry.name).match(/\d+/)?.[0];
  return number ? Number(number) - offset : imageEntries.indexOf(imageEntry);
}

function buildScenesFromImageEntries(imageEntries, eventsData) {
  const maxSceneIndex = Math.max(
    0,
    ...rawEventsFromData(eventsData).map((event, index) => {
      const sceneIndex = eventImageIndex(event);
      const paragraphIndex = integerValue(event.paragraph_index);
      if (Number.isInteger(sceneIndex)) return sceneIndex;
      if (Number.isInteger(paragraphIndex)) return paragraphIndex;
      return index;
    }),
  );
  const scenes = Array.from({ length: maxSceneIndex + 1 }, (_, index) => ({
    id: `scene-${index + 1}`,
    order: index,
    title: `Scene ${index + 1}`,
    text: "",
    image_path: "",
    image_name: "",
  }));

  imageEntries
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .forEach((entry, index, sortedEntries) => {
      const sceneIndex = imageSceneIndex(entry, sortedEntries, eventsData);
      if (!scenes[sceneIndex]) return;
      scenes[sceneIndex].image_path = entry.name;
      scenes[sceneIndex].image_name = zipBaseName(entry.name);
    });

  return { scenes };
}

async function inflateRaw(bytes) {
  if (!window.DecompressionStream) {
    throw new Error("This browser cannot read compressed ZIP files. Try Chrome, Edge, or a ZIP saved with no compression.");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readZipFile(file) {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder();
  let eocdOffset = -1;

  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65557); offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("Could not read ZIP directory.");

  const entryCount = view.getUint16(eocdOffset + 10, true);
  let offset = view.getUint32(eocdOffset + 16, true);
  const entries = [];

  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("Invalid ZIP directory entry.");
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);
    const nameStart = offset + 46;
    const name = normalizeZipPath(decoder.decode(bytes.slice(nameStart, nameStart + nameLength)));
    offset = nameStart + nameLength + extraLength + commentLength;

    if (name.endsWith("/")) continue;
    if (flags & 1) throw new Error(`${name} is encrypted. Use an unencrypted ZIP file.`);
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) throw new Error(`Invalid ZIP file header for ${name}.`);

    const localNameLength = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLength = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.slice(dataStart, dataStart + compressedSize);
    let data;

    if (method === 0) {
      data = compressed;
    } else if (method === 8) {
      data = await inflateRaw(compressed);
    } else {
      throw new Error(`${name} uses an unsupported ZIP compression method.`);
    }

    entries.push({ name, data });
  }

  return entries;
}

async function loadZipGame(file) {
  if (!file) return;
  resetLoadedData();
  const entries = await readZipFile(file);
  const textDecoder = new TextDecoder();
  const storyEntry = findZipEntry(entries, ["story.txt"]);
  const eventsEntry = findZipEntry(entries, ["events.json"]);
  const imageEntries = entries.filter((entry) => (
    /(^|\/)images\//i.test(entry.name) && /\.(png|jpe?g|webp|gif)$/i.test(entry.name)
  ));

  if (!storyEntry || !eventsEntry) {
    throw new Error("ZIP must include story.txt, events.json, and an images/ folder.");
  }
  if (!imageEntries.length) {
    throw new Error("ZIP must include an images/ folder with scene image files.");
  }

  state.story = textDecoder.decode(storyEntry.data);
  state.events = JSON.parse(textDecoder.decode(eventsEntry.data));
  state.images = buildScenesFromImageEntries(imageEntries, state.events);

  imageEntries.forEach((entry) => {
    const blob = new Blob([entry.data], { type: imageMimeType(entry.name) });
    state.imageFiles.set(entry.name, blob);
    state.imageFiles.set(zipBaseName(entry.name), blob);
  });

  setStatus(`Loaded ZIP with story.txt, events.json, and ${imageEntries.length} image file(s).`);
}

function normalizeList(value) {
  if (!value) return [];
  return Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean);
}

function normalizeEvent(raw, index) {
  const paragraphIndex = integerValue(raw.paragraph_index) ?? index;
  const sceneIndex = eventImageIndex(raw) ?? paragraphIndex;
  return {
    id: raw.id || `event-${index + 1}`,
    order: Number.isInteger(raw.order) ? raw.order : index,
    trigger: raw.trigger || `Event ${index + 1}`,
    description: raw.event || raw.description || raw.sentence || raw.paragraph || raw.trigger || "",
    source_text: raw.paragraph || raw.sentence || raw.description || raw.trigger || "",
    agent: normalizeList(raw.agent),
    patient: normalizeList(raw.patient),
    location: raw.location && raw.location !== "null" ? raw.location : "",
    time: raw.time && raw.time !== "null" ? raw.time : "",
    paragraph_index: paragraphIndex,
    image_index: sceneIndex,
    scene_index: sceneIndex,
  };
}

function normalizeScene(raw, index) {
  const imagePath = raw.image_path || raw.final_image_path || raw.base_image_path || raw.modified_image_path || "";
  const imageIndex = integerValue(raw.image_index) ?? integerValue(raw.scene_index);
  return {
    id: raw.id || `scene-${index + 1}`,
    order: Number.isInteger(raw.order) ? raw.order : Number.isInteger(imageIndex) ? imageIndex : index,
    title: raw.title || raw.scene_title || `Scene ${index + 1}`,
    text: raw.text || raw.scene_text || raw.description || raw.scene_prompt || "",
    image_path: imagePath,
    image_name: imagePath ? imagePath.split(/[\\/]/).pop() : "",
  };
}

function buildGameFromParts(eventsData, imagesData, storyText) {
  const rawEvents = rawEventsFromData(eventsData);
  const rawScenes = Array.isArray(imagesData) ? imagesData : imagesData?.scenes || imagesData?.images || [];
  const events = rawEvents.map(normalizeEvent);
  let scenes = rawScenes.map(normalizeScene);

  if (!scenes.length) {
    const sceneCount = Math.max(1, ...events.map((event) => event.scene_index + 1));
    scenes = Array.from({ length: sceneCount }, (_, index) => ({
      id: `scene-${index + 1}`,
      order: index,
      title: `Scene ${index + 1}`,
      text: "",
      image_path: "",
      image_name: "",
    }));
  }

  return {
    title: eventsData?.title || imagesData?.title || "Generated story",
    story: storyText || eventsData?.story || eventsData?.story_text || imagesData?.story || "",
    events,
    scenes,
  };
}

function hydrateImageUrls(game) {
  return {
    ...game,
    scenes: game.scenes.map((scene) => {
      const candidates = [scene.image_name, scene.image_path, scene.image_path?.split(/[\\/]/).pop()].filter(Boolean);
      const file = candidates.map((name) => state.imageFiles.get(name)).find(Boolean);
      return {
        ...scene,
        image_url: file ? URL.createObjectURL(file) : scene.image_data_url || scene.image_url || scene.image_path,
      };
    }),
  };
}

function shuffled(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function renderGame(game, options = {}) {
  setPuzzleRenderTargets(options.puzzleTargets);
  state.puzzleRenderOptions = {
    solutionMode: Boolean(options.solutionMode),
    interactionEnabled: options.interactionEnabled !== false && !options.solutionMode,
  };
  state.game = hydrateImageUrls(game);
  if (Number.isFinite(options.boardZoom)) {
    state.boardZoom = roundPuzzleZoom(clamp(Number(options.boardZoom), BOARD_ZOOM_FLOOR, BOARD_ZOOM_MAX));
  }
  setScore(0);
  state.lastScoreResult = null;
  els.newPuzzleButton.textContent = "New Puzzle";
  els.newPuzzleButton.hidden = !state.puzzleRenderOptions.interactionEnabled;
  els.checkPuzzleButton.hidden = !state.puzzleRenderOptions.interactionEnabled;
  els.puzzleModeTitle.textContent = state.puzzleRenderOptions.solutionMode
    ? "puzzle board"
    : "Complete the whole story graph";
  els.puzzleBoardTitle.textContent = state.puzzleRenderOptions.solutionMode
    ? "Teacher Solution Board"
    : "MOSAIC Board";
  if (state.puzzleRenderOptions.solutionMode) {
    stopPuzzleTimer();
    state.elapsedSeconds = 0;
    updateTimerClock();
  } else {
    startPuzzleTimer();
  }
  chooseMissingArguments();
  renderStory();
  renderStoryboard();
  renderPuzzle();
  renderReview();
  setStatus(
    state.puzzleRenderOptions.solutionMode
      ? `Showing teacher solution from ${state.game.events.length} imported event(s).`
      : `Loaded ${state.game.events.length} events and ${state.game.scenes.length} scenes.`,
  );
}

function puzzleIsInteractive() {
  return Boolean(!state.puzzleRenderOptions.solutionMode && state.puzzleRenderOptions.interactionEnabled);
}

function chooseMissingArguments() {
  const args = sortedGameEvents().flatMap(eventArguments);
  state.missingArgumentIds = new Set(
    state.puzzleRenderOptions.solutionMode
      ? []
      : args.filter((arg) => arg.role !== "action").map((arg) => arg.id),
  );
}

function sortedGameEvents() {
  return state.game.events.slice().sort((a, b) => a.order - b.order);
}

function sceneForEvent(event) {
  return state.game.scenes.find((scene) => scene.order === event.scene_index) || state.game.scenes[event.scene_index] || null;
}

function renderStory() {
  els.storyTitle.textContent = state.game.title || "Story";
  const story = state.game.story || buildStoryFromEvents();
  els.storyText.innerHTML = story
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("");
}

function buildStoryFromEvents() {
  const paragraphs = sortedGameEvents()
    .map((event) => event.description)
    .filter(Boolean);
  return paragraphs.join("\n\n");
}

function sortedGameScenes() {
  return state.game.scenes.slice().sort((a, b) => a.order - b.order);
}

function renderStoryboard() {
  els.storyboard.innerHTML = "";
  sortedGameScenes().forEach((scene) => {
    const card = document.createElement("article");
    card.className = "storyboard-card";
    card.innerHTML = `
      <div class="storyboard-art"></div>
      <div class="storyboard-copy">
        <span>Image ${scene.order + 1}</span>
        <h3>${escapeHtml(scene.title)}</h3>
        <p>${escapeHtml(scene.text || "Generated visual clue for this part of the story.")}</p>
      </div>
    `;

    const art = card.querySelector(".storyboard-art");
    if (scene.image_url) {
      const img = document.createElement("img");
      img.alt = scene.title;
      img.src = scene.image_url;
      art.append(img);
    } else {
      const placeholder = document.createElement("span");
      placeholder.textContent = scene.title;
      art.append(placeholder);
    }
    els.storyboard.append(card);
  });
}

function renderPuzzle() {
  els.puzzleBoard.innerHTML = "";
  els.puzzleBoard.className = state.puzzleRenderOptions.solutionMode
    ? "puzzle-board argument-graph story-argument-graph solution-argument-graph solution-board"
    : "puzzle-board argument-graph story-argument-graph";
  els.puzzleBoard.classList.toggle("puzzle-board-readonly", !puzzleIsInteractive());
  els.puzzleLayout?.classList.toggle("puzzle-readonly", !puzzleIsInteractive());
  els.puzzleBoardViewport?.classList.toggle("puzzle-board-readonly", !puzzleIsInteractive());
  renderOptions();
  renderStoryPuzzleBoard();
  applyPuzzleBoardZoom();

  state.activeDrag = null;
  state.activeEventDrag = null;
  state.activeBoardPan = null;
  if (puzzleIsInteractive()) {
    enablePuzzlePieceMovement();
  }
  requestAnimationFrame(updateAllArgumentGraphs);
}

function setPuzzleBoardZoom(value, options = {}) {
  const focalPoint = puzzleViewportFocalPoint(options);
  const nextZoom = clamp(Number(value) || 1, puzzleBoardMinZoom(), BOARD_ZOOM_MAX);
  state.boardZoom = roundPuzzleZoom(nextZoom);
  applyPuzzleBoardZoom(focalPoint);
  requestAnimationFrame(updateAllArgumentGraphs);
}

function applyPuzzleBoardZoom(focalPoint = null) {
  if (!els.puzzleBoard) return;
  clampPuzzleBoardZoomToFit();
  els.puzzleBoard.style.setProperty("--board-zoom", String(state.boardZoom));
  syncPuzzleBoardStage();
  if (clampPuzzleBoardZoomToFit()) {
    els.puzzleBoard.style.setProperty("--board-zoom", String(state.boardZoom));
    syncPuzzleBoardStage();
  }
  refreshPuzzleZoomControls();
  if (focalPoint) restorePuzzleViewportFocalPoint(focalPoint);
  requestAnimationFrame(() => {
    syncPuzzleBoardStage();
    refreshPuzzleZoomControls();
    if (focalPoint) restorePuzzleViewportFocalPoint(focalPoint);
  });
}

function roundPuzzleZoom(value) {
  return Math.round(value * 10000) / 10000;
}

function zoomControlPercent(value, options = {}) {
  const scaledPercent = value * 10000;
  const percent = options.floor ? Math.floor(scaledPercent) / 100 : Math.round(scaledPercent) / 100;
  return String(percent);
}

function puzzleBoardMinZoom() {
  if (!els.puzzleBoardViewport) return BOARD_ZOOM_FLOOR;
  const viewportWidth = els.puzzleBoardViewport.clientWidth;
  const viewportHeight = els.puzzleBoardViewport.clientHeight;
  if (!viewportWidth || !viewportHeight) return BOARD_ZOOM_FLOOR;
  return clamp(Math.min(viewportWidth / BOARD_MIN_SIDE, viewportHeight / BOARD_MIN_SIDE), BOARD_ZOOM_FLOOR, 1);
}

function clampPuzzleBoardZoomToFit() {
  const minZoom = puzzleBoardMinZoom();
  if (state.boardZoom >= minZoom) return false;
  state.boardZoom = minZoom;
  return true;
}

function refreshPuzzleZoomControls() {
  const minZoom = puzzleBoardMinZoom();
  const zoomPercent = Math.round(state.boardZoom * 100);
  if (els.puzzleZoomSlider) {
    els.puzzleZoomSlider.min = zoomControlPercent(minZoom, { floor: true });
    els.puzzleZoomSlider.max = String(Math.round(BOARD_ZOOM_MAX * 100));
    els.puzzleZoomSlider.step = "any";
    els.puzzleZoomSlider.value = zoomControlPercent(state.boardZoom);
  }
  if (els.puzzleZoomValue) els.puzzleZoomValue.textContent = `${zoomPercent}%`;
  if (els.zoomOutButton) els.zoomOutButton.disabled = state.boardZoom <= minZoom + 0.001;
  if (els.zoomInButton) els.zoomInButton.disabled = state.boardZoom >= BOARD_ZOOM_MAX - 0.001;
}

function syncPuzzleBoardStage() {
  if (!els.puzzleBoardViewport || !els.puzzleBoardStage || !els.puzzleBoard) return;
  const viewportWidth = els.puzzleBoardViewport.clientWidth;
  const viewportHeight = els.puzzleBoardViewport.clientHeight;
  const zoom = Number(state.boardZoom) || 1;
  const baseWidth = Math.max(BOARD_MIN_SIDE, viewportWidth / zoom);
  const baseHeight = Math.max(BOARD_MIN_SIDE, viewportHeight / zoom);
  const pieceBankHeight = 0;

  els.puzzleBoard.style.setProperty("--argument-bank-height", `${pieceBankHeight}px`);
  els.puzzleBoard.style.setProperty("--board-width", `${baseWidth}px`);
  els.puzzleBoard.style.setProperty("--board-height", `${baseHeight}px`);
  els.puzzleBoard.style.width = `${baseWidth}px`;
  els.puzzleBoard.style.minWidth = `${baseWidth}px`;
  els.puzzleBoard.style.height = `${baseHeight}px`;
  els.puzzleBoard.style.minHeight = `${baseHeight}px`;

  const contentWidth = Math.max(
    baseWidth,
    els.puzzleBoard.scrollWidth,
    els.puzzleBoard.offsetWidth,
  );
  const contentHeight = Math.max(
    baseHeight,
    els.puzzleBoard.scrollHeight,
    els.puzzleBoard.offsetHeight,
  );
  const boardWidth = Math.ceil(contentWidth);
  const boardHeight = Math.ceil(contentHeight);
  state.boardSide = Math.max(boardWidth, boardHeight);
  els.puzzleBoard.style.setProperty("--board-width", `${boardWidth}px`);
  els.puzzleBoard.style.setProperty("--board-height", `${boardHeight}px`);
  els.puzzleBoard.style.setProperty("--board-size", `${Math.max(boardWidth, boardHeight)}px`);
  els.puzzleBoard.style.width = `${boardWidth}px`;
  els.puzzleBoard.style.minWidth = `${boardWidth}px`;
  els.puzzleBoard.style.height = `${boardHeight}px`;
  els.puzzleBoard.style.minHeight = `${boardHeight}px`;
  els.puzzleBoardStage.style.width = `${boardWidth * zoom}px`;
  els.puzzleBoardStage.style.height = `${boardHeight * zoom}px`;
}

function syncPuzzleBoardLayout() {
  if (clampPuzzleBoardZoomToFit() && els.puzzleBoard) {
    els.puzzleBoard.style.setProperty("--board-zoom", String(state.boardZoom));
  }
  syncPuzzleBoardStage();
  refreshPuzzleZoomControls();
  updateAllArgumentGraphs();
}

function puzzleViewportFocalPoint(options = {}) {
  if (!els.puzzleBoardViewport) return null;
  const rect = els.puzzleBoardViewport.getBoundingClientRect();
  const hasClientPoint = Number.isFinite(options.clientX)
    && Number.isFinite(options.clientY)
    && pointInRect(options.clientX, options.clientY, rect);
  const offsetX = hasClientPoint ? options.clientX - rect.left : els.puzzleBoardViewport.clientWidth / 2;
  const offsetY = hasClientPoint ? options.clientY - rect.top : els.puzzleBoardViewport.clientHeight / 2;

  return {
    boardX: (els.puzzleBoardViewport.scrollLeft + offsetX) / state.boardZoom,
    boardY: (els.puzzleBoardViewport.scrollTop + offsetY) / state.boardZoom,
    offsetX,
    offsetY,
  };
}

function restorePuzzleViewportFocalPoint(focalPoint) {
  if (!els.puzzleBoardViewport || !focalPoint) return;
  els.puzzleBoardViewport.scrollLeft = Math.max(0, (focalPoint.boardX * state.boardZoom) - focalPoint.offsetX);
  els.puzzleBoardViewport.scrollTop = Math.max(0, (focalPoint.boardY * state.boardZoom) - focalPoint.offsetY);
}

function startBoardPan(event) {
  if (event.button !== undefined && event.button !== 0) return;
  if (state.activeDrag || state.activeConnector || state.activeImageDrag) return;
  if (!isBoardPanStartTarget(event.target)) return;

  event.preventDefault();
  els.puzzleBoardViewport.setPointerCapture?.(event.pointerId);
  state.activeBoardPan = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startScrollLeft: els.puzzleBoardViewport.scrollLeft,
    startScrollTop: els.puzzleBoardViewport.scrollTop,
  };

  document.body.classList.add("board-panning");
  els.puzzleBoardViewport.addEventListener("pointermove", moveBoardPan);
  els.puzzleBoardViewport.addEventListener("pointerup", finishBoardPan, { once: true });
  els.puzzleBoardViewport.addEventListener("pointercancel", cancelBoardPan, { once: true });
}

function moveBoardPan(event) {
  const pan = state.activeBoardPan;
  if (!pan || event.pointerId !== pan.pointerId) return;

  els.puzzleBoardViewport.scrollLeft = pan.startScrollLeft - (event.clientX - pan.startX);
  els.puzzleBoardViewport.scrollTop = pan.startScrollTop - (event.clientY - pan.startY);
}

function finishBoardPan(event) {
  if (!state.activeBoardPan || event.pointerId !== state.activeBoardPan.pointerId) return;
  cleanupBoardPan(event.pointerId);
}

function cancelBoardPan(event) {
  if (!state.activeBoardPan || event.pointerId !== state.activeBoardPan.pointerId) return;
  cleanupBoardPan(event.pointerId);
}

function cleanupBoardPan(pointerId) {
  els.puzzleBoardViewport.removeEventListener("pointermove", moveBoardPan);
  els.puzzleBoardViewport.removeEventListener("pointerup", finishBoardPan);
  els.puzzleBoardViewport.removeEventListener("pointercancel", cancelBoardPan);
  try {
    els.puzzleBoardViewport.releasePointerCapture?.(pointerId);
  } catch {
    // Pointer capture may already be released after a browser-level cancel.
  }
  document.body.classList.remove("board-panning");
  state.activeBoardPan = null;
}

function isBoardPanStartTarget(target) {
  if (!(target instanceof Element)) return false;
  if (!els.puzzleBoardViewport?.contains(target)) return false;
  if (target.closest([
    "a",
    "button",
    "input",
    "select",
    "textarea",
    ".disconnect-connection-button",
  ].join(", "))) return false;

  if (state.puzzleRenderOptions.solutionMode) return true;

  return !target.closest([
    ".puzzle-event-card",
    ".argument-piece",
    ".argument-node",
    ".dropzone",
    ".argument-edge-label",
    ".argument-edge-line",
  ].join(", "));
}

function renderStoryPuzzleBoard() {
  const events = sortedGameEvents();
  const args = events.flatMap((event) => (
    eventArguments(event).filter((arg) => arg.role !== "action")
  ));
  const puzzleOptions = state.puzzleRenderOptions.solutionMode
    ? []
    : [...args, ...createDistractorArguments(args)];

  renderPuzzleSideColumns(events, puzzleOptions);

  els.puzzleBoard.append(createStoryGraphEdges(args));

  const clusterGrid = document.createElement("div");
  clusterGrid.className = "story-event-grid";
  const pieceLayer = document.createElement("div");
  pieceLayer.className = "argument-piece-layer";

  if (state.puzzleRenderOptions.solutionMode) {
    alphabetizedEvents(events).forEach((event) => {
      clusterGrid.append(createStoryEventCluster(event, els.puzzleBoard));
    });
  }

  els.puzzleBoard.append(clusterGrid, pieceLayer);
}

function renderOptions() {
  els.optionsList.innerHTML = "";
}

function renderPuzzleSideColumns(events, puzzleOptions) {
  if (els.puzzleEventColumn) {
    els.puzzleEventColumn.innerHTML = "";
    alphabetizedEvents(events).forEach((event) => {
      els.puzzleEventColumn.append(createPuzzleEventColumnCard(event));
    });
  }

  if (els.puzzleArgumentColumn) {
    els.puzzleArgumentColumn.innerHTML = "";
    if (!state.puzzleRenderOptions.solutionMode) {
      alphabetizedArguments(puzzleOptions).forEach((arg) => {
        els.puzzleArgumentColumn.append(createArgumentPiece(arg));
      });
    }
  }
}

function createPuzzleEventColumnCard(event) {
  const scene = sceneForEvent(event);
  const card = document.createElement("article");
  card.className = "puzzle-event-card";
  card.dataset.eventId = event.id;
  if (puzzleIsInteractive()) {
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Place event ${event.trigger || "Not specified"} on the puzzle board`);
  }

  const art = document.createElement("div");
  art.className = "puzzle-event-art";
  if (scene?.image_url) {
    const img = document.createElement("img");
    img.alt = scene.title;
    img.src = scene.image_url;
    art.append(img);
  } else {
    const placeholder = document.createElement("span");
    placeholder.textContent = scene?.title || `Scene ${event.scene_index + 1}`;
    art.append(placeholder);
  }

  const body = document.createElement("div");
  body.className = "puzzle-event-card-body";
  body.innerHTML = `
    <span class="piece-number">Scene ${event.scene_index + 1} / Event ${event.order + 1}</span>
    <span class="argument-node-role">Action</span>
    <strong>${escapeHtml(event.trigger || "Not specified")}</strong>
  `;

  card.append(art, body);
  return card;
}

function createEventPuzzleCard(event, hideMissing = true, showDescription = false) {
  const scene = sceneForEvent(event);
  const card = document.createElement("article");
  card.className = "event-puzzle-card";
  card.dataset.order = event.order;

  const art = document.createElement("div");
  art.className = "piece-art";
  if (scene?.image_url) {
    const img = document.createElement("img");
    img.alt = scene.title;
    img.src = scene.image_url;
    art.append(img);
  } else {
    const placeholder = document.createElement("span");
    placeholder.textContent = scene?.title || `Scene ${event.scene_index + 1}`;
    art.append(placeholder);
  }

  const body = document.createElement("div");
  body.className = "event-puzzle-body";
  body.innerHTML = `
    <span class="piece-number">Scene ${event.scene_index + 1} / Event ${event.order + 1}</span>
    ${showDescription ? `<h3>${escapeHtml(event.description)}</h3>` : ""}
  `;

  if (!showDescription) {
    const revealButton = document.createElement("button");
    revealButton.className = "event-reveal-button secondary";
    revealButton.type = "button";
    revealButton.textContent = "Show event";

    const description = document.createElement("h3");
    description.className = "event-description hidden";
    description.textContent = event.source_text || event.description;

    revealButton.addEventListener("click", () => {
      description.classList.toggle("hidden");
      revealButton.textContent = description.classList.contains("hidden") ? "Show event" : "Hide event";
    });

    body.append(revealButton, description);
  }

  body.append(createArgumentGraph(event, hideMissing));

  card.append(art, body);
  return card;
}

function createStoryEventCluster(event, graph) {
  const solutionMode = state.puzzleRenderOptions.solutionMode;
  const interactive = puzzleIsInteractive();
  const scene = sceneForEvent(event);
  const cluster = document.createElement("div");
  cluster.className = "event-graph-cluster";
  cluster.dataset.eventId = event.id;

  const sceneArt = document.createElement("div");
  sceneArt.className = "event-action-art";
  if (scene?.image_url) {
    const img = document.createElement("img");
    img.alt = scene.title;
    img.src = scene.image_url;
    sceneArt.append(img);
  } else {
    const placeholder = document.createElement("span");
    placeholder.textContent = scene?.title || `Scene ${event.scene_index + 1}`;
    sceneArt.append(placeholder);
  }

  const actionNode = document.createElement("div");
  actionNode.className = solutionMode
    ? "argument-node action-node event-action-node"
    : `argument-node action-node event-action-node ${interactive ? "movable-image-node" : ""}`;
  actionNode.innerHTML = `
    <span class="piece-number">Scene ${event.scene_index + 1} / Event ${event.order + 1}</span>
    <span class="argument-node-role">Action</span>
    <strong>${escapeHtml(event.trigger)}</strong>
  `;
  actionNode.prepend(sceneArt);

  cluster.append(actionNode);

  eventArguments(event)
    .filter((arg) => arg.role !== "action")
    .forEach((arg) => {
      const branch = document.createElement("div");
      branch.className = `argument-branch ${arg.role}-branch`;

      const edgeLabel = document.createElement("span");
      edgeLabel.className = `argument-edge-label ${arg.role}-edge-label`;
      edgeLabel.dataset.edgeId = arg.id;
      edgeLabel.dataset.eventId = event.id;
      edgeLabel.textContent = relationLabel(arg.role);
      if (interactive) {
        edgeLabel.tabIndex = 0;
        edgeLabel.setAttribute("role", "button");
        edgeLabel.setAttribute("aria-label", `Drag ${arg.label} relation to a puzzle piece`);
      }

      const disconnectButton = document.createElement("button");
      disconnectButton.className = "disconnect-connection-button";
      disconnectButton.type = "button";
      disconnectButton.hidden = true;
      disconnectButton.dataset.argumentId = arg.id;
      disconnectButton.dataset.eventId = event.id;
      disconnectButton.setAttribute("aria-label", `Disconnect ${arg.label}`);
      disconnectButton.addEventListener("click", () => {
        if (!puzzleIsInteractive()) return;
        const slot = node.querySelector(".dropzone");
        if (!slot) return;
        clearSlotConnection(slot);
        resetEmptyDropzones();
        notifyPuzzleProgressChanged();
        requestAnimationFrame(updateAllArgumentGraphs);
      });

      const node = document.createElement("div");
      node.className = solutionMode
        ? `argument-node solution-argument-node ${arg.role}-node`
        : `argument-node argument-target-node ${arg.role}-node`;
      node.dataset.argumentId = arg.id;
      node.append(solutionMode ? createArgumentNodeContent(arg, false) : createStoryDropzone(arg));

      branch.append(node);
      cluster.append(branch);
      graph.append(edgeLabel);
      if (interactive) graph.append(disconnectButton);
    });

  return cluster;
}

function createArgumentGraph(event, hideMissing) {
  const graph = document.createElement("div");
  graph.className = "argument-graph";
  graph.append(createArgumentGraphEdges());

  const actionNode = document.createElement("div");
  actionNode.className = "argument-node action-node";
  actionNode.innerHTML = `
    <span class="argument-node-role">Action</span>
    <strong>${escapeHtml(event.trigger)}</strong>
  `;
  graph.append(actionNode);

  const pieceLayer = document.createElement("div");
  pieceLayer.className = "argument-piece-layer";

  const movableArgs = [];
  eventArguments(event)
    .filter((arg) => arg.role !== "action")
    .forEach((arg, index) => {
      const branch = document.createElement("div");
      branch.className = `argument-branch ${arg.role}-branch`;

      const edgeLabel = document.createElement("span");
      edgeLabel.className = `argument-edge-label ${arg.role}-edge-label`;
      edgeLabel.dataset.edgeRole = arg.role;
      edgeLabel.textContent = relationLabel(arg.role);

      const node = document.createElement("div");
      node.className = `argument-node ${arg.role}-node`;
      if (hideMissing && state.missingArgumentIds.has(arg.id)) {
        node.classList.add("argument-target-node");
      }
      node.append(createArgumentNodeContent(arg, hideMissing));

      branch.append(node);
      graph.append(edgeLabel, branch);

      if (hideMissing && state.missingArgumentIds.has(arg.id)) {
        movableArgs.push({ arg, index });
      }
    });

  shuffled(movableArgs).forEach(({ arg }, index) => {
    const piece = createArgumentPiece(arg);
    piece.classList.add("board-piece");
    const position = initialBoardPiecePosition(index);
    piece.style.left = `${position.x}%`;
    piece.style.top = `${position.y}%`;
    pieceLayer.append(piece);
  });

  graph.append(pieceLayer);
  return graph;
}

function createStoryGraphEdges(args) {
  const markerId = `storyArgumentArrow-${Math.random().toString(36).slice(2)}`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("argument-edges");
  svg.setAttribute("aria-hidden", "true");

  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
  marker.setAttribute("id", markerId);
  marker.setAttribute("viewBox", "0 0 10 10");
  marker.setAttribute("refX", "8");
  marker.setAttribute("refY", "5");
  marker.setAttribute("markerWidth", "6");
  marker.setAttribute("markerHeight", "6");
  marker.setAttribute("orient", "auto");

  const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
  arrow.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
  arrow.setAttribute("class", "argument-edge-arrow");
  marker.append(arrow);
  defs.append(marker);
  svg.append(defs);

  args.forEach((arg) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.dataset.edgeId = arg.id;
    path.dataset.edgeRole = arg.role;
    path.setAttribute("class", `argument-edge-line ${arg.role}-edge-line`);
    path.setAttribute("marker-end", `url(#${markerId})`);
    svg.append(path);
  });

  return svg;
}

function createArgumentGraphEdges() {
  const markerId = `argumentArrow-${Math.random().toString(36).slice(2)}`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("argument-edges");
  svg.setAttribute("aria-hidden", "true");

  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
  marker.setAttribute("id", markerId);
  marker.setAttribute("viewBox", "0 0 10 10");
  marker.setAttribute("refX", "8");
  marker.setAttribute("refY", "5");
  marker.setAttribute("markerWidth", "6");
  marker.setAttribute("markerHeight", "6");
  marker.setAttribute("orient", "auto");

  const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
  arrow.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
  arrow.setAttribute("class", "argument-edge-arrow");
  marker.append(arrow);
  defs.append(marker);
  svg.append(defs);

  ["agent", "location", "patient", "time"].forEach((role) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.dataset.edgeRole = role;
    path.setAttribute("class", `argument-edge-line ${role}-edge-line`);
    path.setAttribute("marker-end", `url(#${markerId})`);
    svg.append(path);
  });

  return svg;
}

function updateAllArgumentGraphs() {
  document.querySelectorAll(".argument-graph").forEach(updateArgumentGraphEdges);
}

function updateArgumentGraphEdges(graph) {
  if (graph.classList.contains("story-argument-graph")) {
    updateStoryArgumentGraphEdges(graph);
    return;
  }

  const svg = graph.querySelector(".argument-edges");
  const action = graph.querySelector(".action-node");
  if (!svg || !action) return;

  const graphScale = argumentGraphScale(graph);
  const graphRect = graph.getBoundingClientRect();
  const graphWidth = graphRect.width / graphScale;
  const graphHeight = graphRect.height / graphScale;
  svg.setAttribute("viewBox", `0 0 ${graphWidth} ${graphHeight}`);

  ["agent", "patient", "location", "time"].forEach((role) => {
    const target = graph.querySelector(`.${role}-node`);
    const path = svg.querySelector(`[data-edge-role="${role}"]`);
    const label = graph.querySelector(`.argument-edge-label[data-edge-role="${role}"]`);

    if (!target || !path || !label) return;

    const sourceRect = relativeRect(action, graphRect, graphScale);
    const targetRect = relativeRect(edgeTargetElement(target), graphRect, graphScale);
    const sourceCenter = rectCenter(sourceRect);
    const targetCenter = rectCenter(targetRect);
    const start = rectAnchor(sourceRect, targetCenter, 8);
    const end = rectAnchor(targetRect, sourceCenter, 8);
    const curve = edgeCurve(start, end, role);
    const labelPoint = pointOnCubic(start, curve.controlOne, curve.controlTwo, end, 0.5);

    path.setAttribute(
      "d",
      `M ${start.x} ${start.y} C ${curve.controlOne.x} ${curve.controlOne.y}, ${curve.controlTwo.x} ${curve.controlTwo.y}, ${end.x} ${end.y}`,
    );
    label.style.left = `${labelPoint.x}px`;
    label.style.top = `${labelPoint.y}px`;
  });
}

function updateStoryArgumentGraphEdges(graph) {
  const svg = graph.querySelector(".argument-edges");
  if (!svg) return;

  const graphScale = argumentGraphScale(graph);
  const graphRect = graph.getBoundingClientRect();
  const graphWidth = graphRect.width / graphScale;
  const graphHeight = graphRect.height / graphScale;
  svg.setAttribute("viewBox", `0 0 ${graphWidth} ${graphHeight}`);

  graph.querySelectorAll(".event-graph-cluster .argument-branch > .argument-node[data-argument-id]").forEach((target) => {
    const cluster = target.closest(".event-graph-cluster");
    const action = cluster?.querySelector(".action-node");
    const argumentId = target.dataset.argumentId;
    const path = svg.querySelector(`[data-edge-id="${cssEscape(argumentId)}"]`);
    const label = graph.querySelector(`.argument-edge-label[data-edge-id="${cssEscape(argumentId)}"]`);
    const disconnectButton = graph.querySelector(`.disconnect-connection-button[data-argument-id="${cssEscape(argumentId)}"]`);
    if (!action || !path || !label) return;

    const role = path.dataset.edgeRole;
    const sourceRect = relativeRect(action, graphRect, graphScale);
    const targetRect = connectorTargetRect(target, graphRect, graphScale, argumentId);
    const sourceCenter = rectCenter(sourceRect);
    const targetCenter = rectCenter(targetRect);
    const start = rectAnchor(sourceRect, targetCenter, 8);
    const end = rectAnchor(targetRect, sourceCenter, 8);
    const curve = edgeCurve(start, end, role);
    const labelPoint = pointOnCubic(start, curve.controlOne, curve.controlTwo, end, 0.5);

    path.setAttribute(
      "d",
      `M ${start.x} ${start.y} C ${curve.controlOne.x} ${curve.controlOne.y}, ${curve.controlTwo.x} ${curve.controlTwo.y}, ${end.x} ${end.y}`,
    );
    label.style.left = `${labelPoint.x}px`;
    label.style.top = `${labelPoint.y}px`;
    updateDisconnectButton(disconnectButton, target, end);
  });
}

function updateDisconnectButton(button, target, end) {
  if (!button) return;

  const slot = target.querySelector(".dropzone");
  const connected = Boolean(slot?.dataset.connectedPieceId);
  button.hidden = !connected;
  if (!connected) return;

  button.style.left = `${end.x}px`;
  button.style.top = `${end.y}px`;
}

function connectorTargetRect(target, graphRect, graphScale, argumentId) {
  if (state.activeConnector?.argumentId === argumentId) {
    return pointRect(relativePoint(state.activeConnector.x, state.activeConnector.y, graphRect, graphScale));
  }

  const connectedPiece = connectedPieceForTarget(target);
  if (connectedPiece) {
    return connectedPieceAnchorRect(target, connectedPiece, graphRect, graphScale);
  }

  return relativeRect(edgeTargetElement(target), graphRect, graphScale);
}

function connectedPieceAnchorRect(target, piece, graphRect, graphScale) {
  const pieceRect = relativeRect(piece, graphRect, graphScale);
  const slot = target.querySelector(".dropzone");
  const connectedSlots = connectedSlotsForPiece(piece);
  const index = Math.max(0, connectedSlots.indexOf(slot));
  const point = connectionAnchorPoint(pieceRect, index, connectedSlots.length);
  return {
    left: point.x - 4,
    top: point.y - 4,
    width: 8,
    height: 8,
  };
}

function connectionAnchorPoint(rect, index, total) {
  const anchors = [
    { x: 0.5, y: 0 },
    { x: 1, y: 0.28 },
    { x: 1, y: 0.72 },
    { x: 0.5, y: 1 },
    { x: 0, y: 0.72 },
    { x: 0, y: 0.28 },
  ];

  if (total <= anchors.length) {
    const anchor = anchors[index % anchors.length];
    return {
      x: rect.left + rect.width * anchor.x,
      y: rect.top + rect.height * anchor.y,
    };
  }

  const angle = (-Math.PI / 2) + (Math.PI * 2 * index) / total;
  return {
    x: rect.left + rect.width / 2 + Math.cos(angle) * rect.width * 0.52,
    y: rect.top + rect.height / 2 + Math.sin(angle) * rect.height * 0.52,
  };
}

function edgeTargetElement(target) {
  const placedPiece = target.querySelector(".argument-piece");
  if (placedPiece) return placedPiece;

  const connectedPiece = connectedPieceForTarget(target);
  if (connectedPiece) return connectedPiece;

  const activeSlot = state.activeDrag?.currentSlot;
  if (activeSlot && target.contains(activeSlot)) return state.activeDrag.piece;

  return target;
}

function relativePoint(clientX, clientY, parentRect, scale = 1) {
  return {
    x: (clientX - parentRect.left) / scale,
    y: (clientY - parentRect.top) / scale,
  };
}

function pointRect(point) {
  return {
    left: point.x,
    top: point.y,
    width: 0,
    height: 0,
  };
}

function argumentGraphScale(graph) {
  return graph === els.puzzleBoard || graph.closest(".puzzle-board") === els.puzzleBoard ? state.boardZoom : 1;
}

function relativeRect(element, parentRect, scale = 1) {
  const rect = element.getBoundingClientRect();
  return {
    left: (rect.left - parentRect.left) / scale,
    top: (rect.top - parentRect.top) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  };
}

function rectCenter(rect) {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function rectAnchor(rect, toward, gap) {
  const center = rectCenter(rect);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  const length = Math.hypot(dx, dy) || 1;
  const scale = Math.min(
    rect.width / 2 / Math.max(Math.abs(dx), 0.001),
    rect.height / 2 / Math.max(Math.abs(dy), 0.001),
  );

  return {
    x: center.x + (dx * scale) + (dx / length) * gap,
    y: center.y + (dy * scale) + (dy / length) * gap,
  };
}

function edgeCurve(start, end, role) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const bend = role === "agent" || role === "time" ? 0 : Math.min(34, Math.abs(dx) * 0.16);
  const vertical = role === "agent" || role === "time";

  if (vertical) {
    return {
      controlOne: { x: start.x, y: start.y + dy * 0.45 },
      controlTwo: { x: end.x, y: end.y - dy * 0.45 },
    };
  }

  return {
    controlOne: { x: start.x + dx * 0.48, y: start.y - bend },
    controlTwo: { x: end.x - dx * 0.48, y: end.y - bend },
  };
}

function pointOnCubic(start, controlOne, controlTwo, end, t) {
  const oneMinusT = 1 - t;
  return {
    x: oneMinusT ** 3 * start.x
      + 3 * oneMinusT ** 2 * t * controlOne.x
      + 3 * oneMinusT * t ** 2 * controlTwo.x
      + t ** 3 * end.x,
    y: oneMinusT ** 3 * start.y
      + 3 * oneMinusT ** 2 * t * controlOne.y
      + 3 * oneMinusT * t ** 2 * controlTwo.y
      + t ** 3 * end.y,
  };
}

function createArgumentNodeContent(arg, hideMissing) {
  const fragment = document.createDocumentFragment();

  if (hideMissing && state.missingArgumentIds.has(arg.id)) {
    fragment.append(createStoryDropzone(arg));
    return fragment;
  }

  const role = document.createElement("span");
  role.className = "argument-node-role";
  role.textContent = arg.label;
  fragment.append(role);

  const value = document.createElement("strong");
  value.textContent = arg.value;
  fragment.append(value);
  return fragment;
}

function createStoryDropzone(arg) {
  const dropzone = document.createElement("div");
  dropzone.className = "dropzone argument-dropzone";
  dropzone.tabIndex = 0;
  dropzone.textContent = "";
  dropzone.dataset.acceptArgumentId = arg.id;
  dropzone.dataset.argumentLabel = arg.label;
  dropzone.setAttribute("role", "button");
  dropzone.setAttribute("aria-label", `Place ${arg.label} node`);
  return dropzone;
}

function relationLabel(role) {
  return {
    agent: "does",
    patient: "acts on",
    location: "happens at",
    time: "happens when",
  }[role] || "relates to";
}

function eventArguments(event) {
  const agent = normalizeList(event.agent).join(", ");
  const patient = normalizeList(event.patient).join(", ");
  return [
    ["action", "Action", event.trigger || "Not specified"],
    ["agent", "Agent", agent || "Not specified"],
    ["patient", "Patient", patient || "Not specified"],
    ["location", "Where", event.location || "Not specified"],
    ["time", "When", event.time || "Not specified"],
  ]
    .map(([role, label, value]) => ({
      id: `${event.id}:${role}`,
      eventId: event.id,
      eventOrder: event.order,
      role,
      label,
      value,
    }));
}

function createDistractorArguments(args) {
  const validArgs = args.filter((arg) => arg.value && arg.value !== "Not specified");
  const distractorCount = Math.ceil(args.length * DISTRACTOR_OPTION_RATE);
  const usedValues = new Set(args.map((arg) => normalizeComparableText(arg.value)));
  const distractors = [];

  for (const arg of validArgs) {
    if (distractors.length >= distractorCount) break;
    const value = distractorValueForArgument(arg, usedValues);
    if (!value) continue;

    usedValues.add(normalizeComparableText(value));
    distractors.push({
      ...arg,
      id: `${arg.id}:distractor-${distractors.length + 1}`,
      value,
      isDistractor: true,
      sourceArgumentId: arg.id,
    });
  }

  return distractors;
}

function distractorValueForArgument(arg, usedValues) {
  const candidates = [
    mappedDistractorValue(arg.value),
    roleDistractorValue(arg),
    typoDistractorValue(arg.value),
    adjacentRoleDistractorValue(arg),
  ].filter(Boolean);

  return candidates.find((candidate) => (
    normalizeComparableText(candidate) !== normalizeComparableText(arg.value)
    && !usedValues.has(normalizeComparableText(candidate))
  )) || null;
}

function mappedDistractorValue(value) {
  const normalized = normalizeComparableText(value);
  const replacements = [
    ["plastic", "plythene"],
    ["polythene", "plastic"],
    ["sea", "ocean"],
    ["ocean", "sea"],
    ["water", "river water"],
    ["stone", "brick"],
    ["brick", "stone"],
    ["steps", "stairway"],
    ["mother", "aunt"],
    ["father", "uncle"],
    ["child", "younger sibling"],
    ["women", "girls"],
    ["men", "boys"],
    ["anger", "frustration"],
    ["breathing", "swimming"],
    ["underwater", "near the shore"],
    ["island", "coast"],
    ["school", "classroom"],
    ["home", "house"],
    ["city", "town"],
    ["morning", "afternoon"],
    ["night", "evening"],
  ];

  const replacement = replacements.find(([term]) => normalized.includes(term));
  if (!replacement) return null;

  const pattern = new RegExp(`\\b${escapeRegExp(replacement[0])}\\b`, "i");
  return String(value).replace(pattern, replacement[1]);
}

function roleDistractorValue(arg) {
  const value = String(arg.value || "").trim();
  if (!value) return null;

  if (arg.role === "location") return nearbyLocationLabel(value);
  if (arg.role === "time") return nearbyTimeLabel(value);
  if (arg.role === "agent") return nearbyActorLabel(value);
  if (arg.role === "patient") return nearbyObjectLabel(value);
  return null;
}

function nearbyLocationLabel(value) {
  if (/^(in|on|at|near)\b/i.test(value)) return value.replace(/^(in|on|at|near)\b/i, "near");
  return `near ${value}`;
}

function nearbyTimeLabel(value) {
  if (/morning/i.test(value)) return value.replace(/morning/i, "afternoon");
  if (/afternoon/i.test(value)) return value.replace(/afternoon/i, "evening");
  if (/evening|night/i.test(value)) return value.replace(/evening|night/i, "morning");
  return `later ${value}`;
}

function nearbyActorLabel(value) {
  if (/\bmother\b/i.test(value)) return value.replace(/\bmother\b/i, "aunt");
  if (/\bfather\b/i.test(value)) return value.replace(/\bfather\b/i, "uncle");
  if (/\bwomen\b/i.test(value)) return value.replace(/\bwomen\b/i, "girls");
  if (/\bmen\b/i.test(value)) return value.replace(/\bmen\b/i, "boys");
  return `another ${value}`;
}

function nearbyObjectLabel(value) {
  if (/\band\b/i.test(value)) return value.replace(/\band\b.*$/i, "");
  return `similar ${value}`;
}

function typoDistractorValue(value) {
  const text = String(value || "").trim();
  const words = text.match(/[A-Za-z]{5,}/g);
  if (!words?.length) return null;

  const word = words[0];
  if (/plastic/i.test(word)) return text.replace(word, "plythene");
  const typo = `${word.slice(0, 2)}${word.slice(3, 4)}${word.slice(2, 3)}${word.slice(4)}`;
  return text.replace(word, typo);
}

function adjacentRoleDistractorValue(arg) {
  const event = eventById(arg.eventId);
  if (!event) return null;
  const alternate = eventArguments(event).find((candidate) => (
    candidate.role !== "action"
    && candidate.role !== arg.role
    && candidate.value
    && candidate.value !== "Not specified"
  ));
  return alternate?.value || null;
}

function createArgumentPiece(arg, showLabel = true) {
  const node = els.template.content.firstElementChild.cloneNode(true);
  node.classList.add("argument-node", `${arg.role}-answer-node`);
  node.dataset.argumentId = arg.id;
  node.dataset.argumentLabel = arg.label;
  node.dataset.argumentRole = arg.role;
  node.dataset.argumentValue = arg.value;
  if (arg.isDistractor) {
    node.dataset.distractor = "true";
    node.dataset.sourceArgumentId = arg.sourceArgumentId;
  }
  const value = String(arg.value || "").trim();
  const valueMarkup = value === "Not specified"
    ? '<strong class="not-specified-value" aria-label="Not specified" title="Not specified"><span class="not-specified-icon" aria-hidden="true"></span></strong>'
    : `<strong>${escapeHtml(arg.value)}</strong>`;
  node.innerHTML = `
    ${showLabel ? `<span class="argument-node-role">${escapeHtml(arg.label)}</span>` : ""}
    ${valueMarkup}
  `;
  node.setAttribute("aria-pressed", "false");
  node.disabled = !puzzleIsInteractive();
  return node;
}

function initialBoardPiecePosition(index) {
  return [
    { x: 8, y: 70 },
    { x: 35, y: 72 },
    { x: 62, y: 70 },
    { x: 24, y: 12 },
    { x: 54, y: 12 },
  ][index % 5];
}

function alphabetizedEvents(events) {
  return [...events].sort((a, b) => (
    alphaCompare(eventSortLabel(a), eventSortLabel(b))
    || (a.order - b.order)
    || String(a.id || "").localeCompare(String(b.id || ""))
  ));
}

function eventSortLabel(event) {
  return `${event.trigger || ""} ${event.description || ""}`.trim();
}

function alphabetizedArguments(args) {
  return [...args].sort((a, b) => (
    alphaCompare(a.value, b.value)
    || alphaCompare(a.label, b.label)
    || alphaCompare(eventSortLabel(eventById(a.eventId) || {}), eventSortLabel(eventById(b.eventId) || {}))
    || alphaCompare(a.id, b.id)
  ));
}

function alphaCompare(a, b) {
  return String(a || "").localeCompare(String(b || ""), undefined, {
    sensitivity: "base",
    numeric: true,
  });
}

function enablePuzzlePieceMovement() {
  const scope = els.puzzleLayout || document;
  scope.querySelectorAll(".argument-piece").forEach(enableArgumentPiece);
  scope.querySelectorAll(".puzzle-event-card").forEach(enablePuzzleEventCard);
  els.puzzleBoard?.querySelectorAll(".story-argument-graph .event-graph-cluster")
    .forEach(enableStoryEventClusterInteractions);
}

function enableArgumentPiece(piece) {
  piece.addEventListener("pointerdown", (event) => startPieceMove(event, piece));
}

function enablePuzzleEventCard(card) {
  card.addEventListener("pointerdown", (event) => startEventMove(event, card));
}

function enableStoryEventClusterInteractions(cluster) {
  const graph = cluster.closest(".story-argument-graph");
  const event = eventById(cluster.dataset.eventId);
  const argumentIds = new Set(
    event ? eventArguments(event)
      .filter((arg) => arg.role !== "action")
      .map((arg) => arg.id) : [],
  );

  cluster.querySelectorAll(".movable-image-node").forEach((node) => {
    node.addEventListener("pointerdown", (event) => startImageBoxMove(event, node));
  });

  graph?.querySelectorAll(`.argument-edge-label[data-event-id="${cssEscape(cluster.dataset.eventId || "")}"]`).forEach((label) => {
    label.addEventListener("pointerdown", (event) => startConnectorDrag(event, label.dataset.edgeId));
  });

  graph?.querySelectorAll(".argument-edge-line[data-edge-id]").forEach((path) => {
    if (!argumentIds.has(path.dataset.edgeId)) return;
    path.addEventListener("pointerdown", (event) => startConnectorDrag(event, path.dataset.edgeId));
  });

  cluster.querySelectorAll(".argument-target-node[data-argument-id]").forEach((target) => {
    target.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".argument-piece")) return;
      startConnectorDrag(event, target.dataset.argumentId);
    });
  });

  cluster.querySelectorAll(".dropzone").forEach((slot) => {
    slot.addEventListener("keydown", (event) => {
      if (event.target !== slot) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      moveFocusedPieceToSlot(slot);
    });
  });
}

function startImageBoxMove(event, node) {
  if (event.button !== undefined && event.button !== 0) return;
  event.preventDefault();

  state.activeImageDrag = {
    node,
    startX: Number(node.dataset.moveX) || 0,
    startY: Number(node.dataset.moveY) || 0,
    pointerX: event.clientX,
    pointerY: event.clientY,
  };

  node.classList.add("moving");
  document.addEventListener("pointermove", moveImageBox);
  document.addEventListener("pointerup", finishImageBoxMove, { once: true });
  document.addEventListener("pointercancel", cancelImageBoxMove, { once: true });
}

function moveImageBox(event) {
  const drag = state.activeImageDrag;
  if (!drag) return;

  const nextX = drag.startX + (event.clientX - drag.pointerX) / state.boardZoom;
  const nextY = drag.startY + (event.clientY - drag.pointerY) / state.boardZoom;
  setImageBoxPosition(drag.node, nextX, nextY);
  requestAnimationFrame(updateAllArgumentGraphs);
}

function finishImageBoxMove() {
  if (!state.activeImageDrag) return;

  document.removeEventListener("pointermove", moveImageBox);
  document.removeEventListener("pointercancel", cancelImageBoxMove);
  state.activeImageDrag.node.classList.remove("moving");
  state.activeImageDrag = null;
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cancelImageBoxMove() {
  const drag = state.activeImageDrag;
  if (!drag) return;

  document.removeEventListener("pointermove", moveImageBox);
  document.removeEventListener("pointerup", finishImageBoxMove);
  setImageBoxPosition(drag.node, drag.startX, drag.startY);
  drag.node.classList.remove("moving");
  state.activeImageDrag = null;
  requestAnimationFrame(updateAllArgumentGraphs);
}

function setImageBoxPosition(node, x, y) {
  node.dataset.moveX = String(x);
  node.dataset.moveY = String(y);
  node.style.transform = `translate(${x}px, ${y}px)`;
  syncClusterArgumentTargets(node.closest(".event-graph-cluster"));
}

function syncClusterArgumentTargets(cluster) {
  if (!cluster) return;

  const action = cluster.querySelector(".movable-image-node");
  const x = Number(action?.dataset.moveX) || 0;
  const y = Number(action?.dataset.moveY) || 0;

  cluster.querySelectorAll(".argument-target-node[data-argument-id]").forEach((target) => {
    const slot = target.querySelector(".dropzone");
    const hasPlacedPiece = Boolean(target.querySelector(".argument-piece"));
    const hasConnectedPiece = Boolean(slot?.dataset.connectedPieceId);
    target.style.transform = hasPlacedPiece || hasConnectedPiece ? "" : `translate(${x}px, ${y}px)`;
  });
}

function startConnectorDrag(event, argumentId) {
  if (!puzzleIsInteractive()) return;
  if (event.button !== undefined && event.button !== 0) return;
  event.preventDefault();

  state.activeConnector = {
    argumentId,
    x: event.clientX,
    y: event.clientY,
    currentPiece: null,
  };

  document.body.classList.add("connector-dragging");
  setCurrentConnectorPiece(pieceFromPoint(event.clientX, event.clientY));
  requestAnimationFrame(updateAllArgumentGraphs);

  document.addEventListener("pointermove", moveConnector);
  document.addEventListener("pointerup", finishConnectorDrag, { once: true });
  document.addEventListener("pointercancel", cancelConnectorDrag, { once: true });
}

function moveConnector(event) {
  const connector = state.activeConnector;
  if (!connector) return;

  connector.x = event.clientX;
  connector.y = event.clientY;
  setCurrentConnectorPiece(pieceFromPoint(event.clientX, event.clientY));
  requestAnimationFrame(updateAllArgumentGraphs);
}

function finishConnectorDrag(event) {
  const connector = state.activeConnector;
  if (!connector) return;

  document.removeEventListener("pointermove", moveConnector);
  document.removeEventListener("pointercancel", cancelConnectorDrag);

  const piece = pieceFromPoint(event.clientX, event.clientY) || connector.currentPiece;
  const slot = dropzoneForArgument(connector.argumentId);
  if (piece && slot) {
    connectSlotToPiece(slot, piece);
    resetEmptyDropzones();
  }

  cleanupConnectorDrag();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cancelConnectorDrag() {
  document.removeEventListener("pointermove", moveConnector);
  document.removeEventListener("pointerup", finishConnectorDrag);
  cleanupConnectorDrag();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cleanupConnectorDrag() {
  setCurrentConnectorPiece(null);
  document.body.classList.remove("connector-dragging");
  state.activeConnector = null;
}

function setCurrentConnectorPiece(piece) {
  const connector = state.activeConnector;
  if (!connector || connector.currentPiece === piece) return;
  if (connector.currentPiece) connector.currentPiece.classList.remove("connector-over");
  connector.currentPiece = piece;
  if (connector.currentPiece) connector.currentPiece.classList.add("connector-over");
}

function pieceFromPoint(x, y) {
  return document.elementsFromPoint(x, y)
    .map((element) => element.closest(".argument-piece"))
    .find(Boolean) || null;
}

function dropzoneForArgument(argumentId) {
  return Array.from(els.puzzleBoard.querySelectorAll(".dropzone"))
    .find((slot) => slot.dataset.acceptArgumentId === argumentId) || null;
}

function connectSlotToPiece(slot, piece) {
  clearSlotConnection(slot);
  clearSlotScore(slot);
  slot.dataset.connectedPieceId = piece.dataset.argumentId;
  slot.classList.add("connected");
  slot.classList.remove("correct", "incorrect");
  slot.setAttribute("aria-label", `${slot.dataset.argumentLabel || "Argument"} connected.`);
  piece.classList.add("connected-piece");
  syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
  notifyPuzzleProgressChanged();
}

function clearPieceConnections(piece) {
  document.querySelectorAll(".dropzone.connected").forEach((slot) => {
    if (slot.dataset.connectedPieceId !== piece.dataset.argumentId) return;
    delete slot.dataset.connectedPieceId;
    slot.classList.remove("connected", "correct", "incorrect");
    clearSlotScore(slot);
    syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
  });
  piece.classList.remove("connected-piece");
}

function clearSlotConnection(slot) {
  const connectedPiece = connectedPieceForSlot(slot);
  delete slot.dataset.connectedPieceId;
  slot.classList.remove("connected", "correct", "incorrect");
  clearSlotScore(slot);
  slot.setAttribute("aria-label", `Place ${slot.dataset.argumentLabel || "argument"} node`);
  syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
  if (!connectedPiece) return;

  const stillConnected = connectedSlotsForPiece(connectedPiece).length > 0;
  if (!stillConnected) connectedPiece.classList.remove("connected-piece");
}

function connectedPieceForTarget(target) {
  const slot = target.querySelector(".dropzone");
  return slot ? connectedPieceForSlot(slot) : null;
}

function connectedPieceForSlot(slot) {
  const connectedPieceId = slot.dataset.connectedPieceId;
  if (!connectedPieceId) return null;
  return allPuzzlePieces()
    .find((piece) => piece.dataset.argumentId === connectedPieceId) || null;
}

function connectedSlotsForPiece(piece) {
  return Array.from(els.puzzleBoard.querySelectorAll(".dropzone.connected"))
    .filter((slot) => slot.dataset.connectedPieceId === piece.dataset.argumentId);
}

function allPuzzlePieces() {
  return [
    ...Array.from(els.puzzleBoard?.querySelectorAll(".argument-piece") || []),
    ...Array.from(els.puzzleArgumentColumn?.querySelectorAll(".argument-piece") || []),
  ];
}

function startEventMove(event, card) {
  if (event.button !== undefined && event.button !== 0) return;
  if (!puzzleIsInteractive()) return;
  event.preventDefault();

  const originParent = card.parentElement;
  const originNextSibling = card.nextSibling;
  const rect = card.getBoundingClientRect();
  const placeholder = document.createElement("div");
  placeholder.className = "puzzle-event-placeholder";
  placeholder.style.height = `${rect.height}px`;
  originParent.insertBefore(placeholder, originNextSibling);

  card.classList.add("moving");
  card.style.position = "fixed";
  card.style.left = `${rect.left}px`;
  card.style.top = `${rect.top}px`;
  card.style.width = `${rect.width}px`;
  card.style.zIndex = "50";
  card.style.pointerEvents = "none";
  document.body.append(card);

  state.activeEventDrag = {
    card,
    placeholder,
    originParent,
    originNextSibling,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    placed: false,
  };

  document.addEventListener("pointermove", moveEventCard);
  document.addEventListener("pointerup", finishEventMove, { once: true });
  document.addEventListener("pointercancel", cancelEventMove, { once: true });
}

function moveEventCard(event) {
  const drag = state.activeEventDrag;
  if (!drag) return;

  drag.card.style.left = `${event.clientX - drag.offsetX}px`;
  drag.card.style.top = `${event.clientY - drag.offsetY}px`;
}

function finishEventMove(event) {
  const drag = state.activeEventDrag;
  if (!drag) return;

  document.removeEventListener("pointermove", moveEventCard);
  document.removeEventListener("pointercancel", cancelEventMove);

  const graph = storyBoardGraphFromPoint(event.clientX, event.clientY);
  if (graph) {
    drag.placed = placeEventOnBoard(
      drag.card,
      graph,
      event.clientX - drag.offsetX,
      event.clientY - drag.offsetY,
    );
  }

  if (!drag.placed) restoreEventToOrigin(drag);
  cleanupActiveEventMove();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cancelEventMove() {
  const drag = state.activeEventDrag;
  if (!drag) return;

  document.removeEventListener("pointermove", moveEventCard);
  document.removeEventListener("pointerup", finishEventMove);
  restoreEventToOrigin(drag);
  cleanupActiveEventMove();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function placeEventOnBoard(card, graph, viewportLeft, viewportTop) {
  const event = eventById(card.dataset.eventId);
  if (!event) return false;

  const cluster = createPlacedEventCluster(event, graph);
  const graphScale = argumentGraphScale(graph);
  const graphRect = graph.getBoundingClientRect();
  const clusterRect = cluster.getBoundingClientRect();
  const left = clamp(
    (viewportLeft - graphRect.left) / graphScale,
    8,
    (graphRect.width - clusterRect.width) / graphScale - 8,
  );
  const top = clamp(
    (viewportTop - graphRect.top) / graphScale,
    8,
    (graphRect.height - clusterRect.height) / graphScale - 8,
  );

  setEventClusterBoardPosition(cluster, `${left}px`, `${top}px`);
  card.remove();
  notifyPuzzleProgressChanged();
  return true;
}

function createPlacedEventCluster(event, graph) {
  const existing = graph.querySelector(`.event-graph-cluster[data-event-id="${cssEscape(event.id)}"]`);
  if (existing) return existing;

  const cluster = createStoryEventCluster(event, graph);
  cluster.classList.add("board-event-cluster");
  setEventClusterBoardPosition(cluster, "8px", "8px");
  const pieceLayer = graph.querySelector(".argument-piece-layer");
  graph.insertBefore(cluster, pieceLayer || null);
  enableStoryEventClusterInteractions(cluster);
  removeEventColumnCard(event.id);
  return cluster;
}

function setEventClusterBoardPosition(cluster, left, top) {
  cluster.style.left = left;
  cluster.style.top = top;
}

function removeEventColumnCard(eventId) {
  els.puzzleEventColumn
    ?.querySelector(`.puzzle-event-card[data-event-id="${cssEscape(eventId)}"]`)
    ?.remove();
}

function restoreEventToOrigin(drag) {
  if (drag.originNextSibling?.parentElement === drag.originParent) {
    drag.originParent.insertBefore(drag.card, drag.originNextSibling);
  } else {
    drag.originParent.append(drag.card);
  }
}

function cleanupActiveEventMove() {
  const drag = state.activeEventDrag;
  if (!drag) return;

  drag.placeholder.remove();
  if (!drag.placed) {
    drag.card.classList.remove("moving");
    drag.card.removeAttribute("style");
  }
  state.activeEventDrag = null;
}

function startPieceMove(event, piece) {
  if (event.button !== undefined && event.button !== 0) return;
  if (!puzzleIsInteractive()) return;
  event.preventDefault();

  const originParent = piece.parentElement;
  const originNextSibling = piece.nextSibling;
  const originSlot = originParent?.classList.contains("dropzone") ? originParent : null;
  const originLeft = piece.style.left;
  const originTop = piece.style.top;
  const rect = piece.getBoundingClientRect();
  const placeholder = originSlot ? document.createElement("div") : null;

  if (placeholder) {
    placeholder.className = "piece-placeholder";
    placeholder.style.width = `${rect.width}px`;
    placeholder.style.height = `${rect.height}px`;
    originParent.insertBefore(placeholder, originNextSibling);
  }

  if (originSlot) {
    originSlot.classList.remove("correct", "incorrect");
    clearSlotScore(originSlot);
    originSlot.textContent = "";
    originSlot.append(placeholder);
  }

  piece.classList.add("moving");
  piece.style.position = "fixed";
  piece.style.left = `${rect.left}px`;
  piece.style.top = `${rect.top}px`;
  piece.style.width = `${rect.width}px`;
  piece.style.zIndex = "50";
  piece.style.pointerEvents = "none";
  document.body.append(piece);

  state.activeDrag = {
    piece,
    placeholder,
    originParent,
    originNextSibling,
    originLeft,
    originTop,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    currentSlot: null,
  };

  document.addEventListener("pointermove", movePiece);
  document.addEventListener("pointerup", finishPieceMove, { once: true });
  document.addEventListener("pointercancel", cancelPieceMove, { once: true });
}

function movePiece(event) {
  const drag = state.activeDrag;
  if (!drag) return;

  drag.piece.style.left = `${event.clientX - drag.offsetX}px`;
  drag.piece.style.top = `${event.clientY - drag.offsetY}px`;
  setCurrentDropTarget(dropzoneFromPoint(event.clientX, event.clientY));
  requestAnimationFrame(updateAllArgumentGraphs);
}

function finishPieceMove(event) {
  const drag = state.activeDrag;
  if (!drag) return;

  document.removeEventListener("pointermove", movePiece);
  document.removeEventListener("pointercancel", cancelPieceMove);

  const slot = dropzoneFromPoint(event.clientX, event.clientY);
  const graph = storyBoardGraphFromPoint(event.clientX, event.clientY);
  if (slot) {
    placePieceInSlot(drag.piece, slot);
  } else if (graph) {
    placePieceOnBoard(drag.piece, graph, event.clientX - drag.offsetX, event.clientY - drag.offsetY);
  } else {
    restorePieceToOrigin(drag);
  }

  cleanupActivePieceMove();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cancelPieceMove() {
  const drag = state.activeDrag;
  if (!drag) return;

  document.removeEventListener("pointermove", movePiece);
  document.removeEventListener("pointerup", finishPieceMove);
  restorePieceToOrigin(drag);
  cleanupActivePieceMove();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function placePieceInSlot(piece, slot) {
  clearPieceConnections(piece);
  clearSlotConnection(slot);
  clearSlotScore(slot);
  const existing = slot.querySelector(".argument-piece");
  if (existing && existing !== piece) {
    const slotRect = slot.getBoundingClientRect();
    placePieceOnBoard(existing, slot.closest(".argument-graph"), slotRect.left, slotRect.top);
  }
  slot.textContent = "";
  slot.append(piece);
  piece.classList.remove("board-piece");
  clearPieceBoardPosition(piece);
  slot.classList.remove("correct", "incorrect");
  clearSlotScore(slot);
  syncClusterArgumentTargets(slot.closest(".event-graph-cluster"));
  notifyPuzzleProgressChanged();
}

function clearPieceBoardPosition(piece) {
  piece.style.left = "";
  piece.style.top = "";
  piece.style.position = "";
  piece.style.width = "";
  piece.style.zIndex = "";
  piece.style.pointerEvents = "";
}

function placePieceOnBoard(piece, graph, viewportLeft, viewportTop) {
  const layer = graph?.querySelector(".argument-piece-layer");
  if (!layer) return;

  const graphScale = argumentGraphScale(graph);
  const graphRect = graph.getBoundingClientRect();
  const pieceRect = piece.getBoundingClientRect();
  const left = clamp(
    (viewportLeft - graphRect.left) / graphScale,
    8,
    (graphRect.width - pieceRect.width) / graphScale - 8,
  );
  const top = clamp(
    (viewportTop - graphRect.top) / graphScale,
    8,
    (graphRect.height - pieceRect.height) / graphScale - 8,
  );

  layer.append(piece);
  piece.classList.add("board-piece");
  piece.style.left = `${left}px`;
  piece.style.top = `${top}px`;
  notifyPuzzleProgressChanged();
}

function restorePieceToOrigin(drag) {
  if (drag.originNextSibling?.parentElement === drag.originParent) {
    drag.originParent.insertBefore(drag.piece, drag.originNextSibling);
  } else {
    drag.originParent.append(drag.piece);
  }

  if (drag.originParent?.classList.contains("argument-piece-layer")) {
    drag.piece.classList.add("board-piece");
    drag.piece.style.left = drag.originLeft;
    drag.piece.style.top = drag.originTop;
  }
}

function cleanupActivePieceMove() {
  const drag = state.activeDrag;
  if (!drag) return;

  drag.placeholder?.remove();
  drag.piece.classList.remove("moving");
  if (!drag.piece.classList.contains("board-piece")) {
    drag.piece.removeAttribute("style");
  } else {
    drag.piece.style.zIndex = "";
    drag.piece.style.pointerEvents = "";
    drag.piece.style.position = "";
    drag.piece.style.width = "";
  }
  setCurrentDropTarget(null);
  state.activeDrag = null;
  resetEmptyDropzones();
}

function setCurrentDropTarget(slot) {
  const drag = state.activeDrag;
  if (!drag || drag.currentSlot === slot) return;
  if (drag.currentSlot) drag.currentSlot.classList.remove("piece-over");
  drag.currentSlot = slot;
  if (drag.currentSlot) drag.currentSlot.classList.add("piece-over");
}

function dropzoneFromPoint(x, y) {
  return document.elementsFromPoint(x, y)
    .map((element) => element.closest(".dropzone"))
    .find(Boolean) || null;
}

function storyBoardGraph() {
  if (els.puzzleBoard?.classList.contains("story-argument-graph")) return els.puzzleBoard;
  return els.puzzleBoard?.querySelector(".story-argument-graph") || null;
}

function storyBoardGraphFromPoint(x, y) {
  const graph = storyBoardGraph();
  if (!graph) return null;

  const graphRect = graph.getBoundingClientRect();
  if (pointInRect(x, y, graphRect)) return graph;

  const stageRect = els.puzzleBoardStage?.getBoundingClientRect();
  if (stageRect && pointInRect(x, y, stageRect)) return graph;

  const viewportRect = els.puzzleBoardViewport?.getBoundingClientRect();
  if (viewportRect && pointInRect(x, y, viewportRect)) return graph;

  return null;
}

function pointInRect(x, y, rect) {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

function moveFocusedPieceToSlot(slot) {
  if (!puzzleIsInteractive()) return;
  const piece = document.activeElement?.classList.contains("argument-piece") ? document.activeElement : null;
  if (!piece) {
    slot.classList.add("needs-selection");
    slot.textContent = "Focus a node first";
    return;
  }
  placePieceInSlot(piece, slot);
  resetEmptyDropzones();
  requestAnimationFrame(updateAllArgumentGraphs);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function resetEmptyDropzones() {
  document.querySelectorAll(".dropzone").forEach((slot) => {
    if (!slot.querySelector(".argument-piece") && !slot.dataset.connectedPieceId) slot.textContent = "";
    slot.classList.remove("piece-over", "needs-selection");
  });
}

function clearSlotScore(slot) {
  slot.querySelector(".node-score-badge")?.remove();
  slot.removeAttribute("data-node-score");
}

function clearAllNodeScores() {
  document.querySelectorAll(".dropzone").forEach(clearSlotScore);
}

function renderNodeScore(slot, score) {
  clearSlotScore(slot);
  const badge = document.createElement("span");
  badge.className = "node-score-badge";
  badge.textContent = `${Math.round(score * 100)}%`;
  badge.title = `Node score: ${score.toFixed(3)}`;
  slot.dataset.nodeScore = score.toFixed(3);
  slot.append(badge);
}

function argumentById(argumentId) {
  return sortedGameEvents()
    .flatMap(eventArguments)
    .find((arg) => arg.id === argumentId) || null;
}

function eventById(eventId) {
  return state.game.events.find((event) => event.id === eventId) || null;
}

function buildGroundTruthGraph() {
  const nodes = [];
  const edges = [];

  sortedGameEvents().forEach((event) => {
    const actionNodeId = `${event.id}:action`;
    nodes.push({
      id: actionNodeId,
      label: event.trigger || "Not specified",
      role: "action",
    });

    eventArguments(event)
      .filter((arg) => arg.role !== "action")
      .forEach((arg) => {
        nodes.push({
          id: arg.id,
          label: arg.value,
          role: arg.role,
        });
        edges.push({
          id: arg.id,
          relation: relationLabel(arg.role),
          source: actionNodeId,
          target: arg.id,
        });
      });
  });

  return { nodes, edges };
}

function buildPlayerGraphFromBoard() {
  const nodes = [];
  const edges = [];
  const seenNodeIds = new Set();

  const addNode = (node) => {
    if (seenNodeIds.has(node.id)) return;
    seenNodeIds.add(node.id);
    nodes.push(node);
  };

  const slots = els.puzzleBoard.querySelectorAll(".dropzone");
  slots.forEach((slot) => {
    const piece = slot.querySelector(".argument-piece") || connectedPieceForSlot(slot);
    if (!piece) return;

    const expectedArg = argumentById(slot.dataset.acceptArgumentId);
    const event = expectedArg ? eventById(expectedArg.eventId) : null;
    if (!expectedArg || !event) return;

    const actionNodeId = `${event.id}:action`;
    const playerTargetNodeId = `player:${slot.dataset.acceptArgumentId}:${piece.dataset.argumentId}`;

    addNode({
      id: actionNodeId,
      label: event.trigger || "Not specified",
      role: "action",
    });
    addNode({
      id: playerTargetNodeId,
      label: piece.dataset.argumentValue || piece.textContent.trim(),
      role: piece.dataset.argumentRole || expectedArg.role,
    });
    edges.push({
      id: slot.dataset.acceptArgumentId,
      relation: relationLabel(expectedArg.role),
      source: actionNodeId,
      target: playerTargetNodeId,
      pieceArgumentId: piece.dataset.argumentId,
    });
  });

  return { nodes, edges };
}

function buildPuzzleProposalFromBoard() {
  const changes = [];
  const boardEdges = [];
  const skipped = [];
  const puzzleEvents = [];
  const slots = Array.from(els.puzzleBoard.querySelectorAll(".dropzone"));
  let filledCount = 0;

  slots.forEach((slot) => {
    const piece = slot.querySelector(".argument-piece") || connectedPieceForSlot(slot);
    const expectedArg = argumentById(slot.dataset.acceptArgumentId);
    const event = expectedArg ? eventById(expectedArg.eventId) : null;
    if (!expectedArg || !event) return;

    if (!piece) {
      skipped.push({
        slot: slot.dataset.acceptArgumentId,
        reason: "empty",
      });
      return;
    }

    filledCount += 1;
    const placedArg = argumentById(piece.dataset.argumentId);
    if (!placedArg) {
      skipped.push({
        slot: slot.dataset.acceptArgumentId,
        placedArgumentId: piece.dataset.argumentId,
        placedLabel: piece.dataset.argumentValue || piece.textContent.trim(),
        reason: "not a graph node",
      });
      return;
    }

    const edge = {
      source: `${event.id}:action`,
      target: placedArg.id,
      label: relationLabel(expectedArg.role),
    };
    changes.push({
      action: "add",
      edge,
    });
    boardEdges.push({
      expectedSlotId: expectedArg.id,
      expectedRole: expectedArg.role,
      expectedValue: expectedArg.value,
      placedArgumentId: placedArg.id,
      placedRole: placedArg.role,
      placedValue: placedArg.value,
      edge,
    });
  });

  sortedGameEvents().forEach((event) => {
    puzzleEvents.push({
      id: event.id,
      order: event.order,
      trigger: event.trigger || "Not specified",
      description: event.source_text || event.description || "",
      sceneLabel: `Scene ${Number(event.scene_index ?? event.order ?? 0) + 1}`,
      slots: eventArguments(event)
        .filter((arg) => arg.role !== "action")
        .map((arg) => {
          const slot = dropzoneForArgument(arg.id);
          const placedPiece = slot?.querySelector(".argument-piece") || null;
          const connectedPiece = slot ? connectedPieceForSlot(slot) : null;
          const piece = placedPiece || connectedPiece;
          const placedArg = piece ? argumentById(piece.dataset.argumentId) : null;
          return {
            slotId: arg.id,
            role: arg.role,
            label: arg.label,
            relation: relationLabel(arg.role),
            placedArgumentId: piece?.dataset.argumentId || "",
            placedRole: placedArg?.role || piece?.dataset.argumentRole || "",
            placedValue: piece?.dataset.argumentValue || piece?.textContent.trim() || "",
            mode: connectedPiece && !placedPiece ? "connected" : "placed",
            filled: Boolean(piece),
            graphNode: Boolean(placedArg),
          };
        }),
    });
  });

  const slottedPieceIds = new Set(
    slots
      .map((slot) => slot.querySelector(".argument-piece") || connectedPieceForSlot(slot))
      .filter(Boolean)
      .map((piece) => piece.dataset.argumentId),
  );
  const unplacedPieces = allPuzzlePieces()
    .filter((piece) => !slottedPieceIds.has(piece.dataset.argumentId))
    .map((piece) => ({
      argumentId: piece.dataset.argumentId || "",
      role: piece.dataset.argumentRole || "",
      value: piece.dataset.argumentValue || piece.textContent.trim(),
    }));

  return {
    changes,
    boardEdges,
    skipped,
    puzzle: {
      version: 1,
      events: puzzleEvents,
      unplacedPieces,
      filledCount,
      totalSlots: slots.length,
    },
    filledCount,
    placedCount: boardEdges.length,
    totalSlots: slots.length,
  };
}

function exportPuzzleProgress() {
  const slots = Array.from(els.puzzleBoard.querySelectorAll(".dropzone"))
    .map((slot) => {
      const placedPiece = slot.querySelector(".argument-piece");
      const connectedPiece = connectedPieceForSlot(slot);
      const piece = placedPiece || connectedPiece;
      return piece ? {
        slotId: slot.dataset.acceptArgumentId || "",
        pieceId: piece.dataset.argumentId || "",
        mode: connectedPiece && !placedPiece ? "connected" : "placed",
      } : null;
    })
    .filter(Boolean);

  const loosePieces = Array.from(els.puzzleBoard.querySelectorAll(".argument-piece.board-piece"))
    .map((piece) => ({
      pieceId: piece.dataset.argumentId || "",
      left: piece.style.left || "",
      top: piece.style.top || "",
    }))
    .filter((piece) => piece.pieceId);

  const placedEvents = Array.from(els.puzzleBoard.querySelectorAll(".event-graph-cluster.board-event-cluster"))
    .map((cluster) => ({
      eventId: cluster.dataset.eventId || "",
      left: cluster.style.left || "",
      top: cluster.style.top || "",
    }))
    .filter((event) => event.eventId);

  return {
    version: 2,
    placedEvents,
    slots,
    loosePieces,
  };
}

function applyPuzzleProgress(progress) {
  if (!progress || typeof progress !== "object") return;
  const pieces = new Map(
    allPuzzlePieces()
      .map((piece) => [piece.dataset.argumentId, piece]),
  );
  const graph = storyBoardGraph();
  const layer = graph?.querySelector(".argument-piece-layer");
  const loosePieces = Array.isArray(progress.loosePieces) ? progress.loosePieces : [];
  const loosePiecesById = new Map(
    loosePieces
      .map((entry) => [String(entry.pieceId || entry.argumentId || "").trim(), entry])
      .filter(([pieceId]) => pieceId),
  );
  const slotEntries = Array.isArray(progress.slots) ? progress.slots : [];
  const slotModes = inferredProgressSlotModes(slotEntries, loosePiecesById);

  state.applyingProgress = true;
  try {
    progressPlacedEvents(progress).forEach((entry, index) => {
      const event = eventById(entry.eventId);
      if (!event || !graph) return;
      const cluster = createPlacedEventCluster(event, graph);
      const fallback = initialEventClusterPosition(index);
      setEventClusterBoardPosition(
        cluster,
        entry.left || fallback.left,
        entry.top || fallback.top,
      );
    });

    slotEntries
      .filter((entry) => slotModes.get(entry) === "placed")
      .forEach((entry) => {
        const slot = dropzoneForArgument(entry.slotId);
        const piece = pieces.get(entry.pieceId);
        if (slot && piece) placePieceInSlot(piece, slot);
      });

    loosePieces.forEach((entry) => {
      const pieceId = String(entry.pieceId || entry.argumentId || "").trim();
      const piece = pieces.get(pieceId);
      if (!piece || !layer) return;
      clearPieceConnections(piece);
      layer.append(piece);
      piece.classList.add("board-piece");
      piece.style.left = entry.left || piece.style.left || "8%";
      piece.style.top = entry.top || piece.style.top || "70%";
    });

    slotEntries
      .filter((entry) => slotModes.get(entry) === "connected")
      .forEach((entry) => {
        const slot = dropzoneForArgument(entry.slotId);
        const piece = pieces.get(entry.pieceId);
        if (slot && piece) connectSlotToPiece(slot, piece);
      });

    slotEntries
      .filter((entry) => !slotModes.has(entry))
      .forEach((entry) => {
        const slot = dropzoneForArgument(entry.slotId);
        const piece = pieces.get(entry.pieceId);
        if (slot && piece) placePieceInSlot(piece, slot);
      });
    resetEmptyDropzones();
    requestAnimationFrame(updateAllArgumentGraphs);
  } finally {
    state.applyingProgress = false;
  }
}

function inferredProgressSlotModes(slotEntries, loosePiecesById) {
  const modes = new Map();
  const firstPlacedSlotByPiece = new Set();
  slotEntries.forEach((entry) => {
    const pieceId = String(entry.pieceId || "").trim();
    const explicitMode = String(entry.mode || entry.placement || "").trim();
    if (explicitMode === "connected" || loosePiecesById.has(pieceId)) {
      modes.set(entry, "connected");
      return;
    }
    if (explicitMode === "placed") {
      modes.set(entry, "placed");
      if (pieceId) firstPlacedSlotByPiece.add(pieceId);
      return;
    }
    if (!pieceId) return;
    if (firstPlacedSlotByPiece.has(pieceId)) {
      modes.set(entry, "connected");
      return;
    }
    modes.set(entry, "placed");
    firstPlacedSlotByPiece.add(pieceId);
  });
  return modes;
}

function progressPlacedEvents(progress) {
  if (Array.isArray(progress.placedEvents) && progress.placedEvents.length) {
    return progress.placedEvents.map((entry) => ({
      eventId: String(entry.eventId || "").trim(),
      left: String(entry.left || "").trim(),
      top: String(entry.top || "").trim(),
    })).filter((entry) => entry.eventId);
  }

  const eventIds = [];
  (progress.slots || []).forEach((entry) => {
    const eventId = argumentById(entry.slotId)?.eventId;
    if (eventId && !eventIds.includes(eventId)) eventIds.push(eventId);
  });

  return eventIds.map((eventId, index) => ({
    eventId,
    ...initialEventClusterPosition(index),
  }));
}

function initialEventClusterPosition(index) {
  const column = index % 2;
  const row = Math.floor(index / 2);
  return {
    left: `${32 + column * 480}px`,
    top: `${32 + row * 360}px`,
  };
}

function notifyPuzzleProgressChanged() {
  if (state.applyingProgress) return;
  if (typeof window.onPuzzleProgressChange === "function") {
    window.onPuzzleProgressChange(exportPuzzleProgress());
  }
}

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

async function checkPuzzle() {
  if (state.puzzleRenderOptions.solutionMode) {
    setStatus("Teacher solution is displayed from the imported ZIP ground truth.");
    return;
  }
  stopPuzzleTimer();
  setStatus("Scoring graph with semantic edge matching...");
  els.checkPuzzleButton.disabled = true;
  els.newPuzzleButton.disabled = true;

  const slots = els.puzzleBoard.querySelectorAll(".dropzone");
  slots.forEach((slot) => slot.classList.remove("correct", "incorrect"));
  clearAllNodeScores();

  try {
    const scoringInput = {
      groundTruth: buildGroundTruthGraph(),
      player: buildPlayerGraphFromBoard(),
    };
    const result = await scoreGraphs(scoringInput);
    state.lastScoreResult = result;

    const edgeScoresById = new Map(result.edgeScores.map((edgeScore) => [edgeScore.edgeId, edgeScore]));
    slots.forEach((slot) => {
      const edgeScore = edgeScoresById.get(slot.dataset.acceptArgumentId);
      const correct = Boolean(edgeScore) && edgeScore.score === 1;
      slot.classList.toggle("correct", correct);
      slot.classList.toggle("incorrect", !correct);
      renderNodeScore(slot, edgeScore?.targetSimilarity || 0);
    });

    setScore(`${Math.round(result.overallScore * 100)}%`);
    const fallbackNote = result.model === "lexical-fallback"
      ? " Semantic model unavailable; used lexical fallback."
      : "";
    setStatus(
      `Overall score ${result.overallScore.toFixed(3)}. `
      + `${result.correctEdgeCount} of ${result.groundTruthEdgeCount} edges exactly correct. `
      + `Missing ${result.missingEdgeCount}; extra ${result.playerExtraEdgeCount}.${fallbackNote}`,
    );
    els.newPuzzleButton.textContent = "Reset Puzzle";
  } finally {
    els.checkPuzzleButton.disabled = false;
    els.newPuzzleButton.disabled = false;
  }
}

function resetPuzzleBoard() {
  if (state.puzzleRenderOptions.solutionMode) {
    renderPuzzle();
    setStatus("Teacher solution is displayed from the imported ZIP ground truth.");
    return;
  }
  chooseMissingArguments();
  renderPuzzle();
  state.lastScoreResult = null;
  setScore(0);
  startPuzzleTimer();
  els.newPuzzleButton.textContent = "New Puzzle";
  setStatus("Puzzle board reshuffled. Timer reset to 00:00.");
}

function renderReview() {
  els.reviewTimeline.innerHTML = "";
  sortedGameEvents().forEach((event) => {
    els.reviewTimeline.append(createEventPuzzleCard(event, false, true));
  });
  requestAnimationFrame(updateAllArgumentGraphs);
}

function cssEscape(value) {
  if (window.CSS?.escape) return CSS.escape(value);
  return String(value).replace(/["\\]/g, "\\$&");
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[char]));
}

els.zipInput.addEventListener("change", async (event) => {
  try {
    await loadZipGame(event.target.files[0]);
  } catch (error) {
    resetLoadedData();
    setStatus(error.message || "Could not load ZIP file.");
  }
});

els.buildButton.addEventListener("click", () => {
  if (state.combined) {
    renderGame(buildGameFromParts(state.combined, state.combined, state.story));
    return;
  }
  if (!state.events) {
    setStatus("Load a ZIP file with story.txt, events.json, and images/ first.");
    return;
  }
  renderGame(buildGameFromParts(state.events, state.images, state.story));
});

els.demoButton.addEventListener("click", () => renderGame(demoGame));
els.toggleStoryboardButton.addEventListener("click", () => {
  els.storyboard.classList.toggle("hidden");
  els.toggleStoryboardButton.textContent = els.storyboard.classList.contains("hidden") ? "Show images" : "Hide images";
});
function setSetupCollapsed(collapsed) {
  document.body.classList.toggle("setup-collapsed", collapsed);
  els.setupPanel.hidden = collapsed;
  els.toggleSetupButton.textContent = collapsed ? "Single-player upload" : "Hide upload";
  els.toggleSetupButton.setAttribute("aria-expanded", String(!collapsed));
  requestAnimationFrame(syncPuzzleBoardLayout);
}

function setOptionsCollapsed(collapsed) {
  document.body.classList.toggle("options-collapsed", collapsed);
  els.optionsPanel.hidden = collapsed;
  els.toggleOptionsButton.textContent = collapsed ? "Show options" : "Hide options";
  els.toggleOptionsButton.setAttribute("aria-expanded", String(!collapsed));
  requestAnimationFrame(syncPuzzleBoardLayout);
}

function setPuzzleSidePanelCollapsed(panelName, collapsed) {
  const panels = {
    events: {
      stateKey: "eventsCollapsed",
      layoutClass: "puzzle-events-collapsed",
      panel: els.puzzleEventPanel,
      content: els.puzzleEventColumn,
      button: els.togglePuzzleEventsButton,
      label: "events",
      expandedIcon: "\u2190",
      collapsedIcon: "\u2192",
    },
    arguments: {
      stateKey: "argumentsCollapsed",
      layoutClass: "puzzle-arguments-collapsed",
      panel: els.puzzleArgumentPanel,
      content: els.puzzleArgumentColumn,
      button: els.togglePuzzleArgumentsButton,
      label: "arguments",
      expandedIcon: "\u2192",
      collapsedIcon: "\u2190",
    },
  };
  const config = panels[panelName];
  if (!config) return;

  state.puzzlePanels[config.stateKey] = collapsed;
  els.puzzleLayout?.classList.toggle(config.layoutClass, collapsed);
  config.panel?.classList.toggle("is-collapsed", collapsed);
  if (config.content) {
    config.content.hidden = collapsed;
    config.content.setAttribute("aria-hidden", String(collapsed));
  }

  const action = collapsed ? "Show" : "Hide";
  config.button?.setAttribute("aria-expanded", String(!collapsed));
  config.button?.setAttribute("aria-label", `${action} ${config.label} panel`);
  if (config.button) config.button.title = `${action} ${config.label} panel`;

  const icon = config.button?.querySelector(".puzzle-panel-toggle-icon");
  if (icon) icon.textContent = collapsed ? config.collapsedIcon : config.expandedIcon;

  requestAnimationFrame(syncPuzzleBoardLayout);
}

els.toggleSetupButton.addEventListener("click", () => {
  setSetupCollapsed(!document.body.classList.contains("setup-collapsed"));
});
els.hideSetupPanelButton.addEventListener("click", () => setSetupCollapsed(true));
els.toggleOptionsButton.addEventListener("click", () => {
  setOptionsCollapsed(!document.body.classList.contains("options-collapsed"));
});
els.hideOptionsPanelButton.addEventListener("click", () => setOptionsCollapsed(true));
els.togglePuzzleEventsButton.addEventListener("click", () => {
  setPuzzleSidePanelCollapsed("events", !state.puzzlePanels.eventsCollapsed);
});
els.togglePuzzleArgumentsButton.addEventListener("click", () => {
  setPuzzleSidePanelCollapsed("arguments", !state.puzzlePanels.argumentsCollapsed);
});
els.checkPuzzleButton.addEventListener("click", checkPuzzle);
els.newPuzzleButton.addEventListener("click", resetPuzzleBoard);
els.zoomOutButton.addEventListener("click", () => {
  setPuzzleBoardZoom(state.boardZoom - BOARD_ZOOM_STEP);
});
els.zoomInButton.addEventListener("click", () => {
  setPuzzleBoardZoom(state.boardZoom + BOARD_ZOOM_STEP);
});
els.resetZoomButton.addEventListener("click", () => {
  setPuzzleBoardZoom(1);
});
els.puzzleZoomSlider.addEventListener("input", () => {
  setPuzzleBoardZoom(Number(els.puzzleZoomSlider.value) / 100);
});
els.puzzleBoardViewport.addEventListener("wheel", (event) => {
  event.preventDefault();
  const wheelDelta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  const zoomFactor = Math.exp(-wheelDelta * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 0.0015 : 0.045));
  setPuzzleBoardZoom(state.boardZoom * zoomFactor, {
    clientX: event.clientX,
    clientY: event.clientY,
  });
}, { passive: false });
els.puzzleBoardViewport.addEventListener("pointerdown", startBoardPan);

document.querySelectorAll(".mode-tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".mode-tab").forEach((tab) => tab.classList.remove("active"));
    document.querySelectorAll(".mode-view").forEach((view) => view.classList.remove("active"));
    button.classList.add("active");
    document.querySelector(`#${button.dataset.mode}Mode`).classList.add("active");
    requestAnimationFrame(syncPuzzleBoardLayout);
  });
});

window.addEventListener("resize", () => requestAnimationFrame(syncPuzzleBoardLayout));

if (window.ResizeObserver && els.puzzleBoardViewport) {
  const puzzleBoardResizeObserver = new ResizeObserver(() => requestAnimationFrame(syncPuzzleBoardLayout));
  puzzleBoardResizeObserver.observe(els.puzzleBoardViewport);
}

window.renderGame = renderGame;
window.setSetupCollapsed = setSetupCollapsed;
window.setOptionsCollapsed = setOptionsCollapsed;
window.setPuzzleSidePanelCollapsed = setPuzzleSidePanelCollapsed;
window.setPuzzleBoardZoom = setPuzzleBoardZoom;
window.getPuzzleBoardZoom = () => state.boardZoom;
window.syncPuzzleBoardLayout = syncPuzzleBoardLayout;
window.buildPuzzleProposalFromBoard = buildPuzzleProposalFromBoard;
window.exportPuzzleProgress = exportPuzzleProgress;
window.applyPuzzleProgress = applyPuzzleProgress;

setSetupCollapsed(true);
setOptionsCollapsed(true);
renderGame(demoGame);
// The board stays hidden behind the login landing page; don't run the clock yet.
stopPuzzleTimer();
