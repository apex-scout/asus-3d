// Geometry kernel for the bodywork: smooth spline surfaces, trimmed panels with rolled edges, GLB files.
// General version of parts/corner/body-lib.mjs. Millimetres everywhere, metres only inside the GLB.
//
// Usage, from points to a finished panel (parts/body/door_l.mjs is the full example):
//
//   import { dome, planar, fitSpline, surface, onSkin, outline, panel, Mesh, writeGlb } from '../lib/surface.mjs';
//   const frame = planar([1, 0, 0]);                          // a height field: a, b across, h outwards
//   const spline = fitSpline(points.map(frame.param), { range, ha: 40, hb: 30, la: 200, lb: 150 });
//   const S = surface(frame, spline);                         // S.at(a, b) gives { p, n }
//   const edge = outline([                                    // sides in order round the panel, each crosses the next
//     { c: onSkin(S, seamA, 1.9), r: 2, d: 14 }, ...          // a 3D line, moved 1.9 mm (half a gap) to its left
//   ]);
//   const mesh = new Mesh();
//   panel(mesh, S, edge, { material: 'paint', holes: [ring] });
//   await writeGlb('public/parts/body/door_l.glb', 'door_l', mesh);
//
// Normally you do not fit anything: take S from parts/body/skin.mjs and the lines from parts/body/seams.mjs.
//
// Frames: planar(direction), dome({ centre, out, scale, radius }) for skins that turn more than 60 degrees,
// polar({ centre, radius }) for rings round a wheel. All give { param(p) => [a, b, h], point(a, b, h) }, right handed.
// Shapes on a surface: featured(S, amount) and nudge(S, amount) move it along its normal by amount(p), a smooth function.
// Edges: r is the roll radius, d the depth of the return, f the corner rounding to the next side.
// Materials of the viewer: paint, paint_black, glass, glass_tint, carbon, black_plastic, rubber, chrome, lamp_clear, lamp_red, interior, rim.
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { Color, ShapeUtils, Vector2 } from 'three';

// ---------- Vectors ----------

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ---------- Tensor cubic B-spline, fitted as a P-spline ----------

const basis = (t) => {
  const s = 1 - t;
  return [(s * s * s) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, (t * t * t) / 6];
};
const slope = (t) => {
  const s = 1 - t;
  return [(-s * s) / 2, (3 * t * t - 4 * t) / 2, (-3 * t * t + 2 * t + 1) / 2, (t * t) / 2];
};
const locate = (v, v0, h, n) => {
  const x = (v - v0) / h;
  const i = Math.min(Math.max(Math.floor(x), 0), n - 4);
  return [i, x - i];
};

export function evalSpline(s, a, b) {
  const [i, ta] = locate(a, s.a0, s.ha, s.na);
  const [j, tb] = locate(b, s.b0, s.hb, s.nb);
  const Ba = basis(ta), Bb = basis(tb), Da = slope(ta), Db = slope(tb);
  let h = 0, ga = 0, gb = 0;
  for (let p = 0; p < 4; p++) {
    for (let q = 0; q < 4; q++) {
      const c = s.c[(i + p) * s.nb + j + q];
      h += Ba[p] * Bb[q] * c;
      ga += Da[p] * Bb[q] * c;
      gb += Ba[p] * Db[q] * c;
    }
  }
  return [h, ga / s.ha, gb / s.hb];
}

/**
 * points: [a, b, height, weight = 1]. A weight above 20 marks a point that must be met: it is never treated as an outlier.
 * mirror: the surface is made even in a, for skins that cross the centreline. range must then be symmetric in a.
 * tukey: distance in mm at which a point stops counting. start: a spline to judge outliers against in the first round.
 * Robust smoothing fit. la and lb are the shortest wavelengths (mm) the surface may show in each direction, numbers or functions of a and b:
 * anything shorter is treated as scan noise. Penalises the change of curvature, so highlights flow.
 */
