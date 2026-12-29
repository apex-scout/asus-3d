// Small helpers for the seats and harnesses: meshes in millimetres, sweeps, lettering, textures, GLB writing.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMaterialsSheen, KHRMaterialsClearcoat } from '@gltf-transform/extensions';
import { raised } from '../corner/wheel_kit.mjs';
import { text } from '../corner/wheel_text.mjs';
const sharp = createRequire(import.meta.url)('sharp');

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Named meshes, one per node and material. */
export class Model {
  constructor() { this.parts = new Map(); }
  part(name, material) { const k = name + '|' + material; if (!this.parts.has(k)) this.parts.set(k, { name, material, pos: [], nor: [], uv: [], idx: [] }); return this.parts.get(k); }
  vertex(m, p, n, uv = [0, 0]) { m.pos.push(...p); m.nor.push(...n); m.uv.push(...uv); return m.pos.length / 3 - 1; }
  /** Triangle turned to face along its normals. */
  tri(m, a, b, c) {
    if (a === b || b === c || a === c) return; const P = (i) => m.pos.slice(3 * i, 3 * i + 3), N = (i) => m.nor.slice(3 * i, 3 * i + 3), g = cross(sub(P(b), P(a)), sub(P(c), P(a)));
    if (Math.hypot(...g) < 1e-7) return; if (dot(g, add(add(N(a), N(b)), N(c))) < 0) m.idx.push(a, c, b); else m.idx.push(a, b, c);
  }
  /** rows[i][j] = { p, n, uv } */
  grid(m, rows, { closed = false, loop = false } = {}) {
    const id = rows.map((r) => r.map((q) => this.vertex(m, q.p, q.n, q.uv))), H = rows.length, W = rows[0].length;
    for (let i = 0; i < (loop ? H : H - 1); i++) for (let j = 0; j < (closed ? W : W - 1); j++) { const a = id[i][j], b = id[i][(j + 1) % W], c = id[(i + 1) % H][j], d = id[(i + 1) % H][(j + 1) % W]; this.tri(m, a, b, d); this.tri(m, a, d, c); }
  }
  /** Points only, normals worked out. out(p) gives a direction that is outside. */
  skin(m, pts, { closed = false, loop = false, outside, uv } = {}) {
    const H = pts.length, W = pts[0].length, at = (i, j) => pts[loop ? (i + H) % H : clamp(i, 0, H - 1)][closed ? (j + W) % W : clamp(j, 0, W - 1)];
    this.grid(m, pts.map((r, i) => r.map((p, j) => { let n = unit(cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)))); if (outside && dot(n, outside(p, i, j)) < 0) n = n.map((v) => -v); return { p, n, uv: uv ? uv(i, j) : [0, 0] }; })), { closed, loop });
  }
  /** Mesh from the wheel kit: { pos, nor, index }. */
  take(m, k) { const b = m.pos.length / 3; for (const v of k.pos) m.pos.push(v); for (const v of k.nor) m.nor.push(v); for (let i = 0; i < k.pos.length / 3; i++) m.uv.push(0, 0); for (let i = 0; i < k.index.length; i += 3) this.tri(m, k.index[i] + b, k.index[i + 1] + b, k.index[i + 2] + b); }
}

