// One Recaro Pole Position with its side mounts. Millimetres, x from the middle of the seat, y and z of the car.
import { T0, T1, base, station } from './shape.mjs';
import { Model, add, arc, clamp, cross, dot, mix, plate, raised, recaro, rounded, sub, text, tube, turned, unit } from './kit.mjs';

const smooth = (a, b, x) => { const f = clamp((x - a) / (b - a), 0, 1); return f * f * (3 - 2 * f); };
const DEG = Math.PI / 180;

// ---------- Lines on the body: [t, v] ----------
const line = (pts, step = 0.04) => { const out = []; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]) / 6, Math.abs(b[1] - a[1]) / step))); for (let k = i > 1 ? 1 : 0; k <= n; k++) out.push(mix(a, b, k / n)); } return out; };
const bow = (t, sag, v = 2) => Array.from({ length: 41 }, (_, i) => { const q = -v + (2 * v * i) / 40; return [t + sag * (1 - (q / v) ** 2), q]; });
const both = (pts) => [pts, pts.map(([t, v]) => [t, -v])];
/** Even curve through points: no kinks, no flat spots. */
const flow = (pts, n = 24) => { const at = (i) => pts[clamp(i, 0, pts.length - 1)], len = (a, b) => Math.hypot(b[0] - a[0], (b[1] - a[1]) * 26) || 1, out = []; for (let i = 0; i < pts.length - 1; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], l = [len(a, b), len(b, c), len(c, d)], tan = (p, q, r, u, v) => q.map((x, k) => ((x - p[k]) / u * v + (r[k] - x) / v * u) / (u + v) * l[1]), m0 = i ? tan(a, b, c, l[0], l[1]) : sub2(c, b), m1 = i < pts.length - 2 ? tan(b, c, d, l[1], l[2]) : sub2(c, b); for (let k = 0; k < n; k++) { const f = k / n, g = 1 - f; out.push(b.map((x, q) => x * (1 + 2 * f) * g * g + m0[q] * f * g * g + c[q] * f * f * (3 - 2 * f) - m1[q] * f * f * g)); } } return [...out, pts.at(-1)]; };
const sub2 = (a, b) => a.map((v, i) => v - b[i]);
// The cross seam between the two seat cushions lies 5 mm behind the axle middle: the photos agree on it.
const SPLIT = station(2.31), padTop = station(9.82);
const rimLine = flow([[T0 + 9, 5.3], [T0 + 17, 4.92], [T0 + 30, 4.76], [station(0) + 6, 4.72], [station(1), 4.72], [station(2), 4.77], [station(3.5), 4.88], [station(5), 5.02], [station(7), 5.14], [station(9), 5.2], [station(11.5), 5.08], [station(12.5), 4.8], [station(13.4), 4.4], [station(14.3), 4.05], [station(15.4), 3.95], [station(16.5), 3.97], [T1 - 106, 4.2], [T1 - 88, 4.7], [T1 - 77, 5.4], [T1 - 72, 6.3], [T1 - 70, 7.5], [T1 - 70, 9]]);
// Read off the photos: from the back pad up beside the belt slot, over the top of the wing to the rim, in one sweep.
const wingArc = flow([[padTop, 2], [station(10.8), 2.05], [station(11.6), 2.16], [station(12.25), 2.33], [station(12.88), 2.72], [station(13.28), 3.36], [station(13.46), 4.35]]);
const PAD = [...both(line([[SPLIT, 2], [padTop, 2]])), bow(padTop, 3), bow(station(7.56), -6), bow(station(5.45), 0), bow(SPLIT, 0)];
const SKIN = [...both(rimLine), ...both(line(wingArc))];
// Where the cover ends on the shell: under the rim at the sides, in an arch below the headrest at the back.
const coverEnd = (() => { const p = []; for (let i = 0; i <= 60; i++) p.push([station(-0.6 + (10.2 * i) / 60), 5.98]); for (let i = 1; i <= 40; i++) { const f = i / 40; p.push([station(9.6) + (station(13.55) - station(9.6)) * Math.sin(f * 90 * DEG), 5.98 + 3.02 * (1 - Math.cos(f * 90 * DEG))]); } return p; })();
const underEnd = [[station(-0.6), 5.98], [station(-0.75), 7], [station(-0.8), 9]];
const EDGE = [...both(line(coverEnd)), ...both(line(underEnd))];
const covered = (t, v) => { const a = Math.abs(v); if (a < 5.98) return true; if (t < station(-0.75)) return true; const f = clamp((a - 5.98) / 3.02, 0, 1); return t > station(9.6) + (station(13.55) - station(9.6)) * Math.sin(Math.acos(1 - f)); };
const padded = (t, v) => Math.abs(v) < 2 && t > SPLIT && t < padTop + 3 * (1 - (v / 2) ** 2);

