import {
  Color,
  DoubleSide,
  FrontSide,
  type Group,
  ImageLoader,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  type MeshStandardMaterial,
  NoColorSpace,
  RGFormat,
  type Side,
  SRGBColorSpace,
  Texture,
  Vector3,
  type Wrapping,
} from 'three';
import table from './materials.json';
import type { LiverySheet, Manifest } from './car';
import { CLOSED } from './gaps';
import { STRIPES, type Stripes, zebra } from './zebra';

/** One entry of materials.json. */
interface Entry {
  baseColor?: string | number[];
  metallic?: number;
  roughness?: number;
  coat?: number;
  coatRoughness?: number;
  sheen?: number;
  transmission?: number;
  emission?: number[];
  colorMap?: string | null;
  bumpMap?: string | null;
  roughnessMap?: string | null;
  roughnessMapAmount?: number;
  normalScale?: number;
  projection?: string;
  scale?: number;
  _film?: number;
  _maps?: boolean;
  _color?: string;
  /** Base colour while the camera is in the car, where the lens is wide open. */
  _inside?: string;
  _dirtMap?: string;
  _dirt?: number;
  _tone?: number;
  /** Least open sky, 0 to 1. For the white sheet in the mouth of the scoop: the baked shadow has it black, on the real car it is light. */
  _open?: number;
  /** Drawn from both sides, for thin sheets that face away from the cabin. */
  _double?: boolean | 'inside';
  specular?: number;
  _specular?: number;
  /** The viewer mirrors soft light, so some metals need a sharper base here. */
  _roughness?: number;
  /** Softer lacquer: on small curved carbon a sharp one breaks the light strips into scraps. */
  _coatRoughness?: number;
  /** Below 1.5 a glass mirrors less. */
  ior?: number;
}
const TABLE = table.materials as unknown as Record<string, Entry>;

const RED = new Color('#c8101e');
const BLACK = new Color('#0d0e10');

/** Which sheet lies on which part. Black trim never gets one: only these materials take it. */
const LIVERY: Record<string, { on: RegExp; sheet: string }> = {
  wing_l: { on: /^paint$/, sheet: 'left' },
  door_l: { on: /^paint$/, sheet: 'left' },
  quarter_l: { on: /^paint$/, sheet: 'left' },
  sill_l: { on: /^paint$/, sheet: 'left' },
  wing_r: { on: /^paint$/, sheet: 'right' },
  door_r: { on: /^paint$/, sheet: 'right' },
  quarter_r: { on: /^paint$/, sheet: 'right' },
  sill_r: { on: /^paint$/, sheet: 'right' },
  bonnet: { on: /^paint$/, sheet: 'bonnet' },
  bumper_rear: { on: /^paint$/, sheet: 'rear' },
  bumper_front: { on: /^paint$/, sheet: 'n_patch' },
  windscreen: { on: /./, sheet: 'windscreen' },
  quarter_glass_l: { on: /^glass/, sheet: 'window_left' },
  quarter_glass_r: { on: /^glass/, sheet: 'window_right' },
  plate_front: { on: /^plate$/, sheet: 'plate_front' },
  plate_rear: { on: /^plate$/, sheet: 'plate_rear' },
};
/** Hardly to be seen from outside. Pictures that only these parts use come after the outside is on screen. */
const CABIN = /^(seat|harness|dash|door_cards|console|shifter|pedals|steering_wheel|rear_floor|interior_trim|roof_console|cage)/;
const STRIPED = /^(paint|paint_black|gloss_black|glass_tint)$/;

const color = (value: string | number[]) => (typeof value === 'string' ? new Color(value) : new Color().fromArray(value));

/** Shared by all materials: how dark a corner gets that sees little of the room. */
export const shade = { value: 1 };
/** 1 when the camera sits in the car: eyes get used to tinted glass, so it holds back less. */
export const inside = { value: 0 };

