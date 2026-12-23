// Prepare binary assets that are not stored directly in this repository:
// - word pronunciation MP3s and the level artwork are unpacked from
//   assets-pack-*.json (base64), generated with Microsoft Edge neural TTS
//   (en-US-AriaNeural);
// - the camera pose models (ONNX) are downloaded from the original
//   Kana Boxing repository, where they are stored with Git LFS.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const pack = {};
for (let i = 1; i <= 4; i++) {
  Object.assign(pack, JSON.parse(readFileSync(join(root, `assets-pack-${i}.json`), "utf8")));
}
let unpacked = 0;
for (const [path, b64] of Object.entries(pack)) {
  const target = join(root, path);
  if (existsSync(target) && statSync(target).size > 1000) continue;
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, Buffer.from(b64, "base64"));
  unpacked++;
}
console.log(`assets-pack: ${unpacked} files unpacked, ${Object.keys(pack).length - unpacked} already present`);

const MODELS = [
  "test/data/astronaut_640x480.png",
  "public/models/rtmo/rtmo_t_body7_416x416.onnx",
  "public/models/rtmpose/rtmpose_t_body7_256x192.onnx",
  "public/models/yolox/yolox_n_body_head_hand_Nx3xHxW.onnx",
];
const BASE =
  "https://media.githubusercontent.com/media/dinamika-games/kana-boxing/c66786a067a3b9828e08c9e0b8b347e177738446/";

for (const path of MODELS) {
  const target = join(root, path);
  if (existsSync(target) && statSync(target).size > 1000) {
    console.log(`model present: ${path}`);
    continue;
  }
  console.log(`downloading model: ${path}`);
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`download failed ${res.status}: ${path}`);
  const buf = Buffer.from(await res.arrayBuffer());
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, buf);
  console.log(`downloaded ${(buf.length / 1048576).toFixed(1)} MiB: ${path}`);
}
