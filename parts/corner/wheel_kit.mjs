// Shared modelling kit for the front left wheel, tyre and brake.
// Parts are written as signed distance functions (mm), meshed with surface nets, projected onto the
// true surface, decimated with meshoptimizer, and shaded with the exact gradient normals.
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;

// ---------- frame: wheel coordinates (u forward, v up, t outboard along the axis) to car millimetres
const unit = (v) => { const h = Math.hypot(...v); return v.map((x) => x / h); };
const cross = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
/** Axis and centre refined on the rim lip plane and the inner rim wall (camber -3.2, steer +0.5 deg). */
export const HUB = [729.94, 295.23, 1233.5];
export const AXIS = unit([0.99839, 0.05606, -0.00863]);
export const EU = unit([0, 0, 1].map((v, k) => v - AXIS[k] * AXIS[2]));
export const EV = cross(AXIS, EU).map((v) => -v);
export const toCar = (u, v, t) => [0, 1, 2].map((k) => HUB[k] + u * EU[k] + v * EV[k] + t * AXIS[k]);
export const dirToCar = (u, v, t) => [0, 1, 2].map((k) => u * EU[k] + v * EV[k] + t * AXIS[k]);
/** Angle of the first spoke, degrees. 0 = forward, 90 = up. Bolts share the angle of every third spoke. */
export const SPOKE0 = 19.0;
export const RAD = Math.PI / 180;

// ---------- distance helpers
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, f) => a + (b - a) * f;
export const step = (a, b, x) => { const f = clamp((x - a) / (b - a), 0, 1); return f * f * (3 - 2 * f); };
/** Intersection with a rounded edge of radius r. */
export const rmax = (a, b, r) => {
  const x = a + r, y = b + r;
  if (x <= 0) return Math.max(a, b) > -r ? b : Math.max(a, b);
  if (y <= 0) return a;
  return Math.sqrt(x * x + y * y) - r;
};
/** Union with a fillet of radius r. */
export const rmin = (a, b, r) => -rmax(-a, -b, r);
export const box2 = (x, y, hx, hy, r) => {
  const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r;
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - r;
};
/** Capsule in 2D whose radius changes from ra to rb. */
export const taper = (px, py, ax, ay, bx, by, ra, rb) => {
  const dx = bx - ax, dy = by - ay, f = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - ax - dx * f, py - ay - dy * f) - mix(ra, rb, f);
};
/** Rounded hexagonal prism section, w across flats. */
export const hex2 = (x, y, w, r) => {
  const h = w / 2 - r; let a = Math.abs(x), b = Math.abs(y);
  const k = Math.min(-0.8660254 * a + 0.5 * b, 0); a += 2 * k * 0.8660254; b -= 2 * k * 0.5;
  a -= clamp(a, -0.57735 * h, 0.57735 * h); b -= h;
  return Math.hypot(a, b) * Math.sign(b) - r;
};

