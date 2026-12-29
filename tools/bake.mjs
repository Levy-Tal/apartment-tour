import { execFileSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { cpus } from 'node:os'
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { solids, charts, chartOf, FACES, AXES, ALBEDO, WIDTH, HEIGHT, RANGE, probes } from '../src/plan.js'
import { lamps, toWorld } from '../src/home.js'
import { leds } from '../src/kitchen.js'
import { sunAt, israelDate } from '../src/sky.js'

const PASSES = [16, 16, 25, 36, 324]
const sun = sunAt(israelDate({ y: 2026, m: 6, d: 21 }, 13 * 60)).dir.toArray()
const SUN = [3.4, 3.2, 2.9]
const LAMP = [0.152, 0.146, 0.136]
const bulbs = lamps.map(([px, py, h, r]) => { const [x, z] = toWorld(px, py); return [x, h - 0.07, z, r, (r / 0.14) ** 0.8] })
for (const [px, py, h, power] of leds) { const [x, z] = toWorld(px, py); bulbs.push([x, h - 0.01, z, 0.12, power]) }

let total = 0
for (const c of charts) { c.at = total; total += c.w * c.h }
const n = solids.length
const order = [...solids.keys()]
const nodes = []
function build(from, to) {
  const me = nodes.length
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (let i = from; i < to; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], solids[order[i]].min[k]); hi[k] = Math.max(hi[k], solids[order[i]].max[k]) }
  const node = { lo, hi, from, to, skip: 0, leaf: to - from <= 3 }
  nodes.push(node)
  if (!node.leaf) {
    const k = [0, 1, 2].sort((a, b) => hi[b] - lo[b] - hi[a] + lo[a])[0]
    const part = order.slice(from, to).sort((a, b) => solids[a].min[k] + solids[a].max[k] - solids[b].min[k] - solids[b].max[k])
    part.forEach((v, i) => { order[from + i] = v })
    const mid = (from + to) >> 1
    build(from, mid)
    build(mid, to)
  }
  node.skip = nodes.length
  return me
}
build(0, n)
const bounds = new Float64Array(nodes.length * 6)
nodes.forEach((d, i) => bounds.set([...d.lo, ...d.hi], i * 6))
const boxes = new Float64Array(n * 6)
order.forEach((s, i) => boxes.set([...solids[s].min, ...solids[s].max], i * 6))
const faceAt = new Int32Array(n * 6).fill(-1)
charts.forEach((c, i) => { faceAt[c.i * 6 + FACES.indexOf(c.f)] = i })

let hitBox = -1, hitFace = 0
function slab(a, i, ox, oy, oz, ix, iy, iz, far) {
  const x0 = (a[i] - ox) * ix, x1 = (a[i + 3] - ox) * ix
  const y0 = (a[i + 1] - oy) * iy, y1 = (a[i + 4] - oy) * iy
  const z0 = (a[i + 2] - oz) * iz, z1 = (a[i + 5] - oz) * iz
  const nx = x0 < x1 ? x0 : x1, ny = y0 < y1 ? y0 : y1, nz = z0 < z1 ? z0 : z1
  const fx = x0 < x1 ? x1 : x0, fy = y0 < y1 ? y1 : y0, fz = z0 < z1 ? z1 : z0
  const t0 = nx > ny ? (nx > nz ? nx : nz) : ny > nz ? ny : nz
  const t1 = fx < fy ? (fx < fz ? fx : fz) : fy < fz ? fy : fz
  if (t1 < t0 || t1 < 0 || t0 > far) return -1
  hitFace = t0 === nx ? (ix > 0 ? 1 : 0) : t0 === ny ? (iy > 0 ? 3 : 2) : iz > 0 ? 5 : 4
  return t0 > 0 ? t0 : 0
}
function trace(ox, oy, oz, dx, dy, dz, far, any) {
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9)
  let best = far, face = 0
  hitBox = -1
  for (let i = 0; i < nodes.length;) {
    const d = nodes[i]
    if (slab(bounds, i * 6, ox, oy, oz, ix, iy, iz, best) < 0) { i = d.skip; continue }
    if (d.leaf) for (let k = d.from; k < d.to; k++) {
      const open = solids[order[k]].open
      if (open && Math.random() < open) continue
      const t = slab(boxes, k * 6, ox, oy, oz, ix, iy, iz, best)
      if (t >= 0 && t < best) { best = t; hitBox = order[k]; face = hitFace; if (any) return best }
    }
    i++
  }
  hitFace = face
  return best
}
const inside = (x, y, z) => solids.some((s) => x > s.min[0] && x < s.max[0] && y > s.min[1] && y < s.max[1] && z > s.min[2] && z < s.max[2])
const NORMAL = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]

