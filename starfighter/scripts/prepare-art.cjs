"use strict";

// Offline asset preparation only; the game has no runtime dependencies.
const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");
const root = path.resolve(__dirname, "..");
const output = path.join(root, "images/v3");
const names = [
  "player-level-1", "player-level-2", "player-level-3", "player-level-4",
  "player-level-5", "enemy-normal", "enemy-fast", "enemy-heavy",
  "enemy-elite", "boss-1", "boss-2", "boss-3", "boss-4"
];
// Measured atlas boundaries: generation varies slightly from the nominal grid.
const cells = [
  [65, 20, 190, 292], [347, 20, 253, 292], [645, 0, 283, 308], [940, 0, 314, 310],
  [0, 313, 314, 295], [375, 340, 190, 255], [670, 313, 237, 288], [940, 313, 314, 290],
  [0, 622, 290, 287], [290, 600, 358, 333], [649, 607, 281, 319], [941, 607, 313, 323],
  [0, 914, 314, 340]
];

async function main() {
  const [fleet, background] = process.argv.slice(2);
  if (!fleet || !background) throw new Error("Usage: node prepare-art.cjs FLEET_PNG BACKGROUND_PNG");
  await fs.mkdir(output, { recursive: true });
  await fs.copyFile(fleet, path.join(root, "images/fleet-v3-source.png"));
  await fs.copyFile(background, path.join(root, "images/space-v3-source.png"));
  const metadata = await sharp(fleet).metadata();
  for (let index = 0; index < names.length; index++) {
    const [x, y, w, h] = cells[index];
    const left = Math.round(x * metadata.width / 1254);
    const top = Math.round(y * metadata.height / 1254);
    const width = Math.min(metadata.width - left, Math.round(w * metadata.width / 1254));
    const height = Math.min(metadata.height - top, Math.round(h * metadata.height / 1254));
    // Normalize the cell, then trim transparent padding without stretching the ship.
    const cell = await sharp(fleet).extract({ left, top, width, height }).png().toBuffer();
    await sharp(cell).trim({ threshold: 8 }).resize(320, 320, {
      fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 }
    }).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(output, `${names[index]}.webp`));
  }
  // Mirror the second tile at render time; both joins then share the same edge.
  await sharp(background).resize(768, 1152, { fit: "cover" }).webp({ quality: 86 })
    .toFile(path.join(output, "space-background.webp"));
  console.log(`Prepared ${names.length} transparent sprites and one background in ${output}`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
