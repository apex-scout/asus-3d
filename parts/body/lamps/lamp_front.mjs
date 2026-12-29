// Headlamp: broad gloss band, seal, clear lens with a fluted skirt, black glossy housing, projector in a double chrome ring with glass studs,
// BI-XENON plate, ribbed indicator with a faint amber tint, black half round piece with a bright line on the inboard edge.
// Run: node parts/body/lamps/lamp_front.mjs
// Places were measured in three views with solved cameras: a photo and stills of the photos (2.97 s) and a photo (0.2 s), which have no tape.
import { add, curve, dot, Mesh, mix, sub, unit } from '../../lib/surface.mjs';
import { axes, clamp, hash, lerp, range, shell, smax, smin, smooth, turned, writePair } from './kit.mjs';
import { opening } from './opening.mjs';

const O = opening('lamp_front', 'bonnet'), { F, ring, edge, over, angles, radius } = O, face = F.Z, TAU = 2 * Math.PI;

// ---------- Edge of the glass: distance to the shared line every 20 degrees, from the three views, then one smooth oval ----------
const INSET = [34.7, 38, 43, 39, 28.5, 24.9, 24.4, 24.4, 24.8, 25.4, 25.6, 22, 20, 21.8, 25.6, 30, 33, 34.6];
const inset = (f) => { const a = ((((f / TAU) % 1) + 1) % 1) * 18, i = Math.floor(a); return lerp(INSET[i % 18], INSET[(i + 1) % 18], a - i); };
const WAVES = (() => { const n = 360, list = range(n).slice(1).map((t) => t * TAU), r = list.map((f) => Math.hypot(...edge(f, inset(f)))); return [0, 1, 2, 3, 4].map((k) => [k ? 2 / n : 1 / n, k].concat([Math.cos, Math.sin].map((g) => list.reduce((s, f, i) => s + r[i] * g(k * f), 0)))); })();
const rim = (f) => WAVES.reduce((s, [w, k, a, b]) => s + w * (a * Math.cos(k * f) + b * Math.sin(k * f)), 0);
/** Point on the oval, moved out by d mm. */
const oval = (f, d = 0) => { const e = 0.01, at = (g) => [rim(g) * Math.cos(g), rim(g) * Math.sin(g)], p = at(f), a = at(f - e), b = at(f + e), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + ((b[1] - a[1]) / l) * d, p[1] - ((b[0] - a[0]) / l) * d]; };
const row = (d, h) => angles.map((f) => { const q = oval(f, d); return over(q[0], q[1], typeof h === 'function' ? h(f) : h); });
const TRENCH = 6.2, RIM = -3.4; // width of the dark groove between band and glass, height of the edge of the glass over the paint

// ---------- Outer lens: one clear dome. Its height over the bonnet skin is a cubic through the tape patches of the scan ----------
const C = [2, 0], bulge = (x, y) => { const a = x / 100, b = y / 100; return smin(smax(-4.8 - 7.3 * b + 4.7 * b * b + 2.4 * b ** 3 + 1.2 * a - 2.2 * a * b + 1.1 * a * b * b + 3.2 * a * a + 2.5 * a * a * b - 1.2 * a ** 3, -7, 4), 0.5, 4); };
const lensRow = (k, h) => angles.map((f) => { const q = mix(C, oval(f), k); return over(q[0], q[1], lerp(RIM, bulge(...q), smooth((1 - k) / 0.42)) + h); });
/** Point h mm over the lens at a place of the lamp plane. */
const onLens = (x, y, h) => { const dx = x - C[0], dy = y - C[1], r = Math.hypot(dx, dy) || 1e-6; let f = Math.atan2(dy, dx); for (let i = 0; i < 6; i++) { const p = oval(f); f += Math.atan2(dy, dx) - Math.atan2(p[1] - C[1], p[0] - C[0]); } const p = oval(f), k = Math.min(1, r / Math.hypot(p[0] - C[0], p[1] - C[1])); return over(x, y, lerp(RIM, bulge(x, y), smooth((1 - k) / 0.42)) + h); };

