// Small building blocks for the lamps and the rear wing, on top of ../../lib/surface.mjs. Millimetres, car frame.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { add, cross, dot, mirrored, sub, unit, writeGlb } from '../../lib/surface.mjs';

export const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/parts/body');
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const smooth = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };
/** Smooth maximum, k is the size of the rounding. */
export const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + (h * h * k) / 4; };
export const smin = (a, b, k) => -smax(-a, -b, k);
export const range = (n, from = 0, to = 1) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

/** Colours for other programs. The viewer owns the real ones. */
export const LOOKS = {
  // headlamp
  lens_head: ['#f4f8fa', 0, 0.02, 0.1], lens_eye: ['#cfd6da', 0, 0.02, 0.22], lamp_head_black: ['#050506', 0, 0.18], lamp_head_flute: ['#1c1d20', 0.5, 0.3], lamp_head_chrome: ['#e2e4e5', 1, 0.08], lamp_head_stud: ['#35383b', 0.4, 0.06],
  lamp_head_inner: ['#51565d', 0.3, 0.42], lamp_head_satin: ['#595d62', 0.85, 0.36], lamp_tail_smoke: ['#34383d', 0.6, 0.32], lamp_fog_cup_clear: ['#a2a3a4', 1, 0.24],
  lamp_head_barrel: ['#a9adb0', 1, 0.05], lamp_head_letter: ['#5d6164', 0.8, 0.4], lamp_head_amber_pale: ['#a87850', 0.9, 0.16], lamp_head_amber_deep: ['#5a2410', 0.8, 0.2],
  lamp_head_bowl: ['#2a211a', 1, 0.2], lamp_head_plate: ['#c4c7ca', 1, 0.24], lamp_head_rim: ['#54575b', 0.6, 0.15], lamp_head_cup: ['#dfe2e4', 1, 0.1], lamp_head_amber: ['#a8481a', 0.6, 0.16], lamp_head_disc: ['#050506', 0, 0.12], lamp_head_line: ['#b9bdc0', 1, 0.15],
  // tail lamp
  lens_tail: ['#f4f8fa', 0, 0.02, 0.1], lamp_tail_red: ['#4c0409', 0, 0.2], lamp_tail_bar: ['#a80c14', 0, 0.15], lamp_tail_dark: ['#16060a', 0, 0.2], lamp_tail_black: ['#050506', 0, 0.12], lamp_tail_mirror: ['#a00c12', 1, 0.15], lamp_tail_block: ['#5a060b', 1, 0.12], lamp_tail_deep: ['#5a060b', 1, 0.2], lamp_tail_rings: ['#7c8084', 1, 0.2], lamp_tail_ring: ['#2c2e31', 0.8, 0.15], lamp_tail_edge: ['#8b8f92', 0.6, 0.15],
  lamp_tail_wine: ['#2c0509', 0, 0.35], lamp_tail_spark: ['#7a0c14', 0.9, 0.18], lamp_tail_rings_b: ['#5c6063', 1, 0.2], lamp_tail_rings_c: ['#404346', 1, 0.2], lamp_tail_halo: ['#1c1e20', 1, 0.2],
  // rear fog lamp and reversing lamp
  lens_fog: ['#f4f8fa', 0, 0.02, 0.12], lens_fog_red: ['#b80d16', 0, 0.05, 0.6], lamp_fog_frame: ['#1e1e21', 0, 0.52], lamp_fog_red: ['#8f0a12', 0, 0.2], lamp_fog_deep: ['#2a0306', 0.3, 0.3], lamp_fog_cup: ['#dfe2e4', 1, 0.12], lamp_fog_cup_red: ['#a01018', 0.8, 0.14],
  // shared with the other parts
  satin: ['#55585c', 0.8, 0.35], paint_black: ['#08090a', 0, 0.25],
};

/**
 * Rows of points joined into a skin with smooth normals. closed: each row is a ring. away: the faces look away from the middle of
 * their row (tubes, rims). Otherwise face says which way they look. hard: rows that start a new smooth group (index list). normal(i, j): own normal of a point where it is known, null elsewhere.
 */
