// Red Sabelt harness for one seat, fastened over the empty seat the way it hangs in the photo of 1 October 2026.
// Six straps with real thickness, chrome adjusters, camlock buckle, yellow and white labels. Seat frame, millimetres.
import { NODES, R as TUBE } from '../cage/cage-data.mjs';
import { SEATS, SLOTS, hit } from './seat.mjs';
import { add, arc, clamp, cross, dot, mix, plate, raised, rounded, sub, text, tube, turned, unit } from './kit.mjs';

/** Height of the floor at the door side belt anchors, measured on rear_floor.glb: the same on both sides. */
const FLOOR = 214;
const THICK = 2.4, D = Math.PI / 180;
const smooth = (x) => { const f = clamp(x, 0, 1); return f * f * (3 - 2 * f); };

/** Strap along points { p, w: direction of its width, width }. Gives at(s, u, h): s along in mm, u across, h above the face. */
function strap(points, step = 5) {
  const n = points.length, T = [0]; for (let i = 1; i < n; i++) T.push(T[i - 1] + Math.max(0.5, Math.hypot(...sub(points[i].p, points[i - 1].p))));
  const channel = (get) => { const y = points.map(get), m = new Array(n).fill(0); for (let i = 0; i < n; i++) { if (i === 0 || i === n - 1) { const a = i ? n - 2 : 0; m[i] = (y[a + 1] - y[a]) / (T[a + 1] - T[a]); } else { const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i], d0 = (y[i] - y[i - 1]) / h0, d1 = (y[i + 1] - y[i]) / h1; m[i] = (d0 * h1 + d1 * h0) / (h0 + h1); } } return (x) => { let i = 0; while (i < n - 2 && x > T[i + 1]) i++; const h = T[i + 1] - T[i], f = clamp((x - T[i]) / h, 0, 1), g = 1 - f; return y[i] * (1 + 2 * f) * g * g + m[i] * h * f * g * g + y[i + 1] * f * f * (3 - 2 * f) - m[i + 1] * h * f * f * g; }; };
  const px = [0, 1, 2].map((k) => channel((q) => q.p[k])), wx = [0, 1, 2].map((k) => channel((q) => q.w[k])), width = channel((q) => q.width ?? 75), len = T[n - 1], count = Math.ceil(len / step), rows = [];
  for (let i = 0; i <= count; i++) { const x = (len * i) / count, p = px.map((f) => f(x)), t = unit(sub(px.map((f) => f(Math.min(len, x + 0.5))), px.map((f) => f(Math.max(0, x - 0.5))))); let w = wx.map((f) => f(x)); w = unit(add(w, t, -dot(w, t))); rows.push({ p, t, w, n: unit(cross(t, w)), half: width(x) / 2 }); }
  const L = [0]; for (let i = 1; i <= count; i++) L.push(L[i - 1] + Math.hypot(...sub(rows[i].p, rows[i - 1].p)));
  const frame = (s) => { let i = 0; while (i < count - 1 && s > L[i + 1]) i++; const f = (s - L[i]) / (L[i + 1] - L[i] || 1), a = rows[i], b = rows[i + 1]; return { p: mix(a.p, b.p, f), t: unit(mix(a.t, b.t, clamp(f, 0, 1))), w: unit(mix(a.w, b.w, clamp(f, 0, 1))), n: unit(mix(a.n, b.n, clamp(f, 0, 1))), half: mix([a.half], [b.half], clamp(f, 0, 1))[0] }; };
  return { rows, L, length: L[count], frame, at: (s, u, h = 0) => { const q = frame(s); return add(add(q.p, q.w, u), q.n, h + THICK / 2); }, sOf: (p) => { let b = 0, d = 1e9; rows.forEach((r, i) => { const e = Math.hypot(...sub(r.p, p)); if (e < d) { d = e; b = i; } }); return L[b]; } };
}
/** Skin of a strap: flat woven faces, rounded selvedges, closed ends. from and to cut it. */
function weave(model, name, S, { from = 0, to = S.length, thick = THICK, cup = 0 } = {}) {
  const m = model.part(name, 'webbing'), prof = [], e = thick / 2;
  for (let k = 0; k <= 10; k++) prof.push([(k / 10) * 2 - 1, 1, 0]); for (const a of [60, 30, 0, -30, -60]) prof.push([1, Math.sin(a * D), Math.cos(a * D)]); for (let k = 0; k <= 10; k++) prof.push([1 - (k / 10) * 2, -1, 0]); for (const a of [-60, -30, 0, 30, 60]) prof.push([-1, Math.sin(a * D), -Math.cos(a * D)]);
  const list = []; for (const s of [from, ...S.L.filter((x) => x > from + 1 && x < to - 1), to]) list.push({ s, ...S.frame(s) });
  const rows = list.map((q) => prof.map(([u, h, side]) => { const x = u * (q.half - e) + side * e, c = cup * (u * u - 0.33); return { p: add(add(q.p, q.w, x), q.n, h * e + c), n: unit(add(add(q.n.map((v) => v * (side ? h : Math.sign(h))), q.w, side), q.w, side ? 0 : (-2 * cup * u) / q.half * Math.sign(h))), uv: [x + h * 2, q.s] }; }));
  model.grid(m, rows, { closed: true });
  for (const [r, q, d] of [[rows[0], list[0], -1], [rows.at(-1), list.at(-1), 1]]) { const c = model.vertex(m, q.p, q.t.map((v) => v * d)), ids = r.map((v) => model.vertex(m, v.p, q.t.map((x) => x * d))); ids.forEach((id, i) => model.tri(m, c, id, ids[(i + 1) % ids.length])); }
}
const stitch = (model, S, pts, h = 0.15) => { const m = model.part('harness_stitching', 'webbing_thread'); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 4.2)); for (let k = 0; k < n; k++) { const q = [0.08, 0.5, 0.92].map((f, j) => { const c = mix(a, b, (k + f) / n); return S.at(c[0], c[1], j === 1 ? h + 0.35 : h - 0.2); }); tube(model, m, q, 0.45, { sides: 5, caps: false }); } } };
/** Box and cross, the way the load bearing seams are sewn. */
const boxed = (model, S, s0, s1, half, h) => { stitch(model, S, [[s0, -half], [s1, -half], [s1, half], [s0, half], [s0, -half], [s1, half]], h); stitch(model, S, [[s1, -half], [s0, half]], h); stitch(model, S, [[s0 + 3, -half + 3], [s1 - 3, -half + 3], [s1 - 3, half - 3], [s0 + 3, half - 3], [s0 + 3, -half + 3]], h); };
const word = (str, cap) => { const t = text(str, 'italic', cap); return { t, shift: (dx, dy) => t.shapes.map((q) => ({ outer: q.outer.map(([x, y]) => [x + dx, y + dy]), holes: q.holes.map((r) => r.map(([x, y]) => [x + dx, y + dy])) })) }; };

