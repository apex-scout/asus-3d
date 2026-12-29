// ProTrack ONE 17x7.5 ET40: 12 straight spokes, dished hub, stepped lip, full barrel.
// Started from parts/corner/wheel_rim.mjs. New here: outside diameter 472 (tape), back, pad and barrel from the the scans,
// flange panels and lettering measured in a photo, JWL mark, brass valve, black cap ring, longer studs.
import { append, around, box2, clamp, curve, empty, field, filleted, hex2, lathe, mesh, moved, outlineProfile, polygonDistance, RAD, raised, rmax, rmin, simplify, SPOKE0, step } from '../corner/wheel_kit.mjs';
import { text } from '../corner/wheel_text.mjs';

// Front face height T(r): bowl round the bolts, dish edge, spoke crest. Read from the scan (axis refined on the lip).
const FRONT = curve([
  [20, 61.6], [30, 61.6], [35, 61.4], [38, 60.2], [41, 58.4], [44, 56.5], [47, 55], [50, 54.4], [53, 54.9], [58, 56.3], [63, 57.7], [67, 59.4], [70, 61.4],
  [73, 64.4], [75.5, 68.2], [78, 72.7], [80, 76], [81.6, 78.4], [83, 79.6], [85.5, 81], [89, 82.9], [93, 84.9], [98, 87.2], [104, 89.8], [110, 91.8], [116, 93], [124, 94.1],
  [132, 94.9], [140, 95.4], [150, 95.8], [160, 96], [175, 96.1], [190, 96], [208, 96], [218, 96.4], [227, 97.2], [240, 98],
], 1);
/** Half width of a spoke at its crest. Opens into the dish where neighbours meet. */
const HALF = curve([[60, 40], [72, 27.5], [80, 21], [85, 17.6], [89, 15.2], [93, 13], [98, 10.7], [104, 8.4], [110, 6.5], [117, 4.9], [125, 4.0], [140, 3.55], [165, 3.4], [200, 3.35], [240, 3.3]], 1.5);
/** Back of the spokes, clear of the caliper face at 66 mm. */
// Scan wheel-back: the bowl behind the hub, then the spokes get thinner to the rim. Kept 3.5 mm clear of the front caliper face.
const BACK = curve([[20, 34], [66, 34], [69, 34.6], [72, 36], [76, 39.5], [80, 43.6], [84, 48], [88, 52.4], [92, 56.6], [96, 60.2], [100, 63.4], [104, 66.3], [109, 69], [116, 70.6], [124, 71.6], [136, 73.2], [148, 75], [160, 76.6], [176, 78.4], [186, 77], [193, 70], [200, 60], [240, 54]], 2);
/** Flank draft: generous at the dish, nearly square where the spoke meets the rim. */
const DRAFT = curve([[20, 0.38], [118, 0.4], [150, 0.33], [185, 0.23], [212, 0.18], [240, 0.14]], 3);
const BORE = 28.6;
/** Radius of the round root between two spokes. */
const ROOT = 24;

// Rim section, inner side from the lip to the inboard flange, then back along the tyre side. [r, t, fillet]
const LEDGE = 1.7;
const SECTION = filleted([
  [236, 95.2, 0.8], [236, 100.7, 1.6], [230, 100.5, 1.1], [229.2, 97.2, 0.7], [216, 95.5, 1.8], [214.9, 80, 160], [213.2, 65.9 + LEDGE, 3.2], [204, 63.5 + LEDGE, 0], [194.6, 61.2 + LEDGE, 2.6],
  [196.2, 50, 12], [198.6, 31, 16], [204.2, 7, 30], [211.6, -62, 30], [212.8, -94, 5], [216.5, -101.5, 3], [227, -103.6, 3], [230.5, -109.4, 3], [236, -110, 1.8], [236, -104.5, 1], [221.5, -103, 4], [218.4, -84, 6],
  [215.5, -50, 20], [208.6, 0, 20], [203.4, 30, 12], [201.5, 48, 8], [218.9, 62, 6], [221.5, 94.6, 4],
]);
const rimField = field((r, t) => polygonDistance(SECTION, r, t), 188, 244, -116, 106, 0.25);
const ledgeFront = (r) => 63.5 + ((r - 204) * 2.4) / 9.2;
const flangeFloor = (r) => 94.3 + (clamp(r, 216, 228) - 216) * 0.145;