export function fitSpline(points, { range, ha, hb, la, lb, stiff = 0.35, tukey = 3, rounds = 8, area = 16, mirror = false, start = null }) {
  let [a0, a1, b0, b1] = range;
  if (mirror) { const half = Math.max(1, Math.ceil(a1 / ha)) * ha; a0 = -half; a1 = half; }
  const na = Math.round(Math.ceil((a1 - a0) / ha - 1e-9)) + 3, nb = Math.ceil((b1 - b0) / hb) + 3;
  const n = na * nb, w = 3 * nb + 4;
  const s = { a0, b0, ha, hb, na, nb, c: new Float64Array(n) };
  // la(a, b) and lb(b, a) may be functions: stiff where a panel is flat, softer where it turns.
  const wave = 2 * Math.PI, along = (l, x, y) => (typeof l === 'function' ? l(x, y) : l) / wave;
  const penalty = [];
  const D = [[1], [-1, 1], [1, -2, 1], [-1, 3, -3, 1]];
  const binomial = { 2: [1, 2, 1], 3: [1, 3, 3, 1] };
  for (const order of [2, 3]) {
    for (let p = 0; p <= order; p++) {
      const q = order - p;
      penalty.push({ da: D[p], db: D[q], scale: (ka, kb) => (order === 2 ? stiff ** 4 : 1) * binomial[order][p] * ((ka / ha) ** p * (kb / hb) ** q) ** 2 * ha * hb });
    }
  }
  const base = new Float64Array(n * w);
  const put = (M, i, j, v) => {
    if (i >= j) M[i * w + (i - j)] += v;
  };
  for (const { da, db, scale: rate } of penalty) {
    for (let i = 0; i + da.length <= na; i++) {
      const a = a0 + (i - 1 + (da.length - 1) / 2) * ha;
      for (let j = 0; j + db.length <= nb; j++) {
        const b = b0 + (j - 1 + (db.length - 1) / 2) * hb, scale = rate(along(la, a, b), along(lb, b, a));
        const terms = [];
        da.forEach((x, p) => db.forEach((y, q) => terms.push([(i + p) * nb + j + q, x * y])));
        for (const [r, x] of terms) for (const [c, y] of terms) put(base, r, c, scale * x * y);
      }
    }
  }
  if (mirror) points = points.concat(points.map(([a, b, h, w = 1]) => [-a, b, h, w]));
  const weight = new Float64Array(points.length).fill(1);
  const judge = (spline, limit) => points.forEach(([a, b, h, own = 1], k) => {
    const e = Math.abs(evalSpline(spline, a, b)[0] - h) / limit;
    weight[k] = own > 20 ? 1 : e < 1 ? (1 - e * e) ** 2 : 0;
  });
  if (start) judge(start, tukey * 2);
  for (let round = 0; round < rounds; round++) {
    const M = Float64Array.from(base), rhs = new Float64Array(n);
    points.forEach(([a, b, h, own = 1], k) => {
      if (!weight[k]) return;
      const [i, ta] = locate(a, a0, ha, na), [j, tb] = locate(b, b0, hb, nb);
      const Ba = basis(ta), Bb = basis(tb), v = weight[k] * area * own;
      const terms = [];
      for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) terms.push([(i + p) * nb + j + q, Ba[p] * Bb[q]]);
      for (const [r, x] of terms) {
        rhs[r] += v * x * h;
        for (const [c, y] of terms) put(M, r, c, v * x * y);
      }
    });
    // Banded Cholesky.
    for (let i = 0; i < n; i++) {
      for (let j = Math.max(0, i - w + 1); j <= i; j++) {
        let sum = M[i * w + i - j];
        for (let k = Math.max(0, i - w + 1, j - w + 1); k < j; k++) sum -= M[i * w + i - k] * M[j * w + j - k];
        M[i * w + i - j] = i === j ? Math.sqrt(Math.max(sum, 1e-12)) : sum / M[j * w];
      }
    }
    const x = s.c;
    for (let i = 0; i < n; i++) {
      let sum = rhs[i];
      for (let k = Math.max(0, i - w + 1); k < i; k++) sum -= M[i * w + i - k] * x[k];
      x[i] = sum / M[i * w];
    }
    for (let i = n - 1; i >= 0; i--) {
      let sum = x[i];
      for (let k = i + 1; k < Math.min(n, i + w); k++) sum -= M[k * w + k - i] * x[k];
      x[i] = sum / M[i * w];
    }
    judge(s, round < 2 && !start ? tukey * 4 : tukey);
  }
  if (mirror) {
    // The knots are symmetric when the range is, so averaging each row with its mirror makes the surface exactly even.
    const c = s.c.slice();
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) s.c[i * nb + j] = (c[i * nb + j] + c[(na - 1 - i) * nb + j]) / 2;
  }
  s.c = Array.from(s.c, (v) => +v.toFixed(5));
  return s;
}

// ---------- Frames ----------

/** Flat height field along direction w. With w to the left (+X), a runs to the rear and b upwards. */
export function planar(w) {
  const W = unit(w), A = unit(cross(Math.abs(W[1]) > 0.99 ? [0, 0, -1] : [0, 1, 0], W)), B = cross(W, A);
  return { kind: 'planar', param: (p) => [dot(p, A), dot(p, B), dot(p, W)], point: (a, b, h) => add(add(add([0, 0, 0], A, a), B, b), W, h) };
}

/**
 * Heights measured outwards from a point inside the car, so one surface can turn through 200 degrees.
 * out: the middle direction. scale: stretches the ball to the rough shape of the region. radius: makes a and b about true mm.
 */
export function dome({ centre, out, scale = [1, 1, 1], radius }) {
  const W = unit(out), A = unit(cross(Math.abs(W[1]) > 0.99 ? [0, 0, -1] : [0, 1, 0], W)), B = cross(W, A);
  return {
    kind: 'dome',
    param: (p) => {
      const v = p.map((x, i) => (x - centre[i]) / scale[i]), r = Math.hypot(...v) || 1e-9, w = dot(v, W) / r, x = dot(v, A) / r, y = dot(v, B) / r;
      const s = Math.hypot(x, y), t = Math.atan2(s, w), k = s < 1e-9 ? 1 : t / s;
      return [radius * k * x, radius * k * y, r];
    },
    point: (a, b, h) => {
      const t = Math.hypot(a, b) / radius, k = t < 1e-9 ? 1 : Math.sin(t) / t, c = Math.cos(t);
      return centre.map((m, i) => m + scale[i] * h * (c * W[i] + (k / radius) * (a * A[i] + b * B[i])));
    },
  };
}

/** Rings round a wheel on the left side: a is the arc from the front over the top (angle in rad times radius), b the distance from the centre, h outwards (x). */
export function polar({ centre: [cy, cz], radius }) {
  return {
    kind: 'polar',
    param: ([x, y, z]) => {
      const dy = y - cy, dz = z - cz;
      let f = Math.atan2(dy, dz);
      if (f < -Math.PI / 2) f += 2 * Math.PI;
      return [f * radius, Math.hypot(dy, dz), x];
    },
    point: (a, b, h) => [h, cy + b * Math.sin(a / radius), cz + b * Math.cos(a / radius)],
  };
}

// ---------- Surfaces ----------

