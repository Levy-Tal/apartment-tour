import * as THREE from 'three'
import { railings, tiled, toWorld, PX_PER_M } from './home.js'
import { solids, panes, chartOf, FACES, AXES, WIDTH, HEIGHT, RANGE } from './plan.js'
import { buildFittings } from './fit.js'
import lightUrl from './baked/light.webp'
import lightPhoneUrl from './baked/light-phone.webp'
import guestUrl from './stone/guest.webp'
import bathUrl from './stone/bath.webp'
import masterUrl from './stone/master.webp'
import slabUrl from './stone/slab.webp'

function sheenTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = 'rgba(150, 214, 222, 0.2)'
  g.fillRect(0, 0, 256, 256)
  for (const [x, w, a] of [[70, 46, 0.26], [132, 14, 0.2], [250, 26, 0.14]]) {
    g.fillStyle = `rgba(255, 255, 255, ${a})`
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - 110, 256); g.lineTo(x - 110, 256); g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const SURFACE = {
  plaster: `
    int wetWall = -1;
    for (int i = 0; i < 4; i++) { vec2 q = vPos.xz + vFace.xz * 0.03; if (all(greaterThan(q, tiled[i].xy)) && all(lessThan(q, tiled[i].zw))) wetWall = i; }
    vec2 out2 = vPos.xz + vFace.xz * 0.03;
    bool balcony = !smoothPart && out2.x > -7.13 && out2.x < 1.9 && out2.y > -6.47 && out2.y < (abs(vFace.y) > 0.5 || abs(vFace.x) > 0.5 ? -3.17 : -3.46);
    vec2 q = abs(vFace.y) > 0.5 ? vPos.xz : vec2(vPos.x + vPos.z, vPos.y);
    if (balcony) {
      vec2 size = vec2(0.9, 0.3);
      q.x += 0.45 * mod(floor(q.y / size.y), 2.0);
      float id = cellNoise(floor(q / size) + 5.0);
      float speck = cloud(q * 150.0) * 0.6 + cloud(q * 320.0 + 4.0) * 0.4;
      diffuseColor.rgb = vec3(0.062, 0.066, 0.07) * (0.8 + 0.4 * id) * (0.45 + 1.1 * speck) * (0.85 + 0.3 * cloud(q * vec2(1.2, 5.0) + id * 7.0));
      vec2 course = vec2(9.0, size.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.36, 0.35), 0.85 * joint(vec2(4.5, q.y), course, 0.009));
      gloss = 0.6;
    } else if (wetWall >= 0 && vPos.y < 2.4) {
      vec2 size = vec2(1.2, 0.6);
      vec4 turn;
      vec2 at = tileAt(q + vec2(36.0, 0.0) * step(0.5, abs(vFace.x)), size, turn);
      vec2 dx = dFdx(q) * turn.xy, dy = dFdy(q) * turn.xy;
      diffuseColor.rgb = wetWall == 0 ? textureGrad(guestStone, at, dx, dy).rgb : wetWall == 1 ? textureGrad(bathStone, at, dx, dy).rgb * vec3(1.2, 1.15, 1.2) : textureGrad(masterStone, at, dx, dy).rgb * 1.2;
      diffuseColor.rgb *= turn.z;
      diffuseColor.rgb = mix(diffuseColor.rgb, wetWall == 1 ? vec3(0.17, 0.165, 0.15) : vec3(0.36, 0.345, 0.32), 0.65 * joint(q, size, 0.003));
      gloss = 0.28;
    } else if (abs(vFace.y) < 0.5 && vPos.y < 0.08 && !smoothPart) diffuseColor.rgb = (vPos.z > 1.5 && vPos.x > 1.5 && vPos.x < 3.92 ? vec3(0.075, 0.054, 0.043) : vec3(0.235, 0.212, 0.185));`,
  tile: `
    vec2 q = vPos.xz - vec2(3.9, 0.466);
    float id = cellNoise(floor(q));
    diffuseColor.rgb = vec3(0.27, 0.245, 0.214) * (0.93 + 0.14 * id) * (0.84 + 0.32 * cloud(q * 1.3 + id * 17.0)) * (0.95 + 0.1 * cloud(q * 14.0));
    diffuseColor.rgb *= 1.0 - 0.42 * joint(q, vec2(1.0), 0.003);
    if (all(greaterThan(vPos.xz, tiled[0].xy)) && all(lessThan(vPos.xz, tiled[0].zw))) {
      vec4 turn;
      vec2 size = vec2(1.2, 0.6);
      vec2 at = tileAt(vPos.xz, size, turn);
      diffuseColor.rgb = textureGrad(guestStone, at, dFdx(vPos.xz) * turn.xy, dFdy(vPos.xz) * turn.xy).rgb * turn.z;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.345, 0.32), 0.6 * joint(vPos.xz, size, 0.003));
    }
    gloss = 0.34;`,
  wet: `
    vec2 q = vPos.xz - vec2(3.2, 1.56);
    vec2 size = vec2(0.6, 0.6);
    float id = cellNoise(floor(q / size));
    if (vPos.z > 0.0) {
      float rust = smoothstep(0.42, 0.8, cloud(q * 1.8 + id * 11.0));
      diffuseColor.rgb = mix(vec3(0.098, 0.074, 0.064), vec3(0.17, 0.115, 0.092), rust) * (0.8 + 0.4 * cloud(q * 13.0)) * (0.9 + 0.2 * id);
    } else diffuseColor.rgb = vec3(0.36, 0.336, 0.3) * (0.95 + 0.1 * id) * (0.86 + 0.28 * cloud(q * 1.9 + id * 11.0));
    diffuseColor.rgb *= 1.0 - 0.4 * joint(q, size, 0.003);
    gloss = 0.4;`,
  deck: `
    float line = floor(vPos.z / 0.2);
    vec2 q = vec2(vPos.x + line * 0.4, vPos.z);
    vec2 size = vec2(1.2, 0.2);
    float id = cellNoise(floor(q / size) + 3.0);
    float grain = cloud(vec2(q.x * 2.2 + id * 31.0, q.y * 34.0)) * 0.6 + cloud(vec2(q.x * 7.0, q.y * 90.0 + id * 7.0)) * 0.4;
    diffuseColor.rgb = mix(vec3(0.19, 0.148, 0.112), vec3(0.39, 0.322, 0.25), grain) * (0.84 + 0.3 * id);
    diffuseColor.rgb *= 1.0 - 0.45 * joint(q, size, 0.003);
    gloss = 0.5;`,
  leaf: `
    diffuseColor.rgb *= 0.985 + 0.03 * cloud(vPos.xy * 60.0 + vPos.z * 60.0);
    gloss = 0.42;`,
  front: `
    diffuseColor.rgb *= 0.985 + 0.03 * cloud(vec2(vPos.x + vPos.z, vPos.y) * 40.0);
    gloss = 0.46;`,
  brown: `
    diffuseColor.rgb *= 0.8 + 0.4 * cloud(vec2(vPos.x + vPos.z, vPos.y) * 260.0);
    gloss = 0.6;`,
  screen: `
    vec2 q = vPos.zy / 0.022;
    q.x += 0.5 * mod(floor(q.y), 2.0);
    float soft = max(max(fwidth(vPos.z), fwidth(vPos.y)) / 0.022, 0.02);
    float hole = 1.0 - smoothstep(0.24 - soft * 0.5, 0.24 + soft * 0.5, length(fract(q) - 0.5));
    diffuseColor.a = 1.0 - mix(hole, 0.18, smoothstep(0.35, 0.9, soft));
    gloss = 0.4;`,
  granite: `
    vec2 p = vPos.xz - vFace.xz * (vPos.y - 0.91);
    vec2 span = slabAt.zw - slabAt.xy;
    vec2 edge = vec2(1.443, 6.09) - p;
    bool onIsland = all(greaterThan(vPos.xz, slabAt.xy - 0.02)) && all(lessThan(vPos.xz, slabAt.zw + 0.02));
    vec2 at = onIsland ? (slabAt.zw - p) / span : vFace.x > -0.5 && vPos.z > 5.38 ? vec2((0.6 + edge.y) / 1.25, 0.35 + edge.x / span.y) : vec2((0.6 + edge.x) / 1.25, edge.y / span.y);
    vec2 grain = vec2(cloud(p * 190.0), cloud(p * 330.0 + 9.0));
    diffuseColor.rgb = texture2D(slabStone, at).rgb * (0.86 + 0.16 * grain.x + 0.12 * grain.y);
    gloss = 0.34 + 0.12 * grain.x;`,
}

