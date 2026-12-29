// Builds arches, sills, liners and the gap channels: node parts/body/arches/build.mjs [arch] [sill] [liner] [gaps]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mirrored, Mesh, sub, unit, writeGlb } from '../../lib/surface.mjs';
import { corner } from '../../wheels/frame.mjs';
import { path as path3 } from '../../wheels/parts.mjs';
import { buildArch } from './arch.mjs';
import { buildGaps, LOOKS as GAP } from './gaps.mjs';
import { buildBracket, buildLiner, buildSockets } from './liner.mjs';
import { buildFoot, buildSill } from './sill.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), out = path.join(root, 'public/parts/body'), wanted = process.argv.slice(2), want = (k) => !wanted.length || wanted.includes(k);
const LOOKS = { liner_felt: ['#232324', 0, 0.95], steel: ['#8d9094', 0.9, 0.4], ...GAP };
async function pair(name, build) {
  const mesh = new Mesh(); await build(mesh);
  console.log(name.padEnd(12), await writeGlb(path.join(out, name + '_l.glb'), name + '_l', mesh, LOOKS), 'triangles');
  await writeGlb(path.join(out, name + '_r.glb'), name + '_r', mirrored(mesh), LOOKS);
}
/** The liner ends of the two cooling hoses, from the numbers in parts/wheels/running_gear.mjs: radius, end and the next two points (wheel frame). */
const C = corner('fl'), HOSES = [[35, [338, -22, -172], [292, 0, -246], [228, 24, -268]], [33, [338, -98, -192], [292, -92, -262], [230, -72, -290]]].map(([r, ...points]) => { const [a, b] = points.map(C.point); return { at: a, dir: unit(sub(a, b)), r, line: path3(points.map(C.point), 24).slice(0, 25) }; });
if (want('arch')) for (const end of ['front', 'rear']) await pair('arch_' + end, (m) => buildArch(m, end));
if (want('sill')) { await pair('sill', buildSill); await pair('sill_foot', buildFoot); }
if (want('liner')) {
  await pair('liner_front', (m) => { buildLiner(m, 'front'); buildSockets(m, HOSES); buildBracket(m, C.hub); });
  await pair('liner_rear', (m) => buildLiner(m, 'rear'));
}
if (want('gaps')) { const m = new Mesh(); buildGaps(m); console.log('gap_liner'.padEnd(12), await writeGlb(path.join(out, 'gap_liner.glb'), 'gap_liner', m, LOOKS), 'triangles'); }
