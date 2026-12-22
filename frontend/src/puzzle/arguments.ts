import type { Argument, PuzzleData, PuzzleEvent } from "./types";
function normalizeComparableText(value: unknown) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

const normalizeList = (value: unknown): unknown[] => !value ? [] : Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean);
function escapeRegExp(value: string) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Original deterministic distractor candidates, priority and IDs. No DOM or startup.
export function describePuzzleArguments(game: PuzzleData): {arguments: Argument[]; pieces: Argument[]} {
  const DISTRACTOR_OPTION_RATE = 0.2;
  const eventById = (id: string) => game.events.find(event=>event.id===id);
  const eventSortLabel = (event: Partial<PuzzleEvent>) => `${event.trigger || ""} ${event.description || ""}`.trim();
function eventArguments(event: PuzzleEvent) {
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

function createDistractorArguments(args: Argument[]) {
  const validArgs = args.filter((arg) => arg.value && arg.value !== "Not specified");
  const distractorCount = Math.ceil(args.length * DISTRACTOR_OPTION_RATE);
  const usedValues = new Set(args.map((arg) => normalizeComparableText(arg.value)));
  const distractors: Argument[] = [];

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

function distractorValueForArgument(arg: Argument, usedValues: Set<string>) {
  const candidates = [
    mappedDistractorValue(arg.value),
    roleDistractorValue(arg),
    typoDistractorValue(arg.value),
    adjacentRoleDistractorValue(arg),
  ].filter(Boolean);

  return candidates.find((candidate) => (
    normalizeComparableText(candidate || "") !== normalizeComparableText(arg.value)
    && !usedValues.has(normalizeComparableText(candidate || ""))
  )) || null;
}

function mappedDistractorValue(value: string) {
  const normalized = normalizeComparableText(value);
  const replacements: [string, string][] = [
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

function roleDistractorValue(arg: Argument) {
  const value = String(arg.value || "").trim();
  if (!value) return null;

  if (arg.role === "location") return nearbyLocationLabel(value);
  if (arg.role === "time") return nearbyTimeLabel(value);
  if (arg.role === "agent") return nearbyActorLabel(value);
  if (arg.role === "patient") return nearbyObjectLabel(value);
  return null;
}

function nearbyLocationLabel(value: string) {
  if (/^(in|on|at|near)\b/i.test(value)) return value.replace(/^(in|on|at|near)\b/i, "near");
  return `near ${value}`;
}

function nearbyTimeLabel(value: string) {
  if (/morning/i.test(value)) return value.replace(/morning/i, "afternoon");
  if (/afternoon/i.test(value)) return value.replace(/afternoon/i, "evening");
  if (/evening|night/i.test(value)) return value.replace(/evening|night/i, "morning");
  return `later ${value}`;
}

function nearbyActorLabel(value: string) {
  if (/\bmother\b/i.test(value)) return value.replace(/\bmother\b/i, "aunt");
  if (/\bfather\b/i.test(value)) return value.replace(/\bfather\b/i, "uncle");
  if (/\bwomen\b/i.test(value)) return value.replace(/\bwomen\b/i, "girls");
  if (/\bmen\b/i.test(value)) return value.replace(/\bmen\b/i, "boys");
  return `another ${value}`;
}

function nearbyObjectLabel(value: string) {
  if (/\band\b/i.test(value)) return value.replace(/\band\b.*$/i, "");
  return `similar ${value}`;
}

function typoDistractorValue(value: string) {
  const text = String(value || "").trim();
  const words = text.match(/[A-Za-z]{5,}/g);
  if (!words?.length) return null;

  const word = words[0];
  if (/plastic/i.test(word)) return text.replace(word, "plythene");
  const typo = `${word.slice(0, 2)}${word.slice(3, 4)}${word.slice(2, 3)}${word.slice(4)}`;
  return text.replace(word, typo);
}

function adjacentRoleDistractorValue(arg: Argument) {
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

function alphabetizedArguments(args: Argument[]) {
  return [...args].sort((a, b) => (
    alphaCompare(a.value, b.value)
    || alphaCompare(a.label, b.label)
    || alphaCompare(eventSortLabel(eventById(a.eventId) || {}), eventSortLabel(eventById(b.eventId) || {}))
    || alphaCompare(a.id, b.id)
  ));
}

function alphaCompare(a: string, b: string) {
  return String(a || "").localeCompare(String(b || ""), undefined, {
    sensitivity: "base",
    numeric: true,
  });
}


const args = [...game.events].sort((a,b)=>a.order-b.order).flatMap(eventArguments).filter(arg=>arg.role!=="action");
if (game.boardPieces) return {arguments:args,pieces:game.boardPieces.map(({id,value,role})=>({
  id,value,eventId:"",eventOrder:0,role:role || "argument",label:"Argument",
}))};
return {arguments:args,pieces: game.argumentModelVersion === 2 ? (game.semanticArguments || []).map(argument => ({
  id: argument.id, value: argument.value, eventId: "", eventOrder: 0, role: "argument", label: "Argument", semantic: true, occurrences: argument.occurrences,
})).sort((a,b) => alphaCompare(a.value,b.value) || alphaCompare(a.id,b.id)) : alphabetizedArguments([...args,...createDistractorArguments(args)])};
}