// Everything inside looks straight ahead: the circles in the three views have just the width that asks for.
const Z = [0, 0, 1], P = axes(F.at(22.5, 44.6, -8), Z), I = axes(F.at(-35.4, -63.3, -16), Z);
/** Pushes the housing back where a lamp stands in it, so each one sits in its own round hole. It runs into the floor in a soft hollow, a sharp change shows as a bright line. */
const carve = (p, wide = 0) => [[P, 60, -50, 14], [I, 45, -44, 9 + 30 * wide]].reduce((q, [A, r, z, soft]) => { const d = sub(q, A.origin), h = dot(d, A.Z), k = 1 - smooth((Math.hypot(dot(d, A.X), dot(d, A.Y)) - r) / soft); return add(q, A.Z, (smin(h, z, 18) - h) * k); }, p);

// Strokes of the letters on the plate, on a field of 4 by 6.
const LETTERS = { B: [[0, 0, 0, 6], [0, 6, 3, 6], [3, 6, 3, 3.2], [0, 3.2, 3.6, 3.2], [3.6, 3.2, 3.6, 0], [3.6, 0, 0, 0]], I: [[0.5, 0, 0.5, 6]], '-': [[0, 3, 2, 3]], X: [[0, 0, 4, 6], [0, 6, 4, 0]], E: [[0, 0, 0, 6], [0, 6, 3.4, 6], [0, 3.1, 3, 3.1], [0, 0, 3.4, 0]], N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]], O: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 0], [4, 0, 0, 0]] };
const WIDE = { I: 1, '-': 2 };

