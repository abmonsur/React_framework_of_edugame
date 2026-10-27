import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.resolve(frontend, "../dist");
const destination = path.join(frontend, "public/legacy");
if (!fs.existsSync(path.join(source, "index.html"))) throw new Error("Legacy build missing. Run npm run build:legacy first.");
fs.rmSync(destination, { recursive: true, force: true });
fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.cpSync(source, destination, { recursive: true });
console.log("Synced proven gameplay client into frontend/public/legacy");
