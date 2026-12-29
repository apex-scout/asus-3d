// The master skins: one smooth surface per region of the body, fitted to the scan by skin-fit.mjs.
//
//   import { skin, SKIN_OF } from './skin.mjs';
//   const S = skin('side');            // front side panel, door and rear side panel: one surface
//   S.at(a, b)  S.residual(p)  S.snap(p)  S.foot(p)  S.fromSide(y, z)      see ../lib/surface.mjs
//
// Left half of the car, plus the whole width for the regions that cross the centreline. The right side is mirrored(mesh).
// Two panels in one skin meet perfectly by themselves. Where two skins meet flush (bonnet to front side panel, boot lid
// to rear side panel) both were fitted through the same strip 20 mm either side of the line.
// rearBumper is the face alone and the chart of its lines. bumperRear is that face plus the shelf under the boot lid: build on this one.
import fs from 'node:fs';
import { surface } from '../lib/surface.mjs';
import { FRAMES } from './frames.mjs';

const stored = JSON.parse(fs.readFileSync(new URL('./skins.json', import.meta.url), 'utf8')), made = {};
export const SKIN_NAMES = Object.keys(stored);
export function skin(name) {
  if (!stored[name]) throw new Error('No skin ' + name + '. Known: ' + SKIN_NAMES.join(', '));
  return (made[name] ??= surface(FRAMES[stored[name].frame ?? name], stored[name].spline));
}
/** Numbers of the fit: points, median and 90 percent distance in mm. */
export const fitOf = (name) => stored[name].fit;
/** Which skin a panel lies on. */
export const SKIN_OF = {
  wing: 'side', door: 'side', quarter: 'side', bonnet: 'bonnet', bumper_front: 'front', boot_lid: 'rear', bumper_rear: 'bumperRear', scuttle: 'side',
  sill: 'sill', arch_front: 'archFront', arch_rear: 'archRear', roof: 'roof', sunroof_front: 'roof', sunroof_rear: 'roof',
  windscreen: 'windscreen', rear_window: 'rearWindow', door_glass: 'glass', quarter_glass: 'glass', pillar_a: 'glass', pillar_c: 'glass',
};
