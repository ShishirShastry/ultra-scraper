import { lazy, Suspense, useMemo, useState } from 'react'
import { addLeads, useData } from './data'
import { doubtful, doubts } from './engine/clean'
import { shortName, whatsappText } from './engine/emails'
import { COLUMN_NAMES, fileName, makeFile, records, unprintable } from './engine/export'
import type { Format } from './engine/export'
import { health, HEALTH, repeats, score, whatsapp, why } from './engine/insight'
import { sendTo } from './engine/local'
import { nearby } from './engine/rivals'
import { count } from './engine/run'
import { label } from './engine/terms'
import { confirmedOnly, emailConfirmed, inApp, pageWith, phoneConfirmed, takesMail, VERDICTS, verdict } from './engine/websites'
import type { Listing, Run } from './types'
import { bare, Check, download, Links, None, Sheet, when } from './ui'

const MapView = lazy(() => import('./MapView').then(m => ({ default: m.MapView })))
const FORMATS: [Format, string][] = [['xlsx', 'Excel'], ['csv', 'CSV'], ['pdf', 'PDF'], ['docx', 'Word'], ['json', 'JSON']]
const KEEP = 'hidden-columns'
const hiddenColumns = (): string[] => { try { return JSON.parse(localStorage.getItem(KEEP) ?? '[]') } catch { return [] } }

type Tab = 'table' | 'map' | 'rivals'
const TABS: [Tab, string][] = [['table', 'Table'], ['map', 'Map'], ['rivals', 'Competitors']]

