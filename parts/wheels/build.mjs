// node parts/wheels/build.mjs [wheel] [tyre] [brake] [nuts] [cap] [hub] [strut] [--corner fl,fr,rl,rr] [--out FOLDER]
// Writes {part}_{corner}.glb to public/parts/car/, already in place on the car. No names means every part, no --corner means all four.
import fs from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMaterialsClearcoat } from '@gltf-transform/extensions';
import { CAP, corner, CORNERS, ROLL, spin, swapSide, WEAR, WEEK } from './frame.mjs';

const HERE = fileURLToPath(new URL('./', import.meta.url)), args = process.argv.slice(2), option = (name, normal) => { const i = args.indexOf('--' + name); return i < 0 ? normal : args.splice(i, 2)[1]; };
const OUT = resolve(option('out', fileURLToPath(new URL('../../public/parts/car/', import.meta.url)))) + '/', where = option('corner', CORNERS.join()).split(','), PARTS = ['wheel', 'tyre', 'brake', 'nuts', 'cap', 'hub', 'strut'];
if (where.some((c) => !CORNERS.includes(c)) || args.some((a) => !PARTS.includes(a))) throw new Error('unknown option, see the top of this file');
const want = (p) => !args.length || args.includes(p);
fs.mkdirSync(OUT, { recursive: true });