const VERTEX = /* glsl */ `
  #ifdef FILL
    attribute float across;
    varying float vAcross;
  #endif
  attribute float _ao;
  varying float vOpen;
  varying vec3 vCar;
  varying vec3 vCarNormal;
`;
const FRAGMENT = /* glsl */ `
  #ifdef FILL
    varying float vAcross;
  #endif
  varying float vOpen;
  varying vec3 vCar;
  varying vec3 vCarNormal;
  uniform float shade;
  uniform float inside;
  #ifdef BOX
    uniform float boxScale;
    vec2 boxUv() {
      vec3 a = abs(vCarNormal);
      return (a.x > a.y && a.x > a.z ? vCar.zy : a.y > a.z ? vCar.xz : vCar.xy) / boxScale;
    }
  #endif
  #ifdef BOX_COLOR
    uniform sampler2D boxColor;
  #endif
  #ifdef CABIN_TONE
    uniform vec3 cabinTone;
    uniform sampler2D dirtMap;
    uniform float dirt;
  #endif
  #ifdef BOX_BUMP
    uniform sampler2D boxBump;
    uniform float boxHeight, boxFiner;
  #endif
  #ifdef LIVERY
    uniform sampler2D livery;
    uniform vec3 liveryOrigin, liveryU, liveryV, liveryN;
    uniform vec2 liverySize;
    uniform vec2 liveryTexels;
    uniform vec3 liveryRed, liveryBlack;
  #endif
`;

/** Sharp at any distance: far away the texture's own smoothing is right, close up the edge is redrawn one pixel wide. */
const LIVERY_FLAT = /* glsl */ `
  {
    vec3 from = vCar - liveryOrigin;
    vec2 at = vec2(dot(from, liveryU), dot(from, liveryV)) / liverySize;
    vec2 dx = dFdx(at), dy = dFdy(at);
    float facing = dot(normalize(vCarNormal), liveryN);
    if (facing > 0.15 && all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)))) {
      vec2 ink = textureGrad(livery, at, dx, dy).rg;
      float texelsPerPixel = max(length(dx * liveryTexels), length(dy * liveryTexels));
      vec2 crisp = clamp((ink - 0.5) / max(texelsPerPixel, 0.02) + 0.5, 0.0, 1.0);
      ink = mix(crisp, ink, smoothstep(0.6, 1.4, texelsPerPixel));
      black = ink.g;
      vinyl = max(ink.r, ink.g);
      diffuseColor.rgb = mix(diffuseColor.rgb, liveryRed, ink.r);
      diffuseColor.rgb = mix(diffuseColor.rgb, liveryBlack, ink.g);
    }
  }
`;
/** Stickers in full colour. On glass they are solid, and show their plain back from inside. */
const LIVERY_COLOUR = /* glsl */ `
  {
    vec3 from = vCar - liveryOrigin;
    vec2 at = vec2(dot(from, liveryU), dot(from, liveryV)) / liverySize;
    vec2 dx = dFdx(at), dy = dFdy(at);
    float facing = dot(normalize(vCarNormal), liveryN);
    if (abs(facing) > 0.15 && all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)))) {
      vec4 ink = textureGrad(livery, at, dx, dy);
      #ifdef FILM
        sticker = ink.a;
        diffuseColor.rgb = mix(diffuseColor.rgb, facing > 0.0 ? ink.rgb : vec3(0.35), ink.a);
      #else
        if (facing > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a);
        #ifdef GAPS
          // The red of the N on the bumper, not its white.
          if (facing > 0.0) vinyl = ink.a * smoothstep(0.2, 0.5, ink.r - ink.g);
        #endif
      #endif
    }
  }
`;

interface Extras {
  /** finer: how much larger the full picture is than this one. The grain fades by the full one, so a phone shows it from the same distance. */
  box?: { scale: number; color?: Texture; bump?: Texture; height: number; finer: number };
  livery?: { sheet: LiverySheet; texture: Texture; px: number };
  film?: boolean;
  cabin?: { tone: Color; dirtMap?: Texture; dirt: number };
  /** The back shows only while the camera is in the car. From outside it could shine through thin folds. */
  backInside?: boolean;
  open?: number;
}

