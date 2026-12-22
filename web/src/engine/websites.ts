import type { Listing, WebsiteCheck } from '../types'
import { email, link, phone, socialKind, unique } from './clean'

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
  return hello?.ok === true
}
/** The downloaded app has no window of its own to close. */
export let canQuit = false

export async function ask(what: string, body: object, signal?: AbortSignal) {
  const res = await fetch('/api/' + what, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Ultra-Key': key }, body: JSON.stringify(body), signal })
  if (!res.ok) throw new Error('The app on this computer did not answer. Start it again.')
  return res.json()
}

export async function checkWebsites(list: Listing[], onOne: (l: Listing, done: number, total: number) => void, signal: AbortSignal) {
  const queue = list.filter(l => l.website && !l.website_check)
  const total = queue.length
  let done = 0
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let l = queue.shift(); l; l = queue.shift()) {
      signal.throwIfAborted()
      const check: WebsiteCheck = await ask('read', { url: l.website, name: l.name, phones: l.phones, emails: l.emails }, signal)
      onOne(addFindings(l, check), ++done, total)
    }
  }))
}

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
