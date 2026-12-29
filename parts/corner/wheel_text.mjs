// Outlines for lettering. NANKANG is drawn by hand after the sidewall photo, the rest uses fonts installed with macOS.
import fs from 'node:fs';
import { ShapeUtils, Vector2 } from 'three';

const DIR = '/System/Library/Fonts/Supplemental/';
const FILES = { rounded: 'Arial Rounded Bold.ttf', bold: 'Arial Bold.ttf', italic: 'Verdana Bold Italic.ttf', black: 'Arial Black.ttf', script: 'Brush Script.ttf' };
const fonts = new Map();

/** Minimal TrueType reader: simple glyph outlines through a format 4 cmap. Returns glyph(char) => contours of [x, y, onCurve]. */
function load(name) {
  if (fonts.has(name)) return fonts.get(name);
  const b = fs.readFileSync(DIR + FILES[name]), u = (o) => b.readUInt16BE(o), s = (o) => b.readInt16BE(o), table = {};
  for (let i = 0; i < u(4); i++) { const o = 12 + 16 * i; table[b.toString('latin1', o, o + 4)] = b.readUInt32BE(o + 8); }
  let map = 0;
  for (let i = 0; i < u(table.cmap + 2); i++) { const o = table.cmap + b.readUInt32BE(table.cmap + 8 + 8 * i); if (u(o) === 4) map = o; }
  const segs = u(map + 6) / 2, long = u(table.head + 50);
  const id = (c) => {
    for (let i = 0; i < segs; i++) {
      const end = u(map + 14 + 2 * i), startAt = map + 16 + 2 * segs + 2 * i, start = u(startAt); if (c > end || c < start) continue;
      const delta = u(startAt + 2 * segs), rangeAt = startAt + 4 * segs, range = u(rangeAt);
      return range ? (u(rangeAt + range + 2 * (c - start)) + delta) & 65535 : (c + delta) & 65535;
    }
    return 0;
  };
  const glyph = (ch) => {
    const g = id(ch.codePointAt(0)), at = (i) => (long ? b.readUInt32BE(table.loca + 4 * i) : 2 * u(table.loca + 2 * i));
    let o = table.glyf + at(g); const n = s(o); if (at(g) === at(g + 1) || n < 0) throw new Error('No simple outline for ' + ch);
    o += 10; const ends = []; for (let i = 0; i < n; i++, o += 2) ends.push(u(o));
    o += 2 + u(o); const count = ends[n - 1] + 1, flags = [];
    while (flags.length < count) { const f = b[o++]; flags.push(f); if (f & 8) for (let k = b[o++]; k > 0; k--) flags.push(f); }
    const axis = (short, same) => { let v = 0; return flags.map((f) => { if (f & short) v += f & same ? b[o++] : -b[o++]; else if (!(f & same)) { v += s(o); o += 2; } return v; }); };
    const x = axis(2, 16), y = axis(4, 32);
    return ends.map((e, i) => { const r = []; for (let k = i ? ends[i - 1] + 1 : 0; k <= e; k++) r.push([x[k], y[k], flags[k] & 1]); return r; });
  };
  fonts.set(name, glyph); return glyph;
}
/** Quadratic outline to points. */
function flatten(ring, detail) {
  const full = []; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; full.push(p); if (!p[2] && !q[2]) full.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 1]); });
  while (!full[0][2]) full.push(full.shift());
  const out = [];
  for (let i = 0; i < full.length; i++) {
    const p = full[i]; if (!p[2]) continue; const c = full[(i + 1) % full.length]; out.push([p[0], p[1]]);
    if (!c[2]) { const q = full[(i + 2) % full.length]; for (let k = 1; k < detail; k++) { const f = k / detail, g = 1 - f; out.push([g * g * p[0] + 2 * f * g * c[0] + f * f * q[0], g * g * p[1] + 2 * f * g * c[1] + f * f * q[1]]); } }
  }
  return out;
}
const area = (r) => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
const within = (r, [x, y]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

/** Shapes for a word, cap height in mm, baseline at y = 0, starting at x = 0. stretch widens the letters. */
export function text(word, name, cap, { spacing = 0, detail = 4, stretch = 1 } = {}) {
  const glyph = load(name), scale = cap / Math.max(...glyph('H').flat().map((p) => p[1])), out = []; let x = 0;
  for (const ch of word) {
    if (ch === ' ') { x += cap * 0.55; continue; }
    const rings = glyph(ch).map((r) => flatten(r, detail)), xs = rings.flat().map((p) => p[0]), lo = Math.min(...xs), hi = Math.max(...xs);
    const m = (p) => [x + (p[0] - lo) * scale * stretch, p[1] * scale];
    const outer = rings.filter((r) => area(r) < 0), holes = rings.filter((r) => area(r) >= 0);
    for (const o of outer) out.push({ outer: o.map(m), holes: holes.filter((h) => within(o, h[0])).map((h) => h.map(m)) });
    x += (hi - lo) * scale * stretch + cap * 0.14 + spacing;
  }
  return { shapes: out, width: x - cap * 0.14 - spacing };
}
text.triangulate = (outer, holes) => ShapeUtils.triangulateShape(outer.map((p) => new Vector2(...p)), holes.map((h) => h.map((p) => new Vector2(...p))));

/** Outlines of a set of round ended strokes. lines: [[x, y], ...] with one radius each, all in mm. */
function strokes(lines, h = 0.12) {
  const flat = lines.map(([, p]) => p).flat(), pad = 4, x0 = Math.min(...flat.map((p) => p[0])) - pad, y0 = Math.min(...flat.map((p) => p[1])) - pad;
  const nx = Math.ceil((Math.max(...flat.map((p) => p[0])) + pad - x0) / h), ny = Math.ceil((Math.max(...flat.map((p) => p[1])) + pad - y0) / h), V = new Float64Array((nx + 1) * (ny + 1)).fill(1e9);
  for (const [radius, points] of lines) for (let s = 0; s < Math.max(points.length - 1, 1); s++) {
    const a = points[s], b = points[s + 1] ?? a, dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, range = (k, o, n) => [Math.max(0, Math.floor((Math.min(a[k], b[k]) - pad - o) / h)), Math.min(n, Math.ceil((Math.max(a[k], b[k]) + pad - o) / h))];
    const [i0, i1] = range(0, x0, nx), [j0, j1] = range(1, y0, ny);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + i * h, y = y0 + j * h, f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)), d = Math.hypot(x - a[0] - dx * f, y - a[1] - dy * f) - radius, k = j * (nx + 1) + i; if (d < V[k]) V[k] = d; }
  }
  // marching squares, inside kept on the left
  const next = new Map(), at = new Map(), v = (i, j) => V[j * (nx + 1) + i] || 1e-9;
  const cut = (i, j, k, l) => { const key = i < k || j < l ? i + ',' + j + ',' + k + ',' + l : k + ',' + l + ',' + i + ',' + j; if (!at.has(key)) { const f = v(i, j) / (v(i, j) - v(k, l)); at.set(key, [x0 + h * (i + (k - i) * f), y0 + h * (j + (l - j) * f)]); } return key; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], inside = c.map((p) => v(...p) < 0), ins = [], outs = [];
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; if (inside[k] && !inside[n]) outs.push(cut(...c[k], ...c[n])); if (!inside[k] && inside[n]) ins.push(cut(...c[k], ...c[n])); }
    outs.forEach((o, k) => next.set(o, ins[k]));
  }
  const rings = [];
  while (next.size) { const ring = []; let k = next.keys().next().value; while (next.has(k)) { ring.push(at.get(k)); const n = next.get(k); next.delete(k); k = n; } rings.push(ring); }
  const thin = (r) => { // drop points that lie on the line between their neighbours
    let out = r; for (let pass = 0; pass < 6; pass++) out = out.filter((p, i) => { if (i % 2 === 0) return true; const a = out[(i + out.length - 1) % out.length], b = out[(i + 1) % out.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L > 0.012; }); return out;
  };
  const done = rings.filter((r) => r.length > 8).map(thin), big = Math.max(...done.map((r) => Math.abs(area(r)))), sign = Math.sign(area(done.find((r) => Math.abs(area(r)) === big)));
  const holes = done.filter((r) => Math.sign(area(r)) !== sign);
  return done.filter((r) => Math.sign(area(r)) === sign).map((outer) => ({ outer, holes: holes.filter((q) => within(outer, q[0])) }));
}
const arc = (x, y, r, from, to) => Array.from({ length: 25 }, (_, i) => { const a = ((from + ((to - from) * i) / 24) * Math.PI) / 180; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
/** The caliper mark, measured off a photo: A and P share one crossbar, RACING hangs from the same top line. */
export function apRacing() {
  const b = 2.28, s = 1.93, base = 6, top = 12, lines = [
    [b, [[0, b], [0, 13.2], ...arc(4.45, 13.2, 4.45, 180, 0), [8.9, b]]], [b, [[0, 8], [21.2, 8]]],
    [b, [[16.7, b], [16.7, 12.7], ...arc(21.2, 12.7, 4.55, 180, -90)]],
  ];
  let x = 30.2 - b + 2.1 + s; const put = (width, ...parts) => { for (const p of parts) lines.push([s, p.map(([a, c]) => [x + a, base + c])]); x += width + 2 * s + 1; };
  const arch = [[0, s], [0, top - 3.2], ...arc(3.2, top - 3.2, 3.2, 180, 0), [6.4, s]];
  put(6.7, [[0, s], [0, top], [3.2, top], ...arc(3.35, 8.7, 3.3, 90, -90), [0, 5.4]], [[6.3, s], [6.3, 4.4], [5, 5.6]]);
  put(6.4, arch, [[0, 5.2], [6.4, 5.2]]);
  put(6.3, [[5.9, top], ...arc(5, 6.95, 5.03, 90, 270), [6.3, s]]);
  put(0, [[0, s], [0, top]]);
  put(6.4, arch);
  put(6.9, [[6.9, top], ...arc(5, 6.95, 5.03, 90, 270), [6.55, s], [6.55, 5.8]]);
  const lift = b, shapes = strokes(lines).map(({ outer, holes }) => ({ outer: outer.map(([a, c]) => [a + lift, c]), holes: holes.map((q) => q.map(([a, c]) => [a + lift, c])) }));
  return { shapes, width: Math.max(...shapes.flatMap((q) => q.outer.map((p) => p[0]))) };
}

// Wide italic capitals, unit height, before the slant.
const S = 0.27; // stroke
const GLYPH = {
  N: { w: 1.02, outer: [[0, 0], [0, 1], [0.3, 1], [0.74, 0.42], [0.74, 1], [1.02, 1], [1.02, 0], [0.72, 0], [0.28, 0.58], [0.28, 0]], holes: [] },
  A: { w: 1.06, outer: [[0, 0], [0, 0.72], [0.09, 0.9], [0.28, 1], [0.84, 1], [0.98, 0.94], [1.06, 0.8], [1.06, 0], [0.78, 0], [0.78, 0.2], [0.28, 0.2], [0.28, 0]], holes: [[[0.28, 0.42], [0.28, 0.68], [0.36, 0.78], [0.78, 0.78], [0.78, 0.42]]] },
  K: { w: 1.08, outer: [[0, 0], [0, 1], [0.28, 1], [0.28, 0.64], [0.68, 1], [1.06, 1], [0.56, 0.56], [1.08, 0], [0.72, 0], [0.36, 0.4], [0.28, 0.33], [0.28, 0]], holes: [] },
  G: { w: 1.08, outer: [[0, 0.18], [0, 0.72], [0.09, 0.9], [0.28, 1], [1.08, 1], [1.08, 0.76], [0.38, 0.76], [0.28, 0.68], [0.28, 0.3], [0.34, 0.24], [0.8, 0.24], [0.8, 0.38], [0.5, 0.38], [0.5, 0.58], [1.08, 0.58], [1.08, 0.12], [0.96, 0], [0.16, 0]], holes: [] },
};
export function nankang(cap, { stretch = 1, slant = 0.3, gap = 0.17 } = {}) {
  const shapes = []; let x = 0;
  for (const ch of 'NANKANG') { const g = GLYPH[ch], m = ([a, b]) => [(x + a * stretch + b * slant) * cap, b * cap]; shapes.push({ outer: g.outer.map(m), holes: g.holes.map((h) => h.map(m)) }); x += g.w * stretch + gap; }
  return { shapes, width: (x - gap + slant) * cap };
}
/** The striped N badge: five parallel ribs per stroke. */
export function badge(cap) {
  const shapes = [], n = 5, rib = 0.052, pitch = 0.085;
  for (let i = 0; i < n; i++) {
    const o = i * pitch, bar = (a, b) => shapes.push({ outer: [[a[0], a[1]], [a[0] + rib, a[1]], [b[0] + rib, b[1]], [b[0], b[1]]].map(([x, y]) => [(x + 0.25 * y) * cap, y * cap]), holes: [] });
    bar([o, 0], [o, 0.98 - 0.05 * i]);
    bar([0.66 + o, 0.05 * (n - 1 - i)], [0.66 + o, 1]);
    const y = 0.99 - 0.115 * i, slope = [[0.415, y], [0.415, y - 0.075], [0.64, y - 0.5], [0.64, y - 0.425]]; // diagonal
    shapes.push({ outer: slope.map(([a, b]) => [(a + 0.25 * b) * cap, b * cap]), holes: [] });
  }
  return { shapes, width: 1.3 * cap };
}
