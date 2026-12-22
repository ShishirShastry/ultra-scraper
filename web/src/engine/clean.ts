import { parsePhoneNumberFromString } from 'libphonenumber-js/max'
import type { CountryCode } from 'libphonenumber-js/max'
import type { Listing } from '../types'
import { distanceKm } from './geo'
import type { RawPlace } from './overture'
import { plain, wordsOf } from './terms'

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string').map(s => s.trim()).filter(Boolean) : []
export const unique = (a: string[]) => [...new Set(a.filter(Boolean))]

/** Keeps only numbers that can really exist in their country. */
export function phone(raw: string, country: string): string {
  const p = parsePhoneNumberFromString(raw, (country || undefined) as CountryCode | undefined)
  return p?.isValid() ? p.formatInternational() : ''
}

const FAKE_EMAIL = /@(example|domain|yourdomain|yoursite|mysite|test|sentry|wixpress)\.|^(your|yourname|name|user|username|email|test|abc|xyz)@|\.(png|jpe?g|gif|webp|svg)$/i
export function email(raw: string): string {
  const e = raw.replace(/^mailto:/i, '').trim().toLowerCase()
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e) && !FAKE_EMAIL.test(e) ? e : ''
}

export function link(raw: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw)
    const host = u.hostname.replace(/^www\./, '')
    // Google closed every business.site page in 2024.
    if (!host.includes('.') || !/^https?:$/.test(u.protocol) || host.endsWith('.business.site')) return ''
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|y_source)/.test(k)) u.searchParams.delete(k)
    return u.href
  } catch { return '' }
}

const DIRECTORIES = ['practo.com', 'justdial.com', 'indiamart.com', 'sulekha.com', 'zomato.com', 'swiggy.com', 'hotfrog.in', 'lybrate.com',
  'magicpin.in', 'dineout.co.in', 'tripadvisor.com', 'tripadvisor.in', 'booking.com', 'agoda.com', 'makemytrip.com', 'goibibo.com', 'airbnb.com',
  'yelp.com', 'google.com', 'goo.gl', 'maps.app.goo.gl', 'g.page', 'asklaila.com', 'tradeindia.com', 'exportersindia.com', 'linktr.ee',
  'credihealth.com', 'fresha.com', 'urbanpro.com', '99acres.com', 'magicbricks.com', 'opentable.com', 'opentable.co.uk', 'airmenus.in']
/** A page about the business on someone else's site, which is not its own website. */
export function isDirectory(url: string) {
  const host = new URL(url).hostname
  return DIRECTORIES.some(d => host === d || host.endsWith('.' + d))
}

export type Social = 'instagram' | 'facebook' | 'linkedin' | 'otherLinks'
export function socialKind(url: string): Social | null {
  let host: string
  try { host = new URL(url).hostname } catch { return null }
  const is = (d: string) => host === d || host.endsWith('.' + d)
  if (is('instagram.com')) return 'instagram'
  if (is('facebook.com') || is('fb.com')) return 'facebook'
  if (is('linkedin.com')) return 'linkedin'
  return ['x.com', 'twitter.com', 'youtube.com', 'youtu.be', 'tiktok.com', 'pinterest.com', 'threads.net', 'threads.com', 'wa.me', 't.me'].some(is)
    ? 'otherLinks' : null
}

export function typesOf(r: RawPlace): string[] {
  return unique([r.taxonomy?.primary, ...strings(r.taxonomy?.hierarchy), ...strings(r.taxonomy?.alternates), r.basic_category])
}

export function toListing(r: RawPlace, matchedBy: 'type' | 'name', term: string, from: { lat: number; lng: number }): Listing {
  const a = r.addresses?.[0] ?? {}
  const origins = (r.sources ?? []).filter((s: any) => s.dataset !== 'Overture')
  const lat = (r.bbox.ymin + r.bbox.ymax) / 2, lng = (r.bbox.xmin + r.bbox.xmax) / 2
  const l: Listing = {
    id: r.id, name: r.names.primary.trim(), type: r.taxonomy?.primary ?? r.basic_category ?? '', matchedBy, term,
    phones: unique(strings(r.phones).map(p => phone(p, a.country ?? ''))).sort((x, y) => +oldLine(x) - +oldLine(y)),
    emails: unique(strings(r.emails).map(email)),
    website: '', instagram: '', facebook: '', linkedin: '', otherLinks: [],
    address: (a.freeform ?? '').replace(/(?:\\n|\s)+/g, ' ').trim(), locality: a.locality ?? '', postcode: a.postcode ?? '', region: a.region ?? '', country: a.country ?? '',
    lat: +lat.toFixed(6), lng: +lng.toFixed(6), distanceKm: +distanceKm(from.lat, from.lng, lat, lng).toFixed(2),
    mapsLink: '', existence: +(r.confidence ?? 0).toFixed(2),
    closed: /closed/.test(r.operating_status ?? ''),
    source: unique(origins.map((s: any) => s.dataset)).join(', '),
    sourceDate: String(origins[0]?.update_time ?? '').slice(0, 10),
  }
  for (const s of [...strings(r.websites), ...strings(r.socials)].map(link)) {
    if (!s) continue
    const kind = socialKind(s)
    if (kind === 'otherLinks' || (!kind && isDirectory(s))) l.otherLinks = unique([...l.otherLinks, s])
    else if (kind) l[kind] ||= s
    else l.website ||= s
  }
  // Opens Google Maps on this business by its name and address. It is a search, not a saved Google listing.
  l.mapsLink = 'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent([l.name, l.address, l.locality, l.postcode].filter(Boolean).join(', '))
  return l
}