function build(side) {
const mesh = new Mesh(), skin = (m, rows, o = {}) => shell(mesh, m, rows, { closed: true, face, ...o });

// ---------- Gloss band: one broad, nearly flat face up to the groove ----------
const G = O.half;
{
  const rows = [[0, -12], [0, -4.6], [0.05, -2.1], [0.4, -1.1], [1, -0.6], [1.8, -0.35]].map(([i, h]) => ring(G + i, h)), start = ring(G + 1.8, 0), flat = start.map((p) => { const d = sub(p, F.origin); return [dot(d, F.X), dot(d, F.Y)]; });
  for (const t of [0.05, 0.12, 0.21, 0.32, 0.44, 0.56, 0.67, 0.77, 0.85, 0.915, 0.96, 0.985, 1]) rows.push(angles.map((f, i) => { const q = mix(flat[i], oval(f, TRENCH + 1.8), t); return over(q[0], q[1], -0.35 - 0.9 * smooth(t) + 0.8 * Math.sin(Math.PI * t)); }));
  rows.push(...[[1.6, -1.27], [1.32, -1.33], [1, -1.46], [0.66, -1.7], [0.36, -2.06], [0.14, -2.52], [0.03, -3.05], [0, -3.6], [0, -12]].map(([d, h]) => row(TRENCH + d, h)));
  skin('paint_black', rows);
  // Thin dark lip between band and paint. It hides the rolled edge of the bonnet in the gap.
  skin('lamp_head_disc', [[-G - 1.2, -1.2], [-G - 1.1, -0.35], [-G - 0.8, -0.15], [-G, -0.25], [G * 0.6, -0.8], [G + 0.3, -2]].map(([i, h]) => ring(i, h)));
  // Rubber in the bottom of the groove.
  skin('rubber', [[0.3, -14], [0.2, -10.6], [-0.8, -9.8], [-2.4, -9.8], [-3.6, -10.8], [-4, -14]].map(([d, h]) => row(TRENCH + d, h)));
  // Skirt of the lens: fine upright flutes, seen past the edge of the glass.
  const n = 3000, list = range(n).slice(0, -1).map((t) => t * TAU), teeth = Math.round((TAU * 125) / 1.9), wall = (d, h, a) => list.map((f) => { const q = oval(f, d + a * Math.cos(f * teeth)); return over(q[0], q[1], h); });
  skin('lamp_head_flute', [wall(0.4, RIM - 0.7, 0), wall(1.2, RIM - 1.1, 0.4), wall(3.1, -9.6, 0.4), wall(3.1, -13, 0)]);
}

// ---------- Black housing: a wall that falls away from the glass and rounds into a floor that is lower outboard ----------
const many = range(600).slice(0, -1).map((t) => t * TAU), mouth = (k, h) => many.map((f) => { const q = mix(C, oval(f, -0.5), k); return over(q[0], q[1], typeof h === 'function' ? h(f) : h); }), floor = (k, h) => many.map((f) => { const q = mix(C, oval(f, -0.5), k); return F.at(q[0], q[1], h); });
{
  const step = [[1, RIM - 1.2], [0.985, -6], [0.965, -7.4], [0.95, -9], [0.945, -12.5]].map(([k, h]) => mouth(k, h));
  const LEDGE = 0.2, ledge = (f) => 2.6 * (0.35 + 0.65 * smooth(0.5 + Math.cos(f - 0.5))), blend = [...range(20, 0, LEDGE - 0.012), ...range(14, LEDGE - 0.01, LEDGE + 0.014), ...range(96, LEDGE + 0.022, 1)].map((t) => { const s = smooth(t), k = lerp(0.943, 0.3, t ** 1.5), drop = smooth((t - LEDGE + 0.008) / 0.02) * (1 - smooth((t - LEDGE) / 0.5)), a = mouth(k, (f) => -13.5 - 25 * Math.sin((t * Math.PI) / 2) - drop * ledge(f)), b = floor(k, -34 - 14 * t); return a.map((p, i) => mix(p, b[i], s)); });
  // A fine step runs round the bowl beside the glass, strongest outboard and on top.
  skin([['lamp_head_black', 1], ['lamp_head_inner', step.length + blend.length + 24]], [...step, ...blend, ...range(24, 0.28, 0.02).map((k) => floor(k, -48))].map((r, i) => r.map((p) => carve(p, smooth((i - 5) / 50)))));
}
// Housing behind it all, so nothing is open from the engine bay. Black from the front as well: that is what shows past the lamps at a steep angle.
for (const [m, by, flip] of [['black_plastic', 0, true], ['lamp_head_black', 1.5, false]]) skin(m, [[1.03, -7 + by, 1], [1.05, -30 + by], [0.98, -60 + by], [0.72, -90 + by], [0.4, -102 + by], [0.02, -104 + by]].map(([k, h, top]) => (top ? mouth(1.012, -9.5) : floor(k - by / 100, h))), { flip, face });

const sphere = (r, from, rise, n = 14) => range(n).map((t) => [Math.max(0.01, r * Math.cos((t * Math.PI) / 2)), from + rise * Math.sin((t * Math.PI) / 2)]);

// ---------- Projector: glass eye, double chrome ring, short barrel with a row of glass studs ----------
{
  const STUDS = 12, turnP = (m, list, o) => turned(mesh, m, P, list, { count: 160, ...o });
  turned(mesh, 'lamp_head_inner', P, [[72, -64], [68, -44], [66.6, -40], [65, -39], [63.4, -39.4], [62, -44], [61, -50], [56, -54], [38, -56]], { count: 128 });
  turnP('lamp_head_barrel', curve([[39, -4], [41.6, -4.8], [43.7, -7.4], [45.2, -11.5], [46.4, -16], [47.9, -21], [48.7, -25], [48.2, -27.6], [46.4, -28.8], [42, -29.2]], 0.6));
  turnP('lamp_head_black', [[43.4, -29], [42, -36], [41, -54]]);
  turnP('lamp_head_chrome', curve([[39.6, -5.6], [40.2, -3.2], [39.7, -1], [38.6, -0.2], [37.6, -0.7], [37.2, -2]], 0.5));
  turnP('lamp_head_black', [[37.6, -1.9], [36.9, -2.3], [36.1, -2.1]]);
  turnP('lamp_head_chrome', curve([[36.5, -2.2], [36.1, -1.1], [35.3, -0.8], [34.6, -1.6], [34.2, -4], [34, -8]], 0.5));
  // Eight of the twelve places: from the inboard shoulder over the top to the lower outboard side. Below and inboard no photo shows one.
  for (let k = -3; k <= 4; k++) {
    const mid = (28 * Math.PI) / 180 + (k * TAU) / STUDS, A = axes(P.at(44 * Math.cos(mid), 44 * Math.sin(mid), -13), unit(add(add(P.X.map((v) => v * Math.cos(mid)), P.Y, Math.sin(mid)), P.Z, 0.5)), P.Z);
    const dome = (m, list) => turned(mesh, m, A, list, { count: 40, stretch: 0.84 });
    dome('lamp_head_chrome', [[8.8, -2.4], [8.4, 0.6], [7.9, 1.6], [7.2, 1.9], [6.6, 1.6]]);
    dome('lamp_head_stud', sphere(6.9, 1.3, 3.8, 14));
  }
  // Inside: a black tube with a fine bright step half way, and a cool bowl far behind, so the eye looks deep and clear.
  turnP('lamp_head_black', [[34.1, -7], [33.4, -14], [33, -24]]);
  turnP('lamp_head_line', curve([[33.4, -12.6], [32, -12.2], [31.2, -12.8], [31, -14.2], [31.4, -16]], 0.5));
  turnP('lamp_head_bowl', [[33.1, -24], [31, -34], [26, -43], [17, -50], [8, -53], [0.01, -53.5]]);
  turnP('lens_eye', sphere(34.4, -5, 12, 20));
}

// ---------- Plate under the projector: bright, bent like a smile upside down, with BI-XENON pressed into it ----------
{
  const A = [-36, -43, 15], B = [23, -47, -18], on = (s, t, h = 0) => {
    const c = mix(A, B, s), w = 0.15 + 13 * Math.sin(Math.PI * clamp(s ** 0.9, 0.004, 0.996)) ** 0.75, q = [c[0], c[1] + 11 * s * (1 - s) - 0.55 * w * t, c[2] + 66 * s * (1 - s) - 6 + 0.83 * w * t];
    return P.at(q[0], q[1] + 0.83 * h, q[2] + 0.55 * h);
  };
  const up = add(P.Y.map((v) => v * 0.83), P.Z, 0.55), bow = (t) => -1.1 * Math.sin(Math.PI * t), sheet = (h) => range(10).map((t) => range(90).map((s) => on(s, t, bow(t) + h)));
  shell(mesh, 'lamp_head_plate', sheet(0), { face: up }); shell(mesh, 'lamp_head_plate', sheet(-1.6), { face: up.map((v) => -v) });
  const a = sheet(0).at(-1), b = sheet(-1.6).at(-1); shell(mesh, 'lamp_head_plate', [a, a.map((p, i) => add(mix(p, b[i], 0.5), P.Z, 0.5)), b], { face: P.Z });
  // Letters read from the left in both lamps, so the lamp that gets mirrored takes them turned round.
  let x = 0; const strokes = []; for (const c of 'BI-XENON') { for (const [x0, y0, x1, y1] of LETTERS[c]) strokes.push([x + x0, y0, x + x1, y1]); x += (WIDE[c] ?? 4) + 1.6; }
  const wide = x - 1.6, put = (u, v, h) => { const s = 0.27 + 0.46 * (side > 0 ? u / wide : 1 - u / wide), t = 0.76 - (v / 6) * 0.4; return on(s, t, bow(t) + h); };
  for (const [x0, y0, x1, y1] of strokes) { const l = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / l) * 0.26, ny = ((x1 - x0) / l) * 0.26; shell(mesh, 'lamp_head_letter', [-1, 1].map((g) => range(3).map((t) => put(lerp(x0, x1, t) + g * nx, lerp(y0, y1, t) + g * ny, 0.06))), { face: up }); }
}

