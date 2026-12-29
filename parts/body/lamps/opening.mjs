// The hole of a lamp, as rows that follow the skin of the panel round it.
import { add, cross, dot, sub, unit } from '../../lib/surface.mjs';
import { info, seam } from '../seams.mjs';
import { skin } from '../skin.mjs';
import { axes, resample } from './kit.mjs';

/** Mean plane of a ring, looking the way of out. */
function plane(loop, out) {
  const c = [0, 1, 2].map((k) => loop.reduce((s, p) => s + p[k], 0) / loop.length); let n = [0, 0, 0];
  loop.forEach((p, i) => { n = add(n, cross(sub(p, c), sub(loop[(i + 1) % loop.length], c))); }); n = unit(n); return { c, n: dot(n, out) < 0 ? n.map((v) => -v) : n };
}
/** Convex, smooth curve that stays at least by mm outside the points. */
function tidy(points, by) {
  const s = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const chain = (list) => { const h = []; for (const p of list) { while (h.length > 1 && turn(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, hull = [...chain(s), ...chain(s.slice().reverse())];
  let q = resample(hull, 720); const w = Array.from({ length: 49 }, (_, i) => Math.exp(-(((i - 24) / 8.5) ** 2))), sum = w.reduce((a, b) => a + b, 0), n = q.length;
  q = q.map((_, i) => [0, 1].map((k) => w.reduce((t, v, j) => t + v * q[(i + j - 24 + n) % n][k], 0) / sum));
  const out = q.map((p, i) => { const a = q[(i + n - 1) % n], b = q[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  // Push out where the smoothing cut a corner.
  let push = q.map((p, i) => Math.max(0, ...points.map((v) => (Math.abs(-(v[0] - p[0]) * out[i][1] + (v[1] - p[1]) * out[i][0]) < 3 ? (v[0] - p[0]) * out[i][0] + (v[1] - p[1]) * out[i][1] : 0))));
  for (let r = 0; r < 3; r++) push = push.map((_, i) => Math.max(...Array.from({ length: 21 }, (_, j) => push[(i + j - 10 + n) % n]))).map((_, i, m) => Array.from({ length: 21 }, (_, j) => m[(i + j - 10 + n) % n]).reduce((a, b) => a + b, 0) / 21);
  return q.map((p, i) => [p[0] + out[i][0] * (push[i] + by), p[1] + out[i][1] * (push[i] + by)]);
}
/**
 * cover: mm the lamp sits over the panel. Then its outline is a clean convex curve round the line, for a surround that lies on the paint.
 * extra: points in the lamp plane the surround has to reach as well, where the real one is squarer than the line.
 * line: name of the shared line. skinName: the surface to follow. count: points round it. smoothing: order of the clean outline used inside.
 * Gives { F, row(inset, h), clean(k), over(x, y, h), radius }. F is the lamp's own frame: x outboard (left lamp), y up, h outwards.
 */
export function opening(line, skinName, { count = 240, order = 7, cover = 0, extra = [] } = {}) {
  const S = skin(skinName), raw = seam(line), { c, n } = plane(raw, S.at(...S.foot(raw[0])).n), F = axes(c, n);
  const flat = (p) => { const d = sub(p, c); return [dot(d, F.X), dot(d, F.Y)]; }, loop2 = cover ? tidy([...resample(raw, 360).map(flat), ...extra], cover) : resample(raw, 720).map(flat);
  // Radius over angle as a Fourier series: no noise in the inner outlines. The outer edge keeps the shared line itself.
  const m = 2 * order + 1, row = (f) => [1, ...Array.from({ length: order }, (_, k) => [Math.cos((k + 1) * f), Math.sin((k + 1) * f)]).flat()], M = Array.from({ length: m }, () => Array(m + 1).fill(0));
  const polar = loop2.map(([x, y]) => [Math.atan2(y, x), Math.hypot(x, y)]);
  for (const [f, r] of polar) { const v = row(f); for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) M[i][j] += v[i] * v[j]; M[i][m] += v[i] * r; } }
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (j !== i) { const k = M[j][i] / M[i][i]; for (let q = i; q <= m; q++) M[j][q] -= k * M[i][q]; }
  const co = M.map((r, i) => r[m] / r[i]), radius = (f) => row(f).reduce((s, v, i) => s + v * co[i], 0);
  const sorted = polar.slice().sort((a, b) => a[0] - b[0]), traced = (f) => { let a = f; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; let k = sorted.findIndex((q) => q[0] >= a); const p = sorted.at(k - 1), q = k < 0 ? sorted[0] : sorted[k]; let d = q[0] - p[0], e = a - p[0]; if (d <= 0) d += 2 * Math.PI; if (e < 0) e += 2 * Math.PI; return p[1] + ((q[1] - p[1]) * e) / (d || 1); };
  // The traced line trembles a little from point to point. A lip along it would show that in its shine, so it is evened out over 4 degrees.
  const line720 = Array.from({ length: 720 }, (_, i) => traced((i / 720) * 2 * Math.PI)), soft = line720.map((_, i) => { let s = 0, w = 0; for (let k = -12; k <= 12; k++) { const g = Math.exp(-((k / 5) ** 2)); s += g * line720[(i + k + 720) % 720]; w += g; } return s / w; });
  const exact = (f) => { const a = ((((f / (2 * Math.PI)) % 1) + 1) % 1) * 720, i = Math.floor(a); return soft[i % 720] + (soft[(i + 1) % 720] - soft[i % 720]) * (a - i); };
  let worst = 0; for (const [f, r] of polar) worst = Math.max(worst, Math.abs(r - radius(f)));
  const angles = Array.from({ length: count }, (_, i) => (i / count) * 2 * Math.PI);
  /** Outline moved in by d mm (number or function of the angle), as [x, y] in the lamp plane. */
  const edge = (f, d = 0) => { const R = (g) => radius(g), at = (g) => [R(g) * Math.cos(g), R(g) * Math.sin(g)], p = at(f), a = at(f - 0.01), b = at(f + 0.01), l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = typeof d === 'function' ? d(f) : d; return [p[0] - ((b[1] - a[1]) / l) * k, p[1] + ((b[0] - a[0]) / l) * k]; };
  const cache = new Map();
  /** Point of the panel's surface above (x, y) of the lamp plane, h mm out of it. */
  const over = (x, y, h = 0) => { const k = x.toFixed(3) + ',' + y.toFixed(3); let s = cache.get(k); if (!s) cache.set(k, (s = S.at(...S.shoot(F.at(x, y, 0), F.Z)))); return add(s.p, s.n, h); };
  const half = info(line).gap / 2;
  /** Closed row inset mm inside the shared line. Near the edge it follows the line itself, 12 mm further in the clean outline. */
  const ring = (inset, h, list = angles) => list.map((f) => { const d = typeof inset === 'function' ? inset(f) : inset, w = Math.max(0, 1 - d / 12), q = edge(f, d), fix = (exact(f) - radius(f)) * w; return over(q[0] + fix * Math.cos(f), q[1] + fix * Math.sin(f), typeof h === 'function' ? h(f) : h); });
  return { S, F, line: raw, outline: loop2, radius, edge, over, ring, angles, half, worst };
}