function direct(px, py, pz, N, out) {
  const s = N[0] * sun[0] + N[1] * sun[1] + N[2] * sun[2]
  if (s > 0) {
    trace(px, py, pz, ...sun, 200, true)
    if (hitBox < 0) for (let k = 0; k < 3; k++) out[k] += SUN[k] * s
  }
}
function bulbLight(px, py, pz, N, out, tries) {
  for (const [bx, by, bz, r, power] of bulbs) for (let j = 0; j < tries; j++) {
    const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * r
    let dx = bx + Math.cos(a) * q - px, dy = by - py, dz = bz + Math.sin(a) * q - pz
    const d2 = dx * dx + dy * dy + dz * dz
    if (d2 > 60) continue
    const d = Math.sqrt(d2)
    dx /= d; dy /= d; dz /= d
    const c = dx * N[0] + dy * N[1] + dz * N[2]
    if (c <= 0 || (power * c) / d2 < 0.012) continue
    trace(px, py, pz, dx, dy, dz, d, true)
    if (hitBox >= 0) continue
    const g = (power * c * (0.12 + 0.88 * Math.max(dy, 0))) / Math.max(d2, 0.09) / tries
    for (let k = 0; k < 3; k++) out[k] += LAMP[k] * g
  }
}
function gather(px, py, pz, f, rays, light, out) {
  const N = NORMAL[f]
  const side = Math.ceil(Math.sqrt(rays))
  const sum = [0, 0, 0]
  for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
    const u = (i + Math.random()) / side, a = ((j + Math.random()) / side) * 6.283185
    const r = Math.sqrt(u), c = Math.sqrt(1 - u), p = r * Math.cos(a), q = r * Math.sin(a)
    const dx = N[0] ? N[0] * c : p, dy = N[1] ? N[1] * c : N[0] ? p : q, dz = N[2] ? N[2] * c : q
    const t = trace(px, py, pz, dx, dy, dz, 1e4, false)
    if (hitBox < 0) {
      const h = Math.max(dy, 0)
      if (dy > 0) { sum[0] += 1.15 - 0.5 * h; sum[1] += 1.2 - 0.36 * h; sum[2] += 1.25 - 0.12 * h } else { sum[0] += 0.42; sum[1] += 0.44; sum[2] += 0.43 }
      continue
    }
    const s = solids[hitBox]
    const name = hitFace === 2 && s.top ? s.top : s.mat
    const al = ALBEDO[name]
    const at = faceAt[hitBox * 6 + hitFace]
    if (at < 0) { for (let k = 0; k < 3; k++) sum[k] += al[k] * 0.1; continue }
    const ch = charts[at]
    const [, A, B] = AXES[ch.f]
    const h = [px + dx * t, py + dy * t, pz + dz * t]
    const u1 = Math.min(ch.w - 1, Math.max(0, ((h[A] - s.min[A]) / (s.max[A] - s.min[A])) * ch.w | 0))
    const v1 = Math.min(ch.h - 1, Math.max(0, ((h[B] - s.min[B]) / (s.max[B] - s.min[B])) * ch.h | 0))
    const e = (ch.at + v1 * ch.w + u1) * 3
    for (let k = 0; k < 3; k++) sum[k] += al[k] * light[e + k]
  }
  for (let k = 0; k < 3; k++) out[k] += sum[k] / (side * side)
}

