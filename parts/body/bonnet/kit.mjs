// Small tools shared by the bonnet parts: sweeps, wraps on the skin, the carbon weave as uv, the GLB writer with uv.
// Millimetres in the true car frame, like ../../lib/surface.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { Color, ShapeUtils, Vector2 } from 'three';
import { add, cross, dot, sub, unit } from '../../lib/surface.mjs';

export const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/parts/body');
export const TILE = 17.5; // mm for one repeat of the carbon weave, 8 tows of 2.2 mm, measured on a photo (6.6 pixels to a mm)
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Smooth maximum, k is the size of the fillet in mm. */
export const over = (a, b, k) => { const h = clamp(0.5 + (0.5 * (a - b)) / k); return lerp(b, a, h) + k * h * (1 - h); };
/** Straight interpolation in a table [[x, y], ...]. */
export const table = (rows) => (x) => { if (x <= rows[0][0]) return rows[0][1]; for (let i = 1; i < rows.length; i++) if (x <= rows[i][0]) { const t = (x - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]); return lerp(rows[i - 1][1], rows[i][1], t); } return rows.at(-1)[1]; };
export const area = (ring) => ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0);

/** Polygon with rounded corners: [x, y, radius]. Points about every step mm. */
export function rounded(corners, step = 4) {
  const out = [], n = corners.length;
  corners.forEach(([x, y, r], i) => {
    const a = corners[(i + n - 1) % n], b = corners[(i + 1) % n], u = [a[0] - x, a[1] - y], v = [b[0] - x, b[1] - y], lu = Math.hypot(...u), lv = Math.hypot(...v);
    const c = (u[0] * v[0] + u[1] * v[1]) / lu / lv, half = Math.acos(clamp(c, -1, 1)) / 2, cut = Math.min(r / Math.tan(half), lu * 0.48, lv * 0.48), R = cut * Math.tan(half);
    const p = [x + (u[0] / lu) * cut, y + (u[1] / lu) * cut], q = [x + (v[0] / lv) * cut, y + (v[1] / lv) * cut], mid = [u[0] / lu + v[0] / lv, u[1] / lu + v[1] / lv], lm = Math.hypot(...mid) || 1, o = [x + (mid[0] / lm) * (R / Math.sin(half)), y + (mid[1] / lm) * (R / Math.sin(half))];
    let f = Math.atan2(p[1] - o[1], p[0] - o[0]), g = Math.atan2(q[1] - o[1], q[0] - o[0]); while (g - f > Math.PI) g -= 2 * Math.PI; while (g - f < -Math.PI) g += 2 * Math.PI;
    const steps = Math.max(3, Math.ceil(Math.max((R * Math.abs(g - f)) / step, Math.abs(g - f) / 0.2)));
    for (let k = 0; k <= steps; k++) { const t = f + ((g - f) * k) / steps; out.push([o[0] + R * Math.cos(t), o[1] + R * Math.sin(t)]); }
    const l = Math.hypot(v[0], v[1]) - cut, nb = corners[(i + 2) % n], w = [nb[0] - b[0], nb[1] - b[1]], lw = Math.hypot(...w), cb = clamp((-v[0] * w[0] - v[1] * w[1]) / lv / lw, -1, 1), cutB = Math.min(b[2] / Math.tan(Math.acos(cb) / 2), lv * 0.48, lw * 0.48), run = l - cutB, m = Math.floor(run / step);
    for (let k = 1; k < m; k++) out.push([q[0] + (v[0] / lv) * (run * k) / m, q[1] + (v[1] / lv) * (run * k) / m]);
  });
  return out;
}
/** Closed 2D profile to vertices with normals, split where it turns by more than the crease angle. */
function corners(profile, crease = 38) {
  const n = profile.length, turn = Math.sign(area(profile)), dir = profile.map((p, i) => { const q = profile[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(turn * (q[1] - p[1])) / l, (-turn * (q[0] - p[0])) / l]; });
  return profile.map((p, i) => { const a = dir[(i + n - 1) % n], b = dir[i], sharp = a[0] * b[0] + a[1] * b[1] < Math.cos((crease * Math.PI) / 180), s = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...s) || 1, m = [s[0] / l, s[1] / l]; return { p, before: sharp ? a : m, after: sharp ? b : m }; });
}
/**
 * Closed profile along a path. stations: [{ p, x, y, profile }], x and y the axes of the profile. Flat caps at both ends.
 * The profile may change along the path but keeps its number of points.
 */
