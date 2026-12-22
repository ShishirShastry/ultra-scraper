import { useMemo, useState } from 'react'
import { useData } from './data'
import { choose, messageFor, missing, NEW_COMPANY, plan } from './engine/emails'
import type { Campaign, Company, Person, State } from './engine/emails'
import { count } from './engine/run'
import type { Run } from './types'
import { Check, dayOf, download, Sheet, when } from './ui'

const FIELDS: [keyof typeof NEW_COMPANY, string, string, boolean?][] = [
  ['name', 'Company name', ''], ['intro', 'What it is, in one line', 'a small studio that builds websites for shops', true],
  ['forSite', 'What you offer a business without a website', 'We build fast, simple websites, from the first sketch to going live', true],
  ['forSocial', 'What you offer one without Instagram', 'We run social pages, from the plan to the photos', true],
  ['forBetter', 'What you offer one that has both', 'We turn visitors into bookings with small, clever improvements', true],
  ['sender', 'Your name', ''], ['role', 'Your role', 'optional'], ['email', 'Reply email', ''], ['phone', 'Phone', 'optional'], ['website', 'Website', 'optional'], ['address', 'Postal address', 'Many countries’ rules ask for one', true],
]
const STATES: Record<State, string> = { draft: 'To check', ready: 'Approved', replied: 'Replied', stopped: 'Never write again' }

export function Emails({ runs }: { runs: Run[] }) {
  const { companies: [companies, setCompanies], campaigns: [campaigns, setCampaigns], never: [never, setNever] } = useData()
  const [open, setOpen] = useState('')
  const [editing, setEditing] = useState<Company | null>(null)
  const [making, setMaking] = useState(false)
  const [block, setBlock] = useState('')
  const campaign = campaigns.find(c => c.id === open)
  if (campaign) return <One c={campaign} back={() => setOpen('')} />
  return <main className="past">
    <h1>Email campaigns</h1>
    <p className="banner">Drafts only. Ultra Scraper has no mailbox connected, so nothing here is sent to anyone.</p>
    <section><div className="head"><h2>Your companies</h2><button className="button quiet" onClick={() => setEditing({ id: crypto.randomUUID(), ...NEW_COMPANY })}>Add a company</button></div>
      <p className="muted">Who the emails come from. The first one is used unless you pick another.</p>
      {!companies.length && <p>Add your company to start.</p>}
      <ul>{companies.map((c, i) => { const gaps = missing(c); return <li key={c.id}>
        <b>{c.name || 'Unnamed'}</b><span className="muted">{gaps.length ? `Still needs ${gaps.join(', ')}` : 'Complete'}{i === 0 && <b className="tag">Default</b>}</span>
        <span className="row"><button className="button quiet" onClick={() => setEditing(c)}>Edit</button>{i > 0 && <button className="button quiet" onClick={() => setCompanies(l => [c, ...l.filter(o => o.id !== c.id)])}>Make default</button>}</span></li> })}</ul></section>
    <section><div className="head"><h2>Campaigns</h2><button className="button main" disabled={!companies.length} onClick={() => setMaking(true)}>New campaign</button></div>
      {!campaigns.length && <p className="muted">None yet.</p>}
      <ul>{campaigns.map(c => <li key={c.id}><button className="name" onClick={() => setOpen(c.id)}>{c.name}</button>
        <span className="muted">{count(c.people.length, 'person', 'people')}, {c.people.filter(p => p.state === 'ready').length} approved, made {when(c.createdAt)}</span>
        <button className="button quiet" onClick={() => setCampaigns(l => l.filter(o => o.id !== c.id))} aria-label={`Delete ${c.name}`}>Delete</button></li>)}</ul></section>
    <section><h2>Never write to</h2>
      <p className="muted">Addresses, or whole domains such as shop.example, that are left out of every campaign.</p>
      <form className="row" onSubmit={e => { e.preventDefault(); const v = block.trim().toLowerCase().replace(/^@/, ''); if (v) setNever(l => l.includes(v) ? l : [...l, v]); setBlock('') }}>
        <input aria-label="Address or domain" value={block} onChange={e => setBlock(e.target.value)} /><button className="button quiet">Add</button></form>
      <ul>{never.map(n => <li key={n}><span>{n}</span><span /><button className="button quiet" onClick={() => setNever(l => l.filter(o => o !== n))} aria-label={`Allow ${n}`}>Remove</button></li>)}</ul></section>
    {editing && <Sheet title={editing.name || 'New company'} close={() => setEditing(null)}><CompanyForm c={editing} save={c => { setCompanies(l => l.some(o => o.id === c.id) ? l.map(o => o.id === c.id ? c : o) : [...l, c]); setEditing(null) }} /></Sheet>}
    {making && <Sheet title="New campaign" close={() => setMaking(false)}><Make runs={runs} done={c => { setCampaigns(l => [c, ...l]); setMaking(false); setOpen(c.id) }} /></Sheet>}
  </main>
}

