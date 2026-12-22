import type { Area, Box } from '../types'

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = Math.PI / 180
  const h = Math.sin((bLat - aLat) * r / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin((bLng - aLng) * r / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

export function around(lat: number, lng: number, radiusKm: number, label: string): Area {
  const dLat = radiusKm / 111.2
  const dLng = dLat / Math.max(0.05, Math.cos(lat * Math.PI / 180))
  return { label, lat, lng, radiusKm, box: [lng - dLng, lat - dLat, lng + dLng, lat + dLat] }
}

function inRing(x: number, y: number, ring: [number, number][]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export function contains(area: Area, lat: number, lng: number) {
  if (area.radiusKm) return distanceKm(area.lat, area.lng, lat, lng) <= area.radiusKm
  if (area.polygons)
    return area.polygons.some(([outer, ...holes]) => inRing(lng, lat, outer) && !holes.some(h => inRing(lng, lat, h)))
  const [w, s, e, n] = area.box
  return lng >= w && lng <= e && lat >= s && lat <= n
}

/** Reads "12.97, 77.64" or a pasted map link that already has the position in it. */
export function readPosition(text: string): { lat: number; lng: number } | null {
  const m = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ?? text.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ??
    text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/)
  if (!m) return null
  const lat = +m[1], lng = +m[2]
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null
}

let nextAsk = 0
/** Finds places by name with OpenStreetMap's free search, at most one request a second as it asks. */
export async function findAreas(text: string): Promise<Area[]> {
  const at = readPosition(text)
  if (at) return [around(at.lat, at.lng, 2, `${at.lat}, ${at.lng}`)]
  const wait = nextAsk - Date.now()
  nextAsk = Math.max(Date.now(), nextAsk) + 1100
  if (wait > 0) await new Promise(r => setTimeout(r, wait))
  const res = await fetch('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({
    q: text, format: 'jsonv2', limit: '5', polygon_geojson: '1', polygon_threshold: '0.0005', 'accept-language': 'en',
  }))
  if (!res.ok) throw new Error('The place search is not answering right now. Try again in a minute.')
  return bestFirst((await res.json()) as any[]).map(toArea)
}

/** Puts a real boundary before a bare point of the same kind, and drops roads and stations when there are districts or towns. */
export function bestFirst(found: any[]): any[] {
  const isPlace = (r: any) => !['highway', 'road', 'railway'].includes(r.addresstype)
  const list = found.some(isPlace) ? found.filter(isPlace) : found
  const shape = (r: any) => /Polygon$/.test(r.geojson?.type ?? '')
  const better = list.findIndex(r => shape(r) && r.addresstype === list[0].addresstype &&
    Math.abs(r.lat - list[0].lat) + Math.abs(r.lon - list[0].lon) < 0.2)
  return better > 0 ? [list[better], ...list.filter((_, i) => i !== better)] : list
}

export function toArea(r: any): Area {
  const lat = +r.lat, lng = +r.lon
  const [s, n, w, e] = (r.boundingbox as string[]).map(Number)
  const g = r.geojson
  const polygons = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : undefined
  if (!polygons) {
    // Without a boundary, OpenStreetMap's box says how large the place is: about 2 km for a district, 16 km for a city.
    const km = Math.min(20, Math.max(1, Math.round((n - s) / 2 * 111.2)))
    return around(lat, lng, km, r.display_name)
  }
  return { label: r.display_name, lat, lng, box: [w, s, e, n] as Box, polygons }
}