export function sweep(mesh, material, stations, { caps = true, crease } = {}) {
  const at = (s, [a, b]) => add(add(s.p, s.x, a), s.y, b), dir = (s, [a, b]) => unit(add(s.x.map((v) => v * a), s.y, b));
  const rows = stations.map((s) => ({ s, c: corners(s.profile, crease) })), n = rows[0].c.length;
  const ids = rows.map(({ s, c }) => c.map(({ p, before, after }) => { const q = at(s, p), b = mesh.vertex(material, q, dir(s, after)); return [before === after ? b : mesh.vertex(material, q, dir(s, before)), b]; }));
  for (let i = 1; i < rows.length; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, a = ids[i - 1][j][1], b = ids[i - 1][k][0], c = ids[i][k][0], d = ids[i][j][1]; mesh.tri(material, a, b, c); mesh.tri(material, a, c, d); }
  if (caps) for (const [r, q] of [[0, 1], [rows.length - 1, rows.length - 2]]) { const { s } = rows[r], N = unit(sub(s.p, rows[q].s.p)), v = s.profile.map((p) => mesh.vertex(material, at(s, p), N)); for (const [a, b, c] of ShapeUtils.triangulateShape(s.profile.map((p) => new Vector2(...p)), [])) mesh.tri(material, v[a], v[b], v[c]); }
}
/** Closed loops of points joined into a smooth skin, normals away from the middle of each loop. */
export function tube(mesh, material, rows, { caps = false } = {}) {
  const H = rows.length, W = rows[0].length, at = (i, j) => rows[clamp(i, 0, H - 1)][(j + W) % W], mid = rows.map((r) => r.reduce((s, p) => add(s, p, 1 / W), [0, 0, 0]));
  const N = rows.map((r, i) => r.map((_, j) => { let a = 1; while (a < 4 && Math.hypot(...sub(at(i, j + a), at(i, j - a))) < 0.05) a++; return unit(cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + a), at(i, j - a)))); }));
  const way = Math.sign(rows.reduce((s, r, i) => s + r.reduce((t, p, j) => t + dot(N[i][j], sub(p, mid[i])), 0), 0)) || 1;
  mesh.grid(material, rows.map((r, i) => r.map((p, j) => ({ p, n: N[i][j].map((v) => v * way) }))), true);
  if (caps) for (const [i, k] of [[0, 1], [H - 1, H - 2]]) { const n = unit(sub(mid[i], mid[k])), c = mesh.vertex(material, mid[i], n), v = rows[i].map((p) => mesh.vertex(material, p, n)); v.forEach((a, j) => mesh.tri(material, c, a, v[(j + 1) % W])); }
}
/** Stations along a 3D path: y is as near to up as it can be, x is to the left of the way. up may be a function of the point. */
export function along(points, up, profile) {
  return points.map((p, i) => { const t = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)])), u = typeof up === 'function' ? up(p, i) : up, x = unit(cross(u, t)), y = cross(t, x); return { p, x, y, t, profile: typeof profile === 'function' ? profile(i / (points.length - 1), i) : profile }; });
}
/** Raised flat shape: place(u, v, h) gives a point, ring a closed polygon. Bevelled edge. */
export function plate(mesh, material, place, ring, { from = 0, to = 1, bevel = 0.3, tilt = null } = {}) {
  const n = ring.length, turn = Math.sign(area(ring)), high = (p) => (tilt ? tilt(p) : to);
  const inner = ring.map((p, i) => { const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], d1 = unit([p[0] - a[0], p[1] - a[1], 0]), d2 = unit([b[0] - p[0], b[1] - p[1], 0]), n1 = [-d1[1] * turn, d1[0] * turn], n2 = [-d2[1] * turn, d2[0] * turn], k = bevel / Math.max(0.35, (1 + n1[0] * n2[0] + n1[1] * n2[1]) / 2); return [p[0] + ((n1[0] + n2[0]) / 2) * k, p[1] + ((n1[1] + n2[1]) / 2) * k]; });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, d = unit([ring[j][0] - ring[i][0], ring[j][1] - ring[i][1], 0]), out = [d[1] * turn, -d[0] * turn], e = 0.01;
    const face = (P, tip) => { const N0 = unit(sub(place(ring[i][0] + out[0] * e, ring[i][1] + out[1] * e, 0), place(ring[i][0], ring[i][1], 0))), up = unit(sub(place(ring[i][0], ring[i][1], 1), place(ring[i][0], ring[i][1], 0))), N = unit(add(N0.map((v) => v * (1 - tip)), up, tip)), v = P.map((p) => mesh.vertex(material, p, N)); mesh.tri(material, v[0], v[1], v[2]); mesh.tri(material, v[0], v[2], v[3]); };
    face([place(...ring[i], from), place(...ring[j], from), place(...ring[j], high(ring[j]) - bevel), place(...ring[i], high(ring[i]) - bevel)], 0);
    if (bevel) face([place(...ring[i], high(ring[i]) - bevel), place(...ring[j], high(ring[j]) - bevel), place(...inner[j], high(inner[j])), place(...inner[i], high(inner[i]))], 0.5);
  }
  const top = inner.map((p) => place(...p, high(p)));
  for (const t of ShapeUtils.triangulateShape(inner.map((p) => new Vector2(...p)), [])) { const [a, b, c] = t.map((i) => top[i]), up = unit(sub(place(...inner[t[0]], 1), place(...inner[t[0]], 0))); let N = unit(cross(sub(b, a), sub(c, a))); if (dot(N, up) < 0) N = N.map((v) => -v); const v = [a, b, c].map((p) => mesh.vertex(material, p, N)); mesh.tri(material, ...v); }
}
/** Turned shape round an axis: profile [[radius, height, crease?], ...] from the outside to the middle. */
export function turned(mesh, material, at, axis, profile, sides = 48) {
  const w = unit(axis), u = unit(cross(Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], w)), v = cross(w, u), P = (r, h, f) => add(add(add(at, w, h), u, r * Math.cos(f)), v, r * Math.sin(f));
  for (let i = 1; i < profile.length; i++) {
    const seg = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }, me = seg(profile[i - 1], profile[i]), before = i > 1 ? seg(profile[i - 2], profile[i - 1]) : me, after = i < profile.length - 1 ? seg(profile[i], profile[i + 1]) : me;
    const blend = (a, b) => { if (a[0] * b[0] + a[1] * b[1] < 0.75) return b; const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; }, n0 = blend(before, me), n1 = blend(after, me);
    const row = ([r, h], [nr, nh]) => Array.from({ length: sides }, (_, k) => { const f = (k / sides) * 2 * Math.PI; return { p: P(r, h, f), n: unit(add(add([0, 0, 0], u, nr * Math.cos(f)), add(v.map((x) => x * nr * Math.sin(f)), w, nh))) }; });
    mesh.grid(material, [row(profile[i - 1], n0), row(profile[i], n1)], true);
  }
}

