import { NeutralToneMapping, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { base, config, createCar, loadManifest, paintMaterial, slots } from './car';
import { createFinish, inside, shade } from './finish';
import { createGapClosers, createGapLines } from './gaps';
import { createMirrors, isMirror } from './mirrors';
import { addRow } from './setup';
import { createGround, createLights, type Light, LIGHTS } from './studio';
import { createViews, isView, type ViewName } from './views';
import type { Stripes } from './zebra';

declare global {
  interface Window {
    /** Set once everything is loaded and drawn. Screenshot tools wait for it. */
    __ready?: boolean;
    /** Load times in ms, triangles, draw calls, and a frame rate test. */
    __stats?: Record<string, unknown> & { spin?: (frames?: number) => Promise<number> };
  }
}

const NONE = 'none';
/** How much further the lens opens in the dark cabin. */
const CABIN_LENS = 1.2;
/** Set when the graphics chip gave up while the sharpest picture was up. From then on this tab draws no finer than 2. */
const NOT_SHARP = 'not-sharp';
const remember = (key: string) => { try { sessionStorage.setItem(key, '1'); } catch { /* private window */ } };
const recall = (key: string) => { try { return sessionStorage.getItem(key) !== null; } catch { return false; } };
const params = new URLSearchParams(location.search);
const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = element<HTMLCanvasElement>('stage');
const loading = element('loading');
const bar = element('bar');
const viewButtons = [...bar.querySelectorAll<HTMLButtonElement>('[data-view]')];

if (params.get('ui') === '0') document.documentElement.classList.add('bare');

function fail(title: string, help: string) {
  const box = element('fatal');
  const strong = document.createElement('strong');
  strong.textContent = title;
  box.replaceChildren(strong, help);
  box.hidden = false;
  loading.hidden = true;
  canvas.hidden = true;
}

function createRenderer() {
  try {
    return new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
}

async function start() {
  const renderer = createRenderer();
  if (!renderer) {
    fail('This browser cannot show 3D', 'Turn on hardware acceleration or WebGL, or open this page in another browser.');
    return;
  }
  // Phones drop the GPU context in the background. The light is captured once, so start over.
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  canvas.addEventListener('webglcontextlost', () => ratio > 2 && remember(NOT_SHARP));

  document.title = config.name;
  element('name').textContent = config.name;

  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  const lights = createLights(renderer);
  const camera = new PerspectiveCamera(20, 1, 0.05, 60);

  let frame = 0;
  let exposure = 1;
  const draw = () => {
    // The cabin is dark. Open the lens while the camera is in it, like an eye would.
    const { x, y, z } = camera.position;
    const into = Math.min(1, Math.max(0, 1 - Math.max(Math.abs(x) - 0.5, Math.abs(z + 0.3) - 0.8, y - 1.25, 0.5 - y) / 0.25));
    inside.value = into;
    // Follows the camera itself, not the name of the view: after a drag the view is free, but still inside.
    document.documentElement.toggleAttribute('data-inside', into > 0.5);
    shade.value = 1 - 0.35 * into;
    renderer.toneMappingExposure = exposure * (1 + CABIN_LENS * into);
    renderer.render(scene, camera);
  };
  // Thin gaps between panels break up into dots when a pixel is wider than they are. Once the car stands still it is drawn finer:
  // twice the size on a plain screen, every pixel of a phone.
  const finest = recall(NOT_SHARP) ? 2 : Math.min(Math.max(devicePixelRatio, 2), 3);
  let settle = 0;
  let ratio = 0;
  const setRatio = (next: number) => {
    if (next === ratio) return;
    ratio = next;
    renderer.setPixelRatio(next);
  };
  const still = () => {
    setRatio(finest);
    draw();
  };
  const invalidate = () => {
    setRatio(Math.min(devicePixelRatio, 2));
    clearTimeout(settle);
    if (ratio < finest) settle = window.setTimeout(still, 200);
    frame ||= requestAnimationFrame((now) => {
      frame = 0;
      views.update(now);
      draw();
    });
  };
  const views = createViews(camera, canvas, invalidate, (view) => {
    for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view));
    document.documentElement.dataset.view = view;
  });
  const requested = params.get('view');
  views.go(isView(requested) ? requested : 'front34', true);
  // ?camera=x,y,z,tx,ty,tz,fov in metres and degrees, for pictures next to a photo.
  const placed = params.get('camera')?.split(',').map(Number);
  if (placed?.length === 7 && placed.every(Number.isFinite)) views.place(placed);

  new ResizeObserver(() => {
    setRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight, false);
    views.resize();
    // Setting the size clears the canvas, so draw now rather than on the next frame.
    draw();
    invalidate();
  }).observe(document.documentElement);

  // ?lite=1 shows on a computer what a phone gets: fewer triangles, smaller livery pictures.
  const phone = params.has('lite') || matchMedia('(pointer: coarse)').matches || renderer.capabilities.maxTextureSize < 8192;
  const manifest = await loadManifest(phone);
  // Whoever opens the page in the cabin needs all of it at once. Otherwise the car shows first and the cabin follows.
  const straightIn = requested === 'cabin' || requested === 'seats' || !!placed;
  const mirrors = createMirrors(renderer, scene, phone ? 1536 : 2048);
  const finish = createFinish(manifest, base, {
    paint: paintMaterial,
    large: !phone,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    onTexture: invalidate,
    outside: !straightIn,
    special: (part, material) => (isMirror(part, material) ? mirrors.material(part) : null),
  });
  const car = createCar(manifest, phone, finish.apply);
  for (const slot of Object.keys(slots)) {
    const wanted = params.get(slot);
    if (wanted === NONE) car.chosen[slot] = null;
    else if (wanted && slots[slot].options[wanted]) car.chosen[slot] = wanted;
  }
  const progress = (part: number, from = 0, to = 1) => {
    const share = from + part * (to - from);
    loading.textContent = `Loading ${Math.round(share * 100)}%`;
    loading.style.setProperty('--done', String(share));
  };
  progress(0);
  const missing = await car.loadAll('outside', (share) => progress(share, 0, straightIn ? 0.6 : 1));
  if (straightIn) missing.push(...(await car.loadAll('cabin', (share) => progress(share, 0.6, 1))));
  car.show();
  if (!car.group.children.length) throw new Error('No part loaded');
  await finish.textures();
  // The browser now builds the materials, which can take seconds the first time. A full bar would look stuck.
  loading.textContent = 'Preparing the car';
  loading.classList.add('busy');
  const downloaded = performance.now();
  finish.report();
  scene.add(car.group, createGround(base + manifest.ground.file, manifest.ground.size, invalidate));
  if (phone) scene.add(createGapClosers(manifest.lines, finish.close), createGapLines(manifest.lines));

  // The first picture for the mirrors is taken once the car is on screen: it doubles the materials to build.
  let shown = false;
  const reflect = () => {
    if (!shown) return;
    const wall = getComputedStyle(document.documentElement).getPropertyValue('--wall').trim();
    mirrors.capture(car.group, wall, { outside: exposure, cabin: exposure * (1 + CABIN_LENS) });
  };
  let light: Light = 'studio';
  const setLight = (next: Light) => {
    light = next;
    scene.environment = lights(light);
    exposure = light === 'studio' ? 1.1 : 1;
    document.documentElement.dataset.light = light;
    reflect();
    invalidate();
  };
  setLight(LIGHTS.find((name) => name === params.get('light')) ?? 'studio');

  let stripes: Stripes | null = null;
  const setStripes = (next: Stripes | null) => {
    stripes = next;
    finish.setStripes(next);
    invalidate();
  };
  // ?zebra=1 shows the fine stripes, ?zebra=wide the wide ones.
  const wanted = params.get('zebra');
  setStripes(wanted === 'wide' ? 'wide' : wanted === '1' ? 'fine' : null);

  const rows = element('setup-rows');
  for (const [slot, { label, picker, options }] of Object.entries(slots)) {
    if (!picker) continue;
    addRow(rows, {
      label,
      value: car.chosen[slot] ?? NONE,
      choices: [...Object.entries(options).map(([value, option]) => ({ value, label: option.label, missing: !car.exists(slot, value) })), { value: NONE, label: 'None' }],
      onChange: async (value) => {
        await car.choose(slot, value === NONE ? null : value);
        finish.setStripes(stripes);
        reflect();
        invalidate();
      },
    });
  }
  addRow<Light>(rows, { label: 'Light', value: light, choices: [{ value: 'studio', label: 'Studio' }, { value: 'workshop', label: 'Workshop' }], onChange: setLight });
  const showStripes = addRow<Stripes | 'none'>(rows, {
    label: 'Stripes',
    value: stripes ?? NONE,
    choices: [{ value: 'none', label: 'Off' }, { value: 'fine', label: 'Fine' }, { value: 'wide', label: 'Wide' }],
    onChange: (value) => setStripes(value === NONE ? null : value),
  });

  const setup = element('setup');
  const toggle = element<HTMLButtonElement>('setup-toggle');
  const open = (state: boolean) => {
    toggle.setAttribute('aria-expanded', String(state));
    toggle.textContent = state ? 'Close' : 'Setup';
    setup.classList.toggle('open', state);
  };
  toggle.addEventListener('click', () => open(toggle.getAttribute('aria-expanded') !== 'true'));
  // On a phone the sheet covers the car, so a touch on the car puts it away.
  canvas.addEventListener('pointerdown', () => phone && open(false));

  // Until the cabin has arrived the camera stays outside and says so, then it goes in.
  let cabinHere = straightIn;
  let next: ViewName | null = null;
  const goTo = (view: ViewName) => {
    next = !cabinHere && (view === 'cabin' || view === 'seats') ? view : null;
    document.documentElement.toggleAttribute('data-waiting', next !== null);
    if (!next) views.go(view);
  };
  for (const button of viewButtons) button.addEventListener('click', () => goTo(button.dataset.view as ViewName));
  addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const view = viewButtons[Number(event.key) - 1];
    if (view) goTo(view.dataset.view as ViewName);
    else if (event.key === 'Escape') open(false);
    else if (event.key.toLowerCase() === 'r' && !event.repeat) {
      setStripes(stripes ? null : 'fine');
      showStripes(stripes ?? NONE);
    }
  });
  const turn = Math.PI / 36;
  const keys: Record<string, [left: number, up: number, zoom: number]> = {
    ArrowLeft: [turn, 0, 0],
    ArrowRight: [-turn, 0, 0],
    ArrowUp: [0, turn, 0],
    ArrowDown: [0, -turn, 0],
    '+': [0, 0, 1],
    '=': [0, 0, 1],
    '-': [0, 0, -1],
  };
  canvas.addEventListener('keydown', (event) => {
    const move = keys[event.key];
    if (!move || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    views.nudge(...move);
  });

  await renderer.compileAsync(scene, camera);
  draw();
  loading.hidden = true;
  bar.hidden = false;
  setup.hidden = false;
  const report = () => {
    if (!missing.length) return;
    const note = element('missing');
    note.textContent = missing.length === 1 ? '1 part did not load. Reload the page.' : `${missing.length} parts did not load. Reload the page.`;
    note.hidden = false;
  };
  document.documentElement.classList.add('loaded');
  const shownAt = Math.round(performance.now());
  /** The parts behind the glass, their pictures and the mirrors, while the car can already be turned. */
  const finishCabin = async () => {
    if (!straightIn) {
      loading.textContent = 'Loading the cabin';
      loading.className = 'ui busy cabin';
      loading.hidden = false;
      missing.push(...(await car.loadAll('cabin', () => {})));
      await finish.cabinTextures();
      await renderer.compileAsync(car.waiting, camera, scene);
      car.show();
      // Stripes may have been switched on in the meantime.
      finish.setStripes(stripes);
      loading.hidden = true;
      cabinHere = true;
      if (next) goTo(next);
      invalidate();
    }
    report();
    await mirrors.prepare(camera);
    shown = true;
    reflect();
    invalidate();
  };
  const cabin = finishCabin();
  window.__stats = {
    downloaded: Math.round(downloaded),
    ready: shownAt,
    standIns: manifest.parts.filter(({ mock }) => mock).map(({ name }) => name),
    /** Turns the car for a number of frames and gives the average time of one, finished on the graphics chip. */
    spin: async (frames = 60) => {
      clearTimeout(settle);
      setRatio(Math.min(devicePixelRatio, 2));
      const gl = renderer.getContext();
      const pixel = new Uint8Array(4);
      const from = performance.now();
      for (let i = 0; i < frames; i++) {
        car.group.rotation.y = (i / frames) * 2 * Math.PI;
        draw();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      }
      const each = (performance.now() - from) / frames;
      car.group.rotation.y = 0;
      invalidate();
      return each;
    },
  };
  void cabin.then(() => {
    draw();
    Object.assign(window.__stats!, { complete: Math.round(performance.now()), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, programs: renderer.info.programs?.length });
  });
  // Two frames: one to draw, one for the browser to put it on screen. Then let the fade in finish.
  requestAnimationFrame(() =>
    requestAnimationFrame(async () => {
      await cabin;
      clearTimeout(settle);
      still();
      await Promise.allSettled(canvas.getAnimations().map((animation) => animation.finished));
      window.__ready = true;
    }),
  );
}

start().catch((error: unknown) => {
  console.error(error);
  fail('The car did not load', 'Reload the page. If that does not help, check that public/packed is complete.');
});
