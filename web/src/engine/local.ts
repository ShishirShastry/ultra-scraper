import { ask } from './websites'

export interface Settings { n8nOn: boolean; n8nKey: string; webhook: string; autoSend: boolean }
export const NO_SETTINGS: Settings = { n8nOn: false, n8nKey: '', webhook: '', autoSend: false }

/** Reads and writes the app's "my data" folder on this computer. */
export async function load<T>(kind: 'companies' | 'campaigns' | 'never' | 'settings', empty: T): Promise<T> {
  const { value, problem } = await ask('load', { kind })
  if (problem) throw new Error(problem)
  return value ?? empty
}
export const save = (kind: 'companies' | 'campaigns' | 'never' | 'settings', value: unknown) => ask('save', { kind, value })
export const loadSettings = async () => ({ ...NO_SETTINGS, ...await load<Partial<Settings>>('settings', {}) })
export const sendTo = (url: string, data: unknown): Promise<{ ok: boolean; problem: string }> => ask('webhook', { url, data })
export const newKey = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('')
