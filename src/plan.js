import { walls, windows, doors, doorLeaves, railings, screens, floors, fixtures, hidden, drops, lamps, fittings, toWorld, WALL_H, PX_PER_M } from './home.js'

export const RANGE = 1.6
export const TEXEL = 0.04
export const FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz']
export const ALBEDO = {
  plaster: [0.86, 0.86, 0.85], cut: [0.8, 0.8, 0.8], tile: [0.27, 0.245, 0.214], wet: [0.22, 0.19, 0.16], deck: [0.35, 0.29, 0.225], granite: [0.3, 0.27, 0.2], glow: [0.9, 0.88, 0.82],
  front: [0.5, 0.475, 0.43], brown: [0.075, 0.05, 0.038], basin: [0.32, 0.33, 0.335], night: [0.035, 0.037, 0.04], grip: [0.12, 0.125, 0.13], gap: [0.03, 0.025, 0.02], black: [0.02, 0.02, 0.022], leaf: [0.69, 0.68, 0.58], main: [0.77, 0.77, 0.71], entry: [0.77, 0.77, 0.71], dark: [0.04, 0.05, 0.06], white: [0.85, 0.85, 0.85], steel: [0.55, 0.56, 0.57], frame: [0.037, 0.046, 0.06], screen: [0.5, 0.51, 0.52],
}

export const solids = []
export const panes = []

function add(r, y0, y1, mat, more = {}) {
  const [x0, z0] = toWorld(r[0], r[1])
  const [x1, z1] = toWorld(r[2], r[3])
  solids.push({ min: [x0, y0, z0], max: [x1, y1, z1], mat, ...more })
}

for (const w of walls) add(w, 0, WALL_H, 'plaster', { top: 'cut' })
for (const [x1, y1, x2, y2, sill, h] of windows) {
  const r = [x1, y1, x2, y2]
  const top = sill + h
  if (sill > 0) add(r, 0, sill, 'plaster')
  add(r, top, WALL_H, 'plaster', { top: 'cut' })
  const across = x2 - x1 > y2 - y1
  const low = across ? y1 === 1333 : true
  const [a, b, near] = across ? [x1, x2, low ? y1 + 3 : y2 - 10] : [y1, y2, x1 + 3]
  const bar = (from, to, s, e, y0, y1) => add(across ? [from, s, to, e] : [s, from, e, to], y0, y1, 'frame', { soft: true })
  bar(a, b, near, near + 7, sill, sill + 0.06)
  bar(a, b, near, near + 7, top - 0.06, top)
  bar(a, a + 5, near, near + 7, sill + 0.06, top - 0.06)
  bar(b - 5, b, near, near + 7, sill + 0.06, top - 0.06)
  bar((a + b) / 2 - 3.5, (a + b) / 2 + 3.5, near + 1, near + 6, sill + 0.06, top - 0.06)
  panes.push({ r: across ? [x1, near + 3, x2, near + 4] : [near + 3, y1, near + 4, y2], y0: sill + 0.05, y1: top - 0.05 })
}
doors.forEach((d, i) => {
  add(d, 2.1, WALL_H, 'plaster', { top: 'cut' })
  const [x1, y1, x2, y2] = d
  const across = i === 0 || x2 - x1 > y2 - y1
  const [a, b, s, e] = across ? [x1, x2, y1, y2] : [y1, y2, x1, x2]
  const mat = i ? 'leaf' : 'main'
  const strip = (from, to, m, n, y0, y1) => add(across ? [from, m, to, n] : [m, from, n, to], y0, y1, mat, { soft: true })
  for (const [m, n] of [[s - 1.4, s], [e, e + 1.4]]) {
    strip(a - 6, a, m, n, 0, 2.16)
    strip(b, b + 6, m, n, 0, 2.16)
    strip(a, b, m, n, 2.1, 2.16)
  }
})
doorLeaves.forEach((d, i) => add(d, 0.01, 2.05, i ? (i === 6 ? 'main' : 'leaf') : 'entry', i ? {} : { open: 1 }))
for (const [x1, y1, x2, y2, h] of railings) {
  const across = x2 - x1 > y2 - y1
  const [a, b, mid] = across ? [x1, x2, (y1 + y2) / 2] : [y1, y2, (x1 + x2) / 2]
  const strip = (from, to, half, y0, y1) => add(across ? [from, mid - half, to, mid + half] : [mid - half, from, mid + half, to], y0, y1, 'frame', { soft: true })
  strip(a, b, 3, h - 0.04, h)
  strip(a, b, 2.5, 0, 0.07)
  const count = Math.max(1, Math.round((b - a) / PX_PER_M / 1.4))
  for (let i = 0; i <= count; i++) {
    const at = Math.min(Math.max(a + (i * (b - a)) / count, a + 2), b - 2)
    strip(at - 2, at + 2, 2, 0.07, h - 0.04)
  }
}
for (const [x1, y1, x2, y2] of screens) {
  add([x1 + 1, y1, x2 - 1, y2], 0.05, WALL_H - 0.05, 'screen', { only: ['px', 'nx'], open: 0.3 })
  const rail = (a, b, y0, y1) => add([x1 - 1, a, x2 + 1, b], y0, y1, 'steel', { soft: true })
  rail(y1, y2, 0, 0.05)
  rail(y1, y2, WALL_H - 0.05, WALL_H)
  for (const k of [0, 1, 2]) { const at = y1 + 2 + (k * (y2 - y1 - 4)) / 2; rail(at - 2, at + 2, 0.05, WALL_H - 0.05) }
}
for (const [x1, y1, x2, y2, base, h, mat, soft] of fixtures) add([x1, y1, x2, y2], base, base + h, mat, { roof: base > 2 && mat !== 'front' && mat !== 'brown', soft })
for (const [x1, y1, x2, y2, base, h] of hidden) add([x1, y1, x2, y2], base, base + h, 'white', { ghost: true })
for (const f of floors) add(f, -0.22, 0, 'plaster', { top: f[4], only: ['py'] })
for (const [x1, y1, x2, y2, y] of drops) add([x1, y1, x2, y2], y, WALL_H, 'plaster', { roof: true, smooth: true })
add([540, 135, 2172, 1545], WALL_H, WALL_H + 0.26, 'plaster', { roof: true, only: ['ny'], smooth: true })
add([836, 1182, 1055, 1342], -0.2, 0, 'plaster', { roof: true, top: 'tile', only: ['py'] })
add([836, 1182, 848, 1342], 0, WALL_H, 'plaster', { roof: true })
add([848, 1330, 1043, 1342], 0, WALL_H, 'plaster', { roof: true })