export function Results({ run, busy, onSaveSearch, isSaved }: { run: Run; busy: boolean; onSaveSearch: () => void; isSaved: boolean }) {
  const { marks: [marks, setMarks], leads: [leads, setLeads], settings: [settings] } = useData()
  const [tab, setTab] = useState<Tab>('table')
  const [find, setFind] = useState('')
  const [site, setSite] = useState<'any' | 'with' | 'without' | 'problem'>('any')
  const [mail, setMail] = useState<'any' | 'with' | 'confirmed'>('any')
  const [term, setTerm] = useState('')
  const [order, setOrder] = useState<'near' | 'score' | 'name'>('near')
  const [sure, setSure] = useState(false)
  const [once, setOnce] = useState(false)
  const [shown, setShown] = useState(100)
  const [open, setOpen] = useState('')
  const [saving, setSaving] = useState('')
  const [note, setNote] = useState('')
  const [choosing, setChoosing] = useState(false)
  const [hidden, setHidden] = useState(hiddenColumns)
  const checked = run.listings.some(l => l.website_check)
  const kept = useMemo(() => run.listings.filter(l => marks[l.id]?.mark !== 'wrong'), [run, marks])
  const near = useMemo(() => nearby(kept), [kept])
  const terms = useMemo(() => [...new Set(kept.map(l => l.term))], [kept])
  const twice = useMemo(() => repeats(kept), [kept])
  const list = useMemo(() => {
    const q = find.trim().toLowerCase()
    const base = sure ? kept.flatMap(l => confirmedOnly(l) ?? []) : kept
    const out = base.filter(l => (site === 'any' || (site === 'problem' ? ['none', 'broken', 'weak'].includes(health(l).state) : !!l.website === (site === 'with'))) && (!term || l.term === term) &&
      (mail === 'any' || (mail === 'with' ? l.emails.length > 0 : emailConfirmed(l))) && !(once && twice.has(l.id)) &&
      (!q || [l.name, l.type, l.address, l.locality, l.postcode, ...l.phones, ...l.emails, l.website].join(' ').toLowerCase().includes(q)))
    if (order === 'name') out.sort((a, b) => a.name.localeCompare(b.name))
    if (order === 'score') { const s = new Map(out.map(l => [l.id, score(l).points])); out.sort((a, b) => s.get(b.id)! - s.get(a.id)!) }
    return out
  }, [kept, find, site, mail, term, order, sure, once, twice])
  const have = (f: (l: Listing) => unknown) => kept.filter(f).length
  const picked = kept.find(l => l.id === open)
  const isLead = useMemo(() => new Set(leads.map(l => l.id)), [leads])
  const wrongHere = run.listings.length - kept.length
  const part = { ...run, listings: list }

  async function save(format: Format) {
    setSaving(format)
    setNote('')
    try {
      download(await makeFile(part, format, hidden), fileName(run, format))
      const lost = format === 'pdf' ? unprintable(part) : 0
      if (lost) setNote(`${count(lost, 'name or address', 'names or addresses')} use letters this PDF can’t show. Excel and Word show them all.`)
    } catch (e) { setNote(`The file could not be made: ${(e as Error).message}`) }
    setSaving('')
  }
  async function send() {
    setSaving('n8n')
    const { ok, problem } = await sendTo(settings.webhook, { event: 'results', title: run.title, mapRelease: run.release, count: list.length, businesses: records(part) }).catch(e => ({ ok: false, problem: e.message as string }))
    setNote(ok ? `${count(list.length, 'business', 'businesses')} sent to n8n.` : problem)
    setSaving('')
  }
  const mark = (l: Listing, m: 'right' | 'wrong') => setMarks(all => {
    const { [l.id]: now, ...rest } = all
    return now?.mark === m ? rest : { ...rest, [l.id]: { mark: m, name: l.name, at: new Date().toISOString() } }
  })
  const add = (some: Listing[]) => setLeads(all => addLeads(all, some, l => why(l, near.get(l.id))))
  const toAdd = list.filter(l => !isLead.has(l.id))

  if (!run.listings.length) return <div className="welcome">
    <h2>{run.status !== 'done' ? 'This run did not finish' : run.newSince ? 'Nothing new since last time' : 'No businesses matched'}</h2>
    <p>{run.message || (run.newSince ? `The map data has no new businesses for this search since ${when(run.newSince)}.` : run.form?.onlyNew ? 'Everything found was already in your past runs.' : 'Try a wider area, another word for the category, or fewer conditions.')}</p>
  </div>

  return <>
    <div className="head">
      <div><h2>{run.title}</h2>
        <p className="muted">{when(run.startedAt)}{run.status === 'stopped' && ', stopped early'}{run.status === 'failed' && ', did not finish'}
          {run.form && run.areas && !busy && !run.newSince && <> <button className="link" disabled={isSaved} onClick={onSaveSearch}>{isSaved ? 'Search saved' : 'Save this search'}</button></>}</p>
        {run.newSince && <p>New to the map data since {when(run.newSince)}. Some may have been open for longer.</p>}</div>
      <div className="save" role="group" aria-label="Save results">
        <span>Save {list.length === run.listings.length ? 'all' : `these ${list.length}`} as</span>
        {FORMATS.map(([f, name]) => <button key={f} disabled={busy || !!saving || !list.length} onClick={() => save(f)}>{saving === f ? 'Making…' : name}</button>)}
        {settings.webhook && <button disabled={busy || !!saving || !list.length} onClick={send}>{saving === 'n8n' ? 'Sending…' : 'Send to n8n'}</button>}
        <button className="link" onClick={() => setChoosing(true)}>Columns</button>
      </div>
    </div>
    {note && <p className="note" role="status">{note}</p>}
    <dl className="facts">
      <div><dt>Businesses</dt><dd>{kept.length}</dd></div>
      <div><dt>With phone</dt><dd>{have(l => l.phones.length)}</dd></div>
      <div><dt>With email</dt><dd>{have(l => l.emails.length)}</dd></div>
      <div><dt>With website</dt><dd>{have(l => l.website)}</dd></div>
      {checked && <div><dt>Confirmed</dt><dd>{have(confirmedOnly)}</dd></div>}
      {checked && <div><dt>Website problems</dt><dd>{have(l => ['broken', 'weak'].includes(health(l).state))}</dd></div>}
    </dl>
    {!busy && run.form?.radius === 'all' && run.areas?.length === 1 && !run.areas[0].drawn && run.whole && kept.length < 15 && !run.newSince && !run.form.onlyNew &&
      <p className="note">Few results? The map’s own boundary for this place can be small. Set “How far” to 2 or 5 km and search again.</p>}
    <div className="tools">
      <div className="tabs" role="tablist">{TABS.map(([t, name]) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{name}</button>)}</div>
      <input type="search" aria-label="Filter results" placeholder="Filter by name, street, number" value={find} onChange={e => setFind(e.target.value)} />
      <select aria-label="Website" value={site} onChange={e => setSite(e.target.value as typeof site)}><option value="any">Any website</option><option value="with">With website</option><option value="without">Without website</option><option value="problem">No website, or one with problems</option></select>
      <select aria-label="Email" value={mail} onChange={e => setMail(e.target.value as typeof mail)}><option value="any">Any email</option><option value="with">With email</option>{checked && <option value="confirmed">Email on its website</option>}</select>
      {terms.length > 1 && <select aria-label="Category" value={term} onChange={e => setTerm(e.target.value)}><option value="">All categories</option>{terms.map(t => <option key={t}>{t}</option>)}</select>}
      <select aria-label="Order" value={order} onChange={e => setOrder(e.target.value as typeof order)}><option value="near">Nearest first</option><option value="score">Best leads first</option><option value="name">A to Z</option></select>
      {checked && <button className="toggle" aria-pressed={sure} onClick={() => setSure(!sure)} title="Shows only phones and emails that the business’s own website shows too">Confirmed only</button>}
      {twice.size > 0 && <button className="toggle" aria-pressed={once} onClick={() => setOnce(!once)} title="Leaves out entries that share a phone, email or website with one above">Hide {count(twice.size, 'repeat')}</button>}
      {inApp() && !busy && list.length > 0 && <button className="toggle" disabled={!toAdd.length} onClick={() => add(toAdd)}>{toAdd.length ? `Add ${toAdd.length === list.length ? 'all' : ''} ${toAdd.length} to leads` : 'All are leads'}</button>}
    </div>
    {wrongHere > 0 && <p className="muted small">{count(wrongHere, 'entry', 'entries')} you marked wrong {wrongHere === 1 ? 'is' : 'are'} hidden. You can bring them back under Runs.</p>}
    {tab !== 'table'
      ? <Suspense fallback={<p className="muted">Loading the map</p>}><MapView key={tab} listings={list} onPick={l => setOpen(l.id)} run={tab === 'rivals' ? run : undefined} /></Suspense>
      : <div className="scroll"><table>
        <thead><tr><th>Business</th><th>Phone</th><th>Email</th><th>Website and social</th><th>Map</th></tr></thead>
        <tbody>{list.slice(0, shown).map(l => { const h = health(l), s = score(l).points, m = marks[l.id]?.mark; return <tr key={l.id}>
          <td><button className="name" onClick={() => setOpen(l.id)}>{l.name}</button>{isLead.has(l.id) && <b className="tag">Lead</b>}
            <small>{label(l.type || l.term)}{l.closed && ', closed'}{doubtful(l) && <b className="doubt">Doubtful</b>}</small><small>{[l.address, l.locality].filter(Boolean).join(', ')}</small>
            <small className="why"><b className="points" title="Lead score, 0 to 100">{s}</b>{why(l, near.get(l.id))}</small></td>
          <td className="phones">{l.phones.length ? l.phones.slice(0, 2).map(p => <a key={p} href={'tel:' + p.replace(/\s/g, '')}>{p}</a>) : <None />}{l.phones.length > 0 && checked && <span className={'verdict' + (phoneConfirmed(l, l.phones[0]) ? ' confirmed' : '')}>{phoneConfirmed(l, l.phones[0]) ? 'On its website' : 'Not confirmed'}</span>}</td>
          <td>{l.emails.length ? l.emails.slice(0, 2).map(e => <a key={e} href={'mailto:' + e} className={takesMail(l, e) === 'no' ? 'dead' : ''}>{e}</a>) : <None />}{l.emails.length > 0 && <Mail l={l} />}</td>
          <td><Links l={l} />{l.website_check && <span className={'verdict ' + h.state}>{h.issues[0] ?? (h.state === 'good' ? 'Website looks fine' : VERDICTS[verdict(l)])}</span>}</td>
          <td><a href={l.mapsLink} target="_blank" rel="noreferrer">Google Maps</a><Marking m={m} set={v => mark(l, v)} name={l.name} /></td>
        </tr> })}</tbody>
      </table>
        {!list.length && <p className="muted pad">Nothing matches this filter.{sure && ' Few businesses print their phone and email on their website, or it could not be read.'}</p>}
        {list.length > shown && <button className="button quiet more" onClick={() => setShown(shown + 200)}>Show more ({list.length - shown} left)</button>}</div>}
    <p className="credit">Listings from <a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps</a>, release {run.release}. Area search by <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors.</p>
    {picked && <Details l={picked} near={near.get(picked.id) ?? 0} close={() => setOpen('')} mark={marks[picked.id]?.mark} setMark={v => mark(picked, v)} isLead={isLead.has(picked.id)} add={() => add([picked])} />}
    {choosing && <Sheet title="Columns" close={() => setChoosing(false)}>
      <p className="muted">For Excel and CSV files. PDF and Word have a fixed layout, and JSON always holds everything.</p>
      <div className="columns">{COLUMN_NAMES.map(c => <Check key={c} on={!hidden.includes(c)} set={on => { const next = on ? hidden.filter(h => h !== c) : [...hidden, c]; if (next.length < COLUMN_NAMES.length) { setHidden(next); localStorage.setItem(KEEP, JSON.stringify(next)) } }}>{c}</Check>)}</div>
    </Sheet>}
  </>
}

