import { useEffect, useState } from 'react'
import { useData } from './data'
import type { Saved } from './engine/local'
import { ageInDays, loadIndex, newestRelease, renewIndex } from './engine/overture'
import { count } from './engine/run'
import { deleteRun } from './engine/store'
import type { Run } from './types'
import { when } from './ui'

const month = (release: string) => new Date(release.slice(0, 10)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export function Runs({ runs, open, reload, check, again, busy }: { runs: Run[]; open: (r: Run) => void; reload: () => void; check: (s: Saved) => Promise<Run>; again: (r: Run) => void; busy: boolean }) {
  const { saved: [saved, setSaved], marks: [marks, setMarks] } = useData()
  const [mine, setMine] = useState('')
  const [newest, setNewest] = useState('')
  const [part, setPart] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    loadIndex().then(i => setMine(i.release)).catch(e => setProblem(e.message))
    newestRelease().then(setNewest).catch(() => {})
  }, [])
  async function renew() {
    setPart(0)
    setProblem('')
    try { setMine((await renewIndex(setPart)).release) } catch (e) { setProblem((e as Error).message) }
    setPart(null)
  }
  const wrong = Object.entries(marks).filter(([, m]) => m.mark === 'wrong')
  const waiting = saved.filter(s => mine && s.release < mine)
  return <main className="past">
    <section className="card"><h2>Map data</h2>
      <p>{mine ? `You are using the map release of ${month(mine)}.` : 'Looking up the map release.'} {newest && mine && (newest > mine ? `The one of ${month(newest)} is out.` : 'That is the newest one.')}</p>
      <p className="muted">A new one comes out about once a month. Updating reads about 50 MB{mine && ageInDays(mine) > 40 ? '. Old ones go offline after about 60 days, so do it soon' : ''}. It also happens by itself when yours is 50 days old.</p>
      {part !== null ? <progress value={part} max={1} aria-label="Updating" /> : newest > mine && mine && <button className="button main" disabled={busy} onClick={renew}>Update map data</button>}
      {problem && <p className="error" role="alert">{problem}</p>}
    </section>

    <section><h2>Saved searches</h2>
      <p className="muted">Checking one again shows only businesses that are new to the map data since last time. {waiting.length > 0 && <b>{count(waiting.length, 'saved search', 'saved searches')} can be checked against newer map data.</b>}</p>
      {!saved.length && <p>None yet. After a search, press “Save this search”.</p>}
      <ul>{saved.map(s => <li key={s.id}>
        <b>{s.title}</b><span className="muted">{count(s.known.length, 'business', 'businesses')} known, checked {when(s.checkedAt)}{waiting.includes(s) && <b className="tag">New map data</b>}</span>
        <span className="row"><button className="button quiet" disabled={busy} onClick={() => check(s)}>Check for new ones</button>
          <button className="button quiet" onClick={() => setSaved(l => l.filter(o => o.id !== s.id))} aria-label={`Forget ${s.title}`}>Forget</button></span>
      </li>)}</ul></section>

    <section><h2>Past runs</h2>
      <p className="muted">Kept in this browser, on this device.</p>
      {runs.length === 0 && <p>Nothing here yet. Your searches will appear in this list.</p>}
      <ul>{runs.map(r => <li key={r.id}>
        <button className="name" onClick={() => open(r)}>{r.title}</button>
        <span className="muted">{when(r.startedAt)}, {count(r.listings.length, r.newSince ? 'new business' : 'business', r.newSince ? 'new businesses' : 'businesses')}{r.status !== 'done' && `, ${r.status}`}</span>
        <span className="row">{r.form && <button className="button quiet" onClick={() => again(r)}>Use again</button>}
          <button className="button quiet" onClick={() => deleteRun(r.id).then(reload)} aria-label={`Delete ${r.title}`}>Delete</button></span>
      </li>)}</ul></section>

    {wrong.length > 0 && <section><h2>Marked wrong</h2>
      <p className="muted">These never show up in your searches.</p>
      <ul>{wrong.map(([id, m]) => <li key={id}><span>{m.name}</span><span className="muted">{when(m.at)}</span>
        <button className="button quiet" onClick={() => setMarks(({ [id]: _, ...rest }) => rest)}>Bring back</button></li>)}</ul></section>}
  </main>
}