const HELPERS = `
varying vec3 vPos;
varying vec3 vFace;
uniform float glossy;
uniform vec4 tiled[4];
uniform vec4 slabAt;
float gloss;
float cellNoise(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloudAt(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cellNoise(i), cellNoise(i + vec2(1.0, 0.0)), f.x), mix(cellNoise(i + vec2(0.0, 1.0)), cellNoise(i + vec2(1.0)), f.x), f.y);
}
float cloud(vec2 p) {
  float blur = max(fwidth(p.x), fwidth(p.y));
  float v = cloudAt(p) * 0.55 + cloudAt(p * 2.13 + 7.7) * 0.29 + cloudAt(p * 4.31 + 3.1) * 0.16;
  return mix(v, 0.5, smoothstep(0.35, 1.2, blur));
}
vec2 tileAt(vec2 q, vec2 size, out vec4 turn) {
  vec2 cell = floor(q / size), f = fract(q / size) * 0.984 + 0.008;
  float a = cellNoise(cell), b = cellNoise(cell + 41.0), c = cellNoise(cell + 83.0);
  turn = vec4((a > 0.5 ? 1.0 : -1.0) / size.x, (b > 0.5 ? 0.5 : -0.5) / size.y, 0.95 + 0.1 * c, 0.0);
  return vec2(a > 0.5 ? f.x : 1.0 - f.x, (b > 0.5 ? f.y : 1.0 - f.y) * 0.5 + (c > 0.5 ? 0.5 : 0.0));
}
float joint(vec2 q, vec2 size, float wide) {
  vec2 d = abs(fract(q / size + 0.5) - 0.5) * size;
  vec2 w = max(fwidth(q), vec2(0.0006));
  vec2 l = (1.0 - smoothstep(vec2(wide * 0.5), vec2(wide * 0.5) + w, d)) * min(vec2(1.0), vec2(wide) / w + 0.25);
  return max(l.x, l.y);
}
`

