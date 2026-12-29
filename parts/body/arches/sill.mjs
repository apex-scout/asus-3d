// Sill with the duct in front of the rear wheel, and the black foot at both ends with the strip that joins them.
import fs from 'node:fs';
import { add, curve, evalSpline, fade, featured, line, mix, offset, onSkin, outline, panel, planar, surface } from '../../lib/surface.mjs';
import { seam } from '../seams.mjs';
import { darkReturn } from '../sides/kit.mjs';
import { skin } from '../skin.mjs';
import { archSkin } from './arch.mjs';
import { FINS, floorAt, footLine, MOUTH } from './lines.mjs';
import { joined } from './scoop.mjs';

const fits = JSON.parse(fs.readFileSync(new URL('./fits.json', import.meta.url), 'utf8')), side = skin('side');
export const sillSkin = surface(planar([1, 0, 0]), joined(fits.sill, fits.pod));
/** The hollow alone, as it runs on under the pod. */
const dish = (y, z) => evalSpline(fits.sill, -z, y)[0];
export const footSkin = surface(planar([1, 0, 0]), fits.foot);
/** Point of the sill at height y and length z, moved out by d. */
const on = (y, z, d = 0) => { const s = sillSkin.at(...sillSkin.fromSide(y, z)); return add(s.p, s.n, d); };
const flat = (path) => path.map(([z, y]) => [-z, y]);

/** The return along the top edge stays white: the gap under the doors is pale inside on the photos, and the return is what one looks at from above. */
function paleTop(mesh) {
  const line = seam('sill_top', { step: 10 }), { position: P, normal: N, index } = mesh.part('interior'), keep = [], back = new Map(), get = (list, i) => list.slice(i * 3, i * 3 + 3);
  const near = P.length / 3, high = Array.from({ length: near }, (_, i) => { const [, y, z] = get(P, i), l = line.reduce((m, p) => (Math.abs(p[2] - z) < Math.abs(m[2] - z) ? p : m)); return y > l[1] - 12 && N[i * 3 + 1] > 0.5; });
  const to = (i) => { if (!back.has(i)) back.set(i, mesh.vertex('paint', get(P, i), get(N, i))); return back.get(i); };
  for (let t = 0; t < index.length; t += 3) { const v = [index[t], index[t + 1], index[t + 2]]; if (v.every((i) => high[i])) mesh.part('paint').index.push(...v.map(to)); else keep.push(...v); }
  mesh.part('interior').index = keep;
}

export function buildSill(mesh) {
  // The top edge: the shared line, just under half a gap below, because its edge is round, laid from the skin of the doors onto the sill.
  const top = onSkin(side, seam('sill_top'), -1.4).map((ab) => { const s = side.at(...ab); return sillSkin.shoot(s.p, s.n); });
  const far = (p, q) => mix(p, q, -40 / (Math.hypot(p[0] - q[0], p[1] - q[1]) || 1)); top.unshift(far(top[0], top[4])); top.push(far(top.at(-1), top.at(-5)));
  const low = onSkin(sillSkin, footLine.map(([z, y]) => on(y, z)), 0.9);
  const ring = outline([{ c: top, r: 2, d: 14, f: 2 }, { c: low, r: 1.2, d: 9, f: 2 }], 'sill');
  // The mouth: a sharp hairline in front, a full round lip behind.
  const arc = curve(MOUTH.arc, 3), hair = line([arc.at(-1), arc[0]], 3).slice(1, -1), hole = [...arc.map((p, i) => ({ p, k: Math.min(1, Math.min(i, arc.length - 1 - i) / 9) })), ...hair.map((p) => ({ p, k: 0 }))]
    .map(({ p, k }) => ({ p: sillSkin.param(on(p[1], p[0])), r: 0.5 + 3.5 * k, d: 3 + 23 * k }));
  panel(mesh, sillSkin, ring, { material: 'paint', cell: 2.5, sheet: 1.8, holes: [hole] }); darkReturn(mesh, sillSkin); paleTop(mesh);

  // Floor of the duct: starts flush at the hairline, goes on as the hollow of the sill and dives in under the lip.
  const hairAt = (y) => { const t = (y - 168.4) / (242 - 168.4); return -564.6 + t * (-603 + 564.6); }, END = -690, rows = [];
  const depth = (s) => 0.4 + 50 * Math.max(0, s) ** 1.8;
  /** How far the round edge of the scoop has already lifted the sill off the hollow at the hairline. The floor starts there and lets go of it once, without a wave. */
  const rim = (y) => { const z = hairAt(y) - 0.4; return Math.max(0, on(y, z)[0] - dish(y, z)); };
  for (let i = 0; i <= 30; i++) {
    const row = [], t = i / 30;
    for (let j = 0; j <= 26; j++) {
      const q = j / 13 - 1, y = 205.2 + q * (38.4 + 9 * fade(t * 4)), z = hairAt(y) - 0.4 + (END - hairAt(y)) * t;
      const edge = 1 - Math.abs(q) ** 6 * 0.55 * fade(t * 3), low = Math.min(on(y, z)[0], dish(y, z)), lip = rim(y) * (1 - fade(t * 2.5)); row.push([low + lip - depth(t) * edge - 1.7 * fade(t * 14) * q ** 16, y, z]);
    }
    rows.push(row);
  }
  mesh.skin('paint', rows.slice(0, 17), { face: [1, 0, 0] }); mesh.skin('interior', rows.slice(16), { face: [1, 0, 0] });
  // Dark walls round the back of it, up to the inside of the sheet.
  const wall = (path) => mesh.skin('interior', path.map((p) => { const s = on(p[1], p[2], -1.8); return Array.from({ length: 5 }, (_, k) => mix(p, s, k / 4)); }), { face: [0, 0, 1] });
  wall(rows.at(-1));
  for (const j of [0, 26]) mesh.skin('interior', rows.slice(1).map((r) => { const p = r[j], s = on(p[1], p[2], -1.8); return Array.from({ length: 4 }, (_, k) => mix(p, s, k / 3)); }), { face: [0, j ? -1 : 1, 0] });

  // Three black fins that grow out of the floor and end inside the mouth.
  for (const { tip, end, tall, back } of FINS) {
    const N = 34, M = 18, body = [];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) ** 1.9, z = tip[0] + (end[0] - 8 - tip[0]) * t, y0 = tip[1] + (end[1] - tip[1]) * t, w = (1 - Math.max(0, 1 - t / 0.3 - 0.0005) ** 2) ** 0.36, h = (tall / 2) * (0.6 + 0.4 * fade(0.2 + t)) * w, row = [];
      // The back of the fin runs straight from the tip to the end, with a slight belly. It does not follow the hollow of the sill.
      const s = Math.max(0, Math.min(1, (hairAt(y0) - z) / (hairAt(y0) - END))), root = -depth(s) - 5, crown = back[0] + (back[1] - back[0]) * t + 2.5 * Math.sin(Math.PI * t);
      for (let k = 0; k <= M; k++) {
        const f = (k / M) * Math.PI, c = Math.cos(f), v = Math.sin(f), y = y0 + h * Math.sign(c) * Math.abs(c) ** 0.85 + 0.14 * h * v;
        // Every point stands on the floor of the duct at its own height. A ridge above the middle: broad face up, steeper face below, as on the photo.
        const low = dish(y, z) + root; row.push([low + (Math.max(crown, low + 5.5) - low) * v ** 0.7, y, z]);
      }
      body.push(row);
    }
    mesh.skin('black_plastic', body, { face: [1, 0, 0] });
  }
}

