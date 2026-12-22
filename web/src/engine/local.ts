import type { Area, Form, Listing } from '../types'
import { distanceKm } from './geo'
import { getKept, keepValue } from './store'
import { ask, inApp } from './websites'

export interface Settings { n8nOn: boolean; n8nKey: string; webhook: string; autoSend: boolean }
export const NO_SETTINGS: Settings = { n8nOn: false, n8nKey: '', webhook: '', autoSend: false }

export interface Mark { mark: 'right' | 'wrong'; name: string; at: string }
export type Marks = Record<string, Mark>

export type Stage = 'new' | 'contacted' | 'replied' | 'won' | 'lost'
export interface Lead { id: string; listing: Listing; why: string; stage: Stage; note: string; followUp: string; addedAt: string; changedAt: string }

/** A search that can be run again to see what is new. */
export interface Saved { id: string; title: string; form: Form; areas: Area[]; release: string; checkedAt: string; known: [id: string, name: string, lat: number, lng: number][] }

export type Kind = 'companies' | 'campaigns' | 'never' | 'settings' | 'marks' | 'leads' | 'saved'

/** In the app, everything here goes to the "my data" folder on this computer. In the web version it stays in the browser. */
export async function load<T>(kind: Kind, empty: T): Promise<T> {
  if (!inApp()) return await getKept<T>(kind).catch(() => undefined) ?? empty
  const { value, problem } = await ask('load', { kind })
  if (problem) throw new Error(problem)
  return value ?? empty
}
const waiting = new Map<Kind, Promise<unknown>>()
/** Saves one after another, so that an older state never lands on top of a newer one. */
export function save(kind: Kind, value: unknown): Promise<unknown> {
  const next = (waiting.get(kind) ?? Promise.resolve()).catch(() => {}).then(() => inApp() ? ask('save', { kind, value }) : keepValue(kind, value))
  waiting.set(kind, next)
  return next
}
export const loadSettings = async () => ({ ...NO_SETTINGS, ...await load<Partial<Settings>>('settings', {}) })
export const sendTo = (url: string, data: unknown): Promise<{ ok: boolean; problem: string }> => ask('webhook', { url, data })
export const newKey = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('')

export const knownOf = (list: Listing[]): Saved['known'] => list.map(l => [l.id, l.name, l.lat, l.lng])
/** Businesses that an earlier list did not have, by id, or by the same name close by. */
export function newOnes(list: Listing[], known: Saved['known']): Listing[] {
  const ids = new Set(known.map(k => k[0]))
  const names = new Map<string, Saved['known']>()
  for (const k of known) names.set(k[1].toLowerCase(), [...(names.get(k[1].toLowerCase()) ?? []), k])
  return list.filter(l => !ids.has(l.id) && !names.get(l.name.toLowerCase())?.some(k => distanceKm(k[2], k[3], l.lat, l.lng) < 0.3))
}
