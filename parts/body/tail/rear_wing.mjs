// Rear wing (GP2): blade and two end plates that run down to the rear window. Its base stays on the car and is part of rear_window: see roof_end.mjs. Run: node parts/body/tail/rear_wing.mjs
// Started by the lamps builder, taken over and finished here.
// Numbers were read off sections of the joined scan, left and right averaged. Tape and torn edges were left out by taking medians.
import { add, curve, distance, Mesh, mirrored, outline, panel, planar, surface, unit } from '../../lib/surface.mjs';
import { skin } from '../skin.mjs';
import { axes, clamp, lerp, lid, range, screw, shell, smax, smin, smooth, tube, turned, writeOne } from './wing-kit.mjs';

const mesh = new Mesh();

// ---------- Blade ----------
const HALF = 441;
/** Height and length of the blade at x: rear edge, front edge, level of the top. */
const plan = (x) => { const a = Math.abs(x) / 440; return { rear: -1538 + 53 * a ** 2.6, front: -1376 + 46 * a ** 2.4, top: 1352.8 - 8.3 * a ** 1.7, dip: 3 - 1.4 * a, kick: -1.5 + 9.5 * a * a, low: 1329 - 2 * a * a }; };
/** Closed outline of the section, from the rear edge over the top to the nose and back underneath. grow: moved outwards. */
function section(x, grow = 0, n = 44) {
  const { rear, front, top, kick, low, dip } = plan(x), c = front - rear, list = [], tail = 8.5;
  const upper = (t) => top + kick * Math.exp(-((t / 0.13) ** 2)) - dip * Math.exp(-(((t - 0.22) / 0.17) ** 2)), lower = (t) => low + (upper(0) - tail - low) * (1 - smooth(t / 0.62)) ** 1.6, mid = 0.91;
  const nose = (upper(mid) + lower(mid)) / 2, half = (upper(mid) - lower(mid)) / 2;
  for (const s of range(n, 0.02, 1)) list.push([rear + c * mid * s, upper(mid * s)]);
  for (let k = 1; k < 14; k++) { const f = Math.PI / 2 - (k / 14) * Math.PI; list.push([rear + c * (mid + (1 - mid) * Math.cos(f)), nose + half * Math.sin(f)]); }
  for (const s of range(n, 1, 0.02)) list.push([rear + c * mid * s, lower(mid * s)]);
  const ty = (upper(0) + lower(0)) / 2, th = tail / 2; for (let k = 1; k < 8; k++) { const f = -Math.PI / 2 - (k / 8) * Math.PI; list.push([rear + 3 + 3.4 * Math.cos(f), ty + th * Math.sin(f)]); }
  if (!grow) return list.map(([z, y]) => [x, y, z]);
  const m = list.length; return list.map(([z, y], i) => { const a = list[(i + m - 1) % m], b = list[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [x, y + ((b[0] - a[0]) / l) * grow, z - ((b[1] - a[1]) / l) * grow]; });
}
shell(mesh, 'paint_black', range(110, -HALF, HALF).map((x) => section(x)), { closed: true, away: true });

// ---------- One side: end plate, its arm on the blade, screws. The other side is the mirror image ----------
const side = new Mesh();
{
  // Outer face of the end plate: upright at x 470, a ramp outwards below y 1277, then the leg down to the window, toed in towards the front.
  // Every fold is a round bend, wide enough for several rows of the mesh: a tight one shows up as teeth in the reflections.
  const fold = (a, b, k) => { const u = clamp((a - b + k) / (2 * k)); return b + 2 * k * u ** 4 * (2.5 - 3 * u + u * u) + Math.max(0, a - b - k); }; // the bend starts and ends without a jump in curvature
  const leg = (z) => 526 - 0.345 * fold(0, z + 1413, 16), face = (y, z) => fold(470, -fold(-leg(z), -(470 + 1.15 * (1277 - y)), 16), 14);
  // The face lies 1.8 mm deeper than a 9 mm bead along the top and the rear edges.
  const RIM = curve([[-1300, 1366], [-1330, 1366], [-1380, 1368], [-1440, 1367.5], [-1468, 1366.5], [-1480, 1355], [-1480.5, 1330], [-1480, 1290], [-1478, 1276], [-1466, 1264], [-1448, 1252], [-1428, 1240], [-1419, 1230], [-1418, 1190], [-1418, 1072]], 2);
  const ease5 = (t) => { const x = clamp(t); return x ** 3 * (x * (x * 6 - 15) + 10); }, sunk = (y, z) => -1.8 * ease5((distance(RIM, z, y) - 7) / 12) * smooth((-1300 - z) / 40);
  const frame = planar([1, 0, 0]), back = planar([-1, 0, 0]), d = 0.05, slope = (f, a, b) => [f(a, b), (f(a + d, b) - f(a - d, b)) / (2 * d), (f(a, b + d) - f(a, b - d)) / (2 * d)];
  const thick = (y, z) => 12 + 5 * smooth((z + 1400) / 100) * smooth((1270 - y) / 40);
  const outer = surface(frame, (a, b) => slope((u, v) => face(v, -u) + sunk(v, -u), a, b)), inner = surface(back, (a, b) => slope((u, v) => -(face(v, u) - thick(v, u)), a, b));
  // Both halves meet along x, so the returns run that way and not along the slanted face.
  const across = (S, k) => ({ ...S, at: (a, b) => ({ ...S.at(a, b), base: [k, 0, 0] }) });
  // Outline seen from the side, [z, y]. The foot follows the window and the pillar, a few mm inside them.
  const run = (pts, rounded = true) => (rounded ? curve(pts, 3) : pts);
  const glass = skin('rearWindow'), sink = ([z, y]) => { let k = z; for (let i = 0; i < 40; i++) { const r = glass.residual([Math.min(face(y, k), 512), y, k]); if (Math.abs(r + 4) < 0.05) break; k -= -(r + 4) * 1; k = clamp(k, z - 25, z + 25); } return [k, y]; };
  const foot = [[-1272, 1282], [-1283, 1262], [-1295, 1241], [-1311, 1217], [-1335, 1188], [-1356, 1161], [-1376, 1134], [-1395, 1112], [-1411, 1090]].map(([z, y]) => { const s = sink([z, y]); return [Math.min(s[0], z + 14), y]; });
  const sides = [
    [[-1418, 1072], [-1418, 1130], [-1418, 1190], [-1418, 1250]],                    // rear edge of the leg
    [[-1405, 1220], [-1418, 1232], [-1448, 1252], [-1472, 1268], [-1500, 1287]],     // ramp
    [[-1479, 1250], [-1480, 1290], [-1480.5, 1330], [-1481, 1390]],                  // rear edge of the plate
    [[-1500, 1366], [-1440, 1368], [-1380, 1369], [-1320, 1366]],                    // top
    [[-1350, 1378], [-1335, 1361], [-1305, 1332], [-1268, 1294], [-1255, 1281]],     // slope to the front
    [[-1262, 1300], ...foot, [-1424, 1072]],                                         // foot
  ], f = [5, 14, 14, 16, 5, 3];
  const ringOf = (turn) => { const list = sides.map((p, i) => ({ c: run(p).map(([z, y]) => [turn * z, y]), r: i === 5 ? 1 : 4.2, d: 6.3, f: f[i] })); return outline(list, 'end plate').map((e) => ({ ...e, d: e.r + 0.5 })); };
  const rims = [panel(side, across(outer, 1), ringOf(-1), { material: 'paint_black', cell: 2, back: false }), panel(side, across(inner, -1), ringOf(1), { material: 'paint_black', cell: 2, back: false })].map((q) => q.sections.map((s) => s.wall[1].p));
  // The edge between the two faces. On the slanted ramp they end up to 9 mm apart, so the band joins the nearest points.
  const nearest = (p) => { let best = null, far = Infinity; rims[1].forEach((a, i) => { const b = rims[1][(i + 1) % rims[1].length], d = b.map((v, k) => v - a[k]), l = d[1] ** 2 + d[2] ** 2 || 1, t = clamp(((p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l), c = a.map((v, k) => v + d[k] * t), e = Math.hypot(c[1] - p[1], c[2] - p[2]); if (e < far) { far = e; best = c; } }); return best; };
  const band = rims[0].map((p) => [p, nearest(p)]); shell(side, 'paint_black', [0, 0.25, 0.5, 0.75, 1].map((t) => band.map(([a, b]) => a.map((v, k) => lerp(v, b[k], t)))), { closed: true, away: true });

  // Strake on the outside near the top: a wedge, open and hollow at the rear.
  const reach = (z) => 15.5 * clamp((-1332 - z) / 130) ** 0.9 + 0.2, S0 = -1463, cut = (z) => { const h = reach(z), k = h / 15.5, x = 467.6; return [[x, 1346 + 3 * k], [x + 1 * k, 1345 + 2.5 * k], [x + h * 0.5, 1340.5 + 1 * k], [x + h * 0.93, 1336], [x + h, 1334.6], [x + h * 0.93, 1333.2], [x + h * 0.5, 1331], [x + 1 * k, 1329 - 2 * k], [x, 1328.4 - 3 * k]].map(([a, b]) => [a, b, z]); };
  shell(side, 'paint_black', range(40, S0, -1332).map(cut), { face: [1, 0, 0] });
  const mouth = cut(S0), mc = [471.5, 1337.4, S0], into = (k, dz) => mouth.map((p) => [lerp(mc[0], p[0], k), lerp(mc[1], p[1], k), S0 + dz]);
  shell(side, 'paint_black', [into(1, 0), into(0.78, -0.5), into(0.72, 1), into(0.6, 14), into(0.02, 15)], { face: [0, 0, -1] });

  // End cap of the blade with the slotted arm: a 6 mm plate that follows the section and grows a tail with a row of holes.
  const cap = section(441, 2.2).map(([, y, z]) => [z, y]), low = cap.filter(([, y]) => y < 1340);
  const top = cap.slice(0, 58), arm = [[-1384, 1323], [-1391, 1318], [-1398, 1300], [-1402, 1280], [-1405, 1271], [-1410, 1266], [-1417, 1267], [-1421, 1273], [-1434, 1296], [-1448, 1319], [-1454, 1328]];
  const loop = [...top, ...low.filter(([z]) => z > -1380 && z < -1340).sort((a, b) => b[0] - a[0]), ...arm, ...cap.slice(58).filter(([z]) => z < -1457)];
  const ring = (k, x) => loop.map(([z, y], i) => { const m = loop.length, a = loop[(i + m - 1) % m], b = loop[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [x, y - ((b[0] - a[0]) / l) * k, z + ((b[1] - a[1]) / l) * k]; });
  shell(side, 'paint_black', [ring(1.2, 442), ring(0.2, 442.5), ring(0, 443.4), ring(0, 447.4), ring(0.2, 448.4), ring(1.2, 449)], { closed: true, away: true });
  // Faces of the cap: cut from the flat sheet, with the holes in it.
  const flat = (w) => { const F = planar([w, 0, 0]); return surface(F, () => [w > 0 ? 449 : -442, 0, 0]); };
  const holes = range(6).map((k) => ({ z: -1420 + 6 * k, y: 1313 - 40 * k }));
  for (const w of [1, -1]) panel(side, flat(w), ring(1.2, 0).map(([, y, z]) => ({ p: [-w * z, y], r: 0.02, d: 0.6 })), { material: 'paint_black', cell: 5, back: false, holes: holes.map(({ z, y }) => Array.from({ length: 20 }, (_, i) => { const g = (i / 20) * 2 * Math.PI; return { p: [-w * (z + 3.1 * Math.cos(g)), y + 3.1 * Math.sin(g)], r: 0.5, d: 3.6 }; })) });
  // Spacers between cap and plate, screws on the inside, both through the row of holes.
  for (const [y, z, r] of [[1337, -1423, 7.5], [1320.5, -1421, 7]]) { turned(side, 'satin', axes([448.6, y, z], [1, 0, 0]), [[r, 0], [r, 11]], { count: 28, away: true }); screw(side, axes([442, y, z], [-1, 0, 0]), r, 6.5); }
  // Two flat countersunk screws under the blade that hold the cap bracket.
  for (const [x, z] of [[424, -1375], [421, -1435]]) { const y = 1326.6 + (z < -1400 ? 2.6 : 0), F = axes([x, y, z], [0, -1, 0], [0, 0, 1]); turned(side, 'satin', F, [[6.4, -1.5], [6.2, 0.5], [5.4, 0.9], [2.6, 0.9], [2.4, -0.6], [0.01, -0.7]], { count: 28, hard: [2, 3] }); }
}
for (const half of [side, mirrored(side)]) for (const [m, { position, normal, index }] of Object.entries(half.parts)) { const t = mesh.part(m), o = t.position.length / 3; for (const v of position) t.position.push(v); for (const v of normal) t.normal.push(v); for (const v of index) t.index.push(v + o); }
await writeOne('rear_wing', mesh);
