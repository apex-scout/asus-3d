// Makes a GLB of yours ready for the viewer: the full file, the small one for phones, and a line in both lists.
//
//   node tools/add-part.mjs my_splitter.glb [name]
//
// The file must be in metres and already in its place on the car: nose towards +z, left side of the car +x, ground at y = 0, middle between the axles at z = 0.
// Materials are matched by name (paint, paint_black, carbon, black_plastic, rubber, chrome, ...), see src/materials.json. Other names keep the settings of the file.
// Pictures inside the file are not used. Then name the part in parts/config/catalog.json, as README.md shows.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const [file, name = path.basename(file ?? '', '.glb')] = process.argv.slice(2);
if (!file || !/^[a-z][a-z0-9_]*$/.test(name)) throw new Error('Usage: node tools/add-part.mjs FILE.glb [name]   The name: small letters, digits and _');
const packed = new URL('../public/packed/', import.meta.url), lists = ['manifest.json', 'lite/manifest.json'].map((f) => ({ url: new URL(f, packed), list: JSON.parse(fs.readFileSync(new URL(f, packed), 'utf8')) }));
if (lists.some(({ list }) => list.parts.some((p) => p.name === name && !p.added))) throw new Error('The car already has a part called ' + name + '. Choose another name.');

await MeshoptDecoder.ready;
const source = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(file);
const doc = new Document(), buffer = doc.createBuffer(), group = doc.createNode(name), scene = doc.createScene(name).addChild(group), materials = new Map(), add = (type, array, norm = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(norm).setBuffer(buffer);
doc.getRoot().setDefaultScene(scene);
let pieces = 0, triangles = 0;
for (const node of source.getRoot().listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) {
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), from = prim.getMaterial(), m = node.getWorldMatrix(), e = [];
  if (!P || prim.getMode() !== 4) continue;
  if (!N) throw new Error('No normals on ' + node.getName() + '. Export the file with normals.');
  const n = P.getCount(), position = new Float32Array(n * 3), normal = new Float32Array(n * 3), index = prim.getIndices() ? Uint32Array.from(prim.getIndices().getArray()) : Uint32Array.from({ length: n }, (_, i) => i);
  // Normals turn with the inverse of the matrix, so a stretched part keeps right ones.
  const c = [m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8], m[2] * m[9] - m[1] * m[10], m[0] * m[10] - m[2] * m[8], m[1] * m[8] - m[0] * m[9], m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4]], turned = m[0] * c[0] + m[1] * c[3] + m[2] * c[6] < 0 ? -1 : 1;
  for (let i = 0; i < n; i++) {
    const [x, y, z] = P.getElement(i, e); position.set([0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]), i * 3);
    const [a, b, d] = N.getElement(i, e), q = [0, 1, 2].map((r) => turned * (c[r * 3] * a + c[r * 3 + 1] * b + c[r * 3 + 2] * d)), l = Math.hypot(...q) || 1; normal.set(q.map((v) => v / l), i * 3);
  }
  if (turned < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  if (!materials.has(from)) materials.set(from, doc.createMaterial(from?.getName() || 'black_plastic').setBaseColorFactor(from?.getBaseColorFactor() ?? [0.02, 0.02, 0.02, 1]).setMetallicFactor(from?.getMetallicFactor() ?? 0).setRoughnessFactor(from?.getRoughnessFactor() ?? 0.6).setDoubleSided(from?.getDoubleSided() ?? false));
  // _AO: how much open sky a point sees. The parts of the car have it baked, a new one counts as open.
  const made = doc.createPrimitive().setMaterial(materials.get(from)).setIndices(add('SCALAR', index)).setAttribute('POSITION', add('VEC3', position)).setAttribute('NORMAL', add('VEC3', normal)).setAttribute('_AO', add('SCALAR', new Uint8Array(n).fill(255), true));
  group.addChild(doc.createNode(name + '_' + pieces).setMesh(doc.createMesh(name + '_' + pieces).addPrimitive(made)));
  pieces++; triangles += index.length / 3;
}
if (!pieces) throw new Error('No triangles in ' + file);
const data = Buffer.from(await new NodeIO().writeBinary(doc)), small = zlib.gzipSync(data, { level: 9 });
fs.writeFileSync(new URL(name + '.glb', packed), data);
fs.writeFileSync(new URL('lite/' + name + '.glb.gz', packed), small);
const entries = [{ name, folder: 'body', added: true, bytes: data.length, triangles }, { name, added: true, bytes: small.length, own: Array.from({ length: pieces }, (_, i) => i), folder: 'body' }];
lists.forEach(({ url, list }, i) => { list.parts = [...list.parts.filter((p) => p.name !== name), entries[i]]; fs.writeFileSync(url, i ? JSON.stringify(list) : JSON.stringify(list, null, 1)); });
console.log(name + ':', triangles, 'triangles in', pieces, 'pieces. Now name it in parts/config/catalog.json.');