/** Indian landlines in the open data are mostly out of date: 8 of the 10 compared with Google Maps had changed. */
const oldLine = (p: string) => p.startsWith('+91') && /^FIXED_LINE/.test(parsePhoneNumberFromString(p)?.getType() ?? '')
const YEARS = 3 * 365 * 86_400_000

/**
 * Why an entry may be closed, moved or out of date. None when it is well supported, or when its own
 * website shows the same phone or email. The limits come from hand checks on Google Maps, see the README.
 */
export function doubts(l: Listing): string[] {
  const c = l.website_check
  if (c?.ok && (c.phoneOnSite || c.emailOnSite)) return []
  const out: string[] = []
  if (l.existence < 0.93) out.push('its existence score is low')
  if (!(l.phones.length || l.emails.length || l.website)) out.push('it lists no phone, email or website')
  if (c?.problemKind === 'nodomain') out.push('its web address no longer exists')
  if (l.phones.length && l.phones.every(oldLine)) out.push('it lists only a landline, and those are often old in India')
  if (l.sourceDate && Date.now() - Date.parse(l.sourceDate) > YEARS) out.push('it was not updated for three years')
  // An article about a treatment or dish is listed like a business now and then.
  if (/\/blogs?\//.test(l.website)) out.push('its website is an article')
  return out
}
export const doubtful = (l: Listing) => doubts(l).length > 0

/** A bare "Gym" or "Hotel" is not a business anyone can find. */
export const nameless = (l: Listing) => [l.type, l.term].some(t => wordsOf(l.name).join(' ') === wordsOf(t.replace(/_/g, ' ')).join(' '))

const key = (name: string) => plain(name).replace(/[^\p{L}\p{N}]+/gu, '')
function sameName(a: string, b: string) {
  const x = key(a), y = key(b)
  return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 6 && (x.startsWith(y) || y.startsWith(x))))
}

/** Joins records of one business: a matching name close by, or a little further with the same phone or website. */
export function mergeSame(list: Listing[]): Listing[] {
  const out: Listing[] = []
  const cells = new Map<string, Listing[]>()
  const cell = (l: Listing, dx = 0, dy = 0) => `${Math.floor(l.lat * 150) + dy}:${Math.floor(l.lng * 150) + dx}`
  for (const l of [...list].sort((a, b) => b.existence - a.existence)) {
    let twin: Listing | undefined
    for (let dx = -1; dx <= 1 && !twin; dx++) for (let dy = -1; dy <= 1 && !twin; dy++)
      twin = cells.get(cell(l, dx, dy))?.find(o => {
        if (!sameName(o.name, l.name)) return false
        const far = distanceKm(o.lat, o.lng, l.lat, l.lng)
        return far < 0.15 || (far < 0.6 && (o.phones.some(p => l.phones.includes(p)) || (!!o.website && o.website === l.website)))
      })
    if (!twin) {
      out.push(l)
      cells.set(cell(l), [...(cells.get(cell(l)) ?? []), l])
      continue
    }
    twin.phones = unique([...twin.phones, ...l.phones])
    twin.emails = unique([...twin.emails, ...l.emails])
    twin.otherLinks = unique([...twin.otherLinks, ...l.otherLinks])
    for (const k of ['website', 'instagram', 'facebook', 'linkedin', 'address', 'locality', 'postcode'] as const) twin[k] ||= l[k]
    twin.source = unique([...twin.source.split(', '), ...l.source.split(', ')]).join(', ')
    if (l.matchedBy === 'type') twin.matchedBy = 'type'
  }
  return out
}
