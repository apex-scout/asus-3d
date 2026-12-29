import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import asus from '../parts/config/asus.json';
import catalogue from '../parts/config/catalog.json';
import { load as fetchFile } from './unpack';

export interface Slot {
  label: string;
  picker?: boolean;
  options: Record<string, { label: string; parts: string[] }>;
}
export interface LiverySheet {
  kind: 'flat' | 'colour';
  files: Record<string, string>;
  origin: number[];
  u: number[];
  v: number[];
  n: number[];
  size: [number, number];
}
interface TextureInfo {
  file: string;
  wrapS: number;
  wrapT: number;
}
/** A thin gap between two panels, in metres on the car. half: from the middle of the gap to its second edge. part: whose paint closes it from afar. */
export interface GapLine {
  part: string;
  gap: number;
  loop: boolean;
  points: number[];
  normals: number[];
  half?: number[];
  /** How much open sky the panels beside it see. */
  open?: number[];
}
/** Pieces that another part brings as well, put in place by matrix. shade: they bring their own shading here, one byte for each point. */
interface Shared {
  part: string;
  matrix: number[];
  /** Which meshes of that part's file, and where they belong among the pieces of this one. */
  meshes: number[];
  places: number[];
  shade: boolean;
}
/** The list of parts and pictures. The list for phones (lite/manifest.json) has own and shared, that for computers triangles. */
export interface Manifest {
  /** When the parts were packed. */
  made: string;
  ground: { file: string; size: [number, number] };
  lines: GapLine[];
  parts: { name: string; folder: string; mock?: boolean; bytes: number; triangles?: number; own?: number[]; shared?: Shared[] }[];
  /** Pictures that are smaller here than for computers, by how much. */
  finer?: Record<string, number>;
  textures: Record<string, { map?: TextureInfo; normalMap?: TextureInfo; normalScale?: number }>;
  maps: Record<string, string>;
  livery: Record<string, LiverySheet>;
}

export const config = asus as { name: string; paint: string; slots: Record<string, string | null> };
export const slots = catalogue.slots as Record<string, Slot>;
export const paintMaterial = (catalogue.paint as Record<string, { material: string }>)[config.paint]?.material ?? 'paint';
export const base = `${import.meta.env.BASE_URL}packed/`;

export async function loadManifest(lite: boolean): Promise<Manifest> {
  const response = await fetch(`${base}${lite ? 'lite/' : ''}manifest.json`);
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) throw new Error('public/packed/manifest.json is missing');
  return response.json();
}

/** Behind the glass: these parts come after the car is on screen. */
const LATER = /^(seat|cage|harness|dash|door_cards|console|shifter|pedals|steering_wheel|rear_floor|interior_trim|roof_console|mirror_inside)/;

/** The same shape with the shading of another place on the car. */
function shaded(shape: BufferGeometry, shades: Uint8Array<ArrayBuffer>) {
  const copy = new BufferGeometry();
  copy.setIndex(shape.index);
  for (const [name, attribute] of Object.entries(shape.attributes)) copy.setAttribute(name, attribute);
  copy.setAttribute('_ao', new BufferAttribute(shades, 1, true));
  copy.boundingBox = shape.boundingBox;
  copy.boundingSphere = shape.boundingSphere;
  return copy;
}

