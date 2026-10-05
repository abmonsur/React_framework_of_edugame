"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const templateDirectory = path.join(root, "templates");
const includePattern = /^\{\{include: ([\w-]+\.html(?:#[\w-]+)?)\}\}\r?\n/gm;
const requiredIncludes = {
  "page.html": [
    "authentication-lobby.html",
    "multiplayer-workspace.html",
    "puzzle-workspace.html",
    "dialogs-templates.html#argument-piece",
    "dialogs-templates.html#phase-intro",
  ],
  "authentication-lobby.html": ["dialogs-templates.html#authentication-dialogs"],
  "multiplayer-workspace.html": [],
  "puzzle-workspace.html": [],
  "dialogs-templates.html": [],
};

function buildHtml() {
  const sources = new Map();
  for (const [filename, required] of Object.entries(requiredIncludes)) {
    const source = fs.readFileSync(path.join(templateDirectory, filename), "utf8");
    const includes = [...source.matchAll(includePattern)].map(match => match[1]);
    for (const name of required) {
      if (includes.filter(include => include === name).length !== 1) {
        throw new Error(`${filename}: expected exactly one {{include: ${name}}} placeholder`);
      }
    }
    for (const name of includes) {
      if (!required.includes(name)) throw new Error(`${filename}: unexpected include ${name}`);
    }
    sources.set(filename, source);
  }

  // Named fragments keep dialogs/templates at their original, separate positions.
  const fragmentPattern = /^<!-- fragment: ([\w-]+) -->\r?\n([\s\S]*?)^<!-- \/fragment -->\r?\n/gm;
  const fragments = sources.get("dialogs-templates.html");
  for (const match of fragments.matchAll(fragmentPattern)) {
    const key = `dialogs-templates.html#${match[1]}`;
    if (sources.has(key)) throw new Error(`Duplicate fragment: ${key}`);
    sources.set(key, match[2]);
  }
  if (fragments.replace(fragmentPattern, "").trim()) {
    throw new Error("dialogs-templates.html: content outside a valid named fragment");
  }

  function render(name, ancestors = []) {
    if (!sources.has(name)) throw new Error(`Missing template or fragment: ${name}`);
    if (ancestors.includes(name)) throw new Error(`Circular template include: ${name}`);
    return sources.get(name).replace(includePattern, (_, child) => render(child, [...ancestors, name]));
  }

  const html = render("page.html");
  if (html.includes("{{include:")) throw new Error("Unresolved or malformed include placeholder");
  const output = path.join(root, "index.html");
  // Avoid touching the generated file when its content is already current.
  if (!fs.existsSync(output) || fs.readFileSync(output, "utf8") !== html) {
    fs.writeFileSync(output, html, "utf8");
  }
  console.log("Generated index.html from templates/page.html");
}

try {
  buildHtml();
} catch (error) {
  console.error(`HTML build failed: ${error.message}`);
  process.exitCode = 1;
}
