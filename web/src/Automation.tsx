import { useState } from 'react'
import { useData } from './data'
import { newKey, sendTo } from './engine/local'
import { Check, download } from './ui'

const address = () => location.origin
/** An n8n workflow to import: it asks for a search, waits for it, and gives one item for each business. */
function workflow(host: string) {
  const http = (name: string, x: number, parameters: object) => ({ name, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [x, 300], id: crypto.randomUUID(),
    parameters: { authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', options: {}, ...parameters } })
  return {
    name: 'Ultra Scraper search', settings: {}, nodes: [
      { name: 'Start', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: [0, 300], id: crypto.randomUUID(), parameters: {} },
      http('Ask for a search', 220, { method: 'POST', url: host + '/v1/runs', sendBody: true, specifyBody: 'json',
        jsonBody: JSON.stringify({ categories: ['gyms'], places: ['Jaipur'], max: 50, website: 'without', needPhone: true }, null, 2) }),
      { name: 'Wait 15 seconds', type: 'n8n-nodes-base.wait', typeVersion: 1.1, position: [440, 300], id: crypto.randomUUID(), webhookId: crypto.randomUUID(), parameters: { amount: 15, unit: 'seconds' } },
      http('Is it done?', 660, { url: `=${host}/v1/runs/{{ $('Ask for a search').first().json.id }}` }),
      { name: 'Finished', type: 'n8n-nodes-base.if', typeVersion: 2.2, position: [880, 300], id: crypto.randomUUID(), parameters: { options: {}, conditions: { combinator: 'or', options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
        conditions: ['done', 'failed'].map(rightValue => ({ id: crypto.randomUUID(), leftValue: '={{ $json.status }}', rightValue, operator: { type: 'string', operation: 'equals' } })) } } },
      http('Get the businesses', 1100, { url: `=${host}/v1/runs/{{ $('Ask for a search').first().json.id }}/businesses` }),
    ],
    connections: Object.fromEntries([['Start', 'Ask for a search'], ['Ask for a search', 'Wait 15 seconds'], ['Wait 15 seconds', 'Is it done?'], ['Is it done?', 'Finished']].map(([a, b]) => [a, { main: [[{ node: b, type: 'main', index: 0 }]] }])
      .concat([['Finished', { main: [[{ node: 'Get the businesses', type: 'main', index: 0 }], [{ node: 'Wait 15 seconds', type: 'main', index: 0 }]] }]])),
  }
}

export function Automation() {
  const { settings: [s, change] } = useData()
  const [note, setNote] = useState('')
  const [docker, setDocker] = useState(false)
  const [show, setShow] = useState(false)
  const host = docker ? address().replace(/127\.0\.0\.1|localhost/, 'host.docker.internal') : address()
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => setNote('Copied.'), () => setNote('Copying was refused. Select the text and copy it.'))
  async function test() {
    const { ok, problem } = await sendTo(s.webhook, { event: 'test', title: 'A test from Ultra Scraper', count: 0, businesses: [] }).catch(e => ({ ok: false, problem: e.message as string }))
    setNote(ok ? 'n8n received the test.' : problem)
  }
  return <main className="past">
    <h1>n8n</h1>
    <p className="muted">Use Ultra Scraper inside your own n8n automations on this computer. An n8n on the internet can’t reach it, but it can receive results.</p>
    {note && <p className="note" role="status">{note}</p>}
    <section className="card"><h2>Let n8n start searches</h2>
      <Check on={s.n8nOn} set={n8nOn => change(o => ({ ...o, n8nOn, n8nKey: o.n8nKey || newKey() }))} note="Only programs on this computer that know the key below can use it. Websites can’t.">Allow it</Check>
      {s.n8nOn && <>
        <Check on={docker} set={setDocker}>My n8n runs in Docker</Check>
        <ol>
          <li><p>Download the workflow and import it in n8n: open a new workflow, then the ⋯ menu, <b>Import from File</b>.</p>
            <button className="button main" onClick={() => download(new Blob([JSON.stringify(workflow(host), null, 2)], { type: 'application/json' }), 'Ultra Scraper n8n workflow.json')}>Download the workflow</button></li>
          <li><p>In each of its three web request steps, choose one new credential of the type <b>Header Auth</b> with:</p>
            <dl className="pairs"><div><dt>Name</dt><dd><code>Authorization</code></dd></div><div><dt>Value</dt><dd><code>Bearer {show ? s.n8nKey : '••••••••••••'}</code> <button className="link" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button> <button className="link" onClick={() => copy('Bearer ' + s.n8nKey)}>Copy</button></dd></div></dl></li>
          <li><p>Change the categories and places in the step “Ask for a search”, then run it. Keep this page open: the search happens here.</p></li>
        </ol>
        <p>To repeat a search every week, replace the first step in n8n with a <b>Schedule Trigger</b>. With <code>"onlyNew": true</code> you get only businesses you have not found before.</p>
        <details><summary>All the settings of a search</summary><pre>{`POST ${host}/v1/runs
{
  "categories": ["cafes", "bakeries"],
  "places": ["Pune", "Nashik"],
  "max": 100,              1 to 5000
  "radiusKm": 5,           leave out for the whole place
  "website": "without",    "any", "with" or "without"
  "needPhone": true,
  "needEmail": false,
  "readWebsites": true,    confirm contacts on their websites
  "onlyNew": false
}
GET ${host}/v1/runs/ID              status and count
GET ${host}/v1/runs/ID/businesses   the results`}</pre></details>
        <button className="button quiet" onClick={() => change(o => ({ ...o, n8nKey: newKey() }))}>Make a new key</button> <small>The old one stops working at once.</small></>}
    </section>
    <section className="card"><h2>Send results to n8n</h2>
      <p>In n8n, start a workflow with a <b>Webhook</b> step set to POST, and paste its address here. Then “Send to n8n” appears above your results.</p>
      <label className="field"><span>Webhook address</span><input type="url" value={s.webhook} onChange={e => change(o => ({ ...o, webhook: e.target.value.trim() }))} placeholder="http://localhost:5678/webhook/…" /></label>
      <Check on={s.autoSend} disabled={!s.webhook} set={autoSend => change(o => ({ ...o, autoSend }))}>Send every finished search by itself</Check>
      <button className="button quiet" disabled={!s.webhook} onClick={test}>Send a test</button>
    </section>
  </main>
}
