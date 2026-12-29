import * as THREE from 'three'
import Decoder from './decode.js?worker&inline'

let decoder
let asked = 0
const waiting = new Map()
function retire() {
  decoder = null
  for (const { no } of waiting.values()) no(new Error('decoder'))
  waiting.clear()
}
function decode(file) {
  if (decoder === undefined) {
    try {
      decoder = typeof OffscreenCanvas === 'undefined' ? null : new Decoder()
    } catch {
      decoder = null
    }
    if (decoder) {
      decoder.onerror = retire
      decoder.onmessage = ({ data }) => {
        const { ok, no } = waiting.get(data.id) ?? {}
        waiting.delete(data.id)
        data.error ? no?.(new Error(data.error)) : ok?.(data)
      }
    }
  }
  if (!decoder) return Promise.reject(new Error('decoder'))
  return new Promise((ok, no) => {
    waiting.set(++asked, { ok, no })
    decoder.postMessage({ id: asked, file })
  })
}

async function plain(file) {
  const image = new Image()
  const url = URL.createObjectURL(file)
  try {
    image.src = url
    await image.decode()
  } finally {
    URL.revokeObjectURL(url)
  }
  return new THREE.Texture(image)
}

function recent(map, key, make) {
  const p = map.get(key) ?? make(key)
  map.delete(key)
  map.set(key, p)
  p.catch(() => { if (map.get(key) === p) map.delete(key) })
  return p
}

export function buildPhotoStore(renderer, keep, inUse) {
  const gl = renderer.getContext()
  const files = new Map()
  let textures = new Map()
  let spare = []

  const download = async (url) => {
    const r = await fetch(url)
    if (!r.ok) throw new Error(url)
    return r.blob()
  }
  const file = (url) => {
    const p = recent(files, url, download)
    if (files.size > 6) files.delete(files.keys().next().value)
    return p
  }
  const blank = (width, height) => {
    const i = spare.findIndex((t) => t.image.width === width && t.image.height === height)
    if (i >= 0) return spare.splice(i, 1)[0]
    const tex = new THREE.DataTexture(null, width, height)
    tex.source.dataReady = false
    return tex
  }
  const upload = async (url) => {
    const source = await file(url)
    const sliced = await decode(source).catch(() => null)
    const image = sliced ? null : await plain(source)
    while (gl.getError());
    const tex = image ?? blank(sliced.width, sliced.height)
    tex.name = url
    if (!tex.version) {
      tex.colorSpace = THREE.SRGBColorSpace
      tex.generateMipmaps = false
      tex.minFilter = tex.magFilter = THREE.LinearFilter
      tex.wrapS = THREE.RepeatWrapping
      tex.needsUpdate = true
      renderer.initTexture(tex)
    }
    let failed = gl.getError()
    for (const { y, rows, pixels } of sliced?.strips ?? []) {
      await new Promise((r) => setTimeout(r))
      renderer.copyTextureToTexture(new THREE.DataTexture(new Uint8Array(pixels.buffer), sliced.width, rows), tex, null, new THREE.Vector2(0, y))
      failed ||= gl.getError()
    }
    if (failed) { tex.dispose(); throw new Error(url) }
    return tex
  }
  const texture = (url) => {
    const p = recent(textures, url, upload)
    for (const [old, pending] of [...textures].slice(0, -keep)) {
      if (inUse(old)) continue
      textures.delete(old)
      pending.then((x) => (x.isDataTexture ? spare.push(x) : x.dispose()), () => {})
    }
    return p
  }
  return { file, texture, reset: () => { textures = new Map(); spare = [] } }
}
