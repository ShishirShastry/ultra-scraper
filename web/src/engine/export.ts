import type { Listing, Run } from '../types'
import { doubtful } from './clean'
import { health, HEALTH, score, whatsapp, why } from './insight'
import { nearby } from './rivals'
import { label } from './terms'
import { pageWith, phoneConfirmed, takesMail, VERDICTS, verdict } from './websites'

export type Format = 'xlsx' | 'csv' | 'pdf' | 'docx' | 'json'
const CREDIT = 'Listings: Overture Maps Foundation, overturemaps.org (Meta, Microsoft, Foursquare and others). Area search: OpenStreetMap contributors.'

const where = (l: Listing, kind: 'emails' | 'phones') => {
  const pages = (l.website_check?.[kind] ?? []).map(v => v.page)
  return [...new Set(pages)].join(' ')
}
const day = (s: string) => s.slice(0, 10)

type Column = [title: string, width: number, value: (l: Listing, run: Run, near: Map<string, number>) => string | number]
const MAIL = { yes: 'Domain takes mail', no: 'Domain can’t receive mail', '': 'Not clear' }
const COLUMNS: Column[] = [
  ['Name', 34, l => l.name],
  ['Type', 22, l => label(l.type)],
  ['Searched for', 16, l => l.term],
  ['Phone', 20, l => l.phones[0] ?? ''],
  ['Phone confirmed', 17, l => !l.phones.length ? '' : phoneConfirmed(l, l.phones[0]) ? 'On its website' : 'Not confirmed'],
  ['Other phones', 24, l => l.phones.slice(1).join(', ')],
  ['Email', 32, l => l.emails[0] ?? ''],
  ['Email confirmed', 17, l => !l.emails.length ? '' : pageWith(l, 'emails', l.emails[0]) ? 'On its website' : 'Not confirmed'],
  ['Mail check', 22, l => l.emails[0] && l.mail_check ? MAIL[takesMail(l, l.emails[0])] : ''],
  ['Other emails', 30, l => l.emails.slice(1).join(', ')],
  ['Website', 34, l => l.website],
  ['Website health', 16, l => HEALTH[health(l).state]],
  ['Website problems', 40, l => health(l).state === 'none' ? '' : health(l).issues.join('. ')],
  ['Why this lead', 48, (l, _, near) => why(l, near.get(l.id))],
  ['Lead score', 11, l => score(l).points],
  ['WhatsApp', 30, l => { const w = whatsapp(l); return w ? 'https://wa.me/' + w.number : '' }],
  ['Instagram', 30, l => l.instagram],
  ['Facebook', 30, l => l.facebook],
  ['LinkedIn', 30, l => l.linkedin],
  ['Other links', 30, l => l.otherLinks.join(' ')],
  ['Address', 42, l => l.address],
  ['City', 18, l => l.locality],
  ['Postcode', 11, l => l.postcode],
  ['State', 9, l => l.region],
  ['Country', 9, l => l.country],
  ['Latitude', 12, l => l.lat],
  ['Longitude', 12, l => l.lng],
  ['Google Maps', 30, l => l.mapsLink],
  ['Website check', 28, l => VERDICTS[verdict(l)]],
  ['Contacts also found on', 34, l => [...new Set([where(l, 'emails'), where(l, 'phones')])].filter(Boolean).join(' ')],
  ['Status', 12, l => l.closed ? 'Closed' : doubtful(l) ? 'Doubtful' : 'Listed'],
  ['Existence score', 14, l => l.existence],
  ['Data source', 16, l => l.source],
  ['Source updated', 14, l => l.sourceDate],
  ['Collected on', 13, (_, run) => day(run.startedAt)],
]

export const COLUMN_NAMES = COLUMNS.map(c => c[0])
/** `hidden` names the columns to leave out of Excel and CSV files. */
export function table(run: Run, hidden: string[] = []) {
  const near = nearby(run.listings), columns = COLUMNS.filter(c => !hidden.includes(c[0]))
  return { columns, titles: columns.map(c => c[0]), rows: run.listings.map(l => columns.map(c => c[2](l, run, near))) }
}

