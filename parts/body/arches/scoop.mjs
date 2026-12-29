// Rear end of the sill, from few pieces: the long hollow of the sill runs on as it is (dish), the outer face behind the fins is one calm
// surface (pod), and one even round edge along RIM leads from the pod down into the hollow. On the car it is one clean scoop, the photos.
import { curve, evalSpline, fade, inside } from '../../lib/surface.mjs';

/** Middle of the round edge, [length z, height y]: round the mouth (MOUTH in lines.mjs, within 2 mm), up to the gap under the doors and down to the strip. */
const RIM = curve([[-590, 330], [-597, 288], [-609, 257], [-628, 237.5], [-636.8, 218], [-631, 199], [-614, 178.5], [-596, 160], [-584, 134], [-579, 90]], 0.8);
const FRONT = [...RIM, [-300, 90], [-300, 330]];
/** Width of the round edge: 40 mm round the mouth, wider where it runs out above and below. */
const width = (y) => 40 + 20 * fade((y - 225) / 50) + 10 * fade((180 - y) / 45);
/** 0 in the hollow, 1 on the pod. */
export function onPod(y, z) {
  if (z > -520) return 0; if (z < -700) return 1;
  let d2 = 1e9;
  for (let i = 1; i < RIM.length; i++) {
    const [z0, y0] = RIM[i - 1], dz = RIM[i][0] - z0, dy = RIM[i][1] - y0, t = Math.max(0, Math.min(1, ((z - z0) * dz + (y - y0) * dy) / (dz * dz + dy * dy))), e = (z - z0 - t * dz) ** 2 + (y - y0 - t * dy) ** 2;
    if (e < d2) d2 = e;
  }
  return fade(0.65 + (Math.sqrt(d2) * (inside(FRONT, z, y) ? -1 : 1)) / width(y));
}
/** Height over [-z, y] for surface(): the two splines, joined along the rim. */
export function joined(dish, pod) {
  const x = (a, b) => { const w = onPod(b, -a), d = w < 1 ? evalSpline(dish, a, b)[0] : 0; return w ? d * (1 - w) + w * evalSpline(pod, a, b)[0] : d; };
  return (a, b) => (a < 519 ? evalSpline(dish, a, b) : [x(a, b), (x(a + 0.3, b) - x(a - 0.3, b)) / 0.6, (x(a, b + 0.3) - x(a, b - 0.3)) / 0.6]);
}
