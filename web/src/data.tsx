import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Campaign, Company } from './engine/emails'
import { load, NO_SETTINGS, save } from './engine/local'
import type { Kind, Lead, Marks, Saved, Settings } from './engine/local'
import type { Listing } from './types'

type Kept<T> = [value: T, change: (f: (now: T) => T) => void]
function useKept<T>(kind: Kind, empty: T, say: (problem: string) => void): Kept<T> {
  const [value, setValue] = useState(empty)
  const now = useRef(empty), ready = useRef(false)
  useEffect(() => {
    load<T>(kind, empty).then(v => { now.current = Array.isArray(empty) ? v : { ...empty, ...v }; ready.current = true; setValue(now.current) }).catch(e => say(e.message))
  }, [])
  const change = useCallback((f: (now: T) => T) => {
    // Until the kept file was read, nothing may be written over it.
    if (!ready.current) return say('Your data has not loaded, so this change was not kept. Start Ultra Scraper again.')
    now.current = f(now.current)
    setValue(now.current)
    save(kind, now.current).catch(() => say('This change could not be saved. Check that Ultra Scraper is still running.'))
  }, [])
  return [value, change]
}

interface Data {
  marks: Kept<Marks>; leads: Kept<Lead[]>; saved: Kept<Saved[]>; companies: Kept<Company[]>; campaigns: Kept<Campaign[]>; never: Kept<string[]>; settings: Kept<Settings>
}
const Context = createContext<Data | null>(null)
export const useData = () => useContext(Context)!

export function DataProvider({ children }: { children: ReactNode }) {
  const [problem, say] = useState('')
  const data: Data = {
    marks: useKept<Marks>('marks', {}, say), leads: useKept<Lead[]>('leads', [], say), saved: useKept<Saved[]>('saved', [], say), companies: useKept<Company[]>('companies', [], say),
    campaigns: useKept<Campaign[]>('campaigns', [], say), never: useKept<string[]>('never', [], say), settings: useKept<Settings>('settings', NO_SETTINGS, say),
  }
  return <Context.Provider value={data}>{problem && <p className="banner bad" role="alert">{problem} <button className="link" onClick={() => say('')}>Hide</button></p>}{children}</Context.Provider>
}

export function addLeads(leads: Lead[], list: Listing[], why: (l: Listing) => string): Lead[] {
  const have = new Set(leads.map(l => l.id)), at = new Date().toISOString()
  return [...leads, ...list.filter(l => !have.has(l.id)).map(l => ({ id: l.id, listing: l, why: why(l), stage: 'new' as const, note: '', followUp: '', addedAt: at, changedAt: at }))]
}
