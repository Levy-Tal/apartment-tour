import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import '@fontsource/bellefair'
import '@fontsource-variable/assistant'
import './style.css'
import { spots, links, rooms, route, vias, toWorld, walls, windows, railings, screens, EYE, TRIPOD } from './home.js'
import { photo, fallback } from './photos.js'
import { buildModel, buildPano, buildRing, uniforms, roomAt } from './model.js'
import { buildCity, buildShell, buildTower, SEA } from './city.js'
import { buildSky, buildSea, shared, light, sunAt, israelDate } from './sky.js'
import { t, applyText } from './text.js'
import { buildPhotoStore } from './photostore.js'

const $ = (s) => document.querySelector(s)
const { lerp, clamp, degToRad } = THREE.MathUtils
const TAU = Math.PI * 2
const GAZE = -0.24
const VISTA = -0.08
const NEAR = 20
const FAR = 90
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const byId = Object.fromEntries(spots.map((s) => [s.id, s]))
const canvas = $('#stage')

let renderer
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
} catch {
  dispatchEvent(new Event('opened'))
  toast(t('fail'), true)
  throw new Error('WebGL unavailable')
}
renderer.autoClear = false
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.NeutralToneMapping
renderer.toneMappingExposure = 1.05

const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 500)
camera.rotation.order = 'YXZ'

const world = new THREE.Scene()
const small = Math.min(innerWidth, innerHeight) < 600
const NEARBY = 0
const FARAWAY = 1
const sky = buildSky()
const sea = buildSea(SEA)
const { house, roof, shiny, ready: lightReady, entry } = buildModel()
const shell = buildShell()
const tower = buildTower()
world.fog = new THREE.FogExp2('#ffffff', shared.haze.value)
world.add(sky, sea, house, shell.base, roof, tower.lower, tower.upper, tower.second)
for (const o of [sky, sea, tower.lower, tower.upper, tower.second]) o.traverse((x) => x.layers.set(FARAWAY))

function sunLight(layer, half, size, x, z, y) {
  const l = new THREE.DirectionalLight('#ffffff', 3)
  l.castShadow = true
  l.shadow.mapSize.set(size, size)
  l.shadow.autoUpdate = false
  l.shadow.map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, generateMipmaps: false })
  l.shadow.map.depthTexture = Object.assign(new THREE.DepthTexture(size, size, THREE.UnsignedIntType), { compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  l.shadow.bias = -0.0003
  l.shadow.normalBias = half > 100 ? 0.9 : 0.006
  Object.assign(l.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: half > 100 ? 2600 : 260 })
  l.shadow.camera.updateProjectionMatrix()
  l.target.position.set(x, y, z)
  l.layers.set(layer)
  world.add(l, l.target)
  const fill = new THREE.HemisphereLight('#ffffff', '#ffffff', 1)
  fill.layers.set(layer)
  world.add(fill)
  return { l, fill, reach: half > 100 ? 1300 : 130 }
}
const nearSun = sunLight(NEARBY, 15, small ? 2048 : 4096, 0, -0.5, 0)
const farSun = sunLight(FARAWAY, 620, small ? 2048 : 4096, 60, -260, -45)

let changes = 0
THREE.DefaultLoadingManager.onLoad = () => { changes++ }

let city = null
const cityReady = Promise.all([buildCity(small), lightReady]).then(([c]) => {
  c.group.traverse((x) => x.layers.set(FARAWAY))
  world.add(c.group)
  city = c
  lightRooms()
  buildLabels()
  document.body.classList.add('ready')
  store.file(photo(1).url).catch(() => {})
})

function setSun() {
  const { el, dir } = sunAt(israelDate({ y: 2026, m: 6, d: 21 }, 13 * 60))
  const c = light(el)
  shared.sunDir.value.copy(dir)
  for (const [k, from] of [['zenith', 'zenith'], ['horizon', 'horizon'], ['sunColor', 'sun']]) shared[k].value.copy(c[from])
  shared.night.value = c.night
  world.fog.color.copy(c.horizon)
  const from = el > -2.5 ? dir.clone() : new THREE.Vector3(-0.45, 0.75, -0.5)
  from.y = Math.max(from.y, 0.02)
  from.normalize()
  for (const { l, fill, reach } of [nearSun, farSun]) {
    l.position.copy(l.target.position).addScaledVector(from, reach)
    l.color.copy(c.sun)
    l.intensity = c.power * THREE.MathUtils.smoothstep(Math.abs(el + 2.5), 0, 2.5)
    l.shadow.needsUpdate = true
    fill.color.copy(c.ambient)
    fill.groundColor.copy(c.earth)
    fill.intensity = c.fill
  }
}
function lightRooms() {
  setSun()
  nearSun.fill.intensity = 0
  if (!roof.visible) nearSun.l.intensity = 0
}
function setRoof(on) {
  roof.visible = on
  shell.base.visible = !on
  uniforms.glossy.value = on ? 1 : 0
  tower.lower.visible = tower.second.visible = !on
  lightRooms()
  nearSun.l.shadow.needsUpdate = true
}

const panoScene = new THREE.Scene()
const panos = [buildPano(), buildPano()]
panos.forEach((p, i) => { p.renderOrder = i })
const photos = new THREE.Group()
photos.add(...panos)
panoScene.add(photos)
const rings = Array.from({ length: 5 }, buildRing)
panoScene.add(...rings)

const orbit = new OrbitControls(camera, canvas)
orbit.enableDamping = true
orbit.enablePan = false
orbit.minDistance = 7
orbit.maxDistance = 200
orbit.maxPolarAngle = 1.45

