// The outline of every outer panel, made from the shared lines, so neighbours meet without anybody measuring.
//
//   import { edgeOf } from './edges.mjs';
//   const { ring, holes } = edgeOf('wing', S);        // S: your surface, the plain skin plus your shapes
//   panel(mesh, S, ring, { material: 'paint', holes: Object.values(holes) });
//   edgeOf('wing', S, { sill_top: { closer: 1, r: 1.4 }, scuttle: { r: 1.6, d: 12 } })     changes the edge along one line
//
// Per line: r roll radius, d depth of the return, f rounding of the corner that follows, closer: mm nearer to the line.
// EDGES lists the sides in order round the panel. way 1: the panel is left of the line, -1: right of it.
// tuck: mm the panel runs on under the trim that covers it. drop: the line is brought to the nearest point of the panel, for the shelf of the bumper. Names with - in front are the right side of the car.
import { onSkin, outline } from '../lib/surface.mjs';
import { info, other, seam } from './seams.mjs';
import { SKIN_OF, skin } from './skin.mjs';

const R = (list) => list.map(([name, way, o]) => [Array.isArray(name) ? name.map((n) => '-' + n) : '-' + name, -way, o]).reverse();
/** A panel over the whole width: its left sides, and the same again on the right. */
const whole = (first, sides, last) => [first, ...sides, ...(last ? [last] : []), ...R(sides)];
const under = (mm) => ({ tuck: mm, r: 1, d: 6, f: 3 });
export const EDGES = {
  door: { sides: [['door_front', -1], ['belt', -1, under(1)], ['door_rear', 1], ['sill_top', 1, { closer: 1, r: 1.4, d: 12 }]] },
  wing: { sides: [['bonnet_side:0:0.32', -1, { f: 2.5 }], ['scuttle', -1, { r: 1.6, d: 11, f: 2.5 }], ['bonnet_side:0.5:1', -1, { f: 3 }], ['belt', -1, under(1)], ['door_front', 1], ['sill_top', 1, { closer: 1, r: 1.4, d: 12, f: 2 }], ['arch_front_outer', 1, under(8)]] },
  scuttle: { sides: [['bonnet_side:0.1:0.8', -1, { f: 2 }], ['scuttle', 1, { r: 1, d: 7, f: 2 }]], material: 'black_plastic' },
  quarter: { sides: [['door_rear', -1], ['belt', -1, under(1)], ['boot_side', -1, { f: 3 }], ['quarter_bumper', 1, { f: 3 }], ['arch_rear_outer', 1, under(8)], ['sill_top', 1, { closer: 1, r: 1.4, d: 12, f: 2 }]], openings: ['lamp_rear', 'fuel_cap'] },
  bonnet: { sides: whole(['bonnet_rear', -1, { f: 8 }], [['bonnet_side', 1, { f: 3 }], ['arch_front_outer', 1, under(8)], ['bonnet_bumper', 1, { f: 4 }]], ['bonnet_front', 1, { r: 3, f: 4 }]), openings: ['lamp_front', '-lamp_front', 'scoop', 'vent', '-vent'] },
  bumper_front: { sides: [['bumper_front_top', -1, { r: 3, f: 2 }], ['bonnet_bumper', -1, { r: 3, f: 3 }], [['arch_front_outer', 'lip_top', '-arch_front_outer'], 1, under(7)], ['-bonnet_bumper', 1, { r: 3, f: 2 }]], openings: ['grille_lower', 'intake', '-intake'] },
  boot_lid: { sides: [['belt_rear', -1, under(1)], [['boot_side', 'boot_corner', 'boot_bottom', '-boot_corner', '-boot_side'], 1, { f: 3 }]] },
  bumper_rear: { sides: whole([['boot_corner', 'boot_bottom', '-boot_corner'], -1, { r: 1.5, f: 3, drop: true }], [['quarter_bumper', -1, { r: 1.5, f: 3, drop: true }], ['arch_rear_outer', 1, under(8)], ['bumper_rear_bottom', 1, under(5)]], ['diffuser_top', 1, { r: 3, f: 6 }]), openings: ['fog_rear', '-fog_rear', 'slot_rear'] },
  sill: { sides: [['sill_top', -1, { f: 2 }], ['sill_rear', 1, { r: 1.2, d: 9, f: 6 }], ['sill_bottom', 1, { r: 4, d: 20 }], ['sill_front', -1, { r: 1.2, d: 9, f: 2 }]] },
  arch_front: { sides: [['arch_front_outer', -1, { r: 3, d: 10, f: 5 }], ['arch_front_foot', 1, { r: 1.5, f: 4 }], ['arch_front_lip', 1, { r: 6, d: 30, f: 6 }], ['arch_front_joint', -1, { r: 1.2, f: 3 }]], material: 'black_plastic' },
  arch_rear: { sides: [['arch_rear_outer', -1, { r: 3, d: 10, f: 5 }], ['arch_rear_joint', 1, { r: 1.5, f: 4 }], ['arch_rear_lip', 1, { r: 6, d: 30, f: 6 }], ['arch_rear_foot', -1, { r: 1.2, f: 3 }]], material: 'black_plastic' },
  roof: { sides: [['roof_edge', 1, { f: 8 }], ['roof_rear', -1, { f: 8 }]], openings: ['sunroof_front', 'sunroof_rear'], material: 'paint_black' },
  sunroof_front: { loop: 'sunroof_front', material: 'glass_tint' }, sunroof_rear: { loop: 'sunroof_rear', material: 'glass_tint' },
  windscreen: { sides: whole(['windscreen_top', -1, { f: 25 }], [['pillar_a_front', 1, { f: 12 }]], ['windscreen_bottom', 1, { tuck: 4, f: 12 }]), material: 'glass' },
  rear_window: { sides: whole(['rear_window_top', -1, { f: 20 }], [['pillar_c_rear', -1, { f: 12 }]], ['rear_window_bottom', 1, { f: 12 }]), material: 'glass_tint' },
  door_glass: { sides: [['pillar_a_rear', -1, { f: 4 }], ['glass_top', -1, { tuck: 3, f: 3 }], ['door_glass_rear', 1, { f: 3 }], ['belt_seal_top', 1, { tuck: 3, f: 3 }]], material: 'glass_tint' },
  quarter_glass: { sides: [['door_glass_rear', -1, { f: 4 }], ['glass_top', -1, { tuck: 3, f: 3 }], ['pillar_c_front', 1, { f: 6 }], ['belt_seal_top', 1, { tuck: 3, f: 3 }]], material: 'glass_tint' },
  pillar_a: { sides: [['pillar_a_front', -1, { f: 3 }], ['glass_top', -1, { tuck: 3, f: 3 }], ['pillar_a_rear', 1, { f: 3 }], ['belt_seal_top', 1, { tuck: 3, f: 3 }]], material: 'paint_black' },
  pillar_c: { sides: [['pillar_c_front', -1, { f: 3 }], ['glass_top', -1, { tuck: 3, f: 3 }], ['pillar_c_rear', 1, { f: 3 }], ['belt_seal_top', 1, { tuck: 3, f: 3 }]], material: 'paint_black' },
};
/** bonnet_side:0.5:1 is the part of the line from 50 percent of its length to the end. */
const plain = (name) => name.replace('-', '').split(':')[0];
/** One line, on the side of the car its name says. Whole lines run from the right to the left of the car. */
const draw = (name) => { const [, from = 0, to = 1] = name.split(':').map(Number); return name[0] === '-' ? other(seam(plain(name), { from, to })) : seam(plain(name), { whole: true, from, to }); };
/** Lines that follow each other as one, each turned so that it starts where the last one ended. */
function chain(names) {
  const pieces = []; let turned = false; const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  names.forEach((name, i) => {
    let next = draw(name); const last = pieces.at(-1)?.path.at(-1);
    if (!i && names.length > 1) { const after = draw(names[1]), near = (p) => Math.min(far(p, after[0]), far(p, after.at(-1))); if (near(next[0]) < near(next.at(-1))) { next = next.slice().reverse(); turned = true; } }
    else if (i && far(next[0], last) > far(next.at(-1), last)) next = next.slice().reverse();
    pieces.push({ home: info(plain(name)).skin, path: i ? next.slice(1) : next });
  });
  return { pieces, turned };
}
/** Closed edge of a panel on its surface S, and one ring for each opening, ready for panel(). */
export function edgeOf(name, S = skin(SKIN_OF[name]), change = {}) {
  const e = EDGES[name]; if (!e) throw new Error('No edge for ' + name + '. Known: ' + Object.keys(EDGES).join(', '));
  const base = skin(SKIN_OF[name]);
  if (e.loop) { const o = { r: 2, d: 8, ...change[e.loop] }; return { ring: onSkin(base, seam(e.loop), info(e.loop).gap / 2, { loop: true }).map((p) => ({ p, r: o.r, d: o.d })), holes: {}, material: e.material }; }
  const sides = e.sides.map(([names, way, own = {}]) => {
    const list = [names].flat(), { closer = 0, tuck = 0, drop = false, ...o } = { r: 2, d: 14, f: 5, ...own, ...change[list.map(plain)[0]] }, { pieces, turned } = chain(list);
    const shift = (turned ? -way : way) * (tuck ? -tuck : info(plain(list[0])).gap / 2 - closer), at = SKIN_OF[name];
    // A line that lives on a neighbour's skin: the gap is measured there, then the edge is dropped onto this panel, straight in.
    const lay = (home, piece) => {
      if (home === at) return onSkin(base, piece, shift);
      const right = piece[piece.length >> 1][0] < 0, turn = ([x, y, z]) => (right ? [-x, y, z] : [x, y, z]), H = skin(home);
      return onSkin(H, piece.map(turn), right ? -shift : shift).map((ab) => { const s = H.at(...ab), p = turn(s.p); if (drop) return base.foot(p); const ray = base.shoot(p, turn(s.n)), q = base.at(...ray).p; return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 25 ? ray : base.foot(p); });
    };
    const c = [];
    for (let i = 0; i < pieces.length; ) { let j = i, run = []; while (j < pieces.length && pieces[j].home === pieces[i].home) run = run.concat(pieces[j++].path); c.push(...lay(pieces[i].home, run)); i = j; }
    // Straight on past both ends, so it surely crosses its neighbours.
    const far = (p, q) => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + ((p[0] - q[0]) / l) * 40, p[1] + ((p[1] - q[1]) / l) * 40]; };
    c.unshift(far(c[0], c[4])); c.push(far(c.at(-1), c.at(-5)));
    return { c, ...o };
  });
  const holes = Object.fromEntries((e.openings ?? []).map((line) => { const o = { r: 1.6, d: 11, ...change[plain(line)] }, l = info(plain(line)); return [line, onSkin(base, draw(line), (line[0] === '-' ? 1 : -1) * (l.gap / 2), { loop: true }).map((p) => ({ p, r: o.r, d: o.d }))]; }));
  return { ring: outline(sides, name), holes, material: e.material ?? 'paint', surface: S };
}
