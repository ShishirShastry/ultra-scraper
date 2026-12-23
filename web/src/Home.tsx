import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { searchFor } from './address'
import { readSentence } from './engine/plain'
import { FILES, PORTABLE, REPO, systemOf } from './files'
import type { System } from './files'
import './home.css'
import { Logo } from './ui'

const TRY = ['cafes in Pune without a website', 'dentists in London with email', 'gyms within 5 km of Jaipur']
const KINDS = [['Restaurants', 'Cafes', 'Pubs', 'Gyms', 'Hotels', 'Salons', 'Dentists', 'Doctors'], ['Pharmacies', 'Schools', 'Real estate', 'Lawyers', 'Clothing stores', 'Supermarkets', 'Bakeries', 'Car repair']]
const COMPARE: [what: string, web: boolean][] = [
  ['Search, filters, map and all five file types', true],
  ['Sentence search, drawn areas, competitor map and saved searches', true],
  ['Reads businesses’ own websites, to confirm contacts and check their health', false],
  ['Leads with notes and follow-up dates', false],
  ['Email drafts, which you send yourself', false],
  ['Searches started by n8n', false],
]
const TESTS = [
  { what: '28 businesses from India, London and New York', open: [26, 28], phone: [18, 22] },
  { what: '27 Bengaluru restaurants, from one search', open: [25, 27], phone: [12, 23] },
  { what: '24 more of them, after the filter was tightened', open: [21, 24], phone: [17, 21] },
]
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function Home() {
  return <div className="home">
    <a className="skip" href="#start" onClick={e => { e.preventDefault(); document.getElementById('sentence')?.focus() }}>Go to the search</a>
    <header className="bar">
      <a className="brand" href="#"><Logo size={44} /><span>Ultra Scraper</span></a>
      <nav aria-label="Main"><a className="wide-only" href="#features">What it does</a><a className="wide-only" href="#accuracy">Accuracy</a><a href="#download">Download</a><a className="pill" href="#search">Open the search</a></nav>
    </header>
    <main>
      <Hero />
      <Film />
      <div className="kinds" role="img" aria-label={`Ready-made kinds of business: ${KINDS.flat().join(', ')}.`}>
        {KINDS.map((k, i) => <p key={i} aria-hidden="true">{k.join(', ')}{i ? '.' : ','}</p>)}
      </div>

      <div id="features">
        <Slab tone="lime" title="Say it, or pick it." picture={<Shot name="form" w={1408} h={832} alt="The search form, filled in from the sentence “gyms and yoga studios in Jaipur without a website”" />}>
          <p>Write what you want in one sentence, and the form fills itself in. Or pick from 16 ready-made kinds of business and type your own, such as yoga studios or plumbers.</p>
          <p>Look in a neighbourhood, a city, a PIN code, or an area that you draw on the map.</p>
        </Slab>
        <Slab tone="ink" flip tall title="See where each contact came from." picture={<Shot name="details" w={920} h={1600} alt="Details of an invented bakery: its phone and email are marked as found on its own website" />}>
          <p>You get the phone, email, website, Instagram, Facebook and LinkedIn, where they are published. When something was not published, its space stays empty.</p>
          <p>The app also reads each business’s own website. It marks the contacts that are really there, and tells you when a site is slow, broken or not made for phones.</p>
        </Slab>
        <Slab tone="blue" title="Find the busy streets, and the gaps." picture={<Shot name="rivals" w={1400} h={896} alt="Competitor map of central London with invented counts: redder squares hold more cafes, and numbered circles mark gaps" />}>
          <p>The competitor map shows where one kind of business is crowded. Numbered circles mark busy spots that have none in the map data.</p>
          <p>The data can miss a business, so go and look before you decide.</p>
        </Slab>
        <Slab tone="plain" flip title="Take the list with you." picture={<Shot name="pdf" w={1100} h={778} alt="The first page of a PDF with invented cafes and bakeries" />}>
          <p>Save your results as Excel, CSV, PDF, Word or JSON. Each business has a link that opens it on Google Maps, also from inside the Excel, PDF and Word files.</p>
          <p>Names in Indian scripts print properly in the PDF.</p>
        </Slab>
        <Slab tone="lime" title="Follow each lead to a sale." picture={<><Shot name="leads" w={1500} h={879} alt="The lead list, with stages, notes and follow-up dates for invented businesses" /><Shot name="emails" w={1500} h={938} alt="An email draft from an invented studio to an invented cafe" /></>}>
          <p>In the free app, keep notes and follow-up dates, and open a WhatsApp message that is already written.</p>
          <p>The app writes a different email for each business. They are drafts only: you read them, and you send them.</p>
        </Slab>
      </div>
      <p className="invented">Every business, person and count in the film and the pictures is made up. Map pictures: © OpenStreetMap contributors.</p>

      <Compare />
      <Download />
      <Accuracy />

      <section className="words" id="privacy">
        <h2>Your work stays with you.</h2>
        <div>
          <p><b>There is no account, no tracking and no server of ours.</b> Your past runs stay in your browser. In the app, your leads, notes and drafts stay in a folder on your computer.</p>
          <p>The web version talks to the open map data and to OpenStreetMap. The app also reads the businesses’ own public pages, and asks Google’s public DNS whether an email’s domain takes mail.</p>
          <p>The app asks each site’s robots.txt first and leaves out what that forbids. It reads at most eight pages per website, with pauses.</p>
          <p>You are responsible for how you use what you find. Many countries have rules on contacting people, such as India’s DPDP Act and the EU’s GDPR.</p>
        </div>
      </section>
      <section className="words" id="data">
        <h2>Open data, from about 99 million places.</h2>
        <div>
          <p>The businesses come from the <a href="https://overturemaps.org">Overture Maps Foundation</a>, which joins places from Meta, Microsoft, Foursquare and others. It is renewed every month.</p>
          <p>Place names, boundaries and map pictures are © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.</p>
          <p>Ultra Scraper does not read Google Maps, whose terms forbid that. So there are no ratings, reviews, photos or opening hours.</p>
        </div>
      </section>
      <section className="last"><h2>What are you looking for?</h2><Ask id="again" /></section>
    </main>
    <footer><a className="brand" href="#"><Logo size={44} /><span>Ultra Scraper</span></a>
      <nav aria-label="Footer"><a href="#search">Search</a><a href="#runs">Past runs</a><a href={REPO}>Code on GitHub</a><a href={REPO + '/releases'}>All downloads</a><a href="assets/licences.txt">Licences</a></nav></footer>
  </div>
}

