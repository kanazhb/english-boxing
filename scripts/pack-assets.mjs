// Pack the pronunciation MP3s (public/audio/*.mp3) and the level artwork
// into assets-pack-1..4.json (base64), which prepare-assets.mjs unpacks at
// build time. Run this after generating audio for new or changed words:
//   python3 scripts/generate-audio.py && node scripts/pack-assets.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pack = {};
for (const name of readdirSync(join(root, "public/audio")).sort()) {
  if (name.endsWith(".mp3")) {
    pack[`public/audio/${name}`] = readFileSync(join(root, "public/audio", name)).toString("base64");
  }
}
pack["src/images/levels.webp"] = readFileSync(join(root, "src/images/levels.webp")).toString("base64");

const items = Object.entries(pack).sort(([a], [b]) => a.localeCompare(b));
for (let i = 0; i < 4; i++) {
  const chunk = Object.fromEntries(items.filter((_, j) => j % 4 === i));
  writeFileSync(join(root, `assets-pack-${i + 1}.json`), JSON.stringify(chunk));
  console.log(`assets-pack-${i + 1}.json: ${Object.keys(chunk).length} files`);
}
