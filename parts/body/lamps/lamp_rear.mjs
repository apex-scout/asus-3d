// Tail lamp: gloss black surround, clear domed cover, dark crimson cover under it with a prism border, a round black window with the ringed lens deep in it,
// thin bright bars above and below like smiles.
// Run: node parts/body/lamps/lamp_rear.mjs. Places come from the photos and a still of a photo (1.03 s, no tape) with solved cameras, heights of the cover off the scan.
// Every surface under the clear cover is solid, so the lamp stays dark in the viewer.
import { cross, dot, Mesh, mix, sub, unit } from '../../lib/surface.mjs';
import { axes, clamp, comb, convex, hash, lerp, range, resample, shell, smooth, turned, waves, writePair } from './kit.mjs';
import { opening } from './opening.mjs';

// The real sides are nearly straight. The extra points take the bulge out of the shared line at half height.
// In the lamp plane x points inboard, y up.
const O = opening('lamp_rear', 'side', { count: 288, order: 12, cover: 0.9, extra: [[-94, -48], [-91.5, -72], [-88, -87], [-80, -100], [-93, 48], [114, -82]] }), { F, over, angles } = O, face = F.Z, TAU = 2 * Math.PI;
/** One even arc from the outboard side to the lower edge. The shared line has two flat bends there. It keeps the reach of the corner, plus more mm. */
const round = (c, more = 0) => {
  const n = c.h.length, i0 = Math.round((190 / 360) * n), i1 = Math.round((266 / 360) * n), dir = (i) => [Math.cos((i / n) * TAU), Math.sin((i / n) * TAU)], [a, b] = dir(i0), [d, e] = dir(i1), det = a * e - b * d, P = [(c.h[i0] * e - c.h[i1] * b) / det, (a * c.h[i1] - d * c.h[i0]) / det];
  const mid = Math.round((i0 + i1) / 2), [u, v] = dir(mid), k = 1 / Math.cos(((i1 - i0) / n) * Math.PI) - 1, r = (P[0] * u + P[1] * v - c.h[mid] - more) / k, M = [P[0] - u * r * (k + 1), P[1] - v * r * (k + 1)];
  if (process.env.SAY) console.log('corner radius', r.toFixed(1));
  return convex(null, c.h.map((h, i) => (i > i0 && i < i1 ? M[0] * dir(i)[0] + M[1] * dir(i)[1] + r : h)));
};
const near = (f, at, wide) => { const d = Math.abs(Math.atan2(Math.sin(f - at), Math.cos(f - at))); return smooth(1 - d / wide); };
const EDGE = round(convex(O.outline), 0.6), row = (c, h, list = angles) => list.map((f) => { const [x, y] = c.at(f); return over(x, y, typeof h === 'function' ? h(x, y) : h); });
const width = (f) => 19.4 - 0.8 * Math.cos(f) - 1.2 * Math.abs(Math.sin(f)) + 1.2 * near(f, 3.75, 0.9), LENS = round(EDGE.inset((f) => width(f) + 0.5, 15));
/** Height of the lens over the panel: a cubic through the tape patches of the scan (typically 0.4 mm off), rounded down at the rim. */
const dome = (x, y) => { const a = x / 100, b = y / 100; return 11.6 - 1.68 * b - 4.4 * b * b - 0.88 * b ** 3 - 1.3 * a - 2.68 * a * b - 0.54 * a * b * b - 1.43 * a * a + 0.67 * a * a * b; };
const H = (x, y) => { const s = clamp(LENS.depth(x, y) / 11); return dome(x, y) - 7.5 * (1 - Math.sqrt(1 - (1 - s) ** 2.8)); };
const cache = new Map(), top = (x, y) => { const k = x.toFixed(2) + ',' + y.toFixed(2); let v = cache.get(k); if (v === undefined) cache.set(k, (v = H(x, y))); return v; };
/** Point h mm under the lens. */
const at = (x, y, h) => over(x, y, top(x, y) - h), under = (c, h, list) => row(c, (x, y) => top(x, y) - h, list);
// Clear edge, then the prism border: narrow outboard, wide inboard and below. K is the middle of the round window.
const CLEAR = 4.2, border = (f) => 7 + 4.2 * Math.max(0, Math.cos(f)) + 5 * Math.max(0, -Math.sin(f)) + 3.5 * Math.max(0, Math.sin(f));
const RED = LENS.inset(CLEAR, 12), BORDER = LENS.inset((f) => CLEAR + border(f), 10), K = [-5, 12], memo = (g) => { const m = new Map(); return (f) => { let v = m.get(f); if (v === undefined) m.set(f, (v = g(f))); return v; }; };
const wall = memo((f) => BORDER.reach(K, f)), out = memo((f) => RED.reach(K, f)), disc = memo((f) => Math.min(1 / Math.hypot(Math.cos(f) / 56, Math.sin(f) / 53.5), out(f) - 1.5));
const polar = (f, r) => [K[0] + r * Math.cos(f), K[1] + r * Math.sin(f)], arc = (list, r, h) => list.map((f, i) => { const [x, y] = polar(f, typeof r === 'function' ? r(f) : r); return at(x, y, typeof h === 'function' ? h(f, x, y, i) : h); });
const span = (a, b, n) => range(n).map((t) => ((a + (b - a) * t) * Math.PI) / 180);