/** Rim skin beyond this radius sits inside the tyre and is left out. */
const HIDDEN = curve([[30, 185], [53, 185], [53.3, 209], [60, 211.5], [62, 215.8], [66, 216.9], [92, 218.4], [92.6, 219], [92.8, 300], [110, 300]]);

/** ph in degrees from the nearest spoke, -15..15. */
function wheelField(u, v, t) {
  const r = Math.hypot(u, v), a = Math.atan2(v, u) / RAD - SPOKE0, sector = Math.round(a / 30), ph = a - sector * 30, ap = Math.abs(ph);
  let d = 1e9;
  if (r < 236) {
    const front = FRONT.f(r), slope = FRONT.d(r), top = (t - front) / Math.sqrt(1 + slope * slope);
    const draft = DRAFT.f(r), flank = (q) => { const s = Math.abs(r * Math.sin(q * RAD)), w = HALF.f(r), k = HALF.d(r); return (s - w - (front - t) * draft) / Math.sqrt(1 + k * k + draft * draft); };
    let side = flank(ap); if (r < 135) side = rmin(side, flank(30 - ap), ROOT);
    const bs = BACK.d(r), back = (BACK.f(r) - t) / Math.sqrt(1 + bs * bs);
    d = rmax(rmax(top, side, 2.2 - 0.8 * step(105, 135, r)), back, 2.5);
    d = rmax(d, r - 228.6, 1.2);
    d = rmax(d, BORE - r, 1);
    // bolt pockets, one per 90 degrees
    const b = ((a + 45) % 90 + 90) % 90 - 45, x = r * Math.cos(b * RAD) - 50, y = r * Math.sin(b * RAD), hole = Math.hypot(x, y) - 13.2;
    if (hole < 6 && r < 80) d = rmax(d, -rmax(hole, 46.5 - t, 2), 1.3);
    d = pad(d, r, u, v, t);
  }
  if (r > 186) {
    let q = rimField(clamp(r, 188.1, 243.9), clamp(t, -115.9, 105.9));
    if (t > 50) {
      const arc = r * (15 - ap) * RAD; // from the middle of the window
      const half = r * 15 * RAD;
      const pad = rmax(rmax(arc - (half - 15.2), r - 210.4, 3), ledgeFront(r) - t, 1.2);
      const panel = rmax(box2(arc, r - 223.4, half - 15.6, 5.2, 3.2), flangeFloor(r) - t, 0.6);
      q = rmax(rmax(q, -pad, 0.9), -panel, 0.6);
    }
    const fillet = 5.2 - 4.4 * step(80, 92, t);
    d = d > 1e8 ? q : rmin(d, q, fillet);
  }
  return d;
}