/** height: a fitted spline, or any function (a, b) => [height, slope along a, slope along b]. */
export function surface(frame, height) {
  const f = typeof height === 'function' ? height : (a, b) => evalSpline(height, a, b), e = 0.25;
  const at = (a, b) => {
    const [h, ga, gb] = f(a, b);
    const da = sub(frame.point(a + e, b, h + ga * e), frame.point(a - e, b, h - ga * e)), db = sub(frame.point(a, b + e, h + gb * e), frame.point(a, b - e, h - gb * e));
    return { p: frame.point(a, b, h), n: unit(cross(da, db)) };
  };
  return finish({ frame, at, height: f });
}
/** Adds what every surface can do to { frame, at }. */
function finish({ frame, at, ...rest }) {
  const param = (p) => frame.param(p).slice(0, 2);
  /** Foot of the perpendicular from p, as surface coordinates. */
  const foot = (p) => {
    let q = p, ab = param(p);
    for (let i = 0; i < 12; i++) {
      const s = at(...ab), d = dot(sub(p, s.p), s.n), next = sub(p, s.n.map((v) => v * d)), move = param(add(next, s.p, 0));
      if (Math.hypot(move[0] - ab[0], move[1] - ab[1]) < 1e-5) break;
      ab = move; q = next;
    }
    return ab;
  };
  return {
    ...rest, frame, at, param, foot,
    /** Distance from the surface, plus is outside. Quick: along the normal under p. */
    residual: (p) => { const s = at(...param(p)); return dot(sub(p, s.p), s.n); },
    /** Closest point of the surface to p. */
    snap: (p) => at(...foot(p)).p,
    /** Where the ray from p along dir meets the surface, as surface coordinates. */
    shoot(p, dir) {
      let q = p;
      for (let i = 0; i < 60; i++) {
        const s = at(...param(q)), k = dot(s.n, dir), step = dot(sub(s.p, q), s.n) / (Math.abs(k) < 0.12 ? 0.12 * (Math.sign(k) || 1) : k);
        q = add(q, dir, Math.max(-60, Math.min(60, step)));
        if (Math.abs(step) < 1e-6) break;
      }
      return param(q);
    },
    /** Point seen from the side at height y and length z. */
    fromSide: function (y, z, x = 700) { return this.shoot([x, y, z], [1, 0, 0]); },
    fromFront: function (x, y, z = 1800) { return this.shoot([x, y, z], [0, 0, 1]); },
    fromTop: function (x, z, y = 900) { return this.shoot([x, y, z], [0, 1, 0]); },
  };
}

/**
 * Moves a surface along its normal by amount(p), a smooth function of the point on the surface.
 * hidden: the move happens out of sight (under trim), so shading keeps the old normals.
 */
export function nudge(S, amount, { hidden = false } = {}) {
  const place = (a, b) => { const q = S.at(a, b), k = amount(q.p); return { p: k ? add(q.p, q.n, k) : q.p, n: q.n, k }; };
  const at = (a, b) => {
    const q = place(a, b), e = 0.4;
    if (hidden) return { p: q.p, n: q.n };
    const l = place(a - e, b), r = place(a + e, b), d = place(a, b - e), t = place(a, b + e);
    if (!q.k && !l.k && !r.k && !d.k && !t.k) return { p: q.p, n: q.n };
    return { p: q.p, n: unit(cross(sub(r.p, l.p), sub(t.p, d.p))), base: q.n };
  };
  return finish({ frame: S.frame, at });
}
/** A surface with named shapes on top: amount(p) in mm, plus is outwards. Same as nudge, reads better for things that show. */
export const featured = (S, amount) => nudge(S, amount);
/** The same surface moved out by a fixed distance. */
export const shifted = (S, by) => finish({ frame: S.frame, at: (a, b) => { const q = S.at(a, b); return { p: add(q.p, q.n, by), n: q.n }; } });
/** Smooth step from 0 to 1. */
export const fade = (t) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
};

// ---------- Curves, in 2D or 3D ----------

const STEP = 3.5;
const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

/** Natural cubic spline through the points, sampled about every step mm. loop closes it (the last point is not repeated). */
export function curve(points, step = STEP, loop = false) {
  const pts = loop ? [...points.slice(-4), ...points, ...points.slice(0, 5)] : points, n = pts.length, t = [0];
  for (let i = 1; i < n; i++) t.push(t[i - 1] + (gap(pts[i], pts[i - 1]) || 1e-6));
  const solve = (v) => {
    const m = Array(n).fill(0), c = Array(n).fill(0), d = Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const h0 = t[i] - t[i - 1], h1 = t[i + 1] - t[i], r = 6 * ((v[i + 1] - v[i]) / h1 - (v[i] - v[i - 1]) / h0), k = 2 * (h0 + h1) - h0 * c[i - 1];
      c[i] = h1 / k; d[i] = (r - h0 * d[i - 1]) / k;
    }
    for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
    return (x, i) => { const h = t[i + 1] - t[i], A = (t[i + 1] - x) / h, B = (x - t[i]) / h; return A * v[i] + B * v[i + 1] + (((A ** 3 - A) * m[i] + (B ** 3 - B) * m[i + 1]) * h * h) / 6; };
  };
  const f = pts[0].map((_, k) => solve(pts.map((p) => p[k])));
  const from = loop ? t[4] : 0, to = loop ? t[4 + points.length] : t[n - 1], count = Math.max(1, Math.ceil((to - from) / step)), out = [];
  for (let k = 0, i = 0; k < count + (loop ? 0 : 1); k++) {
    const x = from + ((to - from) * k) / count;
    while (i < n - 2 && x > t[i + 1]) i++;
    out.push(f.map((g) => g(x, i)));
  }
  return out;
}
export const closed = (points, step = STEP) => curve(points, step, true);

/** Straight segments through the points, sampled every step mm, corners kept. */
export function line(points, step = STEP) {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const n = Math.max(1, Math.ceil(gap(points[i], points[i - 1]) / step));
    for (let k = 1; k <= n; k++) out.push(mix(points[i - 1], points[i], k / n));
  }
  return out;
}

/** Shift a 2D curve sideways. Positive is to the left of its direction, seen from outside. */
export const offset = (c, d) =>
  c.map((p, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
  });