const state = { mode: 'model', spot: null, yaw: 0, pitch: 0, fov: FAR, vy: 0, vp: 0, busy: false, live: false }

const tweens = new Set()
const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2)
function tween(ms, fn) {
  return new Promise((done) => tweens.add({ ms: calm ? Math.min(ms, 200) : ms, at: 0, fn, done }))
}

const store = buildPhotoStore(renderer, 3, (url) => panos.some((p) => p.material.uniforms.map.value?.name === url))

const heading = (dx, dz) => Math.atan2(dx, -dz)
const turn = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI
const bearing = (a, b) => heading(b.world[0] - a.world[0], b.world[1] - a.world[1])
const direction = (yaw, pitch) => new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
const eyeOf = (s) => new THREE.Vector3(s.world[0], EYE, s.world[1])

async function fetchPano(mesh, s) {
  let { url, isPlaceholder } = photo(s.id)
  const tex = await store.texture(url).catch(() => { isPlaceholder = true; return store.texture(fallback) })
  s.temporary = isPlaceholder
  if (mesh.userData.spot !== s) return
  mesh.material.uniforms.map.value = tex
  mesh.material.uniforms.offset.value = isPlaceholder ? -0.3 : s.yawOffset / 360
  if (state.spot === s) $('#room .temp').hidden = !isPlaceholder
}
function loadPano(mesh, s, live) {
  mesh.userData.spot = s
  mesh.position.copy(eyeOf(s))
  const loading = fetchPano(mesh, s)
  mesh.userData.loading = loading
  loading.catch(() => {})
  return live ? null : loading
}

function setMode(mode) {
  canvas.style.cursor = ''
  state.mode = mode
  if (mode !== 'tour') $('#map').classList.remove('open')
  document.body.dataset.mode = mode
  orbit.enabled = mode !== 'tour'
  buildLabels()
}

function arrive(s) {
  state.spot = s
  if (location.hash !== `#${s.id}`) location.hash ? history.replaceState(history.state, '', `#${s.id}`) : history.pushState({ inside: true }, '', `#${s.id}`)
  const r = rooms[s.room]
  $('#room h2').textContent = r.name
  $('#room .size').textContent = r.size ? `${r.size[0].toFixed(2)} × ${r.size[1].toFixed(2)} ${t('m')}` : ''
  $('#room .temp').hidden = !s.temporary
  document.querySelectorAll('#map .names button').forEach((el) => el.classList.toggle('here', el.dataset.room === s.room))
  document.querySelectorAll('#map .spot').forEach((el) => {
    if (+el.dataset.id === s.id) el.setAttribute('aria-current', 'location')
    else el.removeAttribute('aria-current')
  })
  buildLabels()
  fetchNear(s)
}
async function fetchNear(s) {
  for (const id of links[s.id]) {
    if (state.spot !== s) return
    await store.file(photo(id).url).catch(() => {})
  }
}

async function attempt(work) {
  if (state.busy) return false
  state.busy = true
  document.body.classList.add('busy')
  try {
    await work()
    return true
  } catch {
    toast(t('photoFail'))
    return false
  } finally {
    entry.forEach((m) => { m.visible = true })
    state.busy = false
    document.body.classList.remove('busy')
    buildLabels()
  }
}

function footpath(ids) {
  const points = []
  ids.forEach((id, i) => {
    if (i) {
      const [a, b] = [ids[i - 1], id]
      const via = (vias[`${Math.min(a, b)}-${Math.max(a, b)}`] || []).map((p) => { const [x, z] = toWorld(...p); return new THREE.Vector3(x, EYE, z) })
      points.push(...(a < b ? via : via.reverse()))
    }
    points.push(eyeOf(byId[id]))
  })
  const path = new THREE.CurvePath()
  for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]))
  return path
}

function walk(id, face, tilt = state.pitch) {
  const from = state.spot
  const to = byId[id]
  if (!from || from === to) return Promise.resolve(true)
  return attempt(async () => {
    const [a, b] = panos
    await loadPano(b, to, state.live)
    b.visible = true
    const near = links[from.id].includes(id)
    const glide = near || state.live
    const path = footpath(near ? [from.id, id] : [from.id, ...route(from.id, id)])
    const length = path.getLength()
    const end = eyeOf(to)
    const y0 = state.yaw
    const dy = face === undefined ? 0 : turn(face - y0)
    const f0 = state.fov
    const p0 = state.pitch
    state.vy = state.vp = 0
    await tween(near ? 1150 : state.live ? clamp(length * 260, 1200, 3600) : 800, (k) => {
      const e = ease(k)
      if (glide) path.getPointAt(e, camera.position)
      else { camera.position.copy(k < 0.5 ? eyeOf(from) : end); a.position.copy(camera.position); b.position.copy(camera.position) }
      if (near) camera.position.y += Math.sin(e * Math.PI * 3) * 0.018 * Math.sin(e * Math.PI)
      state.yaw = y0 + dy * e
      state.pitch = lerp(p0, tilt, e)
      state.fov = f0 + Math.sin(k * Math.PI) * 7
      b.material.uniforms.opacity.value = clamp((e - 0.25) / 0.5, 0, 1)
    })
    a.visible = false
    a.material.uniforms.opacity.value = 0
    panos.reverse()
    panos.forEach((p, i) => { p.renderOrder = i })
    state.fov = f0
    arrive(to)
  })
}

