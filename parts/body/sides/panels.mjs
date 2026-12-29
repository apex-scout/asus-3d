// Front side panel and rear side panel. The left rear one carries the dish of the fuel cap.
import { curve, featured, mirrored, Mesh, panel } from '../../lib/surface.mjs';
import { edgeOf } from '../edges.mjs';
import { sillCurl } from '../shapes.mjs';
import { skin } from '../skin.mjs';
import { above, darkReturn, loft, pair, save } from './kit.mjs';
import { CAP, DISH, circle } from './fuel_cap.mjs';
import { gapBack, onNewLine } from './door-line.mjs';
import { shoulderHollow } from './shapes.mjs';

const S = featured(skin('side'), (p) => sillCurl(p) + shoulderHollow(p));
{
  const { ring } = edgeOf('wing', S), mesh = new Mesh();
  panel(mesh, S, onNewLine(ring), { cell: 4 }); darkReturn(mesh, S);
  loft(mesh, 'interior', gapBack(), () => [0.7, 0.7, 0], { closed: false });
  await pair('wing', mesh);
}
{
  const { ring, holes } = edgeOf('quarter', S, { lamp_rear: { r: 2.5, d: 18 } }), left = new Mesh(), right = new Mesh();
  // The dish is an insert of its own on the car: a hairline runs round it, seen on a photo.
  const hole = circle(CAP.insert, 120).map((p) => ({ p, r: 0.4, d: 6 }));
  panel(left, S, ring, { cell: 4, holes: [holes.lamp_rear, hole] }); darkReturn(left, S);
  const profile = curve([[CAP.insert - 0.6, -5], [CAP.insert - 0.6, -0.6], [CAP.insert - 1, -0.1], [CAP.insert - 1.7, 0]], 0.25).concat(curve(DISH, 1));
  loft(left, 'paint', profile.map(([r, h]) => circle(r, 144).map(([a, b]) => above(S, a, b, h))), () => [1, 0, 0]);
  await save('quarter_l', left);
  panel(right, S, ring, { cell: 4, holes: [holes.lamp_rear] }); darkReturn(right, S);
  await save('quarter_r', mirrored(right));
}