// ---------- Indicator: silver bowl in upright ribs with amber fields, rings in the middle, clear cover ----------
{
  const R = 36, PITCH = 3.8, at = (x, y, z) => I.at(x, y, z);
  // The housing is a satin grey barrel, its lip stays black.
  turned(mesh, 'lamp_head_satin', I, [[53, -52], [49.6, -38], [47.6, -26], [46.6, -16], [46.1, -10.6], [45.6, -9.2]], { count: 112 });
  turned(mesh, 'lamp_head_black', I, [[45.7, -9.3], [45.1, -8], [44.2, -6.8], [42.8, -6.4], [41.6, -8], [40.6, -12]], { count: 112 });
  turned(mesh, 'lamp_head_rim', I, curve([[40.4, -14], [40, -5], [39.4, -2.8], [38.2, -2], [37.2, -2.6], [36.8, -5], [36.2, -14]], 0.8), { count: 112 });
  // Upright ribs, each cut into short facets of uneven length. Every facet leans its own way, so the bowl sparkles.
  const N = Math.round((2 * R) / PITCH), deep = (x, y, g) => -7 - 9 * (1 - (x * x + y * y) / (R * R)) - 2 * g * g;
  // Straight ahead the amber bulb shows as two arcs over and under the middle, joined by paler pieces at the sides. The rim stays silver.
  const tone = (a, b, k) => { const r = Math.hypot(a, b), up = Math.abs(b) / (r || 1), p = Math.exp(-(((r - 0.5) / 0.24) ** 2)) * (0.3 + 0.7 * up ** 1.4) + 0.28 * (k - 0.5); return p > 0.82 ? 'lamp_head_amber_deep' : p > 0.6 ? 'lamp_head_amber' : p > 0.37 ? 'lamp_head_amber_pale' : 'lamp_head_cup'; };
  for (let r = 0; r < N; r++) {
    const x0 = -R + (2 * R * r) / N, wide = (2 * R) / N, chord = (x) => Math.sqrt(Math.max(0, R * R - x * x)), H = chord(x0 + wide / 2), cuts = [-1];
    for (let k = 0; cuts.at(-1) < 1 - 1.6 / H; k++) cuts.push(Math.min(1, cuts.at(-1) + (2.6 + 4.6 * hash(r, k)) / H));
    cuts[cuts.length - 1] = 1; const lift = cuts.map((_, k) => 0.6 * (hash(k, r + 40) * 2 - 1));
    for (let k = 1; k < cuts.length; k++) for (const half of [0, 1]) shell(mesh, tone((x0 + wide * (0.25 + half / 2)) / R, ((cuts[k - 1] + cuts[k]) / 2) * H / R, hash(r + 7, k + 13)), range(2).map((t) => range(3, half / 2, (half + 1) / 2).map((u) => { const x = clamp(x0 + wide * u, -R + 0.01, R - 0.01), v = lerp(cuts[k - 1], cuts[k], t), y = v * chord(x); return at(x, y, deep(x, y, u - 0.5) + lerp(lift[k - 1], lift[k], t)); })), { face: I.Z });
  }
  const M = axes(I.at(-2, -1.5, 0), I.Z); turned(mesh, 'lamp_head_cup', M, range(60).map((t) => { const r = Math.max(0.01, 10.5 * (1 - t)); return [r, -8 + 1.6 * (1 - (r / 10.5) ** 2) + 0.42 * Math.cos((r * TAU) / 2.1)]; }), { count: 72 });
  turned(mesh, 'lens_head', I, sphere(36.9, -4.2, 5.5, 9), { count: 80 });
}

