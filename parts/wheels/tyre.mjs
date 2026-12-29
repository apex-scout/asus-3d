// Nankang Sportnex CR-S 215/45ZR17. Started from parts/corner/wheel_tyre.mjs. New here: the inboard half has its own profile (scan
// wheel-back, tyre off the car), the inboard groove and the cuts moved to where the scans and a photo have them, and the whole
// outer sidewall is lettered from a photo, unrolled round the axle.
import { append, clamp, empty, field, lathe, mesh, polygonDistance, RAD, raised, rmax, rmin, simplify, step, taper, turned } from '../corner/wheel_kit.mjs';
import { badge, nankang, text } from '../corner/wheel_text.mjs';
import { spin, swapSide } from './frame.mjs';

// [r, t] from the bead to the crown, medians of the scan over the unloaded part of the tyre.
const HALF = [
  [231.5, 89.5], [235.6, 90.6], [237, 93.6], [237.4, 97.4], [238.8, 100], [243, 101.4], [246, 102.3], [249, 103.1], [252, 103.9], [255, 104.5], [258, 104.9], [261, 105.15], [264, 105.3], [268, 105.3], [272, 105.05], [276, 104.4],
  [280, 103.6], [284, 102.45], [288, 100.8], [291, 99.1], [294, 97.1], [297, 94.7], [300, 91.9], [303, 88.4], [306, 84.2], [308.6, 79.4], [310.6, 73.6], [311.9, 67], [312.8, 58], [313.2, 48], [313.6, 34], [313.9, 18], [314, 0],
];
/** The inboard half, medians of the scan of the loose wheel. */
const INNER = [
  [231.5, -98], [235.8, -99], [237, -102], [237.6, -106], [239.5, -108], [244, -109.7], [248, -111.1], [252, -112.2], [256, -112.9], [260, -113.4], [264, -113.5], [268, -113.4], [272, -113.1], [276, -112.6],
  [280, -111.9], [284, -111], [288, -109.7], [292, -108.1], [296, -106.3], [299.5, -104.1], [302, -102.2], [304.4, -100.2], [306, -98.2], [307.2, -96], [308.3, -93], [309.2, -89.5], [310, -85], [310.8, -80], [311.7, -72], [312.5, -62], [313.1, -48], [313.6, -30], [313.9, -14],
];
/** Dense, evenly spaced and lightly smoothed profile: [r, t, nr, nt]. */
const PROFILE = (() => {
  const pts = [...HALF, ...INNER.slice().reverse()], raw = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(i - 1, 0)], pts[i], pts[i + 1], pts[Math.min(i + 2, pts.length - 1)]];
    for (let k = 0; k < 40; k++) { const f = k / 40; raw.push([0, 1].map((q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * f + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * f * f + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * f ** 3))); }
  }
  const even = [raw[0]]; let need = 0.5;
  for (let i = 1; i < raw.length; i++) { let a = raw[i - 1], b = raw[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (L >= need) { a = [a[0] + ((b[0] - a[0]) * need) / L, a[1] + ((b[1] - a[1]) * need) / L]; even.push(a); L -= need; need = 0.5; } need -= L; }
  let s = even; const w = 7;
  for (let pass = 0; pass < 3; pass++) s = s.map((p, i) => { const k = Math.min(w, i, s.length - 1 - i); let r = 0, t = 0; for (let j = i - k; j <= i + k; j++) { r += s[j][0]; t += s[j][1]; } return [r / (2 * k + 1), t / (2 * k + 1)]; });
  return s.map((p, i) => { const a = s[Math.max(i - 1, 0)], b = s[Math.min(i + 1, s.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0], p[1], -(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
})();
/** t where the inboard profile reaches radius r. */
const inboard = (r) => { for (let i = PROFILE.length - 1; i > 0; i--) if (PROFILE[i][1] < -90 && PROFILE[i - 1][0] >= r) return PROFILE[i - 1][1]; return -106; };
const SPLIT = 296; // sidewall below, tread above

// ---------- tread: Nankang Sportnex CR-S, asymmetric. Measured in pictures of the tyre, scaled to the 215.
// The centre groove and its sipe sit 3 mm further inboard than the scaled picture, a step toward what the photos of the car's own rear tyre say.
// t is mm across, + = outside of the car. d is mm round the tyre: down when you face the front of the front left tyre.
const NEW = { main: 5.6, fine: 4.5, slot: 4 }, BAR = { high: 1.6, half: 2.8, count: 8 }, CHAMFER = 2; // chamfer depth
const GROOVES = [ // from, to at the foot of the chamfer, chamfer width on each side, kind
  [-61.5, -51.7, 1.0, 2.3, 'main'], [-22.6, -13.5, 2.6, 2.2, 'main'], [30.8, 34.4, 0, 0, 'fine'],
];
// centreline ends across, rise (mm up per mm outward), width, places in the repeat (0 = the claw crosses the fine groove)
const SLOTS = [
  { t0: -112, t1: -71.5, mid: -88, rise: 0.06, w: 4.8, at: [-0.01, 0.46], open: true }, { t0: -54.3, t1: -43.2, mid: -47.8, rise: 0.3, w: 4.6, at: [-0.085, 0.41] },
  { t0: -27, t1: -4.4, mid: -14.9, rise: -0.76, w: 4.4, at: [0.315] }, { t0: 16.8, t1: 37.2, mid: 28.05, rise: 0.68, w: 4.7, at: [0.005] },
  { t0: 48.5, t1: 78.4, mid: 63.9, rise: -0.1, w: 4.8, at: [0.445] }, { t0: 62.8, t1: 90, mid: 77.15, rise: 0.04, w: 4.8, at: [-0.018] },
];
// Three repeat lengths in lattice cells: 15.5, 17.5 and 21.1 degrees. Going down in d.
const ORDER = [...'MMMSSSMLLLMSSMLLLSMM'], CELLS = { S: 180, M: 204, L: 246 }, ROUND = ORDER.reduce((s, k) => s + CELLS[k], 0), CELL = (2 * Math.PI * 314) / ROUND;
const LEAD = 24, RUN = 1; // the ring is cut this far above a claw, where only the straight grooves pass. RUN repeats are meshed in one go
const section = (() => { const poly = PROFILE.filter((p, i) => i % 3 === 0 && p[0] > 285).map((p) => [p[0], p[1]]); return field((r, t) => polygonDistance([...poly, [285, -120], [270, 0], [285, 110]], r, t), 293, 317, -112, 98, 0.2); })();
const IN = inboard(298.2);
const worn = (t, wear) => wear * (1 + 1.4 * step(60, 88, t)); // the outer shoulder scrubs most, on the car the slot ends there are nearly gone

/** Distance function of a run of repeats. a = 0 is its lower end. lengths: the repeats going down, before: the one above them, bars: places of the wear bars. */
function treadField(lengths, before, bars, wear) {
  const slots = []; let low = -LEAD;
  lengths.forEach((length, i) => {
    for (const s of SLOTS) for (const f of s.at) { const d = low + LEAD + f * (f > 0 ? length : i ? lengths[i - 1] : before); slots.push({ ...s, a: d - (s.t0 - s.mid) * s.rise, b: d - (s.t1 - s.mid) * s.rise }); }
    low += length;
  });
  return (u, v, t) => {
    const r = Math.hypot(u, v), d = low - Math.atan2(v, u) * 314, solid = section(clamp(r, 293, 316.9), clamp(t, -111.9, 97.9)), depth = -solid, w = worn(t, wear);
    if (depth > 7) return solid;
    let cut = 1e9;
    for (const [a, b, ca, cb, kind] of GROOVES) {
      if (t < a - 9 || t > b + 9) continue;
      const deep = NEW[kind] - w, lean = kind === 'main' ? 0.14 : 0.05, foot = CHAMFER - w;
      let g = rmax(rmax((a - t + lean * (depth - foot)) / 1.01, (t - b + lean * (depth - foot)) / 1.01, 0.1), depth - deep, kind === 'main' ? 1 : 0.6);
      if (kind === 'main') {
        for (const bar of bars) g = rmax(g, -rmax(Math.abs(d - bar) - BAR.half, deep - BAR.high - depth, 0.5), 0.3);
        const side = (x, c) => (x * CHAMFER + (depth - foot) * c) / Math.hypot(CHAMFER, c);
        g = rmin(g, Math.max(side(a - t, ca), side(t - b, cb), depth - foot), 0.5); // the chamfer ends at its foot, so floor and wear bars stay flat
      }
      cut = Math.min(cut, g);
    }
    for (const s of slots) {
      if (t < s.t0 - 9 || t > s.t1 + 9 || Math.min(s.a, s.b) - d > 9 || d - Math.max(s.a, s.b) > 9) continue;
      let g = taper(d, t, s.a, s.t0, s.b, s.t1, s.w / 2, s.w / 2) + 0.05 * depth; if (g > 6) continue;
      const deep = (NEW.slot - w) * (s.open ? step(-106, -95, t) : 1); // an open slot runs out over the tread edge
      g = rmax(g, depth - deep, Math.min(0.8, 0.4 * deep));
      cut = Math.min(cut, g);
    }
    const line = Math.min(Math.hypot(t - 93.7, r - 298.2), Math.hypot(t - IN, r - 298.2)) - 0.8; // fine line where the tread ends
    return rmax(rmax(solid, -cut, 0.3 + 0.1 * w), -line, 0.35);
  };
}
/** Closed ring from different sectors that share the same seam. list: [sector, angle of its first edge], in turning order. */
function chain(list) {
  const out = empty(), base = []; let n = 0; for (const [s] of list) { base.push(n); n += s.pos.length / 3; }
  const first = list.map(([s]) => [...new Set(s.seam.map(([, v]) => v))]);
  list.forEach(([s, a], i) => {
    const next = (i + 1) % list.length, q = list[next][0], m = turned(s, a), link = new Map();
    for (const [last, own] of s.seam) {
      let best = -1, near = 0.02; for (const v of first[next]) { const e = Math.hypot(...[0, 1, 2].map((k) => q.pos[3 * v + k] - s.pos[3 * own + k])); if (e < near) { near = e; best = v; } }
      if (best < 0) throw new Error('repeats do not meet'); link.set(last, base[next] + best);
    }
    for (const x of m.pos) out.pos.push(x); for (const x of m.nor) out.nor.push(x);
    for (const x of m.index) out.index.push(link.get(x) ?? base[i] + x);
    for (const [d, v] of s.dup ?? []) (out.dup ??= []).push([base[i] + d, link.get(v) ?? base[i] + v]);
  });
  for (const [d, v] of out.dup ?? []) for (let k = 0; k < 3; k++) out.pos[3 * d + k] = out.pos[3 * v + k];
  return out;
}
/** Removes slivers without area. The triangle on the other side of the long edge is split at the middle point instead, so nothing stays open. */
function heal(m) {
  const same = new Map(m.dup ?? []), id = (v) => same.get(v) ?? v, key = (a, b) => ((a = id(a)), (b = id(b)), a < b ? a + '_' + b : b + '_' + a), D = (a, b) => Math.hypot(...[0, 1, 2].map((k) => m.pos[3 * a + k] - m.pos[3 * b + k]));
  let tri = [], count = 0; for (let i = 0; i < m.index.length; i += 3) tri.push(m.index.slice(i, i + 3));
  for (let pass = 0; pass < 12; pass++) {
    const edges = new Map(), used = new Set(), extra = [];
    tri.forEach((t, i) => { for (let k = 0; k < 3; k++) { const e = key(t[k], t[(k + 1) % 3]); (edges.get(e) ?? edges.set(e, []).get(e)).push(i); } });
    tri.forEach((t, i) => {
      if (used.has(i)) return;
      const e = [0, 1, 2].map((k) => D(t[k], t[(k + 1) % 3])), long = Math.max(...e), k = e.indexOf(long), s = (e[0] + e[1] + e[2]) / 2;
      if (Math.min(...e) < 1e-3 || (2 * Math.sqrt(Math.max(0, s * (s - e[0]) * (s - e[1]) * (s - e[2])))) / long > 1e-3) return;
      const v = t[(k + 2) % 3], pair = edges.get(key(t[k], t[(k + 1) % 3])), j = pair.find((x) => x !== i); if (pair.length !== 2 || used.has(j)) return;
      const n = tri[j]; used.add(i).add(j); count++;
      if (n.some((x) => id(x) === id(v))) return; // the same sliver twice, back to back
      const q = [0, 1, 2].find((q) => key(n[q], n[(q + 1) % 3]) === key(t[k], t[(k + 1) % 3])), [a, b, c] = [n[q], n[(q + 1) % 3], n[(q + 2) % 3]];
      extra.push([a, v, c], [v, b, c]);
    });
    if (!used.size) break;
    tri = [...tri.filter((t, i) => !used.has(i)), ...extra];
  }
  console.log('  slivers removed', count); m.index = tri.flat(); return m;
}
/** Lattice rows across the tread, closer together at the groove edges and at the line where the tread ends. */
function acrossRows(T, h, from) {
  const edges = [...GROOVES.flatMap(([a, b, ca, cb]) => [a - ca / 2, b + cb / 2]), IN, 93.7], rows = [from];
  while (rows.at(-1) < T) { const t = rows.at(-1), near = Math.min(...edges.map((e) => Math.abs(t - e))); rows.push(t + h * (0.5 + 0.5 * step(1.6, 4, near))); }
  return rows;
}
function tread(wear) {
  const R1 = 316, T = 97, h = 0.45, nx = Math.round((R1 - SPLIT) / h), rows = acrossRows(T, h, -111.5), nz = rows.length - 1, length = ORDER.map((k) => CELLS[k] * CELL), n = ORDER.length;
  const start = []; let sum = 0; for (const l of length) { start.push(sum); sum += l; }
  // wear bars: evenly spaced, then moved to the nearest place clear of the slots in both main grooves
  const bars = Array.from({ length: BAR.count }, (_, b) => {
    const want = ((b + 0.4) * sum) / BAR.count; let best = [1e9];
    length.forEach((l, i) => { for (const f of [0.14, 0.55, 0.62]) { const d = start[i] + Math.min(f * l, l - LEAD - 6), e = Math.abs(d - want); if (e < best[0]) best = [e, d]; } });
    return best[1];
  });
  const list = [], across = (k) => { const i = clamp(Math.floor(k), 0, nz - 1); return rows[i] + (rows[i + 1] - rows[i]) * (k - i); };
  for (let i = 0; i < n; i += RUN) {
    const run = length.slice(i, i + RUN), long = run.reduce((s, l) => s + l, 0), ny = Math.round(long / CELL), turn = (2 * Math.PI * ny) / ROUND;
    const sdf = treadField(run, length[(i + n - 1) % n], bars.map((d) => d - start[i]).filter((d) => d > -LEAD && d < long - LEAD), wear);
    const m = mesh({ sdf, size: [nx, ny, nz], turn, map: (x, j, k) => { const r = SPLIT + ((R1 - SPLIT) * x) / nx, a = (turn * j) / ny; return [r * Math.cos(a), r * Math.sin(a), across(k)]; } });
    const s = simplify(m, { sdf, error: 0.08, weight: 12, angle: 16, off: 0.08, shortest: 0.4, passes: 4, look: (u, v, t) => (t < -62 ? 1 : t < 56 ? 1.3 : 0.75) });
    console.log('  tread, repeats', i + 1, 'to', i + RUN, m.index.length / 3, 'to', s.index.length / 3);
    list.push([s, -(start[i] + long) / 314]);
  }
  return heal(chain(list.reverse()));
}

// ---------- sidewalls
const outer = PROFILE.filter((p) => p[1] > 60), at = (r) => { let k = 0; while (k < outer.length - 2 && outer[k + 1][0] < r) k++; const f = clamp((r - outer[k][0]) / (outer[k + 1][0] - outer[k][0]), 0, 1); return outer[k].map((v, i) => v + (outer[k + 1][i] - v) * f); };
const RIBS = [[290.5, 0.55, 0.9]]; // [r, height, half width]
function sidewalls() {
  const lift = (r) => RIBS.reduce((s, [c, h, w]) => { const x = Math.abs(r - c) / w; return s + (x < 1.8 ? h / (1 + Math.exp((x - 1) * 9)) : 0); }, 0);
  const line = []; let last = -1e9;
  outer.forEach((p, i) => { if (p[0] > SPLIT + 0.6) return; const near = RIBS.some(([c, , w]) => Math.abs(p[0] - c) < 2.2 * w); if (i - last < (near ? 1 : 5) && p[0] < SPLIT) return; last = i; line.push(p); });
  const raisedLine = line.map(([r, t, nr, nt]) => [r + nr * lift(r), t + nt * lift(r)]);
  const face = raisedLine.map((p, i) => { const a = raisedLine[Math.max(i - 1, 0)], b = raisedLine[Math.min(i + 1, line.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return i > 1 && i < line.length - 2 ? [...p, -(b[1] - a[1]) / l, (b[0] - a[0]) / l] : [...p, line[i][2], line[i][3]]; });
  const back = PROFILE.filter((p, i) => p[1] < -60 && p[0] < SPLIT + 0.9 && (i % 8 === 0 || p[0] > SPLIT - 1));
  const m = lathe(face, 180); sideRows = face.length; return append(m, lathe(back, 160));
}
let sideRows = 0; const outerRows = () => sideRows;
/** Flat raised letters without a bevel, for the small print. */
function stamp(shapes, place, h) {
  const out = empty(), n0 = (x, y) => { const a = place(x, y, 0), b = place(x, y, 1), l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return b.map((v, k) => (v - a[k]) / l); };
  for (const { outer, holes } of shapes) {
    for (const ring of [outer, ...holes]) ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], a = place(p[0], p[1], -0.3), b = place(q[0], q[1], -0.3), c = place(p[0], p[1], h), d = place(q[0], q[1], h), e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]);
      const area = ring.reduce((s, r, j) => { const w = ring[(j + 1) % ring.length]; return s + r[0] * w[1] - w[0] * r[1]; }, 0), way = (area > 0) === (ring === outer) ? 1 : -1; // outward
      const o = place(p[0], p[1], 0), dx = place(p[0] + 0.1 * (q[1] - p[1]) * way, p[1] - 0.1 * (q[0] - p[0]) * way, 0), l = Math.hypot(...dx.map((v, k) => v - o[k])) || 1, n = dx.map((v, k) => (v - o[k]) / l);
      const z = out.pos.length / 3; out.pos.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) out.nor.push(...n); out.index.push(z, z + 1, z + 2, z + 1, z + 3, z + 2); void e; void f;
    });
    const flat = [outer, ...holes].flat(), z = out.pos.length / 3; for (const [x, y] of flat) { out.pos.push(...place(x, y, h)); out.nor.push(...n0(x, y)); }
    for (const t of text.triangulate(outer, holes)) out.index.push(...[...t].map((v) => v + z));
  }
  return out;
}
const circle = (r, n = 28) => Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)]);
const ringShape = (r, w) => ({ outer: circle(r), holes: [circle(r - w).reverse()] });
/**
 * Everything on the outer sidewall. from and to are clock angles in degrees, 0 = top, positive clockwise seen from outside,
 * foot is the radius of the baseline: read off a photo. Tops point outward all the way round.
 */
