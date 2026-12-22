import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from 'hyparquet'
import type { AsyncBuffer, FileMetaData } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import type { Box } from '../types'
import { getKept, keepValue } from './store'

const BASE = 'https://overturemaps-us-west-2.s3.amazonaws.com/'
type Group = [west: number, south: number, east: number, north: number, rows: number, kb: number]
interface IndexFile { key: string; size: number; footer: number; groups: Group[] }
export interface PlacesIndex { release: string; files: IndexFile[] }
export interface Chunk { file: IndexFile; rowStart: number; rowEnd: number; kb: number; box: Box }
export type RawPlace = Record<string, any>

const COLUMNS = ['id', 'confidence', 'websites', 'emails', 'socials', 'phones', 'addresses', 'names',
  'sources', 'operating_status', 'basic_category', 'taxonomy', 'bbox']

let indexPromise: Promise<PlacesIndex> | undefined
export function loadIndex(): Promise<PlacesIndex> {
  indexPromise ??= (async () => {
    const own = await getKept<PlacesIndex>('index').catch(() => undefined)
    const r = await fetch('index.json')
    if (!r.ok) throw new Error('The list of map files could not be loaded.')
    const shipped: PlacesIndex = await r.json()
    const best = own && own.release > shipped.release ? own : shipped
    // Old releases go offline after about 60 days, so an old list renews itself before it stops working.
    return ageInDays(best.release) > 50 ? await renewIndex().catch(() => best) : best
  })().catch(e => { indexPromise = undefined; throw e })
  return indexPromise
}

export const ageInDays = (release: string) => (Date.now() - Date.parse(release.slice(0, 10))) / 86_400_000

const list = async (query: string) => {
  const r = await fetch(BASE + '?list-type=2&' + query)
  if (!r.ok) throw new Error('The map data could not be reached.')
  return new DOMParser().parseFromString(await r.text(), 'application/xml')
}
const all = (x: Document | Element, tag: string) => [...x.getElementsByTagName(tag)]

/** The newest monthly release that is online. */
export async function newestRelease(): Promise<string> {
  const names = all(await list('prefix=release/&delimiter=/'), 'Prefix').map(p => p.textContent!.split('/')[1]).filter(n => /^\d{4}-\d\d-\d\d/.test(n ?? ''))
  return names.sort().at(-1) ?? ''
}

/** Reads where each area's listings sit in the newest release, about 50 MB, and keeps that list on this device. */
export async function renewIndex(onProgress?: (part: number) => void): Promise<PlacesIndex> {
  const release = await newestRelease()
  if (!release) throw new Error('No map release was found.')
  const found = all(await list('prefix=' + encodeURIComponent(`release/${release}/theme=places/type=place/`)), 'Contents')
    .map(c => ({ key: all(c, 'Key')[0].textContent!, size: +all(c, 'Size')[0].textContent! })).filter(f => f.key.endsWith('.parquet'))
  if (!found.length) throw new Error('The new map release is not complete yet. Try again tomorrow.')
  const files: IndexFile[] = new Array(found.length)
  const queue = found.map((f, i) => ({ ...f, i }))
  let done = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const buffer = await asyncBufferFromUrl({ url: BASE + f.key, byteLength: f.size })
      const meta = await parquetMetadataAsync(buffer, { initialFetchSize: 3_600_000 })
      files[f.i] = { key: f.key, size: f.size, footer: meta.metadata_length + 8, groups: meta.row_groups.map(groupOf) }
      onProgress?.(++done / found.length)
    }
  }))
  const index = { release, files }
  await keepValue('index', index).catch(() => {})
  open.clear()
  indexPromise = Promise.resolve(index)
  return index
}

function groupOf(g: FileMetaData['row_groups'][number]): Group {
  const stat = (name: string, end: 'min_value' | 'max_value') => {
    const s = g.columns.find(c => c.meta_data?.path_in_schema.join('.') === 'bbox.' + name)?.meta_data?.statistics
    const v = Number(s?.[end] ?? s?.[end === 'min_value' ? 'min' : 'max'])
    if (!Number.isFinite(v)) throw new Error('The new map release is laid out differently. Get the newest Ultra Scraper.')
    return +v.toFixed(3)
  }
  const bytes = g.columns.reduce((n, c) => n + Number(c.meta_data?.total_compressed_size ?? 0), 0)
  return [stat('xmin', 'min_value'), stat('ymin', 'min_value'), stat('xmax', 'max_value'), stat('ymax', 'max_value'), Number(g.num_rows), Math.floor(bytes / 1000)]
}

export function chunksIn(index: PlacesIndex, box: Box): Chunk[] {
  const pad = 0.001 // the index is rounded to three decimals
  const out: Chunk[] = []
  for (const file of index.files) {
    let row = 0
    for (const g of file.groups) {
      if (g[0] <= box[2] + pad && g[2] >= box[0] - pad && g[1] <= box[3] + pad && g[3] >= box[1] - pad)
        out.push({ file, rowStart: row, rowEnd: row + g[4], kb: g[5], box: [g[0], g[1], g[2], g[3]] })
      row += g[4]
    }
  }
  return out
}

const open = new Map<string, Promise<{ buffer: AsyncBuffer; metadata: FileMetaData }>>()
function openFile(file: IndexFile) {
  let p = open.get(file.key)
  if (!p) {
    p = (async () => {
      const buffer = await asyncBufferFromUrl({ url: BASE + file.key, byteLength: file.size })
      const metadata = await parquetMetadataAsync(buffer, { initialFetchSize: file.footer })
      return { buffer, metadata }
    })().catch(e => {
      open.delete(file.key)
      throw /40[34]/.test(String(e))
        ? new Error('This copy of Ultra Scraper points at a map release that is no longer online. Press “Update map data” under Runs, then search again.')
        : e
    })
    open.set(file.key, p)
  }
  return p
}

/** Gives up on a connection that has gone quiet, and at once when the run is stopped. */
function inTime<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
  return new Promise((ok, no) => {
    const stop = () => no(signal!.reason)
    const timer = setTimeout(() => no(new TypeError('The map data did not arrive in time.')), 40_000)
    signal?.addEventListener('abort', stop, { once: true })
    work.then(ok, no).finally(() => { clearTimeout(timer); signal?.removeEventListener('abort', stop) })
  })
}

export async function readChunk(chunk: Chunk, signal?: AbortSignal): Promise<RawPlace[]> {
  const { buffer, metadata } = await inTime(openFile(chunk.file), signal)
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted()
    try {
      return await inTime(parquetReadObjects({
        file: buffer, metadata, columns: COLUMNS, compressors,
        rowStart: chunk.rowStart, rowEnd: chunk.rowEnd,
      }) as Promise<RawPlace[]>, signal)
    } catch (e) {
      if (attempt === 2) throw e
      await new Promise(r => setTimeout(r, 800 * (attempt + 1)))
    }
  }
}
