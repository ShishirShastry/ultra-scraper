import { describe, expect, it } from 'vitest'
import type { Listing, WebsiteCheck } from '../types'
import { choose, missing, NEW_COMPANY, plan, shortName, situation, whatsappText, write } from './emails'
import type { Company, Person } from './emails'
import { health, repeats, score, whatsapp, why } from './insight'
import { newOnes } from './local'
import { readSentence } from './plain'
import { gaps, nearby } from './rivals'
import { confirmedOnly } from './websites'

const make = (o: Partial<Listing> = {}): Listing => ({
  id: '1', name: 'Blue Lotus Dental', type: 'dental_clinic', matchedBy: 'type', term: 'Dentists', phones: ['+91 98765 43210'], emails: ['care@bluelotus.example'],
  website: 'https://bluelotus.example/', instagram: '', facebook: '', linkedin: '', otherLinks: [], address: '1 Main Rd', locality: 'Pune', postcode: '', region: '', country: 'IN',
  lat: 12.9702, lng: 77.6402, distanceKm: 0, mapsLink: '', existence: 0.98, closed: false, source: 'meta', sourceDate: '2026-12-01', ...o,
})
const check = (o: Partial<WebsiteCheck> = {}): WebsiteCheck => ({ url: 'https://bluelotus.example/', checkedAt: '', ok: true, problem: '', problemKind: '', seconds: 1, phoneReady: true, secure: true, year: 0,
  nameOnSite: true, phoneOnSite: true, emailOnSite: true, seenPhones: ['+91 98765 43210'], phones: [], emails: [{ value: 'care@bluelotus.example', page: 'https://bluelotus.example/contact' }], socials: [], ...o })
const company: Company = { id: 'c', ...NEW_COMPANY, name: 'Paper Kite Studio', intro: 'a small web studio', sender: 'Asha', email: 'hi@paperkite.example', address: '1 Test Lane', forSite: 'We build simple websites.', forSocial: 'We run social pages', forBetter: 'We improve bookings' }

describe('a sentence becomes a search', () => {
  const cases: [string, object][] = [
    ['gyms in Jaipur without a website', { typed: 'gyms', place: 'Jaipur', website: 'without', radius: 'all' }],
    ['Find me 50 cafes and bakeries near MG Road, Bengaluru with phone numbers', { typed: 'cafes, bakeries', place: 'MG Road, Bengaluru', needPhone: true, max: '50', radius: '2' }],
    ['dentists within 5 km of Bandra, Mumbai that have a website and email', { typed: 'dentists', place: 'Bandra, Mumbai', website: 'with', needEmail: true, radius: '5' }],
    ['top 1,000 restaurants in Pune and Nashik with no website', { typed: 'restaurants', place: 'Pune; Nashik', max: '1000', website: 'without' }],
    ['new salons in Delhi except Lakme', { typed: 'salons', place: 'Delhi', onlyNew: true, without: 'Lakme' }],
    ['hotels in New Delhi', { typed: 'hotels', place: 'New Delhi', onlyNew: false }],
    ['businesses like plumbers in Kochi who don’t have websites', { typed: 'plumbers', place: 'Kochi', website: 'without' }],
    ['show me all the gyms around Koramangala', { typed: 'gyms', place: 'Koramangala' }],
  ]
  for (const [text, want] of cases) it(text, () => expect(readSentence(text)).toMatchObject(want))
  it('says so when it is not a search', () => expect(readSentence('hello there')).toBe(null))
})

describe('leads', () => {
  it('names only the website problems that were seen', () => {
    expect(health(make({ website: '' })).state).toBe('none')
    expect(health(make()).state).toBe('unknown')
    expect(health(make({ website_check: check() }))).toEqual({ state: 'good', issues: [] })
    expect(health(make({ website_check: check({ phoneReady: false, secure: false, seconds: 6.2 }) })).issues.length).toBe(3)
    expect(health(make({ website_check: check({ ok: false, problemKind: 'nodomain' }) })).state).toBe('broken')
    expect(health(make({ website_check: check({ ok: false, problemKind: 'asked' }) })).state).toBe('unknown')
  })
  it('explains and scores a lead from the data', () => {
    expect(why(make({ website: '', instagram: 'https://instagram.com/made.up.for.tests' }), 7)).toBe('7 similar businesses within 500 m, no website found, has an Instagram link')
    const best = score(make({ website: '' })), fine = score(make({ instagram: 'x', website_check: check() }))
    expect(best.points).toBeGreaterThan(fine.points)
    expect(fine.reasons.reduce((n, r) => n + r[1], 0)).toBe(fine.points)
    expect(score(make({ website: '', website_check: check(), facebook: '' })).points).toBeLessThanOrEqual(100)
  })
  it('keeps only confirmed contacts', () => {
    const l = make({ phones: ['+91 98765 43210', '+91 90000 11111'], emails: ['care@bluelotus.example', 'old@mail.example'], website_check: check() })
    expect(confirmedOnly(l)).toMatchObject({ phones: ['+91 98765 43210'], emails: ['care@bluelotus.example'] })
    expect(confirmedOnly({ ...l, mail_check: { 'bluelotus.example': 'no' } })?.emails).toEqual([])
    expect(confirmedOnly(make())).toBe(null)
    expect(confirmedOnly(make({ website_check: check({ nameOnSite: false, phoneOnSite: false, seenPhones: [] }) }))).toBe(null)
  })
  it('finds repeats, what is new, and mobiles for WhatsApp', () => {
    const a = make(), b = make({ id: '2', name: 'Other', phones: ['+91 98765 43210'], emails: [], website: '' }), c = make({ id: '3', name: 'Third', phones: [], emails: [], website: '' })
    expect([...repeats([a, b, c])]).toEqual(['2'])
    expect(newOnes([a, b, c], [['1', 'x', 0, 0], ['9', 'third', 12.9703, 77.6403]]).map(l => l.id)).toEqual(['2'])
    expect(whatsapp(a)).toEqual({ number: '919876543210', sure: false })
    expect(whatsapp(make({ phones: ['+91 80 2345 6789'] }))).toBe(null)
    expect(whatsapp(make({ otherLinks: ['https://wa.me/919000011111'] }))).toEqual({ number: '919000011111', sure: true })
  })
  it('counts competitors and finds real gaps only', () => {
    const near = nearby([make(), make({ id: '2', lat: 12.972 }), make({ id: '3', lat: 12.99 }), make({ id: '4', term: 'Cafes' })])
    expect([near.get('1'), near.get('3'), near.get('4')]).toEqual([1, 0, 0])
    expect(gaps({ '0:0': [90, 0], '0:1': [50, 1], '9:9': [60, 0], '20:20': [3, 0] }).map(g => g.square)).toEqual(['9:9'])
  })
})