/** The arch trim stands 2 to 4 mm further out than the scanned foot at the front joint. The top 45 mm of the foot come out to meet it. */
function meeting() {
  const A = archSkin('front'), line = seam('arch_front_foot').map(([x, y, z]) => ({ y, z, d: A.at(...A.shoot([x + 30, y, z], [1, 0, 0])).p[0] - 0.6 - footSkin.at(...footSkin.fromSide(y, z)).p[0] }));
  return ([, y, z]) => { if (z < 700) return 0; const q = line.reduce((m, v) => (Math.abs(v.z - z) < Math.abs(m.z - z) ? v : m)); return q.d * fade(1 - (q.y - y) / 45); };
}
export function buildFoot(mesh) {
  const S = featured(footSkin, meeting()), side2 = (name) => seam(name).map((p) => S.param(p)), far = (c, n = 30) => { const e = (p, q) => mix(p, q, -n / (Math.hypot(p[0] - q[0], p[1] - q[1]) || 1)); return [e(c[0], c[3]), ...c, e(c.at(-1), c.at(-4))]; };
  const lipF = seam('arch_front_lip').filter(([, y, z]) => z < 1000 && y < 330).map(([, y, z]) => [-z, y]), lipR = seam('arch_rear_lip').filter(([, y, z]) => z > -1000 && y < 340).map(([, y, z]) => [-z, y]);
  const footF = side2('arch_front_foot'), footR = side2('arch_rear_foot'), low = []; for (let z = 930; z > -940; z -= 5) low.push([-z, floorAt(z)]);
  // offset(): plus is to the left of the direction, seen from outside.
  const below = (c) => (offset(c, 1.2)[5][1] < c[5][1] ? offset(c, 1.2) : offset(c, -1.2)), joint = flat(footLine), dark = offset(joint, offset(joint, 0.9)[200][1] < joint[200][1] ? 0.9 : -0.9);
  const ring = outline([
    { c: dark, r: 1.4, d: 9, f: 1.5 }, { c: far(below(footR)), r: 1.8, d: 13, f: 4 }, { c: far(lipR), r: 4.5, d: 28, f: 8 }, { c: low, r: 3, d: 16, f: 8 }, { c: far(lipF), r: 4.5, d: 28, f: 4 }, { c: far(below(footF)), r: 1.8, d: 13, f: 1.5 },
  ], 'sill foot');
  panel(mesh, S, ring, { material: 'black_plastic', cell: 4, sheet: 2.5 });
  // Ledge behind the joint with the arch trim, in the same black.
  for (const c of [footF, footR]) mesh.skin('black_plastic', c.filter((_, i) => i % 2 === 0).map(([a, b]) => [-9, 0, 9].map((dy) => { const s = S.at(a, b + Math.min(dy, 2)); return add(add(s.p, [0, 1, 0], dy - Math.min(dy, 2)), [1, 0, 0], -8); })), { face: [1, 0, 0] });
}
