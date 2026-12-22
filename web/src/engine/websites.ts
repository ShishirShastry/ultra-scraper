import type { Listing, WebsiteCheck } from '../types'
import { email, link, phone, socialKind, unique } from './clean'

let app = false
/** True in the app on the computer, false in the web version. */
export const inApp = () => app

/** The private key the app puts in its own address. The web version never has one. */
let key = ''
export async function connect(): Promise<boolean> {
  const own = location.hostname === '127.0.0.1' || location.hostname === 'localhost'
  const given = location.hash.match(/key=([\w-]+)/)?.[1]
  if (!own) return false
  if (given) {
    sessionStorage.setItem('key', given)
    history.replaceState(null, '', location.pathname)
  }
  key = given ?? sessionStorage.getItem('key') ?? ''
  if (!key) return false
  const hello = await ask('hello', {}).catch(() => null)
  canQuit = hello?.canQuit === true
  // Tells the app that its page is still open. The downloaded app ends by itself some time after the page is closed.
  if (hello?.ok) setInterval(() => ask('hello', {}).catch(() => {}), 30_000)
  app = hello?.ok === true
  return app
}
/** The downloaded app has no window of its own to close. */
export let canQuit = false

async function send(what: string, body: object, signal?: AbortSignal) {
  const res = await fetch('/api/' + what, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Ultra-Key': key }, body: JSON.stringify(body), signal })
  if (!res.ok) throw new Error('The app on this computer did not answer. Start it again.')
  return res
}
export const ask = async (what: string, body: object, signal?: AbortSignal) => (await send(what, body, signal)).json()

export async function checkWebsites(list: Listing[], onOne: (l: Listing, done: number, total: number) => void, signal: AbortSignal) {
  const queue = list.filter(l => l.website && !l.website_check)
  const total = queue.length
  if (!total) return
  const res = await send('read', { sites: queue.map(l => ({ url: l.website, name: l.name, phones: l.phones, emails: l.emails })) }, signal)
  const lines = res.body!.pipeThrough(new TextDecoderStream()).getReader()
  let done = 0, rest = ''
  for (let part = await lines.read(); !part.done; part = await lines.read()) {
    const got = (rest + part.value).split('\n')
    rest = got.pop()!
    for (const line of got) {
      const { i, check } = JSON.parse(line) as { i: number; check: WebsiteCheck }
      onOne(addFindings(queue[i], check), ++done, total)
    }
  }
  if (done < total) throw new Error('The app on this computer stopped answering. Start it again.')
}

const domainOf = (e: string) => e.slice(e.indexOf('@') + 1)
/** Asks whether each email's domain is set up to receive mail. Nothing is sent to anyone. */
export async function checkMail(list: Listing[], signal?: AbortSignal): Promise<Listing[]> {
  const domains = unique(list.flatMap(l => l.emails.map(domainOf)))
  const said: Record<string, 'yes' | 'no' | ''> = {}
  for (let i = 0; i < domains.length; i += 40) Object.assign(said, await ask('mail', { domains: domains.slice(i, i + 40) }, signal))
  return list.map(l => l.emails.length ? { ...l, mail_check: Object.fromEntries(l.emails.map(e => [domainOf(e), said[domainOf(e)] ?? ''])) } : l)
}
export const takesMail = (l: Listing, e: string) => l.mail_check?.[domainOf(e)] ?? ''

/** Takes contacts from the website only when the site really is about this business. */
export function addFindings(l: Listing, check: WebsiteCheck): Listing {
  const out: Listing = { ...l, website_check: check }
  if (!check.ok || !(check.nameOnSite || check.phoneOnSite)) return out
  // An address the business prints itself goes before one from the open data, which is often old.
  out.emails = unique([...check.emails.map(e => email(e.value)), ...l.emails])
  out.phones = unique([...l.phones, ...check.phones.map(p => phone(p.value, l.country))])
  for (const s of check.socials.map(s => link(s.value))) {
    const kind = s && socialKind(s)
    if (kind === 'otherLinks') out.otherLinks = unique([...out.otherLinks, s])
    else if (kind) out[kind] ||= s
  }
  return out
}

/** The page of the business's own website that shows this phone or email, or '' when none was found. */
export function pageWith(l: Listing, kind: 'emails' | 'phones', value: string): string {
  const same = (v: string) => kind === 'emails' ? v.toLowerCase() === value : v.replace(/\D/g, '').endsWith(value.replace(/\D/g, '').slice(-9))
  return l.website_check?.[kind].find(x => same(x.value))?.page ?? ''
}
export const emailConfirmed = (l: Listing) => l.emails.some(e => pageWith(l, 'emails', e))
export const phoneConfirmed = (l: Listing, p: string) => !!pageWith(l, 'phones', p) || !!l.website_check?.seenPhones?.includes(p)

/** Only what the business's own website shows too: its phones and emails that can receive mail. Null when nothing is left. */
export function confirmedOnly(l: Listing): Listing | null {
  const c = l.website_check
  if (!c?.ok || !(c.nameOnSite || c.phoneOnSite)) return null
  const phones = l.phones.filter(p => phoneConfirmed(l, p))
  const emails = l.emails.filter(e => pageWith(l, 'emails', e) && takesMail(l, e) !== 'no')
  return phones.length || emails.length ? { ...l, phones, emails } : null
}

export type Verdict = 'confirmed' | 'partly' | 'different' | 'unread' | 'none'
export function verdict(l: Listing): Verdict {
  const c = l.website_check
  if (!c) return 'none'
  if (!c.ok) return 'unread'
  if (c.phoneOnSite || c.emailOnSite) return 'confirmed'
  return c.nameOnSite ? 'partly' : 'different'
}
export const VERDICTS: Record<Verdict, string> = {
  confirmed: 'Confirmed on its website',
  partly: 'Name seen on its website',
  different: 'Website names another business',
  unread: 'Website could not be read',
  none: 'Not checked',
}
