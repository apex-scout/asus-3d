// AP Racing CP9040 six piston caliper and 332x32 floating disc. Started from parts/corner/wheel_brake.mjs.
// New here: the bare brake of the scans and a photo give the true bell, eight grooves, the bobbins and the hub face.
import { append, around,  box2, clamp, curve, empty, field, filleted, hex2, lathe, mesh, mix, moved, outlineProfile, polygonDistance, RAD, raised, rmax, rmin, simplify, step, taper, turned } from '../corner/wheel_kit.mjs';
import { apRacing, text } from '../corner/wheel_text.mjs';

const grid = (x0, x1, y0, y1, z0, z1, h) => { const n = [Math.round((x1 - x0) / h), Math.round((y1 - y0) / h), Math.round((z1 - z0) / h)]; return { size: n, map: (i, j, k) => [x0 + ((x1 - x0) * i) / n[0], y0 + ((y1 - y0) * j) / n[1], z0 + ((z1 - z0) * k) / n[2]] }; };
const small = (sdf, box, h, angle = 14) => simplify(mesh({ sdf, ...grid(...box, h) }), { sdf, error: 0.05, angle, shortest: 0.35, passes: 4 });

// ---------- disc
const FACE = 6.5, BACK = -25.5, INNER = 101.5, OUTER = 166, SLOTS = 8, PITCH = (2 * Math.PI) / SLOTS, EDGE = 1;
const SLOT = { from: 108.5, to: 161, half: 1.3, chamfer: 0.35, deep: 1.1 };
/** Angle of a groove by radius: it sweeps back from the outer edge to the bell. */
const lead = (r) => -31 * RAD * Math.pow(clamp((OUTER - 4 - r) / 54, 0, 1.3), 1.2);
/** Half width of a groove as an angle, measured square to its path. The ends are round. */
const halfAngle = (r, grow) => {
  const w = SLOT.half + grow, run = ((lead(r + 0.1) - lead(r - 0.1)) / 0.2) * r, short = 1 / Math.sqrt(1 + run * run), end = w * short;
  const near = Math.min(r - SLOT.from, SLOT.to - r) + grow * short; if (near <= 0) return 0;
  const round = near < end ? Math.sqrt(1 - (1 - near / end) ** 2) : 1;
  return (w * round * Math.sqrt(1 + run * run)) / r;
};
/** Ripple left by the pads: rings a fraction of a degree to two degrees off flat. The same at every angle, so the light sweeps round. */
export const ripple = (r) => 0.016 * Math.sin(r * 1.93) + 0.013 * Math.sin(r * 3.37 + 1.1) + 0.004 * Math.sin(r * 0.71 + 2) + 0.012 * Math.sin(r * 4.3);
const turnedNormal = (r, q) => { const s = ripple(r); return [s * Math.cos(q), s * Math.sin(q), Math.sqrt(1 - s * s)]; };
/**
 * The disc is built from rings that follow the grooves, not from a distance field: every groove edge is one smooth
 * line, the machined face is truly flat, and no triangle is longer than about 5 mm. Returns [metal, groove floors].
 */