/** One sentence that opens the search tool with its form filled in. */
function Ask({ id, tries }: { id: string; tries?: boolean }) {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  function open(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) location.hash = 'search'
    else if (readSentence(text)) location.hash = searchFor(text.trim())
    else setProblem('Write first what, then where, like “cafes in Pune without a website”.')
  }
  return <form className="ask" onSubmit={open}>
    <label htmlFor={id}>Say what you want and where</label>
    <div><input id={id} value={text} onChange={e => { setText(e.target.value); setProblem('') }} placeholder={TRY[0]} autoComplete="off" enterKeyHint="go" aria-describedby={problem ? id + '-problem' : undefined} aria-invalid={!!problem} />
      <button>Fill in the search</button></div>
    {problem && <p id={id + '-problem'} role="alert">{problem}</p>}
    {tries && <p className="tries">Or try {TRY.slice(1).map((t, i) => <span key={t}>{i > 0 && ' or '}<a href={searchFor(t)}>{t}</a></span>)}</p>}
  </form>
}

function Hero() {
  return <section className="hero" id="start">
    <h1>Find real businesses. Anywhere.</h1>
    <div><p>Get their phone, email, website and map link from open map data. It is free, and it works right here in your browser.</p>
      <Ask id="sentence" tries /></div>
  </section>
}

function Film() {
  const film = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  // Plays by itself only for people who have not asked for less motion or less data.
  useEffect(() => {
    const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
    if (!calm() && !saving) film.current?.play().catch(() => {})
  }, [])
  const turn = () => { const v = film.current!; if (v.paused) v.play().catch(() => {}); else v.pause() }
  return <figure className="film">
    <div><video ref={film} muted loop playsInline preload="none" poster="site/film.webp" width={1280} height={800} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      aria-label="Silent film of the app: a sentence fills in the form, a list of invented cafes appears, then their details, two maps and the lead list">
      <source src="site/film.mp4" type="video/mp4" /><source src="site/film.webm" type="video/webm" /></video>
      <button onClick={turn}>{playing ? 'Pause the film' : 'Play the film'}</button></div>
    <figcaption>The free app, with made-up businesses.</figcaption>
  </figure>
}

function Shot({ name, w, h, alt }: { name: string; w: number; h: number; alt: string }) {
  return <img src={`site/${name}.webp`} width={w} height={h} alt={alt} loading="lazy" decoding="async" />
}