function CompanyForm({ c, save }: { c: Company; save: (c: Company) => void }) {
  const [v, setV] = useState(c)
  return <form className="stack" onSubmit={e => { e.preventDefault(); save(v) }}>
    <p className="muted">Kept only on this computer. Write the offers as full sentences: they go into the emails as they are.</p>
    {FIELDS.map(([k, name, hint, long]) => <label className="field" key={k}><span>{name}</span>{long
      ? <textarea rows={2} value={v[k]} placeholder={hint} onChange={e => setV({ ...v, [k]: e.target.value })} />
      : <input value={v[k]} placeholder={hint} onChange={e => setV({ ...v, [k]: e.target.value })} />}</label>)}
    <button className="button main">Save</button>
  </form>
}

function Make({ runs, done }: { runs: Run[]; done: (c: Campaign) => void }) {
  const { companies: [companies], leads: [leads], campaigns: [campaigns], never: [never], marks: [marks] } = useData()
  const usable = runs.filter(r => r.listings.some(l => l.emails.length))
  const [from, setFrom] = useState(leads.some(l => l.listing.emails.length) ? 'leads' : usable[0]?.id ?? '')
  const [companyId, setCompany] = useState(companies[0]?.id ?? '')
  const [confirmedOnly, setConfirmed] = useState(true)
  const [need, setNeed] = useState(false)
  const picked = useMemo(() => {
    const all = from === 'leads' ? leads.filter(l => l.stage === 'new').map(l => l.listing) : runs.find(r => r.id === from)?.listings ?? []
    const list = all.filter(l => marks[l.id]?.mark !== 'wrong' && !l.closed && (!need || !l.website))
    return choose(list, { confirmedOnly, never, already: campaigns.flatMap(c => c.people.map(p => p.email)) })
  }, [from, confirmedOnly, need, leads, runs, marks, never, campaigns])
  const { people, left } = picked
  const name = from === 'leads' ? 'My leads' : runs.find(r => r.id === from)?.title ?? ''
  const why = ([[left.noEmail, 'have no email'], [left.unconfirmed, 'have only an unconfirmed email'], [left.cannot, 'have an email that can’t receive mail'], [left.repeat, 'share an address or are in another campaign'], [left.never, 'are on your never-write list']] as [number, string][]).filter(w => w[0])
  return <div className="stack">
    <label className="field"><span>Who to write to</span><select value={from} onChange={e => setFrom(e.target.value)}>
      {leads.length > 0 && <option value="leads">My new leads</option>}{usable.map(r => <option key={r.id} value={r.id}>{r.title}, {when(r.startedAt)}</option>)}</select></label>
    <label className="field"><span>From</span><select value={companyId} onChange={e => setCompany(e.target.value)}>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <Check on={confirmedOnly} set={setConfirmed} note="Emails from the open data are often wrong. Wrong ones bounce and harm your mailbox.">Only emails found on the business’s own website</Check>
    <Check on={need} set={setNeed}>Only businesses without a website</Check>
    <p><b>{count(people.length, 'person', 'people')}</b> to write to.{why.length > 0 && <small>Left out: {why.map(([n, t]) => `${n} ${t}`).join(', ')}.</small>}</p>
    <button className="button main" disabled={!people.length || !companyId} onClick={() => {
      const d = new Date(); d.setDate(d.getDate() + 1)
      done({ id: crypto.randomUUID(), name, companyId, createdAt: new Date().toISOString(), people, perDay: 150, gentle: true, followUps: 1, start: dayOf(d), saturdays: false })
    }}>Write the drafts</button>
  </div>
}

