import categories from '../categories.json'

const DENTAL = ['dental_clinic', 'general_dentistry', 'cosmetic_dentistry', 'pediatric_dentistry', 'orthodontics', 'orthodontist', 'dental_hygiene']
const ESTATE = ['real_estate_agent', 'real_estate_service']
const TUTOR = ['tutoring_service', 'private_tutor', 'computer_coaching']

/** Everyday words, and the open data's own names for those types of business. */
const WORDS: Record<string, string[]> = {
  restaurant: ['restaurant'], bar: ['bar', 'pub'], pub: ['pub', 'gastropub', 'bar'], bakery: ['bakery'],
  dentist: DENTAL, dental: DENTAL, 'dental clinic': DENTAL,
  doctor: ['doctors_office', 'primary_care_or_general_clinic'],
  clinic: ['primary_care_or_general_clinic', 'outpatient_care_facility', 'doctors_office'],
  chemist: ['pharmacy'], 'medical store': ['pharmacy'], pharmacy: ['pharmacy'],
  lawyer: ['attorney_or_law_firm', 'legal_service'], advocate: ['attorney_or_law_firm', 'legal_service'], 'law firm': ['attorney_or_law_firm'],
  'chartered accountant': ['accountant'],
  gym: ['gym', 'fitness_studio'], fitness: ['gym', 'fitness_studio', 'fitness_trainer'],
  salon: ['beauty_salon', 'hair_salon', 'nail_salon'], 'beauty parlour': ['beauty_salon'], barber: ['barber', 'barber_shop', 'hair_salon'],
  cafe: ['cafe', 'coffee_shop'], 'coffee shop': ['cafe', 'coffee_shop'],
  'real estate': ESTATE, 'estate agent': ESTATE, 'real estate agent': ESTATE, 'property dealer': ESTATE,
  'coaching centre': TUTOR, 'coaching center': TUTOR, tuition: TUTOR, tutor: TUTOR,
  college: ['college_university'], university: ['college_university'], school: ['school'],
  supermarket: ['grocery_store', 'superstore'], kirana: ['grocery_store', 'convenience_store'],
  'clothes shop': ['clothing_store'], boutique: ['boutique', 'clothing_store'],
  jeweller: ['jewelry_store'], jeweler: ['jewelry_store'], jewellery: ['jewelry_store'],
  'mobile shop': ['mobile_phone_store'], optician: ['eyewear_store', 'optometrist', 'vision_or_eye_care_clinic'],
  plumber: ['plumbing'], 'interior designer': ['interior_design'], architect: ['architect', 'architectural_designer'],
  photographer: ['photography_service', 'event_photography_service', 'session_photography_service'],
  'event planner': ['party_and_event_planning', 'wedding_planning'], 'wedding planner': ['wedding_planning'],
  'travel agent': ['travel_agent', 'travel_service'], 'travel agency': ['travel_agent', 'travel_service'],
  'car repair': ['automotive_repair'], garage: ['automotive_repair'], mechanic: ['automotive_repair'],
  'car showroom': ['auto_dealer'], 'car dealer': ['auto_dealer', 'used_auto_dealer'], 'car rental': ['car_rental_service'],
  vet: ['veterinarian', 'veterinary_care', 'animal_hospital'], bank: ['bank', 'bank_or_credit_union'],
  'it company': ['software_development', 'it_service_and_computer_repair'], 'software company': ['software_development'],
  'marketing agency': ['marketing_agency', 'advertising_agency', 'internet_marketing_service'],
  'petrol pump': ['gas_station', 'fueling_station'], temple: ['hindu_temple', 'sikh_temple', 'jain_temple', 'buddhist_temple'],
  'wedding venue': ['event_venue', 'wedding_chapel'], courier: ['courier_and_delivery_service'], 'packers and movers': ['mover'],
  coworking: ['coworking_space'], hotel: ['hotel'], hostel: ['hostel'], laundry: ['laundry_service'],
}

export const knownTypes = (categories as unknown as [string, number, string][]).map(([name]) => name)
export const plain = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const label = (type: string) => {
  const s = type.replace(/_/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** "Dentists" → "dentist", "bakeries" → "bakery". */
export function singular(word: string) {
  if (word.length < 4 || /(ss|us|is)$/.test(word)) return word
  if (/ies$/.test(word)) return word.slice(0, -3) + 'y'
  if (/(ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2)
  return word.replace(/s$/, '')
}

export interface Term { types: Set<string>; words: string[] }

const byWords = new Map(Object.entries(WORDS).map(([k, v]) => [k.split(' ').map(singular).join(' '), v]))
export const wordsOf = (s: string) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(singular)

export function understand(what: string): Term {
  const words = wordsOf(what)
  const text = words.join(' ')
  const types = new Set<string>(byWords.get(text) ?? [])
  if (!types.size)
    for (const t of knownTypes) {
      const s = t.split('_').map(singular).join(' ')
      if (s === text || ['store', 'shop', 'restaurant', 'service'].some(w => s === `${text} ${w}`)) types.add(t)
    }
  return { types, words }
}

export const suggestions = [...new Set([...Object.keys(WORDS), ...knownTypes.map(t => t.replace(/_/g, ' '))])].sort()

export function matches(term: Term, name: string, types: string[]): 'type' | 'name' | null {
  if (types.some(t => term.types.has(t))) return 'type'
  const inName = wordsOf(name)
  return term.words.length && term.words.every(w => inName.includes(w)) ? 'name' : null
}