export function shell(mesh, material, rows, { closed = false, face = null, away = false, flip = false, hard = [], normal = null } = {}) {
  const cuts = [0, ...hard, rows.length - 1];
  if (hard.length) {
    const sign = orient(rows, closed, face, away) * (flip ? -1 : 1);
    for (let i = 1; i < cuts.length; i++) if (cuts[i] > cuts[i - 1]) lay(mesh, material, rows.slice(cuts[i - 1], cuts[i] + 1), closed, sign);
  } else lay(mesh, material, rows, closed, orient(rows, closed, face, away) * (flip ? -1 : 1), normal);
}
const raw = (rows, closed) => {
  const H = rows.length, W = rows[0].length, at = (i, j) => rows[clamp(i, 0, H - 1)][closed ? (j + W) % W : clamp(j, 0, W - 1)];
  return rows.map((row, i) => row.map((_, j) => {
    let n = cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)));
    // A pole or a double point: borrow the direction from the next ring.
    if (Math.hypot(...n) < 1e-7) { const k = i < H / 2 ? i + 1 : i - 1; n = cross(sub(at(k + 1, j), at(k - 1, j)), sub(at(k, j + 1), at(k, j - 1))); }
    return n;
  }));
};
function orient(rows, closed, face, away) {
  let s = 0; const N = raw(rows, closed);
  rows.forEach((row, i) => { const c = [0, 1, 2].map((k) => row.reduce((t, p) => t + p[k], 0) / row.length); row.forEach((p, j) => { s += dot(N[i][j], away ? sub(p, c) : face ?? [1, 0, 0]); }); });
  return Math.sign(s) || 1;
}
/** material: a name, or a list of [name, last row] to change it across one smooth skin. */
function lay(mesh, material, rows, closed, sign, normal = null) {
  const N = raw(rows, closed), g = rows.map((row, i) => row.map((p, j) => ({ p, n: normal?.(i, j) ?? unit(N[i][j].map((v) => v * sign)) })));
  let from = 0; for (const [name, to] of Array.isArray(material) ? material : [[material, rows.length - 1]]) { mesh.grid(name, g.slice(from, to + 1), closed); from = to; }
}
/** Flat or gently curved lid over a ring, as a fan of rings towards the middle. */
export function lid(mesh, material, ring, face, { rise = 0, n = 5 } = {}) {
  const c = [0, 1, 2].map((k) => ring.reduce((t, p) => t + p[k], 0) / ring.length), F = unit(face);
  shell(mesh, material, range(n, 1, 0.001).map((k) => ring.map((p) => add(add(c, sub(p, c), k), F, rise * (1 - k * k)))), { closed: true, face });
}
/** Local axes at a point: z looks out, x to the car's left seen from the front as given by up. */
export function axes(origin, z, up = [0, 1, 0]) {
  const Z = unit(z), X = unit(cross(up, Z)), Y = cross(Z, X);
  const at = (x, y, h) => add(add(add(origin, X, x), Y, y), Z, h);
  return { origin, X, Y, Z, at };
}
/** Turned part round the z axis of a frame: list of [radius, height]. */
export function turned(mesh, material, F, list, { count = 72, away = false, flip = false, hard = [], from = 0, to = 2 * Math.PI, stretch = 1 } = {}) {
  const full = to - from > 6.28, n = full ? count : count + 1;
  shell(mesh, material, list.map(([r, z]) => Array.from({ length: n }, (_, i) => { const f = from + ((to - from) * i) / count; return F.at(r * Math.cos(f) * stretch, r * Math.sin(f), z); })), { closed: full, face: F.Z, away, flip, hard });
}
/** Round bar along points. */
export function tube(mesh, material, points, r, { count = 14, caps = true } = {}) {
  const rows = points.map((p, i) => {
    const t = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)])), x = unit(cross(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t)), y = cross(t, x);
    return Array.from({ length: count }, (_, k) => { const f = (k / count) * 2 * Math.PI; return add(add(p, x, r * Math.cos(f)), y, r * Math.sin(f)); });
  });
  shell(mesh, material, rows, { closed: true, away: true });
  if (caps) { lid(mesh, material, rows[0], sub(points[0], points[1])); lid(mesh, material, rows.at(-1), sub(points.at(-1), points.at(-2))); }
}
/** Hexagon socket screw: head with a rounded rim and a dark hexagon in it. */
export function screw(mesh, F, r = 6, h = 6, material = 'satin') {
  turned(mesh, material, F, [[r, 0], [r, h - 0.8], [r - 0.25, h - 0.25], [r - 0.8, h], [r * 0.56, h], [r * 0.5, h - 0.4]], { count: 32, hard: [1] });
  const hex = (k, z) => Array.from({ length: 6 }, (_, i) => F.at(r * k * Math.cos((i * Math.PI) / 3), r * k * Math.sin((i * Math.PI) / 3), z));
  turned(mesh, material, F, [[r * 0.56, h - 0.02], [r * 0.3, h - 0.3]], { count: 32 });
  shell(mesh, 'interior', [hex(0.5, h + 0.03), hex(0.25, h + 0.02), hex(0.01, h + 0.02)], { closed: true, face: F.Z });
}
/** Honeycomb of small dents, 0 to 1, for reflex red. size: distance between two cells in mm. */
export const comb = (x, y, size) => { const k = (2 * Math.PI) / (size * 0.866), a = k * x, b = k * (x * 0.5 + y * 0.866), c = k * (x * 0.5 - y * 0.866); return clamp((Math.cos(a) + Math.cos(b) + Math.cos(c) + 1.5) / 4.5); };
/** Even points round a closed loop, starting at its first point. */
export function resample(loop, n) {
  const q = [...loop, loop[0]], l = [0]; for (let i = 1; i < q.length; i++) l.push(l[i - 1] + Math.hypot(...sub3(q[i], q[i - 1])));
  let k = 0; return Array.from({ length: n }, (_, i) => { const t = (l.at(-1) * i) / n; while (l[k + 1] < t) k++; const f = (t - l[k]) / (l[k + 1] - l[k] || 1); return q[k].map((v, c) => v + (q[k + 1][c] - v) * f); });
}
const sub3 = (a, b) => a.map((v, i) => v - b[i]);
/** 2D loop moved inwards by d (a number or a function of the index), kept free of loops by relaxing. */
export function inset(loop, d) {
  const n = loop.length; let area = 0; loop.forEach((p, i) => { const q = loop[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }); const s = Math.sign(area);
  return loop.map((p, i) => { const a = loop[(i + n - 2) % n], b = loop[(i + 2) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = typeof d === 'function' ? d(i) : d; return [p[0] - ((b[1] - a[1]) / l) * k * s, p[1] + ((b[0] - a[0]) / l) * k * s]; });
}
/**
 * Convex outline round the origin, held as its distance to 720 tangents, so moving it inwards never makes loops.
 * r(f): radius at an angle. inset(d, round): moved in by d mm (number or function of the tangent's angle), corners at least round mm.
 * depth(x, y): distance to the edge from inside. ray(c, f): distance from a point c inside to the edge.
 */
export function convex(points, support = null) {
  const N = 720, A = Array.from({ length: N }, (_, i) => (i / N) * 2 * Math.PI), nx = A.map(Math.cos), ny = A.map(Math.sin);
  const h = support ?? A.map((_, i) => points.reduce((m, p) => Math.max(m, p[0] * nx[i] + p[1] * ny[i]), -1e9));
  const ray = ([x, y], f) => { const u = Math.cos(f), v = Math.sin(f); let t = 1e9; for (let i = 0; i < N; i++) { const c = nx[i] * u + ny[i] * v; if (c > 0.02) t = Math.min(t, (h[i] - nx[i] * x - ny[i] * y) / c); } return t; };
  // The outline as a curve: the touching point of every tangent, joined by arcs that keep the tangents, so a gloss surface shows no flats.
  let table = null; const T = 1440, r = (f) => { table ??= smoothTable(h, nx, ny, T); const a = ((((f / (2 * Math.PI)) % 1) + 1) % 1) * T, i = Math.floor(a); return lerp(table[i % T], table[(i + 1) % T], a - i); };
  /** Like ray, on the smooth outline. */
  const reach = (c, f) => { let t = ray(c, f); for (let i = 0; i < 4; i++) { const x = c[0] + t * Math.cos(f), y = c[1] + t * Math.sin(f), l = Math.hypot(x, y); t += (r(Math.atan2(y, x)) - l) * (l / Math.max(1, x * Math.cos(f) + y * Math.sin(f))); } return t; };
  const at = (f, k = 1) => [r(f) * k * Math.cos(f), r(f) * k * Math.sin(f)];
  const inset = (d, round = 0) => { const cut = convex(null, h.map((v, i) => v - (typeof d === 'function' ? d(A[i]) : d) - round)); return convex(A.map((f) => cut.at(f)), round ? convex(A.map((f) => cut.at(f))).h.map((v) => v + round) : null); };
  return { h, r, at, ray, reach, inset, depth: (x, y) => { let m = 1e9; for (let i = 0; i < N; i++) m = Math.min(m, h[i] - nx[i] * x - ny[i] * y); return m; } };
}
function smoothTable(h0, nx, ny, T) {
  const N = h0.length, da = (2 * Math.PI) / N, w = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => Math.exp(-((k / 1.8) ** 2))), sum = w.reduce((a, b) => a + b, 0), h = h0.map((_, i) => w.reduce((s, v, k) => s + v * h0[(i + k - 4 + N) % N], 0) / sum);
  const p = h.map((v, i) => { const d = (h[(i + 1) % N] - h[(i + N - 1) % N]) / (2 * da); return [v * nx[i] - d * ny[i], v * ny[i] + d * nx[i]]; }), polar = [];
  for (let i = 0; i < N; i++) {
    const a = p[i], b = p[(i + 1) % N], j = (i + 1) % N, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if ((b[0] - a[0]) * -ny[i] + (b[1] - a[1]) * nx[i] < 0) continue;
    for (let k = 0; k < 8; k++) { const t = k / 8, u = t * t * (3 - 2 * t), c = t * (1 - t) ** 2 * l, d = t * t * (t - 1) * l, x = a[0] + (b[0] - a[0]) * u - ny[i] * c - ny[j] * d, y = a[1] + (b[1] - a[1]) * u + nx[i] * c + nx[j] * d; polar.push([(Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI), Math.hypot(x, y)]); }
  }
  polar.sort((a, b) => a[0] - b[0]); let k = 0;
  return Array.from({ length: T }, (_, i) => { const f = (i / T) * 2 * Math.PI; while (k < polar.length && polar[k][0] < f) k++; const a = polar.at(k - 1), b = polar[k % polar.length], g = (b[0] - a[0] + 2 * Math.PI) % (2 * Math.PI), e = (f - a[0] + 2 * Math.PI) % (2 * Math.PI); return lerp(a[1], b[1], g ? clamp(e / g) : 0); });
}
/** Even, slow curve through values given round a circle: only the first waves are kept. */
export function waves(list, order) {
  const n = list.length, co = range(order).map((_, k) => [Math.cos, Math.sin].map((g) => (k ? 2 : 1) / n * list.reduce((s, v, i) => s + v * g((k * i * 2 * Math.PI) / n), 0)));
  return list.map((_, i) => co.reduce((s, [a, b], k) => s + a * Math.cos((k * i * 2 * Math.PI) / n) + b * Math.sin((k * i * 2 * Math.PI) / n), 0));
}
export const hash = (a, b = 0) => { const v = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return v - Math.floor(v); };
/**
 * The packer thins triangles by a limit for all gloss parts, and on the black lamp pieces that shows as kinks in the reflections.
 * It keeps a second pair of values as well, if a piece has one, so these pieces carry their normals once more as uv. No picture uses them.
 */
const CRISP = /^(paint_black|lamp_head_(black|disc|barrel|chrome|stud)|lamp_tail_(black|ring)|lens_(head|tail|eye))$/;
/** Broad black and clear faces: their even net must stay as built, or long thin triangles kink the light lines. A value that jumps from point to point keeps the packer off. */
const WHOLE = { lamp_front: /^(paint_black|lamp_head_disc|lens_head)$/ };
/** Place of the soft colour picture bowl_sheen.png on the headlamp bowl, the same on both lamps. */
const SHEEN = 'lamp_head_inner';
async function keepShine(file) {
  const whole = WHOLE[path.basename(file).slice(0, -6)];
  const io = new NodeIO(), doc = await io.read(file), buffer = doc.getRoot().listBuffers()[0];
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const name = prim.getMaterial()?.getName() ?? '', keep = whole?.test(name);
    if (!CRISP.test(name) && !keep && name !== SHEEN) continue;
    const n = prim.getAttribute('NORMAL'), at = prim.getAttribute('POSITION'), uv = new Float32Array(n.getCount() * 2), e = [0, 0, 0];
    for (let i = 0; i < n.getCount(); i++) {
      if (name === SHEEN) { at.getElement(i, e); uv[i * 2] = (Math.abs(e[0]) - 0.527) / 0.22; uv[i * 2 + 1] = (0.81 - e[1]) / 0.26; }
      else if (keep) { at.getElement(i, e); const h = hash(Math.abs(e[0]) * 1e4, e[1] * 1e4 + e[2] * 3e3); uv[i * 2] = Math.round(h * 7) * 3; uv[i * 2 + 1] = Math.round(((h * 13) % 1) * 7) * 3; }
      else { n.getElement(i, e); uv[i * 2] = e[0] * 18; uv[i * 2 + 1] = e[1] * 18; }
    }
    prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buffer));
  }
  await io.write(file, doc);
}
/** Writes NAME_l and NAME_r. build(side) makes a left lamp, side -1 for the one that is mirrored: letters and colours can differ. */
export async function writePair(name, build) {
  const n = await writeGlb(path.join(OUT, name + '_l.glb'), name + '_l', build(1), LOOKS); await writeGlb(path.join(OUT, name + '_r.glb'), name + '_r', mirrored(build(-1)), LOOKS);
  for (const side of ['_l', '_r']) await keepShine(path.join(OUT, name + side + '.glb'));
  console.log(name.padEnd(12), n, 'triangles');
}
export async function writeOne(name, mesh) { console.log(name.padEnd(12), await writeGlb(path.join(OUT, name + '.glb'), name, mesh, LOOKS), 'triangles'); }
