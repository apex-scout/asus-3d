import { Box3, Color, HalfFloatType, LinearMipmapLinearFilter, Matrix3, Matrix4, Mesh, type Object3D, PerspectiveCamera, Quaternion, type Scene, ShaderMaterial, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { inside } from './finish';

/** What each mirror looks into: the cabin, or the wide room with its floor. Reflections are bent to these walls. */
const ROOMS: Record<string, { cabin: boolean; box: Box3 }> = {
  mirror_inside: { cabin: true, box: new Box3(new Vector3(-0.66, 0.3, -1.15), new Vector3(0.66, 1.32, 0.9)) },
  mirror_l: { cabin: false, box: new Box3(new Vector3(-9, 0, -9), new Vector3(9, 8, 9)) },
  mirror_r: { cabin: false, box: new Box3(new Vector3(-9, 0, -9), new Vector3(9, 8, 9)) },
};
/** The eyes of the driver. The outer mirrors are set for them, as a driver would: the flank of the car fills the inner fifth, the road behind the rest. */
const DRIVER = new Vector3(0.36, 1.12, -0.45);
const FLANK = new Vector3(0.88, 0.85, -1.3);

export const isMirror = (part: string, material: string) => part in ROOMS && material === 'chrome';

const vertexShader = /* glsl */ `
  varying vec3 vAt;
  varying vec3 vFacing;
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.0);
    vAt = at.xyz;
    vFacing = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`;
const fragmentShader = /* glsl */ `
  uniform sampler2D room;
  uniform mat4 toPicture;
  uniform vec3 low, high;
  uniform float inside, dim;
  uniform mat3 aim;
  varying vec3 vAt;
  varying vec3 vFacing;
  void main() {
    vec3 ray = reflect(normalize(vAt - cameraPosition), normalize(aim * vFacing));
    vec3 far = max((high - vAt) / ray, (low - vAt) / ray);
    vec4 at = toPicture * vec4(vAt + ray * min(far.x, min(far.y, far.z)), 1.0);
    vec2 uv = clamp(at.xy / max(at.w, 0.001), -0.995, 0.995) * 0.5 + 0.5;
    gl_FragColor = vec4(texture2D(room, uv).rgb * 0.82 * mix(1.0, dim, inside), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

interface Mirror {
  material: ShaderMaterial;
  camera: PerspectiveCamera;
  picture: WebGLRenderTarget;
}

/** Real reflections for the three mirrors: one wide picture out of each mirror, taken whenever the scene changes. */
export function createMirrors(renderer: WebGLRenderer, scene: Scene, width: number) {
  const mirrors = new Map<string, Mirror>();
  return {
    material(part: string) {
      let mirror = mirrors.get(part);
      if (!mirror) {
        const { cabin, box } = ROOMS[part];
        const picture = new WebGLRenderTarget(width, width / 2, { type: HalfFloatType, samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
        const material = new ShaderMaterial({
          vertexShader,
          fragmentShader,
          // From the driver's seat the lens is opened for the dark cabin. The world outside must not get brighter with it.
          uniforms: { room: { value: picture.texture }, toPicture: { value: new Matrix4() }, low: { value: box.min }, high: { value: box.max }, inside, aim: { value: new Matrix3() }, dim: { value: cabin ? 1 : 0.45 } },
        });
        // 71 degrees high and twice as wide as high: about 110 degrees across.
        mirror = { material, picture, camera: new PerspectiveCamera(71, 2, 0.03, 30) };
        mirrors.set(part, mirror);
      }
      return mirror.material;
    },
    /** The pictures need their own version of every material. Built ahead, without holding up the page. */
    async prepare(camera: PerspectiveCamera) {
      const [mirror] = mirrors.values();
      if (!mirror) return;
      renderer.setRenderTarget(mirror.picture);
      const built = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      await built;
    },
    /** exposure: of the lens outside and in the cabin, so the wall behind the windows keeps the brightness it has on the page. */
    capture(car: Object3D, wall: string, exposure: { outside: number; cabin: number }) {
      const before = inside.value;
      for (const [part, { material, camera, picture }] of mirrors) {
        const own = car.children.find(({ name }) => name === part);
        if (!own) continue;
        const glass = new Box3();
        const facing = new Vector3();
        const n = new Vector3();
        own.updateWorldMatrix(true, true);
        own.traverse((object) => {
          if (!(object instanceof Mesh) || object.material !== material) return;
          glass.expandByObject(object);
          const normals = object.geometry.getAttribute('normal');
          for (let i = 0; i < normals.count; i++) facing.add(n.fromBufferAttribute(normals, i));
        });
        glass.getCenter(camera.position);
        facing.normalize();
        if (!ROOMS[part].cabin) {
          // A fifth of the way in from the inner edge the driver sees the rear arch. That settles how far the glass is turned out.
          const side = Math.sign(camera.position.x);
          const spot = camera.position.clone();
          spot.x -= side * (glass.max.x - glass.min.x) * 0.3;
          const from = spot.clone().sub(DRIVER).normalize();
          const to = FLANK.clone();
          to.x *= side;
          const set = to.sub(spot).normalize().sub(from).normalize();
          const turn = new Quaternion().setFromUnitVectors(facing, set);
          (material.uniforms.aim.value as Matrix3).setFromMatrix4(new Matrix4().makeRotationFromQuaternion(turn));
          facing.copy(set);
        }
        camera.lookAt(facing.add(camera.position));
        camera.updateMatrixWorld();
        (material.uniforms.toPicture.value as Matrix4).multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        const { cabin } = ROOMS[part];
        inside.value = cabin ? 1 : 0;
        scene.background = new Color(wall).multiplyScalar(1 / (cabin ? exposure.cabin : exposure.outside));
        own.visible = false;
        renderer.setRenderTarget(picture);
        renderer.render(scene, camera);
        own.visible = true;
      }
      renderer.setRenderTarget(null);
      scene.background = null;
      inside.value = before;
    },
  };
}
