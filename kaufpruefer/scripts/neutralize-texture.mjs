// Entfernt farbige Symbole/Markenzeichen aus der Basistextur eines GLB (Gelb/Gold bleibt erhalten).
// Aufruf: node scripts/neutralize-texture.mjs <eingabe.glb> <ausgabe.glb>
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import sharp from "sharp";
const [, , input, output] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
let changed = 0;
for (const mat of doc.getRoot().listMaterials()) {
  const tex = mat.getBaseColorTexture();
  if (!tex) continue;
  const img = sharp(Buffer.from(tex.getImage()));
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (max < 0.12) continue;
    const s = d / max;
    if (s < 0.28) continue;
    let h = 0;
    if (d > 0) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    if (h >= 30 && h <= 75) continue; // Gelb/Gold (Akzentringe) bleibt
    const l = Math.round(0.22 * 255); // neutrale dunkle Tastenfarbe
    data[i] = l; data[i + 1] = l; data[i + 2] = Math.round(l * 1.08);
    changed++;
  }
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  tex.setImage(new Uint8Array(png)).setMimeType("image/png");
}
await io.write(output, doc);
console.log("Pixel neutralisiert:", changed);
