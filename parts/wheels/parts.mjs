// Small shapes for hub, spring, strut and arms: bars, turned shapes, tubes, coils. All return { pos, nor, index }.
import { append, clamp, empty, filleted, lathe, mesh, outlineProfile, simplify } from '../corner/wheel_kit.mjs';
export const add = (a, b, s = 1) => a.map((v, i) => v + b[i] * s), sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
/** Two directions square to n. */
export function across(n) { const u = unit(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); return [u, cross(n, u)]; }
/** Moves a part made round the z axis to stand at 'at' and point along n. */
export function stand(m, at, n) {
  const w = unit(n), [u, v] = across(w), to = (a, o) => { const r = []; for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) r.push(a[i] * u[k] + a[i + 1] * v[k] + a[i + 2] * w[k] + o[k]); return r; };
  return { pos: to(m.pos, at), nor: to(m.nor, [0, 0, 0]), index: m.index };
}
/** Turned shape: [radius, height, fillet] from one end to the other, outside on the right hand going up. */
export const turnedShape = (points, sides = 48, step = 12) => lathe(outlineProfile(filleted(points, step), -1), sides);
export const post = (at, n, points, sides, step) => stand(turnedShape(points, sides, step), at, n);
/** Smooth path through points. */
export function path(points, steps = 12) {
  const o = [], at = (i) => points[clamp(i, 0, points.length - 1)];
  for (let i = 0; i < points.length - 1; i++) for (let s = 0; s < steps; s++) { const q = s / steps, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; o.push(b.map((_, k) => b[k] + 0.5 * q * (c[k] - a[k] + q * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + q * (3 * (b[k] - c[k]) + d[k] - a[k]))))); }
  o.push(points.at(-1)); return o;
}
/** Tube along a path with round closed ends. radius may be a function of 0..1. */
export function tube(points, radius, ring = 18) {
  const m = empty(), n = points.length - 1, R = typeof radius === 'function' ? radius : () => radius, dirs = points.map((p, i) => unit(sub(points[Math.min(i + 1, n)], points[Math.max(i - 1, 0)])));
  let side = across(dirs[0])[0]; const rows = [];
  points.forEach((p, i) => { const d = dirs[i]; side = unit(add(side, d, -dot(side, d))); rows.push([p, side, cross(d, side), R(i / n), 0, d]); });
  const cap = (row, s) => [0.35, 0.7, 0.92, 0.999].map((f) => [add(row[0], row[5], s * row[3] * f * 0.6), row[1], row[2], row[3] * Math.sqrt(1 - f * f), s * f, row[5]]);
  const all = [...cap(rows[0], -1).reverse(), ...rows, ...cap(rows[n], 1)];
  for (const [p, u, v, r, tilt, d] of all) for (let j = 0; j <= ring; j++) { const a = (j / ring) * 2 * Math.PI, o = add(u.map((x) => x * Math.cos(a)), v, Math.sin(a)), k = Math.sqrt(1 - tilt * tilt); m.pos.push(...add(p, o, r)); m.nor.push(...add(o.map((x) => x * k), d, tilt)); }
  for (let i = 0; i < all.length - 1; i++) for (let j = 0; j < ring; j++) { const a = i * (ring + 1) + j, b = a + ring + 1; m.index.push(a, b, a + 1, b, b + 1, a + 1); }
  return m;
}
export const bar = (a, b, ra, rb = ra, ring) => tube([0, 0.25, 0.5, 0.75, 1].map((f) => a.map((v, k) => v + (b[k] - v) * f)), (f) => ra + (rb - ra) * f, ring);
/** Hexagon head or nut: w across flats, h high, standing on z = 0. */
export function hexagon(w, h) {
  const m = empty(), R = w / Math.sqrt(3), p = (i, r) => [r * Math.cos((i * Math.PI) / 3), r * Math.sin((i * Math.PI) / 3)], c = 0.12 * w;
  const face = (pts, n) => { const z = m.pos.length / 3; for (const q of pts) { m.pos.push(...q); m.nor.push(...n); } for (let i = 1; i < pts.length - 1; i++) m.index.push(z, z + i, z + i + 1); };
  for (let i = 0; i < 6; i++) { const [a, b] = [p(i, R), p(i + 1, R)], [e, f] = [p(i, R - c), p(i + 1, R - c)], q = ((i + 0.5) * Math.PI) / 3, C = Math.cos(q), S = Math.sin(q); face([[...a, 0], [...b, 0], [...b, h - c * 0.5], [...a, h - c * 0.5]], [C, S, 0]); face([[...a, h - c * 0.5], [...b, h - c * 0.5], [...f, h], [...e, h]], unit([C, S, 1.7])); }
  face(Array.from({ length: 6 }, (_, i) => [...p(i, R - c), h]), [0, 0, 1]); return m;
}
/** Meshes a distance function in a box. */
export function solid(sdf, box, h, { angle = 8, error = 0.1, shortest = 1, passes = 5, flats = false, ...o } = {}) {
  const [x0, x1, y0, y1, z0, z1] = box, n = [Math.round((x1 - x0) / h), Math.round((y1 - y0) / h), Math.round((z1 - z0) / h)];
  return simplify(mesh({ sdf, size: n, cull: 1.6, map: (i, j, k) => [x0 + ((x1 - x0) * i) / n[0], y0 + ((y1 - y0) * j) / n[1], z0 + ((z1 - z0) * k) / n[2]] }), { sdf, error, angle, shortest, passes, flats, ...o });
}
export const join = (...list) => list.reduce((a, b) => append(a, b), empty());
