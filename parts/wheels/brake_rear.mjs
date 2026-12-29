// Rear brake: TRW single piston floating caliper painted red, its bracket, blue Endless pads, plain 280 mm disc.
// Disc, hat and places from the scans, shapes from the photos.
import { append, box2, curve, empty, filleted, lathe, outlineProfile, RAD, raised, rmax, rmin, taper } from '../corner/wheel_kit.mjs';
import { text } from '../corner/wheel_text.mjs';
import { ripple } from './brake_front.mjs';
import { bar, hexagon, join, path, solid, stand, tube } from './parts.mjs';

// Caliper frame: X out along its middle radius, Y up along the disc edge, t outboard. The caliper stands behind the axle, 11.8 degrees below level.
const TILT = 11.8 * RAD, C = Math.cos(TILT), S = Math.sin(TILT);
const fit = (m) => { const r = (a) => { const o = []; for (let i = 0; i < a.length; i += 3) o.push(-(a[i] * C + a[i + 1] * S), -a[i] * S + a[i + 1] * C, a[i + 2]); return o; }; return { ...m, pos: r(m.pos), nor: r(m.nor) }; };

const WIDE = curve([[-120, 27], [-66, 29], [-56, 33], [-42, 39.5], [-24, 44.5], [0, 46.4], [40, 46.6]], 3);
const SKIN = curve([[-120, 164], [-70, 167.4], [-55, 169], [-35, 170], [0, 170], [40, 169.4]], 4);
function body(X, Y, t) {
  const y = Math.abs(Y), side = (y - WIDE.f(t)) / Math.sqrt(1 + WIDE.d(t) ** 2), skin = X - SKIN.f(t) + (Y / 47) ** 2 * 4.5;
  let d = rmax(rmax(rmax(skin, side, 12), t - 36.6, 18), Math.max(145.5 - X, -64 - t), 2); // bridge over the disc
  let fingers = rmax(rmax(rmax(X - 169 + (Y / 47) ** 2 * 4.5, y - 44.6, 10), 112.6 - X, 7), Math.max(17.4 - t, t - 36.6 + 0.3 * Math.max(0, 134 - X) + 0.35 * Math.max(0, y - 34)), 5.5); // the finger tips fall away
  fingers = rmax(fingers, -taper(X, Y, 121, 0, 60, 0, 22.8, 25), 4);
  d = rmin(d, fingers, 2);
  d = rmin(d, rmax(rmax(Math.hypot(X - 129, Y) - 25, t + 19, 3), -101 - t, 4), 9); // piston housing
  d = rmin(d, rmax(taper(X, y, 137, 20, 139, 60, 15, 11), Math.abs(t + 68) - 6, 3), 6); // ears for the guide pins
  // channel down the middle, the long window, two shallow dimples, a flat pad for the maker's name
  d = rmax(d, -rmax(rmax(y - 12.5 + (170 - X) * 0.25, 163 - X, 3), Math.max(t - 11, -58 - t), 5), 3.5);
  d = rmax(d, -rmax(box2(Y, t + 17.5, 9.6, 22, 9.4), 130 - X, 2), 2.6);
  d = rmax(d, -(Math.hypot(X - 176, y - 30, t - 15) - 11.4), 1.2);
  return rmax(d, -rmax(box2(Y, t - 21, 7, 11, 2), 168 - X, 0.6), 0.8);
}
function bracket(X, Y, t) {
  const y = Math.abs(Y), outer = box2(X - 124, Y, 28.5, 70.8, 10), inner = box2(X - 135, Y, 31, 51.5, 8);
  const bow = 5 * Math.cos(Math.min(y / 58, 1) * (Math.PI / 2)); // the bar on the hub side bends outward in the middle
  let front = rmax(rmax(box2(X - 124.5, Y, 24.5, 70.8, 10), 97.5 + bow - X, 3), -box2(X - 141 - bow, Y, 35, 51.5, 8), 3.5); front = rmax(front, Math.max(21.8 - t, t - 35.6 + Math.max(0, y - 55) * 0.5), 3); // the frame that shows round the pad
  const arms = rmax(rmax(box2(X - 138.4, y - 60.2, 9.6, 10.2, 5), Math.abs(t + 0.6) - 35.2, 4), 129 - X, 2);
  front = rmin(front, rmax(arms, t - 34 + Math.max(0, y - 55) * 0.5, 4), 3);
  const back = rmax(rmax(outer, -box2(X - 140, Y, 26, 48, 6), 4), Math.abs(t + 30.5) - 6, 2);
  let d = rmin(front, back, 3);
  d = rmax(d, Math.min(143.2 - Math.hypot(X, Y), 11.5 - Math.abs(t + 6)), 0.8); // room for the disc
  return rmax(d, y - 70.6 + Math.max(0, X - 141) * 0.5, 3);
}
const plate = (X, Y, t) => { const y = Math.abs(Y); return rmax(rmin(box2(X - 126.5, Y, 20, 46.5, 7), box2(X - 125, y - 46, 6.5, 6.8, 1.5), 2), Math.abs(t - 14.2) - 2.9, 0.7); };
const backPlate = (X, Y, t) => plate(X, Y, -11.5 - t);
const lining = (X, Y, t) => rmax(box2(X - 125, Y, 15.5, 42, 5), Math.min(Math.abs(t - 5) - 6, Math.abs(t + 16) - 5.2), 0.5);
const box = [92, 176, -74, 74, -104, 40];