/** Pad that sits on the brake: two rings, the ground between them 6 mm deeper, four webs and a boss round each bolt hole. */
function pad(d, r, u, v, t) {
  if (r > 74 || t > 48) return d;
  const a = Math.atan2(v, u) / RAD - SPOKE0, b = ((a + 45) % 90 + 90) % 90 - 45, x = r * Math.cos(b * RAD) - 50, y = r * Math.sin(b * RAD), hole = Math.hypot(x, y);
  const c = ((a % 90) + 90) % 90 - 45, web = Math.abs(r * Math.sin(c * RAD)) - 2.6;
  const groove = rmax(rmax(45.5 - r, r - 65.5, 2), -Math.min(web, hole - 11.5), 2);
  d = rmax(d, -rmax(groove, t - 40.2, 1.5), 0.8);
  return rmax(d, 7.1 - hole, 0.6); // the bolt hole
}
const unseen = (r, t) => r < 194 && t < BACK.f(r) + 1.2;
function body() {
  const R0 = 26, R1 = 240, T0 = 32.5, T1 = 103, h = 0.65, nx = Math.round((R1 - R0) / h), ny = 576, nz = Math.round((T1 - T0) / h);
  const a0 = (SPOKE0 + 15) * RAD, turn = Math.PI / 2;
  const m = mesh({ sdf: wheelField, size: [nx, ny, nz], turn, map: (i, j, k) => { const r = R0 + ((R1 - R0) * i) / nx, a = a0 + (turn * j) / ny; return [r * Math.cos(a), r * Math.sin(a), T0 + ((T1 - T0) * k) / nz]; }, keep: (u, v, t) => Math.hypot(u, v) < HIDDEN.f(t) });
  const s = simplify(m, {
    sdf: wheelField, error: 0.08, angle: 3.6, off: 0.035, shortest: 0.5, passes: 8, flats: true,
    // fine round the bolt pockets and on everything that faces out, coarse on the back that nobody sees
    longest: (u, v, t) => { const r = Math.hypot(u, v); return unseen(r, t) ? 40 : r < 130 && t > 70 ? 5 : r < 92 ? 6 : t > 88 ? 6 : r > 186 ? 4 : 12; },
    look: (u, v, t) => { const r = Math.hypot(u, v); return unseen(r, t) ? 8 : r < 92 || (r < 130 && t > 70) ? 0.7 : t > 88 ? 0.8 : r > 186 ? 0.7 : r > 92 ? 1.5 : 1; },
  });
  console.log('  rim sector', m.index.length / 3, 'to', s.index.length / 3);
  return trim(around(s, 4), JOIN);
}
/** Where the spoke casting ends and the lathed barrel takes over: just below the ledge, on the straight part of the wall. */
const JOIN = 58;
/** Radius of the visible barrel wall at height t. */
const wall = (t) => { for (let i = 1; i < SECTION.length; i++) { const [a, b] = [SECTION[i - 1], SECTION[i]]; if (a[0] < 200 && b[0] < 200 && a[1] >= t && b[1] <= t && a[1] > b[1]) return a[0] + ((b[0] - a[0]) * (a[1] - t)) / (a[1] - b[1]); } throw new Error('no wall at ' + t); };
/** Cuts the casting exactly at one height, so its edge is a clean ring. The hub is not touched. */
function trim(m, level) {
  const pos = [...m.pos], nor = [...m.nor], index = [], made = new Map(), R0 = wall(level);
  const outside = (v) => Math.hypot(pos[3 * v], pos[3 * v + 1]) > 185, low = (v) => pos[3 * v + 2] < level;
  const cut = (a, b) => {
    const key = a < b ? a + '_' + b : b + '_' + a; if (made.has(key)) return made.get(key);
    const f = (level - pos[3 * a + 2]) / (pos[3 * b + 2] - pos[3 * a + 2]), v = pos.length / 3, mixed = (l, k) => l[3 * a + k] + (l[3 * b + k] - l[3 * a + k]) * f;
    let p = [mixed(pos, 0), mixed(pos, 1), level]; const r = Math.hypot(p[0], p[1]); if (Math.abs(r - R0) < 1) p = [(p[0] * R0) / r, (p[1] * R0) / r, level];
    pos.push(...p); const n = [0, 1, 2].map((k) => mixed(nor, k)), l = Math.hypot(...n); nor.push(...n.map((x) => x / l)); made.set(key, v); return v;
  };
  for (let i = 0; i < m.index.length; i += 3) {
    const t = m.index.slice(i, i + 3); if (!t.some(outside) || !t.some(low)) { index.push(...t); continue; }
    const kept = []; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if (!low(a)) kept.push(a); if (low(a) !== low(b)) kept.push(cut(a, b)); }
    for (let k = 1; k < kept.length - 1; k++) index.push(kept[0], kept[k], kept[k + 1]);
  }
  const id = new Map(), P = [], N = [], used = index.map((v) => { let q = id.get(v); if (q === undefined) { id.set(v, (q = id.size)); P.push(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]); N.push(nor[3 * v], nor[3 * v + 1], nor[3 * v + 2]); } return q; });
  return { pos: P, nor: N, index: used };
}
/** Inner barrel and inboard flange, plain surfaces of revolution. The tyre hides the outer side. */
function barrel() {
  const from = SECTION.findIndex((p) => p[1] < JOIN - 3 && p[0] < 200), to = SECTION.findIndex((p, i) => i > from && p[1] > -104.9 && p[0] > 235.5);
  const line = outlineProfile([[wall(JOIN) + 0.15, JOIN + 0.8], [wall(JOIN) + 0.1, JOIN], [wall(JOIN - 2), JOIN - 2], ...SECTION.slice(from, to)], -1), kept = line.filter((p, i) => !i || i === line.length - 1 || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 0.05);
  const edge = kept.findIndex((p) => p[1] < -92); // the flange stays clean, the barrel is brown with brake dust
  return [lathe(kept.slice(0, edge + 1), 180), lathe(kept.slice(edge), 180)];
}