function Slab({ tone, title, children, picture, flip, tall }: { tone: string; title: string; children: ReactNode; picture: ReactNode; flip?: boolean; tall?: boolean }) {
  return <section className={`slab ${tone}${flip ? ' flip' : ''}${tall ? ' tall' : ''}`}>
    <div className="say"><h2>{title}</h2>{children}</div>
    <div className="see">{picture}</div>
  </section>
}

function Compare() {
  const cell = (yes: boolean) => <td className={yes ? 'yes' : 'no'}>{yes ? 'Yes' : 'No'}</td>
  return <section className="compare" id="compare">
    <h2>Start here. Take the app when you need more.</h2>
    <table>
      <thead><tr><td /><th scope="col">Web version</th><th scope="col">App</th></tr></thead>
      <tbody>{COMPARE.map(([what, web]) => <tr key={what}><th scope="row">{what}</th>{cell(web)}{cell(true)}</tr>)}
        <tr><th scope="row">Cost</th><td>Free</td><td>Free</td></tr></tbody>
    </table>
  </section>
}

const STARTS: { system: Exclude<System, ''>; name: string; first: ReactNode }[] = [
  { system: 'windows', name: 'Windows 10 or 11', first: <>At the first start, choose <b>More info</b>, then <b>Run anyway</b>. There is also a <a href={PORTABLE}>portable zip</a>.</> },
  { system: 'mac', name: 'Mac', first: <>Drag it to Applications and open it once. Then go to <b>System Settings</b>, <b>Privacy & Security</b> and choose <b>Open Anyway</b>. The Apple menu, under About This Mac, tells you which chip you have.</> },
  { system: 'linux', name: 'Linux (64-bit)', first: <>Unpack it and run <code>ultra-scraper</code>.</> },
]
function Download() {
  const [mine] = useState(() => systemOf(navigator.userAgent, navigator.maxTouchPoints))
  const order = [...STARTS].sort((a, b) => +(b.system === mine) - +(a.system === mine))
  return <section className="download" id="download">
    <h2>The app is free, and there is nothing else to install.</h2>
    <p>{mine ? 'It opens as a page in your browser and runs on your own computer.' : 'It runs on Windows, Mac and Linux computers, and opens as a page in your browser.'} Your computer asks before the first start, because the app carries no paid signature.</p>
    <ul>{order.map(s => <li key={s.system} className={s.system === mine ? 'mine' : ''}>
      <h3>{s.name}{s.system === mine && <small>This looks like your computer</small>}</h3>
      <div className="files">{FILES.filter(f => f.name.toLowerCase().startsWith(s.system)).map(f => <a key={f.url} href={f.url}>{s.system === 'mac' ? f.name.replace('Mac with an', 'Download for') : `Download for ${f.name}`}<small>{f.kind}</small></a>)}</div>
      <p>{s.first}</p>
    </li>)}</ul>
    <p><a href={REPO + '/releases/latest'}>All files and their fingerprints</a> are on GitHub. You can also <a href={REPO + '#download'}>run it with Python</a>.</p>
  </section>
}

function Dots({ of: [yes, all], what }: { of: number[]; what: string }) {
  return <div className="count"><p><b>{yes} of {all}</b> {what}</p>
    <div className="dots" aria-hidden="true">{Array.from({ length: all }, (_, i) => <i key={i} className={i < yes ? 'on' : ''} />)}</div></div>
}
function Accuracy() {
  return <section className="accuracy" id="accuracy">
    <h2>Good, but not perfect. Here is how we know.</h2>
    <p className="lead">Nothing is guessed, but open data can be out of date. In December 2026 we compared random results with Google Maps by hand. These are small samples, so treat them as a guide and not a promise.</p>
    {TESTS.map(t => <div className="test" key={t.what}><h3>{t.what}</h3><Dots of={t.open} what="were still open" /><Dots of={t.phone} what="that could be compared had the same phone" /></div>)}
    <div className="caveats">
      <p><b>Emails are the weakest part.</b> Of 6 that could be compared with the business’s own website, 1 was right. The app marks each email as “On its website” or “Not confirmed”. Check the second kind before you write.</p>
      <p><b>Doubtful entries are left out</b> unless you ask for them, such as those with no way to reach the business or no update for three years.</p>
      <p><b>A map position can be off,</b> above all when no street address was published.</p>
    </div>
  </section>
}
