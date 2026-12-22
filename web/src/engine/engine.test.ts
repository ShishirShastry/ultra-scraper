import { describe, expect, it } from 'vitest'
import type { Listing, Run, WebsiteCheck } from '../types'
import { doubtful, email, link, nameless, mergeSame, phone, toListing } from './clean'
import { csv, runs } from './export'
import { around, bestFirst, contains, readPosition, toArea } from './geo'
import { matches, understand } from './terms'
import { addFindings, verdict } from './websites'

const raw = (o: object = {}) => ({
  id: '1', names: { primary: 'Blue Lotus Dental' }, bbox: { xmin: 77.64, xmax: 77.64, ymin: 12.97, ymax: 12.97 }, confidence: 0.95,
  phones: ['+919876543210'], emails: ['care@bluelotus.example'], websites: ['http://bluelotus.example/?utm_source=x'], socials: ['https://www.facebook.com/made.up.for.tests'],
  addresses: [{ freeform: '1 Main Rd', locality: 'Bengaluru', postcode: '560038', region: 'IN-KA', country: 'IN' }],
  taxonomy: { primary: 'dental_clinic', hierarchy: ['health_care', 'dental_clinic'] }, sources: [{ dataset: 'meta', update_time: '2026-12-07T00:00:00Z' }], ...o,
})
const make = (o: object = {}, change: Partial<Listing> = {}): Listing => ({ ...toListing(raw(o), 'type', 'Dentists', { lat: 12.97, lng: 77.64 }), ...change })
const check = (o: Partial<WebsiteCheck>): WebsiteCheck => ({
  url: 'https://bluelotus.example/', checkedAt: '', ok: true, problem: '', nameOnSite: true, phoneOnSite: false, emailOnSite: false,
  emails: [{ value: 'desk@bluelotus.example', page: 'https://bluelotus.example/contact' }], phones: [], socials: [{ value: 'https://instagram.com/made.up.for.tests', page: '' }], ...o,
})

describe('nothing made up', () => {
  it('drops numbers, emails and links that cannot be real', () => {
    expect(phone('+91 12345', 'IN')).toBe('')
    expect(phone('098765 43210', 'IN')).toBe('+91 98765 43210')
    expect(email('name@example.com')).toBe('')
    expect(email('logo@2x.png')).toBe('')
    expect(link('http://www.nodot/')).toBe('')
    expect(link('https://somewhere.business.site/')).toBe('')
  })
  it('keeps a business without a website and leaves the gaps empty', () => {
    const l = make({ websites: null, emails: [''], socials: null })
    expect([l.website, l.emails, l.facebook, l.phones]).toEqual(['', [], '', ['+91 98765 43210']])
  })
  it('does not call a directory page the business’s own website', () => {
    const l = make({ websites: ['https://www.practo.com/x'] })
    expect(l.website).toBe('')
    expect(l.otherLinks).toEqual(['https://www.practo.com/x'])
  })
  it('takes contacts from a website only when it is about this business', () => {
    expect(addFindings(make(), check({})).emails).toEqual(['desk@bluelotus.example', 'care@bluelotus.example'])
    const other = addFindings(make(), check({ nameOnSite: false }))
    expect(other.emails).toEqual(['care@bluelotus.example'])
    expect(other.instagram).toBe('')
    expect(verdict(other)).toBe('different')
  })
})

describe('doubtful entries', () => {
  it('trusts strong listings, or ones their own website confirms', () => {
    expect(doubtful(make())).toBe(false)
    expect(doubtful(make({ confidence: 0.77 }))).toBe(true)
    expect(doubtful(make({ phones: ['+918023456789'] }))).toBe(true)
    expect(doubtful(make({ phones: ['+918023456789', '+919876543210'] }))).toBe(false)
    expect(doubtful(make({ sources: [{ dataset: 'x', update_time: '2020-01-01' }] }))).toBe(true)
    expect(doubtful(make({ confidence: 0.95, phones: null, emails: null, websites: null }))).toBe(true)
    expect(doubtful(addFindings(make({ confidence: 0.77 }), check({ phoneOnSite: true })))).toBe(false)
  })
  it('drops entries that are only called by their type', () => {
    expect(nameless(make({ names: { primary: 'Dentist' } }))).toBe(true)
    expect(nameless(make())).toBe(false)
  })
})

