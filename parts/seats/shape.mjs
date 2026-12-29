// Recaro Pole Position: the smooth body of the seat, as one spline surface P(t, v).
// Millimetres. x is measured from the middle of the seat, y and z are the car's own (ground, axle middle), so no seat has to be tilted later.
// The stations were read off our own photos of 24 December 2026: 14 cabin photos solved together, then tied to the joined scan by the
// stickers and tape on the rear side (2.5 px rms, about 3 mm). The unseen back follows Recaro's stated 880 mm height and what the car photos show.
// t runs along the seat: front lip, cushion, hip, back, head. v runs across half a section: 0 middle of the front, 2 pad edge, 4 rim, 9 middle of the back.

const mix = (a, b, f) => a + (b - a) * f, mix2 = (a, b, f) => [mix(a[0], b[0], f), mix(a[1], b[1], f)];
const unit2 = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l]; };

// The first three stations carry the loose thigh pad (seat.mjs): there the middle is the hollow under the pad, and only the side roll shows.
// B front middle, h rise at the pad edge, xb pad half width, R rim crest, xr its half width, xo outside half width, K back middle, xs back corner. Pairs are [z, y].
const S = [
  { B: [146, 410], h: 2, xb: 188, R: [146, 458], xr: 233, xo: 256, K: [146, 382], xs: 204, f3: 0.5 },
  { B: [90, 414], h: 5, xb: 185, R: [88, 483], xr: 242, xo: 268, K: [92, 364], xs: 198, f3: 0.45 },
  { B: [20, 416], h: 11, xb: 176, R: [14, 491], xr: 248, xo: 279, K: [22, 332], xs: 190, f3: 0.42 },
  { B: [-60, 389], h: 15, xb: 157, R: [-58, 491], xr: 249, xo: 283, K: [-62, 298], xs: 184, f3: 0.4 },
  { B: [-140, 350], h: 21, xb: 147, R: [-132, 489], xr: 248, xo: 281, K: [-155, 264], xs: 178, f3: 0.38 },
  { B: [-215, 325], h: 26, xb: 140, R: [-198, 497], xr: 244, xo: 274, K: [-262, 238], xs: 172, f3: 0.36 },
  { B: [-283, 356], h: 28, xb: 136, R: [-248, 520], xr: 239, xo: 263, K: [-378, 268], xs: 166, f3: 0.35 },
  { B: [-340, 428], h: 28, xb: 133, R: [-291, 552], xr: 230, xo: 250, K: [-447, 385], xs: 162, f3: 0.33 },
  { B: [-392, 520], h: 26, xb: 131, R: [-331, 598], xr: 214, xo: 234, K: [-505, 500], xs: 158, f3: 0.3 },
  { B: [-437, 610], h: 28, xb: 130, R: [-359, 656], xr: 208, xo: 234, K: [-552, 608], xs: 160, f3: 0.32 },
  { B: [-474, 690], h: 30, xb: 131, R: [-373, 715], xr: 218, xo: 251, K: [-572, 698], xs: 168, f3: 0.4 },
  { B: [-491, 768], h: 30, xb: 140, R: [-371, 775], xr: 240, xo: 275, K: [-580, 782], xs: 180, f3: 0.46 },
  { B: [-500, 838], h: 23, xb: 156, R: [-386, 836], xr: 249, xo: 268, K: [-588, 852], xs: 180, f3: 0.5 },
  { B: [-505, 888], h: 14, xb: 165, R: [-434, 884], xr: 206, xo: 216, K: [-588, 898], xs: 162, f3: 0.5 },
  { B: [-508, 925], h: 8, xb: 144, R: [-481, 920], xr: 166, xo: 180, K: [-586, 930], xs: 154, f3: 0.5 },
  { B: [-512, 965], h: 6, xb: 128, R: [-497, 961], xr: 144, xo: 165, K: [-591, 967], xs: 140, f3: 0.5 },
  { B: [-518, 1010], h: 5, xb: 113, R: [-506, 1007], xr: 128, xo: 148, K: [-599, 1010], xs: 126, f3: 0.5 },
  { B: [-523, 1036], h: 4, xb: 104, R: [-512, 1034], xr: 118, xo: 135, K: [-605, 1036], xs: 118, f3: 0.5 },
];

