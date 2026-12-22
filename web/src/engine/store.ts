import type { Run } from '../types'

/** What this browser keeps: past runs, and small lists under a name. */
function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('ultra-scraper', 2)
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('runs')) r.result.createObjectStore('runs', { keyPath: 'id' })
      if (!r.result.objectStoreNames.contains('kept')) r.result.createObjectStore('kept')
    }
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result) }
    r.onerror = () => no(r.error)
  })
}
async function use<T>(store: 'runs' | 'kept', mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return new Promise((ok, no) => {
    const r = work(d.transaction(store, mode).objectStore(store))
    r.onsuccess = () => { ok(r.result); d.close() }
    r.onerror = () => { no(r.error); d.close() }
  })
}
export const saveRun = (run: Run) => use('runs', 'readwrite', s => s.put(run))
export const deleteRun = (id: string) => use('runs', 'readwrite', s => s.delete(id))
export const allRuns = async () => (await use<Run[]>('runs', 'readonly', s => s.getAll())).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
export const getKept = <T>(name: string) => use<T | undefined>('kept', 'readonly', s => s.get(name))
export const keepValue = (name: string, value: unknown) => use('kept', 'readwrite', s => s.put(value, name))
