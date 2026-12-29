import cityUrl from './city.json?url'
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { shared } from './sky.js'
import { toWorld } from './home.js'
import { unpack } from './unpack.js'

const GROUND = -52
const SEA = -74.5
export { SEA }

let seed = 11
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

export function facadeMaterial(options) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...options })
  m.onBeforeCompile = (s) => {
    s.uniforms.night = shared.night
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 facade;\nvarying vec3 vFacade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacade = facade;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFacade;\nuniform float night;\nfloat pane;\nfloat lamp;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 cell = vFacade.xy / vec2(3.3, 3.15);
        vec2 f = fract(cell);
        vec2 soft = clamp(fwidth(cell) * 1.2, 0.02, 0.5);
        vec2 on = smoothstep(vec2(0.2, 0.3) - soft, vec2(0.2, 0.3) + soft, f) * (1.0 - smoothstep(vec2(0.8, 0.8) - soft, vec2(0.8, 0.8) + soft, f));
        pane = on.x * on.y * step(0.5, vFacade.z);
        vec2 id = floor(cell);
        lamp = step(0.52, fract(sin(dot(id, vec2(12.98, 78.23)) + vFacade.z * 37.0) * 43758.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.12, 0.16), pane * 0.82);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.62, 0.28) * pane * lamp * night * 1.3;')
  }
  return m
}

export class Solid {
  constructor() { this.p = []; this.n = []; this.c = []; this.f = [] }
  tri(a, b, c, color, fac = 0) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const l = Math.hypot(...n) || 1
    for (const q of [a, b, c]) {
      this.p.push(q[0], q[1], q[2])
      this.n.push(n[0] / l, n[1] / l, n[2] / l)
      this.c.push(color.r, color.g, color.b)
      this.f.push(fac && q[3] !== undefined ? q[3] : 0, fac && q[4] !== undefined ? q[4] : 0, fac)
    }
  }
  prism(poly, y0, y1, side, top, glazed = 0, base = y0) {
    let along = 0
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]
      const b = poly[(i + 1) % poly.length]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const fit = Math.max(1, Math.round(len / 3.3)) * 3.3
      const g = len > 2.4 ? glazed : 0
      const A = [a[0], y0, a[1], along, y0 - base]
      const B = [b[0], y0, b[1], along + fit, y0 - base]
      const C = [b[0], y1, b[1], along + fit, y1 - base]
      const D = [a[0], y1, a[1], along, y1 - base]
      this.tri(A, D, C, side, g)
      this.tri(A, C, B, side, g)
      along += fit
    }
    if (!top) return
    const pts = poly.map((q) => new THREE.Vector2(q[0], q[1]))
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts, [])) {
      const t = [i, j, k].map((q) => [pts[q].x, y1, pts[q].y])
      const flip = (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) - (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]) > 0
      this.tri(t[0], flip ? t[2] : t[1], flip ? t[1] : t[2], top)
    }
  }
  hip(poly, y, color) {
    let best = [0, 1, 0]
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (l > best[0]) best = [l, (b[0] - a[0]) / l, (b[1] - a[1]) / l]
    })
    let [, ux, uz] = best
    const span = (x, z) => { const d = poly.map((q) => q[0] * x + q[1] * z); return [Math.min(...d) - 0.4, Math.max(...d) + 0.4] }
    let s = span(ux, uz)
    let t = span(-uz, ux)
    if (t[1] - t[0] > s[1] - s[0]) { [ux, uz] = [-uz, ux]; [s, t] = [t, span(-uz, ux)] }
    const at = (a, b, h) => [a * ux - b * uz, h, a * uz + b * ux]
    const half = (t[1] - t[0]) / 2
    const mid = (t[0] + t[1]) / 2
    const h = y + half * 0.5
    const c = [at(s[0], t[0], y), at(s[1], t[0], y), at(s[1], t[1], y), at(s[0], t[1], y)]
    const r = [at(s[0] + half, mid, h), at(s[1] - half, mid, h)]
    this.tri(c[0], r[0], r[1], color); this.tri(c[0], r[1], c[1], color)
    this.tri(c[1], r[1], c[2], color)
    this.tri(c[2], r[1], r[0], color); this.tri(c[2], r[0], c[3], color)
    this.tri(c[3], r[0], c[0], color)
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.setAttribute('facade', new THREE.Float32BufferAttribute(this.f, 3))
    return g
  }
}