function build(side) {
  const mesh = new Mesh(), skin = (m, rows, o = {}) => shell(mesh, m, rows, { closed: true, face, ...o }), W = (k, d = 0) => EDGE.inset((f) => width(f) * k + d, 4);
  // ---------- Surround: a round bead on the paint, a fine crease, then a gloss band that falls to the foot of the lens and stops there ----------
  const bead = [[3.2, -9], [2.4, -0.6], [0.3, 0.1], [0.05, 0.5], [0.5, 1], [1.4, 1.35], [2.8, 1.4], [4.6, 1], [6.4, 0.2], [7.6, -0.7], [8, -1.25], [8.5, -1.5], [10.4, -2.7], [12.4, -4.2], [14.4, -5.7], [16.4, -7], [18, -7.8], [19.2, -8.2], [20.2, -8.5], [20.7, -9.2], [20.9, -14]];
  skin('paint_black', bead.map(([i, h]) => row(W(i / 21), h)));
  skin('rubber', [[-0.5, -14], [0, -10.4], [0.3, -10.2], [0.7, -14]].map(([i, h]) => row(W(1, i), h)));

  // ---------- Red cover ----------
  const list = range(1100).slice(0, -1).map((t) => t * TAU), DEEP = 6.5, prism = (x, y) => (0.7 + 0.6 * smooth((y - 35) / 40) + 0.5 * smooth((-y - 45) / 30)) * comb(x, y, 2.6);
  // Clear edge of the glass: black under it, with one thin light line where the rim is polished.
  skin('lamp_tail_black', [row(LENS.inset(0.7), -20), under(LENS.inset(0.7, 3), 8), under(LENS.inset(2.2, 5), 8.6), under(RED, 8.6)]);
  skin('lamp_tail_edge', [[0.75, 2.6], [1, 1.9], [1.3, 1.7], [1.6, 2.1], [1.75, 2.8]].map(([d, h]) => under(LENS.inset(d, 4), h)));
  // Border and the field round the window in one sheet of small prisms. It stops at the chambers.
  const across = 16;
  skin('lamp_tail_red', [under(RED, 8.8, list), ...range(across).map((t, j) => row(LENS.inset((f) => CLEAR + 0.4 + (border(f) - 0.4) * t, 12 - 2 * t), (x, y) => top(x, y) - DEEP - (j && j < across ? prism(x, y) : 0), list))]);
  // Reflex cells over the border: small hollow corners, each leaning a little its own way, so single cells light up as on the photos.
  const facet = (m, pts) => { const n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), s = dot(n, face) < 0 ? -1 : 1, v = (s < 0 ? pts.slice().reverse() : pts).map((p) => mesh.vertex(m, p, n.map((c) => c * s))); for (let i = 2; i < v.length; i++) mesh.tri(m, v[0], v[i - 1], v[i]); };
  // They stand in rows along the outline, every second row half a cell further, so both edges of the border stay clean.
  const ROWS = 5, COLS = 208, lane = range(ROWS).map((t) => resample(angles.map((f) => LENS.inset((g) => CLEAR + 1.9 + (border(g) - 2.6) * t, 12 - 2 * t).at(f)), COLS * 2));
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const i = c * 2 + (r & 1), n = COLS * 2, C = [lane[r][i], lane[r][(i + 2) % n], lane[r + 1][(i + 2) % n], lane[r + 1][i]], o = [0, 1].map((k) => C.reduce((s, p) => s + p[k] / 4, 0));
    if (C.some(([x, y]) => Math.hypot(x - K[0], y - K[1]) < disc(Math.atan2(y - K[1], x - K[0])) + 1.6)) continue;
    const tx = 0.18 * (hash(r, c) - 0.5), ty = 0.18 * (hash(c, r + 7) - 0.5), P = ([x, y], h) => { const u = (x - o[0]) * 0.96, v = (y - o[1]) * 0.96; return at(o[0] + u, o[1] + v, DEEP - 0.35 - h - tx * u - ty * v); }, q = C.map((p) => P(p, 0)), mid = P([o[0] + 0.5 * (hash(r, c + 31) - 0.5), o[1] + 0.5 * (hash(c, r + 41) - 0.5)], -0.42);
    const m = hash(r + 3, c + 5) > 0.85 ? 'lamp_tail_block' : 'lamp_tail_spark'; for (let k = 0; k < 4; k++) facet(m, [q[k], q[(k + 1) % 4], mid]);
  }
  // One row of small bright studs along both long sides, just inside the clear edge.
  { const C2 = LENS.inset(CLEAR + 1.3, 10), loop = resample(angles.map((f) => C2.at(f)), 260); loop.forEach(([x, y], i) => { const f = Math.atan2(y, x); if (Math.abs(Math.cos(f)) < 0.52) return; const w = 0.62, c = [[-w, -w], [w, -w], [w, w], [-w, w]].map(([a, b]) => at(x + a, y + b, DEEP + 0.2)), tip = at(x + 0.25 * (hash(i, 1) - 0.5), y + 0.25 * (hash(i, 2) - 0.5), DEEP - 0.85); for (let k = 0; k < 4; k++) facet('lamp_tail_mirror', [c[k], c[(k + 1) % 4], tip]); }); }
  // Thin red seam under the window. It widens to the border on both sides, over the window the dark field starts at once.
  const collar = (f) => disc(f) + 2.6 - 1.8 * smooth(Math.sin(f) * 3), rim2 = (f, t) => Math.min(wall(f) + 0.6, lerp(disc(f) + 0.2, Math.max(disc(f) + 0.4, collar(f)), t));
  skin('lamp_tail_red', range(10).map((t, j) => arc(list, (f) => rim2(f, t), (f, x, y) => DEEP + 0.15 + (j && j < 10 ? prism(x, y) : 0))));
  skin('lamp_tail_dark', [arc(angles, (f) => rim2(f, 1), DEEP + 0.15), arc(angles, (f) => rim2(f, 1) + 0.3, 12), arc(angles, (f) => rim2(f, 1) + 0.6, 30)]);
  // The border leans down into the chambers in dark crimson, so it has no hard inner edge.
  const lean = (d) => (f) => Math.min(wall(f), Math.max(wall(f) - d, disc(f) + 0.7));
  skin([['lamp_tail_red', 3], ['lamp_tail_wine', 9]], range(9).map((t) => arc(list, lean(4.5 * t), (f, x, y) => DEEP + 9 * t ** 1.4)));
  skin('lamp_tail_dark', [arc(list, lean(4.5), DEEP + 9), arc(list, lean(4.6), DEEP + 14), arc(list, lean(4.7), 32)]);

  // ---------- Chambers over and under the window: dark floor in wine red upright flutes, thin bars, a band of small red mirrors next to the window ----------
  const between = (t) => (f) => lerp(disc(f) - 1, wall(f) + 1.5, t), PITCH = 4.4;
  skin('lamp_tail_wine', range(24).map((t) => arc(list, between(t), (f, x) => 17 + 9 * Math.sin(Math.PI * clamp(t)) ** 0.6 + 1.1 * Math.abs(Math.sin((x * Math.PI) / PITCH)))));
  // Over the window the floor is crimson as well, with two dark slots that follow the arc.
  const sheet = (a, b, r0, r1, n = 5) => { const B = span(a, b, 420).filter((f) => wall(f) > r0 + 1); if (B.length > 9) shell(mesh, 'lamp_tail_wine', range(n).map((t) => arc(B, (f) => lerp(r0, Math.min(r1, wall(f) + 0.5), t), (f, x) => 14.6 + 0.8 * Math.abs(Math.sin((x * Math.PI) / PITCH)))), { face }); };
  sheet(18, 162, 55.5, 77); sheet(18, 50, 77, 86); sheet(130, 162, 77, 86); sheet(18, 162, 86, 92.5); sheet(18, 58, 92.5, 97); sheet(120, 162, 92.5, 97); sheet(18, 162, 97, 125, 8);
  // Each bar is a small round ridge with fine cross grooves, standing on the floor. d: distance from the middle of the window.
  // It ends where it would run into the border.
  const bar = (from, to, d, w, h) => { const free = span(from, to, 700).filter((f) => wall(f) > d + w + 0.6), B = range(520, free[0], free.at(-1)), n = 12, hold = () => d; shell(mesh, 'lamp_tail_bar', range(n).map((t) => arc(B, (f) => hold(f) - w * Math.cos(Math.PI * t), (f) => h + 5 * (1 - Math.sin(Math.PI * t) ** 0.5) + 0.22 * Math.sin(Math.PI * t) * Math.cos((f * d * TAU) / 1.9))), { face }); };
  bar(212, 330, 68, 0.9, 9); bar(214, 326, 86.5, 1.3, 8.5); bar(46, 132, 73.4, 0.9, 9); bar(62, 114, 89, 0.8, 9);
  // Rows of small upright prisms, all alike. Bright at the ends of the arc, wine red and then nearly black towards its middle.
  const mirrors = (a0, a1, r0, r1, rows, step, h, glow) => {
    const cols = Math.round(((a1 - a0) * Math.PI * r0) / 180 / step);
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const f0 = ((a0 + ((a1 - a0) * c) / cols) * Math.PI) / 180, f1 = ((a0 + ((a1 - a0) * (c + 0.94)) / cols) * Math.PI) / 180, q0 = lerp(r0, r1, r / rows), q1 = lerp(r0, r1, (r + 0.95) / rows);
      if (Math.min(wall(f0), wall(f1)) < q1 + 0.5) continue;
      const g = glow((c + 0.5) / cols) + 0.24 * (hash(c, r) - 0.5), m = g > 0.62 ? 'lamp_tail_mirror' : g > 0.3 ? 'lamp_tail_block' : 'lamp_tail_deep', side = 0.3 * (hash(c, 3) - 0.5) + 0.5 * (hash(c, r + 11) - 0.5), roll = 0.5 * (hash(r, c + 23) - 0.5);
      shell(mesh, m, range(2).map((s) => range(6).map((t) => { const [x, y] = polar(lerp(f0, f1, t), lerp(q0, q1, s)); return at(x, y, h - 0.9 * Math.sin(Math.PI * t) + roll * (t - 0.5) + (0.75 + side) * (s - 0.5) * (r % 2 ? 1 : -1)); })), { face });
    }
  };
  mirrors(36, 146, 57.4, 71.8, 4, 2.9, 13, (t) => Math.abs(t - 0.5) * 2);
  // The same prisms stand on the inboard end of the lower field.
  mirrors(302, 326, 70.2, 84.6, 4, 2.9, 12.5, (t) => 0.45 + 0.5 * t);
  // Below, one band of fine upright ribs between the two bars.
  { const B = span(213, 301.5, 900).filter((f) => wall(f) > 87); shell(mesh, 'lamp_tail_deep', range(8).map((t) => arc(B, (f) => lerp(69.5, 85, t), (f, x) => 13 + 3 * t + 1.5 * Math.abs(Math.sin((x * Math.PI) / 3.4)))), { face }); }

  // ---------- Round black window, a cone down to the ringed lens, which sits outboard and deep ----------
  const L = axes(F.at(-17.5, 15, -18), F.Z), OUT = 38.5, IN = 11, circle = (r, z) => angles.map((f) => L.at(r * Math.cos(f), r * Math.sin(f), z)), lip = (d, h) => arc(angles, (f) => disc(f) - d, h);
  const foot = circle(OUT + 1.5, 6), even = (loop) => { const q = loop.map((p) => { const d = sub(p, F.origin); return [dot(d, F.X), dot(d, F.Y), dot(d, F.Z)]; }), w = [0, 1, 2].map((k) => waves(q.map((p) => p[k]), 4)); return q.map((_, i) => F.at(w[0][i], w[1][i], w[2][i])); }, neck = even(lip(2.6, IN + 0.8));
  skin('lamp_tail_smoke', [lip(-0.6, 26), lip(-0.3, IN - 3.4), lip(0.1, IN - 4), lip(0.8, IN - 3.8), lip(1.6, IN - 2), neck, ...range(16, 0.08, 1).map((t) => neck.map((p, i) => mix(p, foot[i], t).map((v, k) => v - 5 * F.Z[k] * Math.sin(Math.PI * t) ** 2 * 0.6)))], {});
  skin('lamp_tail_edge', [[-0.1, IN - 3.9], [0.05, IN - 4.25], [0.3, IN - 4.35], [0.55, IN - 4.2], [0.7, IN - 3.8]].map(([d, h]) => lip(d, h)));
  // Fine rings run from the middle nearly to the black cone. They get darker on the way out, so the bright middle has no hard edge.
  turned(mesh, 'lamp_tail_ring', L, [[OUT + 1.6, 6], [OUT + 0.6, 7.2], [OUT - 0.6, 7.4], [OUT - 1.2, 6], [OUT - 1.6, 2]], { count: 160 });
  const groove = (r) => 0.36 * (0.5 + 0.5 * Math.cos((r / 1.45) * TAU)) ** 4, bed = (r) => 2.4 * (1 - (r / OUT) ** 2) - 0.6, disk = (from, to, m) => turned(mesh, m, L, range(Math.round((from - to) / 0.145)).map((t) => { const r = lerp(from, to, t); return [Math.max(0.01, r), bed(r) - groove(r)]; }), { count: 160 });
  disk(36.9, 28.275, 'lamp_tail_halo'); disk(28.275, 23.925, 'lamp_tail_rings_c'); disk(23.925, 18.125, 'lamp_tail_rings_b'); disk(18.125, 1.2, 'lamp_tail_rings');
  // A thin raised lip where the bright part ends, as on the car.
  turned(mesh, 'lamp_tail_ring', L, [[28.9, 0.5], [28.7, 1.3], [28.3, 1.6], [27.9, 1.3], [27.7, 0.5]], { count: 160 });
  // Small clear pip in the middle, and a smooth clear dome over the rings that carries one soft highlight.
  turned(mesh, 'lamp_tail_rings', L, [[1.4, 2], [1.35, 2.7], [1, 3.1], [0.5, 3.3], [0.01, 3.35]], { count: 32 });
  turned(mesh, 'lens_tail', L, range(18, 0, 1).map((t) => [Math.max(0.01, 36.6 * Math.cos((t * Math.PI) / 2)), 2 + 6 * Math.sin((t * Math.PI) / 2)]), { count: 120 });

  // Moulded maker's marks in the lower inboard corner, too small to read on the photos: a ring with an E.
  const M = [68, -80], stroke = (x0, y0, x1, y1, w = 0.28) => { const l = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / l) * w, ny = ((x1 - x0) / l) * w, line = (g) => range(4).map((t) => at(M[0] + side * lerp(x0, x1, t) + g * nx, M[1] + lerp(y0, y1, t) + g * ny, DEEP - 0.4)); shell(mesh, 'lamp_tail_deep', [line(-1), line(1)], { face }); };
  for (let i = 0; i < 24; i++) { const a = (i / 12) * Math.PI, b = ((i + 1) / 12) * Math.PI; stroke(3.2 * Math.cos(a), 3.2 * Math.sin(a), 3.2 * Math.cos(b), 3.2 * Math.sin(b), 0.22); }
  for (const s of [[-1, -1.6, -1, 1.6], [-1, 1.6, 1.1, 1.6], [-1, 0, 0.8, 0], [-1, -1.6, 1.1, -1.6]]) stroke(...s);

  // Closed housing behind.
  for (const [m, by, flip] of [['black_plastic', 0, true], ['lamp_tail_black', 1, false]]) skin(m, [row(LENS.inset(-0.9 + by), -14), row(LENS.inset(-0.9 + by), -42 + by), row(LENS.inset(9, 6), -52 + by), row(LENS.inset(26, 9), -60 + by), angles.map((f) => over(K[0] + 0.01 * Math.cos(f), K[1] + 0.01 * Math.sin(f), -62 + by))], { flip });
  // The clear cover: a wall out of the groove, a round shoulder, the dome. One smooth skin.
  const shoulder = [0, 0.04, 0.18, 0.45, 0.85, 1.4, 2.1, 3, 4, 5.2, 6.4, 8, 9.6].map((d) => LENS.inset(d, Math.min(8, d))), by = (r, h) => angles.map((f) => { const [x, y] = polar(f, r(f)); return over(x, y, h ?? top(x, y)); }), last = shoulder.at(-1);
  const rows = [by((f) => LENS.reach(K, f), -13.5), by((f) => LENS.reach(K, f), -6), ...shoulder.map((c) => by((f) => c.reach(K, f))), ...range(34, 0.97, 0.004).map((k) => by((f) => last.reach(K, f) * k))];
  // The normals come from the surface itself, so the reflection runs on without a kink.
  const slope = (i, j) => { if (i < 15) return null; const p = rows[i][j], d = sub(p, F.origin), x = dot(d, F.X), y = dot(d, F.Y), e = 0.4; return unit(cross(sub(at(x + e, y, 0), at(x - e, y, 0)), sub(at(x, y + e, 0), at(x, y - e, 0)))); };
  skin('lens_tail', rows, { normal: slope });
  return mesh;
}
await writePair('lamp_rear', build);