/** Tuner nut on a stud, axis along t, seat at t = 0. */
function nut() {
  const cart = (h, x, z0, z1) => { const n = Math.round((2 * x) / h), nz = Math.round((z1 - z0) / h); return { size: [n, n, nz], map: (i, j, k) => [-x + (2 * x * i) / n, -x + (2 * x * j) / n, z0 + ((z1 - z0) * k) / nz] }; };
  const nutSdf = (x, y, t) => {
    const r = Math.hypot(x, y);
    let d = rmax(hex2(x, y, 17, 0.8), t - 19, 0.4); d = rmax(d, (r + (t - 19) * 0.577 - 9.1) * 0.866, 0.3);
    d = rmin(d, rmax(r - 10.8, t - 8, 1), 1); d = rmax(d, -t, 0.3);
    return rmax(d, -rmax(r - 6.9, 17.2 - t, 0.3), 0.4);
  };
  const studSdf = (x, y, t) => {
    const r = Math.hypot(x, y);
    const d = rmax(rmax(r - 5.9, t - 33.8, 0.2), (r + (t - 33.8) - 5) * 0.707, 0.4);
    return rmax(rmax(d, 12 - t, 0.1), -rmax(hex2(x, y, 5.4, 0.3), 27.5 - t, 0.2), 0.35);
  };
  const a = simplify(mesh({ sdf: nutSdf, ...cart(0.3, 12, -1, 21) }), { sdf: nutSdf, error: 0.04, angle: 14, off: 0.04, shortest: 0.3, flats: false });
  const b = simplify(mesh({ sdf: studSdf, ...cart(0.2, 7, 11, 35) }), { sdf: studSdf, error: 0.03, angle: 13, off: 0.03, shortest: 0.22, flats: false });
  console.log('  nut', a.index.length / 3, 'stud', b.index.length / 3);
  return [a, b];
}

/** Snap-in cap: slightly domed, in a thin bright ring, with the maker's mark laid out as on a photo. */
const DOME = curve([[0, 62.3], [8, 62.22], [16, 61.95], [25.2, 61.3], [27, 61.1]], 1);
function cap() {
  const line = []; for (let i = 0; i <= 12; i++) { const r = Math.max((25 * i) / 12, 0.01); line.push([r, DOME.f(r)]); }
  const rim = filleted([[24.6, DOME.f(24.6), 0], [25.7, 61.2, 0.5], [25.8, 59.9, 0.2], [26.3, 59.9, 0]], 15);
  const ring = filleted([[26.5, 59.6, 0], [26.7, 62.1, 0.5], [28.1, 62.1, 0.7], [28.3, 59.6, 0]], 15), seat = filleted([[28.2, 60, 0], [28.7, 60.2, 0.2], [28.75, 50, 0]], 20);
  const face = lathe(outlineProfile([...line.slice(0, -1), ...rim], 1), 120);
  return [append(face, lathe(outlineProfile(seat, 1), 120)), lathe(outlineProfile(ring, 1), 120)];
}
function capMark() {
  const out = empty(), put = (word, font, cap, x0, y0, wide) => {
    const { shapes, width } = text(word, font, cap, { spacing: cap * 0.02, detail: 6 }), k = wide / width;
    append(out, raised(shapes, (x, y, h) => { const u = -(x0 + x * k + y * 0.2), v = y0 + y; return [u, v, DOME.f(Math.hypot(u, v)) + h]; }, { height: 0.12, bevel: 0.05, sink: 0.1, edge: 2.5, triangulate: text.triangulate }));
  };
  put('PRO', 'black', 7.6, -20.2, 2.4, 23.6); put('TRACK', 'black', 7.6, -16.2, -7.6, 36.4); put('WHEELS', 'bold', 2.8, 3.4, -12.6, 16);
  return out;
}