export const AXES = { px: [0, 2, 1], nx: [0, 2, 1], py: [1, 0, 2], ny: [1, 0, 2], pz: [2, 0, 1], nz: [2, 0, 1] }

export const charts = []
for (const [i, s] of solids.entries()) {
  if (s.ghost) continue
  for (const f of s.only ?? FACES) {
    if (f === 'ny' && s.min[1] <= 0.01) continue
    if (f === 'py' && s.max[1] >= WALL_H) continue
    const [, a, b] = AXES[f]
    charts.push({ i, f, w: Math.max(1, Math.ceil((s.max[a] - s.min[a]) / TEXEL)), h: Math.max(1, Math.ceil((s.max[b] - s.min[b]) / TEXEL)) })
  }
}
export const WIDTH = 2048
let x = 4
let y = 0
let row = 0
for (const c of [...charts].sort((p, q) => q.h - p.h || p.i - q.i || FACES.indexOf(p.f) - FACES.indexOf(q.f))) {
  if (x + c.w + 2 > WIDTH) { x = 0; y += row; row = 0 }
  c.x = x + 1
  c.y = y + 1
  x += c.w + 2
  row = Math.max(row, c.h + 2)
}
export const HEIGHT = Math.ceil((y + row) / 4) * 4
export const chartOf = new Map(charts.map((c) => [`${c.i}${c.f}`, c]))

export const TURN = { N: [0, 0, -1], S: [0, 0, 1], E: [1, 0, 0], W: [-1, 0, 0], D: [0, -1, 0], U: [0, 1, 0] }
export const probes = [
  ...fittings.map(([kind, px, py, dir, h]) => {
    const n = TURN[dir]
    const [wx, wz] = toWorld(px, py)
    const off = kind === 'toilet' ? 0.62 : kind === 'basin' || kind === 'fan' ? 0.3 : ['plates', 'bowls', 'glasses', 'shelf'].includes(kind) ? 0.12 : kind === 'boiler' ? 0 : 0.07
    return [wx + n[0] * off, kind === 'boiler' ? 1.4 : kind === 'wine' ? 0.5 : ['plates', 'bowls', 'glasses'].includes(kind) ? h + 0.16 : h + n[1] * off + (kind === 'basin' ? 0.2 : 0), wz + n[2] * off]
  }),
  ...lamps.map(([px, py, h]) => { const [wx, wz] = toWorld(px, py); return [wx, h - 0.12, wz] }),
]
