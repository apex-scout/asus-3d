// The AST half cage: main hoop, harness bar, front cross with gussets, back stays, rear cross, rear bar, sleeves and feet.
//   node parts/cage/cage.mjs
import { add, cross, dot, Mesh, mirrored, sub, unit, writeGlb } from '../lib/surface.mjs';
import { BEND, GUSSET, NODES as N, R, SLEEVES } from './cage-data.mjs';
import { bolt, circle, flip, junction, plate, rounded, route, saddle, stud, tube, turned, weld } from './kit.mjs';

const M = 'powder_black';
const mesh = new Mesh(), side = new Mesh(); // side is built on the left and mirrored
const towards = (a, b) => unit(sub(b, a));

// ---------- Main hoop, one bent tube ----------
const half = [add(N.hoopFoot, [0, -8, 0]), [...N.hoopLow, 400], [...N.hoopKink, BEND.kink], [...N.hoopTop, BEND.top]];
tube(mesh, M, route([...half, ...half.map(([x, y, z, r]) => [-x, y, z, r]).reverse()], 3), R.hoop, { sides: 48 });

// ---------- Harness bar and front cross ----------
// The tube from the upper left to the lower right runs through. The other two arms and both halves of the harness bar
// are cut and welded against it (3367, 3368, 3376).
const J = N.frontCross, upL = towards(J, N.bend), upR = towards(J, flip(N.bend)), lowL = towards(J, N.hoopLow), lowR = towards(J, flip(N.hoopLow));
tube(mesh, M, [N.bend, J, flip(N.hoopLow)], R.bar);
// The cut tubes measure a little less than the one that runs through, so its face stays clean across the joint.
const cut = R.bar - 1.2;
tube(mesh, M, [flip(N.bend), J], cut);
tube(mesh, M, [N.hoopLow, J], cut);
for (const end of [N.hoopKink, flip(N.hoopKink)]) tube(mesh, M, [end, [Math.sign(end[0]) * 6, J[1], J[2]]], cut);
saddle(side, M, N.hoopKink, towards(N.hoopKink, flip(N.hoopKink)), R.bar, N.hoopKink, sub(N.hoopTop, N.hoopKink), R.hoop);
saddle(side, M, N.hoopLow, towards(N.hoopLow, N.frontCross), R.bar, N.hoopLow, sub(N.hoopKink, N.hoopLow), R.hoop);
saddle(side, M, N.bend, towards(N.bend, N.frontCross), R.bar, N.bend, [1, -0.72, 0.02], R.hoop);
junction(mesh, M, J, upR, cut, [upL, lowR], R.bar, 2.5);
junction(mesh, M, J, lowL, cut, [upL, lowR], R.bar, 2.7);
junction(mesh, M, J, towards(J, N.hoopKink), cut, [upL, lowL], R.bar, 4);
junction(mesh, M, J, towards(J, flip(N.hoopKink)), cut, [upR, lowR], R.bar, 4);