/** Lettering in the caliper frame. On the right side the caliper is mirrored, so words run the other way to stay readable. */
function words(right) {
  const way = right ? -1 : 1, o = { height: 0.5, bevel: 0.18, sink: 0.6, edge: 5, triangulate: text.triangulate };
  const trw = text('TRW', 'italic', 6.6, { stretch: 1.15 }), endless = text('ENDLESS', 'italic', 7.6, { stretch: 0.66, detail: 4 });
  return [
    raised(trw.shapes, (x, y, h) => [168.3 + h, y - 3.3, way * (trw.width / 2 - x) + 21], { ...o, height: 1 }),
    raised(endless.shapes, (x, y, h) => [120 + y, way * (endless.width / 2 - x), 17.1 + h], { ...o, height: 0.06, bevel: 0.02 }),
  ];
}
/** The swept face with the rings the pads have worn into it. */
const ringed = () => { const p = []; for (let r = 106; r < 137.45; r += 0.5) { const s = ripple(r); p.push([Math.min(r, 137.4), -1.1, s, Math.sqrt(1 - s * s)]); } return lathe(p, 144); };
function disc() {
  const turn = (points, n = 144, step = 10) => lathe(outlineProfile(filleted(points, step), -1), n);
  const face = append(ringed(), turn([[137.4, -1.1, 0], [138.6, -1.1, 0.8], [140, -2.6, 0.8], [140, -10.4, 1], [138.6, -11.3, 0.6], [100, -11.3, 0]]));
  const rust = join(turn([[86, -4.6, 0], [100.5, -4.6, 1.5], [106, -1.1, 0.6], [106.5, -1.1, 0]]), turn([[139.4, -1.9, 0], [140.15, -2.6, 0.3], [140.15, -10.6, 0.3], [139.4, -11.3, 0]]));
  const hat = turn([[69.5, 33.95, 0], [72, 33.2, 4], [83, 31.4, 2], [86.2, 30, 2], [86.2, -4.7, 0]], 120);
  const top = turn([[28.6, 33.9, 0], [69.6, 33.95, 0]], 96);
  return { face, rust, hat, top };
}
/** Dust shield behind the disc, with the lip that shows round its edge. */
const shield = () => join(...[1, -1].map((s) => lathe(outlineProfile(filleted([[52, -21, 0], [120, -21, 6], [142, -17.5, 5], [147, -10, 0]], 10).map(([r, t]) => [r + (s > 0 ? 0 : 0.6), t - (s > 0 ? 0 : 0.9)]), -s), 120)));

