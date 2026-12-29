// Shapes on the side panels that the side skin leaves out.
// 1. The hollow under the window line, over the rear of the front side panel and the front of the door. The skin was fitted too stiff to show it.
//    Fitted to the scan: about 5 mm deep at y 840, soft below and tighter above, and it runs out under the mirror foot.
//    The scan has it on the bonnet as well, but the bonnet is built without it. So it fades out over a long way towards the bonnet
//    gap, on z alone: a fade on the distance to that bent line folded the stripes.
// 2. The bowl behind the door handle.
// 3. The door sits deeper than the front side panel along the lower half of the front gap.
import { fade } from '../../lib/surface.mjs';
import { FRAMES } from '../frames.mjs';
import { HANDLE } from '../shapes.mjs';

const HOLLOW = { y: 840.3, width: 20, lean: 5, depth: 5.1, rear: [440, 170], front: [775, 175] };
export const shoulderHollow = (p) => {
  const e = p[1] - HOLLOW.y, d = e / (HOLLOW.width - HOLLOW.lean * Math.tanh(e / 12)), z = p[2]; if (Math.abs(d) > 2.6 || z < HOLLOW.rear[0] || z > HOLLOW.front[0]) return 0;
  const g = Math.exp(-(d * d)), cut = Math.exp(-(2.6 ** 2));
  return -HOLLOW.depth * Math.max(0, (g - cut) / (1 - cut)) * fade((z - HOLLOW.rear[0]) / HOLLOW.rear[1]) * fade((HOLLOW.front[0] - z) / HOLLOW.front[1]);
};
// A piece of a ball with a round lip. Median of the left scan: 18.2 mm deep at radius 27, 15.4 at 33, 12.2 at 39, 8.2 at 45, 3.3 at 51, 0.6 at 57.
const BOWL = { radius: 55.5, depth: 24, lip: 2 }, softplus = (x, k) => (x / k > 30 ? x : k * Math.log1p(Math.exp(x / k)));
export const bowl = (p) => { const [a, b] = FRAMES.side.param(p), r = Math.hypot(a - HANDLE.a, b - HANDLE.b); return r > 82 ? 0 : -softplus(BOWL.depth * (1 - (r / BOWL.radius) ** 2), BOWL.lip); };
/**
 * Door only, in place of doorTuck in ../shapes.mjs. That one looked up the nearest point of the gap line, 6 mm apart, so the surface had
 * a small step at every change of point and the stripes tore. Here the gap is one parabola (within 0.6 mm of the line below y 610).
 * 2.5 mm deep at the gap, gone 280 mm behind it with even curvature. Scan, median at 20, 60, 100 mm behind the gap: 2.4, 1.0, 0.2 mm. Here: 2.0, 1.2, 0.7.
 */
const TUCK = { depth: 2.5, length: 280, full: 330, none: 610 }, gapAt = (b) => 1675.2 + 0.000215 * (b - 480) ** 2;
export const doorTuck = (p) => {
  const [a, b] = FRAMES.side.param(p), t = 1 - (a - gapAt(b)) / TUCK.length; if (b > TUCK.none || t <= 0) return 0;
  return -TUCK.depth * Math.min(t, 1.1) ** 3 * fade((TUCK.none - b) / (TUCK.none - TUCK.full));
};
