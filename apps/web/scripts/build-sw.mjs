// Writes public/sw.js from the template with a unique version, so every deploy ships a
// byte-different worker and installed apps are offered the update.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const version = process.env.APP_VERSION || `${Date.now().toString(36)}`;
const src = readFileSync(`${root}scripts/sw.template.js`, "utf8").replace("__VERSION__", version);
writeFileSync(`${root}public/sw.js`, src);
console.log(`service worker version ${version}`);
