// Door handles, gloss black. The left one has the lock, the right one has none.
import { fade, mirrored, Mesh } from '../../lib/surface.mjs';
import { HANDLE } from '../shapes.mjs';
import { skin } from '../skin.mjs';
import { above, loft, save } from './kit.mjs';

const S = skin('side'), FROM = -106, TO = 124; // along the door from the middle of the bowl, plus is to the rear
const mix = (a, b, t) => a + (b - a) * t, pw = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const END = 1.5; // the feet reach this far past both tips of the grip
/** The grip runs from tip to tip in one arc, thickest in the middle. Outer face, inner face and half height at x, over the plain door skin. */
function shape(x) {
  const u = Math.min(1, x < 0 ? x / (FROM - END) : x / (TO + END)), top = 5 + 26 * (1 - u ** 2.1);
  const half = (x < 0 ? 15.4 - 3.4 * u ** 2 : 15.4 - 1.2 * u ** 2) * (1 - u ** (x < 0 ? 5 : 6)) ** 0.5;
  return { top: u > 0.9 ? mix(-3, top, Math.sqrt(1 - ((u - 0.9) / 0.1) ** 2)) : top, up: 7.5, half: Math.max(0.02, half), b: HANDLE.b + 0.057 * x };
}
/**
 * The feet are part of the same skin. joined: 0 where the hand goes through, 1 where the grip stands on the door. The underside runs down
 * to the door in one bend at the edge of the bowl. The foot is a little wider than the grip, with a soft hollow between the two.
 */
const FEET = { rear: { from: 43, wide: 19, tip: TO + END }, front: { from: -50, wide: 16.5, tip: FROM - END } };
function foot(x, grip) {
  const f = x > 0 ? FEET.rear : FEET.front, dir = Math.sign(f.from), l = (x - f.from) * dir, k = Math.max(0, 1 - ((f.tip - x) * dir) / 46);
  const wide = f.wide * Math.sqrt(Math.max(0, 1 - k ** 2.4)), length = (f.tip - f.from) * dir;
  return { joined: fade(l / 15), flare: Math.max(0, wide - grip.half) * fade((l - 1) / 26), floor: mix(-14, -3, fade((l - 12) / 20)), shoulder: mix(9, 2, Math.min(1, Math.max(0, l / length))) };
}
/** One closed row round the handle at x: 28 steps over the outer face, 44 over the underside or down the feet. */
const OVER = 28, UNDER = 44;
function row(x) {
  const g = shape(x), f = foot(x, g), mid = g.top - g.up, floor = Math.min(f.floor, mid - 2), from = Math.max(mid, 5), low = g.top - 15, out = [], rim = (h) => f.flare * fade((from - h) / Math.max(3, from - f.shoulder)), put = (lat, h) => out.push(above(S, HANDLE.a + x, g.b + lat, h));
  for (let j = 0; j <= OVER; j++) { const w = (j / OVER) * Math.PI, h = mid + g.up * pw(Math.sin(w), 0.86); put(g.half * pw(Math.cos(w), 0.8) + (j < OVER / 2 ? 1 : -1) * rim(h), h); }
  for (let j = 1; j < UNDER; j++) {
    const t = j / UNDER, w = Math.PI * (1 + t), side = t < 0.5 ? -1 : 1, d = Math.min(t, 1 - t) * 2; // d: 0 at the widest point, 1 in the middle of the underside
    const free = [g.half * pw(Math.cos(w), 0.8), mid + (mid - low) * pw(Math.sin(w), 0.86)];
    const v = Math.min(1, d / 0.8), h = mix(mid, floor, v), wall = g.half + rim(h);
    const stand = [side * wall * (d > 0.8 ? (1 - d) / 0.2 : 1), h];
    put(mix(free[0], stand[0], f.joined), mix(free[1], stand[1], f.joined));
  }
  return out;
}
const spread = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * (1 - Math.cos((i / n) * Math.PI))) / 2);
const away = (p) => { const s = S.at(HANDLE.a, HANDLE.b), x = Math.max(FROM, Math.min(TO, S.param(p)[0] - HANDLE.a)), g = shape(x); return [(S.residual(p) - (g.top - 7.5)) * s.n[0], p[1] - g.b, 0]; };
function handle(lock) {
  const mesh = new Mesh();
  loft(mesh, 'paint_black', spread(FROM - END, TO + END, 240).map(row), away);
  if (lock) {
    const x = TO - 26, s = shape(x), slope = (shape(x + 4).top - shape(x - 4).top) / 8, ring = (r, h) => Array.from({ length: 40 }, (_, j) => { const f = (j / 40) * 2 * Math.PI; return above(S, HANDLE.a + x + r * Math.cos(f), s.b + r * Math.sin(f), s.top + slope * r * Math.cos(f) + h); });
    loft(mesh, 'chrome', [[7.6, -3], [7.6, 0.4], [7.3, 0.9], [6.8, 1], [6.3, 0.8], [6, 0.2], [5.9, -0.4], [5.6, -0.5], [3, -0.4], [0.01, -0.35]].map(([r, h]) => ring(r, h)), () => [1, 0, 0]);
    // Key slot.
    loft(mesh, 'interior', [[1, 0], [0.01, 0]].map(([k]) => Array.from({ length: 24 }, (_, j) => { const f = (j / 24) * 2 * Math.PI; return above(S, HANDLE.a + x + 0.75 * k * Math.cos(f), s.b + 3.6 * k * Math.sin(f), s.top + slope * 0.75 * k * Math.cos(f) - 0.2); })), () => [1, 0, 0]);
  }
  return mesh;
}
await save('handle_l', handle(true));
await save('handle_r', mirrored(handle(false)));
