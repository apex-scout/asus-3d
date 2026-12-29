// Wheel arch liners: a closed felt shell from behind the arch lip to a wall inboard of the running gear.
// The scan sees little in there, so depth and wall are set by what has to fit: tyre 310 mm radius, strut, arms, the floor of the cabin.
import { curve, fade, mix, sub, unit, cross, add } from '../../lib/surface.mjs';
import { seam } from '../seams.mjs';
import { CHART } from './chart.mjs';

const RAD = Math.PI / 180, table = (list) => (f) => { const i = Math.max(1, list.findIndex((p) => p[0] >= f)), [p, q] = f >= list.at(-1)[0] ? list.slice(-2) : [list[i - 1], list[i]]; return p[1] + (q[1] - p[1]) * fade((f - p[0]) / (q[0] - p[0])); };
// Degrees round the wheel, 0 to the front, 90 up. Radius of the shell in mm, at least 8 mm outside the lip.
const SHELL = {
  front: table([[-30, 372], [-12, 352], [20, 352], [45, 360], [75, 366], [110, 370], [140, 376], [170, 384], [200, 398]]),
  rear: table([[-35, 398], [-10, 384], [15, 366], [40, 347], [90, 344], [120, 347], [150, 372], [175, 398], [215, 420]]),
};
const STEP = table([[24, 180], [30, 199], [35, 212], [40, 223], [45, 234], [50, 235], [55, 228], [60, 221], [70, 212], [80, 204]]);
// Below the joint behind the rear wheel the black trim of the bumper (tail/bumper.mjs) is the edge of the wheel house, not the lip line.
const TRIM_EDGE = [[790, 395, -1568], [783, 368, -1579], [777, 343, -1584], [770, 318, -1588], [762, 290, -1592], [755, 262, -1594], [742, 249, -1597]];
/** Lowest height of the rear liner behind the wheel: 8 mm above the lower edge of that trim. */
const lowest = curve([[440, 211], [628, 211], [702, 225], [755, 270], [800, 300]], 4), above = (x) => lowest.reduce((m, q) => (Math.abs(q[0] - x) < Math.abs(m[0] - x) ? q : m))[1];
function polarLip(end) {
  const [hy, hz] = CHART[end];
  let line = seam('arch_' + end + '_lip', { step: 9 });
  if (end === 'rear') line = [...line.filter(([, y, z]) => z > -1246 || y > 428), ...TRIM_EDGE];
  const pts = line.map(([x, y, z]) => { let f = Math.atan2(y - hy, z - hz) / RAD; if (f < -90) f += 360; return [f, Math.hypot(y - hy, z - hz), x]; }).sort((p, q) => p[0] - q[0]);
  return { hy, hz, pts };
}
/** Cross section from the lip to the middle of the wall, as [x, radius]. */
function profile(end, f, r, x) {
  const R = Math.max(SHELL[end](f), r + 8), high = (d) => Math.min(R, r + d),
    // In front the shoulder of the tyre passes close by, so the felt starts high up at the back of the lip and climbs at once.
    start = end === 'front' ? [[x - 7, high(12)], [x - 13, high(14)], [x - 24, high(24)], [x - 40, high(24) + (R - high(24)) * 0.7], [x - 60, R]] : [[x - 17, r + 4.2], [x - 30, r + 5.5], [x - 42, r + 5.5 + (R - r - 5.5) * 0.6], [x - 60, R]];
  if (end === 'front') {
    // Above the strut the shell opens into the tower that holds it.
    const t = fade((f - 58) / 16) * fade((128 - f) / 16),
      // Behind the wheel the footwell of the cabin comes close, so the shell steps in there.
      T = R + (478 - R) * t - (R - 346) * fade((f - 132) / 14) * fade((206 - f) / 14), W = 412;
    return [...start, [702, R], [690, R], [676, R + (T - R) * 0.5], [664, T], [600, T], [500, T], [W + 22, T], [W + 5, T - 6], [W, T - 24], [W, 250], [W, 130], [W, 4]];
  }
  // Behind the wheel the felt stands at x 612, outside the wheel house of the cabin. Nearer the hub it steps in to x 508, and to x 455
  // behind the spring. Below the axle it is open to the arms and the wall lies further in.
  const up = fade((f - 13) / 14) * fade((186 - f) / 14), low = 505 + 107 * up, spring = fade((f - 60) / 4) * fade((186 - f) / 14), W = 455 + 53 * spring;
  // Radius of that step, mm: between the spring with its seat (30 to 66 degrees, radius up to 230) and the sheet of the cabin behind it.
  const k = 204 - STEP(f);
  return [...start, [low + 40, R], [low + 14, R], [low + 3, R - 5], [low, R - 20], [low, 290], [low, 238 - k], [low - 4, 226 - k], [low - 14 * up - 4, 214 - k], [Math.min(low - 5, W + 15), 204 - k], [W + 2, 198 - k], [W, 180], [W, 100], [W, 4]];
}
export function buildLiner(mesh, end) {
  const { hy, hz, pts } = polarLip(end), first = pts[0][0], last = pts.at(-1)[0];
  // Evenly round the wheel, with the lip read off in between.
  const N = 120, lip = (f) => { const i = Math.max(1, pts.findIndex((p) => p[0] >= f)), [p, q] = [pts[i - 1], pts[i]]; return mix(p, q, (f - p[0]) / (q[0] - p[0] || 1)); };
  const rows = Array.from({ length: N + 1 }, (_, i) => {
    const f = first + ((last - first) * i) / N, [, r, x] = lip(Math.min(f, last - 1e-6)), p = profile(end, f, r, x), out = [];
    // Straight pieces with the corners rounded: cut every corner at up to 8 mm.
    for (let k = 0; k < p.length; k++) {
      if (!k || k === p.length - 1) { out.push(p[k]); continue; }
      for (const o of [p[k - 1], p[k + 1]]) { const l = Math.hypot(o[0] - p[k][0], o[1] - p[k][1]) || 1; const e = mix(p[k], o, Math.min(8, l * 0.35) / l); out.push(e); }
    }
    return out.map(([px, pr]) => { const y = hy + pr * Math.sin(f * RAD), z = hz + pr * Math.cos(f * RAD); return [px, end === 'rear' && z < -1480 ? Math.max(y, above(px)) : y, z]; });
  });
  mesh.skin('liner_felt', rows, { face: [1, 0, 0] });
  // Below the axle the wall runs on between the two ends, so nobody looks through under the hub.
  const a = rows[0], b = rows.at(-1), W = end === 'front' ? 412 : 455, from = a.findIndex((p) => p[0] < W + 1), A = a.slice(from), B = b.slice(from);
  mesh.skin('liner_felt', Array.from({ length: 13 }, (_, k) => A.map((p, i) => { const q = mix(p, B[i], k / 12); return [q[0], q[1], q[2]]; })), { face: [1, 0, 0] });
  return { hy, hz };
}

