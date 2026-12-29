// Tubes, welds, bolts and simple sheet shapes for the cage and the bare interior. Millimetres.
import { ShapeUtils, Vector2 } from 'three';
import { add, cross, dot, mix, sub, unit } from '../lib/surface.mjs';

export const len = (a) => Math.hypot(...a);
export const flip = ([x, y, z]) => [-x, y, z];

/** Points with corners rounded to a radius: [[x, y, z, radius]]. Straight runs keep only their ends. */
export function route(points, deg = 4) {
  const out = [points[0].slice(0, 3)];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i].slice(0, 3), r = points[i][3] ?? 0, a = unit(sub(points[i - 1].slice(0, 3), p)), b = unit(sub(points[i + 1].slice(0, 3), p));
    const half = Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) / 2, turn = Math.PI - 2 * half;
    if (!r || turn < 1e-3) { out.push(p); continue; }
    const m = unit(add(a, b)), c = add(p, m, r / Math.sin(half)), from = sub(add(p, a, r / Math.tan(half)), c), axis = unit(cross(from, sub(add(p, b, r / Math.tan(half)), c)));
    const n = Math.max(2, Math.ceil((turn * 180) / Math.PI / deg)), side = cross(axis, from);
    for (let k = 0; k <= n; k++) { const f = (turn * k) / n; out.push(add(add(c, from, Math.cos(f)), side, Math.sin(f))); }
  }
  out.push(points.at(-1).slice(0, 3));
  return out;
}
/** Round tube along a path. radius: a number or (k, length so far) => number. */
export function tube(mesh, material, path, radius, { sides = 40, caps = false, loop = false } = {}) {
  const n = path.length, dirs = path.map((p, i) => unit(sub(path[loop ? (i + 1) % n : Math.min(n - 1, i + 1)], path[loop ? (i + n - 1) % n : Math.max(0, i - 1)])));
  let u = unit(cross(dirs[0], Math.abs(dirs[0][1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]));
  let run = 0;
  const rows = path.map((p, i) => {
    if (i) run += len(sub(p, path[i - 1]));
    u = unit(add(u, dirs[i], -dot(u, dirs[i])));
    const v = cross(dirs[i], u), r = typeof radius === 'function' ? radius(i, run) : radius;
    return Array.from({ length: sides }, (_, k) => { const f = (2 * Math.PI * k) / sides, d = add(add([0, 0, 0], u, Math.cos(f)), v, Math.sin(f)); return { p: add(p, d, r), n: d }; });
  });
  if (loop) rows.push(rows[0]);
  mesh.grid(material, rows, true);
  if (caps) for (const [row, d] of [[rows[0], dirs[0].map((x) => -x)], [rows.at(-1), dirs.at(-1)]]) disc(mesh, material, row.map((q) => q.p), d);
}
/** Flat, convex face through a ring of points. */
export function disc(mesh, material, ring, n) {
  const c = ring.reduce((s, p) => add(s, p, 1 / ring.length), [0, 0, 0]), id = mesh.vertex(material, c, n), ids = ring.map((p) => mesh.vertex(material, p, n));
  ids.forEach((v, i) => mesh.tri(material, id, v, ids[(i + 1) % ids.length]));
}
/** Weld bead where a branch (from inside the parent outwards along d) meets a parent tube. from, to: part of the way round, 0 to 1. */
export function saddle(mesh, material, joint, d, rb, parent, axis, R, { bead = 2.6 } = {}) {
  const u = unit(cross(d, axis)), v = cross(d, u), e = unit(axis), path = [], count = Math.ceil((2 * Math.PI * rb) / 1.6);
  for (let k = 0; k < count; k++) {
    const f = (2 * Math.PI * k) / count, o = sub(add(add(joint, u, rb * Math.cos(f)), v, rb * Math.sin(f)), parent);
    const a = add(o, e, -dot(o, e)), b = add(d, e, -dot(d, e)), A = dot(b, b), B = dot(a, b), C = dot(a, a) - R * R, D = Math.max(0, B * B - A * C);
    path.push(add(add(o, parent), d, (-B + Math.sqrt(D)) / A));
  }
  tube(mesh, material, path, (i) => bead + 0.45 * Math.sin((i * 1.6 * 2 * Math.PI) / 5.2) + 0.25 * Math.sin(i * 0.37), { sides: 8, loop: true });
}
/** Uneven hand weld along a path of points. */
export function weld(mesh, material, path, r = 3) {
  const fine = [path[0]];
  for (let i = 1; i < path.length; i++) { const n = Math.max(1, Math.round(len(sub(path[i], path[i - 1])) / 1.5)); for (let k = 1; k <= n; k++) fine.push(mix(path[i - 1], path[i], k / n)); }
  const seed = path[0][0] * 0.7 + path[0][1] * 0.3, last = fine.length - 1;
  tube(mesh, material, fine, (i) => (r + r * 0.09 * Math.sin((i * 1.5 * 2 * Math.PI) / 5.6 + seed) + r * 0.17 * Math.sin(i * 0.41 + seed) + r * 0.1 * Math.sin(i * 0.173 + 2 * seed)) * Math.min(1, 0.45 + 0.2 * Math.min(i, last - i)), { sides: 10, caps: true });
}
/** Weld where a round branch ends against several tubes of radius R that meet in the same joint. parents: directions they leave in. */
export function junction(mesh, material, joint, d, rb, parents, R, r = 3) {
  const u = unit(cross(d, Math.abs(d[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1])), v = cross(d, u), path = [], count = Math.ceil((2 * Math.PI * rb) / 1.8);
  for (let k = 0; k <= count; k++) {
    const f = (2 * Math.PI * k) / count, o = add(add([0, 0, 0], u, rb * Math.cos(f)), v, rb * Math.sin(f)); let far = 0;
    for (const e of parents) {
      const a = add(o, e, -dot(o, e)), b = add(d, e, -dot(d, e)), A = dot(b, b), B = dot(a, b), D = B * B - A * (dot(a, a) - R * R);
      if (D < 0) continue;
      const t = (-B + Math.sqrt(D)) / A; if (dot(add(o, d, t), e) > -1 && t > far) far = t;
    }
    path.push(add(add(joint, o), d, far));
  }
  weld(mesh, material, path, r);
}
/** Bead along an open line. */
export function bead(mesh, material, a, b, r = 2.4) {
  const n = Math.ceil(len(sub(b, a)) / 1.6);
  tube(mesh, material, Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n)), (i) => r + 0.45 * Math.sin((i * 1.6 * 2 * Math.PI) / 5.2), { sides: 8, caps: true });
}
/** Turned or many sided piece along an axis: profile [[radius, height]], sharp corners. sides 6 is a nut. */
export function turned(mesh, material, at, axis, profile, sides = 24, turn = 0) {
  const w = unit(axis), u = unit(cross(w, Math.abs(w[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), v = cross(w, u), flat = sides <= 8;
  const put = (r, h, f) => add(add(add(at, w, h), u, r * Math.cos(f)), v, r * Math.sin(f));
  for (let i = 1; i < profile.length; i++) {
    const [r0, h0] = profile[i - 1], [r1, h1] = profile[i], l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, nh = -(r1 - r0) / l;
    for (let k = 0; k < sides; k++) {
      const f0 = turn + (2 * Math.PI * k) / sides, f1 = turn + (2 * Math.PI * (k + 1)) / sides, nf = (f) => unit(add(add(w.map((x) => x * nh), u, nr * Math.cos(f)), v, nr * Math.sin(f)));
      const m = (f0 + f1) / 2, id = [[r0, h0, f0], [r1, h1, f0], [r1, h1, f1], [r0, h0, f1]].map(([r, h, f]) => mesh.vertex(material, put(r, h, f), nf(flat ? m : f)));
      mesh.tri(material, id[0], id[1], id[2]); mesh.tri(material, id[0], id[2], id[3]);
    }
  }
}
/** M8 bolt through a tube: round head on one side, washer, nut and thread end on the other. */
export function bolt(mesh, at, axis, reach, { head = 'zinc', size = 1 } = {}) {
  const w = unit(axis), s = (list) => list.map(([r, h]) => [r * size, h * size]);
  turned(mesh, 'zinc', add(at, w, reach - 1), w, s([[9.5, 0], [9.5, 2.4], [6, 2.4]]));
  turned(mesh, head, add(at, w, reach + 1.2), w, s([[7.6, 0], [7.4, 1.6], [6.4, 3.4], [4.4, 4.5], [2.9, 4.7], [2.9, 2.2], [0, 2.2]]));
  const b = w.map((x) => -x);
  turned(mesh, 'zinc', add(at, b, reach - 1), b, s([[9.5, 0], [9.5, 2.4], [6, 2.4]]));
  turned(mesh, 'zinc', add(at, b, reach + 1.2), b, s([[7.5, 0], [7.5, 5.6], [6.6, 6.6], [3.9, 6.6]]), 6, 0.3);
  turned(mesh, 'zinc', add(at, b, reach + 5), b, s([[4, 0], [4, 5.4], [3.3, 6.2], [0, 6.2]]), 14);
}
/** Hex bolt standing on a plate. */
export function stud(mesh, at, axis, material = 'zinc', size = 1) {
  const s = (list) => list.map(([r, h]) => [r * size, h * size]);
  turned(mesh, material, at, axis, s([[10, 0], [10, 2.2], [6, 2.2]]));
  turned(mesh, material, add(at, unit(axis), 2 * size), axis, s([[8, 0], [8, 6], [7, 7], [0, 7]]), 6, 0.4);
}
/** Flat sheet with thickness from an outline in a plane (2D), a rounded rim, and holes: place(u, v, h) gives the point. */
export function plate(mesh, material, outer, place, thick, { holes = [], round = 1 } = {}) {
  const O = place(0, 0, 0), U = sub(place(1, 0, 0), O), V = sub(place(0, 1, 0), O), W = sub(place(0, 0, 1), O);
  const turn = (ring, sign) => (ShapeUtils.area(ring.map((p) => new Vector2(...p))) * sign < 0 ? ring.slice().reverse() : ring);
  const rings = [turn(outer, 1), ...holes.map((h) => turn(h, -1))];
  const inset = rings.map((ring) => ring.map((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], n = (q, r) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; return [-(r[1] - q[1]) / l, (r[0] - q[0]) / l]; };
    const s = n(a, p), t = n(p, b), m = [s[0] + t[0], s[1] + t[1]], l = Math.hypot(...m) || 1, k = round / Math.max(0.4, l / 2) / l;
    return [p[0] + m[0] * k, p[1] + m[1] * k, m[0] / l, m[1] / l, s, t];
  }));
  const faces = ShapeUtils.triangulateShape(inset[0].map((p) => new Vector2(p[0], p[1])), inset.slice(1).map((r) => r.map((p) => new Vector2(p[0], p[1])))), flat = inset.flat();
  for (const [h, sign] of [[thick, 1], [0, -1]]) {
    const n = W.map((x) => x * sign), ids = flat.map((p) => mesh.vertex(material, place(p[0], p[1], h), n));
    for (const [a, b, c] of faces) mesh.tri(material, ids[a], ids[b], ids[c]);
  }
  rings.forEach((ring, k) => ring.forEach((p, i) => {
    const j = (i + 1) % ring.length, q = ring[j], a = inset[k][i], b = inset[k][j], n2 = a[5], n = unit(add(U.map((x) => -x * n2[0]), V, -n2[1]));
    const N = (up) => unit(add(n, W, up)), rows = [[a, b, 0, -1], [p, q, round, -0.35], [p, q, thick - round, 0.35], [a, b, thick, 1]];
    for (let r = 1; r < 4; r++) {
      const [a0, b0, h0, n0] = rows[r - 1], [a1, b1, h1, n1] = rows[r], id = [[a0, h0, n0], [b0, h0, n0], [b1, h1, n1], [a1, h1, n1]].map(([x, h, up]) => mesh.vertex(material, place(x[0], x[1], h), N(up)));
      mesh.tri(material, id[0], id[1], id[2]); mesh.tri(material, id[0], id[2], id[3]);
    }
  }));
}
/** Rounded rectangle, and circle, as 2D outlines. */
export const circle = (x, y, r, n = 28) => Array.from({ length: n }, (_, k) => [x + r * Math.cos((2 * Math.PI * k) / n), y + r * Math.sin((2 * Math.PI * k) / n)]);
export function rounded(points, r, n = 6) {
  return points.flatMap((p, i) => {
    const a = points[(i + points.length - 1) % points.length], b = points[(i + 1) % points.length], q = Array.isArray(r) ? r[i] : r, la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    if (!q) return [p];
    const A = mix(p, a, Math.min(q / la, 0.49)), B = mix(p, b, Math.min(q / lb, 0.49));
    return Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return mix(mix(A, p, t), mix(p, B, t), t); });
  });
}
