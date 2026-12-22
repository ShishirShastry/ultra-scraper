import type { Area, Form, Listing, Run } from '../types'
import { around, findAreas } from './geo'
import { load, newOnes } from './local'
import type { Marks, Saved } from './local'
import { search } from './search'
import { allRuns } from './store'
import { checkMail, checkWebsites, inApp } from './websites'

export const EMPTY: Form = {
  terms: [], typed: '', place: '', radius: 'all', max: '100', doubtful: false, website: 'any', needPhone: false, needEmail: false,
  byName: true, closed: false, read: true, without: '', onlyNew: false, large: false,
}
export const split = (s: string) => s.split(/[,;\n]+/).map(t => t.trim()).filter(Boolean)
export const termsOf = (f: Form) => [...new Set([...f.terms, ...split(f.typed)])]
export const placesOf = (f: Form) => f.place.split(/[;\n]+/).map(t => t.trim()).filter(Boolean)
export const count = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`

export async function areaFor(place: string): Promise<Area[]> {
  const list = await findAreas(place)
  if (!list.length) throw new Error(`No place called “${place}” was found. Add the city or state, or paste a map position.`)
  return list
}

interface Watch { onRun: (r: Run) => void; onStep: (text: string, part: number) => void; signal: AbortSignal }
interface More { areas?: Area[]; known?: Saved['known']; since?: string }

/** Does one whole search: finds the area, reads the map data, then the businesses' own websites. Always gives a run back. */
export async function doRun(form: Form, { onRun, onStep, signal }: Watch, more: More = {}): Promise<{ run: Run; error: string; all: Listing[] }> {
  const terms = termsOf(form)
  let run: Run = { id: crypto.randomUUID(), title: terms.join(', '), startedAt: new Date().toISOString(), finishedAt: '', status: 'running', message: '', release: '', listings: [], form }
  let error = '', all: Listing[] = []
  const show = (change: Partial<Run>) => { run = { ...run, ...change }; onRun(run) }
  try {
    onStep('Finding the place on the map', 0)
    const areas = more.areas ?? []
    if (!more.areas) for (const p of placesOf(form)) { signal.throwIfAborted(); areas.push((await areaFor(p))[0]) }
    const names = areas.map(a => a.label.split(',').slice(0, areas.length > 1 ? 1 : 2).join(','))
    show({ areas, title: `${terms.join(', ')} in ${names.slice(0, 3).join(' and ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}` })
    const marks = await load<Marks>('marks', {})
    const wrong = new Set(Object.keys(marks).filter(id => marks[id].mark === 'wrong'))
    const before = form.onlyNew && !more.known ? new Set((await allRuns().catch(() => [])).flatMap(r => r.listings.map(l => l.id))) : null
    let left = +form.max
    const squares: NonNullable<Run['squares']> = {}
    let whole = true
    for (const [i, a] of areas.entries()) {
      if (left <= 0) { whole = false; break }
      const area = form.radius === 'all' || a.drawn ? a : around(a.lat, a.lng, +form.radius, a.label)
      const which = areas.length > 1 ? `, place ${i + 1} of ${areas.length}` : ''
      onStep('Opening the map data' + which, (i + 0.02) / areas.length)
      const got = await search({
        terms, area, max: before || more.known ? 5000 : left, includeDoubtful: form.doubtful, includeNameMatches: form.byName, needPhone: form.needPhone,
        needEmail: form.needEmail && !(inApp() && form.read), website: form.website, includeClosed: form.closed, without: split(form.without), wrong, large: form.large,
      }, p => onStep(`Reading map data${which}, ${count(all.length + p.found, 'match', 'matches')} so far`, (i + p.done / Math.max(1, p.total)) / areas.length), signal)
      const have = new Set(all.map(l => l.id))
      const fresh = got.listings.filter(l => !have.has(l.id))
      all = [...all, ...fresh]
      left -= fresh.length
      whole &&= got.whole
      for (const [k, v] of Object.entries(got.squares)) { const o = squares[k]; squares[k] = o ? [Math.max(o[0], v[0]), Math.max(o[1], v[1])] : v }
      const list = more.known ? newOnes(all, more.known) : before ? all.filter(l => !before.has(l.id)) : all
      show({ listings: list.slice(0, +form.max), release: got.release, squares, whole, newSince: more.since })
    }
    if (inApp() && form.read) {
      onStep('Reading the businesses’ own websites', 0)
      await checkWebsites(run.listings, (l, done, total) => {
        show({ listings: run.listings.map(o => o.id === l.id ? l : o) })
        onStep(`Reading websites, ${done} of ${total}`, done / total)
      }, signal)
      onStep('Checking which email addresses can receive mail', 1)
      show({ listings: await checkMail(run.listings, signal) })
      if (form.needEmail) show({ listings: run.listings.filter(l => l.emails.length) })
    }
    show({ status: 'done', finishedAt: new Date().toISOString() })
  } catch (e) {
    const stopped = signal.aborted
    error = stopped ? '' : e instanceof TypeError ? 'The connection was lost. Check the internet connection and run it again.' : String((e as Error).message ?? e)
    show({ status: stopped ? 'stopped' : 'failed', message: error, finishedAt: new Date().toISOString() })
  }
  return { run, error, all }
}
