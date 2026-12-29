// Where each corner stands, and how a part made in the wheel frame gets there.
// Wheel frame, mm: u forward, v up, t outboard along the axle, t = 0 at the wheel mid plane of parts/lib/truth.mjs.
// The wheel sits on the brake at t = MOUNT. ET 40 of a 7.5 inch rim, checked against the scans.
import { CAMBER, HUBS } from '../lib/truth.mjs';
export const RAD = Math.PI / 180, MOUNT = 34, CORNERS = ['fl', 'fr', 'rl', 'rr'];
export function corner(name) {
  const side = name[1] === 'l' ? 1 : -1, front = name[0] === 'f', lean = Math.abs(front ? CAMBER.front : CAMBER.rear) * RAD;
  const hub = HUBS[name].map((x) => x * 1000), d = [side * Math.cos(lean), Math.sin(lean), 0], u = [0, 0, 1], v = [-side * Math.sin(lean), Math.cos(lean), 0];
  return { name, side, front, hub, d, u, v, height: hub[1], point: (p) => hub.map((h, k) => h + p[0] * u[k] + p[1] * v[k] + p[2] * d[k]), dir: (n) => [0, 1, 2].map((k) => n[0] * u[k] + n[1] * v[k] + n[2] * d[k]) };
}
/** Half a turn about the vertical: the same part on the other side of the car, not its mirror image. */
export const swapSide = (m) => ({ ...m, pos: m.pos.map((x, i) => (i % 3 ? x : -x)), nor: m.nor.map((x, i) => (i % 3 ? x : -x)) });
/** Turn about the axle, degrees. */
export function spin(m, deg) {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), r = (v) => { const o = new Array(v.length); for (let i = 0; i < v.length; i += 3) { o[i] = v[i] * c - v[i + 1] * s; o[i + 1] = v[i] * s + v[i + 1] * c; o[i + 2] = v[i + 2]; } return o; };
  return { ...m, pos: r(m.pos), nor: r(m.nor) };
}
/** Degrees each wheel is rolled on from the drawing position, and the tyre on its rim. fl is as it stood in a photo, fr as in a photo, rl as in another. */
export const ROLL = { fl: [79.8, 0], fr: [165, -64], rl: [-15, 14], rr: [137, 95] };
/** The caps are pushed in any way round. fr and rl read off the photos. */
export const CAP = { fl: 8, fr: 18, rl: 112, rr: 40 };
export const WEAR = { fl: 1.2, fr: 1.2, rl: 0.8, rr: 0.8 };
/** Week of manufacture on the front and rear tyres. */
export const WEEK = { f: '0826', r: '0926' };
