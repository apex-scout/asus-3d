// Black panel between bonnet and windscreen, with the wells of the two wiper arms, and the gloss black trim on the rear edge of the bonnet.
// Heights from the scan, layout from the photos. The two halves differ on the real car: the ridge is higher on the right.
import { add, curve, Mesh } from '../../lib/surface.mjs';
import { seam } from '../seams.mjs';
import { skin } from '../skin.mjs';
import { S as BONNET } from './panel.mjs';
import { along, clamp, lerp, over, smooth, sweep } from './kit.mjs';

const G = skin('windscreen'), rearEdge = seam('bonnet_rear', { whole: true, step: 5 }), belt = seam('belt', { step: 5 }).filter(([, , z]) => z > 690), foot = seam('windscreen_bottom', { whole: true, step: 5 });
const order = (l) => (l[0][0] < l.at(-1)[0] ? l : l.slice().reverse());
const A0 = order(rearEdge), A = curve([...belt.map(([x, y, z]) => [-x, y, z]).reverse(), ...A0, ...belt].filter((_, i) => i % 3 === 0), 5), B = order(foot);
/** Points at even fractions of the length. */
const even = (path, n) => { const s = [0]; for (let i = 1; i < path.length; i++) s.push(s[i - 1] + Math.hypot(...path[i].map((v, k) => v - path[i - 1][k]))); return Array.from({ length: n + 1 }, (_, i) => { const t = (s.at(-1) * i) / n; let j = 1; while (j < path.length - 1 && s[j] < t) j++; const f = clamp((t - s[j - 1]) / (s[j] - s[j - 1] || 1)); return path[j].map((v, k) => lerp(path[j - 1][k], v, f)); }); };
/** Height of the glass, carried on forwards past its edge. */
export const glassY = (x, z) => { const X = clamp(x, -676, 676), s = G.at(...G.fromTop(X, z)); return s.p[1] - ((x - X) * s.n[0]) / s.n[1]; };
/** 1 inside a well that reaches from a to b at the front and widens towards the glass, t is 0 at the front and 1 at the back. */
const inside = (x, t, [a0, a1], [b0, b1]) => { const k = clamp(t) ** 1.4, w = lerp(8, 16, clamp(t)), a = lerp(a0, a1, k), b = lerp(b0, b1, k); return smooth(a - w, a + w, x) * (1 - smooth(b - w, b + w, x)); };

