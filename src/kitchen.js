const px = (e) => +(1488 - e * 1.095).toFixed(2)
const py = (s) => +(1517 - s * 1.095).toFixed(2)
const box = (e0, e1, s0, s1, h0, h1, mat, soft = false) => [px(e1), py(s1), px(e0), py(s0), h0 / 100, (h1 - h0) / 100, mat, soft]

const G = 0.25
const HANDLE = 10
const list = []
const put = (...a) => list.push(box(...a))

const eastFront = (s0, s1, h0, h1, handle = true, long = HANDLE) => {
  put(58, 60, s0 + G, s1 - G, h0 + G, h1 - G, 'front')
  const mid = (s0 + s1) / 2
  if (handle) put(60, 61.8, mid - long, mid + long, h1 - 1.6, h1 - 0.5, 'brown', true)
}
const southFront = (e0, e1, h0, h1, handle = 'top') => {
  put(e0 + G, e1 - G, 66.5, 68.7, h0 + G, h1 - G, 'front')
  const mid = (e0 + e1) / 2
  const at = handle === 'top' ? h1 - 1.6 : h0 + 0.5
  if (handle) put(mid - HANDLE, mid + HANDLE, 68.7, 70.5, at, at + 1.1, 'brown', true)
}
const islandFront = (s0, s1, h0, h1, long = HANDLE) => {
  put(179, 181, s0 + G, s1 - G, h0 + G, h1 - G, 'front')
  const mid = (s0 + s1) / 2
  put(177.3, 179, mid - long, mid + long, h1 - 1.6, h1 - 0.5, 'brown', true)
}
const DRAWERS = [[12, 41.5], [41.5, 70.5], [70.5, 88.7]]

put(0, 55, 0, 458, 0, 12, 'brown')
put(0, 58, 0, 425, 12, 88.7, 'gap')
eastFront(75, 105, 12, 88.7)
for (const s of [105, 211]) for (const [a, b] of DRAWERS) eastFront(s, s + 106, a, b)
eastFront(317, 365, 12, 88.7)
eastFront(365, 425, 12, 88.7)
put(0, 59, 425, 458, 12, 247, 'front')
put(59.2, 61, 425.2, 457.8, 12, 247, 'front')
put(0, 61, 458, 460, 0, 247, 'front')
put(4, 54, 225.5, 302.5, 91, 91.7, 'black')
put(0, 54, 219, 309, 155, 160, 'steel')
put(0, 40, 226, 302, 160, 166, 'steel')
put(0, 27, 246.6, 281.6, 166, 251.5, 'steel')

put(55, 217.5, 0, 62, 0, 12, 'brown')
put(58, 86, 0, 66.5, 12, 88.7, 'gap')
put(86, 156, 0, 66.5, 12, 68, 'gap')
put(86, 156, 62, 66.5, 68, 88.7, 'gap')
put(156, 217.5, 0, 66.5, 12, 88.7, 'gap')
put(60, 77 - G, 66.5, 68.7, 12.15, 88.5, 'front')
put(58, 60, 68.7, 75 - G, 12.15, 88.5, 'front')
southFront(77, 117, 12, 88.7)
southFront(117, 157, 12, 88.7)
southFront(157, 217.5, 12, 88.7)

const [E0, E1, S0, S1] = [87, 155, 20, 61]
put(0, 62.5, 70, 425, 89, 91, 'granite')
put(0, E0, 0, 70, 89, 91, 'granite')
put(E1, 217.5, 0, 70, 89, 91, 'granite')
put(E0, E1, 0, S0, 89, 91, 'granite')
put(E0, E1, S1, 70, 89, 91, 'granite')
put(E0 - 0.6, E1 + 0.6, S0 - 0.6, S1 + 0.6, 69, 70, 'basin')
put(E0 - 0.6, E0, S0, S1, 70, 89, 'basin')
put(E1, E1 + 0.6, S0, S1, 70, 89, 'basin')
put(E0 - 0.6, E1 + 0.6, S0 - 0.6, S0, 70, 89, 'basin')
put(E0 - 0.6, E1 + 0.6, S1, S1 + 0.6, 70, 89, 'basin')

put(0, 0.6, 1, 425, 91, 104.6, 'granite')
put(0, 0.6, 130.8, 425, 104.6, 146, 'granite')
put(0, 217.5, 0, 0.6, 91, 146, 'granite')

put(217.5, 277.5, 0, 62, 0, 12, 'brown')
put(217.5, 277.5, 0, 66.5, 12, 246, 'gap')
put(217.5, 277.5, 0, 66.5, 246, 247, 'front')
put(217, 217.5, 0, 68.7, 91, 247, 'front')
southFront(217.5, 277.5, 12, 27)
southFront(217.5, 277.5, 148, 192, 'low')
southFront(217.5, 277.5, 192, 247, null)

for (const [a, b] of [[277.5, 283.2], [373.8, 379.2]]) {
  put(a, b, 0, 62.7, 12, 183, 'front')
  put(a, b, 0, 62, 0, 12, 'brown')
}
put(277.5, 377.5, 0, 66.5, 183, 247, 'front')
southFront(277.5, 327.5, 183, 247, null)
southFront(327.5, 377.5, 183, 247, null)
put(377.5, 379.2, 0, 68.7, 183, 247, 'front')
put(284, 373, 4, 66, 0, 179.4, 'black')
put(284, 323.4, 66, 69.5, 16.5, 179.4, 'night')
put(323.9, 373, 66, 69.5, 16.5, 179.4, 'night')
for (const e of [320, 326.4]) put(e, e + 1.8, 71.6, 73.6, 48, 130, 'grip', true)
for (const e of [320, 326.4]) for (const h of [50, 126]) put(e, e + 1.8, 69.5, 71.6, h, h + 2, 'grip', true)