/** The same facts as plain records, for n8n and other programs. */
export function records(run: Run) {
  const near = nearby(run.listings)
  return run.listings.map(l => ({
    id: l.id, name: l.name, type: label(l.type), searchedFor: l.term, phone: l.phones[0] ?? '', phones: l.phones, phoneConfirmed: !!l.phones[0] && phoneConfirmed(l, l.phones[0]),
    email: l.emails[0] ?? '', emails: l.emails, emailConfirmed: !!l.emails[0] && !!pageWith(l, 'emails', l.emails[0]), domainTakesMail: l.emails[0] ? takesMail(l, l.emails[0]) : '',
    website: l.website, websiteHealth: HEALTH[health(l).state], websiteProblems: health(l).issues, instagram: l.instagram, facebook: l.facebook, linkedin: l.linkedin,
    address: l.address, city: l.locality, postcode: l.postcode, region: l.region, country: l.country, lat: l.lat, lng: l.lng, googleMaps: l.mapsLink,
    whyThisLead: why(l, near.get(l.id)), leadScore: score(l).points, doubtful: doubtful(l), source: l.source, sourceUpdated: l.sourceDate, collectedOn: day(run.startedAt),
  }))
}

/** Stops spreadsheet programs from running a business name as a formula. */
const safe = (v: string | number) => typeof v === 'string' && /^[=@\-\t\r]|^\+(?![\d ()-]+(,|$))/.test(v) ? "'" + v : v

export function csv(run: Run, hidden: string[] = []) {
  const cell = (v: string | number) => {
    const s = String(safe(v))
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const { titles, rows } = table(run, hidden)
  return '\ufeff' + [titles, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

export async function xlsx(run: Run, hidden: string[] = []): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs')
  const book = new ExcelJS.Workbook()
  book.creator = 'Ultra Scraper'
  const sheet = book.addWorksheet('Businesses', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] })
  const { rows, titles, columns } = table(run, hidden)
  sheet.columns = columns.map(([header, width]) => ({ header, width }))
  for (const r of rows) {
    const row = sheet.addRow(r)
    row.alignment = { vertical: 'top' }
    r.forEach((v, i) => {
      const cell = row.getCell(i + 1)
      const url = titles[i] === 'Email' && v ? 'mailto:' + v : typeof v === 'string' && /^https?:\/\/\S+$/.test(v) ? v : ''
      if (url) {
        cell.value = { text: titles[i] === 'Google Maps' ? 'Open map' : String(v), hyperlink: url }
        cell.font = { color: { argb: 'FF2B1FE0' }, underline: true }
      }
    })
  }
  const head = sheet.getRow(1)
  head.height = 24
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  head.alignment = { vertical: 'middle' }
  head.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B1FE0' } } })
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } }
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  const about = book.addWorksheet('About')
  about.columns = [{ width: 18 }, { width: 100 }]
  about.addRows([['Search', run.title], ['Collected', new Date(run.startedAt).toLocaleString()], ['Businesses', run.listings.length],
    ['Map release', run.release], ['Empty cells', 'Nothing was found. Ultra Scraper never fills a gap with a guess.'],
    ['Lead score', '0 to 100: how surely you can reach the business, and how much a website or social page could help it.'],
    ['Mail check', 'Whether the email’s domain is set up to receive mail. It does not prove that the mailbox itself exists.'],
    ['Existence score', '0 to 1, as published with the open data: how likely the business exists. It does not rate the phone or email.'], ['Source', CREDIT]])
  about.getColumn(1).font = { bold: true }
  return book.xlsx.writeBuffer() as Promise<ArrayBuffer>
}

const place = (l: Listing) => [l.address, l.locality, l.postcode].filter(Boolean).join(', ')
const socials = (l: Listing) => ([['Instagram', l.instagram], ['Facebook', l.facebook], ['LinkedIn', l.linkedin]] as const).filter(s => s[1])
const host = (url: string) => new URL(url).hostname.replace(/^www\./, '')
const intro = (run: Run) => `${run.listings.length} businesses, collected ${new Date(run.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. An empty space means nothing was found.`