const cubic = (a, b, c, d, f) => b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
/** Monotone cubic through points, tabulated. Returns {f, d} lookups. */
export function curve(points, blur = 0, dx = 0.05) {
  const n = points.length, X = points.map((p) => p[0]), Y = points.map((p) => p[1]);
  const h = [], s = [], m = [];
  for (let i = 0; i < n - 1; i++) { h.push(X[i + 1] - X[i]); s.push((Y[i + 1] - Y[i]) / h[i]); }
  for (let i = 0; i < n; i++) {
    if (i === 0) m.push(s[0]); else if (i === n - 1) m.push(s[n - 2]);
    else if (s[i - 1] * s[i] <= 0) m.push(0);
    else { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; m.push((a + b) / (a / s[i - 1] + b / s[i])); }
  }
  const count = Math.ceil((X[n - 1] - X[0]) / dx) + 1, F = new Float64Array(count);
  for (let j = 0, i = 0; j < count; j++) {
    const x = Math.min(X[0] + j * dx, X[n - 1]);
    while (i < n - 2 && x > X[i + 1]) i++;
    const q = (x - X[i]) / h[i], q2 = q * q, q3 = q2 * q;
    F[j] = (2 * q3 - 3 * q2 + 1) * Y[i] + (q3 - 2 * q2 + q) * h[i] * m[i] + (3 * q2 - 2 * q3) * Y[i + 1] + (q3 - q2) * h[i] * m[i + 1];
  }
  if (blur) { // three box passes, close to a Gaussian, so highlights cross the knots without a kink
    const w = Math.round(blur / dx);
    for (let pass = 0; pass < 3; pass++) { const src = F.slice(), sum = new Float64Array(count + 1); for (let j = 0; j < count; j++) sum[j + 1] = sum[j] + src[j]; for (let j = 0; j < count; j++) { const k = Math.min(w, j, count - 1 - j); F[j] = (sum[j + k + 1] - sum[j - k]) / (2 * k + 1); } }
  }
  const f = (x) => { const g = clamp((x - X[0]) / dx, 0, count - 1.0001), j = g | 0; return cubic(F[j ? j - 1 : 0], F[j], F[j + 1], F[Math.min(j + 2, count - 1)], g - j); };
  const d = (x) => (f(x + 0.4) - f(x - 0.4)) / 0.8;
  return { f, d };
}

/** Closed outline [x, y, cornerRadius], corners replaced by arcs. */
export function filleted(points, stepDeg = 4) {
  const out = [], n = points.length;
  for (let i = 0; i < n; i++) {
    const [px, py] = points[(i + n - 1) % n], [x, y, rad = 0] = points[i], [qx, qy] = points[(i + 1) % n];
    const a = unit([px - x, py - y]), b = unit([qx - x, qy - y]);
    const angle = Math.acos(clamp(a[0] * b[0] + a[1] * b[1], -1, 1));
    if (!rad || angle > Math.PI - 1e-3) { out.push([x, y]); continue; }
    const reach = Math.min(rad / Math.tan(angle / 2), 0.49 * Math.hypot(px - x, py - y), 0.49 * Math.hypot(qx - x, qy - y));
    const r = reach * Math.tan(angle / 2), m = unit([a[0] + b[0], a[1] + b[1]]), L = r / Math.sin(angle / 2);
    const c = [x + m[0] * L, y + m[1] * L];
    const a0 = Math.atan2(y + a[1] * reach - c[1], x + a[0] * reach - c[0]);
    let da = Math.atan2(y + b[1] * reach - c[1], x + b[0] * reach - c[0]) - a0;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    const steps = Math.max(1, Math.ceil(Math.abs(da) / RAD / stepDeg));
    for (let k = 0; k <= steps; k++) out.push([c[0] + r * Math.cos(a0 + (da * k) / steps), c[1] + r * Math.sin(a0 + (da * k) / steps)]);
  }
  return out;
}
export function polygonDistance(poly, x, y) {
  let best = 1e18, inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay;
    const f = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const ex = x - ax - dx * f, ey = y - ay - dy * f, e = ex * ex + ey * ey;
    if (e < best) best = e;
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -Math.sqrt(best) : Math.sqrt(best);
}
/** Tabulated 2D field with bicubic lookup, so its gradient is continuous. periodX wraps x. */
export function field(fn, x0, x1, y0, y1, h, periodic = false) {
  const nx = Math.round((x1 - x0) / h), ny = Math.round((y1 - y0) / h), hx = (x1 - x0) / nx, hy = (y1 - y0) / ny;
  const data = new Float32Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) data[j * (nx + 1) + i] = fn(x0 + i * hx, y0 + j * hy);
  return (x, y) => {
    let a = (x - x0) / hx; if (periodic) a -= Math.floor(a / nx) * nx;
    a = clamp(a, 0, nx - 1e-4); const b = clamp((y - y0) / hy, 0, ny - 1e-4);
    const i = a | 0, j = b | 0, p = a - i, q = b - j, w = nx + 1;
    const i0 = i ? i - 1 : periodic ? nx - 1 : 0, i3 = i + 2 <= nx ? i + 2 : periodic ? 1 : nx;
    const row = (y) => { const k = clamp(y, 0, ny) * w; return cubic(data[k + i0], data[k + i], data[k + i + 1], data[k + i3], p); };
    return cubic(row(j - 1), row(j), row(j + 1), row(j + 2), q);
  };
}

