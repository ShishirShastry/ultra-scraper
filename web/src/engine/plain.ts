import type { Form } from '../types'

/** Turns a sentence such as "50 gyms in Jaipur without a website" into a filled-in search. Works by rules, on this device. */
export function readSentence(text: string): Partial<Form> | null {
  let s = ' ' + text.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '') + ' '
  const out: Partial<Form> = { website: 'any', needPhone: false, needEmail: false, onlyNew: false, radius: 'all', max: '100', terms: [], without: '' }
  const take = (r: RegExp) => { const m = s.match(r); if (m) s = s.replace(r, ' '); return m }
  const SITE = '(?:an? |any |their own |own )?web ?sites?'
  const away = take(/\b(?:within|in a radius of|under|up to) (\d+(?:\.\d+)?) ?(km|kms|kilomet(?:er|re)s?|m|met(?:er|re)s?|miles?)\b(?: (?:of|from|around|near))?/i)
  if (away) {
    const km = +away[1] * (/^mi/i.test(away[2]) ? 1.6 : /^(m|met)/i.test(away[2]) ? 0.001 : 1)
    out.radius = String([1, 2, 5, 10, 20].find(k => k >= km - 0.01) ?? 20)
    s = s.replace(/ {2,}/, ' in ')
  }
  const without = take(/,? ?\b(?:except|excluding|but not|not including|leave out|leaving out) (.+?)(?= (?:in|near|around|with|without|that) |$)/i)
  if (without) out.without = without[1].trim()
  if (take(new RegExp(`,? ?\\b(?:(?:and|but|that|who|which) )*(?:without|with no|have no|has no|having no|no|don['’]?t have|do not have|doesn['’]?t have|does not have|lacking) ${SITE}\\b`, 'i'))) out.website = 'without'
  const WITH = "(?:(?:and|that|who|which) )*(?:with|have|has|having|and)"
  const wants: [RegExp, () => void][] = [
    [new RegExp(`,? ?\\b${WITH} ${SITE}\\b`, 'i'), () => { out.website = 'with' }],
    [new RegExp(`,? ?\\b${WITH} (?:an? |their )?(?:e-?mail)(?: address)?(?:es|s)?(?: ids?)?\\b`, 'i'), () => { out.needEmail = true }],
    [new RegExp(`,? ?\\b${WITH} (?:an? |their )?(?:phones?|mobiles?|contact)(?: numbers?)?\\b`, 'i'), () => { out.needPhone = true }],
  ]
  for (let again = true; again;) { again = false; for (const [r, go] of wants) if (take(r)) { go(); again = true } }
  s = s.replace(/^ (?:(?:please|can you|could you|i need|i want|i am looking for|i'm looking for|looking for|find me|find|show me|show|get me|get|give me|list|search for|search|scrape|all|the|some|me|a list of) )+/i, ' ')
  const many = take(/ (?:top |first |up to |at most |about )?(\d{1,3}(?:,\d{3})+|\d{1,5}) (?=\D)/i)
  if (many) {
    const n = +many[1].replace(/,/g, '')
    out.max = String([25, 50, 100, 250, 500, 1000, 5000].find(k => k >= n) ?? 5000)
  }
  const at = s.match(/^(.*?) (in and around|in|near|around|at|across|from|close to|next to) (.+)$/i)
  if (!at) return null
  const what = at[1].replace(/^[\s,]+|[\s,]+$/g, '').replace(/^(?:businesses|places|shops) (?:like|such as) /i, '')
  const where = at[3].replace(/^the /i, '').replace(/[\s,]+$/, '').trim()
  if (!what || !where) return null
  const fresh = what.replace(/^(?:only )?new(?:ly listed)? /i, '')
  if (fresh !== what) out.onlyNew = true
  if (/near|close|next/i.test(at[2]) && !away) out.radius = '2'
  out.typed = fresh.split(/\s*(?:,|&|\+|\band\b|\bor\b)\s*/i).map(t => t.trim()).filter(Boolean).join(', ')
  out.place = where.split(/\s*(?:;|\band\b|\bor\b)\s*/i).join('; ')
  return out
}