export async function docx(run: Run): Promise<Blob> {
  const d = await import('docx')
  const text = (s: string, o: object = {}) => new d.TextRun({ text: s, size: 17, font: 'Calibri', ...o })
  const link = (s: string, url: string) => new d.ExternalHyperlink({ link: url, children: [text(s, { color: '2B1FE0', underline: {} })] })
  const lines = (parts: any[][]) => (parts.length ? parts : [[]]).map(children => new d.Paragraph({ children, spacing: { after: 20 } }))
  const widths = [3700, 3600, 2200, 3300, 2300]
  const cell = (i: number, parts: any[][], head = false) => new d.TableCell({
    children: lines(parts), width: { size: widths[i], type: d.WidthType.DXA }, margins: { top: 70, bottom: 70, left: 100, right: 100 },
    shading: head ? { type: d.ShadingType.CLEAR, fill: '2B1FE0', color: 'auto' } : undefined,
  })
  const line = { style: d.BorderStyle.SINGLE, size: 4, color: 'D9DAE8' }
  const none = { style: d.BorderStyle.NONE, size: 0, color: 'auto' }
  const doc = new d.Document({
    creator: 'Ultra Scraper', title: run.title,
    sections: [{
      properties: { page: { size: { orientation: d.PageOrientation.LANDSCAPE, width: 11906, height: 16838 }, margin: { top: 850, bottom: 850, left: 850, right: 850 } } },
      footers: { default: new d.Footer({ children: [new d.Paragraph({ children: [text(CREDIT + '  Page ', { size: 14, color: '66678A' }), new d.TextRun({ children: [d.PageNumber.CURRENT], size: 14, color: '66678A' })] })] }) },
      children: [
        new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, children: [text(run.title, { size: 36, bold: true, color: '14133A' })] }),
        new d.Paragraph({ spacing: { after: 200 }, children: [text(intro(run), { size: 20, color: '66678A' })] }),
        new d.Table({
          columnWidths: widths, layout: d.TableLayoutType.FIXED, width: { size: 15100, type: d.WidthType.DXA },
          borders: { top: line, bottom: line, left: none, right: none, insideHorizontal: line, insideVertical: none },
          rows: [
            new d.TableRow({ tableHeader: true, children: ['Business', 'Address', 'Phone', 'Email', 'Links'].map((t, i) => cell(i, [[text(t, { bold: true, color: 'FFFFFF' })]], true)) }),
            ...run.listings.map(l => new d.TableRow({
              cantSplit: true, children: [
                cell(0, [[text(l.name, { bold: true })], [text(label(l.type), { color: '66678A' })]]),
                cell(1, [[text(place(l))], [link('Open in Google Maps', l.mapsLink)]]),
                cell(2, l.phones.slice(0, 3).map(p => [text(p)])),
                cell(3, l.emails.slice(0, 3).map(e => [link(e, 'mailto:' + e)])),
                cell(4, [...(l.website ? [[link(host(l.website), l.website)]] : []), ...socials(l).map(([n, u]) => [link(n, u)])]),
              ],
            })),
          ],
        }),
      ],
    }],
  })
  return d.Packer.toBlob(doc)
}