/** Nearest distance from a point to a family of lines, looked up in a grid of 30 mm boxes. */
function near(lines, reach) {
  const G = 30, bins = new Map(), key = (a, b, c) => (a + 100) * 65536 + (b + 100) * 256 + c + 100;
  for (const l of lines) { const p = l.map(([t, v]) => base(t, v)); for (let i = 1; i < p.length; i++) { const lo = [0, 1, 2].map((k) => Math.floor((Math.min(p[i - 1][k], p[i][k]) - reach) / G)), hi = [0, 1, 2].map((k) => Math.floor((Math.max(p[i - 1][k], p[i][k]) + reach) / G)); for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) { const k = key(a, b, c); if (!bins.has(k)) bins.set(k, []); bins.get(k).push([p[i - 1], p[i]]); } } }
  return (p) => { let best = reach * reach; for (const [a, b] of bins.get(key(...p.map((v) => Math.floor(v / G)))) ?? []) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], f = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1), d = (p[0] - a[0] - dx * f) ** 2 + (p[1] - a[1] - dy * f) ** 2 + (p[2] - a[2] - dz * f) ** 2; if (d < best) best = d; } return Math.sqrt(best); };
}
const toPad = near(PAD, 34), toSkin = near(SKIN, 28), toEdge = near(EDGE, 28);

// ---------- Belt openings ----------
// Each one is a slot seen along an axis: c middle, u long direction, w short direction.
const slot = (c, axis, long, length, width, on) => { const a = unit(axis), u = unit(sub(long, a.map((v) => v * dot(long, a)))), w = cross(a, u); return { c, a, u, w, length, width, on, roll: Math.min(9, width / 3.5), d: (p) => { const q = sub(p, c), x = Math.max(0, Math.abs(dot(q, u)) - (length - width) / 2), y = dot(q, w); return Math.hypot(x, y) - width / 2; } }; };
export const SLOTS = {
  shoulder: [1, -1].map((s) => slot([s * 104, 874, -500], [0, 0.12, 1], [-s, 0.36, 0], 92, 34, (t, v) => t > station(11.5) && v * s > 0)),
  lap: [1, -1].map((s) => slot([s * 215, 424, -158], [1, 0, 0], [0, -0.3, 1], 104, 46, (t, v) => t > station(1.5) && t < station(8) && v * s > 2.05)),
  crotch: [slot([0, 417, -13], [0, 0.88, 0.47], [1, 0, 0], 68, 13, (t, v) => Math.abs(v) < 2 && t < station(5))],
};
const HOLES = [...SLOTS.shoulder, ...SLOTS.lap, ...SLOTS.crotch];
const toHole = (p, t, v) => { let d = 99; for (const h of HOLES) if (h.on(t, v)) { const q = h.d(p); if (q < d) { d = q; toHole.roll = h.roll; } } return d; };

/** Cover points that reach into an opening go back to its edge, so the cut is a clean line. */
const trim = (p, t, v) => { for (const h of HOLES) if (h.on(t, v)) { const d = h.d(p); if (d > 0.9 || d < -0.4 * h.width) continue; const g = [h.u, h.w].map((e) => (h.d(add(p, e, 0.05)) - h.d(add(p, e, -0.05))) / 0.1); return add(add(p, h.u, g[0] * (0.9 - d)), h.w, g[1] * (0.9 - d)); } return p; };