const doorstep = [[944, 1400, 4.2], [946, 1250, 1.6], [946, 1168, 1.35]].map(([x, y, h]) => { const [wx, wz] = toWorld(x, y); return new THREE.Vector3(wx, h, wz) })
const ahead = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0, 0, 'YXZ'))

const recall = (store) => { try { return window[store].getItem('look') } catch { return null } }
const remember = (store, on) => { try { window[store].setItem('look', on ? '3d' : 'photo') } catch { return } }
const favorite = () => recall('localStorage') === '3d'
const last = recall('sessionStorage')

function stepInside(id, live = favorite(), byDoor = false) {
  const s = byId[id]
  if (!state.busy) setLive(live)
  return attempt(async () => {
    const pano = panos[0]
    await loadPano(pano, s, live)
    orbit.enabled = false
    document.body.dataset.mode = 'flying'
    $('#labels').replaceChildren()
    const end = eyeOf(s)
    const start = camera.position.clone()
    const points = byDoor ? [start, ...doorstep, end] : [start, new THREE.Vector3(end.x, 6, end.z + 3), end]
    const path = new THREE.CatmullRomCurve3(points, false, 'centripetal')
    const q0 = camera.quaternion.clone()
    const yaw = degToRad(s.look)
    const tilt = live && id === 7 ? VISTA : GAZE
    const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, -yaw, 0, 'YXZ'))
    const f0 = camera.fov
    const open = (on) => entry.forEach((m) => { m.visible = !on })
    open(byDoor)
    await tween(byDoor ? 3600 : 2200, (k) => {
      const e = byDoor ? 1 - (1 - k) ** 2 * (1 + 2 * k) * (1 - 0.25 * k) : ease(k)
      path.getPoint(e, camera.position)
      if (byDoor) {
        if (e < 0.5) camera.quaternion.slerpQuaternions(q0, ahead, ease(e * 2))
        else camera.quaternion.slerpQuaternions(ahead, q1, ease(clamp((e - 0.7) / 0.3, 0, 1)))
        if (!roof.visible && camera.position.z < doorstep[1].z) setRoof(true)
      } else {
        camera.quaternion.slerpQuaternions(q0, q1, clamp(e * 1.25, 0, 1))
        if (!roof.visible && camera.position.y < 2.72) setRoof(true)
      }
      camera.fov = lerp(f0, FAR, e)
      const fade = byDoor ? [0.8, 0.18] : [0.74, 0.24]
      pano.visible = k > fade[0]
      pano.material.uniforms.opacity.value = clamp((k - fade[0]) / fade[1], 0, 1)
    })
    open(false)
    Object.assign(state, { yaw, pitch: tilt, fov: FAR, vy: 0, vp: 0 })
    if (!roof.visible) setRoof(true)
    arrive(s)
    setMode('tour')
    canvas.focus({ preventScroll: true })
  })
}

const footprint = [[540, 135], [2172, 135], [2172, 1262], [1790, 1545], [1043, 1545], [540, 1117]].flatMap((p) => {
  const [x, z] = toWorld(...p)
  return [new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 2.75, z)]
})
const homeView = () => {
  const aspect = innerWidth / innerHeight
  const phone = innerWidth < 760
  const above = 24
  const under = innerHeight - $('#dock').getBoundingClientRect().top + 4
  const room = phone ? { left: -0.94, right: 0.94, top: 0.66, bottom: -0.66 } : { left: -0.84, right: 0.84, top: 1 - (2 * above) / innerHeight, bottom: (2 * under) / innerHeight - 1 }
  const dir = new THREE.Vector3(0, 0.95, 0.31).normalize()
  const probe = new THREE.PerspectiveCamera(50, aspect, 0.1, 500)
  const target = new THREE.Vector3()
  const side = new THREE.Vector3()
  const up = new THREE.Vector3()
  let distance = 24
  for (let i = 0; i < 24; i++) {
    probe.position.copy(target).addScaledVector(dir, distance)
    probe.lookAt(target)
    probe.updateMatrixWorld()
    const on = footprint.map((p) => p.clone().project(probe))
    const xs = on.map((p) => p.x)
    const ys = on.map((p) => p.y)
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const half = distance * Math.tan(degToRad(25))
    side.setFromMatrixColumn(probe.matrixWorld, 0)
    up.setFromMatrixColumn(probe.matrixWorld, 1)
    target.addScaledVector(side, ((x0 + x1 - room.left - room.right) / 2) * half * aspect * 0.8)
    target.addScaledVector(up, ((y0 + y1 - room.top - room.bottom) / 2) * half * 0.8)
    distance *= Math.max((x1 - x0) / (room.right - room.left), (y1 - y0) / (room.top - room.bottom)) ** 0.8
  }
  return { pos: dir.multiplyScalar(distance).add(target), target }
}

let home = null
function settle() {
  orbit.enableDamping = false
  orbit.update()
  orbit.enableDamping = true
  const { pos, target } = homeView()
  camera.position.copy(pos)
  orbit.target.copy(target)
  home = pos
}

