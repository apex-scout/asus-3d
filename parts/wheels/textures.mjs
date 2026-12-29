// node parts/wheels/textures.mjs   Makes the wear and grain pictures in parts/wheels/textures/. Computed, no photo pixels.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const sharp = createRequire(import.meta.url)('sharp'), OUT = fileURLToPath(new URL('./textures/', import.meta.url)); fs.mkdirSync(OUT, { recursive: true });
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, f) => a + (b - a) * f, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (a, n) => ((a % n) + n) % n;
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 974634773); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, nx, ny, s) => { const i = Math.floor(x), j = Math.floor(y), f = smooth(0, 1, x - i), g = smooth(0, 1, y - j), v = (a, b) => hash(wrap(a, nx), wrap(b, ny), s); return mix(mix(v(i, j), v(i + 1, j), f), mix(v(i, j + 1), v(i + 1, j + 1), f), g); };
const clouds = (u, v, n, oct, s) => { let sum = 0, w = 0; for (let o = 0, a = 1; o < oct; o++, a *= 0.55, n *= 2) { sum += a * noise(u * n, v * n, n, n, s + o); w += a; } return sum / w; };
async function save(name, size, channels, at) {
  const data = Buffer.alloc(size * size * channels); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const c = at((x + 0.5) / size, 1 - (y + 0.5) / size); for (let k = 0; k < channels; k++) data[(y * size + x) * channels + k] = Math.round(255 * clamp(channels === 1 ? c : c[k])); }
  await sharp(data, { raw: { width: size, height: size, channels } }).toColourspace(channels === 1 ? 'b-w' : 'srgb').png({ compressionLevel: 9 }).toFile(OUT + name); console.log(name);
}
// Metal flake: scattered chips, each with its own brightness and tilt. One tile is 40 mm.
const flake = (u, v, n, s) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let best = 9, id = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = wrap(i + a, n), q = wrap(j + b, n), d = Math.hypot(i + a + hash(p, q, s) - x, j + b + hash(p, q, s + 1) - y); if (d < best) { best = d; id = hash(p, q, s + 2); } } return [best, id]; };
await save('rim_flake_color.png', 1024, 1, (u, v) => { const [d, id] = flake(u, v, 150, 5); return (id > 0.8 ? 1 : 0.66 + 0.2 * id) * (1 - 0.15 * smooth(0.4, 0.8, d)); });
await save('rim_flake_bump.png', 1024, 1, (u, v) => { const [d, id] = flake(u, v, 150, 5), [e, ie] = flake(u, v, 260, 15); return 0.5 + (id - 0.5) * 0.7 * smooth(0.85, 0.2, d) + (ie - 0.5) * 0.3 * smooth(0.85, 0.2, e); });
// Worn disc faces, flat map 340 mm across: fine rings, darker bands, heat colours, and slow light and dark sweeps.
for (const [name, inner, outer, seed] of [['front', 107, 166, 1], ['rear', 106, 140, 40]]) {
  const ring = (r, scale, s) => noise(r * scale, 0, 1e6, 7, s), look = (u, v) => {
    const x = (u - 0.5) * 340, y = (v - 0.5) * 340, r = Math.hypot(x, y), q = Math.atan2(y, x) / (2 * Math.PI) + 0.5, arc = noise(q * 26, r * 2.3, 26, 1e6, seed + 9);
    const fine = 0.5 * ring(r, 4.1, seed) + 0.3 * ring(r, 1.7, seed + 1) + 0.2 * arc, band = ring(r, 0.32, seed + 2), sweep = noise(q * 7, r * 0.02, 7, 99, seed + 3), heat = smooth(0.45, 0.8, noise(q * 5 + 2, r * 0.05, 5, 99, seed + 4)) * smooth(inner - 5, inner + 20, r), edge = Math.max(smooth(inner + 5, inner, r), smooth(outer - 4, outer, r));
    return { fine, band, sweep, heat, edge };
  };
  await save('disc_' + name + '_color.png', 2048, 3, (u, v) => { const { fine, band, sweep, heat, edge } = look(u, v), g = (0.54 + 0.42 * fine) * (0.88 + 0.12 * band) * (0.86 + 0.24 * sweep) * (1 - 0.4 * edge) + 0.12; return [g * mix(1, 0.9, heat) * mix(1, 1.04, edge), g * mix(0.995, 0.95, heat) * mix(1, 0.92, edge), g * mix(0.97, 1.02, heat) * mix(1, 0.8, edge)]; });
  await save('disc_' + name + '_rough.png', 2048, 1, (u, v) => { const { fine, band, sweep, edge } = look(u, v); return 0.2 + 0.5 * fine + 0.12 * band - 0.15 * sweep + 0.5 * edge; });
}
// 2 x 2 twill carbon, 8 tows to a tile of 18 mm.
const tow = (u, v) => { const x = u * 8, y = v * 8, i = Math.floor(x), j = Math.floor(y), over = wrap(i - j, 4) < 2, a = over ? x - i : y - j, along = over ? y : x; return { over, round: Math.sqrt(Math.max(0, 1 - (2 * a - 1) ** 2)), thread: noise(a * 9, along * 0.5, 1e6, 8, over ? 3 : 4) }; };
await save('carbon_weave_color.png', 512, 1, (u, v) => { const { over, round, thread } = tow(u, v); return (over ? 0.95 : 0.4) * (0.55 + 0.45 * round) * (0.8 + 0.2 * thread); });
// Shoulder rubber: torn grain, waves lying along the tyre, and lumps of picked up rubber. One tile is 60 mm.
await save('tyre_grain_bump.png', 1024, 1, (u, v) => { const warp = clouds(u, v, 6, 3, 70), ridge = 1 - Math.abs(2 * noise(u * 34 + 6 * warp, v * 12, 34, 12, 60) - 1), lump = smooth(0.62, 0.78, clouds(u, v, 9, 4, 80)); return clamp(0.15 + 0.35 * ridge * smooth(0.35, 0.6, warp) + 0.2 * clouds(u, v, 60, 2, 90) + 0.4 * lump); });
await save('tyre_pickup_mask.png', 1024, 1, (u, v) => smooth(0.56, 0.72, clouds(u, v, 9, 4, 80)));
// Outer sidewall, half a turn long (832 mm at mid height) and 66 mm high, rim at the bottom: near black and neutral, wiped and scratched most near the shoulder, dust at its edge. After the photos.
{
  const W = 2048, H = 160, MM = 832 / W, light = new Float32Array(W * H), rnd = (i, s) => hash(i, 7, s);
  for (let i = 0; i < 420; i++) { // short scratches, most lie along the tyre, a few run across
    const high = Math.sqrt(rnd(i, 200)), across = rnd(i, 201) < 0.22, long = (across ? 4 + 14 * rnd(i, 202) : 5 + 24 * rnd(i, 202) ** 2), a = across ? Math.PI / 2 + (rnd(i, 203) - 0.5) * 0.7 : (rnd(i, 203) - 0.5) * 0.9, bend = (rnd(i, 204) - 0.5) * 0.02, wide = 0.1 + 0.45 * rnd(i, 205), amount = 0.25 + 0.6 * rnd(i, 206) ** 2, x0 = rnd(i, 207) * 832, y0 = 8 + 56 * high;
    for (let s = 0; s < long; s += 0.2) { const q = a + bend * s, x = x0 + s * Math.cos(q), y = y0 + s * Math.sin(q), fade = Math.min(1, s / 2, (long - s) / 2), c = Math.round(x / MM), r = H - 1 - Math.round(y / MM); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = r + dy; if (yy < 0 || yy >= H) continue; const k = yy * W + wrap(c + dx, W); light[k] = Math.max(light[k], amount * fade * smooth(wide + 0.45, wide - 0.2, Math.hypot(dx, dy) * MM)); } }
  }
  const px = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, h = (1 - (y + 0.5) / H) * 66, f = (n, m, s) => noise(u * n, (h / 66) * m, n, 1e6, s), cloud = 0.6 * f(14, 1.5, 300) + 0.4 * f(37, 3, 301), wipe = smooth(0.48, 0.8, 0.45 * f(24, 4, 302) + 0.35 * f(70, 9, 303) + 0.2 * f(170, 15, 304)) * smooth(18, 50, h), streak = smooth(0.62, 0.95, f(420, 1.2, 305)) * smooth(0.4, 0.75, f(17, 1, 306)), dust = smooth(56, 66, h) * (0.4 + 0.6 * f(90, 4, 307));
    const g = 0.9 + 0.2 * cloud + 0.05 * (hash(x, y, 308) - 0.5), pale = clamp(0.24 * wipe + 0.12 * streak + 0.3 * light[y * W + x]), base = [32, 32, 33].map((c) => c * g), out = base.map((c, k) => mix(mix(c, [88, 89, 92][k], pale), [60, 58, 56][k], 0.12 * dust));
    out.forEach((c, k) => { px[3 * (y * W + x) + k] = Math.round(clamp(c, 0, 255)); });
  }
  await sharp(px, { raw: { width: W, height: H, channels: 3 } }).png({ compressionLevel: 9 }).toFile(OUT + 'tyre_sidewall_color.png'); console.log('tyre_sidewall_color.png');
}