// ---------- Behind the half round piece stands a satin grey tube, seen from the side. It runs straight back into the housing ----------
{
  const D = [-131, -24.5], R = 31, on = range(160, -1.7, 1.7).map((f) => [D[0] + R * Math.cos(f), D[1] + R * Math.sin(f)]).filter(([x, y]) => Math.hypot(x, y) < rim(Math.atan2(y, x)) - 2.5);
  const row2 = (r, back) => on.map(([x, y]) => { const u = [(x - D[0]) / R, (y - D[1]) / R], q = [D[0] + u[0] * r, D[1] + u[1] * r]; return add(onLens(q[0], q[1], -1.2), Z, -back); });
  const rows = [row2(28.4, 1.5), row2(29.8, 0.9), row2(30.6, 1.6), row2(31, 3), row2(31, 9), row2(30.2, 9.6), row2(30.2, 11), row2(31, 11.6), ...range(10, 14, 90).map((b) => row2(31, b))];
  shell(mesh, 'lamp_head_satin', rows, { face: F.X });
}

// ---------- Black half round piece on the inboard edge, level with the glass, with a stepped rim and a fine bright line ----------
{
  const D = [-134.5, -29], OUT = 43.5, A = [-108, -31], n = 120;
  // Far edge along a ray from A: the circle or the edge of the glass, whichever comes first.
  const far = (f, R) => { const u = Math.cos(f), v = Math.sin(f), dx = A[0] - D[0], dy = A[1] - D[1], b = dx * u + dy * v, c = dx * dx + dy * dy - R * R; let t = -b + Math.sqrt(b * b - c); const out = (s) => { const x = A[0] + u * s, y = A[1] + v * s; return Math.hypot(x, y) > rim(Math.atan2(y, x)) - 0.2; }; if (out(t)) { let lo = 0, hi = t; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (out(m)) hi = m; else lo = m; } t = lo; } return t; };
  const list = range(n).slice(0, -1).map((t) => t * TAU), dish = (x, y) => { const k = clamp(Math.hypot(x - D[0], y - D[1]) / 36.5); return 0.25 - 1.0 * smooth((1 - k) / 0.12); };
  skin('lamp_head_disc', [1, 0.985, 0.965, 0.945, 0.925, 0.905, 0.88, 0.84, 0.75, 0.55, 0.3, 0.004].map((k) => list.map((f) => { const t = far(f, 36.9) * k, x = A[0] + Math.cos(f) * t, y = A[1] + Math.sin(f) * t; return onLens(x, y, dish(x, y) + 0.9); })));
  // The rim: only the part of the circle that lies on the glass.
  const inside = (f) => { const x = D[0] + 40 * Math.cos(f), y = D[1] + 40 * Math.sin(f); return Math.hypot(x, y) < rim(Math.atan2(y, x)) + 1.5; };
  let from = 0, to = 0; while (from > -Math.PI && inside(from - 0.01)) from -= 0.01; while (to < Math.PI && inside(to + 0.01)) to += 0.01;
  const arc = (m, prof) => shell(mesh, m, prof.map(([r, h]) => range(140, from, to).map((f) => onLens(D[0] + r * Math.cos(f), D[1] + r * Math.sin(f), h))), { face });
  arc('lamp_head_disc', [[44.1, -0.6], [43.5, 0.5], [42.5, 0.9], [41.5, 0.8], [40.7, 0.4], [39.9, 0.4], [39.1, 1], [38.1, 1.3], [37.2, 1.1], [36.6, 0.2]]);
  arc('lamp_head_line', [[43, 0.7], [42.9, 0.95], [42.65, 1.05], [42.4, 1], [42.3, 0.8]]); arc('lamp_head_line', [[38.6, 1.2], [38.5, 1.4], [38.25, 1.5], [38, 1.45], [37.9, 1.25]]);
}

skin('lens_head', [[1, -3], [1, -1.6], [0.999, -0.7], [0.996, -0.15], ...range(15).map((t) => [Math.max(0.004, 0.99 - 0.99 * t ** 1.15), 0])].map(([k, h]) => lensRow(k, h)));
// The polished edge of the glass is the thin light line all round.
skin('lamp_head_line', [[0.15, -1.5], [0.25, -0.9], [0.1, -0.45], [-0.2, -0.3]].map(([d, h]) => row(d, RIM + h)));
return mesh;
}
await writePair('lamp_front', build);
