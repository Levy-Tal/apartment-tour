function numbers(text) {
  const out = []
  let value = 0
  let scale = 1
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    const c = code - (code > 92 ? 49 : 48)
    value += (c & 31) * scale
    if (c & 32) { scale *= 32; continue }
    out.push(value % 2 ? -(value + 1) / 2 : value / 2)
    value = 0
    scale = 1
  }
  return out
}

export function unpack(data) {
  const [sizes, starts, steps] = [data.sizes, data.starts, data.steps].map(numbers)
  let n = 0
  let at = 0
  let x = 0
  let y = 0
  const line = () => {
    x += starts[n * 2]
    y += starts[n * 2 + 1]
    const out = [x, y]
    for (let i = (sizes[n++] - 1) * 2; i > 0; i--) out.push(out[out.length - 2] + steps[at++])
    return out
  }
  const [heights, reds] = data.buildings
  const buildings = numbers(heights).map((h, i) => [h, +reds[i], line()])
  const roads = [...data.roads[0]].map((c, i) => [+c, +data.roads[1][i], line()])
  const areas = data.areas.map((k) => [k, line()])
  const rail = Array.from({ length: data.rail }, line)
  const [xs, zs] = data.trees.slice(0, 2).map(numbers)
  const trees = []
  let tx = 0
  let tz = 0
  for (let i = 0; i < xs.length; i++) trees.push(tx += xs[i], tz += zs[i], +data.trees[2][i])
  return { ...data, buildings, roads, areas, rail, trees }
}
