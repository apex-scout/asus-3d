// Fuel cap, left side only. Gloss black with a raised grip that runs out over the rear edge. Heights from the close-up scan (tape on it).
import { fileURLToPath } from 'node:url';
import { fade, Mesh } from '../../lib/surface.mjs';
import { skin } from '../skin.mjs';
import { above, loft, save } from './kit.mjs';

/** Centre in side coordinates, radius of the insert and of the cap, depth of the dish. Shared with the rear side panel. */
export const CAP = { a: 3453, b: 808, insert: 84, cap: 57, deep: 19 };
/** The dish, radius and depth. Median of the close-up scan all round. */
export const DISH = [[81.8, 0], [79, -0.6], [76, -1], [73, -1.6], [70, -3], [67, -6.3], [64, -11], [61, -15.5], [58, -18.3], [54, -CAP.deep], [50, -CAP.deep]];
export const circle = (r, n) => Array.from({ length: n }, (_, i) => { const f = (i / n) * 2 * Math.PI; return [CAP.a + r * Math.cos(f), CAP.b + r * Math.sin(f)]; });

if (process.argv[1] === fileURLToPath(import.meta.url) || process.env.SIDES_ALL) {
  const S = skin('side'), mesh = new Mesh(), N = 360;
  // The cap is round, with a lobe at the rear where the grip ends.
  const edge = (f) => CAP.cap + 6 * Math.exp(-((Math.atan2(Math.sin(f - 0.03), Math.cos(f - 0.03)) / 0.4) ** 6));
  // Height over the skin. A low dome, and on it the raised grip: a flat bar 43 mm wide with a round front end, clear edges and a step of 7 mm,
  // that runs out over the rear rim. Scan: 9 mm proud in the middle, 5 at the rear, the dome -5 beside it and -11 near the rim.
  const ramp = (t, k = 0.11) => k * Math.log((1 + Math.exp(t / k)) / (1 + Math.exp((t - 1) / k)));
  const BAR = { y: 1.5, half: 21.5, front: -30, round: 17 };
  const height = (x, y) => {
    const dome = -4.6 - 6 * (Math.hypot(x, y) / 54) ** 2.4, u = Math.abs(y - BAR.y) - (BAR.half - BAR.round), v = BAR.front + BAR.round - x;
    const out = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - BAR.round; // distance outside the outline of the bar
    const top = 9.2 - 4.6 * fade((x + 14) / 76) - 1.4 * ((y - BAR.y) / BAR.half) ** 2;
    return dome + (top - dome) * ramp((1 - out) / 7);
  };
  const rows = [];
  for (let i = 0; i <= 90; i++) {
    const k = i / 90, roll = 3.2;
    rows.push(Array.from({ length: N }, (_, j) => { const f = (j / N) * 2 * Math.PI, r = (edge(f) - roll) * k; const [x, y] = [r * Math.cos(f), r * Math.sin(f)]; return above(S, CAP.a + x, CAP.b + y, height(x, y)); }));
  }
  for (let i = 1; i <= 8; i++) { const g = (i / 8) * (Math.PI / 2); rows.push(Array.from({ length: N }, (_, j) => { const f = (j / N) * 2 * Math.PI, e = edge(f) - 3.2, r = e + 3.2 * Math.sin(g), h = height(e * Math.cos(f), e * Math.sin(f)) - 3.2 * (1 - Math.cos(g)); return above(S, CAP.a + r * Math.cos(f), CAP.b + r * Math.sin(f), h); })); }
  // Side wall down to the dish. Under the lobe it runs back in, so the grip overhangs.
  for (const [t, k] of [[0.3, 0], [0.55, 0.15], [0.8, 0.7], [1, 1]]) rows.push(Array.from({ length: N }, (_, j) => { const f = (j / N) * 2 * Math.PI, e = edge(f), r = e + (CAP.cap - 1 - e) * k, top = height((e - 3.2) * Math.cos(f), (e - 3.2) * Math.sin(f)) - 3.2; return above(S, CAP.a + r * Math.cos(f), CAP.b + r * Math.sin(f), top + (-CAP.deep - 1 - top) * t); }));
  loft(mesh, 'paint_black', rows, () => [1, 0, 0]);
  await save('fuel_cap', mesh);
}
