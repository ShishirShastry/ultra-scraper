import type { Listing, SearchInput } from '../types'
import { doubtful, mergeSame, nameless, toListing, typesOf } from './clean'
import { contains, distanceKm } from './geo'
import { chunksIn, loadIndex, readChunk } from './overture'
import { matches, understand } from './terms'

const MAX_MB = 160
const AT_ONCE = 4

export interface Progress { done: number; total: number; found: number }

export async function search(input: SearchInput, onProgress: (p: Progress) => void, signal?: AbortSignal) {
  const { area } = input
  const terms = input.terms.map(text => ({ text, ...understand(text) })).filter(t => t.words.length)
  if (!terms.length) throw new Error('Choose or type at least one kind of business.')
  const index = await loadIndex()
  const chunks = chunksIn(index, area.box)
  const mb = chunks.reduce((n, c) => n + c.kb, 0) / 1000
  if (mb > MAX_MB)
    throw new Error(`${area.label.split(',')[0]} is too large for one run (about ${Math.round(mb)} MB of map data). Search one city or a smaller area at a time.`)

  // Nearest to the centre first, so a run with a small limit can stop early.
  const near = (b: number[]) => distanceKm(area.lat, area.lng,
    Math.min(Math.max(area.lat, b[1]), b[3]), Math.min(Math.max(area.lng, b[0]), b[2]))
  const queue = chunks.map(chunk => ({ chunk, near: near(chunk.box) })).sort((a, b) => a.near - b.near)
  const total = queue.length
  const found: Listing[] = []
  const reading = new Set<{ near: number }>()
  let done = 0

  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      signal?.throwIfAborted()
      reading.add(next)
      for (const r of await readChunk(next.chunk, signal)) {
        if (!r.names?.primary || !r.bbox || (r.confidence ?? 0) < 0.5) continue
        const types = typesOf(r)
        const hits = terms.map(t => ({ term: t.text, how: matches(t, r.names.primary, types) }))
        const hit = hits.find(h => h.how === 'type') ?? (input.includeNameMatches ? hits.find(h => h.how === 'name') : undefined)
        if (!hit?.how) continue
        const l = toListing(r, hit.how, hit.term, area)
        if (contains(area, l.lat, l.lng) && !nameless(l)) found.push(l)
      }
      reading.delete(next)
      done++
      const list = finish(found, input)
      onProgress({ done, total, found: Math.min(list.length, input.max) })
      // Stop once nothing unread can be nearer than the results already here.
      const last = list[input.max - 1]
      const unread = Math.min(queue[0]?.near ?? Infinity, ...[...reading].map(r => r.near))
      if (last && last.distanceKm <= unread) queue.length = 0
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
  return { listings: finish(found, input).slice(0, input.max), release: index.release }
}

function finish(found: Listing[], input: SearchInput) {
  return mergeSame(found.filter(l => input.includeClosed || !l.closed).map(l => ({ ...l })))
    .filter(l => (input.includeDoubtful || !doubtful(l)) && (!input.needPhone || l.phones.length) && (!input.needEmail || l.emails.length) &&
      (input.website === 'any' || !!l.website === (input.website === 'with')))
    .sort((a, b) => a.distanceKm - b.distanceKm)
}
