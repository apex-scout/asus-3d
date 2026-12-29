// Small building blocks for the lamps and the rear wing, on top of ../../lib/surface.mjs. Millimetres, car frame.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { add, cross, dot, mirrored, sub, unit, writeGlb } from '../../lib/surface.mjs';

export const OUT = process.env.TAIL_OUT ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/parts/body');
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const smooth = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };
/** Smooth maximum, k is the size of the rounding. */
export const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + (h * h * k) / 4; };
export const smin = (a, b, k) => -smax(-a, -b, k);
export const range = (n, from = 0, to = 1) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

/** Colours for other programs. The viewer owns the real ones. */
export const LOOKS = {
  lens_clear: ['#f4f8fa', 0, 0.02, 0.12], lens_red: ['#c01018', 0, 0.08, 0.72], lens_smoke: ['#3a3033', 0, 0.04, 0.42], reflex_red: ['#a50d14', 0, 0.22], amber: ['#c8611a', 0, 0.12, 0.8],
  reflector: ['#dfe2e4', 1, 0.14], bezel: ['#101113', 0, 0.22], satin: ['#55585c', 0.8, 0.35], paint_black: ['#08090a', 0, 0.25],
};

/**
 * Rows of points joined into a skin with smooth normals. closed: each row is a ring. away: the faces look away from the middle of
 * their row (tubes, rims). Otherwise face says which way they look. hard: rows that start a new smooth group (index list).
 */
export function shell(mesh, material, rows, { closed = false, face = null, away = false, flip = false, hard = [] } = {}) {
  const cuts = [0, ...hard, rows.length - 1];
  if (hard.length) {
    const sign = orient(rows, closed, face, away) * (flip ? -1 : 1);
    for (let i = 1; i < cuts.length; i++) if (cuts[i] > cuts[i - 1]) lay(mesh, material, rows.slice(cuts[i - 1], cuts[i] + 1), closed, sign);
  } else lay(mesh, material, rows, closed, orient(rows, closed, face, away) * (flip ? -1 : 1));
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
function lay(mesh, material, rows, closed, sign) {
  const N = raw(rows, closed);
  mesh.grid(material, rows.map((row, i) => row.map((p, j) => ({ p, n: unit(N[i][j].map((v) => v * sign)) }))), closed);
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
/** Writes NAME_l and the mirrored NAME_r. */
export async function writePair(name, mesh) {
  const n = await writeGlb(path.join(OUT, name + '_l.glb'), name + '_l', mesh, LOOKS); await writeGlb(path.join(OUT, name + '_r.glb'), name + '_r', mirrored(mesh), LOOKS);
  console.log(name.padEnd(12), n, 'triangles');
}
export async function writeOne(name, mesh) { console.log(name.padEnd(12), await writeGlb(path.join(OUT, name + '.glb'), name, mesh, LOOKS), 'triangles'); }
