import * as THREE from 'three'

const LAT = 32.4
const LON = 34.9
const FACING = 308.5
const RAD = Math.PI / 180
const { smoothstep, clamp } = THREE.MathUtils

const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
function israelParts(date) {
  const p = Object.fromEntries(zone.formatToParts(date).map((x) => [x.type, +x.value]))
  return { y: p.year, m: p.month, d: p.day, minutes: p.hour * 60 + p.minute }
}
export function israelDate({ y, m, d }, minutes) {
  const guess = Date.UTC(y, m - 1, d, 0, minutes)
  const p = israelParts(new Date(guess))
  return new Date(2 * guess - Date.UTC(p.y, p.m - 1, p.d, 0, p.minutes))
}

export function sunAt(date) {
  const n = date / 86400000 - 10957.5
  const g = (357.528 + 0.9856003 * n) * RAD
  const l = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD
  const tilt = 23.439 * RAD
  const dec = Math.asin(Math.sin(tilt) * Math.sin(l))
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l))
  const h = (280.46062 + 360.98564737 * n + LON) * RAD - ra
  const el = Math.asin(Math.sin(LAT * RAD) * Math.sin(dec) + Math.cos(LAT * RAD) * Math.cos(dec) * Math.cos(h))
  const az = Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(LAT * RAD) - Math.sin(LAT * RAD) * Math.cos(h))
  const rel = az - FACING * RAD
  return { el: el / RAD, dir: new THREE.Vector3(Math.sin(rel) * Math.cos(el), Math.sin(el), -Math.cos(rel) * Math.cos(el)) }
}

const stops = [
  { el: -14, zenith: '#050b1c', horizon: '#13203a', sun: '#8fa8dc', power: 0.7, ambient: '#5a6f9e', earth: '#1c2230', fill: 0.9 },
  { el: -5, zenith: '#1a2f5c', horizon: '#b76a5a', sun: '#8fa8dc', power: 0.4, ambient: '#8a97c4', earth: '#5a4f58', fill: 1.7 },
  { el: 0, zenith: '#3f6699', horizon: '#ff9d5c', sun: '#ff8a4a', power: 2.2, ambient: '#c3b8cc', earth: '#9c8478', fill: 2.6 },
  { el: 7, zenith: '#4c82b8', horizon: '#ffd09a', sun: '#ffb870', power: 5.4, ambient: '#d3d8e4', earth: '#bba68e', fill: 2.9 },
  { el: 22, zenith: '#2a78cc', horizon: '#c3e2f3', sun: '#ffecd0', power: 4.2, ambient: '#e0ecf6', earth: '#cdc3b2', fill: 2.3 },
  { el: 90, zenith: '#1766c2', horizon: '#aed8f2', sun: '#fff6e6', power: 3.7, ambient: '#e6f1fa', earth: '#d2c9ba', fill: 2.0 },
].map((s) => ({ ...s, ...Object.fromEntries(['zenith', 'horizon', 'sun', 'ambient', 'earth'].map((k) => [k, new THREE.Color(s[k])])) }))

export function light(el) {
  const i = clamp(stops.findIndex((s) => s.el > el), 1, stops.length - 1)
  const a = stops[i - 1]
  const b = stops[i]
  const t = clamp((el - a.el) / (b.el - a.el), 0, 1)
  const out = { night: 1 - smoothstep(el, -6, 2) }
  for (const k of ['zenith', 'horizon', 'sun', 'ambient', 'earth']) out[k] = a[k].clone().lerp(b[k], t)
  for (const k of ['power', 'fill']) out[k] = a[k] + (b[k] - a[k]) * t
  return out
}

export const shared = {
  time: { value: 0 },
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
  zenith: { value: new THREE.Color() },
  horizon: { value: new THREE.Color() },
  sunColor: { value: new THREE.Color() },
  night: { value: 0 },
  haze: { value: 0.00015 },
}