const pairs = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2] / 10, flat[i * 2 + 1] / 10])
const col = (c) => new THREE.Color(c)

const plan = (list) => list.map(([x, y]) => toWorld(x, y))
const footprint = [
  [540, 135], [1312, 135], [1312, 471], [1485, 471], [1485, 140], [2172, 140], [2172, 1262], [1790, 1262],
  [1790, 1545], [1043, 1545], [1043, 1182], [848, 1182], [848, 1117], [540, 1117],
]
const boxOf = ([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]]

const outline = [
  [540, 471], [1485, 471], [1485, 140], [2172, 140], [2172, 1262], [1788, 1262], [1788, 1700], [1912, 1700], [1912, 1830], [2224, 1830],
  [2224, 2376], [2406, 2376], [2406, 3000], [1378, 3000], [1378, 2766], [1196, 2766], [1196, 3286], [-130, 3286], [-130, 2896], [-312, 2896],
  [-312, 3078], [-1313, 3078], [-1313, 2363], [-1183, 2363], [-1183, 1843], [-845, 1843], [-845, 1700], [-708, 1700], [-708, 1262],
  [-1092, 1262], [-1092, 140], [-405, 140], [-405, 471],
]
const terraces = [[[-232, 135], [1312, 135], [1312, 471], [-232, 471]], [[897, 3286], [897, 3559], [169, 3559], [169, 3286]]]
const STOREY = 3.15

function ghost(order, fill) {
  const walls = new Solid()
  const slabs = new Solid()
  const edges = []
  fill(walls, slabs, edges)
  const group = new THREE.Group()
  const parts = [[walls, '#4fa9d2', 0.46], [slabs, '#d3effa', 0.7]].map(([solid, color, opacity]) => {
    const geometry = solid.geometry()
    const mask = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }))
    mask.renderOrder = order
    mask.castShadow = true
    const skin = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }))
    skin.renderOrder = order + 1
    group.add(mask, skin)
    return { skin, mask, opacity }
  })
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(edges, 3)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }))
  lines.renderOrder = order + 1.5
  group.add(lines)
  parts.push({ skin: lines, opacity: 0.85 })
  const fade = (k) => {
    for (const p of parts) { p.skin.visible = k > 0.002; p.skin.material.opacity = p.opacity * k; if (p.mask) p.mask.material.depthWrite = k > 0.002 }
  }
  return { group, fade }
}

export function buildTower() {
  const white = col('#ffffff')
  const ring = (edges, list, y) => plan(list).forEach((a, i, p) => {
    const b = p[(i + 1) % p.length]
    edges.push(a[0], y, a[1], b[0], y, b[1])
  })
  const posts = (edges, y0, y1) => { for (const [x, z] of plan(outline)) edges.push(x, y0, z, x, y1, z) }
  const storey = (walls, slabs, edges, y) => {
    ring(edges, outline, y + STOREY)
    for (const t of terraces) ring(edges, t, y)
    walls.prism(plan(outline), y, y + STOREY - 0.3, white, null)
    slabs.prism(plan(outline), y + STOREY - 0.3, y + STOREY, white, white)
    for (const t of terraces) slabs.prism(plan(t), y - 0.3, y, white, white)
  }
  const lower = ghost(10, (walls, slabs, edges) => {
    posts(edges, GROUND - 4, 0)
    walls.prism(plan(outline), GROUND - 4, -16 * STOREY, white, null)
    for (let i = -16; i < 0; i++) storey(walls, slabs, edges, i * STOREY)
  })
  const upper = ghost(12, (walls, slabs, edges) => {
    posts(edges, 0, 18 * STOREY + 1.2)
    ring(edges, outline, 18 * STOREY + 1.2)
    for (let i = 0; i <= 17; i++) storey(walls, slabs, edges, i * STOREY)
    slabs.prism(plan(outline), 18 * STOREY, 18 * STOREY + 1.2, white, white)
    walls.prism(plan([[-200, 900], [1300, 900], [1300, 2500], [-200, 2500]]), 18 * STOREY + 1.2, 18 * STOREY + 5, white, white)
  })
  const second = ghost(7, (walls, slabs, edges) => {
    posts(edges, GROUND - 4, 10 * STOREY + 1.2)
    ring(edges, outline, 10 * STOREY + 1.2)
    walls.prism(plan(outline), GROUND - 4, -16 * STOREY, white, null)
    for (let i = -16; i <= 9; i++) storey(walls, slabs, edges, i * STOREY)
    slabs.prism(plan(outline), 10 * STOREY, 10 * STOREY + 1.2, white, white)
    walls.prism(plan([[-200, 900], [1300, 900], [1300, 2500], [-200, 2500]]), 10 * STOREY + 1.2, 10 * STOREY + 5, white, white)
  })
  second.group.position.set(-48.5, 0, 0.8)
  return { second: second.group, lower: lower.group, upper: upper.group, fadeUpper: upper.fade }
}