// Folded gussets: one sheet bent round a soft edge, two faces nearly level with the tubes, dished holes, a round cut-out at the joint.
for (const [key, up, end] of [['up', 1, N.bend], ['down', -1, N.hoopLow]]) {
  const g = GUSSET[key], [, cy, cz] = J, T = GUSSET.thick / 2, ro = GUSSET.roll, H = Math.abs(g.y - cy), tan = Math.abs(end[1] - cy) / end[0], sin = tan / Math.hypot(1, tan);
  // Where a sheet at height h and depth dz meets the surface of the arm.
  const reach = (h, dz, sink = 0.6) => h / tan - (Math.sqrt(Math.max(0, R.bar ** 2 - dz * dz)) - sink) / sin;
  const P = Math.sqrt(R.bar ** 2 - T * T), slope = Math.atan(tan), start = slope + Math.asin((P - 0.6) / GUSSET.relief), low = GUSSET.relief * Math.sin(start), top = H - ro;
  const arc = Array.from({ length: 25 }, (_, k) => { const f = start + ((Math.PI - 2 * start) * k) / 24; return [GUSSET.relief * Math.cos(f), cy + up * GUSSET.relief * Math.sin(f)]; });
  const ring = [...arc, [-reach(top, T), cy + up * top], [reach(top, T), cy + up * top]];
  for (const face of [1, -1]) {
    const z = cz + face * T, Z = (d) => z - face * d;
    plate(mesh, M, ring, (x, y, h) => [x, y, face > 0 ? z - 2 + h : z + h], 2, { holes: [circle(0, g.hole, GUSSET.dish, 48)], round: 0.15 });
    const r = GUSSET.holeRadius, e = GUSSET.dish - r, dish = [...Array.from({ length: 9 }, (_, k) => { const f = (k / 8) * 1.35; return [r + 0.8 * (1 - k / 8) + e * (1 - Math.sin(f) / Math.sin(1.35)), 0.05 + (7.5 * (1 - Math.cos(f))) / (1 - Math.cos(1.35))]; }), [r - 0.2, 10]];
    mesh.skin(M, dish.map(([q, d]) => Array.from({ length: 49 }, (_, k) => { const f = (2 * Math.PI * k) / 48; return [q * Math.cos(f), g.hole + q * Math.sin(f), Z(d)]; })), { face: [0, 0, face] });
    for (const s of [1, -1]) {
      weld(mesh, M, [low + 1, (low + top) / 2, top - 1].map((h) => [s * reach(h, T, -0.4), cy + up * h, z - face * 0.6]), 1.9);
      // The short upright weld round the end of the fold.
      weld(mesh, M, [[top - 9, T], [top, T], ...Array.from({ length: 7 }, (_, k) => { const f = ((k + 1) / 7) * (Math.PI / 2); return [top + ro * Math.sin(f), T - ro * (1 - Math.cos(f))]; })].map(([h, d]) => [s * reach(h, d, -0.6), cy + up * h, cz + face * d]), 2.8);
    }
  }
  const bend = (face) => Array.from({ length: 11 }, (_, k) => { const f = (k / 10) * (Math.PI / 2); return [top + ro * Math.sin(f), face * (T - ro * (1 - Math.cos(f)))]; });
  const section = [...bend(1), ...bend(-1).reverse()];
  mesh.skin(M, [-1, -0.5, 0, 0.5, 1].map((s) => section.map(([h, d]) => [s * reach(h, d), cy + up * h, cz + d])), { face: [0, up, 0] });
}

// ---------- Back stays, rear cross, rear bar ----------
const stay = towards(N.bend, N.stayFoot), arm = towards(N.bend, flip(N.rearLow));
tube(side, M, [add(N.bend, stay, SLEEVES.stay.end - 40), add(N.stayFoot, stay, 12)], R.bar);
// The rear cross: the tube from the left bend runs through, the other one is cut and welded, like the photos show.
tube(mesh, M, [add(N.bend, arm, SLEEVES.cross.end - 40), flip(N.rearLow)], R.bar);
const onArm = (t) => add(N.bend, sub(flip(N.rearLow), N.bend), t), J2 = onArm(N.bend[0] / (N.bend[0] + N.rearLow[0]));
for (const end of [flip(add(N.bend, arm, SLEEVES.cross.end - 40)), N.rearLow]) {
  tube(mesh, M, [end, J2], cut);
  junction(mesh, M, J2, towards(J2, end), cut, [arm, arm.map((v) => -v)], R.bar, 2.5);
}
saddle(side, M, N.rearLow, flip(arm).map((v) => -v), R.bar, N.rearLow, stay, R.bar);
// The rear bar is cut in three: the cross runs through it.
const J3 = flip(onArm((N.bend[1] - N.rearBarCross[1]) / (N.bend[1] - N.rearLow[1]))), away = flip(arm);
tube(mesh, M, [add(J3, [-4, 0, 0]), flip(add(J3, [-4, 0, 0]))], cut);
tube(side, M, [N.rearBar, add(J3, [4, 0, 0])], cut);
saddle(side, M, N.rearBar, [-1, 0, 0], R.bar, N.rearBar, stay, R.bar);
for (const to of [N.rearBar, flip(J3)]) junction(side, M, J3, towards(J3, to), cut, [away, away.map((v) => -v)], R.bar, 2.7);