function lettering(week, only = null) { // only: 'big' or 'small'
  const out = empty();
  const wrap = (from, to, foot, width) => { const k = (to - from) / width; return (x, y, h) => { const [r, t, nr, nt] = at(foot + y), a = (90 + from + x * k) * RAD, R = r + nr * h; return [R * Math.cos(a), R * Math.sin(a), t + nt * h]; }; };
  const big = ({ shapes, width }, from, to, foot, o = {}) => only !== 'small' && append(out, raised(shapes, wrap(from, to, foot, width), { height: 0.9, bevel: 0.5, sink: 0.5, edge: 6, triangulate: text.triangulate, ...o }));
  const line = (word, from, to, foot, cap, h = 0.45, font = 'bold') => { if (only === 'big') return; const { shapes, width } = text(word, font, cap, { spacing: cap * 0.06, detail: cap > 4 ? 3 : 2 }); append(out, stamp(shapes, wrap(from, to, foot, width), h)); };
  const spot = (shapes, middle, r, h = 0.45) => { if (only === 'big') return; const w = 0.5 * RAD * r; append(out, stamp(shapes, wrap(middle, middle + 0.5, r, w), h)); };
  big(nankang(27), 29, 79.2, 250); big(badge(29.5), 14, 24.8, 247.3, { height: 0.6, bevel: 0.2 });
  big(text('CR-S', 'italic', 16, { detail: 4 }), -129.8, -110.6, 255); big(text('Sportnex', 'script', 12.5, { spacing: -1.4, detail: 5 }), -155.7, -133.9, 258.6, { height: 0.7, bevel: 0.3 });
  line('OUTSIDE', -48.5, -36.8, 241.8, 7, 0.6); line('215/45ZR17', -34.5, -13.3, 241.5, 9.4, 0.7); line('(91Y)', -10.2, -2.1, 241.8, 9.2, 0.7); line('XL', -0.7, 1.7, 249.5, 3.6); line('REINFORCED', -0.7, 10.5, 241.6, 4.6);
  line('DOT 1U80K', -85.3, -69.2, 242.9, 7.6, 0.6); line('9484', -67, -61.2, 243.4, 6.6); line(week, -58.8, -52.8, 243.4, 6.6);
  line('RADIAL', -85.3, -79.6, 257.7, 4.6); line('TUBELESS', -77.5, -68.7, 257.7, 4.6); line('R41084', -43.5, -37.7, 258, 4.5);
  line('0211443 S2WR2', -61.7, -49.8, 266, 3.2); line('02139795', -61.7, -54.2, 258, 4.4);
  line('TREADWEAR 200', -43.1, -30.1, 275.2, 4.2); line('TRACTION AA', -27.8, -18, 275.2, 4.2); line('TEMPERATURE A', -16.1, -3.5, 275.2, 4.2);
  line('S-3889-H  CR-S', -101.3, -90, 259.2, 2.7); line('MADE IN TAIWAN', -101.3, -91.2, 249.6, 3.3); line('STANDARD RIM 7J', -101.3, -89, 241, 3.4);
  line('SIDEWALL 1 POLYESTER', 82.8, 94.6, 258.6, 2.2); line('TREAD 2 STEEL 1 POLYESTER 1 NYLON', 82.8, 97, 255, 2.2); line('PLIES SIDEWALL 1 POLYESTER', 82.8, 98, 243.6, 2.2); line('TREAD 1 POLYESTER 2 STEEL 1 NYLON', 82.8, 101.4, 240.2, 2.2);
  line('SAFETY WARNING', 171.6, 184, 270.4, 3); line('SERIOUS INJURY MAY RESULT FROM', 174, 197, 266, 2); line('TIRE FAILURE DUE TO UNDERINFLATION OR OVERLOADING', 174, 197, 262.7, 2);
  line('EXPLOSION OF TIRE/RIM ASSEMBLY DUE TO IMPROPER MOUNTING', 174, 197, 259.4, 2); line('ONLY SPECIALLY TRAINED PERSONS SHOULD MOUNT TIRES', 174, 197, 256.1, 2);
  // approval marks: rings with their letters, boxes round the week codes
  spot([ringShape(6.3, 0.7)], -64, 264.4); line('E4', -65.1, -62.9, 262, 4.6); spot([ringShape(6.3, 0.7), { outer: [[-5, -0.4], [5, -0.4], [5, 0.4], [-5, 0.4]], holes: [] }], -46, 264.4);
  spot([ringShape(6, 0.7), ringShape(3.9, 0.7), ringShape(1.9, 0.7)], -105.3, 252);
  if (only !== 'small') for (const [a, b] of [[-67.7, -60.5], [-59.5, -52.1]]) { const w = (b - a) * RAD * 247, box = (g) => [[g, g], [w - g, g], [w - g, 9.6 - g], [g, 9.6 - g]]; append(out, stamp([{ outer: box(0), holes: [box(0.5).reverse()] }], wrap(a, b, 241.9, w), 0.3)); }
  // mould lines
  if (only !== 'small') for (const a of [-178, -133.4, -88.9, -44.4, 1.1, 47, 92.7, 137.7]) append(out, stamp([{ outer: Array.from({ length: 12 }, (_, i) => [0, (i * 47) / 11]).concat(Array.from({ length: 12 }, (_, i) => [0.45, 47 - (i * 47) / 11])), holes: [] }], wrap(a, a + 0.1, 239.8, 0.45), 0.3));
  return out;
}
/** The side that faces the car carries the big words too. Photo 3307, places read by eye. */
const inner = PROFILE.filter((p) => p[1] < -60).reverse(), under = (r) => { let k = 0; while (k < inner.length - 2 && inner[k + 1][0] < r) k++; const f = clamp((r - inner[k][0]) / (inner[k + 1][0] - inner[k][0]), 0, 1); return inner[k].map((v, i) => v + (inner[k + 1][i] - v) * f); };
function insideLettering() {
  const out = empty(), put = ({ shapes, width }, from, to, foot, h) => append(out, raised(shapes, (x, y, up) => { const [r, t, nr, nt] = under(foot + y), a = (90 - from - (x * (to - from)) / width) * RAD, R = r + nr * up; return [R * Math.cos(a), R * Math.sin(a), t + nt * up]; }, { height: h, bevel: 0.25, sink: 0.4, edge: 6, triangulate: text.triangulate }));
  put(nankang(25), 24, 74, 252, 0.7); put(badge(28), 10, 20.5, 250, 0.5); put(text('CR-S', 'italic', 15), -115, -97, 255, 0.7); put(text('Sportnex', 'script', 12, { spacing: -1.4 }), -148, -127, 258, 0.6);
  put(text('INSIDE', 'bold', 6.6), -36, -26, 245, 0.5); put(text('215/45ZR17', 'bold', 8.6), -23, -4, 245, 0.6); put(text('(91Y)', 'bold', 8.4), -1, 6.5, 245, 0.6); put(text('DOT 1U80K', 'bold', 7), -70, -54, 245, 0.5);
  return out;
}
/** Paint dots from the tyre maker, still on the car's tyres: a yellow ring and a red dot. */
function dots() {
  const spot = (shapes, middle) => stamp(shapes, (x, y, h) => { const [r, t, nr, nt] = at(271.6 + y), a = (90 + middle) * RAD + x / 271.6, R = r + nr * h; return [R * Math.cos(a), R * Math.sin(a), t + nt * h]; }, 0.25);
  return [spot([ringShape(4.6, 1.1)], -60.6), spot([{ outer: circle(3.6), holes: [] }], -41)];
}

