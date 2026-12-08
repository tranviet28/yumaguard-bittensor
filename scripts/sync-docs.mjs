import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "docs", "engine");
fs.mkdirSync(outDir, { recursive: true });

for (const fn of ["yumaEngine.mjs", "presets.mjs", "subtensorRpc.mjs"]) {
  fs.copyFileSync(path.join(root, "src", fn), path.join(outDir, fn));
}
console.log("Synced src/*.mjs -> docs/engine/*.mjs");
