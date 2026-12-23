import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import 'leaflet/dist/leaflet.css'
import { addressNow, onTool } from './address'
import { Automation } from './Automation'
import { DataProvider, useData } from './data'
import { Emails } from './Emails'
import { records } from './engine/export'
import { knownOf, sendTo } from './engine/local'
import type { Saved } from './engine/local'
import { readSentence } from './engine/plain'
import { areaFor, doRun, EMPTY, placesOf, termsOf } from './engine/run'
import { allRuns, saveRun } from './engine/store'
import { suggestions } from './engine/terms'
import { ask, canQuit, inApp } from './engine/websites'
import { Leads } from './Leads'
import { Results } from './Results'
import { Runs } from './Runs'
import { FILES } from './files'
import type { Area, Form, Listing, Run } from './types'
import { Check, Logo } from './ui'

const DrawMap = lazy(() => import('./MapView').then(m => ({ default: m.DrawMap })))
const PICKS = ['Restaurants', 'Cafes', 'Pubs', 'Gyms', 'Hotels', 'Salons', 'Dentists', 'Doctors', 'Pharmacies', 'Schools',
  'Real estate', 'Lawyers', 'Clothing stores', 'Supermarkets', 'Bakeries', 'Car repair']

type Page = 'search' | 'runs' | 'leads' | 'emails' | 'n8n'
export const App = () => <DataProvider><Shell /></DataProvider>

interface Wanted { categories: string[]; places: string[]; max: number; radiusKm: number | null; website: Form['website']; needPhone: boolean; needEmail: boolean; readWebsites: boolean; onlyNew: boolean }
const formFrom = (w: Wanted): Form => ({ ...EMPTY, typed: w.categories.join(', '), place: w.places.join('; '), radius: w.radiusKm ? String(w.radiusKm) : 'all', max: String(w.max),
  website: w.website, needPhone: w.needPhone, needEmail: w.needEmail, read: w.readWebsites, onlyNew: w.onlyNew })

