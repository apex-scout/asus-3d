import {
  BackSide,
  BoxGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  type Texture,
  TextureLoader,
  type WebGLRenderer,
} from 'three';

export const LIGHTS = ['studio', 'workshop'] as const;
export type Light = (typeof LIGHTS)[number];
type Point = [number, number, number];

const glow = (level: number, tint = '#ffffff') => new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(level), side: DoubleSide });

function room(size: Point, wall: MeshBasicMaterial, ground: MeshBasicMaterial) {
  const scene = new Scene();
  const walls = new Mesh(new BoxGeometry(...size), wall);
  wall.side = BackSide;
  walls.position.y = size[1] / 2 - 0.5;
  const floor = new Mesh(new PlaneGeometry(size[0], size[2]).rotateX(-Math.PI / 2), ground);
  floor.position.y = -0.49;
  scene.add(walls, floor);
  const panel = (level: number, width: number, height: number, at: Point, tint?: string, to: Point = [0, 0.7, 0]) => {
    const mesh = new Mesh(new PlaneGeometry(width, height), glow(level, tint));
    mesh.position.set(...at);
    mesh.lookAt(...to);
    scene.add(mesh);
  };
  return { scene, panel };
}

/** A dark room with long softboxes. */
function studio() {
  const { scene, panel } = room([24, 9, 24], glow(0.46, '#e4ecf0'), glow(0.36, '#e6e8e6'));
  // Overhead: strips running the length of the car, dark gaps between them. Narrow and bright, so black panels stay black.
  for (const x of [-3.4, 0, 3.4]) {
    const strip = new Mesh(new PlaneGeometry(0.42, 13).rotateX(Math.PI / 2), glow(x === 0 ? 7 : 18, '#fafcff'));
    strip.position.set(x, 7, 0);
    scene.add(strip);
  }
  // Sides: one long, low strip each, so the doors carry a clean highlight line.
  panel(6, 15, 0.8, [10, 3.4, 0]);
  panel(6, 15, 0.8, [-10, 3.4, 0]);
  // Lower doors lean in and mirror the ground, so a strip near the floor draws their highlight line.
  panel(4, 10, 0.16, [2.6, -0.36, 0]);
  panel(4, 10, 0.16, [-2.6, -0.36, 0]);
  // Ends: softer and narrower, they shape the nose and the tail.
  panel(4, 7, 1.1, [0, 3.6, 10.5], '#f3f8ff');
  panel(4, 7, 1.1, [0, 3.6, -10.5], '#f3f8ff');
  return scene;
}

/** The workshop the car lives in: white hall, tall windows on the right of the car, dark steel, small ceiling lamps. */
function workshop() {
  const { scene, panel } = room([22, 8, 26], glow(0.62, '#e9ebe6'), glow(0.5, '#d9dcdc'));
  const daylight = '#dcebff';
  for (const z of [-8, -4.8, -1.6, 1.6, 4.8, 8]) {
    for (const [y, height] of [[3.1, 1.25], [4.5, 1.25], [5.9, 1.25]]) for (const dz of [-0.72, 0.72]) panel(6, 1.3, height, [-10.8, y, z + dz], daylight, [0, y, z + dz]);
    panel(0.03, 0.24, 8, [-10.7, 3.5, z + 1.6], '#2a3340', [0, 3.5, z + 1.6]);
    panel(0.03, 0.24, 8, [10.8, 3.5, z + 1.6], '#2a3340', [0, 3.5, z + 1.6]);
  }
  for (const x of [-2.9, 2.9]) for (const z of [-6, -1.2, 3.6, 8.4]) panel(70, 0.34, 0.34, [x, 7.2, z], '#fff8ec', [x, 0, z]);
  for (const z of [-9, -4.5, 0, 4.5, 9]) panel(0.04, 22, 0.3, [0, 7.1, z], '#2a3340', [0, 0, z]);
  // The door in front of the car: small panes between dark bars, dimmer towards the floor. As one bright sheet it looked like a hole in the glass.
  for (const [y, level] of [[1.0, 0.75], [2.15, 1.0], [3.3, 1.3], [4.45, 1.5]]) for (const dx of [-1.5, -0.5, 0.5, 1.5]) panel(level, 0.84, 1.0, [3 + dx, y, 12.7], daylight, [3 + dx, y, 0]);
  panel(0.12, 4.3, 4.9, [3, 2.7, 12.8], '#2a3340', [3, 2.7, 0]);
  panel(0.12, 26, 1.1, [10.85, 0.1, 0], '#51606c', [0, 0.1, 0]);
  return scene;
}

/** Captured once per light, as reflection and light source in one. */
export function createLights(renderer: WebGLRenderer) {
  const made = new Map<Light, Texture>();
  return (light: Light) => {
    let texture = made.get(light);
    if (!texture) {
      const generator = new PMREMGenerator(renderer);
      ({ texture } = generator.fromScene(light === 'studio' ? studio() : workshop(), 0, 0.1, 100, { size: 1024 }));
      generator.dispose();
      made.set(light, texture);
    }
    return texture;
  };
}

/** Pool of light and baked shadow under the car, fading into the wall behind. */
export function createGround(file: string, size: [number, number], onLoad: () => void) {
  const shadow = new TextureLoader().load(file, onLoad);
  shadow.flipY = false;
  const pool = new Color('#dbe3e5');
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { shadow: { value: shadow }, size: { value: size }, pool: { value: pool }, strength: { value: 0.5 }, dark: { value: 0.92 } },
    vertexShader: /* glsl */ `
      varying vec3 vAt;
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.0);
        vAt = at.xyz;
        gl_Position = projectionMatrix * viewMatrix * at;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D shadow;
      uniform vec2 size;
      uniform vec3 pool;
      uniform float strength, dark;
      varying vec3 vAt;
      void main() {
        vec2 at = vAt.xz / size + 0.5;
        vec2 rim = smoothstep(vec2(0.0), vec2(0.12), at) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - at);
        float shut = texture2D(shadow, at).r;
        shut = pow(shut, 1.25) * dark * rim.x * rim.y;
        float elevation = (cameraPosition.y - vAt.y) / distance(cameraPosition, vAt);
        // Seen edge on, the wide soft shadow shrinks to one dark line across the screen. Only the shadow right under the car stays.
        float low = cameraPosition.y / length(cameraPosition);
        vec2 under = smoothstep(vec2(1.0, 2.05), vec2(0.7, 1.55), abs(vAt.xz));
        shut *= mix(under.x * under.y, 1.0, smoothstep(0.035, 0.14, low));
        float light = strength * (0.5 + 0.5 * cos(3.14159 * min(length(vAt.xz) / 6.4, 1.0))) * smoothstep(0.02, 0.2, elevation);
        // Shadow over light, premultiplied by hand: both fade into the page behind.
        float alpha = 1.0 - (1.0 - light) * (1.0 - shut);
        vec3 colour = pool * light * (1.0 - shut) / max(alpha, 0.0001);
        gl_FragColor = vec4(colour, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const plane = new Mesh(new PlaneGeometry(13, 13).rotateX(-Math.PI / 2), material);
  plane.renderOrder = -1;
  return plane;
}