/** Round bar along a path, ends closed with a dome. */
export function tube(model, m, path, r, { sides = 12, closed = false, caps = true } = {}) {
  const n = path.length, tangent = (i) => unit(closed ? sub(path[(i + 1) % n], path[(i + n - 1) % n]) : sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
  let side = Math.abs(tangent(0)[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const rows = [];
  const ring = (c, t, s, rad, lean) => { const w = cross(t, s); return Array.from({ length: sides }, (_, k) => { const a = (2 * Math.PI * k) / sides, d = add(s.map((v) => v * Math.cos(a)), w, Math.sin(a)); return { p: add(c, d, rad), n: unit(add(d.map((v) => v * Math.sqrt(1 - lean * lean)), t, lean)) }; }); };
  const rad = (i) => (typeof r === 'function' ? r(i) : r);
  path.forEach((c, i) => { const t = tangent(i); side = unit(add(side, t, -dot(side, t))); if (caps && !closed && i === 0) for (const a of [80, 50, 25]) { const s = Math.sin((a * Math.PI) / 180); rows.push(ring(add(c, t, -rad(0) * s), t, side, rad(0) * Math.cos((a * Math.PI) / 180), -s)); } rows.push(ring(c, t, side, rad(i), 0)); if (caps && !closed && i === n - 1) for (const a of [25, 50, 80]) { const s = Math.sin((a * Math.PI) / 180); rows.push(ring(add(c, t, rad(i) * s), t, side, rad(i) * Math.cos((a * Math.PI) / 180), s)); } });
  model.grid(m, rows, { closed: true, loop: closed });
}
/** Solid of revolution. profile: [r, h] from the bottom to the top, sharp corners kept. at(x, y, h) maps to the car. */
export function turned(model, m, profile, at, sides = 40) {
  for (let i = 1; i < profile.length; i++) {
    const [r0, h0] = profile[i - 1], [r1, h1] = profile[i], l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, nh = -(r1 - r0) / l, o = at(0, 0, 0);
    const rows = [[r0, h0], [r1, h1]].map(([r, h]) => Array.from({ length: sides }, (_, k) => { const a = (2 * Math.PI * k) / sides, c = Math.cos(a), s = Math.sin(a); return { p: at(r * c, r * s, h), n: unit(sub(at(nr * c, nr * s, nh), o)) }; }));
    model.grid(m, rows, { closed: true });
  }
}
/** Flat plate cut from an outline with holes, edges softly broken. place(x, y, h) maps to the car. */
export const plate = (model, m, outer, holes, place, height, bevel = 0.5) => { for (const s of [1, -1]) model.take(m, raised([{ outer, holes }], (x, y, h) => place(x, y, s * h), { height: height / 2, bevel, sink: 0, edge: 400, triangulate: text.triangulate })); };
export { raised, text };
export const arc = (cx, cy, r, a0, a1, n = 8, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + ry * Math.sin(a)]; });
export const rounded = (w, h, r, n = 5) => [...arc(w / 2 - r, h / 2 - r, r, 0, 90, n), ...arc(-w / 2 + r, h / 2 - r, r, 90, 180, n), ...arc(-w / 2 + r, -h / 2 + r, r, 180, 270, n), ...arc(w / 2 - r, -h / 2 + r, r, 270, 360, n)];

/** RECARO, drawn by hand after our photos of the seat. Cap height 1, starts at x = 0. */
export function recaro(width, cap) {
  const letterR = (x) => ({ outer: [[0, 0], [0, 100], [72, 100], ...arc(72, 70.5, 29.5, 85, -50, 9), [84, 43], [113, 0], [84, 0], [59, 40], [24, 40], [24, 0]].map(([a, b]) => [a + x, b]), holes: [[[24, 59], [24, 81], ...arc(66, 70, 11, 90, -90, 8)].map(([a, b]) => [a + x, b])] });
  const E = { outer: [[106, 0], [106, 100], [197, 100], [197, 81], [130, 81], [130, 61], [194, 61], [194, 42], [130, 42], [130, 19], [197, 19], [197, 0]], holes: [] };
  const C = { outer: [...arc(248, 50, 57, 24, 336, 34, 52), [272, 36], ...arc(248, 50, 33, 328, 32, 24, 32), [272, 70]], holes: [] };
  const A = { outer: [[280, 0], [325, 100], [351, 100], [396, 0], [369, 0], [361, 20], [315, 20], [306, 0]], holes: [[[322, 37], [338, 76], [354, 37]]] };
  const O = { outer: arc(513, 50, 58, 0, 351, 39, 52), holes: [arc(513, 50, 33, 0, 350, 35, 32)] };
  const m = ([x, y]) => [((x - 285.5) / 571) * width, (y / 100) * cap - cap / 2];
  return [letterR(0), E, C, A, letterR(379), O].map((s) => ({ outer: s.outer.map(m), holes: s.holes.map((h) => h.map(m)) }));
}

// ---------- Textures: tiling height maps turned into normal maps ----------
function random(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
async function normalMap(size, height, strength) {
  const H = new Float32Array(size * size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = height(x / size, y / size);
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)], out = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const n = unit([(at(x - 1, y) - at(x + 1, y)) * strength, (at(x, y + 1) - at(x, y - 1)) * strength, 1]); for (let k = 0; k < 3; k++) out[3 * (y * size + x) + k] = Math.round((n[k] * 0.5 + 0.5) * 255); }
  return sharp(out, { raw: { width: size, height: size, channels: 3 } }).png({ compressionLevel: 9 }).toBuffer();
}
/** Pebbled leatherette: cells with creases between them. One tile covers 40 mm. */
export function leather() {
  const rnd = random(77), n = 34, seeds = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) seeds.push([(i + 0.1 + 0.8 * rnd()) / n, (j + 0.1 + 0.8 * rnd()) / n, 0.75 + 0.5 * rnd()]);
  return normalMap(512, (x, y) => { const i = Math.floor(x * n), j = Math.floor(y * n); let a = 9, b = 9, lift = 1; for (let p = i - 2; p <= i + 2; p++) for (let q = j - 2; q <= j + 2; q++) { const s = seeds[((p + n) % n) * n + ((q + n) % n)], dx = Math.abs(x - s[0]), dy = Math.abs(y - s[1]), d = Math.hypot(Math.min(dx, 1 - dx), Math.min(dy, 1 - dy)) * n; if (d < a) { b = a; a = d; lift = s[2]; } else if (d < b) b = d; } return Math.min(1, (b - a) * 2.4) * lift; }, 2.2);
}
/** Webbing: ribs across the belt, 2 mm apart as in a photo, with a fine twill. One tile covers 16 mm (8 ribs). The tint darkens the gaps, so the ribs still read from a metre away. */
const rib = (x, y) => Math.abs(Math.sin(Math.PI * 8 * y)) ** 0.8 * (0.74 + 0.26 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (10 * x + (Math.floor(8 * y) % 2 ? 0.5 : 0)))));
export const weave = () => normalMap(256, rib, 2.6);
export const weaveTint = () => { const n = 256, out = Buffer.alloc(n * n * 3); for (let i = 0; i < n * n; i++) out.fill(Math.round(255 * (0.7 + 0.3 * Math.min(1, rib((i % n) / n, Math.floor(i / n) / n) * 1.25))), 3 * i, 3 * i + 3); return sharp(out, { raw: { width: n, height: n, channels: 3 } }).png({ compressionLevel: 9 }).toBuffer(); };
/** Suede: nap in grains of 1 to 1.5 mm, brushed lighter and darker in patches of 3 to 8 cm, as in the photos. One tile covers 200 mm. */
const NAP = 512;
const napField = (() => { let made; return () => (made ??= (() => {
  const n = NAP, wrap = (v) => ((v % n) + n) % n, noise = (seed, step) => { const rnd = random(seed), c = Math.round(n / step), g = Array.from({ length: c * c }, () => rnd()), s = (f) => f * f * (3 - 2 * f); return (x, y) => { const a = (wrap(x) / n) * c, b = (wrap(y) / n) * c, i = Math.floor(a), j = Math.floor(b), u = s(a - i), v = s(b - j), q = (p, r) => g[(r % c) * c + (p % c)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; }; };
  const grain = noise(5, 2.7), clump = noise(11, 6), wide = noise(23, 170), patch = noise(37, 85), bend = noise(41, 128), nap = new Float32Array(n * n), brushed = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const w = (bend(x, y) - 0.5) * 50; nap[y * n + x] = 0.65 * grain(x, y) + 0.35 * clump(x, y); brushed[y * n + x] = clamp((0.55 * wide(x + w, y) + 0.45 * patch(x, y + w) - 0.5) * 2.2 + 0.5, 0, 1); }
  return { nap, brushed };
})()); })();
export const nap = () => { const { nap: h } = napField(); return normalMap(NAP, (x, y) => h[Math.round(y * NAP) * NAP + Math.round(x * NAP)], 1.2); };
/** Mean about 0.6 in linear light: the colour of the cloth is LOOK.suede.color times this. */
export const napTint = () => { const { nap: h, brushed } = napField(), n = NAP, out = Buffer.alloc(n * n * 3); for (let i = 0; i < n * n; i++) { const v = clamp(0.6 + (h[i] - 0.5) * 0.4 + (brushed[i] - 0.5) * 0.22, 0.05, 1); out.fill(Math.round(255 * (1.055 * v ** (1 / 2.4) - 0.055)), 3 * i, 3 * i + 3); } return sharp(out, { raw: { width: n, height: n, channels: 3 } }).png({ compressionLevel: 9 }).toBuffer(); };

