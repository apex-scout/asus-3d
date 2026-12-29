// The bonnet itself, and the outlines of the carbon parts let into it.
import fs from 'node:fs';
import { closed, dot, fade, featured, onSkin, panel, sub, surface, Mesh } from '../../lib/surface.mjs';
import { edgeOf } from '../edges.mjs';
import { skin } from '../skin.mjs';
import { seam } from '../seams.mjs';
import { area, clamp, rounded } from './kit.mjs';
import { VENT, VENT_IN } from './outline.mjs';

export { VENT, VENT_IN };
const K = skin('bonnet'), CALM = surface(K.frame, JSON.parse(fs.readFileSync(new URL('./refit.json', import.meta.url), 'utf8')));
const HELD = [[seam('bonnet_side', { step: 8 }), false]];
const clear = (p, most = 60) => { // distance to the side of the bonnet, in space
  let d = most;
  for (const [l, loop] of HELD) for (let i = 0; i < l.length - (loop ? 0 : 1); i++) {
    const a = l[i]; if (Math.abs(p[0] - a[0]) > d + 9 || Math.abs(p[1] - a[1]) > d + 9 || Math.abs(p[2] - a[2]) > d + 9) continue;
    const u = sub(l[(i + 1) % l.length], a), v = sub(p, a), t = clamp(dot(u, v) / dot(u, u)); d = Math.min(d, Math.hypot(...sub(v, u.map((x) => x * t))));
  }
  return d;
};
/** The calmer surface of refit.mjs, which meets every shared line. Along the side, where the wing runs on flush, the shared skin up to 10 mm from the line. */
export const S = featured(K, (p) => { const d = clear([Math.abs(p[0]), p[1], p[2]]); if (d <= 10) return 0; const ab = K.param(p), s = K.at(...ab); return dot(sub(CALM.at(...ab).p, s.p), s.n) * fade((d - 10) / 50); });
/** Point on the skin seen from above, h mm out along its normal. Works on both sides of the car. */
export const on = (x, z, h = 0) => { const s = S.at(...S.fromTop(x, z)); return s.p.map((v, k) => v + s.n[k] * h); };
export const normalAt = (x, z) => S.at(...S.fromTop(x, z)).n;
/** A closed outline given from above, on a surface, moved in by inset mm. */
export function lay(T, ring, inset = 0) {
  const path = ring.map(([x, z]) => T.at(...T.fromTop(x, z)).p);
  if (!inset) return onSkin(T, path, 0, { loop: true });
  const both = [inset, -inset].map((d) => onSkin(T, path, d, { loop: true }));
  return Math.abs(area(both[0])) < Math.abs(area(both[1])) ? both[0] : both[1];
}
export const scoopRing = () => closed(seam('scoop'), 4);

export function bonnet() {
  const { ring, holes } = edgeOf('bonnet', S, { scoop: { r: 4, d: 12 }, lamp_front: { r: 2, d: 16 } });
  // The frame of the vent lies on the paint, the hole is 6 mm smaller all round.
  for (const [name, s] of [['vent', 1], ['-vent', -1]]) holes[name] = lay(S, rounded(VENT.map(([x, z, r]) => [x * s, z, r])), 6).map((p) => ({ p, r: 0.8, d: 10 }));
  const mesh = new Mesh();
  panel(mesh, S, ring, { material: 'paint', cell: 6, holes: Object.values(holes) });
  return mesh;
}