// Sleeves from the hoop, each with two bolts one way and two the other.
for (const [dir, s] of [[arm, SLEEVES.cross], [stay, SLEEVES.stay]]) {
  const a = N.bend, end = add(a, dir, s.end);
  tube(side, M, [a, end], R.sleeve);
  turned(side, M, end, dir, [[R.sleeve, 0], [R.sleeve - 0.5, 0.5], [R.bar - 0.2, 0.5]], 40);
  saddle(side, M, a, dir, R.sleeve, a, [1, -0.72, 0.02], R.hoop, { bead: 2.8 });
  // Which way the bolts point round the tube, from the photos taken in front and behind.
  const aim = dir === arm ? [-0.4, 0.07, 0.9] : [0, 0, 1], out = unit(add(aim, dir, -dot(aim, dir))), over = cross(dir, out);
  const f = out[2] > 0 ? out : out.map((v) => -v), o = over[1] > 0 ? over : over.map((v) => -v);
  for (const t of s.face) bolt(side, add(a, dir, t), f, R.sleeve);
  for (const t of s.side) bolt(side, add(a, dir, t), dir === arm ? o : over[0] > 0 ? over.map((v) => -v) : over, R.sleeve);
}

// ---------- Feet ----------
{
  // The back stay stands on the wheel arch box. The plate folds down over its inner edge.
  const [x, , z] = N.stayFoot, y = 553, edge = 488;
  plate(side, M, rounded([[edge + 4, z - 48], [x + 48, z - 48], [x + 48, z + 48], [edge + 4, z + 48]], [3, 12, 12, 3]), (u, v, h) => [u, y + h, v], 4);
  plate(side, M, rounded([[y - 52, z - 48], [y + 1, z - 48], [y + 1, z + 48], [y - 52, z + 48]], [12, 2, 2, 12]), (u, v, h) => [edge - 1 + h, u, v], 4);
  for (const [u, v] of [[x + 34, -34], [x + 34, 34], [edge + 14, 34], [edge + 14, -34]]) stud(side, [u, y + 4, z + v], [0, 1, 0], 'black_plastic', 0.85);
  for (const v of [-30, 30]) stud(side, [edge - 1, y - 32, z + v], [-1, 0, 0], 'black_plastic', 0.85);
  saddle(side, M, [x, y + 4, z].map((v, i) => v + stay[i] * 0), stay.map((v) => -v), R.bar, [x, y + 4 - 1000, z], [1, 0, 0], 1000);
  const [fx, fy, fz] = N.hoopFoot;
  plate(side, M, rounded([[fx - 55, fz - 50], [fx + 42, fz - 50], [fx + 42, fz + 50], [fx - 55, fz + 50]], 10), (u, v, h) => [u, fy - 6 + h, v], 5);
  for (const [u, v] of [[-42, -36], [-42, 36], [31, -38], [31, 38]]) stud(side, [fx + u, fy - 1, fz + v], [0, 1, 0], 'black_plastic', 0.85);
}

for (const half of [side, mirrored(side)]) for (const [key, p] of Object.entries(half.parts)) {
  const m = mesh.part(key), base = m.position.length / 3;
  for (const v of p.position) m.position.push(v);
  for (const v of p.normal) m.normal.push(v);
  for (const v of p.index) m.index.push(v + base);
}
const triangles = await writeGlb(new URL('../../public/parts/car/cage.glb', import.meta.url).pathname, 'cage', mesh, { powder_black: ['#141416', 0, 0.62], zinc: ['#b9babb', 1, 0.36] });
console.log('cage', triangles, 'triangles');
