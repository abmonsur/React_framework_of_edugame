"use strict";

const zlib = require("node:zlib");

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function normalizeZipPath(path) {
  return String(path || "").replace(/\\/g, "/").replace(/^\/+/, "");
}

function zipBaseName(path) {
  return normalizeZipPath(path).split("/").pop();
}

function parseZipEntries(buffer) {
  if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(buffer);
  let eocdOffset = -1;

  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 65557); offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset < 0) fail("Could not read ZIP directory.");

  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  let offset = buffer.readUInt32LE(eocdOffset + 16);
  const entries = [];

  for (let index = 0; index < entryCount; index += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) fail("Invalid ZIP directory entry.");
    const flags = buffer.readUInt16LE(offset + 8);
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const nameStart = offset + 46;
    const name = normalizeZipPath(buffer.subarray(nameStart, nameStart + nameLength).toString("utf8"));
    offset = nameStart + nameLength + extraLength + commentLength;

    if (!name || name.endsWith("/")) continue;
    if (flags & 1) fail(`${name} is encrypted. Use an unencrypted ZIP file.`);
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) fail(`Invalid ZIP file header for ${name}.`);

    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    let data;

    if (method === 0) {
      data = compressed;
    } else if (method === 8) {
      data = zlib.inflateRawSync(compressed);
    } else {
      fail(`${name} uses an unsupported ZIP compression method.`);
    }

    entries.push({ name, data });
  }

  return entries;
}

function findZipEntry(entries, names) {
  const normalizedNames = names.map((name) => name.toLowerCase());
  return entries.find((entry) => normalizedNames.includes(normalizeZipPath(entry.name).toLowerCase()))
    || entries.find((entry) => normalizedNames.includes(zipBaseName(entry.name).toLowerCase()));
}

function rawEventsFromData(eventsData) {
  return Array.isArray(eventsData) ? eventsData : eventsData?.events || [];
}

function asList(value) {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  return value ? [String(value)] : [];
}

function cleanValue(value) {
  if (value === null || value === undefined || value === "null" || value === "None") return "";
  return String(value).trim();
}

function integerValue(value) {
  if (Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) return Number(value);
  return null;
}

function eventImageIndex(event) {
  return integerValue(event.image_index) ?? integerValue(event.scene_index);
}

function normalizeEvent(raw, index) {
  const paragraphIndex = integerValue(raw.paragraph_index) ?? index;
  const sceneIndex = eventImageIndex(raw) ?? paragraphIndex;
  return {
    id: cleanValue(raw.id) || `event-${index + 1}`,
    order: Number.isInteger(raw.order) ? raw.order : index,
    trigger: cleanValue(raw.trigger || raw.action) || `Event ${index + 1}`,
    description: cleanValue(raw.event || raw.description || raw.sentence || raw.paragraph || raw.trigger),
    source_text: cleanValue(raw.paragraph || raw.sentence || raw.description || raw.event || raw.trigger),
    agent: asList(raw.agent),
    patient: asList(raw.patient),
    location: cleanValue(raw.location),
    time: cleanValue(raw.time),
    paragraph_index: paragraphIndex,
    image_index: sceneIndex,
    scene_index: sceneIndex,
  };
}

function buildScenesFromImages(imageEntries, eventsData) {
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
    .forEach((entry, index) => {
      const scene = scenes[index];
      if (!scene) return;
      scene.image_path = entry.name;
      scene.image_name = zipBaseName(entry.name);
      scene.image_data_url = `data:${imageMimeType(entry.name)};base64,${entry.data.toString("base64")}`;
    });

  return scenes;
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

function gameDataFromZip(buffer, options = {}) {
  const entries = parseZipEntries(buffer);
  const storyEntry = findZipEntry(entries, ["story.txt"]);
  const eventsEntry = findZipEntry(entries, ["events.json"]);
  const imageEntries = entries.filter((entry) => (
    /(^|\/)images\//i.test(entry.name) && /\.(png|jpe?g|webp|gif)$/i.test(entry.name)
  ));

  if (!storyEntry || !eventsEntry) {
    fail("ZIP must include story.txt and events.json. Images in images/ are accepted when present.");
  }

  const story = storyEntry.data.toString("utf8");
  let eventsData;
  try {
    eventsData = JSON.parse(eventsEntry.data.toString("utf8"));
  } catch {
    fail("events.json is not valid JSON.");
  }

  const events = rawEventsFromData(eventsData).map(normalizeEvent);
  if (!events.length) fail("events.json does not contain any events.");

  return {
    title: options.title || eventsData?.title || "Imported story graph",
    story,
    events,
    scenes: buildScenesFromImages(imageEntries, eventsData),
    importSummary: {
      entryCount: entries.length,
      eventCount: events.length,
      imageCount: imageEntries.length,
      hasStory: Boolean(storyEntry),
      hasEvents: Boolean(eventsEntry),
    },
  };
}

module.exports = {
  gameDataFromZip,
  parseZipEntries,
};
