// The charts of the master skins: where a and b run for each region. Changing one means refitting (node parts/body/skin-fit.mjs).
import { curve, dome, planar, polar } from '../lib/surface.mjs';
import { HUBS } from '../lib/truth.mjs';

// ---------- Belt: a band round the car ----------
// Plan view (x, z) of a smooth loop just inside the body, left half, from the nose to the tail.
const HALF = [[0, 1880], [300, 1850], [500, 1785], [650, 1670], [738, 1500], [768, 1300], [775, 1000], [777, 500], [777, 0], [776, -500], [770, -1000], [752, -1350], [700, -1550], [575, -1660], [390, -1712], [0, -1738]];
const STEP = 4;
const loop = (() => {
  const right = HALF.slice(1, -1).map(([x, z]) => [-x, z]).reverse();
  let path = curve([...HALF, ...right], STEP, true);
  // Rounded off over 80 mm, so the loop itself can never put a ripple into a surface.
  const reach = 60, w = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-(((i - reach) * STEP) ** 2) / (2 * 80 * 80))), total = w.reduce((s, v) => s + v, 0), n = path.length;
  path = path.map((_, i) => { let x = 0, z = 0; w.forEach((v, k) => { const p = path[(i + k - reach + n) % n]; x += v * p[0]; z += v * p[1]; }); return [x / total, z / total]; });
  // Even steps again, exactly symmetric, starting at the nose.
  const l = [0]; for (let i = 0; i < n; i++) l.push(l[i] + Math.hypot(path[(i + 1) % n][0] - path[i][0], path[(i + 1) % n][1] - path[i][1]));
  const m = 2 * Math.round(l.at(-1) / STEP / 2), out = [];
  for (let k = 0, i = 0; k < m; k++) { const s = (l.at(-1) * k) / m; while (l[i + 1] < s) i++; const t = (s - l[i]) / (l[i + 1] - l[i]), p = path[i], q = path[(i + 1) % n]; out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  const even = out.map((p, i) => { const q = out[(m - i) % m]; return [(p[0] - q[0]) / 2, (p[1] + q[1]) / 2]; });
  return { path: even, step: l.at(-1) / m, m };
})();
/** Half way round, from the middle of the nose to the middle of the tail, mm. */
export const HALFWAY = (loop.m / 2) * loop.step;
/** Position and first two derivatives of the loop at length a: a cubic B-spline through the even steps. */
function along(a) {
  const x = a / loop.step, i = Math.floor(x), t = x - i, s = 1 - t, { path, m, step } = loop;
  const B = [s ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], D = [-s * s / 2, (3 * t * t - 4 * t) / 2, (-3 * t * t + 2 * t + 1) / 2, t * t / 2], E = [s, 3 * t - 2, 1 - 3 * t, t];
  const c = [0, 0], d = [0, 0], e = [0, 0];
  for (let k = 0; k < 4; k++) { const p = path[(((i + k - 1) % m) + m) % m]; for (let j = 0; j < 2; j++) { c[j] += B[k] * p[j]; d[j] += (D[k] * p[j]) / step; e[j] += (E[k] * p[j]) / step ** 2; } }
  return { c, d, e };
}
const starts = new Map();
/** a: length round the car, plus is the left side. b: height. h: outwards. tail: a is counted from the middle of the tail, and still grows clockwise. */
export function belt({ tail = false } = {}) {
  const zero = tail ? HALFWAY : 0;
  return {
    kind: 'belt',
    param: ([x, y, z]) => {
      const X = Math.round(x / 25), Z = Math.round(z / 25), key = X * 4096 + Z;
      let a = starts.get(key);
      if (a === undefined) {
        let best = 1e18; for (let i = 0; i < loop.m; i++) { const p = loop.path[i], d = (p[0] - X * 25) ** 2 + (p[1] - Z * 25) ** 2; if (d < best) { best = d; a = i * loop.step; } }
        starts.set(key, a);
      }
      let at;
      for (let k = 0; k < 20; k++) {
        at = along(a); const u = x - at.c[0], v = z - at.c[1], f = u * at.d[0] + v * at.d[1], g = u * at.e[0] + v * at.e[1] - at.d[0] ** 2 - at.d[1] ** 2, step = Math.max(-60, Math.min(60, -f / Math.min(g, -0.2)));
        a += step; if (Math.abs(step) < 1e-9) break;
      }
      at = along(a); const l = Math.hypot(...at.d), h = ((x - at.c[0]) * -at.d[1] + (z - at.c[1]) * at.d[0]) / l;
      a -= zero; a -= Math.round(a / (2 * HALFWAY)) * 2 * HALFWAY;
      return [a, y, h];
    },
    point: (a, b, h) => { const { c, d } = along(a + zero), l = Math.hypot(...d); return [c[0] - (d[1] / l) * h, b, c[1] + (d[0] / l) * h]; },
  };
}

/** The belt chart leaned over by 45 degrees: one height field for the face of the rear bumper and the flat shelf on top of it. */
const leaning = (flat) => ({ kind: 'leaning belt', param: (p) => { const [a, y, h] = flat.param(p); return [a, (y - h) * Math.SQRT1_2, (y + h) * Math.SQRT1_2]; }, point: (a, b, w) => flat.point(a, (b + w) * Math.SQRT1_2, (w - b) * Math.SQRT1_2) });
// The arch skins were fitted round a centre 305 mm high. The wheels were lowered later (truth.mjs), the body was not, so this height is fixed.
const wheel = (k) => polar({ centre: [305, HUBS[k][2] * 1000], radius: 370 });
export const FRAMES = {
  side: belt(), front: belt(), sill: belt(), glass: belt(), rear: belt({ tail: true }), rearBumper: belt({ tail: true }), bumperRear: leaning(belt({ tail: true })),
  bonnet: dome({ centre: [0, 330, 1050], out: [0, 0.88, 0.48], scale: [1, 0.7, 1.05], radius: 760 }),
  windscreen: planar([0, 0.62, 0.78]), roof: planar([0, 1, 0]), rearWindow: planar([0, 0.42, -0.91]),
  archFront: wheel('fl'), archRear: wheel('rl'),
};
