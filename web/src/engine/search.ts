import type { Listing, SearchInput, Squares } from '../types'
import { doubtful, mergeSame, nameless, toListing, typesOf } from './clean'
import { squareOf } from './rivals'
import { contains, distanceKm } from './geo'
import { chunksIn, loadIndex, readChunk } from './overture'
import { matches, understand, wordsOf } from './terms'

const MAX_MB = 160
const MOST_MB = 3000
const AT_ONCE = 4

export interface Progress { done: number; total: number; found: number }

export async function search(input: SearchInput, onProgress: (p: Progress) => void, signal?: AbortSignal) {
  const { area } = input
  const terms = input.terms.map(text => ({ text, ...understand(text) })).filter(t => t.words.length)
  if (!terms.length) throw new Error('Choose or type at least one kind of business.')
  const index = await loadIndex()
  const chunks = chunksIn(index, area.box)
  const mb = chunks.reduce((n, c) => n + c.kb, 0) / 1000
  if (mb > (input.large ? MOST_MB : MAX_MB))
    throw new Error(`${area.label.split(',')[0]} needs about ${Math.round(mb)} MB of map data. ${mb > MOST_MB ? 'That is too much for one search. Try a state or a city.' : 'Tick “Large area” under More options to read it piece by piece, or search one city.'}`)

  // Nearest to the centre first, so a run with a small limit can stop early.
  const near = (b: number[]) => distanceKm(area.lat, area.lng,
    Math.min(Math.max(area.lat, b[1]), b[3]), Math.min(Math.max(area.lng, b[0]), b[2]))
  const queue = chunks.map(chunk => ({ chunk, near: near(chunk.box) })).sort((a, b) => a.near - b.near)
  const total = queue.length
  const found: Listing[] = []
  const reading = new Set<{ near: number }>()
  const squares: Squares = {}
  let done = 0, early = false

  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      signal?.throwIfAborted()
      reading.add(next)
      for (const r of await readChunk(next.chunk, signal)) {
        if (!r.names?.primary || !r.bbox || (r.confidence ?? 0) < 0.5) continue
        const lat = (r.bbox.ymin + r.bbox.ymax) / 2, lng = (r.bbox.xmin + r.bbox.xmax) / 2
        if (!contains(area, lat, lng)) continue
        const square = squares[squareOf(lat, lng)] ??= [0, 0]
        if (!/closed/.test(r.operating_status ?? '')) square[0]++
        const types = typesOf(r)
        const hits = terms.map(t => ({ term: t.text, how: matches(t, r.names.primary, types) }))
        const hit = hits.find(h => h.how === 'type') ?? (input.includeNameMatches ? hits.find(h => h.how === 'name') : undefined)
        if (!hit?.how) continue
        const l = toListing(r, hit.how, hit.term, area)
        if (nameless(l)) continue
        found.push(l)
        if (!l.closed) square[1]++
      }
      reading.delete(next)
      done++
      const list = finish(found, input)
      onProgress({ done, total, found: Math.min(list.length, input.max) })
      // Stop once nothing unread can be nearer than the results already here.
      const last = list[input.max - 1]
      const unread = Math.min(queue[0]?.near ?? Infinity, ...[...reading].map(r => r.near))
      if (last && last.distanceKm <= unread) { early ||= queue.length > 0; queue.length = 0 }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
  const all = finish(found, input)
  return { listings: all.slice(0, input.max), release: index.release, squares, whole: !early && all.length <= input.max }
}

function finish(found: Listing[], input: SearchInput) {
  const out = input.without.map(w => wordsOf(w)).filter(w => w.length)
  const unwanted = (l: Listing) => {
    if (input.wrong.has(l.id)) return true
    if (!out.length) return false
    const name = wordsOf(l.name)
    return out.some(w => w.every(x => name.includes(x)))
  }
  return mergeSame(found.filter(l => (input.includeClosed || !l.closed) && !unwanted(l)).map(l => ({ ...l })))
    .filter(l => (input.includeDoubtful || !doubtful(l)) && (!input.needPhone || l.phones.length) && (!input.needEmail || l.emails.length) &&
      (input.website === 'any' || !!l.website === (input.website === 'with')))
    .sort((a, b) => a.distanceKm - b.distanceKm)
}
