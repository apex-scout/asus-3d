// Hub, axle nut, knuckle, strut, spring, arms and drive shaft. Simplified shapes in measured places.
// The car stood on a jack when the arches were scanned, so the hub hung low. What is bolted to the hub moves up with it here,
// the top of each spring stays where the body holds it, and the spring takes up the difference.
import { append, clamp, empty, filleted, lathe, outlineProfile, polygonDistance, RAD, rmax, rmin, SPOKE0, turned } from '../corner/wheel_kit.mjs';
import { add, bar, dot, hexagon, join, path, post, solid, stand, sub, tube, unit, across } from './parts.mjs';

const wheelLathe = (points, sides = 64, deg = 12) => lathe(outlineProfile(filleted(points, deg), -1), sides);
/** Copper grease on the mounting face: a ring, and four fields that stop short of the studs, where the wheel leaves bare metal. */
const grease = (t, inner, outer) => { const m = lathe(outlineProfile([[29, t], [inner, t]], 1), 72); for (let i = 0; i < 4; i++) { const a = (SPOKE0 + 90 * i) * RAD; append(m, lathe(outlineProfile([[inner, t], [outer, t]], 1), 24, a + 16 * RAD, a + 74 * RAD)); } return m; };
/** The screw that holds the rear disc, between two studs. */
const screw = (points) => { const m = wheelLathe(points, 32, 20), a = (SPOKE0 + 38) * RAD; return { ...m, pos: m.pos.map((x, i) => x + [50 * Math.cos(a), 50 * Math.sin(a), 0][i % 3]) }; };
/** In the wheel frame. Turns with the wheel. */
export function buildHub(front) {
  if (front) {
    // a photo: a plain hexagon with a round collar, and the end of the drive shaft with its small square socket sunk inside it
    const nut = { ...hexagon(32, 5) }, end = solid((x, y, t) => rmax(rmax(Math.hypot(x, y) - 9.7, t - 31.4, 0.7), -Math.max(Math.max(Math.abs(x), Math.abs(y)) - 2.3, 30.3 - t), 0.3), [-11, 11, -11, 11, 29.2, 33], 0.4, { angle: 14, shortest: 0.4 }), lift = (m, t) => ({ ...m, pos: m.pos.map((x, i) => (i % 3 === 2 ? x + t : x)) });
    return [
      ['copper', grease(34.06, 35, 65.5), 'grease'], ['cast', wheelLathe([[29, 33.95, 0], [67.6, 33.95, 0]], 96), 'face'],
      ['rust', wheelLathe([[23.4, 20, 0], [23.4, 42.6, 0.8], [27.8, 42.6, 1], [28.3, 35, 1], [30, 34.05, 0]], 72), 'ring'],
      ['zinc', join(wheelLathe([[0.01, 17.6, 0], [23.6, 17.6, 0]], 48), wheelLathe([[0.01, 25.6, 0], [18.6, 25.6, 0], [18.6, 24.4, 0.5], [21, 24, 0.5], [21, 17, 0]], 48), lift(nut, 25), wheelLathe([[10.6, 30, 0], [10.6, 32.4, 0.5], [14.2, 32.4, 0.8], [15.2, 30, 0]], 56)), 'nut'], ['cast', end, 'shaft_end'],
    ];
  }
  return [
    ['copper', join(grease(34.05, 35, 60), screw([[0.01, 33.4, 0], [2.6, 33.4, 0], [3.4, 34.5, 0.3], [6.6, 34.5, 0.6], [7.2, 34, 0]])), 'grease'], ['rust', screw([[6.9, 34.1, 0], [8.2, 34.12, 0]]), 'screw_edge'],
    ['rust', wheelLathe([[23.4, 30, 0], [23.4, 45.4, 0.8], [27.8, 45.4, 1], [28.3, 35, 1], [30, 34.05, 0]], 72), 'ring'],
    ['cast', wheelLathe([[0.01, 27.4, 0], [8, 27.8, 4], [17, 30, 6], [23.6, 34, 0]], 48), 'cap'],
  ];
}