// ---------- Finished surface ----------
const groove = (d, w) => Math.exp(-((d / w) ** 2));
function lift(p, t, v) {
  let h = 0;
  const pad = padded(t, v), a = toPad(p); if (pad) h += 6.5 * (1 - Math.exp(-a / 9)); h -= 3.2 * groove(a, 2.6);
  const s = toSkin(p); h += 0.7 * groove(s - 6, 4) - 2 * groove(s, 1.9) * smooth(T0 + 5, T0 + 20, t);
  const cov = covered(t, v), e = toEdge(p); h += cov ? -2.6 * (1 - Math.sqrt(1 - Math.max(0, 1 - e / 4) ** 2)) : -2.6;
  const q = toHole(p, t, v), roll = Math.abs(v) > 5.5 || q > 20 ? 0 : toHole.roll; if (roll && q < roll) h -= roll * (1 - Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, q) / roll) ** 2)));
  return h * smooth(T0, T0 + 14, t); // both halves of the cover meet at the front end
}
const E = 0.35, EV = 0.006;
const bare = (t, v) => { const p = base(t, v), n = unit(cross(sub(base(t, v + EV), base(t, v - EV)), sub(base(t + E, v), base(t - E, v)))); return { p, n }; };
const wrap = (v) => (v > 9 ? v - 18 : v < -9 ? v + 18 : v);
const flipN = (() => { const { p, n } = bare(station(11), 0); return n[2] > 0 ? 1 : -1; })();
const put = (t, v) => { const { p, n } = bare(t, v); return add(p, n, flipN * lift(p, t, v)); };
export const at = (t, v) => { const p = put(t, v), n = unit(cross(sub(put(t, wrap(v + EV)), put(t, wrap(v - EV))), sub(put(t + E, v), put(t - E, v)))); return { p, n: n.map((c) => c * flipN) }; };

/** Point on the body straight in front of (x, y), looking backwards, or below (x, z), looking down. Smooth body with pads, no grooves. */
export function hit(x, other, down) {
  let best = null;
  const [i, j] = down ? [2, 1] : [1, 2];
  // Walk t for the v that gives x, then bisect on the second coordinate.
  const find = (t) => { let lo = 0, hi = 4; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (base(t, m)[0] < Math.abs(x)) lo = m; else hi = m; } return Math.sign(x || 1) * lo; };
  let lo = down ? T0 + 20 : station(4.4), hi = down ? station(6.4) : T1 - 30; const sign = down ? -1 : 1;
  for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2, p = base(m, find(m)); if ((p[i] - other) * sign < 0) lo = m; else hi = m; }
  best = [lo, find(lo)]; return { t: best[0], v: best[1], ...at(...best) };
}

/** Where each seat stands: [x, z] in mm, l is the driver (car left). Both were fitted to the photo reconstruction: the driver's to 4 mm
 *  (median), the passenger's, seen from farther away, to 5 mm. The passenger seat really is about 95 mm further forward on its runners. */
export const SEATS = { l: [330, 6], r: [-334, 100] };

