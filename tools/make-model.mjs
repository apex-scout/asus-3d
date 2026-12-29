// Writes models/asus.glb: the whole car as one ordinary GLB for Blender and other programs.
//
//   node tools/make-model.mjs
//
// 1 Reads the lighter shapes in public/packed/lite and puts the pieces that are shared between parts in their places.
//   The full shapes have 7 million triangles, too many for one plain file.
// 2 Writes plain numbers: no packing, no quantisation, no attributes of our own. One named node for each part.
// 3 Gives every surface a standard material that follows src/materials.json. Fine grain that the viewer lays on without UVs is left out.
// 4 Lays the livery on with UVs, only on faces that look towards the sheet. Stickers on glass are thin pieces just above the pane.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsClearcoat, KHRMaterialsSpecular } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const at = (p) => new URL('../' + p, import.meta.url), json = (p) => JSON.parse(fs.readFileSync(at(p), 'utf8'));
const full = json('public/packed/manifest.json'), lite = json('public/packed/lite/manifest.json'), table = json('src/materials.json').materials;
const RED = [0xc8, 0x10, 0x1e], BLACK = [0x0d, 0x0e, 0x10];
/** Which sheet lies on which part, as in src/finish.ts. */
const SHEETS = { wing_l: 'left', door_l: 'left', quarter_l: 'left', sill_l: 'left', wing_r: 'right', door_r: 'right', quarter_r: 'right', sill_r: 'right', bonnet: 'bonnet', bumper_rear: 'rear', bumper_front: 'n_patch' };
const STICKERS = { windscreen: 'windscreen', quarter_glass_l: 'window_left', quarter_glass_r: 'window_right' };

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), color = (v) => (typeof v === 'string' ? hex(v).map((c) => linear(c / 255)) : v);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---------------------------------------------------------------- shapes
const files = new Map();
/** The pieces of one file, in car position. */
async function read(name) {
  if (files.has(name)) return files.get(name);
  const doc = await io.readBinary(new Uint8Array(zlib.gunzipSync(fs.readFileSync(at('public/packed/lite/' + name + '.glb.gz')))));
  const [part] = doc.getRoot().listScenes()[0].listChildren(), pieces = part.listChildren().map((node) => {
    const [prim] = node.getMesh().listPrimitives(), P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), T = prim.getAttribute('TEXCOORD_0'), n = P.getCount(), e = [];
    const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), uv = T && new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { position.set(P.getElement(i, e).slice(0, 3), i * 3); normal.set(N.getElement(i, e).slice(0, 3), i * 3); if (T) uv.set(T.getElement(i, e).slice(0, 2), i * 2); }
    return moved({ position, normal, uv, index: Uint32Array.from(prim.getIndices().getArray()), source: prim.getMaterial() }, node.getWorldMatrix());
  });
  files.set(name, pieces);
  return pieces;
}
/** Placed by a matrix without shear. A mirrored piece also gets its triangles turned round, or it would show its back. */
function moved({ position, normal, uv, index, source }, m) {
  const p = new Float32Array(position.length), q = new Float32Array(normal.length), turned = index.slice();
  for (let i = 0; i < p.length; i += 3) {
    const a = position.subarray(i, i + 3), b = normal.subarray(i, i + 3), d = [0, 1, 2].map((r) => m[r] * b[0] + m[4 + r] * b[1] + m[8 + r] * b[2]), l = Math.hypot(...d) || 1;
    for (let r = 0; r < 3; r++) { p[i + r] = m[r] * a[0] + m[4 + r] * a[1] + m[8 + r] * a[2] + m[12 + r]; q[i + r] = l ? d[r] / l : 0; }
    if (!d.some(Boolean)) q[i + 1] = 1;
  }
  const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
  if (det < 0) for (let i = 0; i < turned.length; i += 3) [turned[i + 1], turned[i + 2]] = [turned[i + 2], turned[i + 1]];
  return { position: p, normal: q, uv, index: turned, source };
}
async function assemble({ name, own = [], shared = [] }) {
  const pieces = [], mine = own.length ? await read(name) : [];
  own.forEach((place, i) => { pieces[place] = mine[i]; });
  for (const { part, matrix, meshes, places } of shared) { const from = await read(part); meshes.forEach((mesh, k) => { pieces[places[k]] = moved(from[mesh], matrix); }); }
  return pieces;
}
/** Only the points that these triangles use. lift: metres outwards. */
function pick(piece, index, uv = piece.uv, lift = 0) {
  const to = new Map(), rows = [], out = index.map((i) => { let k = to.get(i); if (k === undefined) { to.set(i, (k = rows.length)); rows.push(i); } return k; });
  const take = (a, w, add = () => 0) => Float32Array.from({ length: rows.length * w }, (_, i) => a[rows[Math.floor(i / w)] * w + (i % w)] + add(rows[Math.floor(i / w)] * w + (i % w)));
  return { ...piece, position: take(piece.position, 3, (i) => piece.normal[i] * lift), normal: take(piece.normal, 3), uv: uv && take(uv, 2), index: Uint32Array.from(out) };
}
/** Margin round a sheet, as a share of its width. */
const PAD = 1 / 16;
const padded = (picture, width, background) => { const p = Math.round(width * PAD); return picture.extend({ top: p, bottom: p, left: p, right: p, background }); };
/** Splits a piece into what a sheet covers, with its UVs, and the rest. The sheet reads the right way round seen along -n. */
function under(piece, { origin, u, v, n, size }) {
  const count = piece.position.length / 3, uv = new Float32Array(count * 2), covered = [], rest = [];
  for (let i = 0; i < count; i++) { const p = [0, 1, 2].map((k) => piece.position[i * 3 + k] - origin[k]); uv[i * 2] = dot(p, u) / size[0]; uv[i * 2 + 1] = dot(p, v) / size[1]; }
  for (let t = 0; t < piece.index.length; t += 3) {
    const c = [...piece.index.subarray(t, t + 3)], along = (o) => c.map((i) => uv[i * 2 + o]), hits = [0, 1].every((o) => Math.max(...along(o)) > 0 && Math.min(...along(o)) < 1);
    const facing = c.reduce((s, i) => s + dot(piece.normal.subarray(i * 3, i * 3 + 3), n), 0) / 3;
    (hits && facing > 0.15 ? covered : rest).push(...c);
  }
  // The picture has a margin of its own colour (see padded), so nothing smears where a triangle runs on beyond the sheet.
  for (let i = 0; i < count; i++) { uv[i * 2] = (uv[i * 2] + PAD) / (1 + 2 * PAD); const p = (PAD * size[0]) / size[1]; uv[i * 2 + 1] = (uv[i * 2 + 1] + p) / (1 + 2 * p); }
  return { uv, covered, rest };
}

