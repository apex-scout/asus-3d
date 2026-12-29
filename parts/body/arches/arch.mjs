// Black wheel arch trims, front and rear: the shared skin with its crease made sharp again, a round lip and a real return.
import { add, dot, featured, fade, panel, unit } from '../../lib/surface.mjs';
import { edgeOf } from '../edges.mjs';
import { FRAMES } from '../frames.mjs';
import { seam } from '../seams.mjs';
import { skin } from '../skin.mjs';
import { CHART } from './chart.mjs';

const soft = (t, w) => (t / w > 30 ? t : w * Math.log1p(Math.exp(t / w)));
/** Value between sorted [arc, value] pairs, held at both ends. */
const along = (list) => (a) => { const i = Math.max(1, list.findIndex((p) => p[0] >= a)), [p, q] = a >= list.at(-1)[0] ? list.slice(-2) : [list[i - 1], list[i]]; return p[1] + Math.max(0, Math.min(1, (a - p[0]) / (q[0] - p[0] || 1))) * (q[1] - p[1]); };
/** Radius of a line round the wheel at arc a. */
const radius = (name, F) => along(seam(name).map((p) => F.param(p)).sort((p, q) => p[0] - q[0]));
// The skins were fitted with a soft bend where the trim has a crease that follows the wheel. The difference between a tight and the
// soft bend is put back: nothing at the edges of the trim, 2 to 3 mm at the crease. Place and angle (turn, radians) come from sections
// through the raw scan, both sides: 34 to 38 mm outside the lip in front, 32 to 36 mm at the rear. The bend itself has a radius of 7 mm.
const ENDS = {
  front: { frame: 'archFront', at: 37, turn: 0.3, from: 20, to: 1000, paint: ([, y, z]) => [z > 1246 && y < 520 && 'front', z > 1030 && y > 490 && 'bonnet', z < 1056 && 'side'] },
  rear: { frame: 'archRear', at: 36, turn: 0.26, from: 40, to: 1040, paint: ([, y, z]) => [!(z < -1500 && y < 590) && 'side', z < -1480 && y < 622 && 'bumperRear'] },
};
const PROUD = 0.9, REACH = 26, WIDE = 10, SHARP = 0.5;
/** The trim sits on the paint. Where a painted panel comes too close, the outer part of the trim is lifted, smoothly along the arch. */
function lift(S, c, F, outer) {
  const from = F.param(seam(c.line)[0])[0], to = F.param(seam(c.line).at(-1))[0], [a0, a1] = [Math.min(from, to), Math.max(from, to)], N = 160, lack = [];
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((a1 - a0) * i) / N; let need = 0;
    for (const inn of [3, 7]) { const { p } = S.at(a, outer(a) - inn); for (const k of c.paint(p).filter(Boolean)) { const d = skin(k).residual(p); if (Math.abs(d) < 25) need = Math.max(need, PROUD - d); } }
    lack.push(need);
  }
  // Never below what is needed: first the highest value within 16 mm, then the average over about the same length.
  const w = Math.ceil(16 / ((a1 - a0) / N)), at = (l, i) => l[Math.max(0, Math.min(N, i))], span = Array.from({ length: 2 * w + 1 }, (_, k) => k - w);
  let l = lack.map((_, i) => Math.max(...span.map((k) => at(lack, i + k)))); for (let r = 0; r < 2; r++) l = l.map((_, i) => span.reduce((s, k) => s + at(l, i + k), 0) / span.length);
  console.log('  ' + c.line, 'lifted by up to', Math.max(...l).toFixed(1), 'mm, on average', (l.reduce((s, v) => s + v, 0) / l.length).toFixed(1));
  const up = along(l.map((v, i) => [a0 + ((a1 - a0) * i) / N, v]));
  return (a, b) => up(a) * fade(1 - (outer(a) - 6 - b) / REACH);
}
export const archSkin = (end) => {
  const c = { ...ENDS[end], line: 'arch_' + end + '_outer' }, F = FRAMES[c.frame], S = skin(c.frame), lip = radius('arch_' + end + '_lip', F), up = lift(S, c, F, radius(c.line, F));
  return featured(S, (p) => { const [a, b] = F.param(p), t = lip(a) + c.at - b; return up(a, b) + (Math.abs(t) > 90 ? 0 : c.turn * (soft(t, SHARP) - soft(t, WIDE)) * fade((a - c.from + 60) / 120) * fade((c.to + 60 - a) / 160)); });
};
/**
 * The black trim of the bumper (tail/bumper.mjs) does not run exactly along arch_rear_joint: its upper edge is a bow from the paint line
 * over a corner to the wheel. The arch follows that edge at an even 2.4 mm. Same three points and weight as there.
 */