const threaded = (from, to, r, pitch) => { const p = []; for (let z = from; z < to - pitch / 2; z += pitch) p.push([r, z, 0], [r, z + pitch * 0.45, 0.2], [r - 0.9, z + pitch * 0.6, 0.2], [r - 0.9, z + pitch * 0.85, 0.2]); p.push([r, to, 0]); return p; };
/** Spring wire. from, to: heights of the wire centre. closed: turns lying flat at each end. */
function coil(at, n, R, wire, from, to, turns, closedLow, closedHigh) {
  const [u, v] = across(n), N = Math.ceil(turns * 40), pts = [], rise = (q) => (q < closedLow ? 0.16 : q > turns - closedHigh ? 0.27 : 1), smooth = (q) => (rise(q - 0.12) + rise(q) + rise(q + 0.12)) / 3;
  const h = [0]; for (let i = 1; i <= N; i++) h.push(h[i - 1] + smooth((i / N) * turns)); const k = (to - from) / h[N];
  // the closed turns may not cut into each other
  for (let i = 0; i <= N; i++) { const a = (i / N) * turns * 2 * Math.PI; pts.push(add(add(add(at, n, from + h[i] * k), u, R * Math.cos(a)), v, R * Math.sin(a))); }
  return tube(pts, wire, 14);
}
/** Purple KW collar with its notches. z = 0 is the underside. */
function collar(R, h) {
  const m = lathe(outlineProfile(filleted([[24, 0, 0], [R - 3, 0, 1], [R - 3, h * 0.55, 0.5], [R + 1, h * 0.6, 0.8], [R + 1, h, 1], [24, h, 0]], 20), -1), 60), teeth = empty();
  const tooth = solid((x, y, z) => rmax(rmax(Math.abs(x - R + 1.5) - 2.6, Math.abs(y) - 3.6, 0.6), Math.abs(z - h * 0.32) - h * 0.3, 0.6), [R - 6, R + 3, -5, 5, -1, h * 0.7], 0.6, { angle: 25 });
  for (let i = 0; i < 12; i++) append(teeth, turned(tooth, i * 30 * RAD)); return append(m, teeth);
}

