// Washer jet and the winged badge. Sizes from a photo (badge 122 mm wide, ring 50 mm across), shapes from the close-ups.
import { add, cross, Mesh, unit } from '../../lib/surface.mjs';
import { normalAt, on, S } from './panel.mjs';
import { plate, smooth, tube, turned } from './kit.mjs';

/** Washer jet, left: a rounded black pod with its nozzle towards the glass. */
export function jet() {
  const mesh = new Mesh(), at = [253, 1232], n = normalAt(...at), z = unit(cross([1, 0, 0], n)), x = cross(n, z), p0 = on(...at), rows = [], W = 7.2, L = 11.5, H = 9.5;
  const place = (u, v, h) => { const flat = add(add(p0, x, u), z, v), [a, b] = S.foot(flat), s = S.at(a, b); return add(s.p, s.n, h); };
  for (let i = 0; i <= 10; i++) { const f = (i / 10) * (Math.PI / 2), k = Math.max(0.02, Math.cos(f) ** 0.55), h = H * Math.sin(f) ** 0.9; rows.push(Array.from({ length: 40 }, (_, j) => { const g = (j / 40) * 2 * Math.PI, c = Math.cos(g), s = Math.sin(g), e = (v) => Math.sign(v) * Math.abs(v) ** 0.72, v = L * k * e(s); return place(W * k * e(c), v, i ? h * (1 - 0.28 * smooth(-L, L, v)) : -2); })); }
  tube(mesh, 'black_plastic', rows, { caps: false });
  // Which way is the glass: z runs along the skin, the nozzle looks to the rear.
  const back = z[2] < 0 ? 1 : -1; plate(mesh, 'interior', (u, v, h) => place(u, back * (L - 1.3) + back * h, 3.6 + v), [[-3.2, -1.6], [3.2, -1.6], [3.2, 1.6], [-3.2, 1.6]], { from: -2, to: 1, bevel: 0.2 });
  return mesh;
}

const LETTERS = { // 0 to 1 high, widths as on the badge
  M: { w: 0.95, p: [[[0, 0], [0, 1], [0.24, 1], [0.475, 0.42], [0.71, 1], [0.95, 1], [0.95, 0], [0.77, 0], [0.77, 0.68], [0.56, 0.14], [0.39, 0.14], [0.18, 0.68], [0.18, 0]]] },
  I: { w: 0.19, p: [[[0, 0], [0, 1], [0.19, 1], [0.19, 0]]] },
  N: { w: 0.78, p: [[[0, 0], [0, 1], [0.2, 1], [0.6, 0.34], [0.6, 1], [0.78, 1], [0.78, 0], [0.58, 0], [0.18, 0.66], [0.18, 0]]] },
};
export function badge() {
  const mesh = new Mesh(), z0 = 1800, n = normalAt(0, z0), x = [1, 0, 0], y = unit(cross(n, x)), up = y[1] > 0 ? y : y.map((v) => -v), p0 = on(0, z0);
  const place = (u, v, h) => { const s = S.at(...S.foot(add(add(p0, x, u), up, v))); return add(s.p, s.n, h); };
  // Wings: a plate with five feathers, each a tilted slat, stepped like the real one.
  const low = -17.6, high = 13.6, tip = (v) => 61 - ((high - v) / (high - low)) ** 0.9 * 31;
  for (const s of [1, -1]) {
    const cut = (a, b, o = 0) => { const N = 10, r = []; for (let i = 0; i <= N; i++) { const v = a + ((b - a) * i) / N; r.push([s * (tip(v) - o), v]); } return [[s * 18, a], ...r, [s * 18, b]]; };
    plate(mesh, 'chrome', place, cut(low, high), { from: -1.5, to: 2.2, bevel: 0.7 });
    const F = 5, step = (high - low - 1.6) / F;
    for (let i = 0; i < F; i++) { const a = low + 0.8 + i * step, b = a + step - 0.7; plate(mesh, 'chrome', place, cut(a, b, 1.6), { from: 1.5, bevel: 0.35, tilt: ([, v]) => 2.5 + 1.5 * ((b - v) / (b - a)) }); }
  }
  // Ring, black dome, thin silver line, letters.
  const flat = place(0, 0, 0); 
  turned(mesh, 'chrome', flat, n, [[25, -3], [25, 3], [24.6, 4.4], [23.7, 5.2], [22.8, 5.2], [22.2, 4.6], [22, 3.6]], 72);
  const dome = (r) => 3.7 + 1.1 * (1 - (r / 22) ** 2), list = Array.from({ length: 12 }, (_, i) => 22.1 - (22.1 * i) / 11);
  turned(mesh, 'paint_black', flat, n, list.map((r) => [Math.max(0, r), dome(r)]), 72);
  turned(mesh, 'chrome', flat, n, [[20.9, dome(20.9) - 0.1], [20.9, dome(20.9) + 0.18], [20.1, dome(20.1) + 0.18], [20.1, dome(20.1) - 0.1]], 72);
  const tall = 11.2, gap = 0.2, word = [...'MINI'], total = word.reduce((s, c) => s + LETTERS[c].w, 0) + gap * 3; let u = (-total * tall) / 2;
  const stand = (a, b, h) => add(add(add(flat, x, a), up, b), n, dome(Math.hypot(a, b)) + h);
  for (const c of word) { for (const p of LETTERS[c].p) plate(mesh, 'chrome', stand, p.map(([a, b]) => [u + a * tall, (b - 0.5) * tall]), { from: -0.3, to: 0.35, bevel: 0.12 }); u += (LETTERS[c].w + gap) * tall; }
  return mesh;
}