export function buildSeat(model, side = 'l', { detail = 1, plates = true } = {}) {
  // ---------- Skin ----------
  const cells = [9, 8, 8, 9, 6, 12, 8, 5, 7].map((n) => Math.max(2, Math.round(n * detail))), half = [0]; cells.forEach((n, i) => { for (let k = 1; k <= n; k++) half.push(i + k / n); });
  const vs = [...half.slice(1).reverse().map((v) => -v), ...half].slice(1), W = vs.length, NT = Math.round(((T1 - T0) / 9.5) * detail), ts = Array.from({ length: NT + 1 }, (_, i) => T0 + ((T1 - T0) * i) / NT);
  vs[W - 1] = 9; vs.unshift(-9);
  // Leather grain: laid out by the real distance from the middle, so it keeps its size on the narrow headrest too.
  const arcs = new Map(), arcOf = (t, v) => { if (!arcs.has(t)) { const l = [0]; for (let i = 1; i <= 90; i++) l.push(l[i - 1] + Math.hypot(...sub(base(t, i / 10), base(t, (i - 1) / 10)))); arcs.set(t, l); } const l = arcs.get(t), a = Math.min(8.9999, Math.abs(v)) * 10, i = Math.floor(a); return Math.sign(v) * (l[i] + (l[i + 1] - l[i]) * (a - i)); };
  const materialOf = (t, v) => (padded(t, v) ? 'suede' : covered(t, v) ? 'leatherette' : 'shell'), names = { suede: 'seat_pads', leatherette: 'seat_cover', shell: 'seat_shell' };
  const N = 5, store = new Map(), cache = new Map();
  const eva = (i, j) => { const k = i * 100000 + j; let q = cache.get(k); if (!q) { const a = Math.floor(i / N), b = Math.floor(j / N), t = ts[a] + ((ts[a + 1] ?? ts[a]) - ts[a]) * ((i % N) / N), v = vs[b] + ((vs[b + 1] ?? vs[b]) - vs[b]) * ((j % N) / N); q = { ...at(clamp(t, T0 + 1e-4, T1 - 1e-4), v), t, v }; q.p = trim(q.p, t, v); cache.set(k, q); } return q; };
  const vertex = (m, i, j) => { const k = m.material + i + '_' + j; if (!store.has(k)) { const q = eva(i, j); store.set(k, model.vertex(m, q.p, q.n, [arcOf(q.t, q.v), q.t])); } return store.get(k); };
  const quad = (i, j, s) => { const a = Math.floor(i / N), b = Math.floor(j / N), t = ts[a] + (ts[a + 1] - ts[a]) * ((i % N) + s / 2) / N, v = vs[b] + (vs[b + 1] - vs[b]) * ((j % N) + s / 2) / N, p = base(t, v); if (toHole(p, t, v) < 0.7) return;
    if (s === 1) { const T = (k) => ts[a] + ((ts[a + 1] - ts[a]) * ((i % N) + k)) / N, U = (k) => vs[b] + ((vs[b + 1] - vs[b]) * ((j % N) + k)) / N, f = materialOf(T(0), U(0)); if (materialOf(T(1), U(0)) !== f || materialOf(T(0), U(1)) !== f || materialOf(T(1), U(1)) !== f) { for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) quad(i + x / 2, j + y / 2, 1 / 2); return; } }
    const mat = materialOf(t, v), m = model.part(names[mat], mat), q = [vertex(m, i, j), vertex(m, i + s, j), vertex(m, i + s, j + s), vertex(m, i, j + s)]; model.tri(m, q[0], q[1], q[2]); model.tri(m, q[0], q[2], q[3]); };
  const M = vs.length - 1, fine = new Uint8Array(NT * M);
  for (let a = 0; a < NT; a++) for (let b = 0; b < M; b++) {
    const t = (ts[a] + ts[a + 1]) / 2, v = (vs[b] + vs[b + 1]) / 2, p = base(t, v), size = Math.hypot(...sub(base(ts[a], vs[b]), base(ts[a + 1], vs[b + 1]))) / 2;
    fine[a * M + b] = +(toPad(p) < size + 7 || toSkin(p) < size + 6 || toEdge(p) < size + 3 || toHole(p, t, v) < size + 9);
  }
  for (let a = 0; a < NT; a++) for (let b = 0; b < M; b++) {
    const next = (i, j) => i >= 0 && i < NT && fine[i * M + ((j + M) % M)];
    if (!fine[a * M + b]) {
      // A plain cell next to a fine one takes over its edge points, so no slit can open between them.
      const ring = [], side = (i0, j0, di, dj, f) => { for (let k = 0; k < N; k += f ? 1 : N) ring.push([a * N + i0 * N + di * k, b * N + j0 * N + dj * k]); };
      side(0, 0, 1, 0, next(a, b - 1)); side(1, 0, 0, 1, next(a + 1, b)); side(1, 1, -1, 0, next(a, b + 1)); side(0, 1, 0, -1, next(a - 1, b));
      if (ring.length === 4) { quad(a * N, b * N, N); continue; }
      const t = (ts[a] + ts[a + 1]) / 2, v = (vs[b] + vs[b + 1]) / 2, mat = materialOf(t, v), m = model.part(names[mat], mat), q = at(t, v), c = model.vertex(m, q.p, q.n, [arcOf(t, v), t]), id = ring.map(([i, j]) => vertex(m, i, j));
      id.forEach((x, i) => model.tri(m, c, x, id[(i + 1) % id.length]));
    } else for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) quad(a * N + i, b * N + j, 1);
  }

  thigh(model, detail);

  // ---------- Belt openings: plastic sleeves, loops on the outside ----------
  const ring = (h, grow, n = 26) => rounded(h.length + 2 * grow, h.width + 2 * grow, h.width / 2 + grow - 0.01, Math.round(n / 4)).map(([x, y]) => add(add(h.c, h.u, x), h.w, y));
  const project = (q, a, s, tv) => { let best = null; for (const [t0, t1, v0, v1] of tv) { let c = [(t0 + t1) / 2, (v0 + v1) / 2], r = [(t1 - t0) / 2, (v1 - v0) / 2]; for (let pass = 0; pass < 9; pass++) { let b = null; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const t = clamp(c[0] + (r[0] * i) / 4, t0, t1), v = clamp(c[1] + (r[1] * j) / 4, v0, v1), p = base(t, v), e = sub(p, q), k = dot(e, a), d = Math.hypot(...add(e, a, -k)); if (!b || d < b.d) b = { d, t, v, p, k }; } c = [b.t, b.v]; r = r.map((x) => x * 0.42); if (!best || b.d < best.d) best = b; } } return best; };
  const plastic = model.part('seat_belt_guides', 'black_plastic');
  const sleeve = (h, inside, outside, loop, sign) => {
    const lipRows = [3.4, 2.6, 1.8, 1, 0.3, -0.2].map((g) => { const drop = h.roll * (1 - Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, g) / h.roll) ** 2))); return ring(h, g).map((q) => { const f = project(q, h.a, 1, inside); return add(q, h.a, f.k + sign * ((g > 3 ? -0.25 : 0.45) - drop - (g < 0 ? 3 : 0))); }); });
    model.skin(model.part('seat_cover', 'leatherette'), lipRows, { closed: true, outside: (p, i) => { const q = sub(h.c, p); return add(add(q, h.a, -dot(q, h.a)).map((v) => v * (0.01 + i * 0.02)), h.a, sign); }, uv: (i, j) => [j * 4, i] });
    const front = ring(h, 0.8).map((q) => project(q, h.a, 1, inside)), back = ring(h, 0.8).map((q) => project(q, h.a, 1, outside));
    const A = front.map((q, i) => add(ring(h, 0)[i], h.a, q.k - (h.roll + 1) * sign)), B = back.map((q, i) => add(ring(h, 0.8)[i], h.a, q.k - 1 * sign));
    model.skin(plastic, [0, 0.25, 0.5, 0.75, 1].map((f) => A.map((p, i) => mix(p, B[i], f))), { closed: true, outside: (p) => { const q = sub(h.c, p); return add(q, h.a, -dot(q, h.a)); } });
    // Loop: a flat rounded band that lies on the shell round the opening.
    const prof = [[0, -2], [0, 3], [1.5, 5.5], [5, 6.5], [loop - 4, 5.5], [loop - 1, 3.5], [loop, -3]];
    const rows = prof.map(([g, up]) => { const r = ring(h, g); return r.map((q) => { const f = project(q, h.a, 1, outside); return add(q, h.a, f.k - sign * up); }); });
    model.skin(plastic, rows, { closed: true, outside: (p, i) => add(sub(p, h.c).map((v) => v * (i < 2 ? -0.02 : 0.002)), h.a, -sign) });
  };
  for (const [i, h] of SLOTS.shoulder.entries()) { const s = i ? -1 : 1; sleeve(h, [[station(11.6), station(14.2), s > 0 ? 0.1 : -3, s > 0 ? 3 : -0.1]], [[station(11.6), station(14.2), s > 0 ? 6.9 : -9, s > 0 ? 9 : -6.9]], 10.5, 1); }
  for (const [i, h] of SLOTS.lap.entries()) { const s = i ? -1 : 1; sleeve(h, [[station(2), station(7), s > 0 ? 2.1 : -4, s > 0 ? 4 : -2.1]], [[station(2), station(7), s > 0 ? 5.5 : -7.4, s > 0 ? 7.4 : -5.5]], 19, -s); }
  { const h = SLOTS.crotch[0], top = ring(h, 0.9).map((q) => project(q, h.a, 1, [[station(1), station(4.5), -2, 2]])); model.skin(plastic, [-3.5, 24, 60].map((d) => top.map((q, i) => add(ring(h, 0.9)[i], h.a, q.k - d))), { closed: true, outside: (p) => { const q = sub(h.c, p); return add(q, h.a, -dot(q, h.a)); } }); }

  // ---------- Stitches: a row just outside the rim seam ----------
  const thread = model.part('seat_stitching', 'thread');
  for (const s of [1, -1]) {
    const row = (off) => { let left = 0, last = null, on = null; const path = []; for (let i = 0; i < rimLine.length - 1; i++) for (let k = 0; k < 12; k++) { const [t, v] = mix(rimLine[i], rimLine[i + 1], k / 12); if (t < T0 + 4 || t > T1 - 4) continue; const p = base(t, v), g = Math.hypot(...sub(base(t, v + 0.05), p)) / 0.05; path.push([t, s * (v + off / g)]); }
      for (const q of path) { const p = base(...q); if (last) left += Math.hypot(...sub(p, last)); last = p; if (!on && left > 1.7) { on = q; left = 0; } else if (on && left > 3.6) { const a = at(...on), b = at(...q), m = at(...mix(on, q, 0.5)); tube(model, thread, [add(a.p, a.n, -0.3), add(m.p, m.n, 0.05), add(b.p, b.n, -0.3)], 0.4, { sides: 5, caps: false }); on = null; left = 0; } } };
    row(6.5);
  }

  // ---------- RECARO on the headrest ----------
  const logo = model.part('seat_logo', 'seat_logo'), flat = new Map();
  const face = (x, y) => { const k = x.toFixed(2) + ',' + y.toFixed(2); if (!flat.has(k)) flat.set(k, hit(x, y)); return flat.get(k); };
  model.take(logo, raised(recaro(201, 37), (x, y, h) => { const q = face(x, 1022 + y); return add(q.p, q.n, h); }, { height: 0.5, bevel: 0.2, sink: 0.4, edge: 5, triangulate: text.triangulate }));

  if (plates) mounts(model, sideX, SEATS.l[1] - SEATS[side][1]);
}
const sideX = 222;