// ---------- meshing
const grad = (sdf, x, y, z, e, g) => {
  g[0] = (sdf(x + e, y, z) - sdf(x - e, y, z)) / (2 * e);
  g[1] = (sdf(x, y + e, z) - sdf(x, y - e, z)) / (2 * e);
  g[2] = (sdf(x, y, z + e) - sdf(x, y, z - e)) / (2 * e);
};
/**
 * Surface nets on a lattice. map(i, j, k) gives the wheel coordinates of a lattice point.
 * With turn (radians) the j axis is an angular sector: the last cell column is the first one turned, so copies join.
 */
export function mesh({ sdf, size: [nx, ny, nz], map, turn = 0, cull = 1.35, eps = 0.06, keep = null }) {
  const B = 6, sx = nx + 1, sy = ny + 1, sz = nz + 1, V = new Float32Array(sx * sy * sz).fill(NaN);
  const at = (i, j, k) => (k * sy + j) * sx + i;
  for (let k = 0; k < sz; k += B) for (let j = 0; j < sy; j += B) for (let i = 0; i < sx; i += B) {
    const i1 = Math.min(i + B, sx), j1 = Math.min(j + B, sy), k1 = Math.min(k + B, sz);
    const c = map((i + i1 - 1) / 2, (j + j1 - 1) / 2, (k + k1 - 1) / 2);
    let R = 0;
    for (const a of [i - 1, i1]) for (const b of [j - 1, j1]) for (const e of [k - 1, k1]) { const p = map(a, b, e); R = Math.max(R, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])); }
    const d = sdf(c[0], c[1], c[2]), skip = Math.abs(d) > R * cull;
    for (let z = k; z < k1; z++) for (let y = j; y < j1; y++) for (let x = i; x < i1; x++) {
      if (skip) V[at(x, y, z)] = d; else { const p = map(x, y, z); V[at(x, y, z)] = sdf(p[0], p[1], p[2]); }
    }
  }
  const pos = [], nor = [], lock = [], id = new Map(), g = [0, 0, 0], cos = Math.cos(turn), sin = Math.sin(turn), first = [];
  const vertex = (i, j, k) => {
    const key = at(i, j, k); let v = id.get(key); if (v !== undefined) return v;
    if (turn && j === ny) {
      const s = vertex(i, 0, k); v = pos.length / 3;
      const [x, y, z] = pos.slice(3 * s, 3 * s + 3), [a, b, c] = nor.slice(3 * s, 3 * s + 3);
      pos.push(x * cos - y * sin, x * sin + y * cos, z); nor.push(a * cos - b * sin, a * sin + b * cos, c); lock.push(1); first.push([v, s]);
      id.set(key, v); return v;
    }
    let n = 0, x = 0, y = 0, z = 0;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, b = e & 1, c = (e >> 1) & 1;
      const p = ax === 0 ? [0, b, c] : ax === 1 ? [b, 0, c] : [b, c, 0], q = p.slice(); q[ax] = 1;
      const f = V[at(i + p[0], j + p[1], k + p[2])], h = V[at(i + q[0], j + q[1], k + q[2])];
      if (f < 0 === h < 0) continue;
      const m = f / (f - h); x += p[0] + (q[0] - p[0]) * m; y += p[1] + (q[1] - p[1]) * m; z += p[2] + (q[2] - p[2]) * m; n++;
    }
    let [px, py, pz] = map(i + x / n, j + y / n, k + z / n);
    for (let it = 0; it < 6; it++) {
      const d = sdf(px, py, pz); if (Math.abs(d) < 5e-4) break;
      grad(sdf, px, py, pz, eps, g); const l = Math.max(g[0] * g[0] + g[1] * g[1] + g[2] * g[2], 0.2), m = clamp(d / l, -0.6, 0.6);
      px -= g[0] * m; py -= g[1] * m; pz -= g[2] * m;
    }
    grad(sdf, px, py, pz, eps, g); const l = Math.hypot(...g) || 1;
    v = pos.length / 3; pos.push(px, py, pz); nor.push(g[0] / l, g[1] / l, g[2] / l); lock.push(turn && j === 0 ? 1 : 0);
    id.set(key, v); return v;
  };
  const index = [];
  const quad = (a, b, c, d) => {
    const P = [a, b, c, d].map((v) => pos.slice(3 * v, 3 * v + 3)), D = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    if (D(P[0], P[2]) <= D(P[1], P[3])) index.push(a, b, c, a, c, d); else index.push(a, b, d, b, c, d);
  };
  for (let k = 0; k < sz; k++) for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
    const s = V[at(i, j, k)] < 0;
    if (i < nx && k > 0 && k < nz && (turn ? j > 0 : j > 0 && j < ny) && V[at(i + 1, j, k)] < 0 !== s) quad(vertex(i, j - 1, k - 1), vertex(i, j, k - 1), vertex(i, j, k), vertex(i, j - 1, k));
    if (j < ny && i > 0 && i < nx && k > 0 && k < nz && V[at(i, j + 1, k)] < 0 !== s) quad(vertex(i - 1, j, k - 1), vertex(i, j, k - 1), vertex(i, j, k), vertex(i - 1, j, k));
    if (k < nz && i > 0 && i < nx && (turn ? j > 0 : j > 0 && j < ny) && V[at(i, j, k + 1)] < 0 !== s) quad(vertex(i - 1, j - 1, k), vertex(i, j - 1, k), vertex(i, j, k), vertex(i - 1, j, k));
  }
  let tris = index;
  if (keep) { tris = []; for (let i = 0; i < index.length; i += 3) { const c = [0, 1, 2].map((q) => (pos[3 * index[i] + q] + pos[3 * index[i + 1] + q] + pos[3 * index[i + 2] + q]) / 3); if (keep(...c)) tris.push(index[i], index[i + 1], index[i + 2]); } }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), index: new Uint32Array(tris), lock: new Uint8Array(lock), seam: first };
}

