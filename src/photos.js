const names = (files) => Object.fromEntries(Object.entries(files).map(([k, v]) => [k.split('/').pop().replace(/\.\w+$/, ''), v]))
const large = names(import.meta.glob('./panos/*.jpg', { eager: true, query: '?url', import: 'default' }))
const small = names(import.meta.glob('./panos/small/*.webp', { eager: true, query: '?url', import: 'default' }))
const light = matchMedia('(pointer: coarse)').matches

export const fallback = large.placeholder

export function photo(id) {
  const name = String(id).padStart(2, '0')
  const real = (light && small[name]) || large[name]
  return { url: real ?? fallback, isPlaceholder: !real }
}