// ---------------------------------------------------------------- materials
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('asus'), car = doc.createNode('asus');
scene.addChild(car);
doc.getRoot().setDefaultScene(scene);
Object.assign(doc.getRoot().getAsset(), { generator: 'tools/make-model.mjs', copyright: '2026 Apex Scout, CC BY-NC 4.0, except livery, sponsor logos and maker marks: see NOTICE' });
const coats = doc.createExtension(KHRMaterialsClearcoat), speculars = doc.createExtension(KHRMaterialsSpecular), images = new Map(), materials = new Map(), names = new Set();
const picture = async (key, make, type) => { if (!images.has(key)) images.set(key, doc.createTexture(key).setMimeType('image/' + type).setImage(new Uint8Array(await make()))); return images.get(key); };
const stored = (file, bump) => { const name = file.replace(/^tex\//, '').replace(/\.\w+$/, ''); return picture(name, () => { const s = sharp(fs.readFileSync(at('public/packed/' + file))); return bump ? s.jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer() : s.png().toBuffer(); }, bump ? 'jpeg' : 'png'); };

async function material(part, name, source, hasUv, livery) {
  const special = /^brake_/.test(part) && name === 'disc' ? part + '_disc:disc' : part + ':' + name, e = { ...table[name], ...table[special] }, film = e.transmission === 1, own = hasUv ? full.textures[part + ':' + name] : undefined;
  const map = own?.map ?? (hasUv && e.projection === 'uv' && e.colorMap && full.maps[e.colorMap] ? { file: full.maps[e.colorMap], wrapS: 10497, wrapT: 10497 } : undefined), base = source.getBaseColorFactor();
  let c = film ? (e._color ? color(e._color) : [0, 0, 0]) : own?.map ? base.slice(0, 3) : e._color ? color(e._color) : e.baseColor ? color(e.baseColor) : base.slice(0, 3);
  c = livery ? [1, 1, 1] : c.map((v) => Math.min(1, v * (e._tone ?? 1)));
  const look = {
    color: [...c, film ? (e._film ?? 0.3) : 1], metal: film ? 0 : (e.metallic ?? (table[name] ? 0 : source.getMetallicFactor())), rough: film ? 0 : (e._roughness ?? e.roughness ?? source.getRoughnessFactor()), coat: e.coat ?? 0, coatRough: e._coatRoughness ?? e.coatRoughness ?? 0.03,
    specular: Math.min(1, e._specular ?? e.specular ?? 1), glow: e.emission ?? [0, 0, 0], film, double: source.getDoubleSided() || e._double === true, map: livery ?? map?.file, wrap: map && [map.wrapS, map.wrapT], bump: own?.normalMap?.file, bumpScale: own?.normalScale ?? 1,
  }, key = name + JSON.stringify(look);
  if (materials.has(key)) return materials.get(key);
  const title = livery ? name + '_' + livery : names.has(name) ? name + '_' + part : name;
  names.add(title);
  const m = doc.createMaterial(title).setBaseColorFactor(look.color).setMetallicFactor(look.metal).setRoughnessFactor(look.rough).setDoubleSided(look.double).setEmissiveFactor(look.glow.map((v) => Math.min(1, v)));
  if (film) m.setAlphaMode('BLEND');
  if (look.coat) m.setExtension('KHR_materials_clearcoat', coats.createClearcoat().setClearcoatFactor(look.coat).setClearcoatRoughnessFactor(look.coatRough));
  if (look.specular < 1) m.setExtension('KHR_materials_specular', speculars.createSpecular().setSpecularFactor(look.specular));
  if (livery) { m.setBaseColorTexture(await sheet(livery)); m.getBaseColorTextureInfo().setWrapS(33071).setWrapT(33071); }
  else if (map) { m.setBaseColorTexture(await stored(map.file)); m.getBaseColorTextureInfo().setWrapS(map.wrapS).setWrapT(map.wrapT); }
  if (own?.normalMap) { m.setNormalTexture(await stored(own.normalMap.file, true)).setNormalScale(own.normalScale ?? 1); m.getNormalTextureInfo().setWrapS(own.normalMap.wrapS).setWrapT(own.normalMap.wrapT); }
  materials.set(key, m);
  return m;
}
/** A sheet as an ordinary picture on paint. The stored ones hold red in the first channel and black in the second. */
const sheet = (name) => picture('livery_' + name, async () => {
  const { kind, files } = full.livery[name], px = Math.min(...Object.keys(files)), paint = hex(table.paint.baseColor);
  const { data, info } = await sharp(fs.readFileSync(at('public/packed/' + files[px]))).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), { width: w, height: h } = info, out = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const [r, g, b, a] = data.subarray(i * 4, i * 4 + 4);
    for (let k = 0; k < 3; k++) { const flat = (paint[k] * (255 - r) + RED[k] * r) / 255; out[i * 3 + k] = Math.round(kind === 'flat' ? (flat * (255 - g) + BLACK[k] * g) / 255 : ([r, g, b][k] * a + paint[k] * (255 - a)) / 255); }
  }
  return padded(sharp(out, { raw: { width: w, height: h, channels: 3 } }), w, { r: paint[0], g: paint[1], b: paint[2] }).png({ compressionLevel: 9 }).toBuffer();
}, 'png');
async function sticker(name) {
  const px = Object.keys(full.livery[name].files)[0], map = await picture('sticker_' + name, () => padded(sharp(fs.readFileSync(at('public/packed/' + full.livery[name].files[px]))).ensureAlpha(), +px, { r: 0, g: 0, b: 0, alpha: 0 }).png().toBuffer(), 'png');
  const m = doc.createMaterial('sticker_' + name).setBaseColorTexture(map).setMetallicFactor(0).setRoughnessFactor(0.5).setAlphaMode('BLEND');
  m.getBaseColorTextureInfo().setWrapS(33071).setWrapT(33071);
  return m;
}