/** Front corner in car millimetres, left side. c: the corner frame. */
export function frontGear(c) {
  const [hx, hy, hz] = c.hub, w = (u, v, t) => c.point([u, v, t]);
  // strut: foot is bolted to the knuckle, head to the body. Both from the scans.
  const foot = [hx - 166, hy + 117.5, hz + 13.4], head = [558, 735, 1208], n = unit(sub(head, foot)), at = (h) => add(foot, n, h), turn = (pts, sides, deg) => post(foot, n, pts, sides, deg);
  const seat = 183, top = 283;
  const steel = join(turn([[0.01, -52, 0], [24.6, -52, 2], [24.6, 74, 0.6], [25.8, 75, 0.4], [25.8, 88, 0.4], ...threaded(90, seat - 6, 25.6, 3)], 56, 30));
  const black = join(turn([[0.01, seat, 0], [24.6, seat, 0], [24.6, seat + 24, 2], [27, seat + 28, 2], [27, top - 2, 1], [40, top - 1, 1], [40.5, top + 8, 2], [32, top + 12, 3], [30, top + 44, 3], [46, top + 50, 3], [58, top + 58, 2], [0.01, top + 58, 0]], 56, 20));
  const spring = coil(foot, n, 35.6, 5.7, seat + 5.8, top - 7.2, 6.4, 0.8, 1.9);
  const ring = stand(collar(39.5, 14), at(seat - 14), n);
  // knuckle, in the wheel frame first
  const seg = (p, a, b, ra, rb = ra) => { const d = sub(b, a), q = sub(p, a), f = clamp(dot(q, d) / dot(d, d), 0, 1); return Math.hypot(...q.map((v, k) => v - d[k] * f)) - (ra + (rb - ra) * f); };
  const local = (p) => { const q = sub(p, c.hub); return [dot(q, c.u), dot(q, c.v), dot(q, c.d)]; }, fl = local(at(-40)), fh = local(at(18)), ball = [8, -118, -66], rod = [-128, -34, -72];
  const knuckle = (u, v, t) => {
    const p = [u, v, t], r = Math.hypot(u, v); let d = rmax(r - 54, Math.abs(t + 58) - 25, 5);
    d = rmin(d, seg(p, [0, -30, -58], ball, 24, 17), 14); d = rmin(d, seg(p, [-20, -8, -60], rod, 18, 13), 12);
    d = rmin(d, seg(p, [2, 36, -62], [fl[0], fl[1] - 6, fl[2] + 26], 25, 20), 14); d = rmin(d, rmax(seg(p, fl, fh, 32), Math.max(v - fh[1] - 6, fl[1] - 10 - v), 3), 8);
    for (const s of [-1, 1]) d = rmin(d, seg(p, [34, 30 * s, -56], [112, 56 * s, -46], 14, 12), 10);
    d = rmax(d, 26 - r, 2); return rmax(d, -(seg(p, fl, local(at(60)), 25.2)), 1);
  };
  const block = solid(knuckle, [-150, 135, -145, Math.ceil(fh[1]) + 30, -210, -28], 2, { angle: 10, error: 0.2, shortest: 1.8 }), toCar = (m) => ({ pos: chunk(m.pos, c.point), nor: chunk(m.nor, c.dir), index: m.index });
  const shield = toCar(join(...[1, -1].map((s) => lathe(outlineProfile(filleted([[58, -42, 0], [138, -42, 6], [150, -34, 0]], 12).map(([r, t]) => [r + (s > 0 ? 0 : 0.6), t - (s > 0 ? 0 : 1)]), -s), 90, 100 * RAD, 300 * RAD))));
  // drive shaft, its boot against the hub
  const joint = w(0, 0, -86), inner = [262, 292, hz - 16], sd = unit(sub(inner, joint)), pleat = [[0.01, -8, 0], [44, -8, 4], [46, 20, 4]];
  for (let i = 0; i < 6; i++) pleat.push([47 - i * 4.6, 26 + i * 11, 2], [36 - i * 3.6, 31.5 + i * 11, 2]); pleat.push([15, 96, 1], [13, 98, 0]);
  const boot = post(joint, sd, pleat, 48, 24), shaft = bar(add(joint, sd, 90), inner, 12.5);
  // ball joints and arms
  const b = w(...ball), arm = join(tube(path([add(b, [0, -20, 0]), [hx - 150, b[1] - 8, hz + 4], [hx - 250, 206, hz - 34], [372, 214, hz - 96]]), (f) => 17 + 7 * f, 20), tube(path([[hx - 170, b[1] - 6, hz + 6], [hx - 250, 204, hz + 60], [366, 210, hz + 168]]), 15, 18));
  const post1 = post(add(b, [0, -30, 0]), [0, 1, 0], [[0.01, 0, 0], [21, 0, 4], [21, 24, 4], [13, 32, 3], [11, 46, 1], [0.01, 46, 0]], 36);
  const e = w(...rod), low = add(e, [0, -34, 0]);
  const rodEnd = join(post(low, [0, 1, 0], [[0.01, 0, 0], [19, 0, 3], [21, 6, 2], [21, 24, 3], [0.01, 24, 0]], 36), post(add(low, [0, 24, 0]), [0, 1, 0], [[17, 0, 2], [11, 14, 2], [0.01, 14, 0]], 28), tube(path([add(low, [0, 12, 0]), add(low, [-48, 13, -8]), add(low, [-112, 24, 2]), add(low, [-150, 30, 4])]), (f) => 13 - 3 * f, 18), stand(hexagon(20, 14), add(low, [-142, 30, 4]), [-1, 0.04, 0]));
  const rack = post(add(low, [-160, 31, 4]), unit([-1, 0.04, 0]), [[9, 0, 0], [9, 24, 2], [15, 28, 2], [15, 34, 2], [19, 38, 2], [16, 44, 2], [22, 48, 2], [18, 54, 2], [24, 58, 2], [20, 64, 2], [25, 70, 2], [25, 110, 3], [0.01, 110, 0]], 36, 24);
  const link = join(bar([hx - 176, hy + 146, hz - 34], [hx - 172, hy - 44, hz - 74], 5.5), bar([hx - 186, hy + 146, hz - 34], [hx - 164, hy + 146, hz - 34], 11), bar([hx - 180, hy - 44, hz - 74], [hx - 160, hy - 44, hz - 74], 11), tube(path([[hx - 182, hy - 44, hz - 74], [hx - 250, hy - 40, hz - 110], [300, hy - 20, hz - 196]]), 11, 16));
  const hose = tube(path([w(96, 34, -56), w(40, 74, -92), w(-52, 92, -120), w(-104, 60, -132), w(-126, 112, -136), [hx - 138, hy + 176, hz - 112]]), 5, 14), clip = post([hx - 138, hy + 172, hz - 112], [0, 1, 0], [[0.01, 0, 0], [8, 0, 1], [8, 12, 1], [5.5, 16, 1], [5.5, 34, 1], [0.01, 34, 0]], 20);
  // two ribbed brake cooling hoses from the liner to the back of the disc. Course from the scans and a photo;
  // the liner end sits 70 mm lower than in the scan, where the wheel hung down.
  const ribbed = (points, r) => { const line = path(points.map((p) => w(...p)), 90); return tube(line, (f) => r - 3 * (0.5 - 0.5 * Math.cos(f * 2 * Math.PI * 30)) ** 3, 22); };
  const hoses = join(ribbed([[338, -22, -172], [292, 0, -246], [228, 24, -268], [164, 16, -232], [118, 8, -186]], 35), ribbed([[338, -98, -192], [292, -92, -262], [230, -72, -290], [168, -66, -250], [112, -62, -196]], 33));
  return [['hose_black', hoses, 'cooling_hoses'], ['steel', join(steel, shaft), 'strut'], ['black_plastic', join(black, boot, rack), 'boots'], ['spring_yellow', spring, 'spring'], ['collar_purple', ring, 'collar'], ['cast', join(toCar(block), arm, link), 'knuckle'], ['alloy', join(post1, rodEnd, clip), 'joints'], ['rubber', hose, 'hose'], ['interior', shield, 'shield']];
}
const chunk = (a, f) => { const o = []; for (let i = 0; i < a.length; i += 3) o.push(...f([a[i], a[i + 1], a[i + 2]])); return o; };