function sweepIn() {
  return attempt(async () => {
    orbit.enabled = false
    document.body.dataset.mode = 'flying'
    const { pos, target } = homeView()
    const wide = innerWidth < innerHeight ? 1.45 : 1
    const start = new THREE.Vector3(-23.5, 48, 12 + 178 * wide)
    const path = new THREE.CatmullRomCurve3([start, new THREE.Vector3(-20, 78, 100), new THREE.Vector3(-6, 62, 38), pos], false, 'centripetal')
    const gaze = new THREE.Vector3()
    camera.fov = 50
    camera.position.copy(start)
    camera.lookAt(start.x, 2, 0)
    await cityReady.catch(() => {})
    await tween(350, () => {})
    await tween(2300, (k) => {
      const e = k < 0.35 ? 1.6 * k * k : 1 - (1 - (0.196 + ((k - 0.35) / 0.65) * 0.804)) ** 1.7 * 1.1656
      const g = clamp(e, 0, 1)
      path.getPoint(g, camera.position)
      const turnIn = clamp(g * 1.4, 0, 1)
      camera.lookAt(gaze.set(camera.position.x, lerp(2, target.y, turnIn), lerp(0, target.z, turnIn)))
    })
    settle()
    setMode('model')
    await warm(true)
    if (await store.file(photo(1).url).catch(() => null)) store.texture(photo(1).url).catch(() => {})
  })
}

function leaveToModel() {
  return attempt(async () => {
    const pano = panos[0]
    const { pos, target } = homeView()
    setRoof(false)
    rings.forEach((r) => { r.visible = false })
    const p0 = camera.position.clone()
    const q0 = camera.quaternion.clone()
    const probe = camera.clone()
    probe.position.copy(pos)
    probe.lookAt(target)
    const q1 = probe.quaternion.clone()
    const f0 = camera.fov
    document.body.dataset.mode = 'flying'
    $('#labels').replaceChildren()
    await tween(2000, (k) => {
      const e = ease(k)
      camera.position.lerpVectors(p0, pos, e)
      camera.quaternion.slerpQuaternions(q0, q1, e)
      camera.fov = lerp(f0, 50, e)
      pano.material.uniforms.opacity.value = 1 - clamp(k / 0.3, 0, 1)
    })
    pano.visible = false
    settle()
    if (location.hash) history.state?.inside ? history.back() : history.replaceState(null, '', location.pathname)
    setMode('model')
  })
}

function nearestLink(yaw, limit) {
  let best = null
  for (const { id, at } of goals) {
    const off = Math.abs(turn(heading(at.x - state.spot.world[0], at.z - state.spot.world[1]) - yaw))
    if (off < limit && (!best || off < best.off)) best = { id, off }
  }
  return best?.id
}

const solidParts = () => [...house.children.filter((m) => m.material !== house.userData.glass), ...roof.children]
function goalFor(from, id, solids) {
  const path = footpath([from.id, id])
  const length = path.getLength()
  const eye = eyeOf(from)
  const p = new THREE.Vector3()
  const q = new THREE.Vector3()
  const clear = (x, z) => {
    q.set(p.x + x, 0.03, p.z + z)
    ray.set(eye, q.clone().sub(eye).normalize())
    ray.far = eye.distanceTo(q) - 0.02
    const free = !ray.intersectObjects(solids, false).length
    ray.far = 60
    return free
  }
  const arrow = (k) => {
    path.getTangentAt(k, q)
    return { at: path.getPointAt(k, p).setY(0), turn: Math.atan2(-q.x, -q.z) }
  }
  path.getPointAt(1, p)
  if (clear(0, 0)) return { at: p.setY(0), turn: null }
  for (const edge of [[[0, 0], [0.27, 0], [-0.27, 0], [0, 0.27], [0, -0.27]], [[0, 0]]]) {
    for (let d = length; d > 0.7; d -= 0.1) {
      path.getPointAt(d / length, p)
      if (edge.every(([x, z]) => clear(x, z))) return arrow(d / length)
    }
  }
  return arrow(Math.min(1, 0.7 / length))
}

let goals = []
let labels = []
function label(cls, text, pos, onClick) {
  const el = document.createElement(onClick ? 'button' : 'span')
  el.className = cls
  el.textContent = text
  if (onClick) el.onclick = onClick
  $('#labels').append(el)
  labels.push({ el, pos, wide: el.offsetWidth / 2, far: cls === 'far' })
  return el
}

function buildLabels() {
  labels = []
  $('#labels').replaceChildren()
  goals = []
  rings.forEach((r) => { r.visible = false })
  if (state.busy) return
  if (state.mode === 'tour') {
    const solids = solidParts()
    for (const id of links[state.spot.id]) {
      const { at, turn } = goalFor(state.spot, id, solids)
      if (!goals.some((g) => byId[g.id].room === byId[id].room && (byId[id].room !== state.spot.room || g.at.distanceTo(at) < 0.6))) goals.push({ id, at, turn })
    }
    const real = !state.live && !state.spot.temporary
    const lift = real ? EYE - state.spot.lens : 0
    goals.forEach(({ id, at, turn }, i) => {
      const s = byId[id]
      const y = lift + (real && turn === null ? s.lens - TRIPOD : 0)
      rings[i].position.copy(at).setY(y)
      rings[i].userData.point(turn)
      rings[i].visible = true
      const same = s.room === state.spot.room
      label('go', same ? '' : rooms[s.room].name, new THREE.Vector3(at.x, 0.28 + y, at.z), () => walk(id)).setAttribute('aria-label', rooms[s.room].name)
    })
    const eye = eyeOf(state.spot)
    if (state.live && city) {
      for (const [name, x, y, z] of city.marks) {
        const to = new THREE.Vector3(x, y, z)
        ray.set(eye, to.clone().sub(eye).normalize())
        if (!ray.intersectObjects(solids, false).length) label('far', name, to)
      }
    }
  }
}