const waiting = []
function stone(url) {
  let done
  waiting.push(new Promise((r) => { done = r }))
  const t = new THREE.TextureLoader().load(url, done, undefined, done)
  t.flipY = false
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return { value: t }
}
const island = solids.find((s) => s.mat === 'granite' && Math.abs(s.max[0] - s.min[0] - 0.9) < 0.02 && s.max[2] - s.min[2] > 1.9)
const STONES = { plaster: ['guestStone', 'bathStone', 'masterStone'], tile: ['guestStone'], granite: ['slabStone'] }

export const uniforms = {
  guestStone: stone(guestUrl), bathStone: stone(bathUrl), masterStone: stone(masterUrl), slabStone: stone(slabUrl),
  slabAt: { value: new THREE.Vector4(island.min[0], island.min[2], island.max[0], island.max[2]) },
  glossy: { value: 0 },
  room: { value: null },
  mirror: { value: null },
  mirrorAt: { value: new THREE.Matrix4() },
  tiled: { value: tiled.map(([x1, y1, x2, y2]) => new THREE.Vector4(...toWorld(x1, y1), ...toWorld(x2, y2))) },
}

const ROOM = { at: [0.27, 1.5, 3.3], min: [-2.35, 0, -4.6], max: [1.45, 2.6, 6.09] }
export const roomAt = new THREE.Vector3(...ROOM.at)
const glsl = (v) => `vec3(${v.map((n) => n.toFixed(3)).join(', ')})`