/** A 3D line as surface coordinates, moved shift mm to its left (seen from outside, along its direction). loop: it is closed. */
export function onSkin(S, path, shift = 0, { loop = false, extend = 0 } = {}) {
  let list = path;
  if (extend && !loop) {
    // Straight on past both ends, so it surely crosses its neighbours.
    const far = (p, q) => add(p, unit(sub(p, q)), extend), k = Math.min(4, path.length - 1);
    list = [far(path[0], path[k]), ...path, far(path.at(-1), path[path.length - 1 - k])];
  }
  const n = list.length, at = list.map((p) => { const ab = S.foot(p); return { ab, ...S.at(...ab) }; });
  if (!shift) return at.map((v) => v.ab);
  return at.map(({ p, n: N }, i) => {
    const a = at[loop ? (i + n - 1) % n : Math.max(0, i - 1)].p, b = at[loop ? (i + 1) % n : Math.min(n - 1, i + 1)].p;
    return S.foot(add(p, unit(cross(N, sub(b, a))), shift));
  });
}

/** Smooth y(x) through noisy samples: 1D version of the surface fit. */
export function smooth1d(points, length, step) {
  const s = fitSpline(points.flatMap(([x, v]) => [0, 10, 20].map((b) => [x, b, v])), {
    range: [points[0][0], points.at(-1)[0], 0, 20], ha: step, hb: 10, la: length, lb: 60, tukey: 12,
  });
  return (x) => evalSpline(s, x, 10)[0];
}

const crossing = (p, q, r, s) => {
  const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
  if (!d) return null;
  const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
  const v = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
  return t >= 0 && t <= 1 && v >= 0 && v <= 1 ? [t, v] : null;
};

/**
 * Closed outline from curves that cross their neighbours. Each side: { c, r, d, f }.
 * r is the edge roll radius, d the depth of the return, f the corner rounding towards the next side.
 * cut marks a studio section: its return is dark and stays in the plane across that axis.
 */
export function outline(sides, name = '') {
  const n = sides.length, cut = [];
  for (let i = 0; i < n; i++) {
    const A = sides[i].c, B = sides[(i + 1) % n].c;
    // Two sides meet twice: the first corner is taken near the end of the first side, the second far away from it.
    const hits = [];
    for (let j = 1; j < A.length; j++) for (let k = 1; k < B.length; k++) { const x = crossing(A[j - 1], A[j], B[k - 1], B[k]); if (x) hits.push([j - 1 + x[0], k - 1 + x[1]]); }
    let hit = hits[0] ?? null;
    if (n === 2 && hit) {
      const spot = (h, c) => mix(c[Math.floor(h[0])], c[Math.min(c.length - 1, Math.floor(h[0]) + 1)], h[0] % 1), first = i && [cut[0][1], 0];
      hit = i ? hits.reduce((m, h) => { const d = (q) => Math.hypot(...spot(q, A).map((v, t) => v - spot(first, A)[t])); return d(h) > d(m) ? h : m; }) : hits.at(-1);
    }
    if (!hit) throw new Error(name + ': side ' + i + ' does not meet side ' + ((i + 1) % n));
    cut.push(hit);
  }
  const pick = (c, t) => {
    const i = Math.min(Math.floor(t), c.length - 2);
    return mix(c[i], c[i + 1], t - i);
  };
  const paths = sides.map(({ c }, i) => {
    let from = cut[(i + n - 1) % n][1], to = cut[i][0];
    const out = [pick(c, from)];
    if (from < to) for (let k = Math.floor(from) + 1; k < to; k++) out.push(c[k]);
    else for (let k = Math.ceil(from) - 1; k > to; k--) out.push(c[k]);
    out.push(pick(c, to));
    return out;
  });
  // Round every corner: step back along both sides and join with a curve.
  const trim = (path, back) => {
    let left = back;
    const out = path.slice();
    while (out.length > 1) {
      const a = out[0], b = out[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > left) return [mix(a, b, left / l), ...out.slice(1)];
      left -= l;
      out.shift();
    }
    return out;
  };
  const corners = paths.map((p) => p.at(-1));
  const trimmed = paths.map((p, i) => {
    const start = sides[(i + n - 1) % n].f ?? 5, end = sides[i].f ?? 5;
    return trim(trim(p, start).reverse(), end).reverse();
  });
  const out = [];
  trimmed.forEach((path, i) => {
    const s = sides[i], next = sides[(i + 1) % n];
    path.forEach((p) => out.push({ p, r: s.r ?? 2, d: s.d ?? 12, cut: s.cut }));
    const a = path.at(-1), b = trimmed[(i + 1) % n][0], c = corners[i];
    const m = Math.max(4, Math.ceil((s.f ?? 5) / 1.2));
    for (let k = 1; k < m; k++) {
      const t = k / m, q = (1 - t) ** 2, w = 2 * t * (1 - t), v = t * t;
      out.push({
        p: [q * a[0] + w * c[0] + v * b[0], q * a[1] + w * c[1] + v * b[1]],
        r: (s.r ?? 2) * (1 - t) + (next.r ?? 2) * t,
        d: (s.d ?? 12) * (1 - t) + (next.d ?? 12) * t,
        cut: t < 0.5 ? s.cut : next.cut,
      });
    }
  });
  // Drop near-duplicates, then blend radius and depth over about 15 mm.
  let clean = out.filter((v, i) => {
    const q = out[(i + 1) % out.length].p;
    return Math.hypot(v.p[0] - q[0], v.p[1] - q[1]) > 0.3;
  });
  let area = 0;
  clean.forEach(({ p }, i) => {
    const q = clean[(i + 1) % clean.length].p;
    area += p[0] * q[1] - q[0] * p[1];
  });
  if (area < 0) clean = clean.reverse();
  const m = clean.length;
  return clean.map((v, i) => {
    let r = 0, d = 0;
    for (let k = -4; k <= 4; k++) {
      r += clean[(i + k + m) % m].r;
      d += clean[(i + k + m) % m].d;
    }
    return { p: v.p, r: Math.min(v.r + 2, r / 9), d: d / 9, cut: v.cut };
  });
}