/**
 * Decimate to a surface error in mm, then split edges again wherever the shading would be wrong:
 * the interpolated normal at an edge midpoint may differ from the true one by at most `angle` degrees.
 * look loosens or tightens that by place. longest(x, y, z) caps the edge length, because viewers store occlusion per vertex.
 * least and most steer crisp(), below. flats = false leaves crisp() out, so every normal is the exact one.
 * weight: how much a wrong normal counts against a wrong place when edges are removed.
 */
export function simplify(m, { sdf, error = 0.12, angle = 2.5, off = 0.05, shortest = 0.5, passes = 7, eps = 0.06, look = null, longest = null, least = null, most = 9, flats = true, weight = 2 }) {
  const scale = MeshoptSimplifier.getScale(m.pos, 3), w = weight / scale;
  const [next] = MeshoptSimplifier.simplifyWithAttributes(face(m), m.pos, 3, m.nor, 3, [w, w, w], m.lock ?? null, 0, error / scale, []);
  const s = compact({ ...m, index: next });
  const link = new Map(s.seam), back = new Map(s.seam.map(([a, b]) => [b, a])), g = [0, 0, 0];
  const turnOf = s.seam.length ? (() => { const [a, b] = s.seam[0], p = s.pos; return Math.atan2(p[3 * a + 1], p[3 * a]) - Math.atan2(p[3 * b + 1], p[3 * b]); })() : 0;
  const c = Math.cos(turnOf), n = Math.sin(turnOf), limit = 2 * Math.sin((angle * RAD) / 2), done = new Set();
  for (let pass = 0; pass < passes; pass++) {
    const cut = new Map();
    const test = (a, b) => {
      let twin = false;
      if (link.has(a) && link.has(b)) { twin = true; a = link.get(a); b = link.get(b); } else if (back.has(a) && back.has(b)) twin = true;
      const key = a < b ? a * 4194304 + b : b * 4194304 + a, hit = cut.get(key);
      if (hit !== undefined) return [hit, twin]; if (done.has(key)) return [-1, twin];
      const p = s.pos, q = s.nor; let [x, y, z] = [0, 1, 2].map((k) => (p[3 * a + k] + p[3 * b + k]) / 2), split = -1;
      const len = Math.hypot(p[3 * a] - p[3 * b], p[3 * a + 1] - p[3 * b + 1], p[3 * a + 2] - p[3 * b + 2]);
      if (len > shortest * 2) {
        const slack = (look ? look(x, y, z) : 1), reach = clamp(5 / len, 0.25, 1), A = [0, 1, 2].map((k) => p[3 * a + k]), B = [0, 1, 2].map((k) => p[3 * b + k]), nA = [0, 1, 2].map((k) => q[3 * a + k]), nB = [0, 1, 2].map((k) => q[3 * b + k]);
        const probe = (f) => {
          x = mix(A[0], B[0], f); y = mix(A[1], B[1], f); z = mix(A[2], B[2], f); const d = sdf(x, y, z);
          for (let it = 0; it < 6; it++) { const e = it ? sdf(x, y, z) : d; if (Math.abs(e) < 5e-4) break; grad(sdf, x, y, z, eps, g); const l = Math.max(g[0] ** 2 + g[1] ** 2 + g[2] ** 2, 0.2), h = clamp(e / l, -0.6, 0.6); x -= g[0] * h; y -= g[1] * h; z -= g[2] * h; }
          grad(sdf, x, y, z, eps, g); const l = Math.hypot(...g) || 1; return [d, g.map((v) => v / l)];
        };
        const apart = (n, o) => Math.hypot(n[0] - o[0], n[1] - o[1], n[2] - o[2]);
        let [d, t] = probe(0.5); const i = unit([0, 1, 2].map((k) => nA[k] + nB[k]));
        const long = longest && len > longest(x, y, z);
        if (long || Math.abs(d) > off * slack || apart(t, i) > limit * slack * reach) {
          // one half is flat and the other holds an edge: cut right where the edge starts, not at the middle
          const calm = Math.min(limit * 0.3, 0.02), toA = apart(t, nA) < calm, toB = apart(t, nB) < calm;
          if (!long && toA !== toB && apart(nA, nB) > limit * reach) {
            const flat = toA ? nA : nB; let lo = 0.5, hi = toA ? 1 : 0;
            for (let it = 0; it < 6; it++) { const f = (lo + hi) / 2; if (apart(probe(f)[1], flat) < calm) lo = f; else hi = f; }
            const margin = Math.min(0.45, (0.6 * shortest) / len); lo = clamp(lo, margin, 1 - margin); [, t] = probe(lo);
          }
          split = p.length / 3; p.push(x, y, z); q.push(...t);
          if (twin) { const v = p.length / 3; p.push(x * c - y * n, x * n + y * c, z); q.push(t[0] * c - t[1] * n, t[0] * n + t[1] * c, t[2]); link.set(v, split); back.set(split, v); }
        }
      }
      if (split < 0) done.add(key); cut.set(key, split); return [split, twin];
    };
    const at = (a, b) => { const far = link.has(a) && link.has(b), [v, twin] = test(a, b); return v < 0 ? -1 : twin && far ? back.get(v) : v; };
    const out = []; let any = false;
    const D = (a, b) => { const p = s.pos; return (p[3 * a] - p[3 * b]) ** 2 + (p[3 * a + 1] - p[3 * b + 1]) ** 2 + (p[3 * a + 2] - p[3 * b + 2]) ** 2; };
    for (let i = 0; i < s.index.length; i += 3) {
      const [a, b, d] = [s.index[i], s.index[i + 1], s.index[i + 2]], x = at(a, b), y = at(b, d), z = at(d, a), k = (x >= 0) + (y >= 0) + (z >= 0);
      if (!k) { out.push(a, b, d); continue; } any = true;
      if (k === 3) out.push(a, x, z, x, b, y, z, y, d, x, y, z);
      else if (k === 1) { if (x >= 0) out.push(a, x, d, x, b, d); else if (y >= 0) out.push(b, y, a, y, d, a); else out.push(d, z, b, z, a, b); }
      else { // two cuts: corner triangle plus the better split of the quad
        const [p, q, r, u, v] = x < 0 ? [d, a, b, z, y] : y < 0 ? [a, b, d, x, z] : [b, d, a, y, x]; // p is the corner, u on p-q, v on r-p
        out.push(p, u, v); if (D(u, r) < D(q, v)) out.push(u, q, r, u, r, v); else out.push(u, q, v, q, r, v);
      }
    }
    s.index = out; if (!any) break;
  }
  s.seam = [...link]; return flats ? crisp(compact(s), sdf, eps, least, most) : compact(s);
}
/**
 * A vertex where a flat meets a fillet has one true normal, but it would smear across a large flat triangle.
 * Where a corner normal does not follow from the surface just inside the triangle, that triangle gets its own.
 */
