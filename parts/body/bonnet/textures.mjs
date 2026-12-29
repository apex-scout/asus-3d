// node parts/body/bonnet/textures.mjs   The carbon weave and the dimpled grain of the cowl, computed, no photo pixels.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const sharp = createRequire(import.meta.url)('sharp'), at = (n) => fileURLToPath(new URL('./' + n, import.meta.url)), wrap = (a, n) => ((a % n) + n) % n;
const save = (name, size, f) => { const d = Buffer.alloc(size * size * 3); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) f((x + 0.5) / size, 1 - (y + 0.5) / size).forEach((v, k) => { d[(y * size + x) * 3 + k] = Math.round(255 * Math.min(1, Math.max(0, v))); }); return sharp(d, { raw: { width: size, height: size, channels: 3 } }).png({ compressionLevel: 9 }).toFile(at(name)); };
// 2 x 2 twill, 8 tows to a tile. Under raking light only the crowns of the tows that lie across light up, as short dashes on nearly black
// cloth. So the dashes are in the colour itself and show without any reflection.
const weave = (crowns, cloth = 0.1) => (u, v) => {
  const x = u * 8, y = v * 8, i = Math.floor(x), j = Math.floor(y), across = wrap(i - j, 4) < 2, side = across ? x - i : y - j;
  const run = across ? wrap(y - i + 1, 4) : wrap(x - j - 2, 4); // along the float, 0 is one end, 2 the other
  const round = Math.sqrt(Math.max(0, 1 - (2 * side - 1) ** 2)), t = Math.min(1, Math.max(0, run / 2)), crown = Math.sin(Math.PI * t) ** 1.5, thread = 0.94 + 0.06 * Math.cos(side * 2 * Math.PI * 6);
  const g = (across ? cloth + crowns * crown * round : 0.085 + 0.05 * crown * round) * (0.55 + 0.45 * round) * thread;
  return [g, g, g * 1.02];
};
await save('carbon_weave.png', 512, weave(0.36)); // scoop
await save('carbon_weave_satin.png', 512, weave(0.36, 0.045)); // vents, dull: the dashes carry the whole look, a photo
// Round dimples in a honeycomb, 4 x 4 to a tile (GRAIN in kit.mjs), as a normal map.
await save('cowl_grain.png', 256, (u, v) => { let nx = 0, ny = 0; for (let j = -1; j <= 4; j++) for (let i = -1; i <= 4; i++) { const cx = (i + (wrap(j, 2) ? 0.5 : 0)) / 4 + 0.125, cy = j / 4 + 0.125, dx = (u - cx) * 4, dy = (v - cy) * 4, r = Math.hypot(dx, dy); if (r < 0.36) { const k = Math.sin((r / 0.36) * Math.PI) / (r || 1); nx += dx * k * 0.9; ny += dy * k * 0.9; } } const l = Math.hypot(nx, ny, 1); return [0.5 + nx / l / 2, 0.5 + ny / l / 2, 0.5 + 1 / l / 2]; });