/** Grey pictures for the shared material table: the nap as a height map, and the pile of the floor carpet (one tile covers 300 mm: tufts of 2 to 3 mm, trodden patches, a little dust). */
const grey = (n, value) => { const out = Buffer.alloc(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = Math.round(255 * clamp(value(x, y), 0, 1)); return sharp(out, { raw: { width: n, height: n, channels: 1 } }).png({ compressionLevel: 9 }).toBuffer(); };
const encode = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
function pile() {
  const n = 1024, rnd = random(91), h = new Float32Array(n * n), dust = new Float32Array(n * n), wrap = (v) => ((v % n) + n) % n;
  // Short fibres lying every way, each a soft stroke of about 4 mm. Laid over each other they make the pile.
  for (let k = 0; k < 60000; k++) { const x = rnd() * n, y = rnd() * n, a = rnd() * Math.PI, l = 7 + 9 * rnd(), top = 0.35 + 0.65 * rnd(), c = Math.cos(a), s = Math.sin(a); for (let t = -l; t <= l; t += 0.7) for (const [o, w] of [[-1, 0.6], [0, 1], [1, 0.6]]) { const i = Math.floor(wrap(y + s * t + c * o)) * n + Math.floor(wrap(x + c * t - s * o)); h[i] = Math.max(h[i] * 0.93, top * w * (1 - 0.5 * Math.abs(t / l))); } }
  for (let k = 0; k < 260; k++) { const i = Math.floor(rnd() * n) * n + Math.floor(rnd() * n); dust[i] = 0.4 + 0.6 * rnd(); }
  const soft = Array.from({ length: 36 }, () => rnd()), s = (f) => f * f * (3 - 2 * f), worn = (x, y) => { const a = (x / n) * 6, b = (y / n) * 6, i = Math.floor(a), j = Math.floor(b), u = s(a - i), v = s(b - j), q = (p, r) => soft[(r % 6) * 6 + (p % 6)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
  return { n, h, dust, worn };
}
export async function tableMaps(folder) {
  const { nap: h } = napField(), p = pile(); fs.mkdirSync(folder, { recursive: true });
  const put = async (name, picture) => fs.writeFileSync(folder + name, await picture);
  await put('seat_suede_tint.png', napTint()); await put('seat_suede_bump.png', grey(NAP, (x, y) => h[y * NAP + x]));
  await put('carpet_bump.png', grey(p.n, (x, y) => p.h[y * p.n + x])); await put('carpet_tint.png', grey(p.n, (x, y) => { const i = y * p.n + x; return encode(clamp(0.3 + 0.45 * p.h[i] + 0.12 * (p.worn(x, y) - 0.5) + p.dust[i] * 0.5, 0.03, 1)); }));
}

// ---------- Files ----------
export const LOOK = {
  leatherette: { color: '#0c0d0f', rough: 0.38, map: leather, scale: 52, depth: 0.8, coat: 0.45, coatRough: 0.3 }, suede: { color: '#3b3a39', rough: 0.97, map: nap, tint: napTint, scale: 200, depth: 0.7, sheen: 0.12 },
  shell: { color: '#0a0b0c', rough: 0.36 }, black_plastic: { color: '#141517', rough: 0.55 }, thread: { color: '#17181a', rough: 0.8 }, seat_logo: { color: '#c9ccd0', rough: 0.55 }, bracket: { color: '#0c0d0e', rough: 0.42 },
  webbing: { color: '#d8142a', rough: 0.68, map: weave, tint: weaveTint, scale: 16, depth: 1.3, sheen: 0.1 }, webbing_thread: { color: '#8f0a16', rough: 0.8 }, label_yellow: { color: '#f2c80f', rough: 0.6 }, label_black: { color: '#0b0b0b', rough: 0.6 }, label_white: { color: '#e9e9e6', rough: 0.6 },
  chrome: { color: '#c9ccd0', rough: 0.22, metal: 1 }, steel: { color: '#a9adb1', rough: 0.36, metal: 1 },
};
const linear = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
/** move: where the seat stands, [x, z] in mm. */
export async function save(file, model, [moveX, moveZ]) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('car'), mats = new Map(), sheen = doc.createExtension(KHRMaterialsSheen), coat = doc.createExtension(KHRMaterialsClearcoat); let total = 0;
  for (const { name, material, pos, nor, uv, idx } of model.parts.values()) {
    if (!idx.length) continue; const look = LOOK[material];
    if (!mats.has(material)) {
      const mat = doc.createMaterial(material).setBaseColorFactor([...linear(look.color), 1]).setMetallicFactor(look.metal ?? 0).setRoughnessFactor(look.rough); mats.set(material, mat);
      if (look.map) mat.setNormalTexture(doc.createTexture(material + '_normal').setMimeType('image/png').setImage(await look.map())).setNormalScale(look.depth).getNormalTextureInfo().setWrapS(10497).setWrapT(10497);
      if (look.tint) mat.setBaseColorTexture(doc.createTexture(material + '_tint').setMimeType('image/png').setImage(await look.tint())).getBaseColorTextureInfo().setWrapS(10497).setWrapT(10497);
      if (look.coat) mat.setExtension('KHR_materials_clearcoat', coat.createClearcoat().setClearcoatFactor(look.coat).setClearcoatRoughnessFactor(look.coatRough));
      if (look.sheen) mat.setExtension('KHR_materials_sheen', sheen.createSheen().setSheenColorFactor(linear(look.color).map((v) => Math.min(1, v + look.sheen * 0.4))).setSheenRoughnessFactor(0.7));
    }
    const map = new Int32Array(pos.length / 3).fill(-1), P = [], N = [], U = [], I = [];
    for (const i of idx) { if (map[i] < 0) { map[i] = P.length / 3; P.push((pos[3 * i] + moveX) / 1000, pos[3 * i + 1] / 1000, (pos[3 * i + 2] + moveZ) / 1000); N.push(...unit([nor[3 * i], nor[3 * i + 1], nor[3 * i + 2]])); U.push(uv[2 * i] / (look.scale ?? 1), uv[2 * i + 1] / (look.scale ?? 1)); } I.push(map[i]); }
    const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer), prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setIndices(acc('SCALAR', P.length / 3 < 65536 ? new Uint16Array(I) : new Uint32Array(I))).setMaterial(mats.get(material));
    if (look.map) prim.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(U)));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim))); total += I.length / 3; console.log('  ' + name.padEnd(26), material.padEnd(16), I.length / 3);
  }
  await new NodeIO().registerExtensions([KHRMaterialsSheen, KHRMaterialsClearcoat]).write(file, doc); console.log(file.split('/').at(-1), total, 'triangles');
}