function crisp(s, sdf, eps, least, most) {
  const g = [0, 0, 0], own = new Map(), dup = [], p = s.pos, q = s.nor;
  const normal = (x, y, z) => { for (let it = 0; it < 4; it++) { const e = sdf(x, y, z); if (Math.abs(e) < 1e-3) break; grad(sdf, x, y, z, eps, g); const l = Math.max(g[0] ** 2 + g[1] ** 2 + g[2] ** 2, 0.2), h = clamp(e / l, -0.6, 0.6); x -= g[0] * h; y -= g[1] * h; z -= g[2] * h; } grad(sdf, x, y, z, eps, g); const l = Math.hypot(...g) || 1; return g.map((v) => v / l); };
  for (let i = 0; i < s.index.length; i += 3) {
    const ids = [s.index[i], s.index[i + 1], s.index[i + 2]], c = [0, 1, 2].map((k) => (p[3 * ids[0] + k] + p[3 * ids[1] + k] + p[3 * ids[2] + k]) / 3);
    ids.forEach((v, j) => {
      const P = [0, 1, 2].map((k) => p[3 * v + k]), at = (f) => normal(...P.map((x, k) => mix(c[k], x, f)));
      const near = at(0.72), far = at(0.44), want = unit(near.map((x, k) => x + (x - far[k]))), have = [q[3 * v], q[3 * v + 1], q[3 * v + 2]];
      const bend = Math.hypot(...near.map((x, k) => x - far[k])), miss = Math.hypot(...want.map((x, k) => x - have[k]));
      if (miss < (least ? least(...P) : 0.018) || bend > most || miss < bend * (most < 1 ? 2 : 3)) return;
      const key = v + ':' + want.map((x) => Math.round(x * 90)).join(); let d = own.get(key);
      if (d === undefined) { d = p.length / 3; p.push(...P); q.push(...want); own.set(key, d); dup.push([d, v]); }
      s.index[i + j] = d;
    });
  }
  s.dup = dup; return s;
}
/** Consistent winding (outward by the normals, in wheel coordinates). */
function face(m) {
  const out = new Uint32Array(m.index), p = m.pos, n = m.nor;
  for (let i = 0; i < out.length; i += 3) {
    const [a, b, c] = [out[i] * 3, out[i + 1] * 3, out[i + 2] * 3];
    const e = [0, 1, 2].map((k) => p[b + k] - p[a + k]), f = [0, 1, 2].map((k) => p[c + k] - p[a + k]), x = cross(e, f);
    if (x[0] * (n[a] + n[b] + n[c]) + x[1] * (n[a + 1] + n[b + 1] + n[c + 1]) + x[2] * (n[a + 2] + n[b + 2] + n[c + 2]) < 0) { out[i + 1] = m.index[i + 2]; out[i + 2] = m.index[i + 1]; }
  }
  return out;
}
function compact(m) {
  const map = new Int32Array(m.pos.length / 3).fill(-1), pos = [], nor = [];
  const index = Uint32Array.from(m.index, (v) => { if (map[v] < 0) { map[v] = pos.length / 3; pos.push(m.pos[3 * v], m.pos[3 * v + 1], m.pos[3 * v + 2]); nor.push(m.nor[3 * v], m.nor[3 * v + 1], m.nor[3 * v + 2]); } return map[v]; });
  const seam = (m.seam ?? []).filter(([a, b]) => map[a] >= 0 && map[b] >= 0).map(([a, b]) => [map[a], map[b]]);
  return { pos, nor, index: [...index], seam };
}