/** Half outline of the headrest: flat front, one round roll into the side, softer at the back. Shares of the half width and of the depth. */
const HEAD = { x: [0, 0.5, 0.79, 0.91, 0.985, 1, 0.94, 0.8, 0.46, 0], h: [1, 0.985, 0.92, 0.78, 0.46, 0, -0.52, -0.88, -1, -1] };
const section = (s, i) => {
  if (i > 13) return HEAD.x.map((f, j) => [f * s.xo, ...mix2(s.B, s.K, (1 - HEAD.h[j]) / 2)]);
  const a = S[Math.max(0, i - 1)].B, b = S[Math.min(S.length - 1, i + 1)].B, along = unit2([b[0] - a[0], b[1] - a[1]]), F = [-along[1], along[0]].map((v) => -v);
  const up = F[0] * (s.B[0] - s.K[0]) + F[1] * (s.B[1] - s.K[1]) < 0 ? F.map((v) => -v) : F, rise = Math.hypot(s.R[0] - s.B[0], s.R[1] - s.B[1]);
  const G = unit2(mix2(up, unit2([s.R[0] - s.B[0], s.R[1] - s.B[1]]), Math.min(1, rise / 60))), fat = i < 3 ? 1 : i === 3 ? 0.6 : i === 4 ? 0.25 : 0, back = (rise > 45 ? 27 : 21) * (1 - fat) + 32 * fat;
  const p2 = [s.B[0] + up[0] * s.h, s.B[1] + up[1] * s.h], p3 = mix2(p2, s.R, 0.52), p5 = [s.R[0] - G[0] * back, s.R[1] - G[1] * back], p7 = mix2(s.K, s.B, 0.2), p6 = mix2(mix2(p5, p7, 0.42), [s.R[0] - G[0] * 56, s.R[1] - G[1] * 56], fat);
  return [[0, ...s.B], [s.xb * 0.55, s.B[0] + up[0] * s.h * 0.26, s.B[1] + up[1] * s.h * 0.26], [s.xb, ...p2], [mix(s.xb, s.xr, s.f3), ...p3], [s.xr, ...s.R], [s.xo, ...p5], [mix(mix(s.xo, s.xs, rise > 45 ? 0.62 : 0.12), s.xo - 16, fat), ...p6], [s.xs, ...p7], [s.xs * 0.6, ...mix2(s.K, s.B, 0.03)], [0, ...s.K]];
};
// Rounded ends: the section shrinks to a line like the edge of a pillow, front and back meet there with one normal.
const pillow = (ang, { c, e, f, half, line, reach, bow, taper = 0 }) => {
  const s = Math.sin(ang), k = Math.cos(ang), ends = [0, 0.5, 0.84, 0.94, 0.99, 1, 0.975, 0.87, 0.48, 0], xs = ends.map((v, j) => mix(v, HEAD.x[j], k)), hs = HEAD.h;
  const w = line + reach * k - taper * bow.depth * s;
  return xs.map((q, j) => { const x = q * w, h = hs[j] * k * half , d = s * bow.depth - bow.back * (x / (line + reach)) ** 4; return [x, c[0] + e[0] * d + f[0] * h, c[1] + e[1] * d + f[1] * h]; });
};
/** Blunt front end: the first section shrinks onto its own middle line while it moves forward and dips, so the side roll keeps its shape to the end. */
const blunt = (ang) => { const p = section(S[0], 0), s = Math.sin(ang); return p.map(([x, z, y], j) => { const k = Math.cos(ang) ** 0.86, q = p[9 - j], m = [(x + q[0]) / 2, (z + q[1]) / 2, (y + q[2]) / 2], side = clampUnit((Math.min(x, q[0]) - 120) / 90); return [m[0] + (x - m[0]) * k - 27 * (1 - k) * side, m[1] + (z - m[1]) * k + (36 + 13 * side) * s, m[2] + (y - m[2]) * k - (8 + 8 * side) * s]; }); };
const clampUnit = (v) => Math.max(0, Math.min(1, v));
const top = { c: [-568, 1060], e: [0, 1], f: [1, 0], half: 41, line: 60, reach: 64, taper: 0.4, bow: { depth: 62, back: 12 } };
const D = Math.PI / 180;
const flip = (s) => s.slice().reverse();
const front = [90, 72, 54, 36, 18].map((a) => blunt(a * D)), head = [18, 42, 66, 90].map((a) => pillow(a * D, top));
const rows = [flip(front[2]), flip(front[1]), ...front, ...S.map(section), ...head, flip(head[2]), flip(head[1])];
const GHOST = 2;