const ray = new THREE.Raycaster()
ray.far = 60
const v = new THREE.Vector3()
const gazeAt = new THREE.Vector3()
function placeLabels() {
  camera.getWorldDirection(gazeAt)
  const taken = []
  for (const { el, pos, wide, far } of labels) {
    const ahead = v.copy(pos).sub(camera.position).dot(gazeAt) > 0
    v.copy(pos).project(camera)
    let shown = ahead && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15
    if (shown && far) {
      const x = ((v.x + 1) / 2) * innerWidth
      const y = ((1 - v.y) / 2) * innerHeight
      shown = x - wide > 6 && x + wide < innerWidth - 76 && !taken.some((q) => Math.abs(q.x - x) < q.wide + wide + 8 && Math.abs(q.y - y) < 26)
      if (shown) taken.push({ x, y, wide })
    }
    el.style.visibility = shown ? 'visible' : 'hidden'
    if (shown) el.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px) translate(-50%, -50%)`
  }
}

function screenDirection(x, y) {
  v.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize()
  return { yaw: heading(v.x, v.z), pitch: Math.asin(v.y) }
}

const pointer = new THREE.Raycaster()
const sight = new THREE.Raycaster()
const solidWalls = () => house.children.filter((m) => m.material !== house.userData.glass)
function spotNear(p) {
  const solids = solidWalls()
  const near = spots.map((s) => ({ s, d: eyeOf(s).distanceTo(p) })).sort((a, b) => a.d - b.d)
  const open = near.find(({ s, d }) => {
    sight.set(p, eyeOf(s).sub(p).normalize())
    sight.far = d
    return !sight.intersectObjects(solids, false).length
  })
  return (open || near[0]).s
}
function spotUnder(x, y) {
  pointer.layers.set(NEARBY)
  pointer.setFromCamera(v2.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera)
  const hit = pointer.intersectObjects(solidWalls(), false)[0]
  if (!hit) return null
  const p = hit.point.clone().addScaledVector(hit.face.normal, 0.15).setY(EYE)
  return spotNear(p)
}
let pressed = null
canvas.addEventListener('pointermove', (e) => {
  if (state.mode !== 'model' || state.busy || e.pointerType !== 'mouse') return
  const s = e.buttons ? null : spotUnder(e.clientX, e.clientY)
  rings[0].visible = !!s
  if (s) {
    rings[0].position.set(s.world[0], 0, s.world[1])
    rings[0].userData.point(null)
  }
  canvas.style.cursor = s ? 'pointer' : ''
})
canvas.addEventListener('pointerup', (e) => {
  const from = pressed
  pressed = null
  if (!from || !e.isPrimary || state.mode !== 'model' || state.busy || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8) return
  const s = spotUnder(e.clientX, e.clientY)
  if (s) stepInside(s.id)
})

canvas.addEventListener('pointerleave', () => { if (state.mode === 'model' && !state.busy) rings[0].visible = false })

const v2 = new THREE.Vector2()
const touches = new Map()
function hover(x, y) {
  let any = false
  for (const el of document.querySelectorAll('#labels .go')) {
    const r = el.getBoundingClientRect()
    const over = !any && el.style.visibility === 'visible' && x > r.left && x < r.right && y > r.top && y < r.bottom + 14
    el.classList.toggle('over', over)
    any ||= over
  }
  canvas.style.cursor = any ? 'pointer' : ''
}
let moved = 0
let movedAt = 0
let pinch = 0
canvas.addEventListener('pointerdown', (e) => {
  if (e.button) return
  if (state.mode !== 'tour') { pressed = e.isPrimary ? [e.clientX, e.clientY] : null; return }
  canvas.setPointerCapture(e.pointerId)
  touches.set(e.pointerId, [e.clientX, e.clientY])
  if (touches.size === 1) moved = 0
  pinch = 0
  state.vy = state.vp = 0
})
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && !e.buttons) {
    touches.delete(e.pointerId)
    if (state.mode === 'tour') hover(e.clientX, e.clientY)
    return
  }
  const last = touches.get(e.pointerId)
  if (!last || state.mode !== 'tour') return
  const dx = e.clientX - last[0]
  const dy = e.clientY - last[1]
  touches.set(e.pointerId, [e.clientX, e.clientY])
  moved += Math.abs(dx) + Math.abs(dy)
  if (touches.size === 2) {
    const [a, b] = [...touches.values()]
    const d = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (pinch) state.fov = clamp(state.fov * (pinch / d), NEAR, FAR)
    pinch = d
    return
  }
  if (moved > 6) document.body.classList.add('looked')
  const k = degToRad(state.fov) / innerHeight
  state.vy = -dx * k
  movedAt = performance.now()
  state.vp = dy * k
  state.yaw += state.vy
  state.pitch = clamp(state.pitch + state.vp, -1.45, 1.45)
})
const release = (e) => {
  if (!touches.delete(e.pointerId) || e.type === 'pointercancel') return
  if (performance.now() - movedAt > 80) state.vy = state.vp = 0
  if (touches.size || moved > 6 || state.busy || state.mode !== 'tour') return
  const d = screenDirection(e.clientX, e.clientY)
  const id = d.pitch < 0.1 && nearestLink(d.yaw, 0.45)
  if (id) walk(id)
}
canvas.addEventListener('pointerup', release)
canvas.addEventListener('pointercancel', release)
canvas.addEventListener('wheel', (e) => {
  if (state.mode !== 'tour') return
  e.preventDefault()
  state.fov = clamp(state.fov + e.deltaY * 0.04, NEAR, FAR)
}, { passive: false })

const slider = $('#zoom input')
const orbitNear = 7
const orbitFar = 200
const dolly = (d) => camera.position.sub(orbit.target).setLength(clamp(d, orbitNear, orbitFar)).add(orbit.target)
let aim = 0
let lens = 0
let lensAt = 0
let aiming = 0
const zoomBy = (step) => {
  if (state.mode === 'tour') {
    lens = clamp((performance.now() - lensAt < 260 ? lens : state.fov) - step * 12, NEAR, FAR)
    lensAt = performance.now()
    return zoomTo(lens)
  }
  if (state.busy) return
  const from = camera.position.distanceTo(orbit.target)
  aim = clamp((performance.now() - aiming < 260 ? aim : from) * 0.72 ** step, orbitNear, orbitFar)
  aiming = performance.now()
  const [mine, to] = [aiming, aim]
  tween(260, (k) => { if (mine === aiming && state.mode === 'model' && !state.busy) dolly(lerp(from, to, k)) })
}
let zooming = 0
const zoomTo = (fov) => {
  if (state.busy) return
  const mine = ++zooming
  const from = state.fov
  const to = clamp(fov, NEAR, FAR)
  tween(220, (k) => { if (mine === zooming && !state.busy) state.fov = lerp(from, to, k) })
}
slider.addEventListener('input', () => {
  if (state.busy) return
  if (state.mode === 'tour') state.fov = FAR - (slider.value / 100) * (FAR - NEAR)
  else dolly(orbitFar * (orbitNear / orbitFar) ** (slider.value / 100))
})
slider.addEventListener('pointerup', () => canvas.focus({ preventScroll: true }))
$('#zoom-in').onclick = () => zoomBy(1)
$('#zoom-out').onclick = () => zoomBy(-1)

const held = new Set()
addEventListener('keydown', (e) => {
  if (state.mode !== 'tour' || e.metaKey || e.ctrlKey || e.altKey || (e.target === slider && e.key.startsWith('Arrow'))) return
  if (e.key === 'Escape' && $('#map').classList.contains('open')) return showMap(false)
  if (e.key === 'Escape') return leaveToModel()
  if (!e.key.startsWith('Arrow')) return
  e.preventDefault()
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (e.repeat || state.busy) return
    const id = nearestLink(state.yaw + (e.key === 'ArrowDown' ? Math.PI : 0), 1.1)
    if (id) walk(id)
  } else held.add(e.key)
})
addEventListener('keyup', (e) => held.delete(e.key))
addEventListener('blur', () => held.clear())

function toast(text, stay) {
  const el = $('#toast')
  el.textContent = text
  el.classList.add('on')
  clearTimeout(toast.timer)
  if (!stay) toast.timer = setTimeout(() => el.classList.remove('on'), 2600)
}

const visit = (id) => walk(id, degToRad(byId[id].look), GAZE)

function showMap(on) {
  if (on && state.busy) return
  const map = $('#map')
  if (map.classList.contains('open') === on) return
  map.classList.toggle('open', on)
  if (on) map.querySelector('.close').focus({ preventScroll: true })
  else canvas.focus({ preventScroll: true })
}

function buildMap() {
  const rect = (cls) => ([x1, y1, x2, y2]) => `<rect class="${cls}" x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}"/>`
  $('#map').innerHTML = `<svg viewBox="515 115 1680 1450">
    ${walls.map(rect('w')).join('')}${windows.map(rect('g')).join('')}${[...railings, ...screens].map(rect('g')).join('')}
    <g id="cone"><path d="M0 0 L-150 -230 A275 275 0 0 1 150 -230 Z"/></g>
    ${spots.map((s) => `<g class="spot" data-id="${s.id}" role="button" tabindex="0" aria-label="${rooms[s.room].name} ${s.id}" transform="translate(${s.at})"><circle class="hit" r="62"/><circle class="dot" r="24"/></g>`).join('')}
  </svg>
  <div class="names">${Object.entries(rooms).map(([key, r]) => `<button data-room="${key}">${r.name}</button>`).join('')}</div>
  <button class="close" aria-label="${t('close')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`
  document.querySelectorAll('#map .spot').forEach((el) => {
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); visit(+el.dataset.id) } })
  })
  $('#map').onclick = (e) => {
    const button = e.target.closest('button')
    if (button) {
      showMap(false)
      if (button.dataset.room && button.dataset.room !== state.spot?.room) visit(spots.find((s) => s.room === button.dataset.room).id)
      return
    }
    const svg = $('#map svg')
    if (!svg.contains(e.target) && $('#map').classList.contains('open')) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse())
    const off = (s) => Math.hypot(s.at[0] - p.x, s.at[1] - p.y)
    const nearest = spots.reduce((a, b) => (off(b) < off(a) ? b : a))
    if (off(nearest) >= 260) return
    const [x, z] = toWorld(p.x, p.y)
    showMap(false)
    visit(off(nearest) < 45 ? nearest.id : spotNear(new THREE.Vector3(x, EYE, z)).id)
  }
}