function disc() {
  const metal = empty(), floors = empty(), rows = [], out0 = SLOT.from - SLOT.chamfer, out1 = SLOT.to + SLOT.chamfer;
  for (let i = 0; i <= 3; i++) rows.push(mix(INNER + EDGE, out0, i / 3));
  for (let i = 1; i <= 84; i++) { const f = i / 84; rows.push(mix(out0, out1, mix(f, 0.5 - 0.5 * Math.cos(f * Math.PI), 0.7))); }
  for (let i = 1; i <= 2; i++) rows.push(mix(out1, OUTER - EDGE, i / 2));
  const strip = (to, a, b) => { // two lines of [r, angle, t, normal]
    const base = to.pos.length / 3; for (let i = 0; i < a.length; i++) for (const [r, q, t, m] of [a[i], b[i]]) { const n = m === turnedNormal ? m(r, q) : m; to.pos.push(r * Math.cos(q), r * Math.sin(q), t); to.nor.push(...n); }
    for (let i = 0; i < a.length - 1; i++) { const k = base + 2 * i; to.index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  };
  const one = empty(), floor = empty(), up = [0, 0, 1], COLUMNS = 9;
  for (const side of [-1, 1]) {
    const line = (grow, t, normal) => rows.map((r) => [r, lead(r) + side * halfAngle(r, grow), t, typeof normal === 'function' ? normal(r, grow) : normal]);
    const mid = rows.map((r) => [r, lead(r), FACE - SLOT.deep, up]);
    /** In-plane normal of a groove edge, pointing into the groove, tilted up by `lift`. */
    const wall = (lift) => (r, grow) => {
      const q = (x) => { const a = lead(x) + side * halfAngle(x, grow); return [x * Math.cos(a), x * Math.sin(a)]; }, a = q(r - 0.05), b = q(r + 0.05), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), c = Math.sqrt(1 - lift * lift);
      return [(side * dy * c) / l, (-side * dx * c) / l, lift];
    };
    // face between this edge and the middle to the next groove
    for (let c = 0; c < COLUMNS; c++) {
      const at = (f) => rows.map((r) => [r, mix(lead(r) + side * halfAngle(r, SLOT.chamfer), lead(r) + (side * PITCH) / 2, f), FACE, turnedNormal]);
      strip(one, at(c / COLUMNS), at((c + 1) / COLUMNS));
    }
    const keep = (l) => l.filter((p, i) => rows[i] >= out0 - 1e-6 && rows[i] <= out1 + 1e-6);
    strip(one, keep(line(SLOT.chamfer, FACE, wall(0.8))), keep(line(0, FACE - SLOT.chamfer, wall(0.6))));
    strip(floor, keep(line(0, FACE - SLOT.chamfer, wall(0.1))), keep(line(0, FACE - SLOT.deep, wall(0.1))));
    strip(floor, keep(line(0, FACE - SLOT.deep, up)), keep(mid));
  }
  for (let i = 0; i < SLOTS; i++) { append(metal, turned(one, i * PITCH)); append(floors, turned(floor, i * PITCH)); }
  // rolled edges, the two plates seen from outside, the cooling gap with its vanes, and the back
  const ring = (points, step = 30) => append(metal, lathe(outlineProfile(filleted(points, step), 1), 180));
  const plate = (a, b) => ring([[139, a, 0], [OUTER, a, 0.8], [OUTER, b, 0.8], [139, b, 0]]);
  ring([[OUTER, -3, 0], [OUTER, FACE, EDGE], [OUTER - EDGE, FACE, 0]]); ring([[INNER + EDGE, FACE, 0], [INNER, FACE, EDGE], [INNER, BACK, EDGE], [INNER + EDGE, BACK, 0]]);
  ring([[OUTER, -3, 0], [OUTER, -3.4, 0.4], [139, -3.4, 0]]); ring([[139, -15.8, 0], [OUTER, -15.8, 0.6], [OUTER, BACK, 1], [INNER + 1, BACK, 0]]); ring([[139, -3.4, 0], [139, -15.8, 0]]);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * 2 * Math.PI, w = 2.4, box = empty(), quad = (p, n) => { const k = box.pos.length / 3; for (const q of p) { box.pos.push(...q); box.nor.push(...n); } box.index.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    for (const s of [-1, 1]) quad([[138, s * w, -3], [163.5, s * w, -3], [163.5, s * w, -16], [138, s * w, -16]], [0, s, 0]);
    quad([[163.5, -w, -3], [163.5, w, -3], [163.5, w, -16], [163.5, -w, -16]], [1, 0, 0]);
    append(metal, turned(box, a));
  }
  // the ring inside the swept face: the pads never touch it, so it stays bright and stands a little proud
  const inside = lathe(outlineProfile(filleted([[INNER + 0.05, 3, 0], [INNER + 0.05, FACE + 0.45, 0.4], [106.4, FACE + 0.45, 0.3], [106.7, FACE - 0.3, 0]], 25), 1), 180);
  return [metal, floors, inside];
}
// Bell from the scan: mounting face at t = 34, a round step down to the flange, ten bobbins with a pocket between each pair.
const PHASE = 19.6 * RAD, STEP = (2 * Math.PI) / 10;
const TOP = curve([[60, 34], [66.5, 34], [68.5, 32.6], [69.6, 24], [70.6, 21.2], [73, 20.2], [76, 18.4], [79, 16.7], [82, 15.6], [85, 15.2], [104, 15.2]], 0.6);
function bellField(u, v, t) {
  const r = Math.hypot(u, v), a = Math.atan2(v, u) - PHASE, q = a - Math.round(a / STEP) * STEP, arc = Math.abs(r * q);
  let d = rmax(rmax((t - TOP.f(clamp(r, 60.1, 103.9))) / Math.sqrt(1 + Math.min(TOP.d(clamp(r, 60.5, 103.5)), 0) ** 2), r - 100.6, 1), Math.max(1 - t, 60 - r), 0.4);
  const gap = r * (STEP / 2) - arc; // from the middle of a pocket
  d = rmax(d, -rmax(box2(gap, r - 91.6, r * (STEP / 2) - 12.4, 5.9, 3), 10.6 - t, 1), 0.9);
  return rmax(d, -rmax(box2(arc, r - 102, 7.4, 5.5, 1.5), 9 - t, 0.5), 0.5); // the slot the bobbin sits in
}
function bell() {
  const nr = 118, na = 160, nz = 100, m = mesh({ sdf: bellField, size: [nr, na, nz], turn: STEP, map: (i, j, k) => { const r = 59 + (43 * i) / nr, a = PHASE + STEP / 2 + (STEP * j) / na; return [r * Math.cos(a), r * Math.sin(a), 0.4 + (35 * k) / nz]; }, keep: (u, v, t) => t > 1.6 && Math.hypot(u, v) > 60.4 });
  const s = simplify(m, { sdf: bellField, error: 0.06, angle: 6, shortest: 0.5, passes: 5, flats: false });
  const inside = filleted([[100, 1.6, 0], [62, 1.6, 6], [62, 28, 4], [24, 28, 0]], 20);
  return append(around(s, 10), lathe(outlineProfile(inside, 1), 72));
}
/** The maker's tc mark in two opposite pockets of the bell, drawn from a photo. */
function tcMarks() {
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], shape = (outer) => ({ outer: outer.map(([x, y]) => [x + 0.22 * y, y]), holes: [] }), out = empty();
  // t: a post with a cross bar and a foot. c: an open box round it. Three small flags at the right.
  const parts = [[[0, 0], [7, 0], [7, 1.3], [1.4, 1.3], [1.4, 4.4], [7, 4.4], [7, 5.7], [0, 5.7]], [[2.6, 2.2], [4, 2.2], [4, 6.8], [7.6, 6.8], [7.6, 8], [4, 8], [4, 9.4], [2.6, 9.4], [2.6, 8], [-1.2, 8], [-1.2, 6.8], [2.6, 6.8]], box(8.2, 0, 2.6, 1.7), box(8.2, 3.2, 2.6, 1.7), box(10.9, 1.7, 2.4, 1.5)].map(shape);
  for (const turn of [PHASE + STEP / 2 + 2 * STEP, PHASE + STEP / 2 + 7 * STEP]) append(out, raised(parts, (x, y, h) => { const r = 87.2 + y * 0.92, a = turn - ((x - 6.8) * 0.92) / 91; return [r * Math.cos(a), r * Math.sin(a), 10.62 + h]; }, { height: 0.12, bevel: 0.04, sink: 0.1, edge: 3, triangulate: text.triangulate }));
  return out;
}
function bobbins() {
  const tab = (x, y, t) => rmax(rmax(box2(x - 95.2, y, 5.6, 9.2, 1.6), Math.hypot(x, y) - 101.2, 0.6), Math.max(t - 17.2, 13 - t), 0.5);
  const bolt = (x, y, t) => rmax(rmax(Math.hypot(x - 94.6, y) - 3.4, t - 18.4, 0.6), -rmax(hex2(x - 94.6, y, 3.4, 0.25), 16.4 - t, 0.2), 0.3);
  const a = small(tab, [88, 103, -10.5, 10.5, 14, 18.5], 0.4, 20), b = small(bolt, [90, 99.4, -4.6, 4.6, 16, 19.4], 0.25, 20), tabs = empty(), bolts = empty();
  for (let i = 0; i < 10; i++) { append(tabs, turned(a, PHASE + i * STEP)); append(bolts, turned(b, PHASE + i * STEP)); }
  return [tabs, bolts];
}

