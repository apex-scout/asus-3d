// Small helpers for the parts that sit on the side panels. Millimetres, left side of the car.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { add, cross, dot, mirrored, sub, unit, writeGlb } from '../../lib/surface.mjs';

const folder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/parts/body');
/** Extra colours for other programs, the viewer owns the real ones. */
const LOOKS = { lamp_amber: ['#c8641a', 0, 0.3] };
export const save = async (name, mesh) => console.log(name.padEnd(12), await writeGlb(path.join(folder, name + '.glb'), name, mesh, LOOKS), 'triangles');
export const pair = async (name, mesh) => { await save(name + '_l', mesh); await save(name + '_r', mirrored(mesh)); };

/** Point at height h above a surface. */
export const above = (S, a, b, h) => { const s = S.at(a, b); return add(s.p, s.n, h); };
/**
 * The returns and the inner side of a painted panel in one dark material, from 1.5 mm below the face (the last sixth of the rolled edge) inwards.
 * The livery is laid on by the direction a face looks in, so painted returns showed as white flecks along a gap in a black or red field.
 */
export function darkReturn(mesh, S) {
  const { position: P, normal: N, index } = mesh.part('paint'), dark = new Map(), keep = [], get = (list, i) => list.slice(i * 3, i * 3 + 3);
  const leans = Array.from({ length: P.length / 3 }, (_, i) => dot(get(N, i), S.at(...S.param(get(P, i))).n)), to = (i) => { if (!dark.has(i)) dark.set(i, mesh.vertex('interior', get(P, i), get(N, i))); return dark.get(i); };
  for (let t = 0; t < index.length; t += 3) { const v = [index[t], index[t + 1], index[t + 2]]; if (v.some((i) => leans[i] < 0.15)) mesh.part('interior').index.push(...v.map(to)); else keep.push(...v); }
  mesh.part('paint').index = keep;
}
/** Closed rows of points into a skin with smooth normals. out(p): a rough outward direction, decides which side is seen. */
export function loft(mesh, material, rows, out, { closed = true } = {}) {
  const H = rows.length, W = rows[0].length, at = (i, j) => rows[Math.max(0, Math.min(H - 1, i))][closed ? (j + W) % W : Math.max(0, Math.min(W - 1, j))];
  const n = rows.map((row, i) => row.map((_, j) => cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)))));
  // A row that shrinks to a point has no normal of its own: take the mean of the next one.
  for (const [i, k] of [[0, 1], [H - 1, H - 2]]) if (Math.hypot(...sub(rows[i][0], rows[i][W >> 1])) < 0.6) { const m = n[k].reduce((s, v) => add(s, unit(v)), [0, 0, 0]); n[i] = n[i].map(() => m); }
  const side = Math.sign(rows.flat().reduce((s, p, k) => s + dot(unit(n[Math.floor(k / W)][k % W]), out(p)), 0)) || 1;
  mesh.grid(material, rows.map((row, i) => row.map((p, j) => ({ p, n: unit(n[i][j].map((v) => v * side)) }))), closed);
}
/** Closed 2D ring with n even points. */
export function even(path2, n) {
  const l = [0], m = path2.length; path2.forEach((p, i) => { const q = path2[(i + 1) % m]; l.push(l[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  let i = 0; return Array.from({ length: n }, (_, k) => { const x = (l[m] * k) / n; while (l[i + 1] < x) i++; const p = path2[i], q = path2[(i + 1) % m], t = (x - l[i]) / (l[i + 1] - l[i] || 1); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; });
}
/** The ring moved d mm inwards, softened so corners never fold. */
export function inset(ring, d, soft = 0) {
  const m = ring.length; let area = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % m]; area += p[0] * q[1] - q[0] * p[1]; });
  let out = ring; const s = Math.sign(area), steps = Math.max(1, Math.ceil(d / 0.8));
  for (let k = 0; k < steps; k++) {
    out = out.map((p, i) => { const a = out[(i + m - 1) % m], b = out[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (s * (b[1] - a[1]) * d) / l / steps, p[1] + (s * (b[0] - a[0]) * d) / l / steps]; });
    if (d > 0) out = even(out.map((p, i) => { const a = out[(i + m - 1) % m], b = out[(i + 1) % m]; return [p[0] / 2 + (a[0] + b[0]) / 4, p[1] / 2 + (a[1] + b[1]) / 4]; }), m);
  }
  for (let k = 0; k < soft; k++) out = out.map((p, i) => { const a = out[(i + m - 1) % m], b = out[(i + 1) % m]; return [p[0] / 2 + (a[0] + b[0]) / 4, p[1] / 2 + (a[1] + b[1]) / 4]; });
  return out;
}
/**
 * Halves the triangles of the painted face near a tight shape, each time every edge whose middle lies in the ring [from, to] mm round
 * the point centre of the surface. An edge is split for both its triangles or for none, so nothing tears. The new points lie on S itself.
 */
export function refine(mesh, S, centre, [from, to], times = 2) {
  const part = mesh.part('paint'), get = (list, i) => list.slice(i * 3, i * 3 + 3), face = new Map();
  // The place on S that gives exactly p. S.foot() does not get there in a deep bowl.
  const back = (p) => { const want = S.param(p); let ab = want; for (let k = 0; k < 40; k++) { const q = S.param(S.at(...ab).p), d = [want[0] - q[0], want[1] - q[1]]; ab = [ab[0] + d[0], ab[1] + d[1]]; if (Math.hypot(...d) < 1e-5) break; } return ab; };
  const on = (i) => { if (!face.has(i)) { const p = get(part.position, i), q = S.param(p), near = Math.hypot(q[0] - centre[0], q[1] - centre[1]) < to + 30, ab = near && back(p); face.set(i, near && Math.hypot(...sub(S.at(...ab).p, p)) < 0.02 ? ab : null); } return face.get(i); };
  for (let k = 0; k < times; k++) {
    const middle = new Map(), next = [], split = (i, j) => {
      const key = i < j ? i + ',' + j : j + ',' + i; if (middle.has(key)) return middle.get(key);
      const p = on(i), q = on(j), m = p && q && [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], r = m ? Math.hypot(m[0] - centre[0], m[1] - centre[1]) : -1; let id = -1;
      if (m && r >= from && r <= to) { const s = S.at(...m); id = mesh.vertex('paint', s.p, s.n); face.set(id, m); }
      middle.set(key, id); return id;
    };
    for (let t = 0; t < part.index.length; t += 3) {
      let v = part.index.slice(t, t + 3), m = [split(v[0], v[1]), split(v[1], v[2]), split(v[2], v[0])]; const n = m.filter((i) => i >= 0).length;
      if (!n) { next.push(...v); continue; }
      if (n === 3) { next.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]); continue; }
      // Turn it until the split edge comes first, or the whole edge last.
      while (n === 1 ? m[0] < 0 : m[2] >= 0) { v = [v[1], v[2], v[0]]; m = [m[1], m[2], m[0]]; }
      if (n === 1) next.push(v[0], m[0], v[2], m[0], v[1], v[2]); else next.push(m[0], v[1], m[1], v[0], m[0], m[1], v[0], m[1], v[2]);
    }
    part.index = next;
  }
}