/** Recaro steel side mounts: plate with slots, foot, bolts and lettering, on two runners. */
function mounts(model, X, slide) {
  const steel = model.part('seat_mounts', 'bracket'), bolt = model.part('seat_bolts', 'steel'), logo = model.part('seat_logo', 'seat_logo');
  const hole = (z, y, w, h) => rounded(w, h, Math.min(w, h) / 2 - 0.01, 4).map(([a, b]) => [z + a, y + b]);
  for (const s of [1, -1]) {
    const place = (a, b, h) => [s * (X + h), b, a];
    // Outline in [z, y]: highest at the two bolts, a shallow V between them, as in the August pictures.
    const outer = [[64, 243], [66, 398], ...arc(52, 398, 14, 0, 90, 5), [30, 411], [-75, 352], ...arc(-92, 368, 26, -60, -120, 5), [-150, 338], [-222, 372], ...arc(-250, 368, 19, 60, 160, 6), [-330, 243]];
    const holes = [...[[44, 365], [44, 346], [44, 327]].map(([z, y]) => hole(z, y, 24, 10)), ...[0, 1, 2, 3].map((i) => hole(-212 - i * 19, 305 + i * -3, 6.5, 38)), hole(-248, 342, 11, 9)];
    plate(model, steel, outer, holes, place, 3, 0.4);
    // Foot turned inwards, and the runner below it.
    const foot = [[-330, 243], [64, 243]]; model.skin(steel, [[1.5, 0], [1.3, -4], [0, -6.5], [-3, -7.5], [-34, -7.5], [-34, -4.5], [-3, -4.5], [-1.5, 0]].map(([h, y]) => foot.map(([z, b]) => [s * (X + h), b + y, z])), { outside: (p, i) => [i < 3 ? s : i < 5 ? 0 : -s * 0.2, i < 3 ? -0.2 : i < 5 ? -1 : 1, 0] });
    const rail = rounded(34, 17, 3, 3), len = [-345 + slide * 0.7, 128 + slide * 0.7]; model.skin(steel, len.map((z) => rail.map(([a, b]) => [s * (X - 19) + a, 226.5 + b, z])), { closed: true, outside: (p) => [p[0] - s * (X - 19), p[1] - 226.5, 0] });
    for (const z of len) { const m = steel, dir = [0, 0, z > 0 ? 1 : -1], c = model.vertex(m, [s * (X - 19), 226.5, z], dir), ids = rail.map(([a, b]) => model.vertex(m, [s * (X - 19) + a, 226.5 + b, z], dir)); ids.forEach((id, i) => model.tri(m, c, id, ids[(i + 1) % ids.length])); }
    // Bolts through the plate into the shell: washer, domed head with a hex recess.
    for (const [z, y] of [[44, 392], [-248, 366]]) {
      const to = (x, b, h) => [s * (X + 1.5 + h), y + b, z + x];
      turned(model, bolt, [[12, 0], [12, 1.6], [11.4, 2], [8, 2], [8, 3], [7.4, 5], [5.8, 6.6], [3.4, 7.2]], to, 32); turned(model, model.part('seat_bolt_sockets', 'black_plastic'), [[3.4, 7.2], [3.4, 4], [0.01, 4]], to, 6);
      turned(model, steel, [[13, -(X - 150)], [13, -3]], to, 24);
    }
    // Lettering: read from outside, so it runs to the rear on the left of the car and to the front on the right.
    model.take(logo, raised(recaro(216, 39), (x, y, h) => [s * (X + 1.5 + h), 295 + y, -76 - s * x], { height: 0.35, bevel: 0.12, sink: 0.2, edge: 40, triangulate: text.triangulate }));
  }
}