export const leds = [[28, 340, 1.45], [28, 398, 1.45], [28, 182, 1.45], [88, 28, 1.45], [132, 28, 1.45], [185, 28, 1.45]].map(([e, s, h]) => [px(e), py(s), h, 0.16])
const cabinetFittings = []
const upper = (side, a, b, doors) => {
  const east = side === 'east'
  const at = (d0, d1, u0, u1, h0, h1, mat, soft) => (east ? put(d0, d1, u0, u1, h0, h1, mat, soft) : put(u0, u1, d0, d1, h0, h1, mat, soft))
  const spot = (kind, d, u, h, ...more) => cabinetFittings.push([kind, px(east ? d : u), py(east ? u : d), east ? 'W' : 'N', h / 100, ...more])
  at(0, 37, a, a + 1.8, 146, 247, 'front')
  at(0, 37, b - 1.8, b, 146, 247, 'front')
  at(0, 1.2, a + 1.8, b - 1.8, 146, 247, 'front')
  at(1.2, 37, a + 1.8, b - 1.8, 146, 147.8, 'front')
  at(1.2, 37, a + 1.8, b - 1.8, 245.2, 247, 'front')
  const w = (b - a) / doors
  for (let i = 0; i < doors; i++) {
    const [p, q] = [a + i * w + G, a + (i + 1) * w - G]
    const mid = (p + q) / 2
    at(37, 39, p, p + 1.9, 144.5, 247, 'brown', true)
    at(37, 39, q - 1.9, q, 144.5, 247, 'brown', true)
    at(37, 39, p + 1.9, q - 1.9, 144.5, 146.4, 'brown', true)
    at(37, 39, p + 1.9, q - 1.9, 245.1, 247, 'brown', true)
    spot('bronzepane', 37.6, mid, 195.75, (w - 4) / 100, 0.987)
    ;[147.8, 180, 212].forEach((h, n) => {
      if (n) spot('shelf', 18, mid, h - 0.8, (w - 3.8) / 100)
      spot(east || i ? ['plates', 'glasses', 'bowls'][(n + i) % 3] : 'glasses', 18, mid, h, (w - 14) / 100)
    })
    leds.push([px(east ? 28 : mid), py(east ? mid : 28), 2.445, 0.1])
  }
  at(29, 30.4, a + 3, b - 3, 244.7, 245.2, 'glow', true)
  at(27, 28.6, a + 3, b - 3, 145.5, 146, 'glow', true)
}
upper('east', 316, 423, 2)
upper('east', 152, 212, 1)
upper('south', 64.9, 155, 2)
upper('south', 155, 215, 1)

put(0, 59, 425, 460, 247, 251.5, 'front')
put(0, 39, 316, 423, 247, 251.5, 'front')
put(0, 39, 152, 212, 247, 251.5, 'front')
put(64.9, 215, 0, 39, 247, 251.5, 'front')
put(0, 0.6, 219, 309, 146, 155, 'granite')
put(217.5, 379.2, 0, 66.5, 247, 251.5, 'front')

put(184, 241, 187.6, 325.4, 0, 12, 'brown')
put(181, 241, 187.6, 325.4, 12, 88.7, 'gap')
put(241, 243, 185.6, 383, 0, 88.9, 'front')
put(179, 241, 185.6, 187.6, 0, 88.9, 'front')
for (const [a, b] of DRAWERS) islandFront(187.6, 305, a, b)
islandFront(305, 325.4, 12, 88.7, 2)
put(179, 181, 325.4, 383, 0, 88.9, 'front')
put(181, 241, 326, 380, 0, 11, 'night')
put(181, 241, 326, 380, 84.5, 87.8, 'night')
put(181, 184, 326, 380, 11, 84.5, 'night')
put(238, 241, 326, 380, 11, 84.5, 'night')
put(184, 238, 326, 328, 11, 84.5, 'night')
put(181.2, 184.7, 380.3, 383, 4, 87.6, 'night', true)
put(237.3, 240.8, 380.3, 383, 4, 87.6, 'night', true)
put(184.7, 237.3, 380.3, 383, 4, 8, 'night', true)
put(184.7, 237.3, 380.3, 383, 81, 87.6, 'night', true)
put(186, 236, 376.5, 377.7, 84, 84.5, 'glow', true)
put(184, 184.2, 377.6, 378.2, 13, 82, 'glow', true)
put(237.8, 238, 377.6, 378.2, 13, 82, 'glow', true)
put(177, 267, 184.9, 384.9, 89, 91, 'granite')

for (const e of [196, 226]) leds.push([px(e), py(368), 0.84, 0.13])

export const kitchenBoxes = list
export const kitchenFittings = [
  ...cabinetFittings,
  ['double', px(0.6), py(176), 'W', 1.14], ['double', px(0.6), py(414), 'W', 1.14], ['double', px(25), py(0.6), 'N', 1.14], ['double', px(188), py(0.6), 'N', 1.14],
  ['oven', px(247.5), py(66.5), 'N', 0.575], ['oven', px(247.5), py(66.5), 'N', 1.18],
  ['dispenser', px(303.5), py(69.5), 'N', 0.89], ['vent', px(328.5), py(66), 'N', 0.085], ['wine', px(211), py(366), 'N', 0], ['winedoor', px(211), py(383), 'N', 0.44],
  ['hob', px(29), py(264), 'U', 0.917], ['hoodface', px(54), py(264), 'W', 1.575],
  ['kitchentap', px(112), py(13), 'N', 0.91], ['spout', px(92), py(13), 'N', 0.91], ['button', px(77), py(13), 'U', 0.91], ['drain', px(121), py(40), 'U', 0.7],
]