/** Ring moved outwards by d (inwards if negative). */
const wider = (ring, d) => { const n = ring.length, area = ring.reduce((s, p, i) => { const q = ring[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), g = area > 0 ? d : -d; return ring.map((p, i) => { const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], u = unit([p[0] - a[0], p[1] - a[1], 0]), v = unit([b[0] - p[0], b[1] - p[1], 0]), m = unit([u[1] + v[1], -u[0] - v[0], 0]), l = g / Math.max(m[0] * v[1] - m[1] * v[0], 0.5); return [p[0] + m[0] * l, p[1] + m[1] * l]; }); };
/** A label's colours lie side by side, never one on top of the other: the packer thins the triangles, and a full layer underneath would show through.
 *  The ground gets a hole under every letter, smaller than the letter by lap, and islands where the letter has holes. */
const ground = (outer, letters, lap) => [{ outer, holes: letters.map((q) => wider(q.outer, -lap)) }, ...letters.flatMap((q) => q.holes.map((r) => ({ outer: wider(r, lap), holes: [] })))];
/** Yellow Sabelt label: thin white edge, letters stacked down the strap, broader and more slanted than the typeface they start from. */
function label(model, S, s0, s1) {
  const mid = (s0 + s1) / 2, L = s1 - s0, on = (x, y, h) => S.at(mid - y, x, h + 0.1), o = { sink: 0.1, triangulate: text.triangulate, edge: 6 }, black = model.part('harness_labels', 'label_black');
  const place = [0.172, 0.312, 0.442, 0.562, 0.69, 0.825];
  const letters = [...'Sabelt'].flatMap((c, i) => {
    const { t } = word(c, 27.5), wide = 'lt'.includes(c) ? 1.3 : 1.2, lean = ([x, y]) => [x * wide + y * 0.1, y], all = t.shapes.flatMap((q) => q.outer.map(lean)), mm = (k) => { const v = all.map((p) => p[k]); return (Math.min(...v) + Math.max(...v)) / 2; }, cx = mm(0), cy = mm(1), y = L * (0.5 - place[i]), to = (p) => { const q = lean(p); return [q[0] - cx, q[1] - cy + y]; };
    return t.shapes.map((q) => ({ outer: q.outer.map(to), holes: q.holes.map((r) => r.map(to)) }));
  });
  model.take(model.part('harness_labels', 'label_white'), raised([{ outer: rounded(41, L, 0.8, 2), holes: [rounded(39.3, L - 1.2, 0.5, 2)] }], on, { ...o, height: 0.7, bevel: 0.12 }));
  model.take(model.part('harness_labels', 'label_yellow'), raised(ground(rounded(39.7, L - 0.8, 0.6, 2), letters, 0.35), on, { ...o, height: 0.85, bevel: 0.1 }));
  model.take(black, raised(letters, on, { ...o, height: 1.03, bevel: 0.08 }));
  const dot = [14.5, L * (0.5 - 0.8)]; model.take(black, raised([{ outer: arc(...dot, 1.9, 0, 342, 19), holes: [arc(...dot, 1.45, 0, 342, 19)] }, { outer: arc(...dot, 0.7, 0, 330, 11), holes: [] }], on, { ...o, height: 1.03, bevel: 0.04 }));
}
/** Small white maker's tag, sewn across the strap. */
function tag(model, S, s, u, turn = 0, h = 0.1) {
  const c = Math.cos(turn), k = Math.sin(turn), on = (x, y, z) => S.at(s + x * k - y * c, u + x * c + y * k, z + h), o = { sink: 0.1, triangulate: text.triangulate, edge: 3 };
  const { t, shift } = word('Sabelt', 6.4), marks = [...shift(-t.width / 2, -1), { outer: [[-13, -4.6], [13, -4.6], [13, -3.8], [-13, -3.8]], holes: [] }];
  model.take(model.part('harness_labels', 'label_white'), raised(ground(rounded(38, 15, 0.8, 2), marks, 0.15), on, { ...o, height: 0.5, bevel: 0.05 }));
  model.take(model.part('harness_labels', 'label_black'), raised(marks, on, { ...o, height: 0.65, bevel: 0.05 }));
}
/** Chrome three bar adjuster with its pull lip, lying on the strap at s. down: which way the lip points along the strap. */
function adjuster(model, S, s, { down = 1, tilt = 14, lift = 4 } = {}) {
  const q = S.frame(s), t = q.t.map((v) => v * down), a = tilt * D, T = add(t.map((v) => v * Math.cos(a)), q.n, Math.sin(a)), N = add(q.n.map((v) => v * Math.cos(a)), t, -Math.sin(a)), o = add(q.p, q.n, lift), W = S.frame(s).w;
  const on = (x, y, h) => add(add(add(o, W, x), T, y), N, h), chrome = model.part('harness_metal', 'chrome'), half = q.half + 7;
  const lip = [[half - 3, -17], [half, -14], [half, 9], [half - 3, 12], [30, 12], [25, 24], [22, 26], [-22, 26], [-25, 24], [-30, 12], [-half + 3, 12], [-half, 9], [-half, -14], [-half + 3, -17]];
  plate(model, chrome, lip, [rounded(2 * q.half + 3, 12, 2, 3).map(([x, y]) => [x, y - 7]), rounded(34, 6.5, 2, 3).map(([x, y]) => [x, y + 17])], on, 2.6, 0.6);
  // Upturned cheeks at both ends keep the strap from wandering.
  for (const e of [1, -1]) plate(model, chrome, [[-15, 0], [9, 0], [7, 8], [2, 11], [-9, 11], [-13, 8]], [], (y, z, h) => on(e * (half - 1.4 + h * 0.9), y, z), 2.4, 0.5);
  // The webbing folded over the middle bar.
  const roll = Array.from({ length: 15 }, (_, i) => { const f = (i / 14) * 330 - 75; return { p: on(0, -7 + 6.5 * Math.cos(f * D), 2.4 + 5 * Math.sin(f * D)), w: W, width: 2 * q.half - 1 }; }); weave(model, 'harness_straps', strap(roll, 1.6));
  const say = word('Sabelt', 4.6); model.take(model.part('harness_labels', 'label_black'), raised(say.shift(-say.t.width / 2, -2.3), (x, y, h) => on(x, 9 - y, h), { height: 1.5, bevel: 0.05, sink: 0, triangulate: text.triangulate }));
}

// ---------- Buckle ----------
const BUCKLE = { c: [0, 377, -236], n: unit([0, 0.89, 0.46]) };
BUCKLE.x = [1, 0, 0]; BUCKLE.y = unit(cross(BUCKLE.n, BUCKLE.x)); // x to the car's left, y towards the backrest
const onBuckle = (x, y, h) => add(add(add(BUCKLE.c, BUCKLE.x, x), BUCKLE.y, y), BUCKLE.n, h);
function buckle(model) {
  const metal = model.part('harness_buckle', 'steel'), chrome = model.part('harness_buckle_rim', 'chrome');
  turned(model, metal, [[27, -11], [30, -10], [31.5, -8], [31.5, 1.5], [30, 3.5]], onBuckle, 56); turned(model, chrome, [[30, 3.5], [27.8, 4.6], [27.2, 3.8]], onBuckle, 56);
  turned(model, metal, [[27.2, 3.8], [26.6, 7], [25, 9], [17, 10.4], [16, 10.4], [15.2, 11.6], [13.4, 12.2], [13, 11.7]], onBuckle, 56);
  turned(model, model.part('harness_labels', 'label_yellow'), [[13, 11.7], [12.6, 12], [0.01, 12.5]], onBuckle, 40);
  const say = word('Sabelt', 5.2); model.take(model.part('harness_labels', 'label_black'), raised(say.shift(-say.t.width / 2, -1.6), onBuckle, { height: 12.75, bevel: 0.05, sink: -11.5, triangulate: text.triangulate }));
  // Turn lever: a raised thumb rib towards the lap, and four rivets.
  const lever = Array.from({ length: 9 }, (_, i) => { const y = -13 - i * 2.7; return arc(0, 0, 1, 0, 180, 12).map(([c, s]) => onBuckle(c * (8.5 - i * 0.25), y, 8 + s * (4.6 * Math.sin(Math.PI * clamp((i + 0.6) / 9.2, 0, 1)) ** 0.5))); });
  model.skin(metal, lever, { outside: () => BUCKLE.n });
  for (const a of [45, 135, 200, 340]) turned(model, chrome, [[2.6, 0], [2.6, 0.7], [1.8, 1.5], [0.01, 1.8]], (x, y, h) => onBuckle(21.5 * Math.cos(a * D) + x, 21.5 * Math.sin(a * D) + y, 9.3 + h), 16);
}
/** Forked tongue: slim neck in the buckle, two curved horns like a bull's head. The sewn end of a strap sits between them. a: direction in the buckle plane, degrees from +x. */
function tongue(model, a, half) {
  const c = Math.cos(a * D), s = Math.sin(a * D), on = (x, y, h) => onBuckle(c * y - s * x, s * y + c * x, h - 2.5), k = half;
  // Horn: a middle line that swings out and then up, with a width that runs out to a rounded tip.
  const spine = [[3, 31, 5.6], [8.5, 39, 3.9], [k * 0.8, 42.6, 3.2], [k + 2.6, 48, 2.9], [k + 5, 56.5, 1.8]], fine = []; for (let i = 0; i < spine.length - 1; i++) for (let q = 0; q < 5; q++) { const at = (n) => spine[clamp(n, 0, spine.length - 1)], f = q / 5, [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; fine.push(p1.map((v, n) => 0.5 * (2 * v + (p2[n] - p0[n]) * f + (2 * p0[n] - 5 * v + 4 * p2[n] - p3[n]) * f * f + (3 * v - p0[n] - 3 * p2[n] + p3[n]) * f ** 3))); } fine.push(spine.at(-1));
  const edge = (sg) => fine.map((p, i) => { const q = fine[Math.max(0, i - 1)], r = fine[Math.min(fine.length - 1, i + 1)], l = Math.hypot(r[0] - q[0], r[1] - q[1]); return [p[0] + (sg * (r[1] - q[1]) / l) * p[2], p[1] - (sg * (r[0] - q[0]) / l) * p[2]]; });
  const tip = fine.at(-1), low = edge(1).slice(3), high = edge(-1).filter(([x]) => x > 2.5), right = [[6.2, 24], [6.2, 31], ...low, [tip[0] + 0.9, tip[1] + 1.6], [tip[0] - 0.9, tip[1] + 1.7], ...high.reverse()], outer = [...right, ...right.slice().reverse().map(([x, y]) => [-x, y])];
  plate(model, model.part('harness_metal', 'chrome'), outer, [], on, 2.8, 0.5);
  return { dir: add(BUCKLE.x.map((v) => v * c), BUCKLE.y, s), across: add(BUCKLE.x.map((v) => -v * s), BUCKLE.y, c), end: on(0, 50, 0.6) };
}

export function buildHarness(model, side) {
  const [seatX, seatZ] = SEATS[side], strapName = 'harness_straps';
  const front = (x, y) => hit(x, y).p[2], floor = (x, z) => hit(x, z, true).p[1];
  buckle(model);

  // ---------- Shoulder straps ----------
  for (const s of [1, -1]) {
    const T = tongue(model, 90 - s * 29, 17.5), slot = SLOTS.shoulder[s > 0 ? 0 : 1];
    const lane = (y) => { const k = [[353, 28], [400, 42], [450, 60], [505, 74], [585, 86], [700, 95], [860, 103]]; let i = 0; while (i < k.length - 2 && y > k[i + 1][0]) i++; const f = (y - k[i][0]) / (k[i + 1][0] - k[i][0]); return k[i][1] + (k[i + 1][1] - k[i][1]) * f; };
    // Height over the backrest: the strap rests on the pads, and spans the hollow of the back half way like slack webbing does.
    const ys = []; for (let y = 846; y >= 415; y -= 14) ys.push(y);
    const rest = ys.map((y) => { const x = lane(y), a = front(s * (x + 36), y), b = front(s * Math.max(3, x - 36), y), c = front(s * x, y); return { y, x, z: Math.max(c, (a + b) / 2) + 4.5, tilt: (a - b) / (2 * 36) }; });
    const end = T.end, hull = rest.map((r) => { let best = r.z; for (const a of rest) if (a.y > r.y) for (const b of [...rest, { y: end[1], z: end[2] }]) if (b.y < r.y) best = Math.max(best, a.z + ((b.z - a.z) * (a.y - r.y)) / (a.y - b.y)); return best; });
    let z = rest.map((r, i) => r.z + 0.55 * (hull[i] - r.z)); for (let k = 0; k < 6; k++) z = z.map((v, i) => Math.max(rest[i].z, (z[Math.max(0, i - 1)] + 2 * v + z[Math.min(z.length - 1, i + 1)]) / 4));
    let tilt = rest.map((r) => r.tilt); for (let k = 0; k < 40; k++) tilt = tilt.map((v, i) => (tilt[Math.max(0, i - 1)] + 2 * v + tilt[Math.min(tilt.length - 1, i + 1)]) / 4);
    // Slack webbing sits a little askew in the slot, so it leaves almost level and both edges run straight.
    const slotW = [0.987, 0.16, 0], W = (i) => { const w = unit([1, 0, s * tilt[i]]); return unit(mix(w, [Math.abs(slotW[0]), -s * Math.abs(slotW[1]), 0], smooth((ys[i] - 806) / 38))); };
    const sw = [Math.abs(slotW[0]), -s * Math.abs(slotW[1]), 0], over = (dy, z) => ({ p: [s * 103, 872 + dy, z], w: sw });
    const zs = rest[0].z, back = -596;
    // Behind the seat: through the slide, round the harness bar of the cage and back to the slide.
    const barX = s * 103 + seatX, f = Math.abs(barX) / NODES.hoopKink[0], O = [mix([NODES.frontCross[1]], [NODES.hoopKink[1]], f)[0], mix([NODES.frontCross[2]], [NODES.hoopKink[2]], f)[0] - seatZ], r = TUBE.bar + THICK / 2 + 1;
    const gap = back - O[1], S0 = gap > 60 ? [mix([872], [O[0]], 0.42)[0], mix([back], [O[1]], 0.46)[0]] : [O[0] - 52, Math.min(back - 6, O[1] + 4)], d = [O[0] - S0[0], O[1] - S0[1]], dist = Math.hypot(...d), base = Math.atan2(d[0], -d[1]), off = Math.acos(r / dist);
    // Angles on the bar, 0 points to the rear, 90 up.
    const P = (deg) => ({ p: [s * 103, O[0] + r * Math.sin(deg), O[1] - r * Math.cos(deg)], w: [1, 0, 0] }), a0 = base + Math.PI - off, a1 = base - Math.PI + off, loop = Array.from({ length: 15 }, (_, i) => P(a0 + ((a1 - a0) * i) / 14));
    const nd = unit([0, -d[1], d[0]]).map((v) => v * 2.6), up = nd[1] < 0 ? nd.map((v) => -v) : nd, S1 = [s * 103, S0[0], S0[1]];
    const path = [{ p: add(S1, up, -1), w: [1, 0, 0] }, ...loop.slice().reverse(), { p: add(S1, up, 1), w: [1, 0, 0] }, ...(gap > 60 ? [{ p: [s * 103, 876, back - 14], w: unit(mix([1, 0, 0], sw, 0.7)) }] : [{ p: [s * 103, 874, back - 9], w: unit(mix([1, 0, 0], sw, 0.8)) }]), over(-6, back + 14), over(-7, (zs + back) / 2), over(-6, zs - 27), over(-7, zs - 12), over(-12, zs - 3), ...ys.slice(0).map((y, i) => ({ p: [s * rest[i].x, y, z[i]], w: W(i) }))];
    const cut = ys.findIndex((y) => y < 498), upper = strap([...path.slice(0, path.length - ys.length + cut + 1)]), adj = upper.length;
    weave(model, strapName, upper, { to: adj - 3 });
    // Doubled end above the adjuster, sewn down.
    const dbl = strap(upper.rows.filter((_, i) => upper.L[i] > adj - 62).map((q) => ({ p: add(q.p, q.n, THICK + 0.2), w: q.w, width: 74 }))); weave(model, strapName, dbl); boxed(model, dbl, 6, 40, 30, 0);
    const lab = upper.sOf([s * 100, 812, front(s * 100, 812)]); label(model, upper, lab, lab + 222);
    // Lower half: up from the tongue, through the adjuster, the loose end lies back over it.
    const lowPts = [...ys.slice(cut - 1).map((y, i) => ({ p: [s * rest[cut - 1 + i].x, y, z[cut - 1 + i]], w: W(cut - 1 + i), width: 75 })).filter((q) => Math.hypot(...sub(q.p, T.end)) > 48), { p: add(add(T.end, T.dir, 16), BUCKLE.n, 0.5), w: unit(mix(T.across.map((v) => v * -1), [1, 0, 0], 0.15)), width: 54 }, { p: add(T.end, BUCKLE.n, 1), w: T.across.map((v) => -v), width: 46 }];
    const lower = strap(lowPts); weave(model, strapName, lower);
    const tail = strap(lower.rows.filter((_, i) => lower.L[i] > 6 && lower.L[i] < 130).map((q, i, l) => { const g = i / (l.length - 1); return { p: add(add(q.p, q.n, 3.4 + 5 * g ** 2), q.w, s * 11 * g), w: unit(add(q.w, q.t, -s * 0.12 * g)), width: 75 }; })); weave(model, strapName, tail, { cup: 0.8 }); stitch(model, tail, [[tail.length - 5, -33], [tail.length - 5, 33]]);
    boxed(model, lower, lower.length - 48, lower.length - 20, 20, 0); tag(model, lower, Math.min(100, lower.length - 60), -s * 28, Math.PI / 2);
    adjuster(model, upper, adj - 2, {});
    // Rear slide and the rolled up spare webbing, tied on.
    const slide = { p: S1, t: unit([0, d[0], d[1]]), n: unit(up) }, on = (x, y, h) => add(add(add(slide.p, [1, 0, 0], x), slide.t, y), slide.n, h);
    plate(model, model.part('harness_metal', 'chrome'), rounded(92, 40, 3, 3), [rounded(78, 11, 2, 3).map(([x, y]) => [x, y + 8.5]), rounded(78, 11, 2, 3).map(([x, y]) => [x, y - 8.5])], on, 2.6, 0.5);
    weave(model, strapName, strap(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 300 - 60; return { p: on(0, 7 * Math.cos(a * D), 1.8 + 4.6 * Math.sin(a * D)), w: [1, 0, 0], width: 74 }; }), 1.6));
    if (gap > 60) { const c = on(0, 40, 25), turns = 3.6; weave(model, strapName, strap([...Array.from({ length: 54 }, (_, i) => { const g = i / 53, a = -90 - turns * 360 * (1 - g), q = 9 + (THICK + 0.7) * turns * g; return { p: add(add(c, slide.t, q * Math.cos(a * D)), slide.n, q * Math.sin(a * D)), w: [1, 0, 0], width: 74 }; }), { p: on(0, 16, 4), w: [1, 0, 0], width: 74 }, { p: on(0, 6, 4), w: [1, 0, 0], width: 74 }], 3)); const tie = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * 360; return add(add(on(12, 40, 25), slide.t, 21.5 * Math.cos(a * D)), slide.n, 22 * Math.sin(a * D)); }); tube(model, model.part('harness_ties', 'black_plastic'), tie, 1.1, { sides: 6, closed: true }); }
    else weave(model, strapName, strap([{ p: on(0, 4, 5), w: [1, 0, 0], width: 74 }, { p: on(0, -12, 6), w: [1, 0, 0], width: 74 }, { p: on(0, -30, 4), w: [1, 0, 0.05], width: 74 }, { p: on(0, -52, 0), w: [1, 0, 0.1], width: 74 }]), { cup: 1 });
  }

  // ---------- Lap straps ----------
  const outer = side === 'l' ? 1 : -1;
  for (const s of [1, -1]) {
    const T = tongue(model, 90 - s * 94, 19), slot = SLOTS.lap[s > 0 ? 0 : 1], u = [0, 0.29, -0.957], wide = T.across.map((v) => v * (dot(T.across, u) > 0 ? 1 : -1));
    const safe = (x, y, z) => { let top = -1e9; for (const e of [-34, 0, 34]) top = Math.max(top, floor(s * x, z + e * u[2]) - e * u[1]); return [s * x, Math.max(y, top + 4), z]; };
    const lie = [{ p: add(T.end, BUCKLE.n, 1), w: wide, width: 46 }, { p: add(add(T.end, T.dir, 16), BUCKLE.n, 1.5), w: wide, width: 56 }, { p: safe(98, 362, -226), w: unit(mix(wide, u, 0.35)) }, { p: safe(130, 374, -207), w: unit(mix(wide, u, 0.75)) }, { p: safe(160, 394, -184), w: u }, { p: [s * 185, 414, -161], w: u }, { p: [s * 206, 422, -157], w: u }];
    const turn = (list) => strap(s > 0 ? list : list.map((q) => ({ ...q, w: q.w.map((v) => -v) }))), V = (x, y, z) => unit([s * x, y, z]), chrome = model.part('harness_metal', 'chrome');
    if (s === outer) {
      // Door side, as in the photos: out under the rim, forward and down across the lettering to the adjuster. The free end lies back over it, a short piece runs on to the floor.
      const run = turn([...lie, { p: [s * 230, 419, -158], w: V(0.1, 0.05, -1) }, { p: [s * 249, 398, -154], w: V(0.02, 0.02, -1) }, { p: [s * 256, 366, -140], w: V(0.04, -0.08, -0.99) }, { p: [s * 258, 330, -114], w: V(0.08, -0.14, -0.98) }, { p: [s * 259, 296, -88], w: V(0.06, -0.15, -0.98) }]);
      weave(model, strapName, run, { cup: 0.6 }); boxed(model, run, 24, 58, 25, 0); tag(model, run, 80, 0, s > 0 ? Math.PI : 0);
      adjuster(model, run, run.length - 1, { tilt: 4, lift: 5 });
      const free = turn([{ p: [s * 243, 404, -206], w: V(0.6, -0.03, -0.8) }, { p: [s * 256, 390, -188], w: V(0.55, -0.08, -0.83) }, { p: [s * 268, 362, -157], w: V(0.36, -0.12, -0.92) }, { p: [s * 270, 332, -126], w: V(0.2, -0.14, -0.97) }, { p: [s * 269, 303, -96], w: V(0.08, -0.15, -0.98) }]);
      weave(model, strapName, free, { cup: 1.2 }); stitch(model, free, [[5, -33], [5, 33]]);
      const under = turn([{ p: [s * 255, 300, -92], w: V(0.05, -0.15, -0.98), width: 74 }, { p: [s * 256, 272, -74], w: V(0.03, -0.12, -0.98), width: 72 }, { p: [s * 257, FLOOR + 46, -60], w: V(0, -0.08, -1), width: 54 }, { p: [s * 258, FLOOR + 27, -54], w: V(0, -0.05, -1), width: 40 }]);
      weave(model, strapName, under);
      const c = [s * 258, FLOOR + 17, -52], eye = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * 2 * Math.PI; return [c[0], c[1] + 11 * Math.sin(a), c[2] + 13 * Math.cos(a)]; });
      tube(model, chrome, eye, 3.6, { sides: 10, closed: true }); turned(model, chrome, [[12, 0.4], [12, 2.6], [8, 2.8], [8, 6], [0.01, 6.6]], (x, y, h) => [c[0] + x, FLOOR + h, c[2] + y], 24);
    } else {
      // Tunnel side: straight down between shell and console, clipped to the side mount.
      const run = turn([...lie, { p: [s * 224, 419, -157], w: V(0, 0.2, -0.98) }, { p: [s * 230.5, 402, -155], w: V(0, 0.12, -0.99) }, { p: [s * 231.5, 384, -154], w: V(0, 0.05, -1), width: 72 }, { p: [s * 230.5, 362, -154], w: V(0, 0, -1), width: 58 }, { p: [s * 229.5, 334, -154], w: V(0, 0, -1), width: 42 }]);
      weave(model, strapName, run, { cup: 0.4 }); boxed(model, run, 24, 58, 25, 0); tag(model, run, 80, 0, s > 0 ? Math.PI : 0);
      const on = (x, y, h) => [s * (228 + h), 321 + y, -154 + x]; plate(model, chrome, [...arc(18, 14, 5, 0, 90, 4), ...arc(-18, 14, 5, 90, 180, 4), ...arc(-9, -10, 7, 180, 270, 4), ...arc(9, -10, 7, 270, 360, 4)], [rounded(36, 5, 2, 3).map(([x, y]) => [x, y + 11])], on, 3, 0.5);
      turned(model, model.part('harness_metal', 'chrome'), [[8, 1.5], [8, 5], [6.6, 6.2], [0.01, 6.2]], (x, y, h) => on(x, y - 6, h), 6);
    }
  }

  // ---------- Crotch straps ----------
  for (const s of [1, -1]) {
    const T = tongue(model, 270 + s * 29, 13), wide = T.across.map((v) => v * (T.across[0] > 0 ? 1 : -1)), lay = s > 0 ? 2.8 : 0;
    const rest = (x, z) => [s * x, Math.max(...[-22, 0, 22].flatMap((e) => [z - 14, z, z + 14].map((q) => floor(s * x + e, q)))) + 2.5 + lay, z];
    const over = (p) => [p[0], Math.max(p[1], ...[-20, 0, 20].map((e) => floor(p[0] + e, p[2]) + 3)), p[2]], c = SLOTS.crotch[0], pts = [{ p: add(T.end, BUCKLE.n, 1), w: wide, width: 33 }, { p: over(add(add(T.end, T.dir, 11), BUCKLE.n, 2)), w: wide, width: 40 }, { p: rest(29, -160), w: unit([1, 0, s * 0.2]), width: 50 }, { p: rest(23, -112), w: unit([1, 0, s * 0.18]), width: 50 }, { p: rest(16, -66), w: unit([1, 0, s * 0.1]), width: 50 }, { p: add(rest(11, -32), [0, 1, 0], 3), w: [1, 0, 0], width: 50 }, { p: add(add(c.c, c.a, 1), [s * 9, 0, 0], 1).map((v, k) => (k === 2 ? v - lay * 0.9 : v)), w: [1, 0, 0], width: 50 }, { p: add(add(c.c, c.a, -26), [s * 9, 0, 0]).map((v, k) => (k === 2 ? v - lay * 0.9 : v)), w: [1, 0, 0], width: 50 }];
    const S = strap(pts); weave(model, strapName, S); boxed(model, S, 22, 48, 17, 0); if (s < 0) tag(model, S, 66, 0, 0);
  }
  // Bar over the cushion slot that both crotch straps run round.
  { const c = SLOTS.crotch[0], z0 = -20, y = floor(0, -28) + 12; const bar = [[-41, y, z0], [41, y, z0]]; tube(model, model.part('harness_metal', 'chrome'), bar, 3.2, { sides: 14 }); weave(model, strapName, strap(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * 330 - 60; return { p: [0, y + 5 * Math.sin(a * D), z0 + 5 * Math.cos(a * D)], w: [1, 0, 0], width: 70 }; }), 1.6));
    // The spare end of the right strap: round the bar, folded, and back beside the strap (photo of 1 October).
    const g = (x, z, up) => [x, floor(Math.max(-60, x), z) + up, z], spare = strap([{ p: [-34, y - 6.5, z0 - 2], w: [1, 0, 0.1], width: 50 }, { p: [-34.5, y - 2, z0 + 7.5], w: [1, 0, 0.1], width: 50 }, { p: [-35, y + 7.5, z0 + 3], w: [1, 0, 0.12], width: 50 }, { p: g(-37, z0 - 16, 14), w: unit([1, 0.02, 0.2]), width: 50 }, { p: g(-41, z0 - 44, 9), w: unit([1, 0.05, 0.26]), width: 50 }, { p: g(-47, z0 - 76, 11), w: unit([1, 0.12, 0.3]), width: 50 }]);
    weave(model, strapName, spare, { cup: 1 }); stitch(model, spare, [[spare.length - 5, -21], [spare.length - 5, 21]]); }
}