$('#b-map').onclick = () => showMap(true)
$('#b-model').onclick = leaveToModel
$('#b-enter').onclick = () => stepInside(1, favorite(), true)
$('#b-full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())

let wish = 0
function setLive(on) {
  wish++
  state.live = on
  remember('sessionStorage', on)
  photos.visible = !on
  document.body.classList.toggle('live', on)
  document.querySelectorAll('#look button').forEach((b) => b.setAttribute('aria-pressed', String((b.value === '3d') === on)))
  buildLabels()
}
document.querySelectorAll('#look button').forEach((b) => { b.onclick = async () => {
  const want = ++wish
  const live = b.value === '3d'
  remember('localStorage', live)
  if (!live) await panos[0].userData.loading?.catch(() => {})
  if (want === wish) setLive(live)
}  })
$('#b-view').onclick = async () => {
  if (state.busy) return
  if (state.mode === 'tour') {
    setLive(true)
    if (state.spot.id === 7) { state.yaw = degToRad(byId[7].look); state.pitch = VISTA } else await walk(7, degToRad(byId[7].look), VISTA)
  } else await stepInside(7, true)
}

function resize() {
  changes++
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  if (state.mode === 'model' && !state.busy && home && camera.position.distanceTo(home) < 0.3) settle()
}
addEventListener('resize', resize)
addEventListener('popstate', () => {
  const s = byId[+location.hash.slice(1)]
  if (!s) { if (state.mode === 'tour') leaveToModel() } else if (state.mode === 'tour') visit(s.id)
  else stepInside(s.id)
})
canvas.addEventListener('webglcontextrestored', () => {
  store.reset()
  for (const p of panos) { p.material.uniforms.map.value = null; if (p.userData.spot) loadPano(p, p.userData.spot) }
  changes++; uniforms.room.value = null; Object.assign(gaps, { query: null, waiting: false, key: '', open: true }); nearSun.l.shadow.needsUpdate = farSun.l.shadow.needsUpdate = true
})

const timer = new THREE.Timer()
const mirror = new THREE.WebGLRenderTarget(small ? 512 : 1024, small ? 512 : 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
uniforms.mirror.value = mirror.texture
const below = new THREE.PerspectiveCamera()
below.rotation.order = 'YXZ'
const half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
function reflectFloor() {
  const outside = [sea, city?.group, tower.upper].filter((o) => o?.visible)
  below.position.copy(camera.position).setY(-camera.position.y)
  const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ')
  below.rotation.set(-e.x, e.y, 0)
  below.fov = Math.min(camera.fov + 8, 110)
  below.aspect = camera.aspect
  for (const o of [...outside, ...shiny]) o.visible = false
  renderer.setRenderTarget(mirror)
  renderer.clear()
  for (const [near, far, layer] of [[1, 30000, FARAWAY], [0.05, 900, NEARBY]]) {
    below.near = near; below.far = far
    below.layers.set(layer)
    below.updateProjectionMatrix()
    below.updateMatrixWorld()
    renderer.clearDepth()
    renderer.render(world, below)
  }
  renderer.setRenderTarget(null)
  for (const o of [...outside, ...shiny]) o.visible = true
  uniforms.mirrorAt.value.multiplyMatrices(half, below.projectionMatrix).multiply(below.matrixWorldInverse)
}

function captureRoom() {
  const target = new THREE.WebGLCubeRenderTarget(small ? 256 : 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  const eye = new THREE.CubeCamera(0.05, 900, target)
  eye.position.copy(roomAt)
  eye.layers.set(NEARBY)
  eye.children.forEach((c) => c.layers.set(NEARBY))
  const before = { roof: roof.visible, glossy: uniforms.glossy.value, clear: renderer.autoClear, color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() }
  const outside = [tower.upper, ...panos, ...rings].filter((o) => o?.visible)
  for (const o of outside) o.visible = false
  roof.visible = true
  uniforms.glossy.value = 0
  renderer.autoClear = true
  renderer.setClearColor('#a9d0e8', 1)
  eye.update(renderer, world)
  renderer.setClearColor(before.color, before.alpha)
  renderer.autoClear = before.clear
  roof.visible = before.roof
  uniforms.glossy.value = before.glossy
  for (const o of outside) o.visible = true
  uniforms.room.value = target.texture
  changes++
}

const seen = new THREE.Frustum()
const lensNow = new THREE.Matrix4()
const near = new THREE.Sphere()
function lookFar(far) {
  camera.near = 0.05
  camera.far = far
  camera.updateProjectionMatrix()
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
  seen.setFromProjectionMatrix(lensNow.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
}
function ringPulses() {
  if (calm) return false
  lookFar(900)
  return rings.some((r) => r.visible && seen.intersectsSphere(near.set(r.position, 0.5)))
}
function outsideMoves() {
  if (calm || !city) return false
  lookFar(30000)
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    v.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize()
    if (v.y > -0.05) return true
    const far = (SEA - camera.position.y) / v.y
    if (city.inland(camera.position.x + v.x * far, camera.position.z + v.z * far) < 100) return true
  }
  return city.carsIn(seen, near)
}
const gl = renderer.getContext()
const gapTest = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  colorWrite: false, depthWrite: false, depthFunc: THREE.LessEqualDepth,
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
  fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
}))
gapTest.frustumCulled = false
const gapEye = new THREE.Camera()
const gaps = { query: null, waiting: false, asked: '', key: '', open: true }
const holed = [...house.children, ...roof.children].filter((m) => m.material?.transparent && m.material.depthWrite)
function findGaps(key) {
  if (gaps.waiting || gaps.key === key) return
  gaps.query ??= gl.createQuery()
  gl.beginQuery(gl.ANY_SAMPLES_PASSED, gaps.query)
  renderer.render(gapTest, gapEye)
  gl.endQuery(gl.ANY_SAMPLES_PASSED)
  Object.assign(gaps, { waiting: true, asked: key })
}
function walledIn(key) {
  if (gaps.waiting && gl.getQueryParameter(gaps.query, gl.QUERY_RESULT_AVAILABLE)) Object.assign(gaps, { waiting: false, key: gaps.asked, open: !!gl.getQueryParameter(gaps.query, gl.QUERY_RESULT) })
  if (gaps.key !== key || gaps.open) return false
  lookFar(900)
  return !holed.some((m) => seen.intersectsObject(m))
}
let mirroredAt = 0
let drawn = { key: '', at: 0, labels: null }
let conePlace = ''