function std(look, { probe = false, kind = '', smooth = false, shine = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, shadowSide: THREE.DoubleSide, dithering: true, ...look })
  const shiny = kind === 'tile' || kind === 'wet'
  m.customProgramCacheKey = () => `${kind}${probe}${smooth}${shine}`
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPos;\nvarying vec3 vFace;\n${probe ? 'attribute vec3 probe;\nvarying vec3 vProbe;' : ''}${shiny ? 'uniform mat4 mirrorAt;\nvarying vec4 vMirror;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFace = normal;\nvPos = (modelMatrix * vec4(position, 1.0)).xyz;\n${probe ? 'vProbe = probe;' : ''}${shiny ? 'vMirror = mirrorAt * vec4(vPos, 1.0);' : ''}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${(STONES[kind] ?? []).map((k) => `uniform sampler2D ${k};`).join('\n')}\n${HELPERS}\nconst bool smoothPart = ${smooth};\n${probe ? 'varying vec3 vProbe;' : ''}${shine ? 'uniform samplerCube room;' : ''}${shiny ? 'uniform sampler2D mirror;\nvarying vec4 vMirror;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        gloss = roughness;
        ${SURFACE[kind] ? `{${SURFACE[kind]}}` : ''}
        diffuseColor.rgb *= vFace.x > 0.5 ? 0.94 : vFace.x < -0.5 ? 0.97 : 1.0;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gloss;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${probe ? 'irradiance += vProbe * PI;' : ''}`)
      .replace('#include <opaque_fragment>', `${shine ? `
        {
          vec3 n = inverseTransformDirection(normal, viewMatrix);
          vec3 look = normalize(vPos - cameraPosition);
          vec3 to = reflect(look, n);
          vec3 span = max((${glsl(ROOM.max)} - vPos) / to, (${glsl(ROOM.min)} - vPos) / to);
          vec3 at = vPos + to * max(min(span.x, min(span.y, span.z)), 0.3) - ${glsl(ROOM.at)};
          vec3 seen = min(textureLod(room, at, ${shine[1].toFixed(2)}).rgb, vec3(2.2));
          float edge = pow(1.0 - clamp(dot(-look, n), 0.0, 1.0), 5.0);
          outgoingLight = outgoingLight * ${shine[2].toFixed(2)} + seen * (${shine[0].toFixed(3)} + ${(1 - shine[0]).toFixed(3)} * edge * ${shine[3].toFixed(2)});
        }` : ''}${shiny ? `
        if (glossy > 0.5 && vFace.y > 0.5) {
          vec2 at = vMirror.xy / vMirror.w;
          float away = length(cameraPosition - vPos);
          vec2 spread = vec2(0.006, 0.011) / max(1.0, away * 0.6);
          vec3 seen = vec3(0.0);
          for (int i = 0; i < 8; i++) { float a = float(i) * 0.785 + 0.3; seen += textureLod(mirror, at + spread * vec2(cos(a), sin(a)) * (i % 2 == 0 ? 1.0 : 0.5), 2.2).rgb; }
          float facing = clamp(normalize(cameraPosition - vPos).y, 0.0, 1.0);
          outgoingLight += min(seen / 8.0, vec3(1.4)) * (0.05 + 0.62 * pow(1.0 - facing, 4.0)) * ${kind === 'tile' ? '1.0' : '0.8'};
        }` : ''}
        #include <opaque_fragment>`)
  }
  return m
}