/** Second derivatives of the natural cubic spline through y at knots t. */
function bend(t, y) {
  const n = t.length, m = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) { const h0 = t[i] - t[i - 1], h1 = t[i + 1] - t[i], k = 2 * (h0 + h1) - h0 * c[i - 1]; c[i] = h1 / k; d[i] = (6 * ((y[i + 1] - y[i]) / h1 - (y[i] - y[i - 1]) / h0) - h0 * d[i - 1]) / k; }
  for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  return m;
}
const value = (t, y, m, i, x) => { const h = t[i + 1] - t[i], A = (t[i + 1] - x) / h, B = 1 - A; return A * y[i] + B * y[i + 1] + (((A ** 3 - A) * m[i] + (B ** 3 - B) * m[i + 1]) * h * h) / 6; };
const find = (t, x) => { let i = 0; while (i < t.length - 2 && x > t[i + 1]) i++; return i; };

const T = [0];
for (let i = 1; i < rows.length; i++) T.push(T[i - 1] + rows[i].reduce((s, p, j) => s + Math.hypot(...p.map((v, k) => v - rows[i - 1][j][k])), 0) / 10);
const along = Array.from({ length: 10 }, (_, j) => [0, 1, 2].map((k) => { const y = rows.map((r) => r[j][k]); return { y, m: bend(T, y) }; }));
export const T0 = T[GHOST], T1 = T.at(-1 - GHOST);
/** t of a station by its index in the table, fractions allowed. */
export const station = (i) => { const a = GHOST + front.length + i, k = Math.floor(a); return mix(T[k], T[Math.min(k + 1, T.length - 1)], a - k); };

const cache = new Map();
function across(t) {
  let c = cache.get(t); if (c) return c;
  const i = find(T, t), pts = along.map((q) => q.map(({ y, m }) => value(T, y, m, i, t)));
  // The other half is the mirror image: mirrored neighbours on both sides keep the middle perfectly smooth.
  const full = [...pts.slice(1, 4).reverse().map(([x, z, y]) => [-x, z, y]), ...pts, ...pts.slice(6, 9).reverse().map(([x, z, y]) => [-x, z, y])], V = [0];
  for (let k = 1; k < full.length; k++) V.push(V[k - 1] + Math.max(0.6, Math.sqrt(Math.hypot(...full[k].map((v, a) => v - full[k - 1][a])))));
  c = { full, V, m: [0, 1, 2].map((k) => bend(V, full.map((p) => p[k]))) };
  if (cache.size > 6000) cache.clear(); cache.set(t, c); return c;
}
/** Smooth body, no seams. v from 0 to 9, negative v is the other half. Returns [x, y, z]. */
export function base(t, v) {
  const side = v < 0 ? -1 : 1, a = Math.min(9, Math.abs(v)), { full, V, m } = across(t), i = Math.min(3 + Math.floor(a), 11), x = V[i] + (V[i + 1] - V[i]) * (a - (i - 3)), p = [0, 1, 2].map((k) => value(V, full.map((q) => q[k]), m[k], i, x));
  return [side * p[0], p[2], p[1]];
}
