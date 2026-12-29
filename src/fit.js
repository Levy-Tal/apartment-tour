import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fittings, lamps, toWorld } from './home.js'
import { TURN } from './plan.js'
import cubes from './baked/probes.json'

const CELL = 256
const ACROSS = 8
const cells = {}

function plates() {
  const c = document.createElement('canvas')
  c.width = c.height = CELL * ACROSS
  const g = c.getContext('2d')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, c.width, c.height)
  const dot = (x, y, r, fill = '#2b2f31') => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
  const bar = (x, y, w, h, fill = '#2b2f31') => { g.fillStyle = fill; g.fillRect(x, y, w, h) }
  const edge = (x, y, w, h, color = '#b9bdbe', width = 4) => { g.strokeStyle = color; g.lineWidth = width; g.strokeRect(x, y, w, h) }
  const words = (text, x, y, size, fill = '#5a6164') => { g.fillStyle = fill; g.font = `600 ${size}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y) }
  const frame = () => { edge(3, 3, 250, 250, '#9ea5a7', 8); edge(30, 30, 196, 196, '#b4babc', 5) }
  const pins = (x, y, k) => { dot(x, y, 58 * k, '#e6e8e8'); g.strokeStyle = '#aeb3b5'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 58 * k, 0, 7); g.stroke(); dot(x - 26 * k, y - 14 * k, 9 * k); dot(x + 26 * k, y - 14 * k, 9 * k); dot(x, y + 26 * k, 9 * k) }
  const keys = (n) => { frame(); for (let i = 0; i < n; i++) { const w = 196 / n; edge(30 + i * w, 30, w, 196, '#a9aeb0', 4); bar(30 + i * w + w / 2 - 9, 52, 18, 4, '#9aa0a2') } }
  const draw = {
    plain: () => {}, blank: frame, socket: () => { frame(); pins(128, 128, 1.35) }, double: () => { frame(); pins(80, 128, 0.72); pins(176, 128, 0.72) },
    multi: () => { edge(3, 3, 250, 250, '#c9cdce', 5); for (let i = 0; i < 8; i++) pins(36 + (i % 4) * 61, 80 + (i >> 2) * 96, 0.46) },
    sealed: () => { edge(3, 3, 250, 250, '#aeb3b5', 6); bar(22, 22, 212, 212, '#e3e6e7'); edge(22, 22, 212, 212, '#8f9698', 5); bar(98, 206, 60, 12, '#9aa1a3'); g.globalAlpha = 0.35; pins(128, 118, 1.2); g.globalAlpha = 1 },
    switch1: () => keys(1), switch2: () => keys(2), switch3: () => keys(3), switch4: () => keys(4),
    shutter: () => { keys(2); words('▲', 79, 128, 44); words('▼', 177, 128, 44) },
    data: () => { frame(); for (const x of [84, 172]) { bar(x - 28, 104, 56, 46, '#2b2f31'); bar(x - 12, 146, 24, 12, '#2b2f31') } },
    tv: () => { frame(); for (const x of [84, 172]) { dot(x, 128, 30, '#b9bdbf'); dot(x, 128, 17, '#eceeee'); dot(x, 128, 6) } },
    heater: () => { keys(1); bar(116, 176, 24, 12, '#d8492f'); words('☼', 128, 116, 70) }, timer: () => { frame(); bar(52, 56, 152, 84, '#4d5a58'); words('18:00', 128, 98, 46, '#cfe3d4'); for (const x of [72, 128, 184]) dot(x, 182, 13, '#c4c8ca') },
    warmer: () => { bar(0, 0, 256, 256, '#eceeee'); for (let i = 0; i < 6; i++) bar(14, 34 + i * 34, 228, 14, '#83898b') },
    thermostat: () => { edge(3, 3, 250, 250, '#c9cdce', 5); bar(36, 44, 184, 110, '#20282a'); words('24°', 128, 102, 74, '#e9f3f2'); for (const x of [76, 128, 180]) dot(x, 200, 13, '#c4c8ca') },
    intercom: () => { bar(0, 0, 256, 256, '#f1f2f2'); bar(24, 24, 208, 150, '#1c2426'); for (const x of [60, 105, 150, 195]) dot(x, 214, 13, '#b9bfc1') },
    board: () => { edge(6, 6, 244, 244, '#a7adaf', 6); edge(18, 18, 220, 220, '#cdd1d2', 4); bar(214, 112, 10, 34, '#7d8486') },
    comms: () => { edge(6, 6, 244, 244, '#a7adaf', 6); for (let i = 0; i < 5; i++) bar(80, 196 + i * 9, 96, 4, '#a7adaf'); bar(214, 112, 10, 34, '#7d8486') },
    linear: () => { bar(0, 0, 256, 256, '#f4f5f5'); for (let i = 0; i < 4; i++) bar(0, 34 + i * 52, 256, 32, '#33393b') },
    grille: () => { bar(0, 0, 256, 256, '#f2f3f3'); bar(12, 16, 232, 224, '#4a5052'); for (let i = 0; i < 10; i++) bar(12, 16 + i * 22.4, 232, 12, '#eceeee'); bar(124, 16, 8, 224, '#eceeee') },
    hatch: () => { bar(0, 0, 256, 256, '#fafafa'); edge(6, 6, 244, 244, '#8d9496', 4); dot(24, 128, 6, '#9aa1a3'); dot(232, 128, 6, '#9aa1a3') },
    holes: () => { bar(0, 0, 256, 256, '#eceeee'); for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if (Math.hypot(i - 4, j - 4) < 4.4) dot(28 + i * 25, 28 + j * 25, 7, '#767d7f') },
    rings: () => { bar(0, 0, 256, 256, '#d9dcdd'); for (let i = 11; i > 0; i--) dot(128, 128, i * 11, i % 2 ? '#8d9496' : '#d3d7d8') },
    breaker: () => { edge(3, 3, 250, 250, '#8f9698', 6); dot(128, 128, 62, '#d8b52f'); bar(112, 74, 32, 108, '#b22f22') },
    oven: () => { bar(0, 0, 256, 256, '#15181a'); bar(0, 0, 256, 50, '#2a2e30'); const q = g.createLinearGradient(30, 80, 226, 230); q.addColorStop(0, '#30373a'); q.addColorStop(0.5, '#1d2224'); q.addColorStop(1, '#282e31'); g.fillStyle = q; g.fillRect(26, 92, 204, 140); edge(26, 92, 204, 140, '#454c4f', 3) },
    dispenser: () => { bar(0, 0, 256, 256, '#1b1f21'); bar(0, 0, 256, 66, '#3a4043'); for (const x of [50, 90, 130, 170, 210]) dot(x, 33, 7, '#b9e1ec'); bar(24, 84, 208, 156, '#0c0e0f'); bar(74, 84, 30, 52, '#8c9496'); bar(152, 84, 30, 52, '#8c9496'); bar(24, 224, 208, 16, '#5b6265') },
    vent: () => { bar(0, 0, 256, 256, '#1a1d1f'); for (let i = 0; i < 5; i++) bar(0, 22 + i * 48, 256, 22, '#5a6164') },
    hob: () => { bar(0, 0, 256, 256, '#15181a'); g.strokeStyle = '#5a6265'; g.lineWidth = 3; for (const [x, y, r] of [[66, 72, 38], [186, 72, 50], [66, 186, 50], [186, 186, 38]]) for (const k of [1, 0.55]) { g.beginPath(); g.arc(x, y, r * k, 0, 7); g.stroke() } },
    hoodface: () => { bar(0, 0, 256, 256, '#c9ced0'); for (const x of [200, 214, 228]) dot(x, 128, 5, '#4a5255') },
    flush: () => { edge(3, 3, 250, 250, '#aab0b2', 8); edge(26, 44, 120, 168, '#aab0b2', 6); edge(156, 44, 74, 168, '#aab0b2', 6) },
  }
  Object.keys(draw).forEach((k, i) => {
    const x = (i % ACROSS) * CELL, y = Math.floor(i / ACROSS) * CELL
    cells[k] = [x, y]
    g.save(); g.beginPath(); g.rect(x, y, CELL, CELL); g.clip(); g.translate(x, y); draw[k](); g.restore()
  })
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const box = (w, h, d, x = 0, y = 0, z = d / 2) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
const rod = (r, len, x, y, z, way = 'y', r2 = r, seg = 20) => {
  const g = new THREE.CylinderGeometry(r2, r, len, seg)
  if (way === 'z') g.rotateX(Math.PI / 2)
  if (way === 'x') g.rotateZ(Math.PI / 2)
  return g.translate(x, y, z)
}
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg)
const plate = (cell, w, h, d = 0.009, x = 0, y = 0) => { const g = box(w, h, d, x, y); g.userData.cell = cell; return g }

const FACEPLATES = { socket: 1, blank: 1, sealed: 1.05, switch1: 1, switch2: 1, data: 1, tv: 1, shutter: 1, heater: 1, timer: 1 }
function parts(kind, w, h) {
  if (FACEPLATES[kind]) return [['white', plate(kind, 0.086, 0.086, kind === 'sealed' ? 0.028 : 0.009)]]
  switch (kind) {
    case 'double': return [['white', plate('double', 0.15, 0.086)]]
    case 'switch3': return [['white', plate(kind, 0.12, 0.086)]]
    case 'switch4': return [['white', plate(kind, 0.15, 0.086)]]
    case 'multi': return [['white', plate(kind, 0.25, 0.13)]]
    case 'warmer': return [['white', plate(kind, 0.34, 0.09, 0.03)]]
    case 'thermostat': return [['white', plate(kind, 0.12, 0.09, 0.02)]]
    case 'intercom': return [['white', plate(kind, 0.15, 0.19, 0.03)]]
    case 'board': return [['white', plate(kind, 0.42, 0.62, 0.018)]]
    case 'comms': return [['white', plate(kind, 0.42, 0.42, 0.018)]]
    case 'breaker': return [['white', plate(kind, 0.1, 0.1, 0.06)]]
    case 'chime': return [['white', plate('holes', 0.11, 0.15, 0.035)]]
    case 'speaker': return [['white', plate('holes', 0.17, 0.17, 0.05)]]
    case 'flush': return [['steel', plate(kind, 0.24, 0.16, 0.01)]]
    case 'linear': return [['white', plate(kind, w, h, 0.012)]]
    case 'grille': return [['white', plate(kind, w, h, 0.014)]]
    case 'hatch': return [['white', plate(kind, w, h, 0.004)]]
    case 'round': return [['white', rod(0.125, 0.02, 0, 0, 0.01, 'z', 0.115, 40)], ['dark', rod(0.095, 0.004, 0, 0, 0.0215, 'z', 0.095, 40)], ['white', rod(0.062, 0.02, 0, 0, 0.03, 'z', 0.062, 40)]]
    case 'exhaust': return [['white', plate('rings', 0.19, 0.19, 0.015)]]
    case 'hole': return [['white', rod(0.066, 0.012, 0, 0, 0.006, 'z', 0.06, 32)], ['dark', rod(0.05, 0.004, 0, 0, 0.0135, 'z', 0.05, 32)]]
    case 'valve': return [['steel', rod(0.1, 0.03, 0, 0, 0.015, 'z', 0.1, 32)], ['steel', rod(0.075, 0.05, 0, 0, 0.05, 'z', 0.07, 32)], ['steel', box(0.09, 0.016, 0.016, 0, 0, 0.085)]]
    case 'smoke': return [['white', rod(0.052, 0.018, 0, 0, 0.009, 'z', 0.05, 32)], ['white', rod(0.044, 0.024, 0, 0, 0.029, 'z', 0.03, 32)], ['dark', rod(0.045, 0.003, 0, 0, 0.0195, 'z', 0.045, 32)]]
    case 'sprinkler': return [['white', rod(0.034, 0.008, 0, 0, 0.004, 'z', 0.03, 28)], ['steel', rod(0.009, 0.04, 0, 0, 0.026, 'z')], ['steel', rod(0.02, 0.003, 0, 0, 0.047, 'z')]]
    case 'tap': return [['steel', rod(0.012, 0.09, 0, 0, 0.045, 'z')], ['steel', rod(0.01, 0.05, 0, -0.025, 0.085)], ['steel', box(0.05, 0.01, 0.014, 0, 0.022, 0.05)]]
    case 'fan': return [['white', plate('rings', 0.62, 0.62, 0.02)]]
    case 'boiler': return [['white', rod(0.29, 1.24, 0, 0, 0.66, 'z', 0.29, 48)], ['steel', rod(0.3, 0.04, 0, 0, 1.29, 'z', 0.24, 48)], ['steel', rod(0.24, 0.06, 0, 0, 0.03, 'z', 0.24, 48)]]
    case 'walllight': return [['steel', rod(0.05, 0.015, 0, 0, 0.0075, 'z', 0.05, 28)], ['steel', rod(0.008, 0.06, 0, 0, 0.04, 'z')], ['glow', rod(0.028, 0.24, 0, 0, 0.085, 'x', 0.028, 24)]]
    case 'basin': return [
      ['white', lathe([[0.001, 0.02], [0.12, 0.022], [0.17, 0.05], [0.187, 0.12], [0.2, 0.12], [0.19, 0.04], [0.15, 0]].reverse()).scale(1, 1, 0.92).translate(0, 0, 0.27)],
      ['dark', rod(0.018, 0.003, 0, 0.025, 0.27)], ['steel', rod(0.02, 0.012, 0, 0.006, 0.055)], ['steel', rod(0.012, 0.24, 0, 0.12, 0.055)], ['steel', rod(0.011, 0.13, 0, 0.235, 0.118, 'z')], ['steel', box(0.012, 0.05, 0.012, 0, 0.262, 0.055)],
    ]
    case 'toilet': return [
      ['white', lathe([[0.001, -0.3], [0.09, -0.29], [0.13, -0.22], [0.165, -0.1], [0.178, -0.012], [0.178, 0]]).scale(1, 1, 1.32).translate(0, 0, 0.29)], ['white', box(0.3, 0.24, 0.2, 0, -0.125, 0.1)],
      ['white', rod(0.182, 0.022, 0, 0.011, 0, 'y', 0.18, 40).scale(1, 1, 1.32).translate(0, 0, 0.29)], ['white', rod(0.18, 0.016, 0, 0.032, 0, 'y', 0.172, 40).scale(1, 1, 1.32).translate(0, 0, 0.29)], ['white', box(0.3, 0.036, 0.13, 0, 0.022, 0.075)],
    ]
    case 'shower': return [
      ...[-0.16, 0, 0.16].flatMap((x) => [['steel', rod(0.034, 0.012, x, 0, 0.006, 'z', 0.034, 28)], ['steel', rod(0.02, 0.05, x, 0, 0.03, 'z')]]), ...[-0.16, 0].map((x) => ['steel', box(0.01, 0.06, 0.01, x, -0.03, 0.055)]),
      ['steel', rod(0.013, 0.2, 0.16, 0.06, 0.07)], ['steel', rod(0.007, 0.5, 0.18, -0.25, 0.04)], ['steel', rod(0.012, 0.34, 0, 1, 0.17, 'z')], ['steel', rod(0.13, 0.012, 0, 0.985, 0.34, 'y', 0.13, 40)],
    ]
    case 'faucet': return [['steel', box(0.18, 0.04, 0.05, 0, 0, 0.03)], ['steel', rod(0.012, 0.13, 0, -0.01, 0.09, 'z')], ['steel', rod(0.012, 0.17, 0.12, 0.22, 0.05)]]
    case 'oven': return [['plain', plate(kind, 0.594, 0.598, 0.024)], ['steel', box(0.5, 0.018, 0.018, 0, 0.155, 0.06)], ['steel', box(0.018, 0.014, 0.04, -0.22, 0.155, 0.04)], ['steel', box(0.018, 0.014, 0.04, 0.22, 0.155, 0.04)]]
    case 'dispenser': return [['plain', plate(kind, 0.27, 0.27, 0.006)]]
    case 'vent': return [['plain', plate(kind, 0.89, 0.15, 0.03)]]
    case 'wine': {
      const out = []
      const lay = (g, x, y) => g.rotateX(Math.PI / 2).translate(x, y, -0.2)
      for (let row = 0; row < 5; row++) {
        const y = 0.155 + row * 0.136
        out.push(['wood', box(0.535, 0.02, 0.014, 0, y, 0.085)])
        for (const z of [-0.3, -0.2, -0.1, 0]) out.push(['wood', box(0.535, 0.008, 0.03, 0, y - 0.004, z)])
        for (let i = 0; i < 6; i++) {
          if ((row * 7 + i * 5) % 11 === 3) continue
          const x = -0.2175 + i * 0.087
          out.push(['bottle', lay(turned([[0, 0], [0.036, 0], [0.0375, 0.006], [0.0375, 0.165], [0.032, 0.187], [0.016, 0.21], [0.0145, 0.225]]), x, y + 0.043)])
          out.push([['foil', 'dark', 'dark', 'gold', 'dark', 'foil', 'dark'][(row * 5 + i * 3) % 7], lay(turned([[0.0145, 0.22], [0.0152, 0.222], [0.0145, 0.268], [0.016, 0.27], [0.016, 0.279], [0.0145, 0.281], [0, 0.281]]), x, y + 0.043)])
        }
      }
      return out
    }
    case 'winedoor': return [['smoke', box(0.53, 0.73, 0.006, 0, 0.005, -0.012)], ['dark', rod(0.008, 0.5, -0.274, 0.03, 0.045)], ['dark', rod(0.006, 0.045, -0.274, 0.25, 0.022, 'z')], ['dark', rod(0.006, 0.045, -0.274, -0.19, 0.022, 'z')]]
    case 'hob': return [['plain', plate(kind, 0.49, 0.76, 0.002)]]
    case 'hoodface': return [['plain', plate(kind, 0.9, 0.05, 0.003)]]
    case 'handle': return [['steel', box(0.045, 0.22, 0.008)], ['steel', rod(0.011, 0.05, 0, 0.04, 0.03, 'z')], ['steel', rod(0.01, 0.13, -0.055, 0.04, 0.055, 'x')]]
    case 'lock': return [['steel', rod(0.024, 0.014, 0, 0, 0.007, 'z', 0.022, 28)], ['steel', box(0.012, 0.034, 0.012, 0, 0, 0.02)]]
    case 'button': return [['steel', rod(0.022, 0.012, 0, 0, 0.006, 'z', 0.02, 24)]]
    case 'drain': return [['steel', rod(0.05, 0.004, 0, 0, 0.002, 'z', 0.05, 28)], ['dark', rod(0.032, 0.003, 0, 0, 0.005, 'z', 0.032, 28)]]
    case 'spout': return [['steel', rod(0.016, 0.02, 0, 0.01, 0)], ['steel', rod(0.007, 0.2, 0, 0.11, 0)], ['steel', new THREE.TorusGeometry(0.05, 0.007, 10, 20, Math.PI).rotateY(Math.PI / 2).translate(0, 0.21, 0.05)]]
    case 'bronzepane': return [['bronze', box(w, h, 0.005, 0, 0, 0)]]
    case 'shelf': return [['clear', box(w, 0.008, 0.33, 0, 0, 0)]]
    case 'plates': return [-0.27, 0.27].flatMap((k) => [0, 1, 2, 3, 4, 5].map((i) => ['white', turned([[0, 0], [0.05, 0], [0.1, 0.012], [0.102, 0.015], [0.05, 0.005], [0, 0.005]]).translate(k * w, i * 0.011, 0)]))
    case 'bowls': return [-0.3, 0.05, 0.36].flatMap((k, n) => [0, 1, 2].slice(n % 2).map((i) => ['white', turned([[0, 0], [0.03, 0], [0.034, 0.008], [0.062, 0.035], [0.073, 0.066], [0.069, 0.066], [0.056, 0.036], [0, 0.012]]).translate(k * w, i * 0.026, 0)]))
    case 'glasses': return [-0.4, -0.13, 0.13, 0.4].flatMap((k) => [-0.07, 0.07].map((z) => ['clear', turned([[0, 0], [0.032, 0.002], [0.005, 0.008], [0.004, 0.085], [0.02, 0.1], [0.037, 0.135], [0.036, 0.17], [0.029, 0.2]]).translate(k * w, 0, z)]))
    case 'kitchentap': return [['steel', rod(0.024, 0.03, 0, 0.015, 0)], ['steel', rod(0.013, 0.34, 0, 0.18, 0)], ['steel', new THREE.TorusGeometry(0.09, 0.012, 12, 24, Math.PI).rotateY(Math.PI / 2).translate(0, 0.35, 0.09)], ['steel', rod(0.014, 0.08, 0, 0.31, 0.18)], ['steel', box(0.07, 0.012, 0.012, 0.045, 0.06, 0)]]
  }
  throw new Error(kind)
}

const turned = (points) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 28)

const UP = new THREE.Vector3(0, 1, 0)
function place(g, n, at) {
  const flat = Math.abs(n.y) > 0.5
  const up = flat ? new THREE.Vector3(0, 0, -1) : UP
  const right = new THREE.Vector3().crossVectors(up, n)
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(right, up, n).setPosition(at))
}
function finish(g, cube) {
  const p = g.attributes.position.count
  const uv = g.attributes.uv
  const front = g.userData.cell
  if (front) for (let i = 0; i < p; i++) {
    const [cx, cy] = cells[i >= 16 && i < 20 ? front : 'plain']
    uv.setXY(i, (cx + 3 + uv.getX(i) * (CELL - 6)) / (CELL * ACROSS), 1 - (cy + 3 + (1 - uv.getY(i)) * (CELL - 6)) / (CELL * ACROSS))
  } else for (let i = 0; i < p; i++) uv.setXY(i, 8 / (CELL * ACROSS), 1 - 8 / (CELL * ACROSS))
  const probe = new Float32Array(p * 3)
  const nm = g.attributes.normal
  for (let i = 0; i < p; i++) for (let k = 0; k < 3; k++) {
    let sum = 0
    for (let a = 0; a < 3; a++) { const c = nm.getComponent(i, a); sum += c * c * cube[(a * 2 + (c > 0 ? 0 : 1)) * 3 + k] }
    probe[i * 3 + k] = sum
  }
  g.setAttribute('probe', new THREE.BufferAttribute(probe, 3))
  return g
}

export function buildFittings(std) {
  const map = plates()
  const mats = {
    white: std({ map, roughness: 0.3 }, { probe: true }),
    steel: std({ color: '#c9ced0', map, roughness: 0.22 }, { probe: true, shine: [0.5, 2.6, 0.4, 0.5] }),
    dark: std({ color: '#2a2f31', roughness: 0.4 }, { probe: true, shine: [0.04, 3.5, 1, 0.3] }),
    plain: std({ map, roughness: 0.2 }, { probe: true, shine: [0.05, 1.6, 1, 0.8] }),
    wood: std({ color: '#7d6044', roughness: 0.7 }, { probe: true }),
    bottle: std({ color: '#141d15', roughness: 0.1 }, { probe: true, shine: [0.06, 1.8, 1, 0.8] }),
    foil: std({ color: '#3a1218', roughness: 0.35 }, { probe: true, shine: [0.12, 3.5, 1, 0.4] }),
    gold: std({ color: '#6f5f42', roughness: 0.35 }, { probe: true, shine: [0.22, 3.5, 0.8, 0.4] }),
    smoke: std({ color: '#0d1012', roughness: 0.08, transparent: true, opacity: 0.2, depthWrite: false }, { probe: true, shine: [0.05, 0.6, 1, 0.8] }),
    bronze: std({ color: '#6b5d50', roughness: 0.3, transparent: true, opacity: 0.8, depthWrite: false }, { probe: true, shine: [0.07, 3.2, 1, 0.7] }),
    clear: std({ color: '#dfeceb', roughness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }, { probe: true, shine: [0.08, 1, 1, 0.9] }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.38, 1.18) }),
  }
  const piles = { wall: {}, roof: {}, entry: {} }
  const keep = (where, mat, g) => (piles[where][mat] ??= []).push(g)
  fittings.forEach(([kind, px, py, dir, h, w, d], i) => {
    const [x, z] = toWorld(px, py)
    const n = new THREE.Vector3(...TURN[dir])
    const where = kind === 'handle' || kind === 'lock' ? 'entry' : dir === 'D' || h >= 2.15 ? 'roof' : 'wall'
    for (const [mat, g] of parts(kind, w, d)) keep(where, mat, finish(place(g, n, new THREE.Vector3(x, h, z)), cubes[i]))
  })
  const down = new THREE.Vector3(0, -1, 0)
  lamps.forEach(([px, py, h, r], i) => {
    const [x, z] = toWorld(px, py)
    const at = new THREE.Vector3(x, h, z)
    const deep = r > 0.12 ? 0.055 : 0.02
    const cube = cubes[fittings.length + i]
    keep('roof', 'white', finish(place(rod(r, deep, 0, 0, deep / 2, 'z', r * 0.97, 48), down, at), cube))
    keep('roof', 'glow', finish(place(rod(r * 0.88, 0.006, 0, 0, deep + 0.002, 'z', r * 0.86, 48), down, at), cube))
  })
  const make = (pile) => {
    const g = new THREE.Group()
    for (const [mat, list] of Object.entries(pile)) {
      const m = new THREE.Mesh(mergeGeometries(list.map((q) => (q.index ? q.toNonIndexed() : q))), mats[mat])
      m.raycast = () => {}
      m.receiveShadow = mat !== 'glow'
      m.renderOrder = { clear: 1, bronze: 2, smoke: 2 }[mat] ?? 0
      g.add(m)
    }
    return g
  }
  return { wall: make(piles.wall), roof: make(piles.roof), entry: make(piles.entry) }
}