function valve() {
  const at = (SPOKE0 + 224.5) * RAD;
  const rubber = lathe(outlineProfile(filleted([[8.2, -4, 0], [8.2, 2.2, 1.4], [5.6, 4.4, 2], [4.4, 15, 0.8], [0.01, 15.2, 0]], 15), -1), 28);
  const tip = lathe(outlineProfile(filleted([[4, 13, 0], [4, 23, 0.7], [2.6, 23.2, 0.4], [2.4, 21.5, 0.2], [0.01, 21.5, 0]], 18), -1), 28);
  const lean = (m) => { // stem leans toward the axis, as fitted
    const c = Math.cos(0.3), s = Math.sin(0.3), r = (v, o) => { const w = []; for (let i = 0; i < v.length; i += 3) { const x = v[i] * c - v[i + 2] * s, z = v[i] * s + v[i + 2] * c; const X = x + o * 202.5; w.push(X * Math.cos(at) - v[i + 1] * Math.sin(at), X * Math.sin(at) + v[i + 1] * Math.cos(at), z + o * 62.6); } return w; };
    return { ...m, pos: r(m.pos, 1), nor: r(m.nor, 0) };
  };
  return [lean(rubber), lean(tip)];
}

/** Cast lettering in two of the flange panels, tops outward, and the JWL mark beside the valve. */
function castLettering() {
  const out = empty(), dirt = empty();
  for (const [word, window, wide] of [['PRO TRACK', 7, 60], ['MOTORSPORT', 1, 70]]) {
    const mid = (SPOKE0 + 15 + window * 30) * RAD, { shapes, width } = text(word, 'bold', 6.2, { spacing: 0.7, detail: 4 }), k = wide / width;
    const place = (x, y, h) => { const r = 220.3 + y, a = mid + ((x - width / 2) * k) / 223.4; return [r * Math.cos(a), r * Math.sin(a), flangeFloor(r) + h]; };
    append(out, raised(shapes, place, { height: 1.15, bevel: 0.12, sink: 0.4, edge: 4, triangulate: text.triangulate }));
    // the dirt that sits round the foot of every letter
    append(dirt, raised(shapes, place, { height: 0.2, bevel: 0.05, sink: 0.3, edge: 4, grow: 0.5, triangulate: text.triangulate }));
  }
  const { shapes, width } = text('JWL', 'rounded', 6.4, { spacing: -0.4, detail: 3 }), mid = (SPOKE0 + 15 + 210 + 7.6) * RAD, slope = (ledgeFront(208) - ledgeFront(200)) / 8, c = 1 / Math.hypot(1, slope);
  append(out, raised(shapes, (x, y, h) => { const r = 206.2 - y, a = mid - (x - width / 2) / 203, n = h * c; return [(r - n * slope) * Math.cos(a), (r - n * slope) * Math.sin(a), ledgeFront(r) + n]; }, { height: 0.7, bevel: 0.25, sink: 0.5, edge: 4, triangulate: text.triangulate }));
  return [out, dirt];
}

export function buildRim() {
  const [rubber, tip] = valve(), [inside, flange] = barrel(), [letters, dirt] = castLettering();
  return [['rim', append(append(body(), letters), flange)], ['grime', dirt, 'letter_dirt'], ['rim_inner', inside, 'barrel'], ['rubber', rubber, 'valve'], ['brass', tip, 'valve_tip']];
}
/** Studs belong to the hub, so they stay when the wheel comes off. */
export function buildStuds() {
  const s = nut()[1], line = [[5.9, -14, 0]]; for (let z = -13; z < 13; z += 1.5) line.push([5.9, z, 0.1], [5.2, z + 0.75, 0.1]); line.push([5.9, 13, 0]);
  const one = append({ ...s, pos: [...s.pos], nor: [...s.nor], index: [...s.index] }, lathe(outlineProfile(filleted(line, 40), -1), 24)), studs = empty();
  for (let i = 0; i < 4; i++) { const a = (SPOKE0 + 90 * i) * RAD; append(studs, moved(one, 50 * Math.cos(a), 50 * Math.sin(a), 47.2)); }
  return [['stud', studs, 'studs']];
}
export function buildNuts() {
  const nuts = empty(), [n] = nut();
  for (let i = 0; i < 4; i++) { const a = (SPOKE0 + 90 * i) * RAD, u = 50 * Math.cos(a), v = 50 * Math.sin(a); append(nuts, moved(n, u, v, 47.2)); }
  return [['paint_black', nuts]];
}
export function buildCap() {
  const [face, ring] = cap();
  return [['carbon', face], ['paint_black', ring, 'ring'], ['decal_silver', capMark(), 'logo']];
}
export { wheelField };
