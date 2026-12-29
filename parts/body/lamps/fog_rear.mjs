// Rear bumper insert: textured black frame, four slats, parking sensor and the fog lamp with its red reflex ring and its window: red mirror on the left (fog light), silver on the right (reversing light).
// Run: node parts/body/lamps/fog_rear.mjs. Places inside were read off the photos.
import { add, closed, curve, dot, Mesh, mix, sub } from '../../lib/surface.mjs';
import { axes, clamp, comb, convex, hash, lerp, range, resample, shell, smooth, turned, waves, writePair } from './kit.mjs';
import { opening } from './opening.mjs';

// The real insert is squarer than the shared line: a photo, moved down 6 mm to agree with the scan. The frame laps over the paint there.
// Its upper edge looks straight from above although the bumper bulges there, so it rises a little in the middle.
const SQUARE = [[-98, 72], [-88, 80.2], [-70, 82.6], [-40, 83.8], [-5, 83.6], [30, 82.6], [48, 81.2], [60, 77.6], [68, 70.4], [74.5, 57]];
const O = opening('fog_rear', 'rearBumper', { count: 480, order: 12, cover: 0.6, extra: SQUARE }), { F, angles } = O, skinAt = O.over, face = F.Z, FLOOR = -19;
const FRAME = convex(O.outline);
// The insert is one straight moulding: it follows an even curve (a cubic through the bumper under it), not every wave of the bumper skin.
const BEND = (() => {
  const v = (x, y) => { const a = x / 80, b = y / 80; return [1, a, b, a * a, a * b, b * b, a ** 3, a * a * b, a * b * b, b ** 3]; }, m = 10, M = Array.from({ length: m }, () => Array(m + 1).fill(0));
  for (const k of [0.15, 0.35, 0.55, 0.75, 0.88, 0.96, 1, 1]) for (let i = 0; i < 90; i++) { const [x, y] = FRAME.at((i / 45) * Math.PI, k), b = v(x, y), z = dot(sub(skinAt(x, y, 0), F.origin), F.Z); for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) M[i][j] += b[i] * b[j]; M[i][m] += b[i] * z; } }
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (j !== i) { const k = M[j][i] / M[i][i]; for (let q = i; q <= m; q++) M[j][q] -= k * M[i][q]; }
  const c = M.map((r, i) => r[m] / r[i]); return (x, y) => v(x, y).reduce((t, b, i) => t + b * c[i], 0);
})();
const over = (x, y, h = 0) => F.at(x, y, BEND(x, y) + h);
const moved = new Map(), inner = (d) => { let c = moved.get(d); if (!c) moved.set(d, (c = FRAME.inset(d, Math.max(0, Math.min(10, d))))); return c; };
const edge = (f, d = 0) => inner(d).at(f);
const height = (x, y) => dot(sub(skinAt(x, y, 0), F.origin), F.Z);
// How far the paint stands over the even curve just outside and under the rim, as a slow wave round the frame, so the rim clears it without a wobble of its own.
const LIFT = (() => { const need = angles.map((f) => Math.max(...[-1, 1, 3, 5].map((d) => { const [x, y] = edge(f, d); return height(x, y) - BEND(x, y); }))), w = waves(need, 5), miss = Math.max(...need.map((v, i) => v - w[i])); return w.map((v) => v + miss + 0.3); })();
/** Ring d mm inside the outline, h mm over the rim's own even surface. The lift fades out towards the inside. Outside the outline (d under 0) it lies on the paint. */
const ring = (d, h) => angles.map((f, i) => { const [x, y] = edge(f, d); return over(x, y, h + LIFT[i] * (1 - smooth((d - 6) / 9))); });
const skirt = (d, h) => angles.map((f) => { const [x, y] = edge(f, d); return skinAt(x, y, h); });

