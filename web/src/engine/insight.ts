import { parsePhoneNumberFromString } from 'libphonenumber-js/max'
import type { Listing } from '../types'
import { doubtful } from './clean'
import { emailConfirmed, pageWith, phoneConfirmed, takesMail } from './websites'

export interface Health { state: 'none' | 'broken' | 'weak' | 'good' | 'unknown'; issues: string[] }
const SLOW = 4
/** What is wrong with a business's website, from what the app saw when it opened the front page. */
export function health(l: Listing): Health {
  const c = l.website_check
  if (!l.website) return { state: 'none', issues: ['No website found'] }
  if (!c) return { state: 'unknown', issues: [] }
  if (!c.ok) {
    const broken: Partial<Record<string, string>> = {
      nodomain: 'Its web address no longer exists', missing: 'Its page no longer exists', server: 'The website shows an error',
      certificate: 'Browsers warn that the website is not safe', silent: 'The website did not open when checked',
    }
    const issue = broken[c.problemKind ?? '']
    return issue ? { state: 'broken', issues: [issue] } : { state: 'unknown', issues: [] }
  }
  const issues: string[] = []
  if (c.phoneReady === false) issues.push('Not made for phone screens')
  if ((c.seconds ?? 0) >= SLOW) issues.push(`Slow: the first page took ${Math.round(c.seconds!)} seconds`)
  if (c.secure === false) issues.push('No secure connection, so browsers call it “not secure”')
  if (c.year && c.year <= new Date().getFullYear() - 3) issues.push(`Its copyright line still says ${c.year}`)
  return { state: issues.length ? 'weak' : 'good', issues }
}
export const HEALTH: Record<Health['state'], string> = { none: 'No website', broken: 'Not working', weak: 'Needs work', good: 'Looks fine', unknown: 'Not checked' }

/** Mobile numbers can have WhatsApp. A number the business links to WhatsApp itself comes first. */
export function whatsapp(l: Listing): { number: string; sure: boolean } | null {
  for (const u of l.otherLinks) {
    const m = u.match(/^https?:\/\/(?:wa\.me|api\.whatsapp\.com)\/(?:send\/?\?phone=)?\+?(\d{8,15})/)
    if (m) return { number: m[1], sure: true }
  }
  const mobile = l.phones.find(p => /MOBILE/.test(parsePhoneNumberFromString(p)?.getType() ?? ''))
  return mobile ? { number: mobile.replace(/\D/g, ''), sure: false } : null
}

/** One line on why this business may be worth a call. Every part comes from what was found. */
export function why(l: Listing, near?: number): string {
  const h = health(l), out: string[] = []
  if (near !== undefined && near >= 5) out.push(`${near} similar businesses within 500 m`)
  if (h.state === 'none') out.push('no website found')
  else if (h.issues.length) out.push(h.issues[0].charAt(0).toLowerCase() + h.issues[0].slice(1))
  else if (h.state === 'good') out.push('website looks fine')
  if (l.instagram) out.push('has an Instagram link')
  else if (l.facebook) out.push('has a Facebook link but no Instagram')
  else if (l.website_check?.ok || !l.website) out.push('no Instagram or Facebook found')
  if (emailConfirmed(l)) out.push('email is on its website')
  const s = out.join(', ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export interface Score { points: number; reasons: [string, number][] }
/** 0 to 100: up to 55 for how surely you can reach them, up to 45 for how much a website or social page could help them. */
export function score(l: Listing): Score {
  const reasons: [string, number][] = []
  const add = (why: string, n: number) => { reasons.push([why, n]) }
  if (l.phones.some(p => phoneConfirmed(l, p))) add('Phone is on its website', 25)
  else if (l.phones.length) add('Has a phone', 18)
  const usable = l.emails.filter(e => takesMail(l, e) !== 'no')
  if (usable.some(e => pageWith(l, 'emails', e))) add('Email is on its website', 20)
  else if (usable.length) add('Has an email, not confirmed', 8)
  if (!doubtful(l)) add('Well supported listing', 10)
  const h = health(l)
  if (h.state === 'none') add('No website', 30)
  else if (h.state === 'broken') add('Website not working', 30)
  else if (h.state === 'weak') add('Website needs work', 12 + 4 * Math.min(3, h.issues.length))
  if (!l.instagram && !l.facebook) add('No Instagram or Facebook', 15)
  else if (!l.instagram) add('No Instagram', 10)
  return { points: Math.min(100, reasons.reduce((n, r) => n + r[1], 0)), reasons }
}

/** Entries that share a phone, an email or a website page with one higher in the list: branches, or the same business twice. */
export function repeats(list: Listing[]): Set<string> {
  const seen = new Set<string>(), out = new Set<string>()
  for (const l of list) {
    const keys = [...l.phones, ...l.emails, l.website.replace(/^https?:\/\/(www\.)?|\/$/g, '')].filter(Boolean)
    if (keys.some(k => seen.has(k))) out.add(l.id)
    for (const k of keys) seen.add(k)
  }
  return out
}
