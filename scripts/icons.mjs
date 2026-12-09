/** Generates the PNG app icons from public/icons/icon.svg (run: npm run icons -w admin). */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const dir = path.resolve(import.meta.dirname, "../public/icons");
const svg = fs.readFileSync(path.join(dir, "icon.svg"));
for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(path.join(dir, name));
}
// Maskable: full-bleed background with the mark inside the safe zone.
const inner = await sharp(svg, { density: 300 }).resize(360, 360).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: "#4a3324" } }).composite([{ input: inner, top: 76, left: 76 }]).png().toFile(path.join(dir, "maskable-512.png"));
console.log("Icons written to", dir);