// ---------- Thigh pad ----------
// A cushion of its own on the front of the shell: suede on top, leatherette side and front, square corners. It hangs over the front edge of the shell.
const table = (rows) => (z) => { let i = 0; while (i < rows.length - 2 && z > rows[i + 1][0]) i++; const at = (k) => rows[clamp(k, 0, rows.length - 1)], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], h = c[0] - b[0], f = clamp((z - b[0]) / h, -0.2, 1.2), g = 1 - f, s = (p, q) => (q[1] - p[1]) / (q[0] - p[0] || 1), m0 = i ? (s(a, b) + s(b, c)) / 2 : s(b, c), m1 = i < rows.length - 2 ? (s(b, c) + s(c, d)) / 2 : s(b, c); return b[1] * (1 + 2 * f) * g * g + m0 * h * f * g * g + c[1] * f * f * (3 - 2 * f) - m1 * h * f * f * g; };
const padMiddle = table([[-8, 420], [30, 432], [60, 443], [95, 452.5], [130, 456.5], [165, 456], [195, 452], [222, 444]]), padHalf = table([[-8, 173], [40, 183], [90, 192], [150, 200], [222, 204]]);
export const padTopAt = (x, z) => padMiddle(z) + 11 * Math.min(1.15, Math.abs(x) / 190) ** 2.4;
function thigh(model, detail) {
  const back = -3.5, front = 217, ends = (x, z) => z + (z > 100 ? -7 * (x / 204) ** 2 : 0);
  // Outline from above: four corners with their own radius, evenly spaced points.
  const line = []; const corner = (sx, z, r, a0) => { const h = padHalf(z); for (let i = 0; i <= 10; i++) { const a = (a0 + i * 9) * DEG; line.push([sx * (h - r) + r * Math.cos(a), z - Math.sign(z - 100) * r + r * Math.sin(a)]); } };
  corner(1, back, 7, -90); corner(1, front, 21, 0); corner(-1, front, 21, 90); corner(-1, back, 7, 180);
  const path = []; for (let i = 0; i < line.length; i++) { const a = line[i], b = line[(i + 1) % line.length], n = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) / 6) * detail)); for (let k = 0; k < n; k++) { const f = k / n, z = a[1] + (b[1] - a[1]) * f, x = Math.abs(b[1] - a[1]) > 60 ? Math.sign(a[0]) * padHalf(z) : a[0] + (b[0] - a[0]) * f; path.push([x, ends(x, z)]); } }
  const W = path.length, normal = path.map((_, i) => { const a = path[(i + W - 1) % W], b = path[(i + 1) % W], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  const deep = (z) => 9 + 38 * smooth(0, 105, z), radius = (z) => Math.min(10, deep(z) * 0.62);
  const ring = (inset, height) => path.map(([x, z], i) => { const r = radius(z), e = inset(r, z), q = [x - normal[i][0] * e, z - normal[i][1] * e]; return [q[0], padTopAt(q[0], q[1]) + height(r, z), q[1]]; });
  // Fine wrinkles pulled in by the seam make the edge look sewn instead of cast.
  const roll = (deg) => ring((r) => r * (1 - Math.sin(deg * DEG)), (r) => -r * (1 - Math.cos(deg * DEG))), first = ring((r) => r, () => 0), middle = [0, 105], inner = [];
  for (let k = 0; k < 20; k++) { const s = 0.0005 + (0.9995 * k) / 20; inner.push(first.map(([x, , z]) => { const q = [x * s, middle[1] + (z - middle[1]) * s]; return [q[0], padTopAt(...q), q[1]]; })); }
  const seam = 72, top = [...inner, first, ...[12, 24, 36, 48, 60, 68].map(roll), ring((r) => r * (1 - Math.sin(seam * DEG)) + 1.5, (r) => -r * (1 - Math.cos(seam * DEG)) - 0.4)];
  const outward = (p) => [p[0], (p[1] - padTopAt(p[0], p[2]) + 14) * 3, p[2] - middle[1]];
  model.skin(model.part('seat_pads', 'suede'), top, { closed: true, outside: (p, i) => (i < 21 ? [0, 1, 0] : outward(p)), uv: (i, j) => [top[i][j][0], top[i][j][2]] });
  const arcs = [0]; path.forEach((p, i) => { const q = path[(i + 1) % W]; arcs.push(arcs[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  const wall = (f) => ring((r) => -2.6 * Math.sin(Math.PI * f) + (f < 0.02 ? 0.3 : 0), (r, z) => { const a = -r * (1 - Math.cos((seam + 6) * DEG)); return a + (-deep(z) - a) * f; });
  const side = [ring((r) => 1.9, (r) => -r * (1 - Math.cos(seam * DEG)) - 0.2), ...[0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1].map(wall), ring(() => 2.5, (r, z) => -deep(z) - 2), ring(() => 9, (r, z) => -deep(z) - 3), ring(() => 60, (r, z) => -deep(z) - 3)];
  model.skin(model.part('seat_cover', 'leatherette'), side, { closed: true, outside: (p, i, j) => (i > 10 ? [0, -1, 0] : [normal[j][0], 0, normal[j][1]]), uv: (i, j) => [arcs[j], side[i][j][1] - (i > 10 ? 9 * (i - 10) : 0)] });
}