// ---------- building blocks that return {pos, nor, index}
export const empty = () => ({ pos: [], nor: [], index: [] });
export function append(to, from) {
  const base = to.pos.length / 3;
  for (const x of from.pos) to.pos.push(x);
  for (const x of from.nor) to.nor.push(x);
  for (const i of from.index) to.index.push(i + base);
  return to;
}
export const turned = (m, a) => { const c = Math.cos(a), s = Math.sin(a), r = (v) => { const o = new Array(v.length); for (let i = 0; i < v.length; i += 3) { o[i] = v[i] * c - v[i + 1] * s; o[i + 1] = v[i] * s + v[i + 1] * c; o[i + 2] = v[i + 2]; } return o; }; return { ...m, pos: r(m.pos), nor: r(m.nor) }; };
export const moved = (m, u, v, t) => ({ ...m, pos: m.pos.map((x, i) => x + [u, v, t][i % 3]) });
/** Closed ring from one sector. Seam vertices are shared, so there is no gap between copies. */
export function around(sector, count) {
  const out = empty(), n = sector.pos.length / 3, link = new Map(sector.seam);
  for (let c = 0; c < count; c++) append(out, turned(sector, (c * 2 * Math.PI) / count));
  out.index = out.index.map((i) => { const c = Math.floor(i / n), s = link.get(i % n); return s === undefined ? i : ((c + 1) % count) * n + s; });
  for (let c = 0; c < count; c++) for (const [d, v] of sector.dup ?? []) { const s = link.get(v), from = s === undefined ? c * n + v : ((c + 1) % count) * n + s; for (let k = 0; k < 3; k++) out.pos[3 * (c * n + d) + k] = out.pos[3 * from + k]; }
  return out;
}
/** Surface of revolution about the axis from a dense list of [r, t, nr, nt]. */
export function lathe(profile, segments, a0 = 0, a1 = 2 * Math.PI) {
  const m = empty(), n = profile.length;
  for (let j = 0; j <= segments; j++) { const a = a0 + ((a1 - a0) * j) / segments, c = Math.cos(a), s = Math.sin(a); for (const [r, t, nr, nt] of profile) { m.pos.push(r * c, r * s, t); m.nor.push(nr * c, nr * s, nt); } }
  for (let j = 0; j < segments; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; m.index.push(a, b, a + 1, b, b + 1, a + 1); }
  return m;
}
/** Profile with normals from an outline: arcs are smooth, listed corners must be filleted. side = 1 keeps the left hand normal. */
export function outlineProfile(points, side = 1) {
  const pts = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 1e-4);
  const seg = pts.slice(1).map((p, i) => unit([p[0] - pts[i][0], p[1] - pts[i][1]]));
  return pts.map((p, i) => { const a = seg[Math.max(i - 1, 0)], b = seg[Math.min(i, seg.length - 1)], d = unit([a[0] + b[0], a[1] + b[1]]); return [p[0], p[1], -d[1] * side, d[0] * side]; });
}

