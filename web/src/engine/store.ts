import type { Run } from '../types'

/** Past runs, kept only in this browser. */
function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('ultra-scraper', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('runs', { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}
async function use<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return new Promise((ok, no) => {
    const r = work(d.transaction('runs', mode).objectStore('runs'))
    r.onsuccess = () => { ok(r.result); d.close() }
    r.onerror = () => { no(r.error); d.close() }
  })
}
export const saveRun = (run: Run) => use('readwrite', s => s.put(run))
export const deleteRun = (id: string) => use('readwrite', s => s.delete(id))
export const allRuns = async () => (await use<Run[]>('readonly', s => s.getAll())).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
