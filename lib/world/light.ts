import * as THREE from "three"
import { smooth } from "./math"

const { Vector3 } = THREE
const KEY = new Vector3(-0.35, 0.8, 0.5).normalize()

/** The studio's four rectangular lights: direction, half size, brightness. */
const LAMPS = (
  [
    [[-0.3, 0.85, 0.5], [1.1, 0.42], 1.5],
    [[-0.95, 0.12, 0.35], [0.16, 1.5], 1.5],
    [[0.8, 0.18, -0.6], [0.13, 1.5], 1.1],
    [[0.55, 0.3, 0.9], [0.34, 0.5], 0.55],
  ] as const
).map(([from, half, power]) => {
  const at = new Vector3(...from).normalize()
  const across = new Vector3(0, 1, 0).cross(at).normalize()
  return { at, across, up: new Vector3().crossVectors(at, across), half, power }
})
/** Roughness stored in each channel of the studio map. */
const ROUGH = [0.04, 0.14, 0.5] as const

function map(w: number, h: number, colour: (x: number, y: number) => ArrayLike<number>) {
  const data = new Uint16Array(w * h * 4)
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const c = colour((x + 0.5) / w, (y + 0.5) / h)
      for (let k = 0; k < 3; k++) data[i + k] = THREE.DataUtils.toHalfFloat(c[k])
      data[i + 3] = 15360
    }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

/** What the lights look like in every direction, unfolded from an octahedron. */
function studioMap() {
  const d = new Vector3()
  return map(192, 192, (u, v) => {
    d.set(u * 2 - 1, v * 2 - 1, 0)
    d.z = 1 - Math.abs(d.x) - Math.abs(d.y)
    if (d.z < 0) {
      const x = (1 - Math.abs(d.y)) * (d.x < 0 ? -1 : 1)
      d.y = (1 - Math.abs(d.x)) * (d.y < 0 ? -1 : 1)
      d.x = x
    }
    d.normalize()
    return ROUGH.map((rough) => {
      const soft = 0.05 + rough * 0.8
      let sum = 0
      for (const { at, across, up, half, power } of LAMPS) {
        const facing = d.dot(at)
        if (facing < 0.03) continue
        const x = Math.abs(d.dot(across)) / facing
        const y = Math.abs(d.dot(up)) / facing
        sum += power * (1 - smooth(half[0] - soft, half[0] + soft, x)) * (1 - smooth(half[1] - soft, half[1] + soft, y))
      }
      return sum
    })
  })
}

const REACH = 3400
/**
 * A disc is a diffraction grating: grooves 1600 nm apart split light by angle. This is the
 * colour for each path difference, with the first four orders added together.
 */
function spectrumMap() {
  const bell = (nm: number, middle: number, width: number) => Math.exp(-(((nm - middle) / width) ** 2))
  return map(1024, 1, (u) => {
    const c = [0, 0, 0]
    ;[1, 0.8, 0.55, 0.38].forEach((strength, order) => {
      const nm = (u * REACH) / (order + 1)
      c[0] += strength * (bell(nm, 606, 47) + 0.3 * bell(nm, 428, 24))
      c[1] += strength * bell(nm, 541, 41)
      c[2] += strength * bell(nm, 456, 31)
    })
    return c
  })
}

/** One lamp (the pointer) and one room, shared by every material. */
export const light = {
  uLamp: { value: new Vector3(-2, 2.4, 4.5) },
  /** The room's colour with the lights on, and with them off. */
  uRooms: { value: [new THREE.Color(), new THREE.Color()] },
  uNight: { value: 0 },
  /** Whether the lights are off, and the change sweeping over that: its middle and radius in CSS pixels. */
  uDusk: { value: 0 },
  uChange: { value: new Vector3() },
  /** The window in CSS pixels, and how many of the screen's go into one of them. */
  uScreen: { value: new Vector3(1, 1, 1) },
  uTime: { value: 0 },
  uStudio: { value: null as THREE.Texture | null },
  uSpectrum: { value: null as THREE.Texture | null },
}
export function lightUp() {
  light.uStudio.value = studioMap()
  light.uSpectrum.value = spectrumMap()
}