/** Raised lettering. shapes: [{outer, holes}] in the plane; place(x, y, h) maps to wheel coordinates. */
export function raised(shapes, place, { height = 0.7, bevel = 0.35, sink = 0.5, edge = 3, grow = 0, triangulate }) {
  const out = empty();
  const normalAt = (x, y) => { const e = 0.05, p = place(x, y, 0), a = place(x + e, y, 0), b = place(x, y + e, 0), n = unit(cross(a.map((v, i) => v - p[i]), b.map((v, i) => v - p[i]))), o = place(x, y, 1); return n[0] * (o[0] - p[0]) + n[1] * (o[1] - p[1]) + n[2] * (o[2] - p[2]) < 0 ? n.map((v) => -v) : n; };
  const dir = (x, y, dx, dy) => { const e = 0.05, a = place(x - dx * e, y - dy * e, 0), b = place(x + dx * e, y + dy * e, 0); return unit(b.map((v, i) => v - a[i])); };
  const area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  for (const shape of shapes) {
    let rings = [shape.outer, ...shape.holes].map((ring, k) => {
      let r = ring.filter((p, i) => Math.hypot(p[0] - ring[(i + 1) % ring.length][0], p[1] - ring[(i + 1) % ring.length][1]) > 0.02);
      if (area(r) > 0 === k > 0) r = r.slice().reverse();
      const dense = []; r.forEach((p, i) => { const q = r[(i + 1) % r.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / edge)); for (let j = 0; j < n; j++) dense.push([mix(p[0], q[0], j / n), mix(p[1], q[1], j / n)]); });
      return dense;
    });
    const offset = (by) => rings.map((r) => r.map((p, i) => {
      const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], d0 = unit([p[0] - a[0], p[1] - a[1]]), d1 = unit([b[0] - p[0], b[1] - p[1]]);
      const n0 = [-d0[1], d0[0]], n1 = [-d1[1], d1[0]], m = unit([n0[0] + n1[0], n0[1] + n1[1]]), L = by / Math.max(m[0] * n1[0] + m[1] * n1[1], 0.45);
      return [p[0] + m[0] * L, p[1] + m[1] * L];
    }));
    if (grow) rings = offset(-grow);
    const inset = offset(bevel);
    rings.forEach((r, k) => r.forEach((p, i) => {
      const j = (i + 1) % r.length, q = r[j], d = unit([q[0] - p[0], q[1] - p[1]]), o = [d[1], -d[0]];
      const base = out.pos.length / 3, rows = [[r, -sink, 1], [r, height - bevel, 1], [r, height - bevel, 0.7], [inset[k], height, 0.45]];
      for (const [ring, h, side] of rows) for (const v of [ring[i], ring[j]]) {
        const n = normalAt(...v), s = dir(...v, ...o); out.pos.push(...place(v[0], v[1], h)); out.nor.push(...unit(s.map((x, c) => x * side + n[c] * Math.sqrt(1 - side * side))));
      }
      for (const a of [0, 4]) { const z = base + a; out.index.push(z, z + 1, z + 2, z + 1, z + 3, z + 2); }
    }));
    let pts = inset.flat(), tri = triangulate(inset[0], inset.slice(1)).map((t) => [...t]);
    for (let pass = 0; pass < 5; pass++) {
      const mid = new Map(), next = []; let split = false;
      const half = (a, b) => { const p = pts[a], q = pts[b]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < edge * 1.9) return -1; const key = a < b ? a + '_' + b : b + '_' + a; if (!mid.has(key)) { mid.set(key, pts.length); pts.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); } split = true; return mid.get(key); };
      for (const [a, b, c] of tri) {
        const x = half(a, b), y = half(b, c), z = half(c, a), n = (x >= 0) + (y >= 0) + (z >= 0);
        if (n === 3) next.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]);
        else if (n === 0) next.push([a, b, c]);
        else { const loop = [a, x, b, y, c, z].filter((v) => v >= 0); const s = [x, y, z].find((v) => v >= 0), at = loop.indexOf(s); const l = [...loop.slice(at), ...loop.slice(0, at)]; for (let i = 1; i < l.length - 1; i++) next.push([l[0], l[i], l[i + 1]]); }
      }
      tri = next; if (!split) break;
    }
    const base = out.pos.length / 3;
    for (const p of pts) { out.pos.push(...place(p[0], p[1], height)); out.nor.push(...normalAt(...p)); }
    for (const t of tri) out.index.push(...t.map((v) => v + base));
  }
  return out;
}