// ---------- caliper, in a frame turned to its own middle: x outward along the middle radius, y up along the body
const MIDDLE = -3.7 * RAD, OUT = 3.5; // OUT: the scan of the bare brake has it this much further from the axle
const HALF_OUTLINE = [
  [173.6, 0, 0], [174.2, 9.5, 7], [183, 16.5, 6.5], [183.8, 31, 6.5], [169.4, 41.5, 7], [173.4, 50, 6], [173.8, 62, 9], [170.6, 79, 16], [158.6, 101.5, 24], [146.6, 125, 16], [136.6, 143.5, 9], [118, 143, 9], [110, 118, 20], [99.8, 92, 18], [97.4, 62, 20], [101.6, 36, 16], [108.2, 17, 14], [108.6, 0, 0],
];
const OUTLINE = filleted([...HALF_OUTLINE, ...HALF_OUTLINE.slice(1, -1).reverse().map(([x, y, r]) => [x, -y, r])], 4);
const outline = field((x, y) => polygonDistance(OUTLINE, x, y), 84, 200, -160, 160, 0.3);
/** Height of the shoulder by radius, and of the two ends by angle. */
const SHOULDER = curve([[90, 57], [142, 57], [148, 52.4], [156, 50.8], [165, 49.8], [170, 47.3], [176, 43.8], [183, 40.5], [192, 35]], 1.5);
const ENDS = curve([[0, 57], [24, 58], [30, 60.5], [34.5, 60], [38, 56], [41.5, 49], [45, 44.5], [52, 41]], 1);
// The two end pistons bulge toward the axle, the middle one hardly does: that makes the scallops along the disc side.
const BANDS = [[136.8, 0, 24.4], [127.6, 50, 24.2], [127.6, -50, 24.2]], PISTONS = [[136, 0], [133.5, 47], [133.5, -47]];
const BOLTS = [[126, 124.5, 37], [150.5, 83.5, 43]], LUG = [170.5, 24.5];
function caliperField(x, y, t) {
  const m = t < -9.5 ? -19 - t : t, r = Math.hypot(x, y), ay = Math.abs(y), a = Math.atan2(ay, x) / RAD;
  const edge = outline(clamp(x, 84.1, 199.9), clamp(y, -159.9, 159.9)), out = Math.max(Math.abs(x - 142) - 57.9, Math.abs(y) - 159.9, 0);
  // body half: shoulder, falling toward the tips
  const w = clamp((a - 22) / 9, 0, 1), blend = w * w * (3 - 2 * w), valley = 13 * step(32, 17, ay) * step(122, 113, x);
  const top = SHOULDER.f(r) - valley + (Math.min(ENDS.f(a), SHOULDER.f(r) + 7) - SHOULDER.f(r)) * blend;
  let d = rmax((edge + (m - 40) * mix(0.15, 0.06, step(110, 135, x))) / 1.02 + out, (m - top) * 0.86, 4.2);
  if (t > 0) {
    // piston band with the flat logo face
    let band = 1e9; for (const [bx, by, br] of BANDS) band = rmin(band, Math.hypot(x - bx, y - by) - br, 9);
    band = rmin(band, box2(x - 133.4, y, 16.4, 76, 12), 5);
    // steep walls, as scanned: nearly square on the hub side, a little draft toward the wheel rim
    const draft = mix(0.07, 0.12, step(112, 150, x));
    d = rmin(d, rmax((band + (m - 60) * draft) / Math.sqrt(1 + draft * draft), m - 66, 4.2), 5);
    d = rmin(d, rmax(box2(x - 122.5, ay - 80, 9.4, 10, 3), m - 64.2, 2.4), 3); // bleed boss
    // deep recess between the piston body and the bolted flange, with a web behind each lug
    const trench = rmax(rmax(rmax(0.4 - band, edge + 1.6, 2), ay - 88, 4), 142 - x, 2);
    d = rmax(d, -rmax(trench, 42.7 - m, 2.5), 2.5);
    d = rmax(d, -rmax(rmax(rmax(trench + 2.4, ay - 46, 3), 4.5 - Math.abs(ay - 24.5), 2), 40.6 - m, 1.6), 1.4);
    // stepped shelf outside the two end bolts
    const along = (x - 138.2) * -0.513 + (ay - 104) * 0.858, across = (x - 138.2) * 0.858 + (ay - 104) * 0.513;
    d = rmax(d, -rmax(rmax(9.4 - across, Math.abs(along + 1) - 13, 3), 39.5 - m, 1.6), 1.4);
  }
  d = rmax(rmax(d, 13.5 - m, 1.2), Math.hypot(x + OUT, y) - 193.8, 2); // stays 4 mm inside the rim barrel
  // bridge over the disc, open in the middle for the pads
  // it steps down toward the front, so the scalloped edge of the flange stands clear of it
  // past the end bolts the side of the caliper is one flat face from front to back
  const flush = step(21, 27, a), skin = mix((r - 184 + 9 * step(2, 20, t)) * 0.8, edge - 1 + 2.4 * step(36, 42, a) + out, flush);
  const bridge = rmax(rmax(rmax(skin, 169.5 - r, 2), a - mix(43.5, 48, flush), 3), Math.abs(t + 9.5) - 50, 3);
  const opening = Math.max(box2(y, t + 9.5, 47, 24, 6), 150 - r), bar = box2(y, t + 9.5, 7, 40, 3);
  d = rmin(d, rmax(bridge, -rmax(opening, -bar, 3), 2), 4);
  d = rmax(d, Math.hypot(x + OUT, y) - 193.6 - 0.19 * Math.max(0, 36 - t), 2); // the whole caliper stays 4 mm inside the rim barrel, which widens inward
  if (t > 0) {
    d = rmax(d, -rmax(taper(x, ay, 122.5, 92, 125.5, 110, 9.6, 5), 45.5 - t, 3), 2.2); // bleed pocket
    for (const [bx, by, seat] of BOLTS) d = rmax(d, -rmax(Math.hypot(x - bx, ay - by) - 9.6, seat - t, 0.8), 1.3);
    d = rmax(d, -rmax(Math.hypot(x - LUG[0], ay - LUG[1]) - 8, 41.5 - t, 0.6), 0.9);
    d = rmax(d, -rmax(Math.hypot(x - 167.5, ay - 56) - 2, 38 - t, 0.3), 0.7);
    d = rmax(d, -(Math.hypot(x - 109.5, ay - 85, (t - 61.5) * 1.1) - 5.6), 1); // cast dimple
  }
  return d;
}
const caliperFrame = (m) => turned(moved(m, OUT, 0, 0), MIDDLE);
function caliper() {
  const m = mesh({ sdf: caliperField, ...grid(94, 195, -150, 150, -88, 69, 0.75), cull: 1.6 });
  const s = simplify(m, { sdf: caliperField, error: 0.09, angle: 4, off: 0.05, shortest: 0.5, passes: 7, flats: false, longest: (x, y, t) => (t < 22 ? 30 : 6), look: (x, y, t) => (t < -14 ? 8 : t < 22 ? 3 : 1) });
  console.log('  caliper', m.index.length / 3, 'to', s.index.length / 3);
  return s;
}
function hardware() {
  const painted = empty(), bright = empty(), washers = empty(), steel = empty(), dust = empty();
  const head = small((x, y, t) => rmin(rmax((Math.hypot(x, y) - 5.3 - 0.75 * Math.cos(6 * Math.atan2(y, x))) * 0.86, t - 7, 0.9), rmax(Math.hypot(x, y) - 7.4, t - 1.8, 0.6), 0.6), [-8.4, 8.4, -8.4, 8.4, 0.2, 7.8], 0.35, 8);
  const socket = small((x, y, t) => rmax(rmax(Math.hypot(x, y) - 6.6, t - 6, 0.8), -rmax(hex2(x, y, 5.6, 0.3), 2.6 - t, 0.3), 0.5), [-8, 8, -8, 8, 0.4, 7], 0.4, 14);
  /** Hard brake line at the lower end: from its fitting, past the end bolt and round behind the caliper. */
  const pipe = (points, radius) => {
    const m = empty(), n = 60, ring = 14, P = (f) => { const g = f * (points.length - 1), i = Math.min(g | 0, points.length - 2), q = g - i, at = (k) => points[clamp(k, 0, points.length - 1)]; return [0, 1, 2].map((k) => { const [a, b, c, d] = [at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k]]; return b + 0.5 * q * (c - a + q * (2 * a - 5 * b + 4 * c - d + q * (3 * (b - c) + d - a))); }); };
    let side = [1, 0, 0];
    for (let i = 0; i <= n; i++) {
      const p = P(i / n), a = P(Math.max(i / n - 0.004, 0)), b = P(Math.min(i / n + 0.004, 1)), d = b.map((v, k) => v - a[k]), l = Math.hypot(...d), dir = d.map((v) => v / l), dot = side.reduce((s, v, k) => s + v * dir[k], 0);
      side = side.map((v, k) => v - dot * dir[k]); const h = Math.hypot(...side); side = side.map((v) => v / h);
      const up = [dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]];
      for (let j = 0; j <= ring; j++) { const q = (j / ring) * 2 * Math.PI, o = side.map((v, k) => v * Math.cos(q) + up[k] * Math.sin(q)); m.pos.push(...p.map((v, k) => v + o[k] * radius)); m.nor.push(...o); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < ring; j++) { const a = i * (ring + 1) + j, b = a + ring + 1; m.index.push(a, b, a + 1, b, b + 1, a + 1); }
    return m;
  };
  const washer = lathe(outlineProfile(filleted([[6, 0.9, 0], [9.3, 0.9, 0.4], [9.3, -0.5, 0]], 30), 1), 32);
  for (const s of [1, -1]) {
    for (const [x, y, seat] of BOLTS) { append(painted, moved(head, x, y * s, seat + 0.4)); append(washers, moved(washer, x, y * s, seat + 0.1)); }
    append(steel, moved(socket, LUG[0], LUG[1] * s, 41.6));
    // bleed nipple: lies along y in its pocket, rubber cap on the upper one and lower one alike
    const along = (m) => { const r = (v, o) => { const w = []; for (let i = 0; i < v.length; i += 3) w.push(v[i] + o * 122.8, s * (v[i + 2] + o * 87.5), v[i + 1] + o * 55.5); return w; }; return { ...m, pos: r(m.pos, 1), nor: r(m.nor, 0) }; };
    append(bright, along(small((x, y, t) => rmin(rmax(hex2(x, y, s > 0 ? 9.5 : 10.5, 0.6), Math.abs(t - 3) - 2.6, 0.4), rmax(Math.hypot(x, y) - (s > 0 ? 3.1 : 3.7), Math.abs(t - 5) - 6, 0.6), 0.4), [-7, 7, -7, 7, -1.5, 11.6], 0.35, 10)));
    if (s < 0) append(bright, pipe([[122.8, -94, 55.5], [122.6, -101, 55.8], [119.5, -112, 56.5], [115, -124, 55], [112, -136, 48], [111, -145, 36], [111, -149, 20], [112, -150, 0], [113, -149, -20]], 2.4));
    else append(dust, along(lathe(outlineProfile(filleted([[2.8, 6.6, 0], [5, 6.6, 0.8], [5, 9.4, 0.8], [4.1, 10.2, 0.5], [4.4, 15.8, 0.8], [3.2, 17.4, 0.6], [2.9, 20.2, 1], [0.01, 20.4, 0]], 20), -1), 24)));
  }
  return [painted, washers, steel, dust, bright].map(caliperFrame);
}
/** The word runs up the left caliper and down the right one, letter tops toward the front of the car on both. */
function logo(right) {
  const { shapes, width } = apRacing(), fit = 93 / width, way = right ? -1 : 1;
  return caliperFrame(raised(shapes, (x, y, h) => [123.6 + y * fit, way * (-46.5 + x * fit), 66 + h], { height: 0.3, bevel: 0.12, sink: 0.3, edge: 12, triangulate: text.triangulate }));
}
/** Blue backing plates, dark friction material, and the piston ends that show in the window of the bridge. */
function pads() {
  const both = (t) => (t < -9.5 ? -19 - t : t);
  const plate = (x, y, t) => { const m = both(t); return rmax(rmax(box2(x - 141.5, y, 28.5, 64, 5), 17 - m, 0.6), m - 22.5, 0.6); };
  const lining = (x, y, t) => { const m = both(t); return rmax(rmax(box2(x - 140, y, 24, 60, 4), 6.6 - m, 0.4), m - 17.2, 0.4); };
  const pistons = empty(); for (const [bx, by] of PISTONS) for (const s of [1, -1]) append(pistons, moved(turnedOver(lathe(outlineProfile(filleted([[0.01, 23, 0], [15, 23, 1.5], [15, 40, 0]], 20), 1), 40), s), bx, by, s > 0 ? 0 : -19));
  return [small(plate, [111, 172, -66, 66, -43, 24], 1, 20), small(lining, [114, 166, -62, 62, -37, 18], 1, 20), pistons].map(caliperFrame);
}
const turnedOver = (m, s) => (s > 0 ? m : { ...m, pos: m.pos.map((x, i) => (i % 3 === 2 ? -x : x)), nor: m.nor.map((x, i) => (i % 3 === 2 ? -x : x)) });