function One({ c, back }: { c: Campaign; back: () => void }) {
  const { companies: [companies], campaigns: [, setCampaigns], never: [, setNever], leads: [, setLeads] } = useData()
  const [at, setAt] = useState(0)
  const [step, setStep] = useState(0)
  const company = companies.find(o => o.id === c.companyId)
  const gaps = missing(company)
  const change = (f: (c: Campaign) => Campaign) => setCampaigns(all => all.map(o => o.id === c.id ? f(o) : o))
  const setPerson = (i: number, f: (p: Person) => Person) => change(o => ({ ...o, people: o.people.map((p, k) => k === i ? f(p) : p) }))
  const slots = useMemo(() => plan(c), [c])
  const days = useMemo(() => { const m = new Map<string, number>(); for (const s of slots) m.set(dayOf(s.at), (m.get(dayOf(s.at)) ?? 0) + 1); return [...m] }, [slots])
  const p = c.people[at]
  if (!p || !company) return <main className="past"><button className="link" onClick={back}>All campaigns</button><p>This campaign’s company was removed.</p></main>
  const m = messageFor(p, company, step, at)
  const edit = (part: Partial<typeof m>) => setPerson(at, o => ({ ...o, edited: { ...o.edited, [step]: { ...m, ...part } } }))
  const mark = (state: State) => {
    setPerson(at, o => ({ ...o, state }))
    if (state === 'stopped') setNever(l => l.includes(p.email) ? l : [...l, p.email])
    if (state === 'replied') setLeads(l => l.map(o => o.id === p.id ? { ...o, stage: 'replied', changedAt: new Date().toISOString() } : o))
    if (state === 'ready' && at < c.people.length - 1) { setAt(at + 1); setStep(0) }
  }
  const save = () => {
    const cell = (s: string) => `"${(/^[=+@\-]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"`
    const rows = slots.map(s => { const q = c.people[s.person], w = messageFor(q, company, s.step, s.person); return [`${dayOf(s.at)} ${s.at.toTimeString().slice(0, 5)}`, q.listing.name, q.email, s.step ? `Follow-up ${s.step}` : 'First email', w.subject, w.body].map(cell).join(',') })
    download(new Blob(['\ufeff' + ['When,Business,Email,Which,Subject,Text', ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }), `${c.name.replace(/[\\/:*?"<>|]+/g, ' ')} drafts.csv`)
  }
  return <main className="past wide">
    <button className="link" onClick={back}>All campaigns</button>
    <div className="head"><h1>{c.name}</h1><button className="button quiet" disabled={!slots.length || gaps.length > 0} onClick={save}>Save approved drafts as CSV</button></div>
    <p className="banner">Drafts only. Nothing is sent. The schedule shows when each approved email would go out.</p>
    {gaps.length > 0 && <p className="banner bad">{company.name || 'Your company'} still needs {gaps.join(', ')}. Add it under “Your companies”.</p>}
    <div className="mailing">
      <ol className="people">{c.people.map((o, i) => <li key={o.id}><button aria-current={i === at} onClick={() => { setAt(i); setStep(0) }}><b>{o.listing.name}</b><small>{STATES[o.state]}{!o.confirmed && ', email not confirmed'}</small></button></li>)}</ol>
      <section className="card letter">
        <div className="tabs" role="tablist">{['First email', 'Follow-up 1', 'Follow-up 2'].slice(0, c.followUps + 1).map((n, i) => <button key={n} role="tab" aria-selected={step === i} onClick={() => setStep(i)}>{n}</button>)}</div>
        <p className="muted">To {p.email}{p.confirmed ? ', found on its website' : ', not confirmed'}</p>
        <label className="field"><span>Subject</span><input value={m.subject} onChange={e => edit({ subject: e.target.value })} /></label>
        <label className="field"><span>Text</span><textarea rows={19} value={m.body} onChange={e => edit({ body: e.target.value })} /></label>
        <div className="row"><button className="button main" disabled={gaps.length > 0} onClick={() => mark(p.state === 'ready' ? 'draft' : 'ready')}>{p.state === 'ready' ? 'Take approval back' : 'Approve'}</button>
          {p.edited[step] && <button className="button quiet" onClick={() => setPerson(at, o => { const { [step]: _, ...edited } = o.edited; return { ...o, edited } })}>Undo my changes</button>}
          <button className="button quiet" onClick={() => mark('replied')}>They replied</button><button className="button quiet" onClick={() => mark('stopped')}>Never write again</button></div>
        <small>A reply, or “never write again”, also stops the follow-ups.</small>
      </section>
      <section className="card"><h2>Schedule</h2>
        <label className="field"><span>First day</span><input type="date" value={c.start} onChange={e => change(o => ({ ...o, start: e.target.value }))} /></label>
        <label className="field"><span>At most each day</span><input type="number" min={1} max={150} value={c.perDay} onChange={e => change(o => ({ ...o, perDay: Math.min(150, Math.max(1, Math.round(+e.target.value) || 1)) }))} /></label>
        <label className="field"><span>Follow-ups</span><select value={c.followUps} onChange={e => { change(o => ({ ...o, followUps: +e.target.value as 0 | 1 | 2 })); setStep(0) }}><option value={0}>None</option><option value={1}>One, after 4 days</option><option value={2}>Two, after 4 and 9 days</option></select></label>
        <Check on={c.gentle} set={gentle => change(o => ({ ...o, gentle }))} note="20 on the first day, then 15 more each day. A mailbox that suddenly sends a lot lands in spam.">Start gently</Check>
        <Check on={c.saturdays} set={saturdays => change(o => ({ ...o, saturdays }))}>Also on Saturdays</Check>
        {days.length ? <><p><b>{count(slots.length, 'email')}</b> over {count(days.length, 'day')}</p><ul className="days">{days.slice(0, 14).map(([d, n]) => <li key={d}><span>{new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span><b>{n}</b></li>)}</ul>{days.length > 14 && <small>and {days.length - 14} more days</small>}</> : <p className="muted">Approve a draft to see the days fill up.</p>}
        <button className="button quiet" disabled={gaps.length > 0 || !c.people.some(o => o.state === 'draft')} onClick={() => change(o => ({ ...o, people: o.people.map(q => q.state === 'draft' ? { ...q, state: 'ready' } : q) }))}>Approve all that are left</button>
      </section>
    </div>
  </main>
}