const noise = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
  }
  float fbm(vec2 p) {
    float a = 0.0, s = 0.5;
    for (int i = 0; i < 5; i++) { a += s * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; s *= 0.5; }
    return a;
  }`

const skyColor = `
  uniform vec3 sunDir, zenith, horizon, sunColor;
  vec3 skyAt(vec3 d) {
    float g = max(dot(d, sunDir), 0.0);
    vec3 c = mix(horizon, zenith, pow(clamp(d.y, 0.0, 1.0), 0.45));
    float low = 1.0 - smoothstep(0.0, 0.5, sunDir.y);
    float lit = smoothstep(-0.14, 0.03, sunDir.y);
    c += sunColor * lit * (pow(g, 6.0) * 0.28 * low + pow(g, 60.0) * 0.35);
    return c;
  }`

export function buildSky() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: shared,
    vertexShader: `varying vec3 dir;
      void main() { dir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }`,
    fragmentShader: `varying vec3 dir; uniform float time, night; ${noise} ${skyColor}
      void main() {
        vec3 d = normalize(dir);
        vec3 c = skyAt(d);
        float up = max(d.y, 0.0);
        vec2 p = d.xz / (up + 0.12);
        float cloud = smoothstep(0.52, 0.86, fbm(p * vec2(0.9, 1.7) + time * 0.004)) * smoothstep(0.02, 0.2, up);
        vec3 tint = mix(horizon * 1.05, vec3(1.0), smoothstep(0.05, 0.5, sunDir.y));
        c = mix(c, mix(tint, zenith * 1.6, night * 0.8), cloud * 0.6);
        float disc = smoothstep(0.99985, 0.99992, dot(d, sunDir));
        c += sunColor * disc * 6.0 * smoothstep(-0.02, 0.0, d.y);
        vec3 s = floor(d * 260.0);
        float star = step(0.9972, fract(sin(dot(s, vec3(12.9898, 78.233, 37.719))) * 43758.5453));
        c += star * night * smoothstep(0.05, 0.35, up) * (1.0 - cloud) * 0.8;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return mesh
}

export function buildSea(level) {
  const geo = new THREE.CircleGeometry(24000, 96).rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: `varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 w; uniform float time, night, haze; ${noise} ${skyColor}
      void main() {
        vec3 v = w - cameraPosition;
        float far = length(v);
        v /= far;
        vec2 p = w.xz * 0.045;
        float a = fbm(p + time * vec2(0.10, 0.16));
        float b = fbm(p.yx * 1.7 - time * vec2(0.12, 0.07) + 9.0);
        float calm = mix(0.55, 0.16, smoothstep(300.0, 6000.0, far));
        vec3 n = normalize(vec3((a - 0.48) * calm, 1.0, (b - 0.48) * calm));
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
        vec3 r = reflect(v, n);
        r.y = abs(r.y);
        float off = max(-1070.0 - (-16.2 + w.x * 0.6225 + w.z * 0.7826), 0.0);
        float shore = exp(-off / 420.0);
        vec3 deep = mix(vec3(0.004, 0.115, 0.31), vec3(0.01, 0.20, 0.42), a * 0.8);
        deep = mix(deep, vec3(0.03, 0.50, 0.54), shore * 0.85);
        float foam = smoothstep(0.55, 0.75, fbm(w.xz * 0.03 + time * 0.05)) * exp(-off / 45.0);
        deep = mix(deep, vec3(0.9), foam * 0.7) * mix(1.0, 0.1, night) * mix(0.45, 1.0, smoothstep(-0.05, 0.35, sunDir.y));
        vec3 c = mix(deep, skyAt(normalize(r)), clamp(fres, 0.0, mix(0.8, 0.34, smoothstep(0.05, 0.4, sunDir.y))));
        float path = pow(max(dot(normalize(r), sunDir), 0.0), 90.0);
        c += sunColor * path * smoothstep(0.42, 0.72, b) * 2.6 * smoothstep(-0.03, 0.05, sunDir.y);
        float f = 1.0 - exp(-haze * haze * far * far * 0.12);
        c = mix(c, skyAt(normalize(vec3(v.x, 0.0, v.z))), f);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.position.y = level
  return mesh
}