const LOOK = {
  paint: ['#ece8dc', 0, 0.6], paint_black: ['#08090a', 0, 0.25], black_plastic: ['#1c1d1f', 0, 0.62], interior: ['#0c0c0d', 0, 0.9], rubber: ['#161617', 0, 0.8],
  chrome: ['#e4e6e8', 1, 0.1], carbon: ['#5a5a5a', 0, 0.05], // scoop, deep gloss lacquer
  carbon_satin: ['#a8a8a8', 0, 0.5], // vents, dull: in the photos they show their weave, not the room
};
const WEAVE = fileURLToPath(new URL('./carbon_weave.png', import.meta.url)), SATIN = fileURLToPath(new URL('./carbon_weave_satin.png', import.meta.url)), DIMPLE = fileURLToPath(new URL('./cowl_grain.png', import.meta.url));
export const GRAIN = 8.8; // mm for one repeat of the grain, 4 dimples of 2.2 mm
/**
 * Writes one part, with uv in repeats of the weave for carbon and of the grain for the plastic of the cowl. Wipers and jets are smooth.
 * The uv is laid on from above, from the side or from the front, whichever faces the triangle most, so walls and louvres are not stretched.
 */
export async function save(name, mesh, frame) {
  const doc = new Document(), buffer = doc.createBuffer(), target = doc.createMesh(name), acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  let triangles = 0; const pictures = {};
  for (const [key, part] of Object.entries(mesh.parts)) {
    if (!part.index.length) continue;
    const [hex, metal, rough] = LOOK[key] ?? (() => { throw new Error(name + ': no look for ' + key); })(), c = new Color(hex), material = doc.createMaterial(key).setMetallicFactor(metal).setRoughnessFactor(rough).setBaseColorFactor([c.r, c.g, c.b, 1]);
    const pos = [], nor = [], uv = [], index = [], seen = new Map(), woven = key.startsWith('carbon'), grained = name === 'cowl' && key === 'black_plastic', mapped = woven || grained, tile = woven ? TILE : GRAIN;
    const P = (i) => part.position.slice(3 * i, 3 * i + 3), N = (i) => part.normal.slice(3 * i, 3 * i + 3);
    if (part.position.some((v) => !Number.isFinite(v) || Math.abs(v) > 4000) || part.normal.some((v) => !Number.isFinite(v))) throw new Error(name + ' ' + key + ': bad number');
    for (let t = 0; t < part.index.length; t += 3) {
      const ids = part.index.slice(t, t + 3), g = cross(sub(P(ids[1]), P(ids[0])), sub(P(ids[2]), P(ids[0]))).map(Math.abs), way = !mapped ? 0 : g[1] >= (woven ? 0.35 : 0.62) * Math.max(g[0], g[2]) ? 0 : g[0] > g[2] ? 1 : 2;
      for (const i of ids) {
        const k = i * 3 + way; let v = seen.get(k);
        if (v === undefined) { v = pos.length / 3; seen.set(k, v); const p = P(i); pos.push(...p.map((x) => x / 1000)); nor.push(...N(i)); if (mapped) { const q = way === 0 ? (frame ? frame(p, i) : [p[0], p[2]]) : way === 1 ? [p[2], p[1]] : [p[0], p[1]]; uv.push(q[0] / tile, q[1] / tile); } }
        index.push(v);
      }
    }
    const primitive = doc.createPrimitive().setMaterial(material).setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nor))).setIndices(acc('SCALAR', pos.length / 3 < 65536 ? new Uint16Array(index) : new Uint32Array(index)));
    if (mapped) { primitive.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(uv))); const cloth = name.startsWith('vent') ? SATIN : WEAVE; if (woven && fs.existsSync(cloth)) material.setBaseColorTexture((pictures.weave ??= doc.createTexture('carbon_weave').setMimeType('image/png').setImage(fs.readFileSync(cloth)))); if (grained && fs.existsSync(DIMPLE)) material.setNormalTexture((pictures.grain ??= doc.createTexture('cowl_grain').setMimeType('image/png').setImage(fs.readFileSync(DIMPLE)))).setNormalScale(0.4); }
    target.addPrimitive(primitive); triangles += index.length / 3;
  }
  doc.createScene(name).addChild(doc.createNode(name).setMesh(target));
  fs.mkdirSync(OUT, { recursive: true });
  await new NodeIO().write(path.join(OUT, name + '.glb'), doc);
  console.log(name.padEnd(13), triangles, 'triangles');
}
