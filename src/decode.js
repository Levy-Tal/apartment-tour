const ROWS = 256
let canvas
let pen

onmessage = async ({ data: { id, file } }) => {
  try {
    const picture = await createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    const { width, height } = picture
    if (canvas?.width !== width) {
      canvas = new OffscreenCanvas(width, ROWS)
      pen = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
      pen.imageSmoothingEnabled = false
    }
    const strips = []
    for (let y = 0; y < height; y += ROWS) {
      const rows = Math.min(ROWS, height - y)
      pen.setTransform(1, 0, 0, -1, 0, height - y)
      pen.drawImage(picture, 0, 0)
      strips.push({ y, rows, pixels: pen.getImageData(0, 0, width, rows).data })
    }
    picture.close()
    postMessage({ id, strips, width, height }, strips.map((s) => s.pixels.buffer))
  } catch (e) {
    postMessage({ id, error: String(e) })
  }
}
