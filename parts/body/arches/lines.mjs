// Lines that only the sill and its black foot share, as [length z, height y] in mm. Traced on both side scans (tape masked out)
// and on the photos.
// They replace sill_front and sill_rear of the shared network inside this parcel. sill_front followed the edge of a strip of
// masking tape: it lies 12 to 22 mm too far forward. sill_rear was drawn by hand and lies 5 to 10 mm too far forward.
import { curve, mix } from '../../lib/surface.mjs';
import { seam } from '../seams.mjs';

const bottom = seam('sill_bottom').map(([, y, z]) => [z, y]);
/** Lower edge of the black strip under the sill, carried on level over both feet. */
export const floorAt = (z) => {
  if (z >= bottom[0][0]) return bottom[0][1] - 0.004 * (z - bottom[0][0]);
  if (z <= bottom.at(-1)[0]) return bottom.at(-1)[1] + 0.004 * (bottom.at(-1)[0] - z);
  const i = bottom.findIndex((p) => p[0] <= z), [p, q] = [bottom[i - 1], bottom[i]];
  return mix(p, q, (z - p[0]) / (q[0] - p[0]))[1];
};
/** Height of the strip in side view: 16 mm in front, 9 mm behind. */
export const stripTop = (z) => floorAt(z) + 9 + (7 * (z + 640)) / 1320;
const middle = Array.from({ length: 13 }, (_, i) => 660 - i * 105).map((z) => [z, stripTop(z)]);
/** Edge between the sill and the black foot: down the front, along the strip, up at the rear. */
export const footLine = curve([
  [776, 268], [775, 252], [774, 232], [773, 205], [771, 181], [767, 160], [759, 145], [746, 135.5], [724, 130.5], [695, 129.3], ...middle,
  [-640, stripTop(-640)], [-672, 157.3], [-700, 159.8], [-718, 163.5], [-735, 171.5], [-748, 183], [-757, 198], [-763, 217], [-767, 240], [-769.5, 262], [-770.5, 282],
], 4);
/** Mouth of the duct in front of the rear wheel (the "hand" on the photos is a real opening with three black fins). */
export const MOUTH = { arc: [[-603, 242], [-613, 241.6], [-624, 238.6], [-632.5, 232.6], [-637, 223], [-636, 210], [-630.6, 198], [-622, 186], [-613, 177], [-602, 171], [-588, 168.6], [-564.6, 168.4]] };
/** The black fins in it: tip and end, height, and how far out the back of the fin lies at both, from the middle of the car. */
export const FINS = [
  { tip: [-572.5, 230], end: [-640, 228], tall: 17, back: [764.1, 790.9] },
  { tip: [-560.5, 212.5], end: [-642, 209.8], tall: 21, back: [755.6, 791.8] },
  { tip: [-561.5, 191], end: [-634, 189], tall: 19, back: [754.3, 788.0] },
];