// ---------------------------------------------------------------- the car
let triangles = 0;
const add = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
function put(mesh, made, { position, normal, uv, index }, keepUv) {
  if (!index.length) return;
  const prim = doc.createPrimitive().setMaterial(made).setIndices(add('SCALAR', position.length / 3 < 65535 ? Uint16Array.from(index) : index)).setAttribute('POSITION', add('VEC3', position)).setAttribute('NORMAL', add('VEC3', normal));
  if (uv && keepUv) prim.setAttribute('TEXCOORD_0', add('VEC2', uv));
  mesh.addPrimitive(prim); triangles += index.length / 3;
}
const textured = (m) => !!(m.getBaseColorTexture() || m.getNormalTexture());
for (const part of lite.parts) {
  const { name } = part, mesh = doc.createMesh(name);
  car.addChild(doc.createNode(name).setMesh(mesh));
  for (const piece of await assemble(part)) {
    const kind = piece.source.getName(), plain = await material(name, kind, piece.source, !!piece.uv);
    if (SHEETS[name] && kind === 'paint') {
      const { uv, covered, rest } = under(piece, full.livery[SHEETS[name]]);
      put(mesh, plain, pick(piece, rest), textured(plain)); put(mesh, await material(name, kind, piece.source, false, SHEETS[name]), pick(piece, covered, uv), true);
      continue;
    }
    put(mesh, plain, piece, textured(plain));
    // The sticker on the windscreen lies on the black band at its upper edge as well.
    if (STICKERS[name] && (name === 'windscreen' || /^glass/.test(kind))) {
      const { uv, covered } = under(piece, full.livery[STICKERS[name]]), label = 'sticker_' + STICKERS[name];
      if (!covered.length) continue;
      const own = doc.createMesh(label); put(own, await sticker(STICKERS[name]), pick(piece, covered, uv, 0.0006), true); car.addChild(doc.createNode(label).setMesh(own));
    }
  }
}
fs.mkdirSync(at('models/'), { recursive: true });
const data = await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(doc);
fs.writeFileSync(at('models/asus.glb'), data);
console.log('models/asus.glb', (data.length / 1e6).toFixed(1), 'MB,', Math.round(triangles / 1000) + 'k triangles,', car.listChildren().length, 'parts,', materials.size, 'materials');
