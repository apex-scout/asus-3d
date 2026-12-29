// The top of the gap between front side panel and door. The shared line door_front kinks there (up to 8 degrees of turn in 12 mm, next to 0.1)
// and runs up to 6 mm beside the real gap. This is the gap on a photo, laid through the solved camera onto the panel, as one sweep that only
// bends one way. Only the edges of wing and door are moved. seams.json is not touched: gap_liner and belt_seal still follow the old line.
// Below y 850 that is 4 mm away at most, but 12 mm where the gap meets the seal, so the wing carries its own dark strip there (gapBack). When the groundwork takes this line over, delete this file.
import { add, cross, curve, fade, featured, sub, unit } from '../../lib/surface.mjs';
import { FRAMES } from '../frames.mjs';
import { info, seam } from '../seams.mjs';
import { skin } from '../skin.mjs';
import { shoulderHollow } from './shapes.mjs';

// Side coordinates. The last 35 mm lie under the window seal.
const TRACED = [[1694.8, 762], [1698.4, 779.5], [1701.5, 790.4], [1705.3, 801], [1708.9, 810.8], [1713.4, 818.3], [1718.6, 825.2], [1722.6, 829.3], [1726.1, 833.3], [1730.2, 837], [1734.4, 840.7], [1739, 844.1], [1744, 847.2], [1749.3, 850.2], [1754.9, 852.9], [1760.4, 855.4], [1766.1, 857.7], [1772, 859.7], [1777.7, 861.4], [1783.5, 863.1], [1792.6, 865.7], [1832, 876.6]];
const size = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const evenly = (path, n) => { const l = [0]; path.forEach((p, i) => i && l.push(l[i - 1] + size(p, path[i - 1]))); let i = 0; return Array.from({ length: n }, (_, k) => { const x = (l.at(-1) * k) / (n - 1); while (i < path.length - 2 && l[i + 1] < x) i++; const t = (x - l[i]) / (l[i + 1] - l[i]); return path[i].map((v, j) => v + (path[i + 1][j] - v) * t); }); };
const N = 90, old = evenly(seam('door_front', { step: 2 }).map((p) => FRAMES.side.param(p).slice(0, 2)).filter((p) => p[1] > 700), N * 2), start = old.filter((p) => p[1] < 762);
// Both pieces as one path, calmed until the turn is even, ends held.
let fresh = evenly([...start, ...curve(TRACED, 2)], N * 2);
for (let k = 0; k < 60; k++) fresh = fresh.map((p, i) => (i && i < fresh.length - 1 ? p.map((v, j) => v / 2 + (fresh[i - 1][j] + fresh[i + 1][j]) / 4) : p));
// The hollow moves the panel along its normal, up to 3 mm downwards here. That bent the old line. So each point is given the skin coordinates
// that end up on the traced line after the move.
const S = featured(skin('side'), shoulderHollow);
fresh = fresh.map((goal) => under(goal));
export const doorLine = fresh;
/** Skin coordinates whose moved point is seen from the side at goal. */
function under(goal) { let ab = goal; for (let k = 0; k < 25; k++) { const q = FRAMES.side.param(S.at(...ab).p); ab = ab.map((v, j) => v + (goal[j] - q[j]) * 0.8); } return ab; }
const HALF = info('door_front').gap / 2, path3 = fresh.map((q) => S.at(...q));
/** Foot of p on the old line: place along it as a fraction of the index, distance, and side (1 left of its direction). */
function footOn(p) {
  let best = { d: 1e9 }; for (let i = 1; i < old.length; i++) { const a = old[i - 1], b = old[i], l = size(a, b), t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l))), d = size(p, a.map((v, j) => v + (b[j] - v) * t)); if (d < best.d) best = { d, k: i - 1 + t, side: Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) }; }
  return best;
}
/** Moves the edge of wing or door from the old line to half a gap beside the new one, measured on the finished surface. Along the seal the move fades out over 90 mm. */
export function onNewLine(ring) {
  return ring.map((e) => {
    if (e.p[1] < 700 || e.p[0] < 1600 || e.p[0] > 1990) return e;
    const { d, k, side } = footOn(e.p), i = Math.min(Math.floor(k), fresh.length - 2), t = k - i, at = (l) => l[i].map((v, j) => v + (l[i + 1][j] - v) * t);
    if (d < HALF + 0.3 && k > 0 && k < fresh.length - 9) { // the last 9 steps are the corner under the seal
      const p = path3[i].p.map((v, j) => v + (path3[i + 1].p[j] - v) * t), run = sub(path3[Math.min(i + 3, path3.length - 1)].p, path3[Math.max(0, i - 2)].p), out = unit(cross(path3[i].n, run));
      return { ...e, p: under(FRAMES.side.param(add(p, out, side * HALF)).slice(0, 2)) };
    }
    const a = at(old), b = at(fresh), w = fade(1 - (d - 6) / 90); return { ...e, p: e.p.map((v, j) => v + (b[j] - a[j]) * w) };
  });
}
/** Dark strip 15 mm behind the new gap, just past the returns of both panels, so nobody looks into the car beside gap_liner. Rows for loft(). */
export const gapBack = () => fresh.filter((p, i) => i % 3 === 0 && p[1] > 800).map((p, i, l) => {
  const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], k = size(a, b), side = [-(b[1] - a[1]) / k, (b[0] - a[0]) / k];
  return [-11, -5, 0, 5, 11].map((d) => { const s = S.at(p[0] + side[0] * d, p[1] + side[1] * d); return s.p.map((v, j) => v - s.n[j] * 15); });
});