const EDGE = Array.from({ length: 41 }, (_, k) => { const t = k / 40, a = (1 - t) ** 2, b = 4.8 * t * (1 - t), c = t * t; return [1, 2].map((j) => (a * [0, 415.4, -1650.7][j] + b * [0, 419, -1616][j] + c * [0, 423, -1555][j]) / (a + b + c)); }).map(([y, z]) => [z, y + 1.6]);
function meetTrim(S, ring) {
  const lip = radius('arch_rear_lip', FRAMES.archRear);
  const trim = along(EDGE), joint = along(seam('arch_rear_joint').map(([, y, z]) => [z, y]).sort((p, q) => p[0] - q[0]));
  for (const e of ring) { const { p } = S.at(...e.p); if (p[2] > -1480 || p[1] > 500) continue;
    e.r = Math.min(e.r, 2 + 4 * fade((p[1] - 440) / 60)); // a tighter lip here, so the trim behind it does not look round the corner
    // The wheel side of that trim stands 3.5 mm further in than the shared lip line. The lip bends to it over the last 80 mm.
    const inner = 3.5 * fade(1 - (p[1] - 424) / 80) * fade(1 - (e.p[1] - lip(e.p[0])) / 30);
    const y = joint(p[2]), q = p[1] > 450 ? e.p : S.foot([p[0], p[1] + (trim(p[2]) + 1.2 - y) * fade(1 - (p[1] - y - 3) / 18), p[2]]); e.p = [q[0], q[1] - inner];
  }
}
// Behind the front lip, by degrees round the middle of the arch (0 front, 90 up): the flat piece after the roll, mm. The shoulder of the tyre passes 5 mm
// inside the lip from 20 to 120 degrees, so there the edge turns up at once, as the scan of the left arch shows (a lip about 12 mm wide
// whose back runs up to the felt). Towards both ends there is room, and the return grows to the depth of the neighbours.
const FLAT = along([[-40, 18], [4, 18], [13, 9], [24, 0.2], [120, 0.2], [135, 4], [165, 16], [220, 18]]), ROLL = 4, HEEL = { r: 4, up: 13 }, LEVEL = 2.2;
const [HY, HZ] = CHART.front, angle = ([, y, z]) => { const f = (Math.atan2(y - HY, z - HZ) * 180) / Math.PI; return f < -90 ? f + 360 : f; };
/** A tighter roll along the front lip with the lowest line of the lip left where it was, and hardly any flat return behind it. */
function shortReturn(S, ring, F) {
  const lip = radius('arch_front_lip', F);
  for (const e of ring) { const [a, b] = e.p, k = fade(1 - (b - lip(a) - 6) / 8); if (!k) continue; const r = Math.min(e.r, e.r + (ROLL - e.r) * k); e.p = [a, b - (e.r - r) + LEVEL * k]; e.r = r; e.d += (r + FLAT(angle(S.at(a, b).p)) - e.d) * k; }
}
/** The back of the lip: from the end of the return round a small bend and up behind the trim, where the felt of the liner takes over. */
function heel(mesh, S, sections, F, material) {
  const lip = radius('arch_front_lip', F), near = sections.map((s) => { const [a, b] = F.param(s.lip[0].p); return b - lip(a) < 5; }), start = near.findIndex((v, i) => v && !near.at(i - 1)), run = [];
  for (let i = start; near[i % near.length] && run.length < near.length; i++) run.push(sections[i % near.length]);
  mesh.grid(material, run.map(({ lip: [{ p }], wall: [{ n: o }], roll }) => {
    const N = roll[0].n, back = unit(add(N, o, -dot(N, o))).map((v) => -v), out = [];
    for (let k = 0; k <= 7; k++) { const f = (k / 7) * (Math.PI / 2), s = Math.sin(f), c = Math.cos(f); out.push({ p: add(add(p, back, HEEL.r * s), o, -HEEL.r * (1 - c)), n: unit(add(o.map((v) => v * c), back, s)) }); }
    out.push({ p: add(out.at(-1).p, o, -HEEL.up), n: back }); return out;
  }));
}
export function buildArch(mesh, end) {
  const S = archSkin(end), { ring, material } = edgeOf('arch_' + end, S, end === 'rear' ? { arch_rear_joint: { f: 2 } } : {});
  if (end === 'rear') meetTrim(S, ring); else shortReturn(S, ring, FRAMES.archFront);
  // A narrow band along the crease in the same material: it puts vertices on both sides of the bend, so the line stays clean.
  const { frame, at, from, to } = ENDS[end], lip = radius('arch_' + end + '_lip', FRAMES[frame]), side = (d) => { const l = []; for (let a = from - 40; a <= to + 40; a += 5) l.push([a, lip(a) + at + d]); return l; };
  const { sections } = panel(mesh, S, ring, { material, cell: 4, sheet: 2.5, graphics: [{ material, poly: [...side(-2), ...side(2).reverse()] }] });
  if (end === 'front') heel(mesh, S, sections, FRAMES.archFront, material);
}