/** Plain looks for viewers that do not know the names. */
const LOOK = {
  // a fourth number is clearcoat, a fifth its roughness
  rim: [[0.186, 0.188, 0.193], 1, 0.27, 1, 0.16], rim_inner: [[0.03, 0.026, 0.023], 0.5, 0.46], grime: [[0.009, 0.007, 0.006], 0, 0.9], zinc: [[0.3, 0.32, 0.34], 0.9, 0.42], hose_black: [[0.016, 0.015, 0.015], 0, 0.6], rubber: [[0.02, 0.02, 0.02], 0, 0.88],
  // The viewer takes these three from the file: they are not in its table under 'rubber', which is meant for seals. The sidewall gets its colour from PICTURE.
  rubber_tread: [[0.0123, 0.0123, 0.013], 0, 0.8], rubber_sidewall: [[1, 1, 1], 0, 0.5], rubber_letters: [[0.0395, 0.041, 0.0437], 0, 0.4],
  black_plastic: [[0.024, 0.025, 0.028], 0, 0.55], paint_black: [[0.012, 0.012, 0.013], 0, 0.4, 1, 0.04], carbon: [[0.018, 0.018, 0.02], 0, 0.4, 1, 0.04],
  disc: [[0.5, 0.49, 0.47], 1, 0.24], caliper: [[0.42, 0.006, 0.01], 0, 0.4, 0.8, 0.08], decal_silver: [[0.72, 0.7, 0.67], 0.6, 0.4], interior: [[0.013, 0.014, 0.016], 0, 0.85], brass: [[0.72, 0.47, 0.17], 1, 0.3],
  stud: [[0.09, 0.085, 0.08], 0.9, 0.42], steel: [[0.5, 0.5, 0.49], 1, 0.32], bobbin: [[0.66, 0.61, 0.53], 1, 0.36], copper: [[0.4, 0.13, 0.05], 0.55, 0.6], rust: [[0.05, 0.022, 0.014], 0.2, 0.85], hat: [[0.03, 0.028, 0.027], 0.3, 0.6],
  pad_blue: [[0.012, 0.075, 0.38], 0, 0.5], spring_yellow: [[0.72, 0.5, 0.012], 0, 0.36], collar_purple: [[0.13, 0.025, 0.2], 0.6, 0.38], cast: [[0.055, 0.054, 0.052], 0.35, 0.7], alloy: [[0.36, 0.35, 0.33], 0.9, 0.48], mark_yellow: [[0.75, 0.62, 0.14], 0, 0.7], mark_red: [[0.5, 0.05, 0.05], 0, 0.7],
};
const PICTURE = { rubber_sidewall: 'textures/tyre_sidewall_color.png' };
/** parts: [material, mesh, name]. to turns a point and a direction into car millimetres. */
async function save(file, parts, to) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(file), materials = new Map(), names = new Set(); let total = 0;
  for (const [material, mesh, tail] of parts) {
    const n = mesh.pos.length / 3, pos = new Float32Array(3 * n), nor = new Float32Array(3 * n), index = mesh.index, name = tail ? file + '_' + tail : file; if (names.has(name)) throw new Error('two parts called ' + name); names.add(name);
    for (let i = 0; i < n; i++) { const p = to.point(mesh.pos.slice(3 * i, 3 * i + 3)), q = to.dir(mesh.nor.slice(3 * i, 3 * i + 3)), l = Math.hypot(...q) || 1; for (let k = 0; k < 3; k++) { pos[3 * i + k] = p[k] / 1000; nor[3 * i + k] = q[k] / l; } }
    if (!(pos.every(Number.isFinite) && nor.every(Number.isFinite))) throw new Error('bad numbers in ' + name);
    const kept = [];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [3 * index[i], 3 * index[i + 1], 3 * index[i + 2]], e = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), f = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]), x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      if (Math.hypot(...x) < 1e-13) continue;
      const s = x.reduce((sum, v, k) => sum + v * (nor[a + k] + nor[b + k] + nor[c + k]), 0); kept.push(index[i], ...(s < 0 ? [index[i + 2], index[i + 1]] : [index[i + 1], index[i + 2]]));
    }
    if (!materials.has(material)) { const [color, metal, rough, coat, coatRough] = LOOK[material], made = doc.createMaterial(material).setBaseColorFactor([...color, 1]).setMetallicFactor(metal).setRoughnessFactor(rough); if (coat) made.setExtension('KHR_materials_clearcoat', doc.createExtension(KHRMaterialsClearcoat).createClearcoat().setClearcoatFactor(coat).setClearcoatRoughnessFactor(coatRough)); if (PICTURE[material]) made.setBaseColorTexture(doc.createTexture(material).setMimeType('image/png').setImage(fs.readFileSync(HERE + PICTURE[material]))); materials.set(material, made); }
    // the disc carries its own flat map, u and v across 340 mm, so its wear picture fits on every corner
    const uv = material === 'disc' ? Float32Array.from({ length: 2 * n }, (_, i) => 0.5 + mesh.pos[3 * (i >> 1) + (i & 1)] / 340) : mesh.uv ? Float32Array.from(mesh.uv) : null;
    const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const primitive = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', pos)).setAttribute('NORMAL', acc('VEC3', nor)).setIndices(acc('SCALAR', n < 65536 ? new Uint16Array(kept) : new Uint32Array(kept))).setMaterial(materials.get(material)); if (uv) primitive.setAttribute('TEXCOORD_0', acc('VEC2', uv));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
    total += kept.length / 3;
  }
  await new NodeIO().registerExtensions([KHRMaterialsClearcoat]).write(OUT + file + '.glb', doc); console.log(file.padEnd(10), String(Math.round(total)).padStart(7), 'triangles ', (fs.statSync(OUT + file + '.glb').size / 1e6).toFixed(1), 'MB'); sum += total;
}
let sum = 0; const made = {}, once = async (key, make) => (made[key] ??= await make());
const mapAll = (list, f) => list.map(([m, g, n]) => [m, f(g), n]);
for (const name of where) {
  const c = corner(name), right = c.side < 0, [roll, tyreRoll] = ROLL[name];
  // turned: the same part goes on the other side by half a turn. Mirrored: left and right are a pair.
  const turned = (list, deg) => mapAll(list, (g) => (right ? swapSide(spin(g, deg)) : spin(g, deg)));
  if (want('wheel')) await save('wheel_' + name, turned(await once('wheel', async () => (await import('./rim.mjs')).buildRim()), roll), c);
  if (want('nuts')) await save('nuts_' + name, turned(await once('nuts', async () => (await import('./rim.mjs')).buildNuts()), roll), c);
  if (want('cap')) await save('cap_' + name, turned(await once('cap', async () => (await import('./rim.mjs')).buildCap()), CAP[name]), c);
  if (want('tyre')) await save('tyre_' + name, (await import('./tyre.mjs')).buildTyre(c, { wear: WEAR[name], turn: tyreRoll, week: WEEK[name[0]] }), c);
  if (want('brake')) { const b = c.front ? (await import('./brake_front.mjs')).buildFrontBrake({ right }) : (await import('./brake_rear.mjs')).buildRearBrake({ right }); await save('brake_' + name, [...mapAll(b.rotor, (g) => spin(g, right ? 180 - roll - 38 : roll)), ...b.fixed], c); }
  if (want('hub')) await save('hub_' + name, turned([...(await import('./running_gear.mjs')).buildHub(c.front), ...(await once('studs', async () => (await import('./rim.mjs')).buildStuds()))], roll), c);
  if (want('strut')) { const g = await import('./running_gear.mjs'), left = corner(name[0] + 'l'); await save('strut_' + name, c.front ? g.frontGear(left) : g.rearGear(left), { point: (p) => [p[0] * c.side, p[1], p[2]], dir: (p) => [p[0] * c.side, p[1], p[2]] }); }
}
console.log('total', Math.round(sum), 'triangles');
