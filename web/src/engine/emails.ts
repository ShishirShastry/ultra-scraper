import type { Listing } from '../types'
import { wordsFor } from './copy'
import { health } from './insight'
import { pageWith, takesMail } from './websites'

export interface Company {
  id: string; name: string; intro: string; website: string
  /** What you offer, for each situation. */
  forSite: string; forSocial: string; forBetter: string
  sender: string; role: string; email: string; phone: string; address: string
}
export const NEW_COMPANY: Omit<Company, 'id'> = { name: '', intro: '', website: '', forSite: '', forSocial: '', forBetter: '', sender: '', role: '', email: '', phone: '', address: '' }

export type State = 'draft' | 'ready' | 'replied' | 'stopped'
export interface Person { id: string; listing: Listing; email: string; confirmed: boolean; state: State; edited: Record<number, Message> }
export interface Message { subject: string; body: string }
export interface Campaign {
  id: string; name: string; companyId: string; createdAt: string; people: Person[]
  perDay: number; gentle: boolean; followUps: 0 | 1 | 2; start: string; saturdays: boolean
}

/** What an email needs before anyone may get it: who is writing, how to answer, and a postal address. */
export const missing = (c: Company | undefined): string[] => !c ? ['a company'] : ([
  ['the company’s name', c.name], ['one line about the company', c.intro], ['the sender’s name', c.sender], ['a reply email', c.email], ['a postal address', c.address],
  ['what you offer a business without a website', c.forSite], ['what you offer one without Instagram', c.forSocial], ['what you offer one that has both', c.forBetter],
] as const).filter(([, v]) => !v.trim()).map(([n]) => n)

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return h >>> 0 }
/** "Blue Lotus | Best Dentist in Town" is "Blue Lotus" to the people who work there. */
export function shortName(name: string) {
  const s = name.split(/\s*(?:[|•–—(\[]|\s-\s|,\s)/)[0].trim()
  const t = s.length >= 3 ? s : name.trim()
  return t === t.toUpperCase() && t.length > 5 ? t.toLowerCase().replace(/(^|[\s&.'-])\p{L}/gu, m => m.toUpperCase()).replace(/'S\b/g, '’s') : t
}

export type Situation = 'site' | 'social' | 'better'
export function situation(l: Listing): Situation {
  const h = health(l)
  if (h.state === 'none' || h.state === 'broken') return 'site'
  return !l.instagram && l.website_check?.ok ? 'social' : 'better'
}

/** Says only what was really found, and that it was looked up. */
function noticed(l: Listing, n: number): string {
  const name = shortName(l.name), h = health(l)
  const issue = l.website_check?.ok ? h.issues[0] : ''
  if (h.state === 'none') return [
    `I looked for ${name} online and could not find a website${l.facebook ? ', though I did find your Facebook page' : l.instagram ? ', though I did find you on Instagram' : ''}.`,
    `When I looked up ${name}, I found ${l.instagram ? 'your Instagram page' : l.facebook ? 'your Facebook page' : 'your listing'}, but no website of your own.`][n % 2]
  if (h.state === 'broken') return `I tried to open ${host(l)} and it did not load properly for me: ${lower(h.issues[0])}.`
  if (issue?.startsWith('Not made')) return `I opened ${host(l)} and saw that it isn’t set up for phone screens yet.`
  if (issue?.startsWith('Slow')) return `I opened ${host(l)} and waited a while: ${lower(issue.replace('Slow: ', ''))}.`
  if (issue?.startsWith('No secure')) return `I opened ${host(l)} and saw that browsers mark it as “not secure”.`
  if (issue?.startsWith('Its copyright')) return `I opened ${host(l)}, and the foot of the page still says ${l.website_check!.year}.`
  if (situation(l) === 'social') return `I had a look at ${host(l)}, and could not find an Instagram page linked from it.`
  if (l.website_check?.ok) return `I had a look at ${host(l)}${l.instagram ? ' and saw that you are on Instagram too' : ''}.`
  return `I came across ${name} while looking at businesses in ${l.locality || 'your area'}.`
}
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
const host = (l: Listing) => { try { return new URL(l.website).hostname.replace(/^www\./, '') } catch { return l.website } }
const clean = (s: string) => s.trim().replace(/\.+$/, '')

const ASKS = ['Shall I send you a quick sketch of how it could look? A one-word reply is enough.', 'Would a ten-minute call this week suit you? Tell me a time and I will ring.',
  'If that sounds useful, reply “tell me more” and I will keep it short.']
export const OPT_OUT = 'If you would rather not hear from me, reply “no thanks” and I won’t write again.'
const signature = (c: Company) => [c.sender + (c.role ? `, ${c.role}` : ''), c.name, [c.website, c.phone, c.email].filter(Boolean).join(' · '), c.address].filter(Boolean).join('\n')

/** Writes one message. `at` is the place in the campaign, so that neighbours never get the same words. Step 0 is the first email. */
export function write(l: Listing, c: Company, step = 0, at = 0): Message {
  const w = wordsFor(l.type, l.term), h = hash(l.id), how = situation(l), name = shortName(l.name)
  const fill = (s: string) => s.replace(/\{name\}/g, name).replace(/\{place\}/g, l.locality || 'your area').replace(/\{site\}/g, host(l))
  const pick = (list: string[], shift = 0, every = 1) => fill(list[(Math.floor(at / every) + shift) % list.length])
  const offer = { site: c.forSite, social: c.forSocial, better: c.forBetter }[how]
  const subject = pick(w.subjects, 1)
  const end = `\n\n${signature(c)}\n\n${OPT_OUT}`
  if (step === 1) return {
    subject: `One more thought for ${name}`,
    body: `Hi ${name} team,\n\nI wrote to you a few days ago. Here is the idea again, in one line:\n\n${pick(w[how])}\n\nIf the timing is wrong, no problem at all. If it is right, reply “yes” and I will take it from there.${end}`,
  }
  if (step === 2) return {
    subject: `Closing the loop, ${name}`,
    body: `Hi ${name} team,\n\nThis is my last note, I promise. ${pick(w.openers, 1)}\n\nIf you ever want ${name} to be the answer, my details are below. I wish you a busy season either way.${end}`,
  }
  return {
    subject,
    body: `Hi ${name} team,\n\n${pick(w.openers)}\n\n${noticed(l, h)} ${pick(w[how], 0, 3)}\n\nI’m ${c.sender} from ${c.name}, ${clean(c.intro)}. ${clean(offer)}.\n\n${ASKS[Math.floor(at / 2) % ASKS.length]}${end}`,
  }
}
export const messageFor = (p: Person, c: Company, step: number, at: number) => p.edited[step] ?? write(p.listing, c, step, at)

/** A short WhatsApp text. It opens in WhatsApp with the words filled in, and you press send. */
export function whatsappText(l: Listing, c: Company | undefined): string {
  const name = shortName(l.name), w = wordsFor(l.type, l.term), how = situation(l), h = hash(l.id)
  const idea = w[how][h % w[how].length].replace(/\{name\}/g, name).replace(/\{place\}/g, l.locality || 'your area')
  const me = c?.sender ? `I’m ${c.sender} from ${c.name}. ` : ''
  return `Hi ${name}! ${me}${noticed(l, h)} ${idea} Shall I send you a quick idea? If not, just say so and I won’t write again.`
}

/** People to write to: one for each email address, best contact first, without those who asked you to stop. */
export function choose(list: Listing[], options: { confirmedOnly: boolean; never: string[]; already: string[] }) {
  const never = new Set(options.never.map(s => s.toLowerCase())), taken = new Set(options.already)
  const people: Person[] = [], left = { noEmail: 0, cannot: 0, unconfirmed: 0, repeat: 0, never: 0 }
  for (const l of list) {
    if (!l.emails.length) { left.noEmail++; continue }
    const usable = l.emails.filter(e => takesMail(l, e) !== 'no')
    if (!usable.length) { left.cannot++; continue }
    if (l.emails.some(e => never.has(e) || never.has(e.split('@')[1]))) { left.never++; continue }
    const sure = usable.find(e => pageWith(l, 'emails', e))
    if (!sure && options.confirmedOnly) { left.unconfirmed++; continue }
    const email = sure ?? usable[0]
    if (taken.has(email)) { left.repeat++; continue }
    taken.add(email)
    people.push({ id: l.id, listing: l, email, confirmed: !!sure, state: 'draft', edited: {} })
  }
  return { people, left }
}

export interface Slot { person: number; step: number; at: Date }
const GAPS = [0, 4, 9]
/**
 * When each email would go out: on working days between 10:00 and 17:00, spread evenly, follow-ups after 4 and 9 days.
 * A gentle start begins with 20 a day and adds 15 each day, because a mailbox that suddenly sends a lot lands in spam.
 */
export function plan(c: Pick<Campaign, 'people' | 'perDay' | 'gentle' | 'followUps' | 'start' | 'saturdays'>): Slot[] {
  const day = new Date(c.start + 'T00:00:00')
  if (Number.isNaN(+day) || c.perDay < 1) return []
  const works = (d: Date) => d.getDay() !== 0 && (c.saturdays || d.getDay() !== 6)
  const firsts = c.people.flatMap((p, i) => p.state === 'ready' ? [i] : [])
  let due: { person: number; step: number; from: number }[] = []
  const out: Slot[] = []
  for (let used = 0; firsts.length || due.length; day.setDate(day.getDate() + 1)) {
    if (!works(day)) continue
    const room = Math.min(c.perDay, c.gentle ? 20 + 15 * used : Infinity)
    used++
    const now = due.filter(d => d.from <= +day).slice(0, room)
    due = due.filter(d => !now.includes(d))
    const today = [...now, ...firsts.splice(0, room - now.length).map(person => ({ person, step: 0, from: 0 }))]
    today.forEach((t, i) => {
      const at = new Date(day)
      at.setMinutes(600 + Math.floor(i * 420 / today.length))
      out.push({ person: t.person, step: t.step, at })
      if (t.step < c.followUps) {
        const next = new Date(day)
        next.setDate(next.getDate() + GAPS[t.step + 1] - GAPS[t.step])
        due.push({ person: t.person, step: t.step + 1, from: +next })
      }
    })
  }
  return out
}
