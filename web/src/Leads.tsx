import { useMemo, useState } from 'react'
import { useData } from './data'
import { csv } from './engine/export'
import { score } from './engine/insight'
import type { Lead, Stage } from './engine/local'
import { count } from './engine/run'
import { Details, WhatsApp } from './Results'
import { dayOf, download, Links } from './ui'

const STAGES: [Stage, string][] = [['new', 'New'], ['contacted', 'Contacted'], ['replied', 'Replied'], ['won', 'Won'], ['lost', 'Lost']]

export function Leads() {
  const { leads: [leads, setLeads] } = useData()
  const [stage, setStage] = useState<Stage | 'all' | 'due'>('all')
  const [find, setFind] = useState('')
  const [open, setOpen] = useState('')
  const [shown, setShown] = useState(60)
  const today = dayOf(new Date())
  const isDue = (l: Lead) => !!l.followUp && l.followUp <= today && l.stage !== 'won' && l.stage !== 'lost'
  const list = useMemo(() => leads.filter(l => (stage === 'all' || (stage === 'due' ? isDue(l) : l.stage === stage)) &&
    (l.listing.name + ' ' + l.note + ' ' + l.listing.locality).toLowerCase().includes(find.trim().toLowerCase()))
    .sort((a, b) => +isDue(b) - +isDue(a) || score(b.listing).points - score(a.listing).points), [leads, stage, find])
  const change = (id: string, c: Partial<Lead>) => setLeads(all => all.map(l => l.id === id ? { ...l, ...c, changedAt: new Date().toISOString() } : l))
  const picked = leads.find(l => l.id === open)
  const due = leads.filter(isDue).length
  const later = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return dayOf(d) }
  const save = () => {
    const base = csv({ id: '', title: 'Leads', startedAt: new Date().toISOString(), finishedAt: '', status: 'done', message: '', release: '', listings: list.map(l => l.listing) }).slice(1).split('\r\n')
    const cell = (s: string) => `"${(/^[=+@\-]/.test(s) ? "'" : '') + s.replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`
    const out = base.filter(Boolean).map((row, i) => (i ? [STAGES.find(s => s[0] === list[i - 1].stage)![1], list[i - 1].followUp, cell(list[i - 1].note)] : ['Stage', 'Follow up', 'Note']).join(',') + ',' + row)
    download(new Blob(['\ufeff' + out.join('\r\n')], { type: 'text/csv;charset=utf-8' }), `Leads ${today}.csv`)
  }
  if (!leads.length) return <main className="past"><h1>Leads</h1><p>No leads yet. In your results, press “Add to leads”, and follow each one here from the first contact to a sale.</p></main>
  return <main className="past">
    <div className="head"><h1>Leads</h1><button className="button quiet" disabled={!list.length} onClick={save}>Save {list.length === leads.length ? 'all' : `these ${list.length}`} as CSV</button></div>
    <div className="tools">
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={stage === 'all'} onClick={() => setStage('all')}>All {leads.length}</button>
        {due > 0 && <button role="tab" aria-selected={stage === 'due'} onClick={() => setStage('due')}>Due {due}</button>}
        {STAGES.map(([s, name]) => <button key={s} role="tab" aria-selected={stage === s} onClick={() => setStage(s)}>{name} {leads.filter(l => l.stage === s).length}</button>)}</div>
      <input type="search" aria-label="Find a lead" placeholder="Find by name, city or note" value={find} onChange={e => setFind(e.target.value)} />
    </div>
    <ul className="leads">{list.slice(0, shown).map(l => <li key={l.id} className={isDue(l) ? 'due' : ''}>
      <div><button className="name" onClick={() => setOpen(l.id)}>{l.listing.name}</button>{isDue(l) && <b className="tag">Follow up</b>}
        <small className="why"><b className="points">{score(l.listing).points}</b>{l.why}</small>
        <span className="contact">{l.listing.phones[0] && <a href={'tel:' + l.listing.phones[0].replace(/\s/g, '')}>{l.listing.phones[0]}</a>}{l.listing.emails[0] && <a href={'mailto:' + l.listing.emails[0]}>{l.listing.emails[0]}</a>}{(l.listing.website || l.listing.instagram || l.listing.facebook) && <Links l={l.listing} />}</span></div>
      <div className="track">
        <label className="field"><span>Stage</span><select value={l.stage} onChange={e => change(l.id, { stage: e.target.value as Stage })}>{STAGES.map(([s, name]) => <option key={s} value={s}>{name}</option>)}</select></label>
        <label className="field"><span>Follow up on</span><input type="date" value={l.followUp} onChange={e => change(l.id, { followUp: e.target.value })} /></label>
        <div className="row small"><button className="link" onClick={() => change(l.id, { followUp: later(3) })}>In 3 days</button><button className="link" onClick={() => change(l.id, { followUp: later(7) })}>In a week</button></div>
      </div>
      <label className="field"><span>Notes</span><textarea rows={3} value={l.note} onChange={e => change(l.id, { note: e.target.value })} /></label>
      <div className="row"><WhatsApp l={l.listing} /><button className="link" onClick={() => setLeads(all => all.filter(o => o.id !== l.id))} aria-label={`Remove ${l.listing.name}`}>Remove</button></div>
    </li>)}</ul>
    {!list.length && <p className="muted">No lead matches.</p>}
    {list.length > shown && <button className="button quiet" onClick={() => setShown(shown + 100)}>Show more ({count(list.length - shown, 'lead')} left)</button>}
    <p className="credit">Kept only on this computer, in Ultra Scraper’s data folder.</p>
    {picked && <Details l={picked.listing} near={0} close={() => setOpen('')} isLead add={() => {}} />}
  </main>
}