// ---------- load: the tyre stands on the ground. Compression fades toward the bead, then the patch is pressed flat.
const FREE = 314.2, BULGE = 2.6;
/**
 * Loaded radius at an angle from straight down (cosine c), with the axis h above the ground. half is where an
 * undeformed circle would meet the ground. The tyre is flat well inside that and round again well outside it. A quintic
 * joins the two without a step in curvature, so no corner shows. Within 1 mm of the ground it is about 113 mm long.
 * Both fractions were searched for the gentlest bend: 255 mm radius at the tightest point, against 314 mm for the free tyre.
 */
function loaded(c, h) {
  const s = Math.sqrt(Math.max(0, 1 - c * c)), half = Math.sqrt(FREE * FREE - h * h), flat = 0.15 * half, round = 2.35 * half; if (s * FREE >= round) return FREE;
  const root = Math.sqrt(FREE * FREE - round * round), L = round - flat, y = h - root, m = (round / root) * L, k = ((FREE * FREE) / root ** 3) * L * L;
  const a = 10 * y - 4 * m + k / 2, b = -15 * y + 7 * m - k, d = 6 * y - 3 * m + k / 2, height = (z) => { const q = clamp((z - flat) / L, 0, 1); return q * q * q * (a + q * (b + q * d)); };
  let lo = h - 60, hi = FREE + 5; for (let i = 0; i < 44; i++) { const R = (lo + hi) / 2; if (h - R * c > height(R * s)) lo = R; else hi = R; }
  return Math.min((lo + hi) / 2, FREE);
}
let HUB = null, EU = null, EV = null, AXIS = null;
function press(u, v, t) {
  const r = Math.hypot(u, v), cu = u / r, cv = v / r, fall = -(cu * EU[1] + cv * EV[1]); let R = r, side = 0;
  if (fall > 0.25) {
    const squash = FREE - loaded(Math.min(fall, 1), HUB[1] + t * AXIS[1]), g = clamp((r - 240) / 66, 0, 1); R = r - squash * g * g * (3 - 2 * g);
    // the squeezed sidewall bellies out a little, most of it halfway up
    const w = clamp((r - 244) / 26, 0, 1) * clamp((306 - r) / 30, 0, 1); side = Math.sign(t) * BULGE * (squash / 19) * w * w * (3 - 2 * w);
  }
  let p = [R * cu, R * cv, t + side]; const y = HUB[1] + p[0] * EU[1] + p[1] * EV[1] + p[2] * AXIS[1], k = 1.2;
  const lift = y > k ? 0 : y < -k ? -y : ((k - y) * (k - y)) / (4 * k);
  return lift ? [p[0] + lift * EU[1], p[1] + lift * EV[1], p[2] + lift * AXIS[1]] : p;
}
function stand(m) {
  const pos = [], nor = [], e = 0.05;
  for (let i = 0; i < m.pos.length; i += 3) {
    const [x, y, z] = m.pos.slice(i, i + 3), n = m.nor.slice(i, i + 3), p = press(x, y, z); pos.push(...p);
    if (y > -60) { nor.push(...n); continue; }
    const a = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], X = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], b = X(n, a), c = X(n, b);
    const move = (d) => { const q = press(x + d[0] * e, y + d[1] * e, z + d[2] * e), w = press(x - d[0] * e, y - d[1] * e, z - d[2] * e); return q.map((v, k) => v - w[k]); };
    let w = X(move(b), move(c)); const l = Math.hypot(...w); if (l < 1e-9) { nor.push(...n); continue; }
    if (w[0] * n[0] + w[1] * n[1] + w[2] * n[2] < 0) w = w.map((v) => -v); nor.push(...w.map((v) => v / l));
  }
  return { ...m, pos, nor };
}
/** Half a turn of the scuff picture on the sidewalls, rim side at the bottom. u runs on across the seam. */
function scuffed(m) {
  const rows = [outerRows(), (m.pos.length / 3 - outerRows() * 181) / 161], uv = [];
  for (let i = 0; i < m.pos.length / 3; i++) { const j = i - rows[0] * 181, turn = j < 0 ? Math.floor(i / rows[0]) / 180 : Math.floor(j / rows[1]) / 160; uv.push(2 * turn, 1 - (Math.hypot(m.pos[3 * i], m.pos[3 * i + 1]) - PRINT.from) / (PRINT.to - PRINT.from)); }
  return { ...m, uv };
}
/**
 * wear: mm of rubber gone since new, more on the outer shoulder. turn: degrees the lettering is rolled away from a photo.
 * The tyre is asymmetric, not directional, so the right side has the same tyre turned round, not a mirror image.
 */
