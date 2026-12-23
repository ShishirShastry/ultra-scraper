import type { Listing, Run, Squares } from '../types'
import { distanceKm } from './geo'

/** Squares of 0.005 degrees: about 550 metres high, and narrower the further they are from the equator. */
export const SIDE = 0.005
export const widthAt = (lat: number) => 111_200 * SIDE * Math.cos(lat * Math.PI / 180)
export const squareOf = (lat: number, lng: number) => `${Math.floor(lat / SIDE)}:${Math.floor(lng / SIDE)}`
export const placeOf = (square: string) => {
  const [y, x] = square.split(':').map(Number)
  return { south: y * SIDE, west: x * SIDE, lat: (y + 0.5) * SIDE, lng: (x + 0.5) * SIDE }
}

/** For each listing, how many others of the same searched kind are within half a kilometre, in this search. */
export function nearby(list: Listing[], km = 0.5): Map<string, number> {
  const cells = new Map<string, Listing[]>()
  for (const l of list) cells.set(squareOf(l.lat, l.lng), [...(cells.get(squareOf(l.lat, l.lng)) ?? []), l])
  const out = new Map<string, number>()
  for (const l of list) {
    const y = Math.floor(l.lat / SIDE), x = Math.floor(l.lng / SIDE)
    const wide = Math.ceil(km / (111.2 * SIDE * Math.max(0.05, Math.cos(l.lat * Math.PI / 180))))
    let n = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -wide; dx <= wide; dx++)
      for (const o of cells.get(`${y + dy}:${x + dx}`) ?? []) if (o !== l && o.term === l.term && distanceKm(o.lat, o.lng, l.lat, l.lng) <= km) n++
    out.set(l.id, n)
  }
  return out
}

export interface Gap { square: string; lat: number; lng: number; others: number }
/** Busy squares where neither the square nor the ones touching it hold any business of the searched kind. */
export function gaps(squares: Squares, most = 8): Gap[] {
  const out: Gap[] = []
  for (const [square, [all, same]] of Object.entries(squares)) {
    if (same || all < 25) continue
    const [y, x] = square.split(':').map(Number)
    let near = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) near += squares[`${y + dy}:${x + dx}`]?.[1] ?? 0
    if (!near) out.push({ square, ...placeOf(square), others: all })
  }
  return out.sort((a, b) => b.others - a.others).slice(0, most)
}
export const gapsOf = (run: Run) => run.squares && run.whole ? gaps(run.squares) : []
