import { Box3, MathUtils, type PerspectiveCamera, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import cameras from './cameras.json';

export type ViewName = keyof typeof cameras;
interface Lens {
  position: number[];
  target: number[];
  fov: number;
  aspect?: number;
}
/** upright: the camera for a tall screen. */
const PRESETS: Record<ViewName, Lens & { upright?: Lens }> = cameras;
const inCabin = (name: ViewName) => name === 'cabin' || name === 'seats';
export const isView = (name: string | null): name is ViewName => name !== null && name in cameras;

const MIN_CAMERA_HEIGHT = 0.08;
const TARGET_LIMITS = new Box3(new Vector3(-0.8, 0.1, -1.8), new Vector3(0.8, 1.3, 1.8));
// The car plus the closest the camera may come to it. Orbit targets always lie inside.
const KEEP_OUT = new Box3(new Vector3(-1.15, -1, -2.15), new Vector3(1.15, 1.7, 2.15));
/** Room for a head in the cabin. A camera in here turns on the spot instead of circling, so it can never leave the car. */
const CABIN = new Box3(new Vector3(-0.55, 0.6, -1.1), new Vector3(0.55, 1.27, 0.35));
const LOOK = { up: MathUtils.degToRad(50), down: MathUtils.degToRad(-60), speed: 1.5, narrowest: 24 };
const WIDEST = cameras.cabin.upright.fov;
const TRAVEL_MS = 750;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

interface Pose {
  target: Vector3;
  offset: Spherical;
  fov: number;
  aspect: number;
  /** The frame always spans the width of the screen, however tall it is. */
  fill: boolean;
  /** Pixels at the foot of the screen that belong to the buttons: the frame ends above them. */
  foot: number;
}

/** Distance from the orbit target to the edge of the keep-out box, towards the camera. */
function closest(target: Vector3, position: Vector3) {
  const direction = position.clone().sub(target).normalize();
  const exits = (['x', 'y', 'z'] as const).map((k) => {
    const edge = direction[k] > 0 ? KEEP_OUT.max[k] : KEEP_OUT.min[k];
    return direction[k] ? (edge - target[k]) / direction[k] : Infinity;
  });
  return Math.min(...exits);
}

/** Points on the outline of the car, right half: the corners of nose and tail are round, the mirrors stand out. x, y, z in metres. */
const OUTLINE = [[0.4, 0.3, 1.97], [0.8, 0.25, 1.72], [0.87, 0.35, 1.25], [0.87, 0.35, -1.2], [0.77, 0.4, -1.65], [0.45, 0.4, -1.83], [0.94, 0.95, 0.5], [0.55, 1.4, -0.1], [0.53, 1.37, -1.54], [0.66, 0.02, 1.35], [0.8, 0.02, 1.25], [0.8, 0.02, -1.25]]
  .flatMap(([x, y, z]) => [new Vector3(x, y, z), new Vector3(-x, y, z)]);
/** Halfway between nose and tail. */
const MIDDLE = 0.07;
/** How much of the width of the screen the car fills. */
const ACROSS = 0.94;
/** Kept free on a tall screen, in pixels: over the car, and under it for the buttons. */
const FREE = { top: 20, bottom: 132 };

/** On a phone on its side the buttons take a fifth of the height. There the picture makes room for them. */
const LOW = { height: 480, foot: 74 };

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

export function createViews(camera: PerspectiveCamera, canvas: HTMLCanvasElement, invalidate: () => void, onView: (view: ViewName) => void) {
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxDistance = 16;
  controls.rotateSpeed = 0.7;

  let pose: Pose;
  let travel: { from: Pose; to: Pose; start: number; turn: { eye: Vector3; yaw: number; pitch: number } | null } | null = null;
  // Preset cameras are shown exactly as written. The orbit limits only apply once the user takes over.
  let orbiting = false;
  let inside = false;
  // Where the head should point (yaw and pitch) and with what lens. The camera follows softly.
  const look = { yaw: 0, pitch: 0, fov: 60 };
  let shown: ViewName | null = null;
  // The preset a free view started from. Its frame is the measure for how far the user zoomed in or out.
  let measure: ViewName = 'front34';
  let tall = false;
  // On a tall screen the whole car stays in the picture while it turns. zoom is what the fingers add to that distance.
  let follow: { zoom: number; pinched: boolean; distance: number } | null = null;

  const size = () => ({ width: canvas.clientWidth || innerWidth, height: canvas.clientHeight || innerHeight });
  const isTall = () => size().width / size().height < 0.8;
  /** The distance at which the car just fits, seen from where the camera is now. */
  const fitting = () => {
    const back = camera.position.clone().sub(controls.target).normalize();
    const right = new Vector3(0, 1, 0).cross(back);
    if (right.lengthSq() < 1e-6) right.setFromMatrixColumn(camera.matrix, 0);
    right.normalize();
    const up = back.clone().cross(right);
    const half = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    const middle = Math.max(canvas.clientHeight / 2, FREE.bottom * 2);
    const [above, below] = [1 - FREE.top / middle, 1 - FREE.bottom / middle];
    return Math.max(...OUTLINE.map((point) => {
      const p = point.clone().sub(controls.target);
      return p.dot(back) + Math.max(Math.abs(p.dot(right)) / (half * camera.aspect * ACROSS), p.dot(up) / (half * above), -p.dot(up) / (half * below));
    }));
  };
  /** From above, a tall screen shows the car between its upper edge and the buttons. */
  const fromAbove = (pose: Pose): Pose => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return pose;
    const pixels = Math.min((height - FREE.top - FREE.bottom) / 3.86, (width * 0.94) / 1.96);
    const half = Math.tan(MathUtils.degToRad(pose.fov) / 2) * pose.aspect;
    const offset = pose.offset.clone();
    // The outline of the car lies about 0.75 m above the floor.
    offset.radius = width / 2 / pixels / half + 0.75 - pose.target.y;
    const shift = (FREE.bottom - FREE.top) / 2 / pixels;
    return { ...pose, offset, target: new Vector3(0, pose.target.y, MIDDLE - shift) };
  };
  const read = (name: ViewName, upended = isTall()): Pose => {
    const preset = PRESETS[name];
    // A tall screen gets its own camera: closer to the nose or tail outside, aimed at the driver inside.
    const upright = upended ? preset.upright : undefined;
    const { position, target, fov, aspect = 0 } = upright ?? preset;
    const centre = new Vector3().fromArray(target);
    const pose = { target: centre, offset: new Spherical().setFromVector3(new Vector3().fromArray(position).sub(centre)), fov, aspect, fill: !!upright && aspect > 0, foot: !inCabin(name) && size().height < LOW.height && !upended ? LOW.foot : 0 };
    return upright && name === 'top' ? fromAbove(pose) : pose;
  };

  const enter = (state: boolean) => {
    inside = state;
    controls.enabled = !state;
  };

  /** A phone turned on its side: same direction and same zoom, but the lens and distance that show the whole car on the new screen. */
  const reframe = () => {
    const before = read(measure, !tall);
    const { theta, phi } = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const direction = new Vector3().setFromSphericalCoords(1, phi, theta);
    const next: ViewName = direction.y > 0.85 ? 'top' : Math.abs(direction.x) > 1.6 * Math.abs(direction.z) ? 'side' : direction.z > 0 ? 'front34' : 'rear34';
    const after = read(next, tall);
    const target = after.target.clone().add(controls.target).sub(before.target).clamp(TARGET_LIMITS.min, TARGET_LIMITS.max);
    const radius = (after.offset.radius * camera.position.distanceTo(controls.target)) / before.offset.radius;
    applyPose({ ...after, target, offset: new Spherical(radius, phi, theta) });
    measure = next;
  };

  /** Direction of view of the camera now, as yaw and pitch. */
  const heading = () => {
    const d = controls.target.clone().sub(camera.position).normalize();
    return { yaw: Math.atan2(d.x, d.z), pitch: Math.asin(MathUtils.clamp(d.y, -1, 1)) };
  };

  /** Keep the whole preset frame visible: a narrower window widens the lens instead of cropping. */
  const applyLens = () => {
    const { width, height } = size();
    // The lens draws the frame above the foot, and the picture simply runs on below it.
    camera.aspect = width / (height - pose.foot);
    if (pose.foot) camera.setViewOffset(width, height - pose.foot, 0, 0, width, height);
    else camera.clearViewOffset();
    const half = Math.tan(MathUtils.degToRad(pose.fov) / 2);
    const wide = MathUtils.radToDeg(2 * Math.atan(half * Math.max(pose.fill ? 0 : 1, pose.aspect / camera.aspect)));
    // In the cabin that would end in a fisheye on a tall screen. There the sides may be cut.
    camera.fov = inside ? Math.min(wide, 78) : wide;
    camera.updateProjectionMatrix();
  };

  const applyPose = (next: Pose) => {
    pose = next;
    controls.target.copy(pose.target);
    camera.position.setFromSpherical(pose.offset).add(pose.target);
    camera.lookAt(pose.target);
    applyLens();
  };

  const takeOver = () => {
    travel = null;
    orbiting = true;
    shown = null;
    onView('free');
    invalidate();
  };
  controls.addEventListener('start', takeOver);
  controls.addEventListener('change', invalidate);

  /** Turn the head, in radians. zoom above 1 narrows the lens. False while the camera is still on its way into the car. */
  const turnHead = (left: number, up: number, zoom = 1) => {
    if (travel) return;
    if (!orbiting) {
      Object.assign(look, heading(), { fov: pose.fov });
      takeOver();
    }
    look.yaw += left;
    look.pitch = MathUtils.clamp(look.pitch + up, LOOK.down, LOOK.up);
    look.fov = MathUtils.clamp(look.fov / zoom, LOOK.narrowest, WIDEST);
    invalidate();
  };
  const fingers = new Map<number, { x: number; y: number }>();
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (!inside) return;
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  canvas.addEventListener('pointermove', (event) => {
    const last = fingers.get(event.pointerId);
    if (!last) return;
    const before = fingers.size === 2 ? spread() : 0;
    const [dx, dy] = [event.clientX - last.x, event.clientY - last.y];
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!inside) return;
    if (before) turnHead(0, 0, spread() / before);
    else if (fingers.size === 1) {
      // The picture follows the hand, at any lens.
      const each = (MathUtils.degToRad(camera.fov) / canvas.clientHeight) * LOOK.speed;
      turnHead(dx * each, dy * each);
    }
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(end, (event) => fingers.delete(event.pointerId));
  canvas.addEventListener('wheel', (event) => {
    if (!inside) return;
    event.preventDefault();
    turnHead(0, 0, Math.exp(MathUtils.clamp(-event.deltaY, -80, 80) * 0.002));
  }, { passive: false });

  return {
    /** Any camera, for pictures next to a photo: position, target, lens. */
    place([x, y, z, tx, ty, tz, fov]: number[]) {
      const target = new Vector3(tx, ty, tz);
      enter(CABIN.containsPoint(new Vector3(x, y, z)));
      orbiting = false;
      travel = null;
      applyPose({ target, offset: new Spherical().setFromVector3(new Vector3(x, y, z).sub(target)), fov, aspect: 0, fill: false, foot: 0 });
      follow = null;
      shown = null;
      onView('free');
      invalidate();
    },
    go(name: ViewName, instant = false) {
      // Drop what is left of the last drag so it does not leak into the new view.
      controls.enableDamping = false;
      if (orbiting && !inside) controls.update();
      controls.enableDamping = true;
      orbiting = false;
      follow = null;
      shown = name;
      measure = name;

      const to = read(name);
      const turn = inside && inCabin(name) ? { eye: camera.position.clone(), ...heading() } : null;
      enter(inCabin(name));
      if (instant || reducedMotion.matches) {
        travel = null;
        applyPose(to);
      } else {
        const offset = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
        const round = to.offset.theta - offset.theta;
        offset.theta += Math.round(round / (2 * Math.PI)) * 2 * Math.PI;
        travel = { from: { ...pose, target: controls.target.clone(), offset }, to, start: performance.now(), turn };
      }
      onView(name);
      invalidate();
    },
    /** Keyboard orbit, in radians and zoom steps. */
    nudge(left: number, up: number, zoom: number) {
      if (inside) {
        // The arrows point where to look.
        turnHead(left, up, 1.1 ** zoom);
        return;
      }
      takeOver();
      if (left) controls.rotateLeft(left);
      if (up) controls.rotateUp(up);
      if (zoom > 0) controls.dollyIn(0.9);
      if (zoom < 0) controls.dollyOut(0.9);
    },
    resize() {
      // Turning a phone may call for the other camera of the same view.
      if (pose) pose.foot = !inside && !isTall() && size().height < LOW.height && (pose.aspect > 0) ? LOW.foot : 0;
      const turned = tall !== isTall();
      tall = isTall();
      follow = null;
      if (shown && (!travel || turned)) {
        travel = null;
        applyPose(read(shown));
      } else if (turned && orbiting && !inside && PRESETS[measure].upright) {
        reframe();
        // Back on the tall screen the whole car comes into view.
        if (tall) follow = { zoom: 1, pinched: false, distance: camera.position.distanceTo(controls.target) };
      }
      else applyLens();
    },
    /** Advance one frame. */
    update(now: number) {
      if (travel) {
        const { from, to, start, turn } = travel;
        const t = ease(MathUtils.clamp((now - start) / TRAVEL_MS, 0, 1));
        const mix = (a: number, b: number) => MathUtils.lerp(a, b, t);
        if (turn && t < 1) {
          // From the dash to the seats: turn the head. Swinging round would lead through the door.
          const d = to.offset;
          const round = d.theta + Math.PI - turn.yaw;
          const yaw = turn.yaw + (round - Math.round(round / (2 * Math.PI)) * 2 * Math.PI) * t;
          const pitch = mix(turn.pitch, d.phi - Math.PI / 2);
          const eye = turn.eye.clone().lerp(new Vector3().setFromSpherical(d).add(to.target), t);
          const target = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).add(eye);
          applyPose({ target, offset: new Spherical().setFromVector3(eye.sub(target)), fov: mix(from.fov, to.fov), aspect: mix(from.aspect, to.aspect), fill: false, foot: to.foot });
        } else applyPose({
          target: from.target.clone().lerp(to.target, t),
          offset: new Spherical(mix(from.offset.radius, to.offset.radius), mix(from.offset.phi, to.offset.phi), mix(from.offset.theta, to.offset.theta)),
          fov: mix(from.fov, to.fov),
          aspect: mix(from.aspect, to.aspect),
          fill: to.fill,
          foot: mix(from.foot, to.foot),
        });
        if (t === 1) travel = null;
        invalidate();
      } else if (orbiting) {
        if (inside) {
          // Sitting in the car: the head stays where it is and only turns.
          const now = heading();
          const left = [look.yaw - now.yaw, look.pitch - now.pitch, look.fov - pose.fov];
          left[0] = Math.atan2(Math.sin(left[0]), Math.cos(left[0]));
          const done = Math.abs(left[0]) + Math.abs(left[1]) < 0.0005 && Math.abs(left[2]) < 0.02;
          const share = done || reducedMotion.matches ? 1 : 0.3;
          const yaw = now.yaw + left[0] * share;
          const pitch = now.pitch + left[1] * share;
          const eye = camera.position.clone();
          const target = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).add(eye);
          applyPose({ ...pose, target, offset: new Spherical().setFromVector3(eye.sub(target)), fov: pose.fov + left[2] * share });
          if (!done) invalidate();
          return;
        }
        const whole = tall && pose.fill;
        controls.maxDistance = whole ? 24 : 16;
        const reach = camera.position.distanceTo(controls.target);
        if (whole && !follow) {
          const zoom = reach / fitting();
          follow = { zoom, pinched: zoom < 0.8, distance: reach };
        } else if (whole && follow && Math.abs(reach / follow.distance - 1) > 0.0005) {
          // The controls move the camera as soon as the fingers do, between two frames.
          follow.zoom = MathUtils.clamp((follow.zoom * reach) / follow.distance, 0.3, 1.6);
          follow.pinched = true;
        }
        controls.target.clamp(TARGET_LIMITS.min, TARGET_LIMITS.max);
        const lowest = (MIN_CAMERA_HEIGHT - controls.target.y) / camera.position.distanceTo(controls.target);
        controls.maxPolarAngle = Math.acos(MathUtils.clamp(lowest, -1, 1));
        controls.minDistance = closest(controls.target, camera.position);
        controls.update();
        if (whole && follow) {
          const share = reducedMotion.matches ? 1 : 0.14;
          // Whoever zoomed in looks at a detail: leave the target alone there.
          const detail = follow.zoom < 0.85;
          const [x, z] = detail ? [0, 0] : [controls.target.x * share, (controls.target.z - MIDDLE) * share];
          controls.target.x -= x;
          controls.target.z -= z;
          camera.position.x -= x;
          camera.position.z -= z;
          if (!follow.pinched) follow.zoom += (1 - follow.zoom) * share;
          const back = camera.position.clone().sub(controls.target).normalize();
          const distance = Math.max(fitting() * follow.zoom, closest(controls.target, camera.position));
          camera.position.copy(controls.target).addScaledVector(back, distance);
          follow.distance = distance;
          if (Math.abs(x) + Math.abs(z) > 0.0005 || (!follow.pinched && Math.abs(1 - follow.zoom) > 0.0005)) invalidate();
        }
        camera.position.y = Math.max(camera.position.y, MIN_CAMERA_HEIGHT);
        if (follow) follow.distance = camera.position.distanceTo(controls.target);
      }
    },
  };
}