function Shell() {
  const { leads: [leads], saved: [saved, setSaved], settings: [settings] } = useData()
  const [page, showPage] = useState<Page>(!inApp() && addressNow().name === 'runs' ? 'runs' : 'search')
  /** On the website each page has its own address, so Back works. The app has no addresses. */
  const setPage = (p: Page) => { showPage(p); if (!inApp() && addressNow().name !== p) location.hash = p }
  const [form, setForm] = useState<Form>(EMPTY)
  const [areas, setAreas] = useState<Area[]>([])
  const [areaAt, setAreaAt] = useState(0)
  const [drawing, setDrawing] = useState(false)
  const [run, setRun] = useState<Run | null>(null)
  const [progress, setProgress] = useState<{ text: string; part: number } | null>(null)
  const [error, setError] = useState('')
  const [sentence, setSentence] = useState('')
  const [read, setRead] = useState('')
  const [past, setPast] = useState<Run[]>([])
  const stop = useRef<AbortController | null>(null)
  const areasFor = useRef('')
  const found = useRef<{ id: string; all: Listing[] } | null>(null)
  const set = (change: Partial<Form>) => setForm(f => ({ ...f, ...change }))
  const drawn = areas.length === 1 && areas[0].drawn === true
  const now = useRef({ settings, busy: false })
  now.current.settings = settings

  const reload = () => allRuns().then(setPast).catch(() => {})
  useEffect(() => { reload() }, [])
  const keep = async (r: Run) => { try { await saveRun(r); await reload() } catch { /* private windows may refuse storage */ } }

  async function locate() {
    if (areasFor.current === form.place && areas.length) return { list: areas, at: areaAt }
    const list = await areaFor(form.place)
    areasFor.current = form.place
    setAreas(list)
    setAreaAt(0)
    return { list, at: 0 }
  }
  async function lookUp() {
    if (drawn || placesOf(form).length !== 1) return
    setError('')
    try { await locate() } catch (e) { setError(String((e as Error).message ?? e)) }
  }

  const pane = useRef<HTMLElement>(null)
  const showResults = () => requestAnimationFrame(() => { const el = pane.current; if (innerWidth > 900) scrollTo(0, 0); else el?.scrollIntoView() })

  /** Runs one search and shows it. Only one at a time. */
  async function go(f: Form, more: Parameters<typeof doRun>[2] = {}, extra: (r: Run) => void = () => {}) {
    const control = stop.current = new AbortController()
    now.current.busy = true
    setError('')
    setPage('search')
    setDrawing(false)
    showResults()
    setProgress({ text: 'Finding the place on the map', part: 0 })
    const out = await doRun(f, { signal: control.signal, onRun: r => { setRun(r); extra(r) }, onStep: (text, part) => setProgress({ text, part }) }, more)
    found.current = { id: out.run.id, all: out.all }
    setProgress(null)
    setRun(out.run)
    setError(out.error)
    now.current.busy = false
    if (out.run.listings.length || out.run.status === 'done') await keep(out.run)
    const { webhook, autoSend } = now.current.settings
    if (webhook && autoSend && out.run.status === 'done') {
      const sent = await sendTo(webhook, { event: 'search finished', title: out.run.title, mapRelease: out.run.release, count: out.run.listings.length, businesses: records(out.run) }).catch(e => ({ ok: false, problem: e.message as string }))
      if (!sent.ok) setError(sent.problem)
    }
    return out
  }

  async function start(e: FormEvent) {
    e.preventDefault()
    if (!termsOf(form).length) return setError('Pick a category or type one, such as dentists.')
    if (!drawn && !form.place.trim()) return setError('Type where to look, such as Indiranagar, Bengaluru, or draw an area.')
    if (drawn) return void go(form, { areas })
    if (placesOf(form).length > 1) return void go(form)
    try {
      setProgress({ text: 'Finding the place on the map', part: 0 })
      const { list, at } = await locate()
      await go(form, { areas: [list[at]] })
    } catch (e) { setProgress(null); setError(e instanceof TypeError ? 'The place search could not be reached. Check the internet connection.' : (e as Error).message) }
  }

  function fill(text = sentence) {
    const got = readSentence(text)
    if (!got) return setRead('Write it like “cafes in Pune without a website”: first what, then where.')
    const picked = PICKS.filter(p => got.typed!.split(', ').some(t => t.toLowerCase() === p.toLowerCase()))
    const typed = got.typed!.split(', ').filter(t => !PICKS.some(p => p.toLowerCase() === t.toLowerCase())).join(', ')
    setForm(f => ({ ...f, ...got, terms: picked, typed }))
    setAreas([])
    setRead('Filled in below. Check it, then press Find businesses.')
  }

  // Follows the website's address: Back and Forward, and a sentence that came with it.
  useEffect(() => {
    if (inApp()) return
    let last = ''
    const follow = () => {
      const at = addressNow()
      if (!onTool(at)) return void (last = '')
      showPage(at.name as Page)
      if (at.say && at.say !== last && !now.current.busy) { setSentence(at.say); fill(at.say) }
      last = at.say
    }
    follow()
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [])

  const saveSearch = () => {
    if (!run?.form || !run.areas) return
    const all = found.current?.id === run.id ? found.current.all : run.listings
    const one: Saved = { id: crypto.randomUUID(), title: run.title, form: run.form, areas: run.areas, release: run.release, checkedAt: run.startedAt, known: knownOf(all) }
    setSaved(list => [one, ...list])
  }
  const isSaved = !!run && saved.some(s => s.title === run.title && s.form.radius === run.form?.radius)

  /** Runs a saved search again and shows only what the earlier one did not have. */
  async function check(s: Saved) {
    const out = await go({ ...s.form, max: '5000', onlyNew: false }, { areas: s.areas, known: s.known, since: s.checkedAt })
    if (out.run.status === 'done') setSaved(list => list.map(o => o.id !== s.id ? o : { ...o, release: out.run.release, checkedAt: out.run.startedAt, known: [...o.known, ...knownOf(out.run.listings)] }))
    return out.run
  }

  // Searches asked for by n8n are done here, one at a time, whenever no other search is running.
  useEffect(() => {
    if (!inApp() || !settings.n8nOn) return
    const over = new AbortController()
    void (async () => {
      while (!over.signal.aborted) {
        if (now.current.busy) { await new Promise(r => setTimeout(r, 1500)); continue }
        const { job } = await ask('next', {}, over.signal).catch(async () => { await new Promise(r => setTimeout(r, 5000)); return {} })
        if (!job) continue
        while (now.current.busy) await new Promise(r => setTimeout(r, 1000))
        const tell = (status: string, message: string, businesses: unknown[]) => ask('job', { id: job.id, status, message, businesses }).catch(() => {})
        const beat = setInterval(() => tell('running', 'Searching', []), 30_000)
        const out = await go(formFrom(job.wanted))
        clearInterval(beat)
        await tell(out.run.status === 'done' ? 'done' : 'failed', out.error || (out.run.status === 'stopped' ? 'The search was stopped in the app.' : ''), records(out.run))
      }
    })()
    return () => over.abort()
  }, [settings.n8nOn])

  const due = leads.filter(l => l.followUp && l.followUp <= new Date().toLocaleDateString('en-CA') && !['won', 'lost'].includes(l.stage)).length
  const nav: [Page, string][] = [['search', 'Search'], ['runs', `Runs${past.length ? ` (${past.length})` : ''}`],
    ...(inApp() ? [['leads', `Leads${due ? ` (${due} due)` : ''}`], ['emails', 'Emails'], ['n8n', 'n8n']] as [Page, string][] : [])]

  return <div className="app">
    <header className="top">
      <a className="brand" href="./" onClick={e => { e.preventDefault(); if (inApp()) setPage('search'); else location.hash = '' }}><Logo /><span>Ultra Scraper</span></a>
      <nav>{nav.map(([p, name]) => <button key={p} aria-current={page === p} onClick={() => setPage(p)}>{name}</button>)}</nav>
      {inApp() ? <><span className="mode">On this computer only</span>
        {canQuit && <button className="button quiet" onClick={() => ask('quit', {}).then(() => { document.body.innerHTML = '<p class="closed">Ultra Scraper is closed. You can close this tab.</p>' })}>Quit</button>}</>
        : <a className="button quiet" href="#download">Get the app</a>}
    </header>

    {page === 'runs' && <Runs runs={past} reload={reload} open={r => { setRun(r); setPage('search'); setError('') }} check={check} busy={!!progress}
      again={r => { setForm({ ...EMPTY, ...r.form }); setAreas(r.areas ?? []); areasFor.current = r.form?.place ?? ''; setAreaAt(0); setPage('search') }} />}
    {page === 'leads' && <Leads />}
    {page === 'emails' && <Emails runs={past} />}
    {page === 'n8n' && <Automation />}
    <main className="work" hidden={page !== 'search'}>
      <form onSubmit={start} className="form">
        <h1>Find businesses</h1>
        <div className="field sentence"><label htmlFor="say">Say it in a sentence</label>
          <div className="row"><input id="say" value={sentence} onChange={e => { setSentence(e.target.value); setRead('') }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); fill() } }} placeholder="gyms in Jaipur without a website" />
            <button type="button" className="button quiet" disabled={!sentence.trim()} onClick={() => fill()}>Fill in</button></div>
          {read && <small role="status">{read}</small>}</div>
        <fieldset>
          <legend>What</legend>
          <div className="picks">{PICKS.map(p => {
            const on = form.terms.includes(p)
            return <button type="button" key={p} aria-pressed={on} onClick={() => set({ terms: on ? form.terms.filter(t => t !== p) : [...form.terms, p] })}>{p}</button>
          })}</div>
          <label className="field"><span>Or type your own, with commas between</span>
            <input list="types" value={form.typed} onChange={e => set({ typed: e.target.value })} placeholder="e.g. yoga studios, plumbers, jewellers" /></label>
          <datalist id="types">{suggestions.map(s => <option key={s} value={s} />)}</datalist>
        </fieldset>

        <fieldset>
          <legend>Where</legend>
          {drawn ? <p className="chosen"><b>The area you drew</b> <button type="button" className="link" onClick={() => setAreas([])}>Remove</button></p> : <>
            <label className="field"><span>Area, city, PIN code or map position. For several, put ; between.</span>
              <input value={form.place} onBlur={lookUp} onChange={e => { set({ place: e.target.value }); setAreas([]) }}
                placeholder="e.g. Indiranagar, Bengaluru" /></label>
            {placesOf(form).length > 1 && <small>{placesOf(form).length} places, one after another. The best match is used for each.</small>}
            {areas.length > 0 && <div className="areas" role="radiogroup" aria-label="Which place">
              {areas.map((a, i) => <label key={i}><input type="radio" name="area" checked={i === areaAt} onChange={() => setAreaAt(i)} /><span>{a.label}{a.radiusKm && <small>No boundary on the map, so within {a.radiusKm} km</small>}</span></label>)}
            </div>}
            <label className="field"><span>How far</span>
              <select value={form.radius} onChange={e => set({ radius: e.target.value })}>
                <option value="all">The whole place</option>
                {['1', '2', '5', '10', '20'].map(k => <option key={k} value={k}>Within {k} km of its centre</option>)}
                {!['all', '1', '2', '5', '10', '20'].includes(form.radius) && <option value={form.radius}>Within {form.radius} km of its centre</option>}
              </select></label></>}
          <button type="button" className="button quiet" onClick={() => { setDrawing(true); showResults() }}>{drawn ? 'Draw it again' : 'Draw an area on the map'}</button>
        </fieldset>

        <fieldset>
          <legend>Which ones</legend>
          <div className="pair">
            <label className="field"><span>Website</span>
              <select value={form.website} onChange={e => set({ website: e.target.value as Form['website'] })}>
                <option value="any">With or without</option><option value="with">Only with one</option><option value="without">Only without one</option>
              </select></label>
            <label className="field"><span>At most</span>
              <select value={form.max} onChange={e => set({ max: e.target.value })}>
                {[...new Set(['25', '50', '100', '250', '500', '1000', '5000', form.max])].map(n => <option key={n}>{n}</option>)}
              </select></label>
          </div>
          <Check on={form.needPhone} set={needPhone => set({ needPhone })}>Must have a phone number</Check>
          <Check on={form.needEmail} set={needEmail => set({ needEmail })}>Must have an email</Check>
          <Check on={form.read && inApp()} disabled={!inApp()} set={read => set({ read })}
            note={inApp() ? 'Finds and confirms contacts, and checks the website’s health and the email’s domain. Takes longer.' : 'Works in the app on your computer.'}>Read each business’s website</Check>
          <details>
            <summary>More options</summary>
            <label className="field"><span>Leave out names with these words</span><input value={form.without} onChange={e => set({ without: e.target.value })} placeholder="e.g. a chain’s name" /></label>
            <Check on={form.onlyNew} set={onlyNew => set({ onlyNew })} note="Skips everything that is in your past runs.">Only ones I have not found before</Check>
            <Check on={form.doubtful} set={doubtful => set({ doubtful })} note="More results, but many have closed or moved. They are marked.">Include doubtful entries</Check>
            <Check on={form.byName} set={byName => set({ byName })}>Also match the business’s name</Check>
            <Check on={form.closed} set={closed => set({ closed })}>Include closed businesses</Check>
            <Check on={form.large} set={large => set({ large })} note="Reads a state or a very large city piece by piece. This can take many minutes and hundreds of MB.">Large area</Check>
          </details>
        </fieldset>

        <div className="go">
          {error && <p className="error" role="alert">{error}</p>}
          {progress
            ? <button type="button" className="button stop" onClick={() => stop.current?.abort()}>Stop</button>
            : <button className="button main">Find businesses</button>}
        </div>
      </form>
      <section className="results" ref={pane} aria-live="off">
        {drawing ? <Suspense fallback={<p className="muted">Loading the map</p>}><DrawMap from={areas[areaAt]} close={() => setDrawing(false)} done={a => { setAreas([a]); setAreaAt(0); setDrawing(false) }} /></Suspense> : <>
          {progress && <div className="progress" role="status"><span>{progress.text}</span><progress value={progress.part} max={1} /></div>}
          {run && (run.listings.length || !progress) ? <Results key={run.id} run={run} busy={!!progress} onSaveSearch={saveSearch} isSaved={isSaved} /> : !progress && <Welcome />}
        </>}
      </section>
    </main>
  </div>
}

function Welcome() {
  return <div className="welcome">
    <Logo size={84} />
    <h2>Real businesses, with their contacts</h2>
    <p>Pick a category and a place, or say it in a sentence. You get names, addresses, phone numbers, emails, websites, social pages and a Google Maps link for each, ready to save as Excel, CSV, PDF, Word or JSON.</p>
    <p>The listings come from Overture Maps, a free public map of about 99 million places. When something isn’t published, its space stays empty.</p>
    {!inApp() && <><p>The free app for Windows, Mac and Linux does more: it reads each business’s own website to confirm its contacts and spot problems, and has a lead list, email drafts and n8n.</p>
      <div className="row">{FILES.map(f => <a key={f.url} className="button quiet" href={f.url}>{f.name}</a>)}</div>
      <p className="muted">Your computer asks before the first start, because the app carries no paid signature. <a href="#download">How to open it</a></p></>}
  </div>
}
