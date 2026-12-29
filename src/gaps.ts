import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { GapLine } from './car';

/** Half width of the strip in millimetres. The line itself is much thinner, the rest is transparent. */
const HALF = 24;

/** From this many gap widths to a pixel on, the gap is closed. The line over it has its full strength a little earlier, so no light strip shows in between. */
export const CLOSED = 0.6;

/**
 * Gaps between panels are 4 mm wide and less. On a phone that is about one pixel, so they switch on and off along the way and look dashed.
 * From afar the gap is closed with paint (createGapClosers), and this lays a line of at least one soft pixel over it, only as dark as the gap covers of that pixel.
 * Close up both are gone and the real gap shows.
 */
export function createGapLines(lines: GapLine[]) {
  const position: number[] = [];
  const across: number[] = [];
  const width: number[] = [];
  const index: number[] = [];
  for (const { gap, loop, points, normals } of lines) {
    const count = points.length / 3;
    const first = position.length / 3;
    const at = (list: number[], i: number) => {
      const k = (loop ? (i + count) % count : Math.min(Math.max(i, 0), count - 1)) * 3;
      return [list[k], list[k + 1], list[k + 2]];
    };
    for (let i = 0; i < count; i++) {
      const p = at(points, i);
      const n = at(normals, i);
      const [a, b] = [at(points, i - 1), at(points, i + 1)];
      const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const side = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
      const length = Math.hypot(...side) || 1;
      for (const s of [-1, 1]) {
        position.push(...p.map((v, k) => v + n[k] * 0.0012 + (side[k] / length) * s * HALF * 0.001));
        across.push(s * HALF);
        width.push(gap);
      }
      if (i + 1 === count && !loop) continue;
      const [q, r] = [first + i * 2, first + ((i + 1) % count) * 2];
      index.push(q, q + 1, r, r, q + 1, r + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('across', new BufferAttribute(new Float32Array(across), 1));
  geometry.setAttribute('width', new BufferAttribute(new Float32Array(width), 1));
  geometry.setIndex(index);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    // The panels bulge a little between the points of the line.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
    vertexShader: /* glsl */ `
      attribute float across, width;
      varying float vAcross, vWidth;
      void main() {
        vAcross = across;
        vWidth = width;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAcross, vWidth;
      void main() {
        float pixel = max(length(vec2(dFdx(vAcross), dFdy(vAcross))), 0.001);
        // The share of this soft pixel that the gap covers, so the line weighs as much as the gap does.
        float soft = pixel * 1.3;
        float line = 0.94 * (clamp((vAcross + vWidth * 0.5) / soft + 0.5, 0.0, 1.0) - clamp((vAcross - vWidth * 0.5) / soft + 0.5, 0.0, 1.0)) * smoothstep(${(CLOSED * 0.45).toFixed(2)}, ${(CLOSED * 0.7).toFixed(2)}, pixel / vWidth) * smoothstep(17.0, 11.0, pixel);
        gl_FragColor = vec4(vec3(0.012), line);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

/** One strip of paint for each gap, from edge to edge. The material shows it only from afar (FILL in finish.ts). */
export function createGapClosers(lines: GapLine[], dress: (part: string, mesh: Mesh) => void) {
  const group = new Group();
  for (const { part, gap, points, normals, half, open } of lines) {
    if (!half || !open) continue;
    const position: number[] = [];
    const normal: number[] = [];
    const across: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < points.length; i += 3) {
      const size = Math.hypot(half[i], half[i + 1], half[i + 2]) * 1000;
      for (const s of [-1, 1]) {
        // A hair above the panels, and a little over their edges.
        for (let k = 0; k < 3; k++) position.push(points[i + k] + half[i + k] * s * 1.15 + normals[i + k] * 0.0003);
        normal.push(normals[i], normals[i + 1], normals[i + 2]);
        across.push((s * size * 1.15) / gap);
      }
      const at = (i / 3) * 2;
      if (i + 3 >= points.length) continue;
      const [a, b, c] = [half, points, normals].map((list) => new Vector3().fromArray(list, i));
      b.subVectors(new Vector3().fromArray(points, i + 3), b);
      index.push(...(a.cross(b).dot(c) > 0 ? [at, at + 1, at + 2, at + 2, at + 1, at + 3] : [at, at + 2, at + 1, at + 2, at + 3, at + 1]));
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
    geometry.setAttribute('across', new BufferAttribute(new Float32Array(across), 1));
    geometry.setAttribute('_ao', new BufferAttribute(new Float32Array(open.flatMap((v) => [v, v])), 1));
    geometry.setIndex(index);
    const mesh = new Mesh(geometry);
    dress(part, mesh);
    group.add(mesh);
  }
  return group;
}