const cache = new Map(), once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
export function buildRearBrake({ right = false } = {}) {
  return once('all' + right, () => {
    const { face, rust, hat, top } = once('disc', disc), [trw, endless] = words(right);
    const red = once('red', () => fit(append(solid(body, box, 0.9, { angle: 5, error: 0.09, shortest: 0.6, passes: 6 }), solid(bracket, box, 0.9, { angle: 6, error: 0.09, shortest: 0.6, passes: 5 }))));
    const blue = once('blue', () => fit(append(solid(plate, [104, 149, -56, 56, 9, 19], 0.6, { angle: 14, shortest: 0.5 }), solid(backPlate, [104, 149, -56, 56, -31, -20], 0.8, { angle: 20 }))));
    const linings = once('lining', () => fit(solid(lining, [107, 143, -45, 45, -23, 13], 0.8, { angle: 20 })));
    const boots = once('boots', () => fit(join(...[1, -1].map((s) => { const pts = [[0.01, -36, 0], [9.4, -36, 1]]; for (let i = 0; i < 4; i++) pts.push([9.6, -38 - i * 4.4, 1], [7, -40.2 - i * 4.4, 0.8]); pts.push([7, -56, 1], [0.01, -56, 0]); const m = lathe(outlineProfile(filleted(pts, 20), 1), 28); return { ...m, pos: m.pos.map((x, i) => x + [139, s * 60, 0][i % 3]) }; }))));
    const pins = once('pins', () => fit(join(...[1, -1].flatMap((s) => [bar([139, s * 60, -55], [139, s * 60, -76], 5), stand(hexagon(13, 7), [139, s * 60, -74], [0, 0, -1])]))));
    // clips over the pad ears, hand brake lever and its cable end, seen from behind
    const clip = (s) => solid((X, Y, t) => { const q = s * Y; return rmax(Math.min(box2(X - 143, q - 48.6, 7.5, 0.5, 0.3), box2(X - 150, q - 46, 0.5, 3, 0.3)), Math.abs(t - 2) - 21, 0.3); }, [134, 152, s > 0 ? 41 : -51, s > 0 ? 51 : -41, -21, 25], 0.45, { angle: 25, shortest: 0.6 });
    const lever = once('lever', () => fit(join(
      solid((X, Y, t) => rmax(Math.min(taper(X, Y, 137, 0, 150, 26, 12, 7), taper(X, Y, 137, 0, 128, -46, 12, 8)), Math.abs(t + 106) - 2.2, 0.8), [110, 162, -58, 38, -110, -102], 0.9, { angle: 16 }),
      bar([137, 0, -100], [137, 0, -113], 8), bar([150, 26, -106], [150, 26, -96], 5), bar([128, -46, -108], [122, -72, -104], 5.5))));
    const spring = once('spring', () => { const p = []; for (let i = 0; i <= 150; i++) { const f = i / 150, a = f * 7 * 2 * Math.PI; p.push([127 + 23 * f + 8 * Math.cos(a), -40 + 62 * f, -112 + 8 * Math.sin(a)]); } return fit(tube(p, 1.6, 8)); });
    const cable = once('cable', () => fit(tube(path([[122, -72, -104], [112, -96, -108], [84, -118, -130], [30, -130, -170]]), 5, 12)));
    return {
      rotor: [['disc', face, 'disc'], ['rust', rust, 'rust'], ['hat', hat, 'hat'], ['cast', top, 'face']],
      fixed: [
        ['caliper', append(append(empty(), red), fit(trw)), 'caliper'], ['pad_blue', blue, 'pads'], ['decal_silver', fit(endless), 'pad_text'], ['interior', linings, 'linings'], ['rubber', append(append(empty(), boots), cable), 'boots'],
        ['steel', append(append(empty(), pins), once('clips', () => fit(append(clip(1), clip(-1))))), 'pins'], ['cast', append(append(empty(), lever), spring), 'lever'], ['rust', once('shield', shield), 'shield'],
      ],
    };
  });
}