export function cowl() {
  const mesh = new Mesh(), N = 520, M = 64, a = even(A, N), b = even(B, N), top = [], band = [], floor = [];
  // Rear edge of the panel from above: one clean curve, read off the scan, where the glass really starts. The shared line windscreen_bottom
  // lies 18 to 40 mm further back: a strip of black glass fills in between. It carries on the slope of the glass in a straight line, or its reflections tear.
  const half = [[120, 883], [226, 875], [345, 857], [454, 829], [561, 787], [612, 756], [650, 720], [678, 684], [698, 652]], E = curve([...half.map(([x, z]) => [-x, z]).reverse(), [0, 885], ...half], 4);
  const ends = a.map(([x, , z], i) => { const u = [b[i][0] - x, b[i][2] - z], D = Math.hypot(...u); let best = D - 2; for (let k = 1; k < E.length; k++) { const p = E[k - 1], e = [E[k][0] - p[0], E[k][1] - p[1]], d = u[0] * e[1] - u[1] * e[0], s = ((p[0] - x) * e[1] - (p[1] - z) * e[0]) / d, t = ((p[0] - x) * u[1] - (p[1] - z) * u[0]) / d; if (s > 0 && t >= 0 && t <= 1) best = Math.min(best, s * D); } return best; });
  // Height and slope of the glass at the shared line, evened out over 60 mm.
  const foothold = a.map(([x, , z], i) => { const u = [b[i][0] - x, b[i][2] - z], D = Math.hypot(...u), y = (s) => glassY(x + (u[0] / D) * s, z + (u[1] / D) * s), k = clamp(676 / Math.abs(b[i][0] + (u[0] / D) * 40)); return [y(D + 4 * k), (y(D + 44) - y(D + 4)) / 40]; });
  const evened = (j, reach) => foothold.map((_, i) => { const R = Math.min(reach, i, N - i); let s = 0, w = 0; for (let k = -R; k <= R; k++) { const g = R + 1 - Math.abs(k); s += foothold[i + k][j] * g; w += g; } return s / w; }), edge = evened(0, 14), rise = evened(1, 40);
  for (let i = 0; i <= N; i++) {
    const [xa, ya, za] = a[i], [xb, , zb] = b[i], D = Math.hypot(xb - xa, zb - za), d = [(xb - xa) / D, (zb - za) / D], w = clamp((D - 60) / 90), at = (s) => [xa + d[0] * s, za + d[1] * s], glass = (s) => edge[i] - rise[i] * (D + 4 - s);
    // Towards both corners the panel narrows and lies a little higher, over the dots of the windscreen. The tip ends at the foot of the pillar seal.
    const tail = 1 - smooth(3, 40, Math.min(i, N - i)), lip = lerp(lerp(27, 36, w), 16, tail), right = smooth(60, -60, xa), crest = lerp(1, lerp(2, 13, right), w) * lerp(1, 0.75, smooth(300, 560, Math.abs(xa))) * (1 - smooth(500, 600, xa)), ridge = lip + lerp(8, 27, w), dip = Math.max(ridge + 6, 0.72 * D);
    const bowl = (s) => (s < ridge ? lerp(-5, 0, smooth(lip, ridge, s)) + crest : lerp(-4, crest, (1 - clamp((s - ridge) / (dip - ridge))) ** lerp(1.5, 1.8, right)));
    const height = (s) => {
      const [x, z] = at(s), t = (s - lip) / (dip - lip), deep = Math.max(inside(x, t, [-92, -250], [34, 95]), 0.86 * inside(x, t, [536, 400], [648, 640])), h = over(lerp(ya + bowl(s), Math.min(ya - 36 + 0.4 * (s - lip), glassY(x, z) + 8), deep), glassY(x, z) + 1.5, 7);
      return h;
    };
    const end = Math.max(lip + 6, Math.min(D - 2, ends[i])), flat = Math.min(12, 0.2 * (end - lip));
    // It comes down onto the glass in a soft bend and ends in a flat strip.
    const land = (s) => { const y = glass(s) + 1.8 + 2.4 * tail; return lerp(height(s) + 2 * tail, y, smooth(end - flat - 34 * w - 4, end - flat, s)); };
    const point = (s, y) => { const [x, z] = at(s); return [x, y, z]; }, list = [], e = height(lip);
    list.push(point(lip + 0.4, e - 34), point(lip, e - 12), point(lip, e - 3), point(lip + 0.8, e - 0.9));
    for (let k = 0; k <= M; k++) { const s = lerp(lip + 2.6, end, k / M); list.push(point(s, land(s))); }
    const last = land(end); list.push(point(end + 1.4, last - 0.8), point(end + 2, last - 6));
    top.push(list);
    // Lower edge of the windscreen with its black border, up to the shared line, then tucked under the glass.
    band.push([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => { const s = lerp(end - 6, D, t); return point(s, glass(s) - 0.4); }).concat([point(D + 3, glass(D + 3) - 1.6), point(D + 9, glass(D + 9) - 5)]));
    floor.push([point(3, ya - 6), point(8, ya - 44), point(lip * 0.6, ya - 52), point(lip + 2, ya - 50)]);
  }
  // Both tips roll over and down, no open edge.
  const roll = (row) => [[-1, -0.6], [-2.2, -3], [-2.6, -24]].map(([z, y]) => row.map((p) => add(p, [0, y, z])));
  top.unshift(...roll(top[0]).reverse()); top.push(...roll(top.at(-1)));
  mesh.skin('black_plastic', top, { face: [0, 1, 0.3] });
  mesh.skin('paint_black', band, { face: [0, 1, 0.3] });
  mesh.skin('interior', floor, { face: [0, 1, 0] });
  // Closes the corner between the panel, the foot of the windscreen pillar and the side panel, down in the dark. Behind z 705 it lies over the
  // white upper edge of the side panel, which showed as a bright wedge between pillar and window seal.
  for (const s of [1, -1]) mesh.skin('interior', [[700, 852, 790], [699, 854, 765], [699, 862, 745], [699, 872, 728], [699, 877, 712], [698, 880, 700], [698, 880.5, 680], [698, 880, 660], [700, 879, 640], [704, 868, 600]].map(([x, y, z]) => { const wide = z < 705 ? 1 : 0.55; return [[s * x, y - 1, z], [s * (x - 9), y, z], [s * (x - 18 * wide), y, z], [s * (x - 23 * wide), y - 9, z], [s * (x - 32), y - 24, z], [s * (x - 56), y - 30, z]]; }), { face: [0, 1, 0] });
  // Trim: a gloss black bead that stands 5 mm over the paint, with a soft lip behind it. It ends at the joint to the side panel.
  const way = A0.filter((_, i) => i % 2 === 0), up = (p) => BONNET.at(...BONNET.foot(p)).n;
  const bead = [[-1, -7], [-1.2, -0.6], [0.4, 0.9], [3, 2.9], [6.5, 4.6], [10.5, 5.1], [14, 4.4], [16.6, 2.4], [17.6, -0.5], [17.4, -7]], soft = [[16.8, -8], [16.9, 0.6], [18.4, 2.4], [20.4, 2.4], [21.8, 0.6], [21.4, -8]];
  // The profile runs from the paint towards the glass, so its first axis points to the rear.
  const stations = along(way, up, bead), flip = Math.sign(stations[stations.length >> 1].x[2]) > 0 ? -1 : 1;
  const turn = (profile) => stations.map((s) => ({ ...s, x: s.x.map((v) => v * flip), profile }));
  sweep(mesh, 'paint_black', turn(bead), { crease: 50 }); sweep(mesh, 'rubber', turn(soft), { crease: 50 });
  return mesh;
}