function Mail({ l }: { l: Listing }) {
  const e = l.emails[0]
  if (takesMail(l, e) === 'no') return <span className="verdict broken">Domain can’t receive mail</span>
  const page = pageWith(l, 'emails', e)
  return <span className={'verdict' + (page ? ' confirmed' : '')}>{page ? 'On its website' : 'Not confirmed'}</span>
}

function Marking({ m, set, name }: { m?: 'right' | 'wrong'; set: (m: 'right' | 'wrong') => void; name: string }) {
  return <span className="marking" role="group" aria-label={`Is ${name} right?`}>
    <button aria-pressed={m === 'right'} onClick={() => set('right')} title="It is there and open">Correct</button>
    <button aria-pressed={m === 'wrong'} onClick={() => set('wrong')} title="Closed, moved or not there. It won’t show up again.">Wrong</button>
  </span>
}

const SOURCES: Record<string, string> = { meta: 'Meta (Facebook pages)', Microsoft: 'Microsoft (Bing Maps)' }
export function Details({ l, near, close, mark, setMark, isLead, add }: { l: Listing; near: number; close: () => void; mark?: 'right' | 'wrong'; setMark?: (m: 'right' | 'wrong') => void; isLead: boolean; add: () => void }) {
  const c = l.website_check, h = health(l), s = score(l)
  const row = (name: string, value: React.ReactNode) => value ? <div><dt>{name}</dt><dd>{value}</dd></div> : null
  const phones = l.phones.map(p => { const page = pageWith(l, 'phones', p); return <p key={p}>{p}{page ? <small>On <a href={page} target="_blank" rel="noreferrer">its website</a></small> : phoneConfirmed(l, p) && <small>On its website</small>}</p> })
  const emails = l.emails.map(e => { const page = pageWith(l, 'emails', e), takes = takesMail(l, e); return <p key={e}>{e}
    {page ? <small>On <a href={page} target="_blank" rel="noreferrer">its website</a></small> : <small>Not confirmed. Check it before you write.</small>}
    {takes === 'yes' && <small>Its domain takes mail. That does not prove this mailbox exists.</small>}{takes === 'no' && <small className="bad">Its domain can’t receive mail.</small>}</p> })
  return <Sheet title={l.name} close={close}>
    <p className="lead-line"><b className="points big">{s.points}</b>{why(l, near)}</p>
    <div className="row">
      <WhatsApp l={l} />
      {inApp() && <button className="button quiet" disabled={isLead} onClick={add}>{isLead ? 'In your leads' : 'Add to leads'}</button>}
      {setMark && <Marking m={mark} set={setMark} name={l.name} />}
    </div>
    <dl>
      {row('Type', label(l.type))}
      {row('Phone', l.phones.length ? phones : <None />)}
      {row('Email', l.emails.length ? emails : <None />)}
      {row('Links', <Links l={l} />)}
      {row('Other links', l.otherLinks.length > 0 && l.otherLinks.map(u => <a key={u} href={u} target="_blank" rel="noreferrer">{bare(u)}</a>))}
      {row('Website health', <>{HEALTH[h.state]}{h.state !== 'none' && h.issues.map(i => <small key={i}>{i}</small>)}{c?.ok && <small>Checked {when(c.checkedAt)} from this computer: the first page took {c.seconds ?? '?'} s, {c.pages ?? '?'} pages read.</small>}</>)}
      {row('Website and listing', <>{VERDICTS[verdict(l)]}{c?.problem && <small>{c.problem}</small>}</>)}
      {row('Lead score', <>{s.points} of 100{s.reasons.map(([r, n]) => <small key={r}>{r}: {n}</small>)}</>)}
      {row('Competitors', `${near} similar within 500 m, in this search`)}
      {row('Address', [l.address, l.locality, l.region, l.postcode, l.country].filter(Boolean).join(', '))}
      {row('Position', <><span className="nums">{l.lat}, {l.lng}</span>{!l.address && <small>No street address was published, so this can be a few streets off.</small>} <a href={l.mapsLink} target="_blank" rel="noreferrer">Open in Google Maps</a></>)}
      {row('Listing from', `${SOURCES[l.source] ?? l.source}${l.sourceDate && `, updated ${l.sourceDate}`}`)}
      {row('Existence score', `${l.existence} of 1`)}
      {row('Doubtful because', doubts(l).join(', and '))}
    </dl>
  </Sheet>
}

/** Opens WhatsApp with a message already written. You read it there and press send yourself. */
export function WhatsApp({ l }: { l: Listing }) {
  const { companies: [companies] } = useData()
  const w = whatsapp(l)
  if (!w) return null
  return <a className="button whatsapp" target="_blank" rel="noreferrer" href={`https://wa.me/${w.number}?text=${encodeURIComponent(whatsappText(l, companies[0]))}`}
    title={w.sure ? 'The number their own website links to' : `A mobile number of ${shortName(l.name)}. It may not be on WhatsApp.`}>WhatsApp</a>
}