const cache = new Map(), once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
export function buildTyre(c, { wear = 1.2, turn = 0, week = '0926' } = {}) {
  HUB = c.hub; EU = c.u; EV = c.v; AXIS = c.d;
  const done = (m, by = turn) => stand(c.side < 0 ? swapSide(spin(m, by)) : spin(m, by)), [yellow, red] = once('dots', dots);
  return [
    ['rubber_tread', done(once('tread' + wear, () => tread(wear)))], ['rubber_sidewall', done(once('side', () => scuffed(sidewalls()))), 'sidewall'], ['rubber_letters', done(once('letters' + week, () => append(lettering(week), once('inside', insideLettering)))), 'letters'],
    ['mark_yellow', done(yellow), 'dot_yellow'], ['mark_red', done(red), 'dot_red'],
  ];
}
/**
 * The pieces of a light tyre for lite.mjs: the outer sidewall carries u (once round) and v (radius), the small print comes as a
 * height function's triangles [u, v, height in mm] to be painted into a normal map, the inboard print is left out.
 */
export const PRINT = { from: 231, to: 297 };
export function buildLiteTyre(c, { wear = 1.2, week = '0926' } = {}) {
  HUB = c.hub; EU = c.u; EV = c.v; AXIS = c.d;
  const all = sidewalls(), rows = outerRows(), n = rows * 181, uv = []; for (let i = 0; i < n; i++) { const r = Math.hypot(all.pos[3 * i], all.pos[3 * i + 1]); uv.push(Math.floor(i / rows) / 180, (r - PRINT.from) / (PRINT.to - PRINT.from)); }
  const outside = { pos: all.pos.slice(0, 3 * n), nor: all.nor.slice(0, 3 * n), index: all.index.filter((v, i) => all.index[i - (i % 3)] < n) }, inside = { pos: all.pos.slice(3 * n), nor: all.nor.slice(3 * n), index: all.index.filter((v, i) => all.index[i - (i % 3)] >= n).map((v) => v - n) };
  const small = lettering(week, 'small'), print = []; for (let i = 0; i < small.pos.length; i += 3) { const [x, y, z] = small.pos.slice(i, i + 3), r = Math.hypot(x, y), [r0, t0, nr, nt] = at(r); void r0; print.push(Math.atan2(y, x) / (2 * Math.PI), (r - PRINT.from) / (PRINT.to - PRINT.from), (z - t0) * nt + 0 * nr); }
  const [yellow, red] = dots();
  return { tread: stand(tread(wear)), outside: { ...stand(outside), uv }, inside: stand(inside), letters: stand(lettering(week, 'big')), print: { points: print, index: small.index }, yellow: stand(yellow), red: stand(red) };
}