if (!isMainThread) {
  const { shared, next, valid, cursor } = workerData
  const A = new Float32Array(shared), B = new Float32Array(next), ok = new Uint8Array(valid), cur = new Int32Array(cursor)
  parentPort.on('message', ({ pass, rays, flip }) => {
    const src = flip ? B : A, dst = flip ? A : B
    for (;;) {
      const i = Atomics.add(cur, 0, 1)
      if (i >= charts.length) break
      const c = charts[i], s = solids[c.i], f = FACES.indexOf(c.f), N = NORMAL[f], [ax, a, b] = AXES[c.f]
      const p = [0, 0, 0]
      p[ax] = (N[ax] > 0 ? s.max[ax] : s.min[ax]) + N[ax] * 0.004
      for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
        const e = c.at + y * c.w + x
        p[a] = s.min[a] + ((x + 0.5) / c.w) * (s.max[a] - s.min[a])
        p[b] = s.min[b] + ((y + 0.5) / c.h) * (s.max[b] - s.min[b])
        if (pass === 0) ok[e] = inside(...p) ? 0 : 1
        if (!ok[e]) continue
        const out = [0, 0, 0]
        if (pass < PASSES.length - 1) direct(...p, N, out)
        bulbLight(...p, N, out, pass === PASSES.length - 1 ? 4 : 1)
        gather(...p, f, rays, src, out)
        dst.set(out, e * 3)
      }
    }
    parentPort.postMessage(0)
  })
} else {
  const began = Date.now()
  const flat = []
  solids.forEach((s, i) => solids.slice(i + 1).forEach((q) => {
    if (s.ghost || q.ghost) return
    for (const f of FACES) {
      const [ax, a, b] = AXES[f], up = 'p' === f[0] ? 'max' : 'min'
      if (Math.abs(s[up][ax] - q[up][ax]) > 1e-4) continue
      const lo = [Math.max(s.min[a], q.min[a]), Math.max(s.min[b], q.min[b])], hi = [Math.min(s.max[a], q.max[a]), Math.min(s.max[b], q.max[b])]
      if (hi[0] - lo[0] < 1e-4 || hi[1] - lo[1] < 1e-4 || (s.only && !s.only.includes(f)) || (q.only && !q.only.includes(f)) || (f === 'ny' && s.min[1] <= 0)) continue
      const p = [0, 0, 0]
      p[ax] = s[up][ax] + (up === 'max' ? 0.004 : -0.004); p[a] = (lo[0] + hi[0]) / 2; p[b] = (lo[1] + hi[1]) / 2
      if (!inside(...p) && (s.top ?? s.mat) !== (q.top ?? q.mat)) flat.push(`${s.mat}/${q.mat} ${f} ${p.map((v) => v.toFixed(2))}`)
    }
  }))
  console.log('overlapping faces:', flat.length, flat.slice(0, 12))
  const mem = (b) => new SharedArrayBuffer(b)
  const data = { shared: mem(total * 12), next: mem(total * 12), valid: mem(total), cursor: mem(4) }
  const crew = Array.from({ length: Math.max(1, cpus().length - 3) }, () => new Worker(new URL(import.meta.url), { workerData: data }))
  const all = (msg) => Promise.all(crew.map((w) => new Promise((done, fail) => { w.once('message', done); w.once('error', fail); w.postMessage(msg) })))
  console.log(solids.length, 'boxes', charts.length, 'faces', total, 'texels', WIDTH, 'x', HEIGHT)
  for (const [pass, rays] of PASSES.entries()) {
    new Int32Array(data.cursor)[0] = 0
    await all({ pass, rays, flip: pass % 2 === 1 })
    console.log('pass', pass, ((Date.now() - began) / 1000).toFixed(1) + 's')
  }
  crew.forEach((w) => w.terminate())
  const odd = PASSES.length % 2 === 1
  const L = new Float32Array(odd ? data.next : data.shared), prev = new Float32Array(odd ? data.shared : data.next), ok = new Uint8Array(data.valid)
  const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b
  const roomy = []
  for (const c of charts) if (solids[c.i].top === 'tile') for (let i = c.at; i < c.at + c.w * c.h; i++) if (ok[i]) roomy.push(lum(L[i * 3], L[i * 3 + 1], L[i * 3 + 2]))
  roomy.sort((a, b) => a - b)
  const mid = roomy[roomy.length >> 1]
  console.log('floor light p5/p50/p95', [0.05, 0.5, 0.95].map((q) => roomy[(roomy.length * q) | 0].toFixed(3)))
  const tone = (rgb) => { const l = Math.max(lum(...rgb), 1e-5); const k = (0.8 * (l / mid) ** 0.42) / l; return rgb.map((v) => (v * 0.6 + l * 0.4) * k) }
  const img = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT)
  const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
  for (const c of charts) {
    let cur = new Float32Array(c.w * c.h * 3), good = ok.slice(c.at, c.at + c.w * c.h)
    for (let i = 0; i < c.w * c.h; i++) if (good[i]) cur.set(tone([L[(c.at + i) * 3], L[(c.at + i) * 3 + 1], L[(c.at + i) * 3 + 2]]), i * 3)
    for (let round = 0; round < 60; round++) {
      if (round >= 6 && good.every((v) => v)) break
      const out = cur.slice(), g2 = good.slice()
      for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
        const i = y * c.w + x
        if (round < 2 ? !good[i] : good[i]) continue
        let w = 0; const s = [0, 0, 0]
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy, j = Y * c.w + X
          if (X < 0 || Y < 0 || X >= c.w || Y >= c.h || !good[j]) continue
          const k = (dx ? 1 : 2) * (dy ? 1 : 2)
          w += k
          for (let q = 0; q < 3; q++) s[q] += cur[j * 3 + q] * k
        }
        if (w) { for (let q = 0; q < 3; q++) out[i * 3 + q] = s[q] / w; g2[i] = 1 }
      }
      cur = out; good = g2
    }
    if (c.f === 'py' && solids[c.i].max[1] > 2) cur.fill(0.75)
    for (let y = -1; y <= c.h; y++) for (let x = -1; x <= c.w; x++) {
      const i = (Math.min(c.h - 1, Math.max(0, y)) * c.w + Math.min(c.w - 1, Math.max(0, x))) * 3
      const o = (c.y + y) * (WIDTH * 3 + 1) + 1 + (c.x + x) * 3
      for (let q = 0; q < 3; q++) img[o + q] = Math.max(0, Math.min(255, Math.round(srgb(Math.min(1, cur[i + q] / RANGE)) * 255 + Math.random() - 0.5)))
    }
  }
  for (let y = 0; y < 3; y++) img.fill(Math.round(srgb(0.75 / RANGE) * 255), y * (WIDTH * 3 + 1) + 1, y * (WIDTH * 3 + 1) + 10)
  const crcs = Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? (i >>> 1) ^ 0xedb88320 : i >>> 1; return i >>> 0 })
  const crc = (b) => { let c = ~0; for (const v of b) c = crcs[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0 }
  const chunk = (type, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length); b.write(type, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, d.length + 8)), d.length + 8); return b }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(WIDTH); head.writeUInt32BE(HEIGHT, 4); head.set([8, 2, 0, 0, 0], 8)
  const png = join(tmpdir(), `light-${process.pid}.png`)
  writeFileSync(png, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(img, { level: 9 })), chunk('IEND', Buffer.alloc(0))]))
  execFileSync('cwebp', ['-quiet', '-lossless', '-z', '9', '-exact', png, '-o', fileURLToPath(new URL('../src/baked/light.webp', import.meta.url))])
  execFileSync('cwebp', ['-quiet', '-q', '95', '-m', '6', '-sharp_yuv', png, '-o', fileURLToPath(new URL('../src/baked/light-phone.webp', import.meta.url))])
  rmSync(png)
  const cubes = probes.map((p) => NORMAL.flatMap((N, f) => { const o = [0, 0, 0]; bulbLight(...p, N, o, 6); gather(...p, f, 400, prev, o); return tone(o).map((v) => +v.toFixed(3)) }))
  writeFileSync(new URL('../src/baked/probes.json', import.meta.url), JSON.stringify(cubes))
  console.log('done', ((Date.now() - began) / 1000).toFixed(1) + 's')
}