/** Colours that spread over the screen, whatever is standing there. */
export const FLOOD = /* glsl */ `
uniform vec3 uScreen, uChange;
uniform float uTime, uDusk;
/* This pixel's place on the page, in CSS pixels from the top left. */
vec2 place() { return vec2(gl_FragCoord.x, uScreen.y * uScreen.z - gl_FragCoord.y) / uScreen.z; }
/* How far inside a flood this is, in pixels. Its edge ripples like liquid. */
float inside(vec2 p, vec3 c) {
  vec2 d = p - c.xy;
  float a = atan(d.y, d.x);
  float sway = min(c.z * .05, 16.);
  return c.z + sway * (sin(a * 5. + uTime * 1.3) + .6 * sin(a * 9. - uTime * 1.9)) - length(d);
}
float flood(vec2 p, vec3 c) { return c.z <= 0. ? 0. : smoothstep(-1.2, 1.2, inside(p, c)); }
/* 0 where the lights are on, 1 where they are off. */
float darkness(vec2 p) { return abs(uDusk - flood(p, uChange)); }
`

export const LIGHT = /* glsl */ `
${FLOOD}
uniform vec3 uLamp;
uniform vec3 uRooms[2];
uniform float uNight;
uniform sampler2D uStudio, uSpectrum;

/* How dark it is here, and the room's colour in that light. Every material looks round first. */
float dusk;
vec3 room;
void look() {
  dusk = darkness(place());
  room = mix(uRooms[0], uRooms[1], dusk);
}

/* Linear light to display values, rolling highlights off instead of clipping them. */
vec3 display(vec3 c) {
  c = max(c, 0.);
  c = mix(c, .78 + .22 * tanh((c - .78) / .22), step(.78, c));
  return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
}
float fresnel(float facing, float base) {
  float m = 1. - clamp(facing, 0., 1.);
  float m2 = m * m;
  return base + (1. - base) * m2 * m2 * m;
}
/*
 * Light added on top of something already on screen, as premultiplied colour. Blending happens
 * in display values, where plain addition would bleach whatever is behind.
 */
vec3 veil(vec3 add, vec3 behind, float a) {
  return display(behind * (1. - a) + add) - display(behind) * (1. - a);
}
vec3 wall() { return room * (1. - uNight * .975); }
/* What a shiny surface sees when it looks in direction d. */
vec3 studio(vec3 d, float rough) {
  vec3 o = d / (abs(d.x) + abs(d.y) + abs(d.z));
  vec2 at = mix((1. - abs(o.yx)) * (step(0., o.xy) * 2. - 1.), o.xy, step(0., o.z));
  vec3 lamps = textureLod(uStudio, at * .5 + .5, 0.).rgb;
  float lit = mix(mix(lamps.r, lamps.g, clamp((rough - ${ROUGH[0]}) / ${(ROUGH[1] - ROUGH[0]).toFixed(3)}, 0., 1.)), lamps.b, clamp((rough - ${ROUGH[1]}) / ${(ROUGH[2] - ROUGH[1]).toFixed(3)}, 0., 1.));
  vec3 walls = room * mix(.42, 1., smoothstep(-.8, .7, d.y));
  return walls * (1. - uNight * .975) + lit * mix(1., .4, uNight);
}
/* The pointer's lamp as a highlight. */
float glint(vec3 r, vec3 p, float sharp) {
  return pow(max(dot(r, normalize(uLamp - p)), 0.), sharp);
}
/* Light landing on a matte surface; about 1 when it faces the reader. */
vec3 shade(vec3 n, vec3 p) {
  float key = max(dot(n, vec3(${KEY.toArray().map((v) => v.toFixed(4))})), 0.);
  float lamp = max(dot(n, normalize(uLamp - p)), 0.);
  vec3 day = mix(room * .5 + .04, vec3(.86), .5 + .5 * n.y) + key * .42 + lamp * .24;
  return mix(day, vec3(.06 + lamp * .62 + key * .1), uNight);
}
/*
 * Light split by grooves. s is the sum of the directions to the light and the eye, r points
 * along the radius and t along the groove.
 */
vec3 rainbow(vec3 s, vec3 r, vec3 t, float tight) {
  float along = dot(s, t);
  return textureLod(uSpectrum, vec2(abs(dot(s, r)) * ${(1600 / REACH).toFixed(5)}, .5), 0.).rgb * exp(-along * along * tight);
}
`

/** World position, normal and uv for solid objects. Objects are only ever scaled evenly. */
export const VERTEX = /* glsl */ `
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vLocalNormal;
varying vec2 vUv;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.);
  vPos = p.xyz;
  vNormal = mat3(modelMatrix) * normal;
  vLocal = position;
  vLocalNormal = normal;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * p;
}`