/** Adds to the stock material: baked openness, maps laid on without UVs, the livery, and glass that keeps its full reflection. */
function extend(material: MeshPhysicalMaterial, { box, livery, film, cabin, backInside, open }: Extras) {
  const flat = livery?.sheet.kind === 'flat';
  material.defines = {
    ...material.defines,
    ...(box && { BOX: '' }),
    ...(box?.color && { BOX_COLOR: '' }),
    ...(box?.bump && { BOX_BUMP: '' }),
    ...(livery && { LIVERY: '' }),
    ...(film && { FILM: '' }),
    ...(cabin && { CABIN_TONE: '' }),
    ...(cabin?.dirtMap && { CABIN_DIRT: '' }),
    ...(backInside && { BACK_INSIDE: '' }),
    ...(open && { OPEN: open.toFixed(2) }),
    ...(material.name === 'paint' && { GAPS: '' }),
  };
  material.customProgramCacheKey = () => `car-${livery ? livery.sheet.kind : ''}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.shade = shade;
    shader.uniforms.inside = inside;
    if (box) {
      shader.uniforms.boxScale = { value: box.scale };
      shader.uniforms.boxColor = { value: box.color };
      shader.uniforms.boxBump = { value: box.bump };
      shader.uniforms.boxHeight = { value: box.height };
      shader.uniforms.boxFiner = { value: box.finer };
    }
    if (cabin) Object.assign(shader.uniforms, { cabinTone: { value: cabin.tone }, dirtMap: { value: cabin.dirtMap }, dirt: { value: cabin.dirt } });
    if (livery) {
      const { origin, u, v, n, size } = livery.sheet;
      Object.assign(shader.uniforms, {
        livery: { value: livery.texture },
        liveryOrigin: { value: new Vector3().fromArray(origin) },
        liveryU: { value: new Vector3().fromArray(u) },
        liveryV: { value: new Vector3().fromArray(v) },
        liveryN: { value: new Vector3().fromArray(n) },
        liverySize: { value: size },
        liveryTexels: { value: [livery.px, (livery.px * size[1]) / size[0]] },
        liveryRed: { value: RED },
        liveryBlack: { value: BLACK },
      });
    }
    shader.vertexShader = VERTEX + shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vOpen = _ao;
      #ifdef OPEN
        vOpen = mix(OPEN, 1.0, vOpen);
      #endif
      #ifdef FILL
        vAcross = across;
      #endif
      vCar = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vCarNormal = mat3(modelMatrix) * objectNormal;`,
    );
    shader.fragmentShader = FRAGMENT + shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        #ifdef FILL
          // Paint over a gap that is thinner than a few pixels. Close up the real gap shows.
          if (length(vec2(dFdx(vAcross), dFdy(vAcross))) < ${CLOSED.toFixed(2)}) discard;
        #endif
        #ifdef BACK_INSIDE
          if (!gl_FrontFacing && inside < 0.5) discard;
        #endif
        float sticker = 0.0;
        float black = 0.0;
        float vinyl = 0.0;
        #ifdef BOX_COLOR
          diffuseColor.rgb *= texture2D(boxColor, boxUv()).rgb;
        #endif
        #ifdef CABIN_TONE
          diffuseColor.rgb = mix(diffuseColor.rgb, cabinTone, inside);
          #ifdef CABIN_DIRT
            vec3 side = abs(vCarNormal);
            vec2 spot = side.x > side.y && side.x > side.z ? vCar.zy : side.y > side.z ? vCar.xz : vCar.xy;
            // Dust gathers on the flat floor and in corners, hardly on upright sheets.
            float dust = smoothstep(0.3, 0.85, texture2D(dirtMap, spot / 0.55).r) * dirt * mix(0.35, 1.0, smoothstep(0.3, 0.9, vCarNormal.y)) * mix(1.8, 1.0, vOpen);
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.45, 0.38), min(dust, 1.0));
          #endif
        #endif
        ${livery ? (flat ? LIVERY_FLAT : LIVERY_COLOUR) : ''}`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `
        #ifdef CABIN_DIRT
          roughnessFactor = min(1.0, roughnessFactor + dust * 0.8);
        #endif
        #include <lights_physical_fragment>
        // Black vinyl under lacquer: without the haze of the white paint, like paint_black in the table.
        // At shallow angles the pale room lay over red and black like milk. The real car shows strong colour there, so vinyl mirrors less.
        #ifdef LIVERY
          float shallow = vinyl * smoothstep(0.1, 0.5, 1.0 - saturate(dot(normal, normalize(vViewPosition))));
          float haze = 1.0 - 0.75 * max(black, shallow);
          material.specularColor *= haze;
          material.specularColorBlended *= haze;
          material.specularF90 *= haze;
          #ifdef USE_CLEARCOAT
            material.clearcoat *= 1.0 - 0.7 * shallow;
          #endif
        #endif`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        #ifdef BOX_BUMP
        {
          vec2 at = boxUv(), dx = dFdx(at), dy = dFdy(at);
          // Grain smaller than a few pixels would beat against the pixel grid and look woven, like carbon. It fades out instead.
          float step = max(length(dx), length(dy)) * float(textureSize(boxBump, 0).x) * boxFiner;
          float grain = 1.0 - smoothstep(1.5, 5.0, step);
          if (grain > 0.0) {
            float h = textureGrad(boxBump, at, dx, dy).r;
            vec2 rise = vec2(textureGrad(boxBump, at + dx, dx, dy).r - h, textureGrad(boxBump, at + dy, dx, dy).r - h) * boxHeight * grain;
            vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
            float det = dot(sx, r1) * faceDirection;
            normal = normalize(abs(det) * normal - sign(det) * (rise.x * r1 + rise.y * r2));
          }
        }
        #endif`,
      )
      .replace(
        '#include <aomap_fragment>',
        `{
          float open = mix(1.0, clamp(vOpen, 0.0, 1.0), shade);
          #ifdef CABIN_TONE
            // Pressings show by their shadow: bright metal keeps all of it.
            open = mix(open, clamp(vOpen, 0.0, 1.0), 0.6 * inside);
          #endif
          // Light that bounces between bright walls fills a corner more than a dark one.
          vec3 a = 2.0404 * material.diffuseColor - 0.3324, b = -4.7951 * material.diffuseColor + 0.6417, c = 2.7552 * material.diffuseColor + 0.6903;
          reflectedLight.indirectDiffuse *= max(vec3(open), ((open * a + b) * open + c) * open);
          float facing = saturate(dot(geometryNormal, geometryViewDir));
          float shine = saturate(pow(facing + open, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + open);
          shine = mix(shine, open, 0.5);
          reflectedLight.indirectSpecular *= shine;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= shine;
          #endif
          #ifdef USE_SHEEN
            sheenSpecularIndirect *= open;
          #endif
          // The rolled edge deep in a gap: keep it one dark line, not a row of light and red dots.
          #ifdef GAPS
            float gap = mix(0.06, 1.0, smoothstep(0.2, 0.8, vOpen));
            reflectedLight.indirectDiffuse *= gap;
            reflectedLight.indirectSpecular *= gap;
            #ifdef USE_CLEARCOAT
              clearcoatSpecularIndirect *= gap;
            #endif
          #endif
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        film
          ? `{
            // The film holds light back, the reflection lies on top of it at full strength.
            float hold = mix(diffuseColor.a * mix(1.0, 0.4, inside), 1.0, sticker);
            float f0 = pow2((ior - 1.0) / (ior + 1.0));
            float shine = saturate(f0 + (1.0 - f0) * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 5.0));
            gl_FragColor = vec4(totalDiffuse * hold + totalSpecular, 1.0 - (1.0 - hold) * (1.0 - shine));
          }`
          : '#include <opaque_fragment>',
      )
      .replace('#include <premultiplied_alpha_fragment>', film ? '' : '#include <premultiplied_alpha_fragment>');
  };
  return material;
}

export function createFinish(manifest: Manifest, base: string, options: { paint: string; large: boolean; anisotropy: number; onTexture: () => void; /** The camera starts outside the car. */ outside: boolean; /** Parts whose pictures may wait for cabinTextures. */ later?: RegExp; /** The camera never comes near enough to see grain and stitches: their pictures stay away. */ far?: boolean; special: (part: string, material: string) => Material | null }) {
  const textures = new Map<string, Texture>();
  const pending: Promise<unknown>[] = [];
  const waiting = new Map<string, () => Promise<void>>();
  let wait = false;
  let asked: string[] = [];
  /** later: the picture may come after the car is on screen. Until then the surface is plain. */
  const texture = (file: string, setup: (t: Texture) => void, later = false) => {
    if (!later) asked.push(file);
    const known = textures.get(file);
    if (known) {
      if (!wait && !later) begin(file);
      return known;
    }
    const made = new Texture();
    waiting.set(file, () => new ImageLoader().loadAsync(base + file).then((image) => {
      made.image = image;
      made.needsUpdate = true;
      options.onTexture();
    }).catch(() => console.warn(`Texture did not load: ${file}`)));
    if (!wait && !later) begin(file);
    made.anisotropy = options.anisotropy;
    setup(made);
    textures.set(file, made);
    return made;
  };
  const begin = (file: string) => {
    const load = waiting.get(file);
    waiting.delete(file);
    if (load) pending.push(load());
  };
  const repeat = (srgb: boolean) => (t: Texture) => {
    t.wrapS = t.wrapT = 1000 as Wrapping;
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  };
  const uvTexture = (info: { file: string; wrapS: number; wrapT: number }, srgb: boolean) => {
    const wrap: Record<number, number> = { 10497: 1000, 33071: 1001, 33648: 1002 };
    return texture(info.file, (t) => {
      t.flipY = false;
      t.wrapS = (wrap[info.wrapS] ?? 1000) as Wrapping;
      t.wrapT = (wrap[info.wrapT] ?? 1000) as Wrapping;
      t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    });
  };
  const sheetTexture = (sheet: LiverySheet) => {
    const sizes = Object.keys(sheet.files).map(Number).sort((a, b) => a - b);
    const px = options.large ? sizes[sizes.length - 1] : sizes[0];
    const map = texture(sheet.files[px], (t) => {
      t.flipY = false;
      t.wrapS = t.wrapT = 1001 as Wrapping;
      if (sheet.kind === 'flat') t.format = RGFormat;
      else t.colorSpace = SRGBColorSpace;
    });
    return { sheet, texture: map, px };
  };

  const made = new Map<string, MeshPhysicalMaterial>();
  const pictures = new Map<Material, string[]>();
  const unknown = new Set<string>();
  const striped: { mesh: Mesh; material: Material }[] = [];

  function create(part: string, source: MeshStandardMaterial, hasUv: boolean) {
    const name = source.name;
    // Four discs share two pictures, and the entries are written per node.
    const special = /^brake_/.test(part) && name === 'disc' ? `${part}_disc:disc` : `${part}:${name}`;
    const lookup = name === 'paint' ? options.paint : name;
    if (!TABLE[lookup] && !TABLE[special] && name !== 'plate') unknown.add(name || '(no name)');
    const e: Entry = { ...TABLE[lookup], ...TABLE[special] };
    const livery = LIVERY[part]?.on.test(name) ? manifest.livery[LIVERY[part].sheet] : undefined;
    const film = e.transmission === 1;
    const material = new MeshPhysicalMaterial({ name, side: e._double ? DoubleSide : (source.side as Side) });
    material.color.copy(film ? new Color(e._color ?? 0) : e._color ? new Color(e._color) : e.baseColor ? color(e.baseColor) : source.color);
    material.color.multiplyScalar(e._tone ?? 1);
    material.metalness = e.metallic ?? (TABLE[lookup] ? 0 : source.metalness);
    material.roughness = e._roughness ?? e.roughness ?? source.roughness;
    // Under lacquer the base hardly mirrors: that second, blurred reflection turned black paint grey.
    material.specularIntensity = e._specular ?? e.specular ?? 1;
    material.ior = e.ior ?? 1.5;
    material.clearcoat = e.coat ?? 0;
    material.clearcoatRoughness = e._coatRoughness ?? e.coatRoughness ?? 0.03;
    if (e.sheen) {
      material.sheen = e.sheen;
      material.sheenRoughness = 0.6;
      material.sheenColor.copy(material.color).lerp(new Color(1, 1, 1), 0.08);
    }
    if (e.emission) material.emissive.fromArray(e.emission);
    if (film) {
      material.transparent = true;
      material.premultipliedAlpha = true;
      material.depthWrite = false;
      material.opacity = e._film ?? 0.3;
      material.roughness = 0;
    }
    const own = manifest.textures[`${part}:${name}`];
    if (hasUv) {
      if (own?.map) material.map = uvTexture(own.map, true);
      else if (e.projection === 'uv' && e.colorMap && manifest.maps[e.colorMap]) material.map = uvTexture({ file: manifest.maps[e.colorMap], wrapS: 10497, wrapT: 10497 }, true);
      if (own?.normalMap && !options.far) {
        material.normalMap = uvTexture(own.normalMap, false);
        material.normalScale.setScalar(own.normalScale ?? 1);
      }
      // Picture and colour of the file belong together.
      if (own?.map) material.color.copy(source.color).multiplyScalar(e._tone ?? 1);
    }
    const byBox = !hasUv && e._maps !== false && (e.projection ?? 'box') === 'box';
    const boxColor = byBox && e.colorMap ? manifest.maps[e.colorMap] : undefined;
    const boxBump = byBox && !options.far && e.bumpMap && !/^paint/.test(name) ? manifest.maps[e.bumpMap] : undefined;
    return extend(material, {
      film,
      backInside: e._double === 'inside',
      open: e._open,
      cabin: e._inside ? { tone: color(e._inside), dirt: e._dirt ?? 0, dirtMap: e._dirtMap && manifest.maps[e._dirtMap] ? texture(manifest.maps[e._dirtMap], repeat(false), options.outside) : undefined } : undefined,
      box: boxColor || boxBump ? {
        scale: e.scale ?? 0.25,
        color: boxColor ? texture(boxColor, repeat(true)) : undefined,
        bump: boxBump ? texture(boxBump, repeat(false), options.outside) : undefined,
        height: e.normalScale ?? 0,
        finer: (boxBump && manifest.finer?.[boxBump]) || 1,
      } : undefined,
      livery: livery && sheetTexture(livery),
    });
  }

  return {
    /** Swap the materials of a part for ours, matched by name. */
    apply(part: string, root: Group) {
      wait = options.outside && (options.later ?? CABIN).test(part);
      root.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        const source = object.material as MeshStandardMaterial;
        const special = options.special(part, source.name);
        if (special) {
          object.material = special;
          return;
        }
        const hasUv = object.geometry.hasAttribute('uv');
        const alone = part in LIVERY || TABLE[`${part}:${source.name}`] || /^brake_/.test(part);
        const picture = manifest.textures[`${part}:${source.name}`];
        // The file settles what the table leaves open, so equal names with other settings stay apart. Otherwise the part that loads first would decide.
        const settings = [source.side, source.color.getHexString(), source.metalness, source.roughness].join();
        const key = `${picture?.map?.file ?? ''}${picture?.normalMap?.file ?? ''}${alone ? part : ''}:${source.name}:${hasUv}:${settings}`;
        let material = made.get(key);
        if (!material) {
          asked = [];
          made.set(key, (material = create(part, source, hasUv)));
          pictures.set(material, asked);
        }
        if (!wait) pictures.get(material)?.forEach(begin);
        object.material = material;
        if (STRIPED.test(source.name)) striped.push({ mesh: object, material });
      });
    },
    /** Paint for the strip that closes a gap, with the livery of the part beside it. */
    close(part: string, mesh: Mesh) {
      const material = create(part, { name: 'paint', side: FrontSide } as MeshStandardMaterial, false);
      material.defines = { ...material.defines, FILL: '' };
      mesh.material = material;
      striped.push({ mesh, material });
    },
    report: () => unknown.size && console.warn(`Materials that are not in the table, file settings kept: ${[...unknown].join(', ')}`),
    /** The pictures the outside needs. */
    textures: () => Promise.all(pending),
    /** The rest, for the cabin. */
    async cabinTextures() {
      for (const file of [...waiting.keys()]) begin(file);
      await Promise.all(pending);
    },
    setStripes(stripes: Stripes | null) {
      if (stripes) zebra.uniforms.stripes.value = STRIPES[stripes];
      for (const { mesh, material } of striped) mesh.material = stripes ? zebra : material;
    },
  };
}
