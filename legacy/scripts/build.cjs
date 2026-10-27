"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { frontendFiles } = require("./frontend-files.cjs");
const { buildHtml, renderHtml, templateFiles } = require("./build-html.cjs");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");

function validateManifest(files) {
  const seen = new Set();
  for (const name of files) {
    if (typeof name !== "string" || !name || path.isAbsolute(name)
      || name.includes("\\") || name.includes(":")
      || name.split("/").some(part => !part || part === "." || part === "..")) {
      throw new Error(`Unsafe frontend manifest path: ${name}`);
    }
    if (seen.has(name)) throw new Error(`Duplicate frontend manifest path: ${name}`);
    seen.add(name);
  }
  if (!seen.has("index.html")) throw new Error("Frontend manifest is missing index.html");
}

function validateSource(directory, name) {
  let current = directory;
  const parts = name.split("/");
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink()) throw new Error(`Symlink source is not allowed: ${name}`);
    if (index === parts.length - 1 ? !stat.isFile() : !stat.isDirectory()) {
      throw new Error(`Source must be a regular file with real directories: ${name}`);
    }
  }
}

function verifyOutput(directory, expectedFiles) {
  const actual = [];
  function visit(relative = "") {
    for (const entry of fs.readdirSync(path.join(directory, relative), { withFileTypes: true })) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) throw new Error(`Unexpected output symlink: ${name}`);
      if (entry.isDirectory()) visit(name);
      else if (entry.isFile()) actual.push(name);
      else throw new Error(`Unexpected output entry: ${name}`);
    }
  }
  visit();
  const expected = new Set(expectedFiles);
  const actualSet = new Set(actual);
  const missing = expectedFiles.filter(name => !actualSet.has(name));
  const unexpected = actual.filter(name => !expected.has(name));
  if (missing.length || unexpected.length) {
    throw new Error(`Frontend output mismatch. Missing: ${missing.join(", ") || "none"}; unexpected: ${unexpected.join(", ") || "none"}`);
  }
}

function buildFrontend() {
  validateManifest(frontendFiles);
  for (const name of frontendFiles) {
    if (name !== "index.html") validateSource(root, name);
  }
  for (const name of templateFiles) validateSource(root, `templates/${name}`);
  // Validate template expansion before deleting any previous output.
  renderHtml();

  if (dist !== path.resolve(root, "dist") || path.dirname(dist) !== root) {
    throw new Error("Refusing to delete an unexpected dist path");
  }
  let stat;
  try {
    stat = fs.lstatSync(dist);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (stat && (stat.isSymbolicLink() || !stat.isDirectory())) {
    throw new Error("dist must be a real directory, not a symlink or file");
  }
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist);
  buildHtml(path.join(dist, "index.html"));
  for (const name of frontendFiles) {
    if (name === "index.html") continue;
    const destination = path.join(dist, name);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(root, name), destination);
  }
  verifyOutput(dist, frontendFiles);
  console.log(`Built dist: 1 generated HTML file and ${frontendFiles.length - 1} copied files`);
}

if (require.main === module) {
  try {
    buildFrontend();
  } catch (error) {
    console.error(`Frontend build failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { buildFrontend, validateManifest, validateSource, verifyOutput };