export function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
export function distance(path, x, y, closed = false) {
  let best = Infinity;
  for (let i = closed ? 0 : 1; i < path.length; i++) {
    const a = path[(i + path.length - 1) % path.length], b = path[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l));
    best = Math.min(best, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y));
  }
  return best;
}

// ---------- Meshes ----------

export class Mesh {
  constructor() {
    this.parts = {};
  }
  part(material) {
    return (this.parts[material] ??= { position: [], normal: [], index: [] });
  }
  vertex(material, p, n) {
    const m = this.part(material);
    m.position.push(...p);
    m.normal.push(...n);
    return m.position.length / 3 - 1;
  }
  /** Adds a triangle, turned so it faces along its normals. Slivers with no area are dropped. */
  tri(material, a, b, c) {
    const m = this.part(material), P = (i) => m.position.slice(i * 3, i * 3 + 3), N = (i) => m.normal.slice(i * 3, i * 3 + 3);
    if (a === b || b === c || a === c) return;
    const g = cross(sub(P(b), P(a)), sub(P(c), P(a)));
    if (Math.hypot(...g) < 1e-9) return;
    if (dot(g, add(add(N(a), N(b)), N(c))) < 0) m.index.push(a, c, b);
    else m.index.push(a, b, c);
  }
  /** Rows of { p, n } joined into a skin. */
  grid(material, rows, closed = false) {
    const id = rows.map((row) => row.map(({ p, n }) => this.vertex(material, p, n)));
    for (let i = 1; i < rows.length; i++) {
      const w = rows[i].length;
      for (let j = closed ? 0 : 1; j < w; j++) {
        const k = (j + w - 1) % w;
        this.tri(material, id[i - 1][k], id[i][k], id[i][j]);
        this.tri(material, id[i - 1][k], id[i][j], id[i - 1][j]);
      }
    }
  }
  /** Same, with normals worked out from the rows. face is the side it is mostly seen from. */
  skin(material, points, { closed = false, face = [1, 0, 0] } = {}) {
    const H = points.length, W = points[0].length;
    const at = (i, j) => points[Math.max(0, Math.min(H - 1, i))][closed ? (j + W) % W : Math.max(0, Math.min(W - 1, j))];
    const normals = points.map((row, i) => row.map((_, j) => cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)))));
    const side = Math.sign(normals.flat().reduce((sum, n) => sum + dot(n, face), 0));
    this.grid(material, points.map((row, i) => row.map((p, j) => ({ p, n: unit(normals[i][j].map((v) => v * side)) }))), closed);
  }
}

const EPS = 5e-4;
const HOLE = 'hole';

function clip(poly, tri) {
  let piece = poly;
  for (let e = 0; e < 3 && piece.length; e++) piece = half(piece, tri[e], tri[(e + 1) % 3], 1);
  return piece;
}
function half(poly, a, b, sign) {
  const side = (p) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const v = (sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))) / l;
    return Math.abs(v) < 1e-6 ? 0 : v;
  };
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], sp = side(p), sq = side(q);
    if (sp >= 0) out.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) out.push(mix(p, q, sp / (sp - sq)));
  }
  return size(out) > 1e-6 ? out : [];
}
const size = (p) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) a += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
  return Math.abs(a) / 2;
};

function triangles(poly) {
  const flip = ShapeUtils.area(poly.map((p) => new Vector2(...p))) < 0;
  const ring = flip ? poly.slice().reverse() : poly;
  return ShapeUtils.triangulateShape(ring.map((p) => new Vector2(...p)), [])
    .map((t) => t.map((i) => ring[i]))
    .map((t) => {
      const a = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
      return a < 0 ? [t[0], t[2], t[1]] : t;
    })
    .filter((t) => size(t) > 1e-7);
}

/**
 * One body panel as closed sheet metal: smooth face, rolled edge, return flange and inner skin.
 * edge comes from outline(): points in surface coordinates with r (roll radius) and d (depth of the return).
 * Graphics [{ material, poly }] are cut into the face itself (poly in surface coordinates), so they never flicker.
 * clamp keeps the hidden returns on the right side of a studio cut.
 * holes are openings in the panel, given like the edge: closed lists of { p, r, d } with p on the surface.
 */
