// Dark channels behind the shut lines of the whole body, so no daylight and no cabin shows through a gap.
import { add, cross, mix, sub, unit } from '../../lib/surface.mjs';
import { info, other, seam } from '../seams.mjs';
import { skin } from '../skin.mjs';
import { footSkin, sillSkin } from './sill.mjs';
import './chart.mjs';
import { floorAt, footLine } from './lines.mjs';

// line: depth below the skin, half width to the left and right (mm). The returns of the panels are 12 to 14 mm deep and hide the channel edges.
// PALE: on the photos these gaps are painted inside, a thin shadow and not a black line. The sheet behind them is close to the face.
// Under the boot lid  it is deep brown shadow on paint: gap_shade. Black on a photo: both sides of the boot lid and the point where lid, bumper and side panel meet.
export const LOOKS = { gap_shade: ['#6b6556', 0, 0.9] };
const PALE = { material: 'paint', depth: 8 };
// Laid over the black channel of the same line. name:0:0.965 is the part up to 96.5 percent of the length.
const PAINTED = { door_rear: { ...PALE, on: 9 }, sill_top: { ...PALE, right: 9, on: 28 }, 'quarter_bumper:0:0.965': { ...PALE, depth: 7 } };
const LINES = {
  bonnet_side: {}, door_front: {}, door_rear: {}, sill_top: { depth: 11, right: 9, on: 28 }, boot_side: {}, boot_corner: { depth: 14, right: 9, material: 'gap_shade' }, boot_bottom: { depth: 14, right: 9, material: 'gap_shade' },
  quarter_bumper: { depth: 13 }, bonnet_bumper: { depth: 12 }, bonnet_front: { depth: 13, right: 8 }, bumper_front_top: { depth: 13, left: 8 }, arch_front_joint: { depth: 9, left: 9, right: 9 }, arch_rear_joint: { depth: 9, left: 9, right: 9 },
  roof_edge: { left: 9, right: 8 }, sunroof_front: { left: 9, right: 9 }, sunroof_rear: { left: 9, right: 9 }, bonnet_rear: { depth: 13, left: 8 },
  pillar_a_front: { depth: 5, left: 1.6, right: 7 }, pillar_a_rear: { depth: 7, left: 6, right: 5 }, door_glass_rear: { depth: 6, left: 5, right: 5 }, pillar_c_front: { depth: 6, left: 5, right: 6 }, pillar_c_rear: { depth: 7, left: 8, right: 6 },
};
function channel(mesh, path, S, { depth = 10, left = 12, right = 12, loop = false, on = 0, material = 'interior', turn = (p) => p } = {}) {
  // on: mm the channel runs on past both ends, behind the panels that meet there.
  if (on) { const past = (p, q) => add(p, unit(sub(p, q)), on), half = (p, q) => mix(p, q, 0.5), a = past(path[0], path[2]), b = past(path.at(-1), path.at(-3)); path = [a, half(a, path[0]), ...path, half(b, path.at(-1)), b]; }
  const at = path.map((p) => S.at(...S.foot(p))), n = at.length, rows = at.map((s, i) => {
    const a = at[loop ? (i + n - 1) % n : Math.max(0, i - 1)].p, b = at[loop ? (i + 1) % n : Math.min(n - 1, i + 1)].p, o = unit(cross(s.n, sub(b, a)));
    const low = add(s.p, s.n, -depth), L = add(low, o, left), Rr = add(low, o, -right);
    // A shallow trough: the walls stand up behind the returns.
    return [add(L, s.n, 3), L, low, Rr, add(Rr, s.n, 3)].map(turn);
  });
  if (loop) rows.push(rows[0]);
  const s = turn(at[n >> 1].n); mesh.skin(material, rows, { face: s });
}
/**
 * One flat dark floor under the car, 10 mm above the lower edge of the sills, from the lip to the diffuser, with bays for the wheels.
 * Below every arm and hose (lowest 136 mm outside the bay walls, 147 mm inside), so nothing pokes through.
 */
const FLOOR = [ // length z, half width, height
  [1812, 330, 126], [1770, 500, 124], [1700, 610, 122], [1625, 660, 121], [1625, 411, 121], [1240, 411, 121], [862, 411, 121], [862, 742, 121], [600, 742, 124], [0, 742, 134], [-600, 742, 143], [-840, 740, 143], [-840, 456, 143], [-1200, 456, 143], [-1400, 456, 146], [-1450, 480, 178],
];
function buildFloor(mesh) {
  const rows = FLOOR.map(([z, w, y]) => Array.from({ length: 13 }, (_, k) => [w * (k / 6 - 1), y, z]));
  mesh.skin('interior', rows, { face: [0, -1, 0] }); mesh.skin('interior', rows.map((r) => r.map(([x, y, z]) => [x, y + 2, z])), { face: [0, 1, 0] });
  // Rear bays: the wall between the lower edge of the liner and the floor.
  for (const k of [1, -1]) mesh.skin('interior', [[-840, 143], [-1200, 143], [-1400, 146], [-1450, 176], [-1640, 176]].map(([z, y]) => [[k * 456, y, z], [k * 456, 340, z]]), { face: [k, 0, 0] });
  // The corners beside the diffuser, behind the wheel bays.
  for (const k of [1, -1]) mesh.skin('interior', [[-1440, 600], [-1565, 600], [-1605, 690], [-1630, 690], [-1660, 600], [-1700, 520]].map(([z, w]) => [455, (455 + w) / 2, w].map((x) => [k * x, 213, z])), { face: [0, -1, 0] });
}
export function buildGaps(mesh) {
  buildFloor(mesh);
  const flip = ([x, y, z]) => [-x, y, z];
  for (const [key, o] of [...Object.entries(LINES), ...Object.entries(PAINTED)]) {
    const [name, from = 0, to = 1] = key.split(':').map((v, i) => (i ? Number(v) : v)), l = info(name), S = skin(l.skin), whole = l.mirror && !l.loop, path = seam(name, { step: 7, whole, from, to });
    channel(mesh, path, S, { ...o, loop: l.loop });
    if (!l.mirror) channel(mesh, path, S, { ...o, turn: flip });
  }
  // Between sill and foot: this parcel's own line.
  const joint = footLine.filter(([, y], i) => (i % 2 === 0 || y > 240) && y < 268).map(([z, y]) => sillSkin.at(...sillSkin.fromSide(y, z)).p);
  for (const turn of [(p) => p, flip]) channel(mesh, joint, sillSkin, { depth: 7, left: 8, right: 8, turn });
}
