// node parts/seats/build.mjs [seat] [maps] [harness]  maps writes parts/seats/textures/ for grain and tint, the others write seat_l/r.glb and harness_l/r.glb to public/parts/car/ (l is the driver, car left)
import { fileURLToPath } from 'node:url';
import { Model, save, tableMaps } from './kit.mjs';
import { SEATS, buildSeat } from './seat.mjs';
const want = process.argv.slice(2), all = !want.length, OUT = fileURLToPath(new URL('../../public/parts/car/', import.meta.url));
if (all || want.includes('seat')) for (const [k, x] of Object.entries(SEATS)) { const m = new Model(); buildSeat(m, k); await save(OUT + 'seat_' + k + '.glb', m, x); }
if (all || want.includes('maps')) await tableMaps(fileURLToPath(new URL('./textures/', import.meta.url)));
if (all || want.includes('harness')) { const { buildHarness } = await import('./harness.mjs'); for (const [k, x] of Object.entries(SEATS)) { const m = new Model(); buildHarness(m, k); await save(OUT + 'harness_' + k + '.glb', m, x); } }