// side 1 is the left lamp, the red rear fog light. The right one is the reversing light with a clear window.
function build(side) {
const mesh = new Mesh(), skin = (m, rows, o = {}) => shell(mesh, m, rows, { closed: true, face, ...o });

// ---------- Frame ----------
// A rounded band of the same width all the way round, then a wall down to the floor.
const WIDE = 13.4, bead = curve([[0, -1.4], [0.15, -0.2], [0.8, 0.7], [2.2, 1.35], [4.4, 1.6], [6.8, 1.35], [8.8, 0.6], [10.4, -0.8], [11.5, -2.8], [12.2, -5.6], [12.7, -9.5], [13.1, -14], [WIDE, FLOOR]], 0.7);
const frameOf = () => skin('lamp_fog_frame', [skirt(3.4, -13), skirt(1.2, -1.2), skirt(0.05, -0.2), ...bead.map(([d, h]) => ring(d, h).map((p, i) => { const [x, y] = edge(angles[i], d); return add(p, F.Z, -34 * smooth((lampAt(x, y) - 0.06) / 0.17)); }))], { hard: [2] });
// Floor behind the slats, closed all the way.
let lampAt = null; // set below: how far a point lies inside the lamp, 0 at its edge
const floorOf = () => skin('lamp_fog_frame', range(90, 1, 0.0002).map((k) => angles.map((f) => { const q = edge(f, WIDE - 0.2), x = q[0] * k, y = q[1] * k; return over(x, y, FLOOR - 34 * smooth(lampAt(x, y) / 0.1)); })));
// The frame is made of two halves that meet at both sides: a dark line across the band.
for (const s of [0, 1]) {
  const y = 25; let f = s ? Math.PI : 0; for (let i = 0; i < 40; i++) f += (s ? -1 : 1) * ((y - edge(f, 5)[1]) / 90);
  const i = Math.round((((f / (2 * Math.PI)) % 1) + 1) % 1 * angles.length) % angles.length, part = bead.filter(([d]) => d > 0.1 && d < 12.9);
  shell(mesh, 'interior', [-0.55, 0.55].map((g) => part.map(([d, h]) => { const [x, y] = edge(f, d); return over(x, y + g, h + 0.16 + LIFT[i] * (1 - smooth((d - 6) / 9))); })), { face });
}
// ---------- Slats: a rounded nose, the top falls back to the floor ----------
const span = (y) => { const q = angles.map((f) => edge(f, 12.4)), x = []; q.forEach((p, i) => { const n = q[(i + 1) % q.length]; if ((p[1] - y) * (n[1] - y) <= 0 && p[1] !== n[1]) x.push(lerp(p[0], n[0], (y - p[1]) / (n[1] - p[1]))); }); return [Math.min(...x), Math.max(...x)]; };
for (const y of [60.5, 39.5, 18, -4]) {
  const [a, b] = span(y), nose = curve([[8.2, FLOOR], [7, -14], [5.6, -9.4], [4.4, -6], [3, -3.6], [1.2, -2.4], [-0.8, -2.3], [-2.5, -3.3], [-3.5, -5.2], [-4, -8], [-4.4, FLOOR]], 0.6);
  shell(mesh, 'lamp_fog_frame', nose.map(([d, h]) => range(50, a - 1, b + 1).map((x) => over(x, y + d, h))), { face });
}
// ---------- Parking sensor on the third slat ----------
{
  const S = axes(over(-72, 17, 0.8), F.Z);
  turned(mesh, 'lamp_fog_frame', S, [[14.8, -20], [14.4, -6.5], [14, -4.2], [13, -2.9], [11.6, -2.5], [10.6, -2.7], [10.2, -3.5], [9.8, -3.5], [9.4, -2.6], [8.8, -2.3], [5, -2.1], [0.01, -2.1]], { count: 80 });
}
// ---------- Fog lamp ----------
{
  const px = ([u, v]) => [82 - ((u - 264) * 150) / 447, -18.5 - ((v - 917) * 53.5) / 159], mid = px([478, 1005]);
  const star = (pts, n) => { const loop = resample(closed(pts.map(px), 1.5), 900).map(([x, y]) => [Math.atan2(y - mid[1], x - mid[0]), Math.hypot(x - mid[0], y - mid[1])]).sort((p, q) => p[0] - q[0]); return Array.from({ length: n }, (_, i) => { const f = -Math.PI + ((i + 0.5) / n) * 2 * Math.PI; let k = loop.findIndex((p) => p[0] >= f); if (k <= 0) k = 0; const p = loop.at(k - 1), q = loop[k]; let d = q[0] - p[0], e = f - p[0]; if (d <= 0) d += 2 * Math.PI; if (e < 0) e += 2 * Math.PI; const r = lerp(p[1], q[1], clamp(e / (d || 1))); return [mid[0] + r * Math.cos(f), mid[1] + r * Math.sin(f)]; }); };
  const N = 600, OUT = star([[264, 985], [272, 945], [298, 924], [350, 918], [430, 917], [520, 917], [610, 921], [668, 930], [702, 945], [711, 966], [698, 1002], [668, 1036], [620, 1060], [550, 1072], [460, 1076], [370, 1073], [310, 1063], [278, 1040], [266, 1012]], N);
  const IN = star([[355, 1000], [357, 960], [368, 949], [400, 947], [480, 949], [560, 953], ...(side > 0 ? [[594, 958], [606, 974], [603, 1004], [591, 1034], [568, 1052]] : [[602, 956], [618, 971], [616, 1000], [604, 1031], [576, 1051]]), [530, 1059], [460, 1058], [400, 1056], [366, 1052], [356, 1038]], N);
  const at = (t, h) => OUT.map((p, i) => { const q = mix(p, IN[i], t); return over(q[0], q[1], h); }), bow = (t) => -9.4 + 3.4 * Math.sin((Math.min(1, t * 1.15) * Math.PI) / 2);
  lampAt = (x, y) => { const f = Math.atan2(y - mid[1], x - mid[0]), p = OUT[Math.min(N - 1, Math.max(0, Math.floor(((f + Math.PI) / (2 * Math.PI)) * N)))]; return 1 - Math.hypot(x - mid[0], y - mid[1]) / Math.hypot(p[0] - mid[0], p[1] - mid[1]); };
  frameOf(); floorOf();
  // Red body: side wall, rounded edge, then the field of prisms.
  skin('lamp_fog_red', [at(-0.005, FLOOR), at(0, -13), at(0.02, -11), at(0.07, -9.9)]);
  const CUP = side > 0 ? 'lamp_fog_cup_red' : 'lamp_fog_cup_clear', M = 60; skin('lamp_fog_red', range(M, 0.07, 0.94).map((t, j) => OUT.map((p, i) => { const q = mix(p, IN[i], t), inside = smooth(j / 2) * smooth((M - j) / 2); return over(q[0], q[1], bow(t) - 0.5 - 1.5 * inside * comb(q[0], q[1], 3.4)); })));
  skin('lamp_fog_red', [at(0.94, bow(0.94) - 0.6), at(0.985, -6.4), at(1, -7.4), at(0.985, -9), at(0.98, -14)]);
  // Behind the window: a bowl in facets with the bulb and its holder. The clear one shows neither.
  const bowl = (k, h) => IN.map((p) => { const q = mix(mid, p, k); return over(q[0], q[1], h); });
  const [X0, X1, Y0, Y1] = [Math.min(...IN.map((p) => p[0])), Math.max(...IN.map((p) => p[0])), Math.min(...IN.map((p) => p[1])), Math.max(...IN.map((p) => p[1]))], cx = lerp(X0, X1, 0.5), cy = lerp(Y0, Y1, 0.55);
  // The wall goes down past the facets all round, so nothing dark shows between them.
  skin(CUP, [bowl(0.997, -7.6), bowl(0.99, -14), bowl(0.985, -27)]);
  const SX = 9, SY = 6.2, X2 = X0 - 3, X3 = X1 + 3, Y2 = Y0 - 3, Y3 = Y1 + 3, deep = (a, b) => -21 + 6 * ((a - cx) / 46) ** 2 + 3 * ((b - cy) / 20) ** 2;
  const facet = (x, y) => { const mx = X2 + (Math.floor((x - X2) / SX) + 0.5) * SX, my = Y2 + (Math.floor((y - Y2) / SY) + 0.5) * SY; const u = Math.sin(mx * 1.9 + my * 0.7) * 0.1, w = (Math.round((my - Y2) / SY - 0.5) % 2 ? 0.34 : -0.26) + Math.sin(mx * 3.7) * 0.06; return Math.min(-11.5, deep(mx, my) + (x - mx) * ((mx - cx) / 130 + u) + (y - my) * ((my - cy) / 60 + w) + 0.05 * ((x - mx) ** 2 + (y - my) ** 2)); };
  // One sheet with its steps, so there are no slits between the facets.
  const both = (from, to, s) => { const list = []; for (let u = 0; from + u * s < to; u++) for (const k of [0.002, 0.35, 0.65, 0.998]) list.push(Math.min(to, from + (u + k) * s)); return list; };
  // The clear one: four hollow bands on top of each other, all cut into fine upright ribs of one width.
  const RIB = 2.5, BAND = (Y3 - Y2) / 4, hollow = (x, y) => { const v = (y - Y2) / BAND, w = v - Math.floor(clamp(v, 0, 3.999)) - 0.5, r = (x - X2) / RIB, k = Math.floor(r), u = r - k - 0.5; return Math.min(-10.5, deep(x, y) + 5 * w * w + (0.5 * Math.sin(x / 9 + 2.1 * Math.floor(v)) - 1 + 1.3 * (hash(k, Math.floor(v)) - 0.5)) * w + (0.55 * u * u + 0.3 * (hash(k, 9 + Math.floor(v)) - 0.5) * u) * RIB); };
  if (side < 0) shell(mesh, CUP, both(Y2, Y3, BAND).flatMap((y, j, all) => (j ? [mix([all[j - 1]], [y], 0.5)[0], y] : [y])).map((y) => both(X2, X3, RIB).map((x) => over(x, y, hollow(x, y)))), { face });
  else shell(mesh, CUP, both(Y2, Y3, SY).map((y) => both(X2, X3, SX).map((x) => over(x, y, facet(x, y)))), { face });
  // No dull patches on the reflector: a photo has some close up, but from car distance they read as a dark pattern where the photos show plain red.
  if (side > 0) { const B = axes(over(cx, cy, -22), F.Z); turned(mesh, CUP, B, [[9, -2], [8.6, 1.6], [6.6, 2.6]], { count: 32 }); turned(mesh, 'lens_fog', B, [[5.6, 3], [6.4, 6], [6.2, 9], [4.8, 11], [2.5, 12], [0.01, 12.3]], { count: 32 }); }
  // Window with fine upright flutes along its lower edge.
  shell(mesh, 'lens_fog', range(30).map((j) => { const k = 1 - j; return IN.map((p) => { const q = mix(mid, p, Math.max(0.004, k)), low = smooth((lerp(Y0, Y1, 0.34) - (F.Y[1] > 0 ? q[1] : -q[1])) / 2); return over(q[0], q[1], -6.9 + smooth((1 - k) * 12) * (0.45 * low * Math.cos((q[0] * 2 * Math.PI) / 2.4) + 0.3 * (1 - low) * Math.cos((q[1] * 2 * Math.PI) / 5.2))); }); }), { closed: true, face });
  // One smooth clear skin over the prisms: it carries the shine of the real cover.
  skin('lens_fog', [...range(28).map((t) => 0.97 * t ** 1.6).map((t) => at(t, -11.2 + 5.4 * Math.sqrt(1 - (1 - t) ** 3))), at(0.99, -6.5)]);
}
// Closed housing behind the lamp.
skin('lamp_fog_frame', [ring(5, -14), ring(7, -56), ring(24, -68), angles.map(() => over(0, 0, -70))], { flip: true });
return mesh;
}
await writePair('fog_rear', build);