const PAIRS = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]
function facesOf(list) {
  const pos = [], nor = [], uv = [], uv1 = []
  for (const [i, f] of list) {
    const s = solids[i]
    const lap = s.soft || s.only ? 0 : 0.0008
    const [ax, a, b] = AXES[f]
    const plus = f[0] === 'p'
    const c = chartOf.get(`${i}${f}`)
    const turn = plus === (ax === 2)
    const n = [0, 0, 0]
    n[ax] = plus ? 1 : -1
    for (const [k, l] of PAIRS) {
      const [u, v] = turn ? [k, l] : [l, k]
      const p = [0, 0, 0]
      p[ax] = plus ? s.max[ax] + (ax === 1 ? 0 : lap) : s.min[ax] - (ax === 1 ? 0 : lap)
      p[a] = u ? s.max[a] + lap : s.min[a] - lap
      p[b] = v ? s.max[b] + (b === 1 ? 0 : lap) : s.min[b] - (b === 1 ? 0 : lap)
      pos.push(...p)
      nor.push(...n)
      uv.push(u, v)
      uv1.push(c ? (c.x + u * c.w) / WIDTH : 1 / WIDTH, c ? (c.y + v * c.h) / HEIGHT : 1 / HEIGHT)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2))
  return g
}

export function buildModel() {
  const house = new THREE.Group()
  const roof = new THREE.Group()
  let lit
  const ready = Promise.all([new Promise((r) => { lit = r }), ...waiting])
  const lightMap = new THREE.TextureLoader().load(matchMedia('(pointer: coarse)').matches ? lightPhoneUrl : lightUrl, lit, undefined, lit)
  lightMap.flipY = false
  lightMap.channel = 1
  lightMap.colorSpace = THREE.SRGBColorSpace
  lightMap.generateMipmaps = false
  lightMap.minFilter = THREE.LinearFilter
  const baked = (look, more) => std({ lightMap, lightMapIntensity: Math.PI * RANGE, ...look }, more)
  const mats = {
    plaster: baked({ color: '#ffffff' }, { kind: 'plaster' }),
    smooth: baked({ color: '#ffffff' }, { kind: 'plaster', smooth: true }),
    cut: new THREE.MeshBasicMaterial({ color: '#33464c' }),
    tile: baked({}, { kind: 'tile' }), wet: baked({}, { kind: 'wet' }), deck: baked({}, { kind: 'deck' }),
    granite: baked({}, { kind: 'granite', shine: [0.035, 2.6, 1, 0.45] }), front: baked({ color: '#bdb8b0' }, { kind: 'front' }),
    brown: baked({ color: '#443a32' }, { kind: 'brown' }), basin: baked({ color: '#8d9497', roughness: 0.35 }, { shine: [0.3, 4, 0.7, 0.4] }), night: baked({ color: '#24272a' }, { shine: [0.05, 3.2, 1, 0.5] }), grip: baked({ color: '#54595d' }, { shine: [0.25, 3.5, 0.7, 0.5] }),
    gap: baked({ color: '#4a4038' }), black: baked({ color: '#17191a', roughness: 0.12 }, { shine: [0.045, 1.5, 1, 0.8] }), glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.36, 1.12) }),
    leaf: baked({ color: '#d9d7c8' }, { kind: 'leaf' }), main: baked({ color: '#e4e4dc' }, { kind: 'leaf' }),
    entry: baked({ color: '#e4e4dc' }, { kind: 'leaf' }),
    dark: baked({ color: '#1f2426', roughness: 0.15 }), white: baked({ color: '#ffffff', roughness: 0.2 }),
    screen: baked({ color: '#8b9396', transparent: true }, { kind: 'screen' }),
    steel: baked({ color: '#d9dddf', roughness: 0.3 }, { shine: [0.42, 3.4, 0.5, 0.5] }), frame: baked({ color: '#34373b', roughness: 0.4 }),
  }
  const pane = new THREE.MeshBasicMaterial({ map: sheenTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false })
  const glass = new THREE.MeshStandardMaterial({ color: '#a9d8de', transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0.2, depthWrite: false })
  const pass = (m) => { m.raycast = () => {}; return m }

  const piles = new Map()
  solids.forEach((s, i) => {
    if (s.ghost) return
    for (const f of s.only ?? FACES) {
      let mat = f === 'py' && s.top ? s.top : s.mat
      if (mat === 'plaster' && s.smooth) mat = 'smooth'
      const key = `${s.roof ? 1 : 0}|${s.soft ? 1 : 0}|${mat}`
      if (!piles.has(key)) piles.set(key, [])
      piles.get(key).push([i, f])
    }
  })
  for (const [key, list] of piles) {
    const [up, soft, mat] = key.split('|')
    const m = new THREE.Mesh(facesOf(list), mats[mat])
    m.castShadow = !(mat === 'tile' || mat === 'wet' || mat === 'deck')
    m.receiveShadow = true
    if (+soft) pass(m)
    ;(+up ? roof : house).add(m)
  }
  for (const { r: [x1, y1, x2, y2], y0, y1: top } of panes) {
    const [ax, az] = toWorld(x1, y1)
    const [bx, bz] = toWorld(x2, y2)
    const m = new THREE.Mesh(new THREE.BoxGeometry(bx - ax, top - y0, bz - az), glass)
    m.position.set((ax + bx) / 2, (y0 + top) / 2, (az + bz) / 2)
    house.add(m)
  }
  for (const [x1, y1, x2, y2, h] of railings) {
    const across = x2 - x1 > y2 - y1
    const [a, b, mid] = across ? [x1, x2, (y1 + y2) / 2] : [y1, y2, (x1 + x2) / 2]
    const count = Math.max(1, Math.round((b - a) / PX_PER_M / 1.4))
    const step = (b - a) / count
    for (let i = 0; i < count; i++) {
      const [px, pz] = across ? toWorld(a + (i + 0.5) * step, mid) : toWorld(mid, a + (i + 0.5) * step)
      const m = pass(new THREE.Mesh(new THREE.PlaneGeometry((step - 5) / PX_PER_M, h - 0.13), pane))
      m.position.set(px, 0.08 + (h - 0.13) / 2, pz)
      if (!across) m.rotation.y = Math.PI / 2
      house.add(m)
    }
  }
  const fit = buildFittings(std)
  house.add(fit.wall, fit.entry)
  roof.add(fit.roof)

  house.userData.glass = glass
  house.userData.light = lightMap
  const shiny = [...house.children, ...roof.children].filter((m) => m.material === mats.tile || m.material === mats.wet)
  const entry = [...house.children.filter((m) => m.material === mats.entry), fit.entry]
  return { house, roof, shiny, ready, entry }
}

