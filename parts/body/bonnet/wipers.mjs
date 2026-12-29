// Two wipers as they lie at rest: flat blades on the glass, arms that rise out of the wells. Places from the scan, shapes from the photos.
import { add, curve, Mesh, unit } from '../../lib/surface.mjs';
import { along, lerp, rounded, smooth, sweep, table, turned } from './kit.mjs';
import { glassY } from './cowl.mjs';
import { skin } from '../skin.mjs';

const G = skin('windscreen'), normal = ([x, , z]) => G.at(...G.fromTop(Math.max(-676, Math.min(676, x)), z)).n;
// arm: [x, height, z] near the pivot, then [x, height over the glass, z, 1].
const WIPERS = [
  { // driver, left
    blade: [[-20, 852], [90, 852], [195, 846], [300, 832], [415, 807]], clip: 0.5,
    arm: [[596, 866, 870], [588, 878, 860], [574, 888, 856], [552, 893, 857], [500, 900, 865], [450, 906, 872], [400, 909, 877], [350, 57, 877, 1], [300, 47, 870, 1], [258, 36, 859, 1]], pivot: [598, 862, 872],
  },
  { // passenger, right
    blade: [[-632, 716], [-590, 743], [-500, 791], [-400, 825], [-320, 842], [-230, 850]], clip: 0.46,
    arm: [[-74, 884, 984], [-82, 900, 970], [-100, 916, 950], [-128, 924, 933], [-175, 928, 921], [-225, 929, 910], [-275, 56, 893, 1], [-325, 50, 872, 1], [-375, 38, 848, 1]], pivot: [-72, 878, 988],
  },
];
export function wipers() {
  const mesh = new Mesh();
  for (const { blade, arm, pivot, clip } of WIPERS) {
    const line = curve(blade.map(([x, z]) => [x, glassY(x, z), z]), 5), st = along(line, normal, null), n = st.length - 1, rear = st[n >> 1].x[2] < 0 ? 1 : -1;
    const S = (list) => list.map((s) => ({ ...s, x: s.x.map((v) => v * rear) }));
    // Rubber lip, then the spoiler body: steep towards the bonnet, hollow towards the glass.
    sweep(mesh, 'rubber', S(st.map((s) => ({ ...s, profile: [[-0.6, 0.2], [0.6, 0.2], [0.9, 7], [3.4, 8], [3.4, 11.5], [-3.4, 11.5], [-3.4, 8], [-0.9, 7]] }))));
    const body = (k) => [[-7 * k, 10], [7 * k, 10], [7 * k, 12.5], [3.5 * k, 16], [0, 10 + 10 * k], [-3 * k, 10 + 13 * k], [-5 * k, 10 + 12 * k]];
    sweep(mesh, 'black_plastic', S(st.map((s, i) => ({ ...s, profile: body(lerp(0.78, 1, smooth(0, 0.12, Math.min(i, n - i) / n))) }))), { crease: 34 });
    const block = (from, to, profile, material = 'black_plastic') => sweep(mesh, material, S(st.slice(Math.round(from * n), Math.max(Math.round(from * n) + 2, Math.round(to * n) + 1)).map((s) => ({ ...s, profile }))));
    const cap = rounded([[-7.6, 7, 2], [7.6, 7, 2], [6.4, 18, 3], [-5.6, 23.8, 3]], 2);
    block(0, 0.045, cap); block(0.955, 1, cap); block(0.18, 0.2, cap); block(0.8, 0.82, cap);
    // Connector: a box round the blade with a window in its top.
    const c0 = clip - 0.095, c1 = clip + 0.095, wide = rounded([[-9, 8, 2], [9, 8, 2], [8.4, 27, 3], [-8.4, 27, 3]], 2); block(c0, c1, wide);
    block(c0 + 0.03, c1 - 0.03, [[-5.4, 24], [5.4, 24], [5.4, 27.3], [-5.4, 27.3]], 'interior'); block(c0 + 0.05, c0 + 0.11, [[-4.6, 24], [4.6, 24], [4.6, 27.7], [-4.6, 27.7]]);
    // Arm: a cast foot that curves up from the pivot, a hinge, then a deep channel that narrows to a flat bar at the blade.
    const end = st[Math.round(clip * n)], hold = add(end.p, end.y, 23), path = curve([...arm.map(([x, y, z, over]) => [x, over ? glassY(x, z) + y : y, z]), hold], 5);
    const JOINT = 0.17, up = (p, i) => unit(add(normal(p).map((v) => v * smooth(0, 0.25, i / path.length)), [0, 1, 0.1], 1 - smooth(0, 0.25, i / path.length)));
    const all = along(path, up, null), m = all.length - 1, part = (from, to, shape) => all.slice(Math.round(from * m), Math.round(to * m) + 1).map((s, i, l) => ({ ...s, profile: shape(from + ((to - from) * i) / (l.length - 1)) }));
    const foot = table([[0, 15], [0.05, 13.5], [0.12, 11], [0.17, 10.5]]);
    sweep(mesh, 'black_plastic', part(0, JOINT + 0.015, (t) => { const w = foot(t), h = lerp(17, 9, smooth(0, 0.1, t)); return [[-w, -h], [w, -h], [w, -h * 0.45], [w * 0.85, -h * 0.16], [w * 0.5, -1.8], [0, -1.2], [-w * 0.5, -1.8], [-w * 0.85, -h * 0.16], [-w, -h * 0.45]]; }), { crease: 50 });
    const wide_ = table([[JOINT - 0.03, 27], [0.3, 25], [0.45, 22], [0.62, 17], [0.67, 12], [1, 10]]), high = table([[JOINT - 0.03, 15], [0.3, 13], [0.45, 12], [0.62, 9], [0.67, 6], [1, 5]]);
    sweep(mesh, 'black_plastic', part(JOINT - 0.03, 1, (t) => { const w = wide_(t) / 2, h = high(t), r = 1.4 * (1 - smooth(0.6, 0.7, t)); return [[-w, -h + r], [w, -h + r], [w, -h * 0.3 + r], [w * 0.94, -h * 0.08 + r], [w * 0.82, r], [-w * 0.82, r], [-w * 0.94, -h * 0.08 + r], [-w, -h * 0.3 + r]]; }), { crease: 22 });
    // Hinge pin with its two heads.
    const s = all[Math.round(JOINT * m)], pin = (r, k) => sweep(mesh, 'black_plastic', [-k, k].map((d) => ({ p: add(add(s.p, s.x, d), s.y, -6), x: s.t, y: s.y, profile: Array.from({ length: 20 }, (_, i) => [r * Math.cos((i / 10) * Math.PI), r * Math.sin((i / 10) * Math.PI)]) })), { crease: 50 });
    pin(5.4, 14.6); pin(3, 16);
    turned(mesh, 'black_plastic', add(pivot, [0, -26, 0]), [0, 1, 0.12], [[13, 0], [13, 18], [12, 24], [10, 27.5], [6, 29.6], [0, 30.2]], 32);
  }
  return mesh;
}
