// Door mirrors: gloss black shell from the close-up scan, matt black ring with the glass set in, matt black foot on the door.
import fs from 'node:fs';
import { add, cross, dome, dot, fade, mirrored, Mesh, sub, surface, unit } from '../../lib/surface.mjs';
import { skin } from '../skin.mjs';
import { loft, save } from './kit.mjs';
import { SHELL, standing } from './mirror-frame.mjs';

const { spline } = JSON.parse(fs.readFileSync(new URL('./mirror.json', import.meta.url), 'utf8')), M = surface(dome(SHELL), spline), door = skin('side'), N = 160;
// The opening looks back and a little inwards. Everything behind this plane is cut off.
const CUT = unit([-0.42, 0, -1]), EDGE = [953, 938, 303], behind = (p) => dot(sub(p, EDGE), CUT);
const rays = Array.from({ length: N }, (_, j) => {
  const f = (j / N) * 2 * Math.PI, at = (r) => M.at(r * Math.cos(f), r * Math.sin(f)).p; let lo = 40, hi = 185;
  for (let r = 40; r < 185; r += 1) if (behind(at(r)) > 0) { hi = r; lo = r - 1; break; }
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (behind(at(m)) > 0) hi = m; else lo = m; }
  return { f, end: lo };
});
// Keep the four longest waves of the rim: the scan is thin where the foot hides it.
{ const e = rays.map((r) => r.end), w = (m, g) => (2 / N) * e.reduce((s, v, j) => s + v * g(m * rays[j].f), 0); rays.forEach((r) => { r.end = w(0, Math.cos) / 2 + [1, 2, 3, 4].reduce((s, m) => s + w(m, Math.cos) * Math.cos(m * r.f) + w(m, Math.sin) * Math.sin(m * r.f), 0); }); }
function mirror(side) {
const { place, dir } = standing(side), BACK = dir(CUT), mesh = new Mesh();
const on = (r, ray) => { const s = M.at(r * Math.cos(ray.f), r * Math.sin(ray.f)); return { p: place(s.p), n: dir(s.n) }; }, middle = place(SHELL.centre), out = (p) => sub(p, middle);
const BAND = 11; // the matt ring starts this far before the rim
loft(mesh, 'paint_black', Array.from({ length: 56 }, (_, i) => rays.map((ray) => on(Math.max(0.05, (ray.end - BAND) * (i / 55)), ray).p)).concat([rays.map((ray) => { const s = on(ray.end - BAND, ray); return add(s.p, s.n, -1.2); })]), out);
// Ring: a hair lower than the shell, round over the rim, a flat face, then down to the glass.
const rim = rays.map((ray) => on(ray.end - 4, ray)), centre = rim.reduce((s, v) => add(s, v.p, 1 / N), [0, 0, 0]);
const across = rim.map(({ p }) => { const d = sub(p, centre), l = dot(d, BACK); return add(d, BACK, -l); }), lift = rim.map(({ p }) => dot(sub(p, centre), BACK));
const face = (k, h) => across.map((d, j) => { const l = Math.hypot(...d), r = (l - k) / l; return add(add(centre, d, r), BACK, h + lift[j] * Math.max(0, 1 - k / 6)); });
loft(mesh, 'black_plastic', [
  rays.map((ray) => { const s = on(ray.end - BAND, ray); return add(s.p, s.n, -1.2); }), rays.map((ray) => { const s = on(ray.end - BAND + 0.3, ray); return add(s.p, s.n, -0.35); }),
  ...[8, 6, 4].map((k) => rays.map((ray) => { const s = on(ray.end - k, ray); return add(s.p, s.n, -0.3); })),
  face(0.6, 2.2), face(1.8, 4), face(3.6, 5), face(6, 5.2), face(9, 4.8), face(12, 4), face(14, 3), face(15, 1.4), face(15.4, -1.5), face(15.6, -5),
], (p) => add(sub(p, centre), BACK, 60));
// Glass, very slightly domed.
const glass = Array.from({ length: 24 }, (_, i) => { const t = i / 23.02; return across.map((d) => { const l = Math.hypot(...d), r = ((l - 15) / l) * (1 - t); return add(add(centre, d, r), BACK, -3 + 1.6 * (1 - (1 - t) ** 2)); }); });
loft(mesh, 'chrome', glass, () => BACK);

// ---------- Foot ----------
// A slim arm with straight edges: a cone seen from the side, a column seen from the front. A rubber lip on the door,
// a fixed lower half, a fine joint, and the turning upper half that runs up in front of the inner end of the shell.
// Outline on the door from a photo and the right-hand scans: 128 mm long, lowest at y 810, top edge at y 865 with paint left below the window seal.
// Every point stays AHEAD mm in front of the plane of the rim, so it never shows in the glass or the ring.
const AHEAD = 13, off = (p) => dot(sub(p, centre), BACK), clear = (p) => { const over = 3 * Math.log1p(Math.exp((off(p) + AHEAD + 2) / 3)); return add(p, BACK, -over); };
const K = 120, TOP = 900, foot = Array.from({ length: K }, (_, j) => {
  const f = (j / K) * 2 * Math.PI, c = Math.cos(f), s = Math.sin(f), p = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  const z = 458 + 64 * p(s, 0.9), y = c > 0 ? 847 - 37 * p(c, 0.92) : 847 + 18 * -c, base = door.at(...door.fromSide(y, z));
  // Level cuts of the arm above TOP: it closes in and leans back into the shell.
  const neck = (h) => { const t = (h - TOP) / 28; return clear([mix(791, 797, t) + mix(32, 20, t) * p(c, 0.8), h, mix(453, 440, t) + mix(37, 20, t) * p(s, 0.9)]); };
  return { base: base.p, n: base.n, neck };
});
function mix(a, b, t) { return a + (b - a) * t; }
const step = (t) => foot.map(({ base, n, neck }) => { const from = add(base, n, -2.5), to = neck(TOP), p = from.map((v, i) => mix(v, to[i], t)); return p.map((v, i) => mix(v, clear(p)[i], fade((t - 0.35) / 0.4))); });
const shrink = (row, d) => { const c = row.reduce((s, p) => add(s, p, 1 / K), [0, 0, 0]); return row.map((p) => { const v = sub(p, c), l = Math.hypot(...v); return add(c, v, (l - d) / l); }); };
const flange = (h, d) => shrink(foot.map(({ base, n }) => add(base, n, h)), d), JOINT = 0.46;
const rows = [flange(-3, -2.4), flange(1.6, -2.4), flange(4, -2.2), flange(5.4, -1.3), flange(5.8, 0), flange(5.2, 1.2), flange(4.6, 1.9)].map((r) => r)
  .concat([0.2, 0.28, 0.36, 0.42, JOINT - 0.012].map((t) => shrink(step(t), 1.2)))
  .concat([shrink(step(JOINT - 0.004), 1.7), shrink(step(JOINT + 0.002), 3), shrink(step(JOINT + 0.014), 3), shrink(step(JOINT + 0.02), 2.2), shrink(step(JOINT + 0.032), 1.7)])
  .concat([0.52, 0.6, 0.7, 0.8, 0.9, 1].map((t) => shrink(step(t), 1.7)))
  .concat([904, 909, 914, 920, 925, 928].map((h) => shrink(foot.map(({ neck }) => neck(h)), 1.7)));
{ const last = rows.at(-1), c = last.reduce((s, p) => add(s, p, 1 / K), [0, 0, 0]); for (const [k, up] of [[0.9, 1.6], [0.6, 3.4], [0.02, 4.4]]) rows.push(last.map((p) => add(add(c, sub(p, c), k), [0, 1, 0], up))); }
{ // Check: inside the opening nothing of the foot comes within 5 mm of the glass.
  const inside = (p) => { const d = sub(p, centre), v = add(d, BACK, -dot(d, BACK)); return across.some((a, j) => { const b = across[(j + 1) % N], n = cross(a, b), s = Math.sign(dot(n, BACK)); return s * dot(cross(a, v), BACK) >= 0 && s * dot(cross(v, b), BACK) >= 0 && s * dot(cross(sub(b, a), sub(v, a)), BACK) >= 0; }); };
  const worst = Math.max(...rows.flat().filter(inside).map(off)); if (worst > -8) throw new Error('mirror foot comes through the glass: ' + worst.toFixed(1)); console.log(side, 'mirror foot stays', (-3 - worst).toFixed(1), 'mm in front of the glass');
}
loft(mesh, 'black_plastic', rows, (p) => [p[0] - 780, 0, p[2] - 455]);
return mesh;
}
await save('mirror_l', mirror('left'));
await save('mirror_r', mirrored(mirror('right')));
