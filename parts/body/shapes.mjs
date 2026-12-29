// Shapes that several panels share. Each returns a distance in mm to move the skin by, along its normal.
import { curve } from '../lib/surface.mjs';
import { FRAMES } from './frames.mjs';
import { seam } from './seams.mjs';
import { TRACE } from './seam-trace.mjs';

const softplus = (x, k) => (x / k > 30 ? x : k * Math.log1p(Math.exp(x / k)));
/** Height above the sill gap of a point on the side, mm. */
let line;
const aboveSill = (a, b) => {
  line ??= seam('sill_top', { step: 6 }).map((p) => FRAMES.side.param(p));
  let lo = 0, hi = line.length - 1;
  if (a <= line[0][0]) return b - line[0][1]; if (a >= line[hi][0]) return b - line[hi][1];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (line[m][0] <= a) lo = m; else hi = m; }
  return b - line[lo][1] - ((line[hi][1] - line[lo][1]) * (a - line[lo][0])) / (line[hi][0] - line[lo][0]);
};
/** Front side panel, door and rear side panel all curl in along the sill: 4.5 mm at the gap, gone 16 mm above it. */
export const sillCurl = (p) => { const [a, b] = FRAMES.side.param(p); if (b > 320) return 0; const t = Math.max(0, 1 - Math.max(0, aboveSill(a, b)) / 16); return -4.5 * t ** 3; };
/** Bowl behind the door handle: 56 mm radius, 22 mm deep, measured on the scan. */
export const HANDLE = { a: 2745, b: 786, radius: 56, depth: 22 };
export const handleBowl = (p) => { const [a, b] = FRAMES.side.param(p), r = Math.hypot(a - HANDLE.a, b - HANDLE.b); return r > 80 ? 0 : -softplus(HANDLE.depth * (1 - (r / HANDLE.radius) ** 2.3), 1.1); };
/**
 * The sharp line across the front bumper, level with the top of the intakes: above it the bumper stands proud, by 1 mm in the middle
 * and 3 mm at the intake. Fades out within 60 mm up and down. The front skin was fitted without it, so add this to the skin.
 */
const crease = curve(TRACE.bumper_crease.p, 8), CREASE = { sharp: 2.2, reach: 32 };
export const creaseAt = (a, b) => {
  const x = Math.abs(a); if (x > 540 || b < 280 || b > 480) return 0;
  const i = Math.max(1, crease.findIndex((q) => q[0] >= x)), [p, q] = crease.at(-1)[0] <= x ? crease.slice(-2) : [crease[i - 1], crease[i]], d = b - p[1] - ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]);
  const t = Math.min(1, Math.max(0, (x - 320) / 150)), deep = 1 + 2 * t * t * (3 - 2 * t);
  return (deep / 2) * Math.tanh(d / CREASE.sharp) * Math.exp(-((d / CREASE.reach) ** 2)) * (x > 505 ? Math.max(0, 1 - (x - 505) / 35) ** 2 : 1);
};
export const bumperCrease = (p) => { const [a, b] = FRAMES.front.param(p); return creaseAt(a, b); };
/**
 * The doors sit deeper than the front side panel along the lower half of the front gap: 2.5 mm below y 330, gone at y 560, and gone
 * 220 mm behind the gap. Measured on both sides of the car (left 3 mm, right 3 mm), so it is the car and not a slip of the scan. Door only.
 */
let front;
export const doorTuck = (p) => {
  const [a, b] = FRAMES.side.param(p); if (b > 560 || a > 1920) return 0;
  front ??= seam('door_front', { step: 6 }).map((q) => FRAMES.side.param(q));
  const edge = front.reduce((m, q) => (Math.abs(q[1] - b) < Math.abs(m[1] - b) ? q : m))[0], t = Math.max(0, 1 - Math.max(0, a - edge) / 220), s = Math.max(0, Math.min(1, (560 - b) / 230));
  const soft = (v) => v * v * v * (10 - 15 * v + 6 * v * v); return -2.5 * soft(t) * soft(s);
};