describe('matching', () => {
  it('understands everyday words and plurals', () => {
    expect(matches(understand('dentists'), 'Smile', ['dental_clinic'])).toBe('type')
    expect(matches(understand('Restaurants'), 'Truffles', ['restaurant', 'burger_restaurant'])).toBe('type')
    expect(matches(understand('Clothing stores'), 'X', ['clothing_store'])).toBe('type')
    expect(matches(understand('cafes'), 'The Pet Cafe', ['pet_store'])).toBe('name')
    expect(matches(understand('cafes'), 'Cafeteria Supplies', ['b2b_service'])).toBe(null)
  })
  it('has types for every ready-made category', () => {
    for (const p of ['Restaurants', 'Cafes', 'Pubs', 'Gyms', 'Hotels', 'Salons', 'Dentists', 'Doctors', 'Pharmacies', 'Schools', 'Real estate', 'Lawyers', 'Clothing stores', 'Supermarkets', 'Bakeries', 'Car repair'])
      expect(understand(p).types.size, p).toBeGreaterThan(0)
  })
  it('joins two records of one business but not two branches', () => {
    const near = make({ id: '2', names: { primary: 'BLUE LOTUS DENTAL' }, phones: ['+918023456789'] })
    const far = make({ id: '3', bbox: { xmin: 77.7, xmax: 77.7, ymin: 12.99, ymax: 12.99 } })
    const out = mergeSame([make(), near, far])
    expect(out.length).toBe(2)
    expect(out[0].phones.length).toBe(2)
  })
})

describe('area', () => {
  it('reads positions and pasted links', () => {
    expect(readPosition('12.97, 77.64')).toEqual({ lat: 12.97, lng: 77.64 })
    expect(readPosition('https://www.google.com/maps/place/X/@12.9,77.6,17z/data=!3d12.971!4d77.641')).toEqual({ lat: 12.971, lng: 77.641 })
    expect(readPosition('Indiranagar')).toBe(null)
  })
  it('prefers a real boundary and sizes a bare point sensibly', () => {
    const at = (type: string, shape: string, size: number, lat = 12.97) => ({ lat: String(lat), lon: '77.64', addresstype: type, display_name: type, geojson: { type: shape, coordinates: [] }, boundingbox: [lat - size, lat + size, 77, 78].map(String) })
    const list = bestFirst([at('suburb', 'Point', 0.02), at('suburb', 'Polygon', 0.01), at('railway', 'Point', 0.01)])
    expect(list.map(r => r.geojson.type)).toEqual(['Polygon', 'Point'])
    expect(toArea(at('city', 'Point', 0.16)).radiusKm).toBe(18)
    expect(toArea(at('suburb', 'Point', 0.02)).radiusKm).toBe(2)
  })
  it('respects the radius, the boundary and its holes', () => {
    expect(contains(around(12.97, 77.64, 1, ''), 12.975, 77.64)).toBe(true)
    expect(contains(around(12.97, 77.64, 1, ''), 12.99, 77.64)).toBe(false)
    const ring = (a: number, b: number) => [[a, a], [b, a], [b, b], [a, b], [a, a]]
    const area = toArea({ lat: '5', lon: '5', boundingbox: ['0', '10', '0', '10'], display_name: 'X', geojson: { type: 'Polygon', coordinates: [ring(0, 10), ring(4, 6)] } })
    expect([contains(area, 2, 2), contains(area, 5, 5), contains(area, 11, 2)]).toEqual([true, false, false])
  })
})

describe('files', () => {
  const run: Run = { id: '', title: 'T', startedAt: '2026-12-22T10:00:00Z', finishedAt: '', status: 'done', message: '', release: '', listings: [make({}, { name: '=HYPERLINK("x")', address: 'A, "B"' })] }
  it('writes safe, readable CSV', () => {
    const text = csv(run)
    expect(text.startsWith('\ufeffName,')).toBe(true)
    expect(text).toContain(`"'=HYPERLINK(""x"")"`)
    expect(text).toContain(',+91 98765 43210,')
  })
  it('sets Indian scripts in their own font', () => {
    expect(runs('Cafe ನಮ್ಮ हॉ').map(r => r.font)).toEqual([undefined, 'Kannada', 'Devanagari'])
  })
})
