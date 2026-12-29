import { Color, DoubleSide, ShaderMaterial, Vector3 } from 'three';

/**
 * Stripe counts for the reflection check. Near-flat panels like the lower door need the fine ones,
 * or a single stripe covers them and hides the dents. Wide ones stay readable on curves and small screens.
 */
export const STRIPES = { fine: 80, wide: 14 };
export type Stripes = keyof typeof STRIPES;

/**
 * Mirror-like stripes, fixed to the room. The stripe axis is tilted on all three axes,
 * so a wobble shows whichever way the panel bends. Smooth panel, smooth stripes.
 */
export const zebra = new ShaderMaterial({
  side: DoubleSide,
  toneMapped: false,
  uniforms: {
    axis: { value: new Vector3(0.3, 1, 0.42).normalize() },
    stripes: { value: STRIPES.fine },
    light: { value: new Color('#f4f4f0') },
    dark: { value: new Color('#0c0d0f') },
  },
  vertexShader: /* glsl */ `
    varying vec3 vWorld;
    varying vec3 vNormalWorld;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      vNormalWorld = transpose(inverse(mat3(modelMatrix))) * normal;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    #define PI 3.141592653589793
    uniform vec3 axis;
    uniform float stripes;
    uniform vec3 light;
    uniform vec3 dark;
    varying vec3 vWorld;
    varying vec3 vNormalWorld;
    void main() {
      vec3 n = normalize(vNormalWorld) * (gl_FrontFacing ? 1.0 : -1.0);
      vec3 r = reflect(normalize(vWorld - cameraPosition), n);
      float band = acos(clamp(dot(r, axis), -0.9999, 0.9999)) / PI * stripes;
      float width = max(fwidth(band), 0.0001);
      float edge = abs(fract(band) - 0.5) - 0.25;
      float stripe = mix(smoothstep(-width, width, edge), 0.5, smoothstep(0.35, 0.8, width));
      gl_FragColor = vec4(mix(dark, light, stripe), 1.0);
      #include <colorspace_fragment>
    }
  `,
});