const FONTS = import.meta.glob('/node_modules/@expo-google-fonts/noto-sans*/{400Regular,700Bold}/*.ttf', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>
const SCRIPTS: [name: string, folder: string, range: RegExp][] = [
  ['Devanagari', 'devanagari', /[\u0900-\u097f]/], ['Bengali', 'bengali', /[\u0980-\u09ff]/], ['Gurmukhi', 'gurmukhi', /[\u0a00-\u0a7f]/],
  ['Gujarati', 'gujarati', /[\u0a80-\u0aff]/], ['Tamil', 'tamil', /[\u0b80-\u0bff]/], ['Telugu', 'telugu', /[\u0c00-\u0c7f]/],
  ['Kannada', 'kannada', /[\u0c80-\u0cff]/], ['Malayalam', 'malayalam', /[\u0d00-\u0d7f]/],
]
const LATIN = /[\u0000-\u058f\u1e00-\u20cf\u2100-\u214f\u2190-\u22ff]/

/** Splits a text so that each Indian script is set in its own font. */
export function runs(s: string): { text: string; font?: string }[] {
  const out: { text: string; font?: string }[] = []
  for (const c of s) {
    const last = out.at(-1)
    const joiner = /[\u200c\u200d]/.test(c)
    const font = joiner ? last?.font : SCRIPTS.find(x => x[2].test(c))?.[0]
    if (last && (last.font === font || (c === ' ' && last.font))) last.text += c
    else out.push({ text: c, font })
  }
  return out
}
/** Names in scripts this PDF has no letters for, such as Chinese or Arabic. */
export const unprintable = (run: Run) => run.listings.filter(l => [...l.name + place(l)].some(c =>
  !LATIN.test(c) && !SCRIPTS.some(x => x[2].test(c)) && !/\p{Extended_Pictographic}|[\ufe0f\u200c\u200d]/u.test(c))).length

export async function pdf(run: Run, load = async (url: string) => (await fetch(url)).arrayBuffer()): Promise<Blob> {
  const pdfMake: any = (await import('pdfmake/build/pdfmake')).default
  const all = run.title + run.listings.map(l => l.name + place(l)).join('')
  const need: [string, string][] = [['Noto', 'noto-sans'], ...SCRIPTS.filter(s => s[2].test(all)).map(s => [s[0], 'noto-sans-' + s[1]] as [string, string])]
  const fonts: Record<string, object> = {}
  for (const [font, folder] of need) {
    const files: string[] = []
    for (const weight of ['400Regular', '700Bold']) {
      const path = Object.keys(FONTS).find(p => p.includes(`/${folder}/${weight}/`))!
      const bytes = new Uint8Array(await load(await FONTS[path]()))
      let bin = ''
      for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768))
      const name = `${font}-${weight}.ttf`
      pdfMake.addVirtualFileSystem({ [name]: btoa(bin) })
      files.push(name)
    }
    fonts[font] = { normal: files[0], bold: files[1], italics: files[0], bolditalics: files[1] }
  }
  pdfMake.addFonts(fonts)
  const link = (text: string, url: string) => ({ text, link: url, color: '#2B1FE0' })
  // Long addresses and emails get invisible break points so they stay inside their column.
  const soft = (s: string) => s.replace(/([@._/-])/g, '$1\u200b')
  const doc = {
    pageSize: 'A4', pageOrientation: 'landscape', pageMargins: [34, 34, 34, 40],
    info: { title: run.title, creator: 'Ultra Scraper' },
    defaultStyle: { font: 'Noto', fontSize: 8, color: '#14133A', lineHeight: 1.15 },
    footer: (page: number, pages: number) => ({ margin: [34, 12, 34, 0], fontSize: 6.5, color: '#66678A', columns: [{ width: '*', text: CREDIT }, { width: 50, alignment: 'right', text: `${page} / ${pages}` }] }),
    content: [
      { text: runs(run.title), fontSize: 17, bold: true },
      { text: intro(run), color: '#66678A', fontSize: 9, margin: [0, 2, 0, 12] },
      {
        table: {
          headerRows: 1, dontBreakRows: true, widths: [170, '*', 98, 160, 104],
          body: [
            ['Business', 'Address', 'Phone', 'Email', 'Links'].map(text => ({ text, bold: true, color: 'white', fillColor: '#2B1FE0' })),
            ...run.listings.map(l => [
              { stack: [{ text: runs(l.name), bold: true }, { text: label(l.type), color: '#66678A' }] },
              { stack: [{ text: runs(place(l)) }, link('Open in Google Maps', l.mapsLink)] },
              { stack: l.phones.slice(0, 3) },
              { stack: l.emails.slice(0, 3).map(e => link(soft(e), 'mailto:' + e)) },
              { stack: [...(l.website ? [link(soft(host(l.website)), l.website)] : []), ...socials(l).map(([n, u]) => link(n, u))] },
            ]),
          ],
        },
        layout: { hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => '#D9DAE8', paddingTop: () => 5, paddingBottom: () => 5, paddingLeft: () => 6, paddingRight: () => 6 },
      },
    ],
  }
  return pdfMake.createPdf(doc).getBlob()
}

export async function makeFile(run: Run, format: Format, hidden: string[] = []): Promise<Blob> {
  if (format === 'csv') return new Blob([csv(run, hidden)], { type: 'text/csv;charset=utf-8' })
  if (format === 'json') return new Blob([JSON.stringify({ title: run.title, collected: run.startedAt, mapRelease: run.release, source: CREDIT, businesses: records(run) }, null, 2)], { type: 'application/json' })
  if (format === 'xlsx') return new Blob([await xlsx(run, hidden)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  return format === 'docx' ? docx(run) : pdf(run)
}

export const fileName = (run: Run, format: Format) =>
  `${run.title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)} ${day(run.startedAt)}.${format}`