/** Rear corner in car millimetres, left side. */
export function rearGear(c) {
  const [hx, hy, hz] = c.hub, n = unit([-0.148, 0.986, 0.076]), head = [508, 468, -1131], foot = add(head, n, -108), turn = (p, sides, deg) => post(foot, n, p, sides, deg);
  const spring = coil(foot, n, 37.6, 5.6, 5.8, 101, 8.4, 0.8, 5.2), ring = stand(collar(41, 13), add(foot, n, -13), n);
  const steel = turn([[0.01, -150, 0], [23, -150, 3], [23, -80, 1], ...threaded(-78, -14, 24.5, 3)], 48, 30), black = turn([[0.01, 0, 0], [24, 0, 1], [26, 20, 2], [26, 104, 1], [43, 106, 1], [44, 114, 3], [30, 124, 4], [0.01, 124, 0]], 48, 20);
  const w = (u, v, t) => c.point([u, v, t]);
  // cast trailing arm: the outline and its pockets after the photos, flat in the plane of the car's side
  const outline = [[402, 28], [388, 62], [330, 52], [214, 6], [96, 34], [30, 60], [-20, 62], [-44, 20], [-46, -60], [-66, -140], [-52, -168], [-24, -170], [-6, -146], [26, -60], [92, -52], [196, -84], [300, -34], [392, -4]].map(([z, y, r = 14]) => [z, y, r]), edge = filleted(outline, 12);
  const pockets = [[[372, 14], [366, 42], [338, 36], [344, 8]], [[322, 32], [300, 0], [224, -30], [220, -8]], [[196, -8], [150, 2], [112, 16], [150, -30], [190, -46]], [[92, 16], [40, 40], [28, 10], [80, -28]]].map((p) => filleted(p.map(([z, y]) => [z, y, 6]), 20));
  const arm = (z, y, x) => { let d = rmax(polygonDistance(edge, z, y), Math.abs(x) - 24, 5); if (d < 30) for (const p of pockets) d = rmax(d, -rmax(polygonDistance(p, z, y) + 1, 4 - Math.abs(x), 3), 2); return d; };
  const mid = -151 + hx, a = solid(arm, [-72, 408, -176, 68, -30, 30], 2.4, { angle: 10, error: 0.25, shortest: 2 }), toCar = (z, y, x, o = 1) => [mid * o + x, hy * o + y, hz * o + z];
  const lift = (v, o) => { const r = []; for (let i = 0; i < v.length; i += 3) r.push(...toCar(v[i], v[i + 1], v[i + 2], o)); return r; };
  const cast = join({ pos: lift(a.pos, 1), nor: lift(a.nor, 0), index: a.index }, barrel(w(0, 0, -20), w(0, 0, -132), 44), tube(path([w(-118, -30, -60), w(-104, -92, -92), w(-60, -128, -112)]), 17, 18));
  const upper = tube(path([[440, 402, hz + 150], [540, 418, hz + 92], [610, 414, hz + 54], w(6, 84, -84)]), 9.5, 18), eye = join(post(w(6, 84, -96), c.d, [[0.01, 0, 0], [20, 0, 2], [20, 30, 2], [0.01, 30, 0]], 32), stand(hexagon(19, 12), w(6, 84, -66), c.d));
  const lower = join(bar([hx - 96, hy - 142, hz - 46], [226, 196, hz - 52], 15), bar([hx - 116, hy + 12, hz - 118], [240, 262, hz - 128], 13)), foot2 = join(bar([hx - 96, hy - 142, hz - 76], [hx - 96, hy - 142, hz - 14], 21), stand(hexagon(24, 16), [hx - 96, hy - 142, hz - 78], [0, 0, -1]));
  return [['spring_yellow', spring, 'spring'], ['collar_purple', ring, 'collar'], ['steel', steel, 'damper'], ['black_plastic', join(black, lower), 'arms'], ['cast', join(cast, foot2), 'trailing_arm'], ['alloy', join(upper, eye), 'upper_link']];
}
const barrel = (a, b, r) => post(a, sub(b, a), [[0.01, 0, 0], [r, 0, 3], [r, Math.hypot(...sub(b, a)), 3], [0.01, Math.hypot(...sub(b, a)), 0]], 48);
