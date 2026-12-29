// RSI C6 carbon vent, left side: frame on the paint, three plates that sink to the front, an open black slot in front of each one.
// All three plates are the same dull carbon. Each one is a cloth of its own: in the photos the lines of the twill run another way on each.
// Slot widths (21, 21 and 30 to 38 mm) are read off a photo with a solved camera.
// Heights and pitch are from both vents in the scan. The black triangles on the inner side of the plates in the photos are the
// shadow of the inner wall: brightened, the weave runs on through them. So the plates go from wall to wall.
// Photo 3481 proves it: there the triangles lie on the right in the picture in both vents, so on the inner side of one and on the outer side
// of the other, and the washer jets throw their shadow the same way.
import { add, Mesh, panel, shifted } from '../../lib/surface.mjs';
import { ShapeUtils, Vector2 } from 'three';
import { lay, normalAt, on, S, VENT, VENT_IN } from './panel.mjs';
import { clamp, lerp, rounded, smooth, table } from './kit.mjs';

const PROUD = 2, DEEP = 58, THICK = 3, SLOT = 21, HEM = 9, CREST = 0.965; // from CREST to its rear edge a plate is polished by wear and catches the light, a photo
const inner = (z) => lerp(320, 286, (z - 1109) / 351), outer = (z) => lerp(583, 448, (z - 1047) / 384);
// The outer wall is a broad flank, the inner one is steep: mm inwards for every mm down.
const FLANK = 0.8, STEEP = 0.12;
// Height over the skin of the rear edge (high, bowed) and of the front edge (low), from the inside of the car to the outside.
const soft = (f) => (q) => [-2, -1, 0, 1, 2].reduce((s, k) => s + f(q + k * 0.05), 0) / 5;
const REAR = soft(table([[0, -0.5], [0.1, 1], [0.35, 9], [0.5, 12], [0.7, 12], [0.85, 7], [0.93, 1], [1, -1]])), FIRST = () => 1.4, FRONT = soft(table([[0, -25], [0.2, -22], [0.4, -18], [0.6, -15.5], [0.8, -16], [1, -22]]));
// z of the front edge and of the rear edge at the inner and outer wall. cut: FRONT was read 8 to 19 mm further on, this shifts the height to the edge. The first plate follows the bowed edge of the frame, flush with it.
export const LOUVRES = [
  { front: [1220 - SLOT, 1180 - SLOT], rear: [1106, 1044], top: FIRST, bow: 11, cut: 0.07, lines: 45 },
  { front: [1340 - SLOT, 1306 - SLOT], rear: [1220, 1180], top: REAR, cut: 0.07, lines: 53, right: 108 },
  { front: [1460 - 37, 1433 - 30], rear: [1340, 1306], top: REAR, cut: 0.15, lines: 30, right: 18 },
];
/** Lays the weave on from above, turned on each plate. lines: the way the twill runs, in degrees from the nose towards the car's left. */
export const cloth = (mesh, side) => (p, i) => {
  const c = mesh.cloth.find((k) => i >= k.from && i < k.to), t = c ? ((side > 0 ? c.lines : c.right) - 45) * (Math.PI / 180) : 0;
  return [p[0] * Math.cos(t) - p[2] * Math.sin(t), -p[0] * Math.sin(t) - p[2] * Math.cos(t)];
};
export function vent() {
  const mesh = new Mesh(), T = shifted(S, PROUD), hole = lay(T, rounded(VENT_IN, 3));
  panel(mesh, T, lay(T, rounded(VENT, 3)).map((p) => ({ p, r: 1.8, d: 4 })), { material: 'carbon_satin', cell: 5, holes: [hole.map((p) => ({ p, r: 1.6, d: 2 }))] });
  // Walls of the opening, down to the dark tray.
  const way = (q) => [q[0], q[2]], edge = hole.map((ab) => way(T.at(...ab).p)), n = edge.length;
  const lean = edge.map(([x, z]) => { const a = Math.abs(x - outer(z)), b = Math.abs(x - inner(z)); return lerp(STEEP, FLANK, smooth(34, 6, a) * smooth(1437, 1402, z) * smooth(1046, 1070, z) * (b > 20 ? 1 : 0)); });
  const slopes = lean.map((_, i) => { let s = 0; for (let k = -5; k <= 5; k++) s += lean[(i + k + n) % n]; return s / 11; });
  const mid = [edge.reduce((s, p) => s + p[0], 0) / n, edge.reduce((s, p) => s + p[1], 0) / n];
  const inward = edge.map((p, i) => { const a = edge[(i + n - 1) % n], b = edge[(i + 1) % n], d = [b[1] - a[1], a[0] - b[0]], l = Math.hypot(...d), s = d[0] * (mid[0] - p[0]) + d[1] * (mid[1] - p[1]) > 0 ? 1 : -1; return [(s * d[0]) / l, (s * d[1]) / l]; });
  const wall = (depths) => depths.map((h) => edge.map(([x, z], i) => { const k = slopes[i] * Math.min(h, 27) + (h > 27 ? 0.05 * (h - 27) : 0); return on(x + inward[i][0] * k, z + inward[i][1] * k, PROUD - h); }));
  mesh.skin('carbon_satin', wall([1.2, 3, 6, 10, 15, 20, 24]), { closed: true, face: [0, 1, 0] });
  mesh.skin('interior', wall([24, 28, 34, 44, DEEP + 2]), { closed: true, face: [0, 1, 0] });
  mesh.cloth = [];
  for (const { front, rear, top, bow = 0, cut = 0, material = 'carbon_satin', lines, right = lines } of LOUVRES) {
    const start = mesh.parts[material].position.length / 3;
    const rows = [], under = [], N = 60, M = 14, r = THICK / 2;
    for (let i = 0; i <= N; i++) {
      const q = i / N, zf = lerp(...front, q), zr = lerp(...rear, q) - 4 * bow * q * (1 - q);
      // The plate ends 2 mm inside the wall it meets at that depth.
      const at = (t, h) => { const z = lerp(zf, zr, t), d = Math.max(0, PROUD - h), a = inner(z) + STEEP * d - 2, b = outer(z) - FLANK * Math.min(d, 27) + (h > 0 ? 0 : 2); return on(lerp(a, b, q), z, h); };
      // Bent plate: nearly flat, hemmed down at the front edge.
      const hi = top(q), lo = lerp(FRONT(q), hi, cut), h = (t) => lerp(lo, hi, t) - 1.6 * (1 - smooth(0, 0.06, t)), loop = [];
      for (let k = 0; k <= M; k++) { const t = k === M ? 1 : (k / (M - 1)) ** 1.5 * CREST; loop.push(at(t, h(t))); }
      for (let k = 1; k < 6; k++) { const f = (k / 6) * Math.PI; loop.push(add(at(1, h(1) - r + r * Math.cos(f)), [0, 0, -r * Math.sin(f)])); }
      // The underside is black, so from behind one looks into dark holes, as in a photo.
      const below = []; for (let k = M; k >= 1; k--) { const t = clamp((k / M) ** 1.5, 0.03, 1); below.push(at(t, h(t) - THICK)); }
      const lip = (z, y) => add(at(0, lo - 1.6 - y), [0, 0, z]);
      rows.push([lip(0, HEM + 1), lip(1.2, HEM), lip(1.4, HEM * 0.5), lip(1.1, 1.2), lip(0.6, 0.35), ...loop, below[0]]); under.push([...below, lip(-1.2, HEM), lip(0, HEM + 1)]);
    }
    mesh.skin(material, rows.map((r) => r.slice(0, 5 + M)), { face: [0, 1, 0] }); mesh.cloth.push({ from: start, to: mesh.parts[material].position.length / 3, lines, right }); mesh.skin(bow ? material : 'carbon', rows.map((r) => r.slice(4 + M)), { face: [0, 1, 0] }); mesh.skin('interior', under, { face: [0, -1, 0] });
  }
  // Dark tray under the slots: the engine bay is black and closed.
  const ring = rounded(VENT_IN), up = ring.map(([x, z]) => normalAt(x, z)), v = ring.map(([x, z], i) => mesh.vertex('interior', on(x, z, -DEEP), up[i]));
  for (const t of ShapeUtils.triangulateShape(ring.map((p) => new Vector2(...p)), [])) mesh.tri('interior', ...t.map((i) => v[i]));
  return mesh;
}