describe('emails', () => {
  const many = Array.from({ length: 60 }, (_, i) => make({ id: 'id' + i, name: `Clinic ${i} Care`, emails: [`a${i}@c${i}.example`], website: '' }))
  it('writes a different first email to everyone, with sender, address and a way out', () => {
    const texts = many.map((l, i) => write(l, company, 0, i))
    expect(new Set(texts.map(t => t.body)).size).toBe(60)
    for (const [i, t] of texts.entries()) {
      if (i) expect(t.body.split('\n')[2]).not.toBe(texts[i - 1].body.split('\n')[2])
      expect(t.body).toContain('1 Test Lane')
      expect(t.body).toContain('no thanks')
      expect(t.subject + t.body).not.toMatch(/undefined|\{|\}|^Re:|\.\./)
    }
  })
  it('says what was found, and nothing else', () => {
    expect(write(make({ website: '' }), company).body).toMatch(/could not find a website|no website of your own/)
    expect(write(make({ website_check: check({ phoneReady: false }) }), company).body).toContain('isn’t set up for phone screens')
    expect(situation(make({ website_check: check() }))).toBe('social')
    expect(write(make(), company).body).not.toMatch(/could not find|I opened/)
    for (const s of [1, 2]) expect(write(make(), company, s).body).toContain('no thanks')
    expect(whatsappText(make({ website: '' }), undefined)).not.toMatch(/undefined|I’m/)
  })
  it('shortens long listing names', () => {
    expect(shortName('Blue Lotus | Best Dentist in Pune')).toBe('Blue Lotus')
    expect(shortName('BLUE LOTUS DENTAL')).toBe('Blue Lotus Dental')
    expect(shortName('JK')).toBe('JK')
  })
  it('writes once per address and never to those who said no', () => {
    const list = [make({ website_check: check() }), make({ id: '2', website_check: check() }), make({ id: '3', emails: ['x@stop.example'] }), make({ id: '4', emails: [] }), make({ id: '5', emails: ['b@dead.example'], mail_check: { 'dead.example': 'no' } })]
    const { people, left } = choose(list, { confirmedOnly: false, never: ['stop.example'], already: [] })
    expect(people.map(p => p.id)).toEqual(['1'])
    expect(left).toEqual({ noEmail: 1, cannot: 1, unconfirmed: 0, repeat: 1, never: 1 })
    expect(choose([make()], { confirmedOnly: true, never: [], already: [] }).left.unconfirmed).toBe(1)
    expect(missing({ ...company, address: ' ' })).toEqual(['a postal address'])
  })
  it('keeps to the daily limit, working days and hours, and stops after a reply', () => {
    const people: Person[] = many.map(l => ({ id: l.id, listing: l, email: l.emails[0], confirmed: true, state: 'ready', edited: {} }))
    people[0].state = 'replied'; people[1].state = 'stopped'; people[2].state = 'draft'
    const slots = plan({ people, perDay: 25, gentle: true, followUps: 2, start: '2026-12-25', saturdays: false })
    expect(slots.length).toBe(57 * 3)
    expect(slots.some(s => s.person < 3)).toBe(false)
    const days = new Map<string, number>()
    for (const s of slots) { days.set(s.at.toDateString(), (days.get(s.at.toDateString()) ?? 0) + 1); expect(s.at.getDay() % 6).not.toBe(0); expect(s.at.getHours()).toBeGreaterThanOrEqual(10); expect(s.at.getHours()).toBeLessThan(17) }
    expect([...days.values()][0]).toBe(20)
    expect(Math.max(...days.values())).toBe(25)
    for (const p of [3, 30]) { const mine = slots.filter(s => s.person === p); expect(mine.map(s => s.step)).toEqual([0, 1, 2]); expect(+mine[1].at - +mine[0].at).toBeGreaterThanOrEqual(3.5 * 86_400_000) }
  })
})
