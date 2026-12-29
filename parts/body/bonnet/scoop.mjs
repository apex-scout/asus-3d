// RSI C6 carbon scoop: flat frame, bowl with a tight rim and steep ends, a wide mouth of even height, white sheet of the bonnet inside it.
// Depths along the middle are read off the scan in 6 mm steps, tape left out. Rim, ends and mouth from the photos.
import { distance, fade, featured, Mesh, panel, smooth1d } from '../../lib/surface.mjs';
import { lay, on, S, scoopRing } from './panel.mjs';
import { clamp, lerp, rounded, smooth, table } from './kit.mjs';

const LIP = 1661, HALF = 187, RIM = 195, FRONT = 1752, TIP = 147;
// Depths under the skin along the middle, smoothed into one curve: straight pieces show as smudges in the lacquer.
const flow = (rows, wave) => { const at = table(rows), s = smooth1d(Array.from({ length: 61 }, (_, i) => [1640 + i * 2.5, at(1640 + i * 2.5)]), wave, 10); return (z) => s(clamp(z, 1642, 1788)); };
const FRAME = flow([[1744, 0], [1746, 4], [1772, 0]], 45), FLOOR = flow([[1640, 40.5], [1650, 36], [1666, 30.5], [1678, 26.5], [1690, 23], [1702, 19.4], [1714, 16.2], [1726, 12], [1738, 8.2], [1750, 4], [1762, 0], [1774, -4], [1790, -9]], 60);
/** Zero below -w, then a soft bend, then a straight line through zero. No kink anywhere. */
const ramp = (d, w) => { const t = (d + w) / (2 * w); return 2 * w * (t <= 0 ? 0 : t >= 1 ? t - 0.5 : t ** 3 - t ** 4 / 2); };
/** Wall and floor joined by a wide fillet, exactly zero where one of them is. d is the distance from the rim: from 23 mm on only the floor counts, before the nearest point of the rim can jump. */
const both = (a, b, d) => (a <= 0 || b <= 0 ? 0 : ((a ** -2.4) * (1 - fade((d - 5) / 18)) + b ** -2.4) ** (-1 / 2.4));
/**
 * Outline of the rim from above, right half mirrored: corner points and radius. Behind the lip it runs in under the band, so the slot closes
 * to a point at both ends and the wall goes round there in one sweep. True arcs, not a polygon: its corners showed as folds.
 */
