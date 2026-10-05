export function createPuzzleImports({
  els,
  renderGame,
  setStatus,
  state,
}) {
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

function bindPuzzleImportControls() {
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

}

  return {
    resetLoadedData,
    normalizeZipPath,
    zipBaseName,
    findZipEntry,
    imageMimeType,
    rawEventsFromData,
    integerValue,
    eventImageIndex,
    imageSceneIndex,
    buildScenesFromImageEntries,
    inflateRaw,
    readZipFile,
    loadZipGame,
    normalizeList,
    normalizeEvent,
    normalizeScene,
    buildGameFromParts,
    hydrateImageUrls,
    bindPuzzleImportControls,
  };
}

