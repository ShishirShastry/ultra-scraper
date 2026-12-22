import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { doubtful, doubts } from './engine/clean'
import { fileName, makeFile, unprintable } from './engine/export'
import type { Format } from './engine/export'
import { around, findAreas } from './engine/geo'
import { search } from './engine/search'
import { allRuns, deleteRun, saveRun } from './engine/store'
import { label, suggestions } from './engine/terms'
import { ask, canQuit, checkWebsites, emailConfirmed, pageWith, VERDICTS, verdict } from './engine/websites'
import type { Area, Listing, Run, SearchInput } from './types'

const MapView = lazy(() => import('./MapView').then(m => ({ default: m.MapView })))

const PICKS = ['Restaurants', 'Cafes', 'Pubs', 'Gyms', 'Hotels', 'Salons', 'Dentists', 'Doctors', 'Pharmacies', 'Schools',
  'Real estate', 'Lawyers', 'Clothing stores', 'Supermarkets', 'Bakeries', 'Car repair']
const FORMATS: [Format, string][] = [['xlsx', 'Excel'], ['csv', 'CSV'], ['pdf', 'PDF'], ['docx', 'Word'], ['json', 'JSON']]
const count = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`
const when = (s: string) => new Date(s).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

interface Form {
  terms: string[]; typed: string; place: string; radius: string; max: string; doubtful: boolean
  website: SearchInput['website']; needPhone: boolean; needEmail: boolean; byName: boolean; closed: boolean; read: boolean
}
const EMPTY: Form = {
  terms: [], typed: '', place: '', radius: 'all', max: '100', doubtful: false,
  website: 'any', needPhone: false, needEmail: false, byName: true, closed: false, read: true,
}
const splitTerms = (s: string) => s.split(/[,;\n]+/).map(t => t.trim()).filter(Boolean)

export function Logo({ size = 34 }: { size?: number }) {
  return <img src="icon.svg" width={size} height={size} alt="" />
}

export function App({ inApp }: { inApp: boolean }) {
  const [form, setForm] = useState<Form>(EMPTY)
  const [areas, setAreas] = useState<Area[]>([])
  const [areaAt, setAreaAt] = useState(0)
  const [run, setRun] = useState<Run | null>(null)
  const [progress, setProgress] = useState<{ text: string; part: number } | null>(null)
  const [error, setError] = useState('')
  const [past, setPast] = useState<Run[]>([])
  const [showPast, setShowPast] = useState(false)
  const stop = useRef<AbortController | null>(null)
  const areasFor = useRef('')
  const set = (change: Partial<Form>) => setForm(f => ({ ...f, ...change }))

  useEffect(() => { allRuns().then(setPast).catch(() => {}) }, [])
  const keep = async (r: Run) => {
    try { await saveRun(r); setPast(await allRuns()) } catch { /* private windows may refuse storage */ }
  }

  async function locate() {
    if (areasFor.current === form.place && areas.length) return { list: areas, at: areaAt }
    const list = await findAreas(form.place)
    if (!list.length) throw new Error(`No place called “${form.place}” was found. Add the city or state, or paste a map position.`)
    areasFor.current = form.place
    setAreas(list)
    setAreaAt(0)
    return { list, at: 0 }
  }

  async function lookUp() {
    if (!form.place.trim()) return
    setError('')
    try { await locate() } catch (e) { setError(String((e as Error).message ?? e)) }
  }

  async function start(e: FormEvent) {
    e.preventDefault()
    const terms = [...new Set([...form.terms, ...splitTerms(form.typed)])]
    if (!terms.length) return setError('Pick a category or type one, such as dentists.')
    if (!form.place.trim()) return setError('Type where to look, such as Indiranagar, Bengaluru.')
    setError('')
    setShowPast(false)
    const control = stop.current = new AbortController()
    let now: Run | null = null
    try {
      setProgress({ text: 'Finding the place on the map', part: 0 })
      const { list, at } = await locate()
      control.signal.throwIfAborted()
      const chosen = list[at]
      const area = form.radius === 'all' ? chosen : around(chosen.lat, chosen.lng, +form.radius, chosen.label)
      const startedAt = new Date().toISOString()
      now = {
        id: crypto.randomUUID(), title: `${terms.join(', ')} in ${chosen.label.split(',').slice(0, 2).join(',')}`,
        startedAt, finishedAt: '', status: 'running', message: '', release: '', listings: [],
      }
      setRun(now)
      setProgress({ text: 'Opening the map data', part: 0.02 })
      const found = await search({
        terms, area, max: +form.max, includeDoubtful: form.doubtful, includeNameMatches: form.byName,
        needPhone: form.needPhone, needEmail: form.needEmail && !(inApp && form.read), website: form.website, includeClosed: form.closed,
      }, p => setProgress({ text: `Reading map data, ${count(p.found, 'match', 'matches')} so far`, part: p.done / p.total }), control.signal)
      now = { ...now, ...found }
      setRun(now)
      if (inApp && form.read) {
        setProgress({ text: 'Reading the businesses’ own websites', part: 0 })
        await checkWebsites(found.listings, (l, done, total) => {
          now = { ...now!, listings: now!.listings.map(o => o.id === l.id ? l : o) }
          setRun(now)
          setProgress({ text: `Reading websites, ${done} of ${total}`, part: done / total })
        }, control.signal)
        if (form.needEmail) now = { ...now, listings: now.listings.filter(l => l.emails.length) }
      }
      now = { ...now, status: 'done', finishedAt: new Date().toISOString() }
    } catch (e) {
      const stopped = control.signal.aborted
      const message = stopped ? '' : e instanceof TypeError ? 'The connection was lost. Check the internet connection and run it again.' : String((e as Error).message ?? e)
      if (now) now = { ...now, status: stopped ? 'stopped' : 'failed', message, finishedAt: new Date().toISOString() }
      setError(message)
    }
    setProgress(null)
    if (now) { setRun(now); if (now.listings.length || now.status === 'done') await keep(now) }
  }

  return <div className="app">
    <header className="top">
      <a className="brand" href="./" onClick={e => { e.preventDefault(); setShowPast(false) }}><Logo /><span>Ultra Scraper</span></a>
      <nav>
        <button aria-current={!showPast} onClick={() => setShowPast(false)}>Search</button>
        <button aria-current={showPast} onClick={() => setShowPast(true)}>Past runs{past.length ? ` (${past.length})` : ''}</button>
      </nav>
      {inApp ? <><span className="mode">On this computer only</span>{canQuit && <button className="button quiet" onClick={() => ask('quit', {}).then(() => { document.body.innerHTML = '<p style="margin:20vh auto;text-align:center">Ultra Scraper is closed. You can close this tab.</p>' })}>Quit</button>}</> : <a className="button quiet" href="ultra-scraper.zip" download>Download the app</a>}
    </header>

    {showPast
      ? <Past runs={past} open={r => { setRun(r); setShowPast(false); setError('') }} remove={async id => { await deleteRun(id); setPast(await allRuns()) }} />
      : <main className="work">
        <form onSubmit={start} className="form">
          <h1>Find businesses</h1>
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
            <label className="field"><span>Area, city, PIN code or map position</span>
              <input value={form.place} onBlur={lookUp} onChange={e => { set({ place: e.target.value }); setAreas([]) }}
                placeholder="e.g. Indiranagar, Bengaluru" /></label>
            {areas.length > 0 && <div className="areas" role="radiogroup" aria-label="Which place">
              {areas.map((a, i) => <label key={i}><input type="radio" name="area" checked={i === areaAt} onChange={() => setAreaAt(i)} /><span>{a.label}{a.radiusKm && <small>No boundary on the map, so within {a.radiusKm} km</small>}</span></label>)}
            </div>}
            <label className="field"><span>How far</span>
              <select value={form.radius} onChange={e => set({ radius: e.target.value })}>
                <option value="all">The whole place</option>
                {['1', '2', '5', '10', '20'].map(k => <option key={k} value={k}>Within {k} km of its centre</option>)}
              </select></label>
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
                  {['25', '50', '100', '250', '500', '1000', '5000'].map(n => <option key={n}>{n}</option>)}
                </select></label>
            </div>
            <Check on={form.needPhone} set={needPhone => set({ needPhone })}>Must have a phone number</Check>
            <Check on={form.needEmail} set={needEmail => set({ needEmail })}>Must have an email</Check>
            <Check on={form.read && inApp} disabled={!inApp} set={read => set({ read })}
              note={inApp ? 'Finds more emails and social pages, and checks the phone. Takes longer.' : 'Works in the app on your computer.'}>Read each business’s website</Check>
            <details>
              <summary>More options</summary>
              <Check on={form.doubtful} set={doubtful => set({ doubtful })} note="More results, but many have closed or moved. They are marked.">Include doubtful entries</Check>
              <Check on={form.byName} set={byName => set({ byName })}>Also match the business’s name</Check>
              <Check on={form.closed} set={closed => set({ closed })}>Include closed businesses</Check>
            </details>
          </fieldset>

          <div className="go">
            {error && <p className="error" role="alert">{error}</p>}
            {progress
              ? <button type="button" className="button stop" onClick={() => stop.current?.abort()}>Stop</button>
              : <button className="button main">Find businesses</button>}
          </div>
        </form>
        <section className="results" aria-live="off">
          {progress && <div className="progress" role="status"><span>{progress.text}</span><progress value={progress.part} max={1} /></div>}
          {run && (run.listings.length || !progress) ? <Results key={run.id} run={run} inApp={inApp} busy={!!progress} /> : !progress && <Welcome inApp={inApp} />}
        </section>
      </main>}
  </div>
}

function Check({ on, set, children, note, disabled }: { on: boolean; set: (v: boolean) => void; children: string; note?: string; disabled?: boolean }) {
  return <label className="check"><input type="checkbox" checked={on} disabled={disabled} onChange={e => set(e.target.checked)} /><span>{children}{note && <small>{note}</small>}</span></label>
}

function Welcome({ inApp }: { inApp: boolean }) {
  return <div className="welcome">
    <Logo size={84} />
    <h2>Real businesses, with their contacts</h2>
    <p>Pick a category and a place. You get names, addresses, phone numbers, emails, websites, social pages and a Google Maps link for each, ready to save as Excel, CSV, PDF, Word or JSON.</p>
    <p>The listings come from Overture Maps, a free public map of about 99 million places. When something isn’t published, its space stays empty.</p>
    {!inApp && <p>The app for your computer does the same and also reads each business’s own website, which finds more emails and Instagram and LinkedIn pages. <a href="ultra-scraper.zip" download>Download the app</a></p>}
  </div>
}

type Tab = 'table' | 'map'
function Results({ run, inApp, busy }: { run: Run; inApp: boolean; busy: boolean }) {
  const [tab, setTab] = useState<Tab>('table')
  const [find, setFind] = useState('')
  const [site, setSite] = useState<'any' | 'with' | 'without'>('any')
  const [mail, setMail] = useState<'any' | 'with' | 'confirmed'>('any')
  const [term, setTerm] = useState('')
  const [shown, setShown] = useState(100)
  const [open, setOpen] = useState('')
  const [saving, setSaving] = useState<Format | ''>('')
  const [note, setNote] = useState('')
  const terms = useMemo(() => [...new Set(run.listings.map(l => l.term))], [run])
  const list = useMemo(() => {
    const q = find.trim().toLowerCase()
    return run.listings.filter(l => (site === 'any' || !!l.website === (site === 'with')) && (!term || l.term === term) &&
      (mail === 'any' || (mail === 'with' ? l.emails.length > 0 : emailConfirmed(l))) &&
      (!q || [l.name, l.type, l.address, l.locality, l.postcode, ...l.phones, ...l.emails, l.website].join(' ').toLowerCase().includes(q)))
  }, [run, find, site, mail, term])
  const have = (f: (l: Listing) => unknown) => run.listings.filter(f).length
  const picked = run.listings.find(l => l.id === open)

  async function save(format: Format) {
    setSaving(format)
    setNote('')
    try {
      const part = { ...run, listings: list }
      const url = URL.createObjectURL(await makeFile(part, format))
      const a = Object.assign(document.createElement('a'), { href: url, download: fileName(run, format) })
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
      const lost = format === 'pdf' ? unprintable(part) : 0
      if (lost) setNote(`${count(lost, 'name or address', 'names or addresses')} use letters this PDF can’t show. Excel and Word show them all.`)
    } catch (e) { setNote(`The file could not be made: ${(e as Error).message}`) }
    setSaving('')
  }

  if (!run.listings.length) return <div className="welcome">
    <h2>{run.status === 'done' ? 'No businesses matched' : 'This run did not finish'}</h2>
    <p>{run.message || 'Try a wider area, another word for the category, or fewer conditions.'}</p>
  </div>

  return <>
    <div className="head">
      <div><h2>{run.title}</h2>
        <p className="muted">{when(run.startedAt)}{run.status === 'stopped' && ', stopped early'}{run.status === 'failed' && ', did not finish'}</p></div>
      <div className="save" role="group" aria-label="Save results">
        <span>Save {list.length === run.listings.length ? 'all' : `these ${list.length}`} as</span>
        {FORMATS.map(([f, name]) => <button key={f} disabled={busy || !!saving || !list.length} onClick={() => save(f)}>{saving === f ? 'Making…' : name}</button>)}
      </div>
    </div>
    {note && <p className="note" role="status">{note}</p>}
    <dl className="facts">
      <div><dt>Businesses</dt><dd>{run.listings.length}</dd></div>
      <div><dt>With phone</dt><dd>{have(l => l.phones.length)}</dd></div>
      <div><dt>With email</dt><dd>{have(l => l.emails.length)}</dd></div>
      <div><dt>With website</dt><dd>{have(l => l.website)}</dd></div>
      {run.listings.some(l => l.website_check) && <div><dt>Confirmed</dt><dd>{have(l => verdict(l) === 'confirmed')}</dd></div>}
    </dl>
    <div className="tools">
      <div className="tabs" role="tablist">{(['table', 'map'] as Tab[]).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t === 'table' ? 'Table' : 'Map'}</button>)}</div>
      <input type="search" aria-label="Filter results" placeholder="Filter by name, street, number" value={find} onChange={e => setFind(e.target.value)} />
      <select aria-label="Website" value={site} onChange={e => setSite(e.target.value as typeof site)}><option value="any">Any website</option><option value="with">With website</option><option value="without">Without website</option></select>
      <select aria-label="Email" value={mail} onChange={e => setMail(e.target.value as typeof mail)}><option value="any">Any email</option><option value="with">With email</option>{inApp && <option value="confirmed">Email on its website</option>}</select>
      {terms.length > 1 && <select aria-label="Category" value={term} onChange={e => setTerm(e.target.value)}><option value="">All categories</option>{terms.map(t => <option key={t}>{t}</option>)}</select>}
    </div>
    {tab === 'map'
      ? <Suspense fallback={<p className="muted">Loading the map</p>}><MapView listings={list} onPick={l => setOpen(l.id)} /></Suspense>
      : <div className="scroll"><table>
        <thead><tr><th>Business</th><th>Phone</th><th>Email</th><th>Website and social</th><th>Map</th></tr></thead>
        <tbody>{list.slice(0, shown).map(l => <tr key={l.id}>
          <td><button className="name" onClick={() => setOpen(l.id)}>{l.name}</button><small>{label(l.type || l.term)}{l.closed && ', closed'}{doubtful(l) && <b className="doubt">Doubtful</b>}</small><small>{[l.address, l.locality].filter(Boolean).join(', ')}</small></td>
          <td className="phones">{l.phones.length ? l.phones.slice(0, 2).map(p => <a key={p} href={'tel:' + p.replace(/\s/g, '')}>{p}</a>) : <None />}</td>
          <td>{l.emails.length ? l.emails.slice(0, 2).map(e => <a key={e} href={'mailto:' + e}>{e}</a>) : <None />}{l.emails.length > 0 && <span className={'verdict' + (emailConfirmed(l) ? ' confirmed' : '')}>{emailConfirmed(l) ? 'On its website' : 'Not confirmed'}</span>}</td>
          <td><Links l={l} />{inApp && l.website_check && <span className={'verdict ' + verdict(l)}>{VERDICTS[verdict(l)]}</span>}</td>
          <td><a href={l.mapsLink} target="_blank" rel="noreferrer">Google Maps</a></td>
        </tr>)}</tbody>
      </table>
        {!list.length && <p className="muted pad">Nothing matches this filter.</p>}
        {list.length > shown && <button className="button quiet more" onClick={() => setShown(shown + 200)}>Show more ({list.length - shown} left)</button>}</div>}
    <p className="credit">Listings from <a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps</a>, release {run.release}. Area search by <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors.</p>
    {picked && <Details l={picked} close={() => setOpen('')} />}
  </>
}

const SOURCES: Record<string, string> = { meta: 'Meta (Facebook pages)', Microsoft: 'Microsoft (Bing Maps)' }
const None = () => <span className="none">Not found</span>
const bare = (url: string) => new URL(url).hostname.replace(/^www\./, '')
const linksOf = (l: Listing): [string, string][] => ([[l.website && bare(l.website), l.website], ['Instagram', l.instagram], ['Facebook', l.facebook], ['LinkedIn', l.linkedin]] as [string, string][]).filter(x => x[1])
function Links({ l }: { l: Listing }) {
  const links = linksOf(l)
  return links.length ? <>{links.map(([n, u]) => <a key={u} href={u} target="_blank" rel="noreferrer">{n}</a>)}</> : <None />
}

function Details({ l, close }: { l: Listing; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.showModal() }, [])
  const c = l.website_check
  const row = (name: string, value: React.ReactNode) => value ? <div><dt>{name}</dt><dd>{value}</dd></div> : null
  const contact = (kind: 'emails' | 'phones') => l[kind].map(v => {
    const page = pageWith(l, kind, v)
    return <p key={v}>{v}{page && <small>On <a href={page} target="_blank" rel="noreferrer">its website</a></small>}{!page && kind === 'emails' && <small>Not confirmed. Check it before you write.</small>}</p>
  })
  return <dialog ref={box} onClose={close} onClick={e => { if (e.target === box.current) box.current?.close() }} aria-label={l.name}>
    <div className="sheet">
      <header><h2>{l.name}</h2><button className="button quiet" onClick={() => box.current?.close()}>Close</button></header>
      <dl>
        {row('Type', label(l.type))}
        {row('Phone', l.phones.length ? contact('phones') : <None />)}
        {row('Email', l.emails.length ? contact('emails') : <None />)}
        {row('Links', <Links l={l} />)}
        {row('Other links', l.otherLinks.length > 0 && l.otherLinks.map(u => <a key={u} href={u} target="_blank" rel="noreferrer">{bare(u)}</a>))}
        {row('Address', [l.address, l.locality, l.region, l.postcode, l.country].filter(Boolean).join(', '))}
        {row('Position', <><span className="nums">{l.lat}, {l.lng}</span>{!l.address && <small>No street address was published, so this can be a few streets off.</small>} <a href={l.mapsLink} target="_blank" rel="noreferrer">Open in Google Maps</a></>)}
        {row('Website check', <>{VERDICTS[verdict(l)]}{c?.problem && <small>{c.problem}</small>}</>)}
        {row('Listing from', `${SOURCES[l.source] ?? l.source}${l.sourceDate && `, updated ${l.sourceDate}`}`)}
        {row('Existence score', `${l.existence} of 1`)}
        {row('Doubtful because', doubts(l).join(', and '))}
      </dl>
    </div>
  </dialog>
}

function Past({ runs, open, remove }: { runs: Run[]; open: (r: Run) => void; remove: (id: string) => void }) {
  return <main className="past">
    <h1>Past runs</h1>
    <p className="muted">Kept in this browser, on this device.</p>
    {runs.length === 0 && <p>Nothing here yet. Your searches will appear in this list.</p>}
    <ul>{runs.map(r => <li key={r.id}>
      <button className="name" onClick={() => open(r)}>{r.title}</button>
      <span className="muted">{when(r.startedAt)}, {count(r.listings.length, 'business', 'businesses')}{r.status !== 'done' && `, ${r.status}`}</span>
      <button className="button quiet" onClick={() => remove(r.id)} aria-label={`Delete ${r.title}`}>Delete</button>
    </li>)}</ul>
  </main>
}