export function buildPano() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { map: { value: null }, opacity: { value: 0 }, offset: { value: 0 } },
    vertexShader: `
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 dir;
      uniform sampler2D map;
      uniform float opacity;
      uniform float offset;
      void main() {
        vec3 d = normalize(dir);
        float u = fract(atan(d.x, -d.z) / 6.28318530718 + 0.5 + offset);
        float v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265359 + 0.5;
        gl_FragColor = vec4(texture2D(map, vec2(u, v)).rgb, opacity);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(7, 64, 48), material)
  mesh.frustumCulled = false
  mesh.visible = false
  return mesh
}

function markMap(draw) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  draw(c.getContext('2d'))
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

let marks
export function buildRing() {
  marks ??= {
    ring: markMap((g) => {
      const disc = (r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill() }
      const band = (r, width, stroke) => { g.strokeStyle = stroke; g.lineWidth = width; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke() }
      disc(104, 'rgba(251,244,232,.32)')
      band(110, 22, 'rgba(10,40,48,.35)')
      band(108, 13, '#fffaf0')
      disc(34, '#c8412d')
    }),
    arrow: markMap((g) => {
      g.lineCap = g.lineJoin = 'round'
      for (const [width, stroke] of [[58, 'rgba(10,40,48,.35)'], [44, '#fffaf0'], [22, '#c8412d']]) {
        g.strokeStyle = stroke
        g.lineWidth = width
        g.beginPath(); g.moveTo(58, 160); g.lineTo(128, 90); g.lineTo(198, 160); g.stroke()
      }
    }),
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: marks.ring, transparent: true, depthTest: false, toneMapped: false }),
  )
  m.renderOrder = 5
  m.userData.point = (turn) => {
    m.material.map = turn === null ? marks.ring : marks.arrow
    m.rotation.y = turn ?? 0
  }
  return m
}
