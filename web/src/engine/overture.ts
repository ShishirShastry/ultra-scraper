import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from 'hyparquet'
import type { AsyncBuffer, FileMetaData } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import type { Box } from '../types'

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
  indexPromise ??= fetch('index.json').then(r => {
    if (!r.ok) throw new Error('The list of map files could not be loaded.')
    return r.json()
  }).catch(e => { indexPromise = undefined; throw e })
  return indexPromise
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
        ? new Error('This copy of Ultra Scraper points at a map release that is no longer online. Its index needs an update.')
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