export function panel(mesh, S, edge, { material = 'paint', graphics = [], cell = 5.5, back = true, sheet = 1.4, clamp = null, holes = [] } = {}) {
  // Edge frame: direction into the material, in the tangent plane. ring is where the face ends and the roll starts.
  const frame = (list, q, side) => {
    const n = q.length, at = q.map(([a, b]) => S.at(a, b));
    let turn = 0;
    for (let i = 0; i < n; i++) turn += q[i][0] * q[(i + 1) % n][1] - q[(i + 1) % n][0] * q[i][1];
    const inward = at.map(({ n: N }, i) => {
      const t = unit(sub(at[(i + 1) % n].p, at[(i + n - 1) % n].p));
      return unit(cross(N, t).map((v) => v * Math.sign(turn) * side));
    });
    return { edge: list, inward, ring: at.map(({ p }, i) => S.foot(add(p, inward[i], list[i].r))) };
  };
  const outer = frame(edge, edge.map(({ p }) => p), 1), { ring } = outer;
  const openings = holes.map((hole) => frame(hole, hole.map((e) => e.p), -1));

  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  const a0 = Math.floor(Math.min(...xs) / cell) - 1, a1 = Math.ceil(Math.max(...xs) / cell) + 1;
  const b0 = Math.floor(Math.min(...ys) / cell) - 1, b1 = Math.ceil(Math.max(...ys) / cell) + 1;
  const W = b1 - b0, key = (i, j) => (i - a0) * W + (j - b0);
  const shapes = [...openings.map((o) => ({ material: HOLE, poly: o.ring })), ...graphics];
  const all = [ring, ...shapes.map((g) => g.poly)];
  const crossed = all.map((poly) => {
    const set = new Set();
    poly.forEach((p, i) => {
      const r = poly[(i + 1) % poly.length];
      const steps = Math.max(1, Math.ceil(Math.hypot(r[0] - p[0], r[1] - p[1]) / cell));
      for (let k = 0; k < steps; k++) {
        const s = mix(p, r, k / steps), e = mix(p, r, (k + 1) / steps);
        for (let x = Math.floor(Math.min(s[0], e[0]) / cell - 1e-6); x <= Math.floor(Math.max(s[0], e[0]) / cell + 1e-6); x++) {
          for (let y = Math.floor(Math.min(s[1], e[1]) / cell - 1e-6); y <= Math.floor(Math.max(s[1], e[1]) / cell + 1e-6); y++) set.add(x + ',' + y);
        }
      }
    });
    return set;
  });
  const tris = all.map((poly, g) => {
    const map = new Map();
    for (const t of triangles(poly)) {
      const box = [Math.min(...t.map((p) => p[0])), Math.max(...t.map((p) => p[0])), Math.min(...t.map((p) => p[1])), Math.max(...t.map((p) => p[1]))];
      for (let x = Math.floor(box[0] / cell); x <= Math.floor(box[1] / cell); x++) {
        for (let y = Math.floor(box[2] / cell); y <= Math.floor(box[3] / cell); y++) {
          const k = x + ',' + y;
          if (!crossed[g].has(k)) continue;
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(t);
        }
      }
    }
    return map;
  });

  const pieces = [];
  for (let x = a0; x < a1; x++) {
    for (let y = b0; y < b1; y++) {
      const k = x + ',' + y, cx = (x + 0.5) * cell, cy = (y + 0.5) * cell;
      const square = [[x * cell, y * cell], [(x + 1) * cell, y * cell], [(x + 1) * cell, (y + 1) * cell], [x * cell, (y + 1) * cell]];
      let open;
      if (crossed[0].has(k)) open = (tris[0].get(k) ?? []).map((t) => clip(square, t)).filter((p) => p.length);
      else open = inside(ring, cx, cy) ? [square] : [];
      for (let g = 0; g < shapes.length && open.length; g++) {
        if (!crossed[g + 1].has(k)) {
          if (inside(shapes[g].poly, cx, cy)) {
            open.forEach((poly) => pieces.push({ poly, material: shapes[g].material }));
            open = [];
          }
          continue;
        }
        for (const t of tris[g + 1].get(k) ?? []) {
          const rest = [];
          for (const poly of open) {
            const hit = clip(poly, t);
            if (!hit.length) {
              rest.push(poly);
              continue;
            }
            pieces.push({ poly: hit, material: shapes[g].material });
            let left = poly;
            for (let e = 0; e < 3 && left.length; e++) {
              const out = half(left, t[e], t[(e + 1) % 3], -1);
              if (out.length) rest.push(out);
              left = half(left, t[e], t[(e + 1) % 3], 1);
            }
          }
          open = rest;
        }
      }
      open.forEach((poly) => pieces.push({ poly, material }));
    }
  }

  // Weld, then give every edge the vertices that lie on it, so no pinholes open between pieces.
  const bins = new Map(), verts = [];
  const near = (x, y, f) => {
    for (let i = Math.floor(x - 0.01); i <= Math.floor(x + 0.01); i++) for (let j = Math.floor(y - 0.01); j <= Math.floor(y + 0.01); j++) (bins.get(i + ',' + j) ?? []).forEach(f);
  };
  const weld = (p) => {
    let id = -1;
    near(p[0], p[1], (v) => {
      if (Math.hypot(verts[v][0] - p[0], verts[v][1] - p[1]) < EPS) id = v;
    });
    if (id < 0) {
      id = verts.push(p) - 1;
      const k = Math.floor(p[0]) + ',' + Math.floor(p[1]);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(id);
    }
    return id;
  };
  const between = (p, r, skip) => {
    const l = Math.hypot(r[0] - p[0], r[1] - p[1]), found = new Map();
    const steps = Math.ceil(l * 2) + 1;
    for (let s = 0; s <= steps; s++) {
      const m = mix(p, r, s / steps);
      for (let i = Math.floor(m[0]) - 1; i <= Math.floor(m[0]) + 1; i++) {
        for (let j = Math.floor(m[1]) - 1; j <= Math.floor(m[1]) + 1; j++) {
          for (const v of bins.get(i + ',' + j) ?? []) {
            if (skip.includes(v) || found.has(v)) continue;
            const t = ((verts[v][0] - p[0]) * (r[0] - p[0]) + (verts[v][1] - p[1]) * (r[1] - p[1])) / (l * l);
            if (t <= 0 || t >= 1) continue;
            const o = mix(p, r, t);
            if (Math.hypot(o[0] - verts[v][0], o[1] - verts[v][1]) < EPS * 1.5) found.set(v, t);
          }
        }
      }
    }
    return [...found].sort((x, y) => x[1] - y[1]);
  };
  for (const piece of pieces) {
    piece.ids = piece.poly.map(weld).filter((v, i, list) => v !== list[(i + 1) % list.length]);
  }
  const regular = (piece) => piece.poly.length === 4 && size(piece.poly) > cell * cell - 1e-6;
  const cache = verts.map(() => ({}));
  const eva = verts.map(() => null);
  const vertex = (id, m) => {
    eva[id] ??= S.at(...verts[id]);
    return (cache[id][m] ??= mesh.vertex(m, eva[id].p, eva[id].n));
  };
  const busy = new Set([...crossed.flatMap((s) => [...s])]);
  for (const piece of pieces) {
    if (piece.ids.length < 3 || piece.material === HOLE) continue;
    let loop = piece.ids;
    const c = piece.poly.reduce((s, p) => [s[0] + p[0] / piece.poly.length, s[1] + p[1] / piece.poly.length], [0, 0]);
    let touch = !regular(piece);
    if (!touch) {
      const x = Math.round(c[0] / cell - 0.5), y = Math.round(c[1] / cell - 0.5);
      touch = busy.has(x + 1 + ',' + y) || busy.has(x - 1 + ',' + y) || busy.has(x + ',' + (y + 1)) || busy.has(x + ',' + (y - 1));
    }
    if (touch) {
      loop = piece.ids.flatMap((v, i) => {
        const w = piece.ids[(i + 1) % piece.ids.length];
        return [v, ...between(verts[v], verts[w], [v, w]).map(([id]) => id)];
      });
    }
    const m = piece.material;
    if (loop.length === 3) mesh.tri(m, ...loop.map((v) => vertex(v, m)));
    else if (loop.length === 4 && loop.length === piece.poly.length) {
      const v = loop.map((id) => vertex(id, m));
      mesh.tri(m, v[0], v[1], v[2]);
      mesh.tri(m, v[0], v[2], v[3]);
    } else {
      const mid = S.at(...c), centre = mesh.vertex(m, mid.p, mid.n);
      loop.forEach((v, i) => mesh.tri(m, centre, vertex(v, m), vertex(loop[(i + 1) % loop.length], m)));
    }
  }

  // Edge: quarter roll, return flange, folded lip, inner face of the sheet.
  const trimmed = ({ edge, inward, ring }) => {
    const n = ring.length, ringIds = ring.map(weld), walk = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (ringIds[i] === ringIds[j]) continue;
      walk.push({ id: ringIds[i], i, t: 0 }, ...between(verts[ringIds[i]], verts[ringIds[j]], [ringIds[i], ringIds[j]]).map(([id, t]) => ({ id, i, t })));
    }
    const ARCS = 6;
    const sections = walk.map(({ id, i, t }) => {
      const j = (i + 1) % n, { p, n: N, base: own = N } = S.at(...verts[id]);
      let base = own;
      let o = mix(inward[i], inward[j], t).map((v) => -v);
      o = unit(add(o, N, -dot(o, N)));
      const r = edge[i].r + (edge[j].r - edge[i].r) * t, d = Math.max(edge[i].d + (edge[j].d - edge[i].d) * t, r + 0.5);
      // The first row tucks under the face, so rounding can never open a hairline between the two.
      const roll = [{ p: add(add(p, o, -0.5), N, -0.01), n: N }];
      for (let k = 0; k <= ARCS; k++) {
        const f = (k / ARCS) * (Math.PI / 2), s = Math.sin(f), c = Math.cos(f);
        roll.push({ p: add(add(p, o, r * s), N, -r * (1 - c)), n: unit(add(N.map((v) => v * c), o, s)) });
      }
      // The return follows the panel itself, not a local dip in it. On a studio cut it stays in the section plane.
      const cut = edge[t < 0.5 ? i : j].cut;
      if (cut) base = cut[0] ? [0, 0, 1] : unit(add(base, cut, -dot(base, cut)));
      const end = add(add(add(p, o, r), N, -r), base, r - d), low = add(end, o, -sheet), up = add(add(p, o, r - sheet), base, -Math.min(d - 0.2, r + sheet));
      if (clamp) for (const p of [end, low, up]) p.splice(0, 3, ...clamp(p));
      const flip = o.map((v) => -v), down = N.map((v) => -v);
      // Where each row lies when the edge is rolled out flat, so graphics run on over it in a straight line.
      const flat = S.foot(p), along = S.foot(add(p, o, 1)).map((v, k) => v - flat[k]), reach = [-0.5];
      for (let k = 0; k <= ARCS; k++) reach.push((k / ARCS) * (Math.PI / 2) * r);
      reach.push(reach.at(-1) + d - r);
      const spread = reach.map((v) => add([...flat, 0], [...along, 0], v).slice(0, 2));
      return { cut, spread, roll, wall: [roll.at(-1), { p: end, n: o }], lip: [{ p: end, n: down }, { p: low, n: down }], inner: [{ p: low, n: flip }, { p: up, n: flip }] };
    });
    sections.forEach((a, k) => {
      const b = sections[(k + 1) % sections.length];
      const colour = (p) => shapes.find((s) => s.material !== HOLE && inside(s.poly, ...p))?.material ?? material;
      // Vertices are shared along the edge through a per material cache.
      const row = (s, name, mat) => (s[name + mat] ??= s[name].map(({ p, n: N }) => mesh.vertex(mat, p, N)));
      for (const name of back ? ['roll', 'wall', 'lip', 'inner'] : ['roll', 'wall']) {
        const dark = (a.cut || b.cut) && name !== 'roll', mat = dark ? 'interior' : material;
        if (shapes.length && !dark && (name === 'roll' || name === 'wall')) {
          const A = a[name], B = b[name], shift = name === 'wall' ? a.roll.length - 1 : 0;
          for (let i = 1; i < A.length; i++) {
            const at2 = (t, v) => mix(mix(a.spread[i - 1 + shift], b.spread[i - 1 + shift], t), mix(a.spread[i + shift], b.spread[i + shift], t), v);
            const found = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].map((c) => colour(at2(...c)));
            const cutsT = found.every((c) => c === found[0]) ? 1 : cell < 5 ? 24 : 8, cutsV = cutsT === 1 ? 1 : name === 'wall' ? 6 : 3;
            const at3 = (t, v) => {
              const [p0, q0, p1, q1] = [A[i - 1], B[i - 1], A[i], B[i]];
              return { p: mix(mix(p0.p, q0.p, t), mix(p1.p, q1.p, t), v), n: unit(mix(mix(p0.n, q0.n, t), mix(p1.n, q1.n, t), v)) };
            };
            for (let e = 0; e < cutsT; e++) {
              for (let f = 0; f < cutsV; f++) {
                const t0 = e / cutsT, t1 = (e + 1) / cutsT, v0 = f / cutsV, v1 = (f + 1) / cutsV;
                const m = cutsT === 1 ? found[0] : colour(at2((t0 + t1) / 2, (v0 + v1) / 2));
                const id = [[t0, v0], [t0, v1], [t1, v1], [t1, v0]].map((c) => at3(...c)).map((c) => mesh.vertex(m, c.p, c.n));
                mesh.tri(m, id[0], id[1], id[2]);
                mesh.tri(m, id[0], id[2], id[3]);
              }
            }
          }
          continue;
        }
        const x = row(a, name, mat), y = row(b, name, mat);
        for (let i = 1; i < x.length; i++) {
          mesh.tri(mat, x[i - 1], x[i], y[i]);
          mesh.tri(mat, x[i - 1], y[i], y[i - 1]);
        }
      }
    });
    return sections;
  };
  const sections = trimmed(outer);
  openings.forEach(trimmed);
  if (back) {
    // Inner skin: coarse copy of the face, one sheet thickness behind it.
    const coarse = { at: (a, b) => {
      const s = S.at(a, b);
      const p = add(s.p, s.n, -sheet);
      return { p: clamp ? clamp(p) : p, n: s.n.map((v) => -v) };
    } };
    // At most 10 mm wide: wider flat pieces cut the corner in a hollow bend and show through the face.
    const step = Math.min(cell * 4, 10), tri = triangles(ring), ids = new Map();
    const vid = (p) => {
      const k = p[0].toFixed(3) + ',' + p[1].toFixed(3);
      if (!ids.has(k)) {
        const s = coarse.at(...p);
        ids.set(k, mesh.vertex(material, s.p, s.n));
      }
      return ids.get(k);
    };
    for (let x = Math.floor(Math.min(...xs) / step); x * step < Math.max(...xs); x++) {
      for (let y = Math.floor(Math.min(...ys) / step); y * step < Math.max(...ys); y++) {
        const square = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map((p) => [p[0] * step, p[1] * step]);
        const corners = square.every((p) => inside(ring, ...p));
        const mids = !ring.some((p) => p[0] > square[0][0] && p[0] < square[2][0] && p[1] > square[0][1] && p[1] < square[2][1]);
        const list = corners && mids ? [square] : tri.map((t) => clip(square, t)).filter((p) => p.length);
        // The inner skin stops short of an opening, where the return hides it.
        if (openings.some((o) => square.some((p) => inside(o.ring, ...p)))) continue;
        for (const poly of list) for (let i = 2; i < poly.length; i++) mesh.tri(material, vid(poly[0]), vid(poly[i - 1]), vid(poly[i]));
      }
    }
  }
  return { ring, sections };
}

