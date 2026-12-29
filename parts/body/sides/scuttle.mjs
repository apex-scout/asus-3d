// Side scuttle: a thick gloss black tube round a grille with a thick centre bar and two rows of small ribs, round indicator lamp at the rear.
import { fade, Mesh, panel, shifted } from '../../lib/surface.mjs';
import { edgeOf } from '../edges.mjs';
import { skin } from '../skin.mjs';
import { above, even, inset, loft, pair } from './kit.mjs';

const S = skin('side'), mesh = new Mesh(), N = 200, { ring } = edgeOf('scuttle', S);
const outer = even(ring.map((v) => v.p), N), put = (a, b, h) => above(S, a, b, h);
const FLOOR = -8;
// Heights over the wing are the scan's: frame 8 mm proud at the front, 12 at the lamp, a little lower along the top and at the rear end, centre bar 15, crown of the lens 22.
// The frame is a thick round tube: 12 mm wide at the front and along the grille, 7.5 mm round the lamp. share of the width, share of the height.
const back = Math.max(...outer.map((p) => p[0])), wide = (a) => mix(12, 7.5, fade((a - back + 112) / 75)), B0 = (Math.min(...outer.map((p) => p[1])) + Math.max(...outer.map((p) => p[1]))) / 2;
const proud = (a, b = B0) => 8 + 4.4 * fade((a - back + 190) / 80) - 2.6 * fade((a - back + 40) / 40) - 3 * fade((b - B0 - 5) / 25) * fade((a - back + 190) / 80);
function mix(a, b, t) { return a + (b - a) * t; }
const thin = (k) => { const A = inset(outer, 7.5 * k), B = inset(outer, 12 * k); return A.map((p, i) => { const t = (wide(outer[i][0]) - 7.5) / 4.5; return [mix(p[0], B[i][0], t), mix(p[1], B[i][1], t)]; }); };
const tube = Array.from({ length: 15 }, (_, i) => { const f = Math.PI * (1 - i / 14); return [0.5 + 0.5 * Math.cos(f), Math.sin(f) ** 0.8]; });
const profile = [[0, null, -10], [0, null, -5], ...tube.map(([d, h]) => [d, h]), [1, null, -5], [1.02, null, FLOOR - 1]];
loft(mesh, 'paint_black', profile.map(([d, h, fixed]) => { const row = thin(d); return row.map(([a, b]) => put(a, b, h === null ? fixed : proud(a, b) * h - 2 * (1 - h))); }), () => [1, 0, 0]);
// Dark floor. It ends under the frame, nothing to see through.
panel(mesh, shifted(S, FLOOR), inset(outer, 6).map((p) => ({ p, r: 0.4, d: 1 })), { material: 'interior', back: false });

// ---------- Lamp ----------
const inner = inset(outer, 7.4), rear = Math.max(...inner.map((p) => p[0])), span = (a) => { const y = []; inner.forEach((p, i) => { const q = inner[(i + 1) % N]; if ((p[0] - a) * (q[0] - a) <= 0 && p[0] !== q[0]) y.push(p[1] + ((q[1] - p[1]) * (a - p[0])) / (q[0] - p[0])); }); return [Math.min(...y), Math.max(...y)]; };
const L = { rx: 34 }; L.a = rear - L.rx + 2.5; [L.low, L.high] = span(L.a); L.b = (L.low + L.high) / 2; L.ry = (L.high - L.low) / 2 + 2;
const oval = (k, h, n = 72) => Array.from({ length: n }, (_, i) => { const f = (i / n) * 2 * Math.PI; return put(L.a + L.rx * k * Math.cos(f), L.b + L.ry * k * Math.sin(f), h > 0 ? h - (3 * Math.cos(f) + 1.5 * Math.sin(f)) * k : h); }); // the lamp leans with the nose of the car: proud at the front, lower at the rear and the top
const turn = (material, list, n) => loft(mesh, material, list.map(([k, h]) => oval(k, h, n)), () => [1, 0, 0]);
// Black housing, thin bright ring, silver bowl with round steps, clear domed lens.
const EDGE = 12.2;
turn('paint_black', [[1.07, FLOOR], [1.07, EDGE - 4], [1.055, EDGE - 1.4], [1.03, EDGE - 0.2], [1.0, EDGE], [0.985, EDGE - 0.8], [0.98, 0]]);
turn('chrome', [[0.99, EDGE - 3], [0.985, EDGE], [0.975, EDGE + 0.9], [0.96, EDGE + 1.1], [0.945, EDGE + 0.8], [0.94, EDGE - 0.2], [0.938, EDGE - 4]]);
turn('chrome', Array.from({ length: 48 }, (_, i) => { const k = 0.945 * (1 - i / 47.05); return [k, EDGE - 3 - 10 * (1 - (k / 0.945) ** 2) + 0.55 * Math.cos((k / 0.945) * 2 * Math.PI * 6)]; }));
turn('lamp_amber', Array.from({ length: 12 }, (_, i) => { const g = (i / 11.02) * (Math.PI / 2); return [0.12 * Math.cos(g), -1 + 9 * Math.sin(g)]; }), 40);
turn('lamp_clear', Array.from({ length: 48 }, (_, i) => { const k = 0.942 * (1 - i / 47.05); return [k, EDGE + 0.4 + 9.6 * (1 - (k / 0.942) ** 2) ** 0.75 + 0.22 * Math.cos((k / 0.942) * 2 * Math.PI * 6) * Math.min(1, (0.942 - k) * 12)]; }));

// ---------- Grille ----------
const bar = (a0, a1, mid, half, top) => {
  const xs = []; for (let i = 0; i <= 40; i++) xs.push(a0 + ((a1 - a0) * i) / 40);
  loft(mesh, 'paint_black', xs.map((a) => { const h = top(a); return [[-1, FLOOR], [-1, h - half], ...Array.from({ length: 13 }, (_, i) => { const f = Math.PI * (1 - i / 12); return [Math.cos(f), h - half + half * Math.sin(f) ** 0.9]; }), [1, h - half], [1, FLOOR]].map(([y, v]) => put(a, mid(a) + half * y, v)); }), () => [1, 0, 0], { closed: false });
};
const front = Math.min(...inner.map((p) => p[0])), mid = (a) => { const [l, h] = span(Math.max(1500, Math.min(L.a, a))); return L.b + ((l + h) / 2 - L.b) * 0.9; };
const at = (y) => { let best = 1e9; inner.forEach((p) => { if (Math.abs(p[1] - y) < 3) best = Math.min(best, p[0]); }); return best; };
bar(at(L.b) - 2, L.a - L.rx + 3, mid, 7.8, (a) => proud(a) + 2.6 * fade((a - at(L.b)) / 30));
// Two rows of short ribs on the floor.
for (const side of [1, -1]) for (let i = 0; i < 9; i++) {
  const y = L.b + side * 16.5, a = at(y) + 12 + i * 8.6; if (a > L.a - L.rx - 6) break;
  loft(mesh, 'black_plastic', [[1, FLOOR], [1, FLOOR + 4.4], [0.8, FLOOR + 5.2], [0.01, FLOOR + 5.3]].map(([k, h]) => Array.from({ length: 20 }, (_, j) => { const f = (j / 20) * 2 * Math.PI, p = (v) => Math.sign(v) * Math.abs(v) ** 0.5; return put(a + 1.9 * k * p(Math.cos(f)), y + 4.4 * k * p(Math.sin(f)), h); })), () => [1, 0, 0]);
}
await pair('scuttle', mesh);