/** Every part is already in its place on the car, so choosing a part is only show and hide. later: what loadAll('cabin') brings. */
export function createCar(manifest: Manifest, lite: boolean, dress: (part: string, scene: Group) => void, later = LATER) {
  // Parts wait here until their materials are built, so the picture does not stop for them.
  const waiting = new Group();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const group = new Group();
  const loaded = new Map<string, Promise<Group | null>>();
  const known = new Map(manifest.parts.map((part) => [part.name, part]));
  const owner = new Map<string, { slot: string; option: string }>();
  for (const [slot, { options }] of Object.entries(slots)) {
    for (const [option, { parts }] of Object.entries(options)) for (const part of parts) owner.set(part, { slot, option });
  }
  const chosen: Record<string, string | null> = { ...config.slots };
  const wanted = (part: string) => {
    const own = owner.get(part);
    return !own || chosen[own.slot] === own.option;
  };

  const files = new Map<string, Promise<Group>>();
  const read = (part: string) => {
    let file = files.get(part);
    if (!file) files.set(part, (file = lite ? fetchFile(`${base}lite/${part}.glb.gz`).then((bytes) => loader.parseAsync(bytes, '')).then(({ scene }) => scene) : loader.loadAsync(`${base}${part}.glb`).then(({ scene }) => scene)));
    return file;
  };
  /** A phone downloads what stands on the car twice only once, and puts it in its places here. */
  const assemble = async (part: string) => {
    const scene = new Group();
    const { own = [], shared = [] } = known.get(part) ?? {};
    if (!lite) {
      scene.add((await read(part)).clone());
      return scene;
    }
    const meshesOf = async (from: string) => (await read(from)).children[0].children as Mesh[];
    const [mine, shades, ...others] = await Promise.all([
      own.length ? meshesOf(part) : [],
      shared.some(({ shade }) => shade) ? fetchFile(`${base}lite/${part}.ao.gz`) : null,
      ...shared.map(({ part: from }) => meshesOf(from)),
    ]);
    const pieces: Mesh[] = [];
    own.forEach((place, i) => { pieces[place] = mine[i].clone(); });
    let from = 0;
    shared.forEach(({ matrix, meshes, places, shade }, i) => meshes.forEach((mesh, k) => {
      const piece = others[i][mesh].clone();
      piece.applyMatrix4(new Matrix4().fromArray(matrix));
      if (shade && shades) {
        const { count } = piece.geometry.getAttribute('position');
        piece.geometry = shaded(piece.geometry, new Uint8Array(shades, from, count));
        from += count;
      }
      pieces[places[k]] = piece;
    }));
    if (shades && from !== shades.byteLength) throw new Error('The shading does not fit the shape');
    // In the order of the full part: glass in one place is drawn in it.
    scene.add(...pieces);
    return scene;
  };
  const load = (part: string) => {
    let promise = loaded.get(part);
    if (!promise) {
      promise = assemble(part).then((scene) => {
        scene.name = part;
        scene.visible = wanted(part);
        dress(part, scene);
        waiting.add(scene);
        return scene;
      }).catch((error: unknown) => {
        console.warn(`Part did not load: ${part}`, error);
        return null;
      });
      loaded.set(part, promise);
    }
    return promise;
  };

  return {
    group,
    waiting,
    chosen,
    /** Puts everything that has arrived on the car. */
    show() {
      for (const part of [...waiting.children]) group.add(part);
    },
    /** Has this option a real or stand-in part to show? */
    exists: (slot: string, option: string) => slots[slot].options[option].parts.some((part) => known.has(part)),
    /** outside: what the first picture needs. cabin: the rest. */
    async loadAll(which: 'outside' | 'cabin', onProgress: (share: number) => void) {
      const parts = manifest.parts.filter(({ name }) => wanted(name) && later.test(name) === (which === 'cabin'));
      const total = parts.reduce((sum, { bytes }) => sum + bytes, 0);
      let done = 0;
      const missing: string[] = [];
      await Promise.all(parts.map(async (part) => {
        if (!(await load(part.name))) missing.push(part.name);
        done += part.bytes;
        onProgress(done / total);
      }));
      return missing;
    },
    async choose(slot: string, option: string | null) {
      chosen[slot] = option;
      if (option) await Promise.all(slots[slot].options[option].parts.filter((part) => known.has(part)).map(load));
      for (const part of [...waiting.children]) if (owner.has(part.name)) group.add(part);
      for (const part of group.children) part.visible = wanted(part.name);
    },
  };
}