const CORNERS = [[TIP, 1606], [RIM, LIP + 24, 42], [RIM, FRONT - 13, 48], [70, FRONT + 1, 900], [0, FRONT + 1]];
const SIDES = CORNERS.slice(1).map((q, i) => { const p = CORNERS[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { p, n: [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] }; }); // n points outwards
const ARCS = CORNERS.slice(1, -1).map(([x, z, r], i) => { const n = SIDES[i].n, m = SIDES[i + 1].n, k = r / (1 + n[0] * m[0] + n[1] * m[1]); return { r, n, m, c: [x - (n[0] + m[0]) * k, z - (n[1] + m[1]) * k] }; });
/** Distance inwards from the rim, minus is outside. */
const within = (x, z) => {
  const a = Math.abs(x);
  for (const { r, n, m, c } of ARCS) { const u = [a - c[0], z - c[1]], det = n[0] * m[1] - n[1] * m[0]; if ((u[0] * m[1] - u[1] * m[0]) / det >= 0 && (n[0] * u[1] - n[1] * u[0]) / det >= 0) return r - Math.hypot(...u); }
  return Math.min(...SIDES.map(({ p, n }) => (p[0] - a) * n[0] + (p[1] - z) * n[1]));
};
/** Depth of the bowl under the skin, minus is down. A wall from the rim, then the floor, which lifts by 30 percent towards the ends. */
export const bowlDepth = (x, z) => -frameDepth(z) - both(1.15 * ramp(within(x, z), 8), ramp((FLOOR(z) - frameDepth(z)) * (1 - 0.3 * smooth(60, 190, Math.abs(x))), 3), within(x, z));
const frameDepth = (z) => Math.max(0, FRAME(z)) * smooth(1722, 1750, z);
export function scoop() {
  const mesh = new Mesh(), ring = scoopRing(), flat = ring.map(([x, , z]) => [x, z]);
  const bowl = ([x, , z]) => {
    if (z < LIP || Math.abs(x) > 240) return 0;
    // The band ends in a lip over the mouth. At its ends the wall has already come up to it.
    const sunk = frameDepth(z) * (1 - smooth(0, 14, distance(flat, x, z, true)));
    return bowlDepth(x, Math.max(z, LIP + 5)) * smooth(LIP + 0.5, LIP + 4, z) + sunk;
  };
  const T = featured(S, bowl);
  // Upper edge: a full lip, 9 mm deep. Front edge: thin, it lies on the floor.
  const mouth = rounded([[-HALF, LIP, 3], [HALF, LIP, 3], [HALF, LIP + 7, 3], [-HALF, LIP + 7, 3]], 3), front = (z) => smooth(LIP + 1, LIP + 6, z), hole = mouth.map(([x, z]) => ({ p: S.fromTop(x, z), r: lerp(3, 0.5, front(z)), d: lerp(9, 1.6, front(z)) }));
  panel(mesh, T, lay(S, ring.map(([x, , z]) => [x, z])).map((p) => ({ p, r: 1.1, d: 12 })), { material: 'carbon', cell: 2, holes: [hole] });
  // Inside the mouth: the carbon floor runs on 5 mm and ends in a bent edge.
  const N = 100, WIDE = 199, FINE = 260, row = (z, down = 0.5) => Array.from({ length: FINE + 1 }, (_, i) => { const x = lerp(-WIDE, WIDE, i / FINE); return on(x, z, Math.min(-0.8, bowlDepth(x, clamp(z, LIP - 3, 1772)) - down)); });
  mesh.skin('carbon', [row(1690, 1.2), row(1684, 1.2), row(1678, 1.3), row(1674, 1.3), row(1671, 1.2), row(1669, 1), row(1667.2, 0.35), row(1665, 0.35), row(1662.5, 0.5), row(1660, 0.8), row(1658, 1.4), row(1657.2, 3), row(1657.6, 6)], { face: [0, 1, 0] });
  // White sheet of the bonnet under it, on the real car too. It lies nearly flat and ends 34 mm under the skin, at the hole for
  // the air, with black behind it. The height of that edge is where the sight lines of 3482 (camera at 0.72 m) and 3484 (0.91 m) cross. So from low down
  // the white fills the lower half of the mouth, not all of it.
  const sheet = (z, h) => Array.from({ length: N + 1 }, (_, i) => { const x = lerp(-196, 196, i / N); return on(x, z, h); });
  mesh.skin('paint', [sheet(1676, -36), sheet(1664, -38), sheet(1654, -38.6), sheet(1646, -38.2), sheet(1638, -37), sheet(1630, -35.4), sheet(1624, -34.4), sheet(1621, -34), sheet(1618.5, -34.3), sheet(1616.8, -35.6), sheet(1616, -38), sheet(1616, -46)], { face: [0, 0.6, 1] });
  // Black behind and at the ends: nothing to see through.
  const back = (z, h) => Array.from({ length: N + 1 }, (_, i) => on(lerp(-216, 216, i / N), z, h));
  mesh.skin('interior', [back(1690, -46), back(1640, -48), back(1604, -44), back(1600, -20), back(1600, -1.6)], { face: [0, 1, 1] });
  mesh.skin('interior', [back(1600, -1.6), back(1656, -1.6)], { face: [0, -1, 0] });
  for (const s of [1, -1]) mesh.skin('interior', [1600, 1625, 1650, 1664].map((z) => [on(s * 199, z, -1.6), on(s * 201, z, -24), on(s * 201, z, -48)]), { face: [-s, 0, 0] });
  return mesh;
}