function frame(now) {
  if (!uniforms.room.value && house.userData.light.image) captureRoom()
  timer.update(now)
  const dt = Math.min(timer.getDelta(), 0.05)
  for (const tw of [...tweens]) {
    tw.at += dt * 1000
    const k = Math.min(tw.at / tw.ms, 1)
    tw.fn(k)
    if (k === 1) { tweens.delete(tw); tw.done() }
  }
  if (state.mode === 'tour' && !(state.busy && document.body.dataset.mode === 'flying')) {
    const spin = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0)
    state.yaw += spin * dt * 1.5
    if (!touches.size) {
      state.yaw += state.vy
      state.pitch = clamp(state.pitch + state.vp, -1.45, 1.45)
      const drag = Math.exp(-dt * 6)
      state.vy *= drag
      state.vp *= drag
      if (Math.abs(state.vy) + Math.abs(state.vp) < 2e-5) state.vy = state.vp = 0
    }
    camera.rotation.set(state.pitch, -state.yaw, 0)
    camera.fov = state.fov
    slider.value = ((FAR - state.fov) / (FAR - NEAR)) * 100
    const place = `translate(${camera.position.x * 109.5 + 1330} ${camera.position.z * 109.5 + 850}) rotate(${THREE.MathUtils.radToDeg(state.yaw).toFixed(2)})`
    if (place !== conePlace) $('#cone').setAttribute('transform', conePlace = place)
  } else if (!state.busy) {
    orbit.update(dt)
    if (state.mode === 'model') slider.value = (Math.log(camera.position.distanceTo(orbit.target) / orbitFar) / Math.log(orbitNear / orbitFar)) * 100
  }

  camera.updateMatrixWorld()
  if (!calm) shared.time.value += dt
  const pulse = 1 + Math.sin(now / 420) * 0.05
  rings.forEach((r) => r.scale.setScalar(calm ? 1 : pulse))

  const covered = photos.visible && panos.some((p) => p.visible && p.material.uniforms.opacity.value === 1)
  const key = [...camera.matrixWorld.elements, camera.fov, canvas.width, canvas.height, roof.visible, photos.visible, !!city, changes,
    ...panos.map((p) => p.visible && p.material.uniforms.opacity.value + (p.material.uniforms.map.value?.uuid ?? '')),
    ...rings.map((r) => r.visible && `${r.position.x},${r.position.z}`)].join()
  const still = key === drawn.key && drawn.labels === labels && !tweens.size && !(!covered && (nearSun.l.shadow.needsUpdate || farSun.l.shadow.needsUpdate))
  if (!covered && city && !calm) city.drive(dt)
  if (still && (covered || !outsideMoves()) && (!ringPulses() || now - drawn.at < 1000 / 31)) return
  if (still && !covered && roof.visible && walledIn(key) && now - drawn.at < (ringPulses() ? 1000 / 31 : 500)) return
  drawn = { key, at: now, labels }
  if (!covered) {
    tower.fadeUpper(roof.visible ? 0 : THREE.MathUtils.smoothstep(camera.position.length(), 48, 95))
    if (city && !calm) city.blow(shared.time.value)
    if (roof.visible && !(still && now - mirroredAt < 100)) { reflectFloor(); mirroredAt = now }
    const lens = (near, far, layer) => { camera.near = near; camera.far = far; camera.layers.set(layer); camera.updateProjectionMatrix() }
    renderer.clear()
    lens(1, 30000, FARAWAY)
    renderer.render(world, camera)
    renderer.clearDepth()
    lens(0.05, 900, NEARBY)
    renderer.render(world, camera)
    if (roof.visible) findGaps(key)
  } else { renderer.clear(); camera.updateProjectionMatrix() }
  if (state.mode === 'tour' || photos.visible || rings[0].visible) renderer.render(panoScene, camera)
  placeLabels()
}

