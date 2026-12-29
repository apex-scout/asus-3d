// The arches belong to the body, not to the wheels. Their skins, lines and liners were drawn round these two points, which were also the
// wheel centres until 24 December. The wheels have moved down since, the body has not, so the charts keep their own height.
// frames.mjs still takes the height from HUBS. Without this file the arches would sink with the wheels, away from the panels next to them.
import { polar } from '../../lib/surface.mjs';
import { HUBS } from '../../lib/truth.mjs';
import { FRAMES } from '../frames.mjs';

/** Middle of the arch charts, [height, length] in mm. */
export const CHART = { front: [305, HUBS.fl[2] * 1000], rear: [305, HUBS.rl[2] * 1000] };
// skin() reads the frame at its first call, so this is in time for every panel built here.
FRAMES.archFront = polar({ centre: CHART.front, radius: 370 });
FRAMES.archRear = polar({ centre: CHART.rear, radius: 370 });
