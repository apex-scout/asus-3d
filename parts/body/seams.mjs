// The shared line network: every panel gap, opening and edge as a smooth 3D curve on the skin. Millimetres, left half.
//
//   import { seam, info, between, ring } from './seams.mjs';
//   seam('door_front')                      points every 3.5 mm along the line
//   seam('grille_lower')                    a loop, first point not repeated
//   seam('bonnet_front', { whole: true })   both halves in one line, same direction as the left half
//   info('door_front')                      { kind, gap, left, right, skin, loop, mirror, traced }
//   between('door')                         names of all lines that touch the door
//
// left and right: the parts on either side, seen from outside, looking along the points. A panel edge lies half a gap
// from the line: onSkin(S, seam(name), +gap / 2) for the part on the left, -gap / 2 for the part on the right.
import fs from 'node:fs';
import { curve } from '../lib/surface.mjs';

const { lines } = JSON.parse(fs.readFileSync(new URL('./seams.json', import.meta.url), 'utf8'));
export const SEAMS = Object.keys(lines);
const find = (name) => { if (!lines[name]) throw new Error('No line ' + name + '. Known: ' + SEAMS.join(', ')); return lines[name]; };
export const info = (name) => { const { points, ...rest } = find(name); return { ...rest, knots: points.length }; };
/** from, to: cut the line, as fractions of its length. reverse: other way round. */
export function seam(name, { step = 3.5, whole = false, from = 0, to = 1, reverse = false } = {}) {
  const { points, loop, mirror } = find(name);
  let knots = points;
  if (whole && mirror && !loop) {
    const far = (list) => list.map(([x, y, z]) => [-x, y, z]).reverse();
    knots = Math.abs(points[0][0]) < 1e-6 ? [...far(points.slice(1)), ...points] : [...points, ...far(points.slice(0, -1))];
  }
  let path = curve(knots, step, !!loop);
  if (from > 0 || to < 1) path = path.slice(Math.floor(from * (path.length - 1)), Math.ceil(to * (path.length - 1)) + 1);
  return reverse ? path.reverse() : path;
}
/** The same line on the right side of the car. Left and right parts swap when it is walked in the same order. */
export const other = (path) => path.map(([x, y, z]) => [-x, y, z]);
/** The part names of a line, as lists. */
export const parts = (name) => { const l = find(name), split = (s) => s.split(',').map((v) => v.trim()); return { left: split(l.left), right: split(l.right) }; };
/** Lines that touch a part, with the side the part is on and the way to move its edge: + is to the left. */
export const between = (part) => SEAMS.flatMap((name) => { const p = parts(name); return [...(p.left.includes(part) ? [{ name, side: 'left', shift: find(name).gap / 2 }] : []), ...(p.right.includes(part) ? [{ name, side: 'right', shift: -find(name).gap / 2 }] : [])]; });
