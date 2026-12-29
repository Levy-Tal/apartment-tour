const press = matchMedia('(pointer: coarse)').matches ? 'tap' : 'click'

const words = {
  look3d: '3D', lookPhoto: 'Photo', view: 'The view',
  osm: 'Map data © OpenStreetMap contributors',
  zoom: 'Zoom', zoomIn: 'Zoom in', zoomOut: 'Zoom out',
  title: 'Our new home', where: 'A sea view apartment',
  pick: `${press[0].toUpperCase()}${press.slice(1)} a room to step inside`, enter: 'Go in', model: 'From above', full: 'Full screen',
  placeholder: 'Temporary photo, the real one is coming',
  drag: `Drag to look around, ${press} a circle to walk`, m: 'm',
  map: 'Apartment map', fail: 'This browser can’t show 3D. Try opening it in Chrome.', photoFail: 'The photo didn’t load. Try again.',
}

export const t = (k) => words[k]

export function applyText() {
  document.title = t('title')
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t) })
  document.querySelectorAll('[data-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.label)) })
}