const cache = new Map(), once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
/** Two groups: rotor turns with the wheel, fixed does not. */
export function buildFrontBrake({ right = false } = {}) {
  return once('all' + right, () => {
    const [tabs, bolts] = once('bobbins', bobbins), [painted, washers, steel, dust, bright] = once('hardware', hardware), [metal, grooves, ring] = once('disc', disc), [plates, linings, pistons] = once('pads', pads), place = (m) => turned(m, 10.6 * RAD);
    return {
      rotor: [['disc', place(metal), 'disc'], ['rust', place(grooves), 'grooves'], ['alloy', ring, 'disc_ring'], ['decal_silver', once('tc' + right, tcMarks), 'bell_marks'], ['black_plastic', once('bell', bell), 'bell'], ['bobbin', tabs, 'bobbins'], ['black_plastic', bolts, 'bobbin_screws']],
      fixed: [
        ['caliper', once('caliper', () => append(caliperFrame(caliper()), painted)), 'caliper'], ['decal_silver', logo(right), 'logo'], ['steel', steel, 'bolts'], ['black_plastic', washers, 'washers'],
        ['steel', bright, 'line'], ['rubber', dust, 'caps'], ['pad_blue', plates, 'pads'], ['interior', linings, 'linings'], ['black_plastic', pistons, 'pistons'],
      ],
    };
  });
}
export { caliperField, MIDDLE };