// ---------- GLB ----------

/** Colour, metallic, roughness, opacity. The viewer owns the real settings, these are for other programs. */
const LOOK = {
  paint: ['#ece8dc', 0, 0.6], paint_black: ['#08090a', 0, 0.6], black_plastic: ['#2b2c2f', 0, 0.62], interior: ['#1f2022', 0, 0.85], rubber: ['#262627', 0, 0.88],
  chrome: ['#e4e6e8', 1, 0.06], rim: ['#74787d', 0.85, 0.38], carbon: ['#121314', 0, 0.45], glass: ['#0b1210', 0, 0.02, 0.42], glass_tint: ['#050607', 0, 0.02, 0.86],
  lamp_clear: ['#dfe6ea', 0, 0.02, 0.3], lamp_red: ['#8e0c10', 0, 0.25], red: ['#d0101c', 0, 0.5], black: ['#0b0c0e', 0, 0.5],
};
/** Mirror image for the other side of the car. */
export function mirrored(mesh) {
  const out = new Mesh();
  for (const [key, { position, normal, index }] of Object.entries(mesh.parts)) {
    const flip = (list) => list.map((v, i) => (i % 3 ? v : -v)), turned = [];
    for (let i = 0; i < index.length; i += 3) turned.push(index[i], index[i + 2], index[i + 1]);
    out.parts[key] = { position: flip(position), normal: flip(normal), index: turned };
  }
  return out;
}
/** Writes one part. looks adds or replaces materials: { name: [hex, metallic, roughness, opacity] }. */
export async function writeGlb(file, name, mesh, looks = {}) {
  const doc = new Document(), buffer = doc.createBuffer(), target = doc.createMesh(name), known = { ...LOOK, ...looks };
  let triangles = 0;
  for (const [key, { position, normal, index }] of Object.entries(mesh.parts)) {
    if (!index.length) continue;
    if (!known[key]) throw new Error(name + ': no look for material ' + key);
    if (position.some((v) => !Number.isFinite(v)) || normal.some((v) => !Number.isFinite(v))) throw new Error(name + ' ' + key + ': bad number');
    if (position.some((v) => Math.abs(v) > 4000)) throw new Error(name + ' ' + key + ': a point lies metres outside the car, an edge ran off its surface');
    const [hex, metal, rough, alpha = 1] = known[key], c = new Color(hex), material = doc.createMaterial(key).setMetallicFactor(metal).setRoughnessFactor(rough).setBaseColorFactor([c.r, c.g, c.b, alpha]);
    if (alpha < 1) material.setAlphaMode('BLEND');
    const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    target.addPrimitive(doc.createPrimitive().setMaterial(material)
      .setAttribute('POSITION', accessor('VEC3', Float32Array.from(position, (v) => v / 1000)))
      .setAttribute('NORMAL', accessor('VEC3', Float32Array.from(normal))).setIndices(accessor('SCALAR', Uint32Array.from(index))));
    triangles += index.length / 3;
  }
  doc.createScene(name).addChild(doc.createNode(name).setMesh(target));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await new NodeIO().write(file, doc);
  return triangles;
}