export function buildShell() {
  const white = col('#ffffff')
  const slab = new Solid()
  slab.prism(plan(footprint), -0.32, -0.01, white, white)
  return { base: new THREE.Mesh(slab.geometry(), new THREE.MeshBasicMaterial({ color: '#dfe2e2' })) }
}

export async function buildCity(small) {
  const data = unpack(await (await fetch(cityUrl)).json())
  const [oe, on] = data.origin
  const b = (data.bearing * Math.PI) / 180
  const re = Math.sin(b)
  const rn = Math.cos(b)
  const inland = (x, z) => {
    const e = oe + x * re + z * rn
    const n = on + x * rn - z * re
    const c = data.coast
    const i = THREE.MathUtils.clamp((n - c[0][0]) / 50, 0, c.length - 1.001)
    const k = Math.floor(i)
    return e - (c[k][1] + (c[k + 1][1] - c[k][1]) * (i - k))
  }
  const height = (x, z) => {
    const d = inland(x, z)
    return d < 0 ? SEA - 3 : SEA + 0.2 + (GROUND - SEA - 0.2) * THREE.MathUtils.smoothstep(d, 0, 240)
  }

  const group = new THREE.Group()
  const paints = { town: '#a89b83', farm: '#a09656', field: '#a5965f', scrub: '#85854f', earth: '#c6a878', industry: '#b0a797', orchard: '#66783e', forest: '#3d5029', park: '#6f8747', sand: '#e8d3a4', pitch: '#619750', water: '#3b6a78' }
  const widths = [15, 11, 8, 6.5]
  const areas = data.areas.map(([k, p]) => [k, pairs(p)])
  const roads = data.roads.map(([c, one, p]) => [c, one, pairs(p)])

  const paint = (half, px) => {
    const c = document.createElement('canvas')
    c.width = c.height = px
    const g = c.getContext('2d')
    const s = px / (half * 2)
    g.fillStyle = '#a19666'
    g.fillRect(0, 0, px, px)
    g.setTransform(s, 0, 0, s, px / 2, px / 2)
    for (const [k, p] of areas) {
      g.beginPath()
      p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)))
      g.closePath()
      g.fillStyle = paints[k]
      g.fill()
      if (k === 'town' && half > 5000) {
        g.save()
        g.clip()
        const xs = p.map((q) => q[0])
        const zs = p.map((q) => q[1])
        const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
        const count = Math.min(((x1 - x0) * (z1 - z0)) / 500, 9000)
        for (let i = 0; i < count; i++) {
          g.fillStyle = ['#b4694a', '#e4dccd', '#5f7040', '#c98a68'][Math.floor(rnd() * 4)]
          g.fillRect(x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0), 11, 11)
        }
        g.restore()
      }
    }
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(60,55,25,.10)' : 'rgba(255,240,205,.09)'
      const r = (3 + rnd() * 16) * (half > 5000 ? 5 : 1)
      g.fillRect((rnd() - 0.5) * 2 * half, (rnd() - 0.5) * 2 * half, r, r * (0.4 + rnd()))
    }
    g.lineCap = g.lineJoin = 'round'
    for (const [over, color] of [[2.6, '#bcb3a3'], [0, '#6d6a66']]) {
      for (const [c, , p] of roads) {
        g.beginPath()
        p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)))
        g.strokeStyle = color
        g.lineWidth = widths[c] + over
        g.stroke()
      }
    }
    if (half < 5000) {
      g.setLineDash([5, 7])
      g.strokeStyle = '#e9e4d8'
      g.lineWidth = 0.6
      for (const [c, , p] of roads) if (c < 3) { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.stroke() }
      g.setLineDash([])
    }
    g.strokeStyle = '#5d5148'
    g.lineWidth = 5
    for (const r of data.rail) { g.beginPath(); pairs(r).forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.stroke() }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 16
    return t
  }
  const land = (half, cells, px, hole) => {
    const geo = new THREE.PlaneGeometry(half * 2, half * 2, cells, cells).rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)))
    if (hole) {
      const keep = []
      const ix = geo.index.array
      for (let i = 0; i < ix.length; i += 3) {
        const cx = (pos.getX(ix[i]) + pos.getX(ix[i + 1]) + pos.getX(ix[i + 2])) / 3
        const cz = (pos.getZ(ix[i]) + pos.getZ(ix[i + 1]) + pos.getZ(ix[i + 2])) / 3
        if (Math.max(Math.abs(cx), Math.abs(cz)) > hole) keep.push(ix[i], ix[i + 1], ix[i + 2])
      }
      geo.setIndex(keep)
    }
    geo.computeVertexNormals()
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: paint(half, px) }))
    m.receiveShadow = !hole
    group.add(m)
  }
  land(1400, 140, small ? 2048 : 4096)
  land(14000, 200, small ? 2048 : 4096, 1400)

  const solid = new Solid()
  const walls = ['#e9dfcd', '#ddd0ba', '#f0e8da', '#d3c5ae', '#e6d6c2'].map(col)
  const roofs = ['#b4583a', '#a84d33', '#c26a48', '#9c4a36', '#bd6242'].map(col)
  const flats = ['#cbc3b4', '#bdb5a6', '#d8d0c2'].map(col)
  const pick = (l) => l[Math.floor(rnd() * l.length)]
  for (const [h10, red, flat] of data.buildings) {
    const p = pairs(flat)
    const h = h10 / 10
    const y = height(p[0][0], p[0][1])
    if (y < SEA) continue
    solid.prism(p, y - 2, y + h, h > 25 ? col('#f1ece2') : pick(walls), pick(flats), h > 5 ? 1 + rnd() * 0.4 : 0, y)
    if (red) solid.hip(p, y + h, pick(roofs))
    else if (h > 20) {
      const cx = p.reduce((a, q) => a + q[0], 0) / p.length
      const cz = p.reduce((a, q) => a + q[1], 0) / p.length
      solid.prism([[cx - 3, cz - 3], [cx + 3, cz - 3], [cx + 3, cz + 3], [cx - 3, cz + 3]], y + h, y + h + 3.5, pick(walls), pick(flats))
    }
  }
  const pale = col('#d9d6d0')
  for (const [x, z, h] of data.chimneys) {
    const y = height(x, z)
    const ring = (r) => Array.from({ length: 12 }, (_, i) => [x + r * Math.cos((i / 12) * 6.283), z + r * Math.sin((i / 12) * 6.283)])
    solid.prism(ring(10), y, y + h * 0.5, pale, null)
    solid.prism(ring(8), y + h * 0.5, y + h * 0.93, pale, null)
    solid.prism(ring(7.6), y + h * 0.93, y + h, col('#b5402f'), pale)
    solid.prism([[x + 40, z - 45], [x + 130, z - 45], [x + 130, z + 45], [x + 40, z + 45]], y, y + 62, col('#a9b4ba'), pale)
  }
  const block = new THREE.Mesh(solid.geometry(), facadeMaterial())
  block.castShadow = block.receiveShadow = true
  group.add(block)

  const ball = new THREE.IcosahedronGeometry(1, 1)
  ball.deleteAttribute('normal')
  ball.deleteAttribute('uv')
  const treeGeo = mergeVertices(ball)
  const wobble = treeGeo.attributes.position
  for (let i = 0; i < wobble.count; i++) {
    const k = 0.86 + 0.28 * Math.abs(Math.sin(wobble.getX(i) * 9 + wobble.getY(i) * 7 + wobble.getZ(i) * 5))
    wobble.setXYZ(i, wobble.getX(i) * k, wobble.getY(i) * k, wobble.getZ(i) * k)
  }
  treeGeo.computeVertexNormals()
  const list = data.trees
  const leaves = new THREE.MeshLambertMaterial({ flatShading: true })
  const groves = new Map()
  const o = new THREE.Object3D()
  const greens = ['#4d6a31', '#5c7838', '#41592c', '#6d8044', '#38502b'].map(col)
  for (let i = 0; i < list.length / 3; i++) {
    const [x, z, wood] = [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]]
    const r = wood ? 5 + rnd() * 5 : 2 + rnd() * 2.6
    o.position.set(x, height(x, z) + r * (wood ? 0.9 : 0.95), z)
    o.scale.set(r, r * (wood ? 1.25 : 1.05), r)
    o.rotation.y = rnd() * 6
    o.updateMatrix()
    const grove = `${Math.floor(x / 350)}|${Math.floor(z / 350)}`
    if (!groves.has(grove)) groves.set(grove, [])
    groves.get(grove).push([o.matrix.clone(), pick(greens)])
  }
  for (const grove of groves.values()) {
    const trees = new THREE.InstancedMesh(treeGeo, leaves, grove.length)
    grove.forEach(([m, c], i) => { trees.setMatrixAt(i, m); trees.setColorAt(i, c) })
    trees.castShadow = true
    group.add(trees)
  }

  const lanes = roads.filter(([c, , p]) => c < 3 && Math.min(...p.map((q) => Math.hypot(...q))) < 1700).map(([c, one, p]) => {
    const at = [0]
    for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
    return { c, one, p, at, len: at.at(-1) }
  }).filter((l) => l.len > 90)
  const total = lanes.reduce((a, l) => a + l.len * (l.c ? 1 : 3), 0)
  const cars = []
  for (const l of lanes) {
    const n = Math.round((320 * l.len * (l.c ? 1 : 3)) / total)
    for (let i = 0; i < n; i++) cars.push({ l, s: rnd() * l.len, v: (l.c ? 11 : 26) * (0.8 + rnd() * 0.4), back: !l.one && rnd() > 0.5, off: l.c ? 2 : 2 + Math.floor(rnd() * 2) * 3.4 - 3.5 })
  }
  const carMat = new THREE.MeshLambertMaterial({ emissive: '#ffd9a0', emissiveIntensity: 0 })
  const traffic = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 1.5, 4.4), carMat, cars.length)
  cars.forEach((_, i) => traffic.setColorAt(i, col(['#ffffff', '#d5d8db', '#2c3034', '#8c1f1f', '#31557c', '#a7abad'][i % 6])))
  traffic.frustumCulled = false
  group.add(traffic)
  const drive = (dt) => {
    cars.forEach((c, i) => {
      c.s = (c.s + c.v * dt) % c.l.len
      const s = c.back ? c.l.len - c.s : c.s
      let k = 1
      while (k < c.l.at.length - 1 && c.l.at[k] < s) k++
      const [a, q] = [c.l.p[k - 1], c.l.p[k]]
      const seg = c.l.at[k] - c.l.at[k - 1] || 1
      const t = (s - c.l.at[k - 1]) / seg
      const dx = (q[0] - a[0]) / seg
      const dz = (q[1] - a[1]) / seg
      const side = c.back ? -c.off : c.off
      const x = a[0] + dx * seg * t - dz * side
      const z = a[1] + dz * seg * t + dx * side
      o.position.set(x, GROUND + 0.8, z)
      if (inland(x, z) < 240) o.position.y = height(x, z) + 0.8
      o.rotation.set(0, Math.atan2(dx, dz), 0)
      o.scale.setScalar(1)
      o.updateMatrix()
      traffic.setMatrixAt(i, o.matrix)
    })
    traffic.instanceMatrix.needsUpdate = true
    carMat.emissiveIntensity = shared.night.value * 1.6
  }
  drive(0)

  const puff = document.createElement('canvas')
  puff.width = puff.height = 64
  const pg = puff.getContext('2d')
  const grad = pg.createRadialGradient(32, 32, 2, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,.55)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  pg.fillStyle = grad
  pg.fillRect(0, 0, 64, 64)
  const steam = Array.from({ length: 14 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(puff), transparent: true, depthWrite: false }))
    group.add(s)
    return s
  })
  const [sx, sz, sh] = data.chimneys.at(-1)
  const blow = (time) => steam.forEach((s, i) => {
    const t = (time * 0.018 + i / steam.length) % 1
    s.position.set(sx + t * 420, GROUND + sh + 10 + t * 95, sz + t * 60)
    s.scale.setScalar(26 + t * 150)
    s.material.opacity = (1 - t) * Math.min(t * 8, 1) * 0.8
    s.material.color.copy(shared.horizon.value).lerp(new THREE.Color('#ffffff'), 0.5 * (1 - shared.night.value))
  })
  blow(0)
  const at = new THREE.Vector3()
  const carsIn = (view, near) => {
    const e = traffic.instanceMatrix.array
    return cars.some((_, i) => view.intersectsSphere(near.set(at.set(e[i * 16 + 12], e[i * 16 + 13], e[i * 16 + 14]), 3)))
  }
  return { group, drive, blow, inland, carsIn, marks: data.marks }
}