applyText()
const view = homeView()
const start = byId[+location.hash.slice(1)]
camera.position.copy(view.pos)
setRoof(false)
orbit.target.copy(view.target)
home = view.pos
resize()
buildMap()
lightRooms()
setLive(state.live)
if (start) stepInside(start.id, last ? last === '3d' : favorite())
else if (!calm) sweepIn()
async function warm(inside) {
  const before = { roof: roof.visible, layers: camera.layers.mask }
  roof.visible = inside
  camera.layers.set(NEARBY)
  renderer.compile(world, camera)
  if (inside) {
    renderer.compile(panoScene, camera)
    renderer.setRenderTarget(mirror)
    for (const part of [house, roof, sky]) renderer.compile(part, camera, world)
    renderer.setRenderTarget(null)
  }
  roof.visible = before.roof
  camera.layers.mask = before.layers
  await shadersReady()
}
async function shadersReady() {
  const from = performance.now()
  while (performance.now() - from < 3000 && !renderer.info.programs.every((p) => p.isReady())) await new Promise((r) => setTimeout(r, 10))
}
async function openRoom() {
  renderer.setRenderTarget(mirror)
  for (const part of [house, roof]) renderer.compile(part, camera, world)
  renderer.setRenderTarget(null)
  renderer.compile(world, camera)
  await lightReady
  await shadersReady()
  if (!uniforms.room.value && house.userData.light.image) captureRoom()
}
Promise.all([cityReady.then(() => warm(!!start || calm)), openRoom()]).catch((e) => console.error(e)).finally(() => {
  renderer.setAnimationLoop(frame)
  dispatchEvent(new Event('opened'))
})