/** Round body along an axis: profile [distance along, radius]. */
function turned(mesh, material, at, axis, points, sides = 40) {
  const n = unit(axis), u = unit(cross(n, [0, 1, 0])), v = cross(n, u);
  // Sharp corners: every piece is its own ring pair.
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, slope = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l], s = slope[1] < 0 ? -1 : 1;
    mesh.grid(material, [p, q].map(([d, r]) => Array.from({ length: sides }, (_, k) => { const f = (k / sides) * 2 * Math.PI, o = add(u.map((c) => c * Math.cos(f)), v, Math.sin(f)); return { p: add(add(at, n, d), o, r), n: unit(add(n.map((c) => c * slope[0] * s), o, slope[1] * s)) }; })), true);
  }
}
/**
 * The two brake cooling hoses of the front (parts/wheels/running_gear.mjs) end in the open. Each gets a socket here: a clamp round the
 * end of the hose, a sleeve that follows the hose back out of the felt, and a short pipe behind it. at: middle of the hose end, dir: the way
 * the hose points there, line: the middle line of the hose from that end on. Only the sleeve meets the felt, never the ribbed hose itself.
 */
const SLEEVE = 58;
export function buildSockets(mesh, hoses) {
  for (const { at, dir, r, line } of hoses) {
    turned(mesh, 'black_plastic', at, dir, [[0, r + 2.6], [70, r + 2.6]]);
    turned(mesh, 'interior', at, dir, [[r * 0.6 + 4, r + 2.4], [r * 0.6 + 4, 0.5]]);
    const long = [0]; for (let i = 1; i < line.length; i++) long.push(long[i - 1] + Math.hypot(...sub(line[i], line[i - 1])));
    /** Ring of radius q round the hose, s mm from its end. */
    const ring = (s, q, lean = 0) => {
      const i = Math.max(1, long.findIndex((v) => v >= s)), c = mix(line[i - 1], line[i], (s - long[i - 1]) / (long[i] - long[i - 1])), d = unit(sub(line[Math.min(i + 1, line.length - 1)], line[Math.max(0, i - 2)])), u = unit(cross(d, [0, 1, 0])), v = cross(d, u);
      return Array.from({ length: 48 }, (_, k) => { const f = (k / 48) * 2 * Math.PI, o = add(u.map((x) => x * Math.cos(f)), v, Math.sin(f)); return { p: add(c, o, q), n: unit(add(o.map((x) => x * (1 - Math.abs(lean))), d, lean)) }; });
    };
    mesh.grid('black_plastic', Array.from({ length: 16 }, (_, k) => ring((SLEEVE * k) / 15, r + 2.6)), true);
    mesh.grid('black_plastic', [ring(SLEEVE, r + 2.6), ring(SLEEVE + 1, r + 2, 0.7), ring(SLEEVE + 1.2, r - 1.5, 1)], true);
    for (const [s0, s1, q0, q1, l] of [[SLEEVE - 12, SLEEVE - 12, r + 2.6, r + 3.8, -1], [SLEEVE - 12, SLEEVE - 4, r + 3.8, r + 3.8, 0], [SLEEVE - 4, SLEEVE - 4, r + 3.8, r + 2.6, 1]]) mesh.grid('steel', [ring(s0, q0, l), ring(s1, q1, l)], true);
  }
}
/** Black bracket from the inner wall to the clip of the brake hose, which otherwise ends in the air. It ends just past the clip (x hx - 138), clear of the turning rim. A flat bar with round edges on a round foot. */
export function buildBracket(mesh, [hx, hy, hz]) {
  const y = hy + 194, z = hz - 112, x0 = 408, x1 = hx - 131, N = 36, rows = [];
  for (let i = 0; i <= N; i++) {
    const x = x0 + ((x1 - x0) * i) / N, left = x1 - x, w = left < 17 ? Math.sqrt(Math.max(0, 17 ** 2 - (17 - left) ** 2)) + 0.01 : 17 + 9 * fade(1 - i / 10), T = 3 * Math.min(1, w / 6);
    rows.push(Array.from({ length: 28 }, (_, k) => { const f = (k / 28) * 2 * Math.PI, c = Math.cos(f), s = Math.sin(f); return { p: [x, y + T * Math.sign(s) * Math.abs(s) ** 0.6, z + w * Math.sign(c) * Math.abs(c) ** 0.3], n: unit([0, s, c * Math.abs(c) ** 3]) }; }));
  }
  mesh.grid('interior', rows, true);
  turned(mesh, 'interior', [x0, y, z], [1, 0, 0], [[0, 34], [5, 34], [7, 32], [7, 6]]);
}
