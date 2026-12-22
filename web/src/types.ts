export type Box = [west: number, south: number, east: number, north: number]

/** One real listing. Empty means "not found": nothing here is ever guessed. */
export interface Listing {
  id: string
  name: string
  type: string
  matchedBy: 'type' | 'name'
  /** The words you searched for that this business matched. */
  term: string
  phones: string[]
  emails: string[]
  website: string
  instagram: string
  facebook: string
  linkedin: string
  otherLinks: string[]
  address: string
  locality: string
  postcode: string
  region: string
  country: string
  lat: number
  lng: number
  distanceKm: number
  mapsLink: string
  /** 0 to 1: how likely the place exists, as published with the open data. */
  existence: number
  closed: boolean
  source: string
  sourceDate: string
  website_check?: WebsiteCheck
  /** For each email's domain: "yes" it takes mail, "no" it can't, "" not clear. It never proves the mailbox itself. */
  mail_check?: Record<string, 'yes' | 'no' | ''>
}

/** What the business's own website said. Only the app on the computer can fill this in. */
export interface WebsiteCheck {
  url: string
  checkedAt: string
  ok: boolean
  problem: string
  problemKind?: 'nodomain' | 'missing' | 'server' | 'certificate' | 'silent' | 'asked' | 'other' | ''
  /** How long the front page took to arrive on this computer. */
  seconds?: number
  phoneReady?: boolean
  secure?: boolean
  /** The newest year in the page's copyright line, or 0. */
  year?: number
  pages?: number
  nameOnSite: boolean
  phoneOnSite: boolean
  emailOnSite: boolean
  emails: { value: string; page: string }[]
  phones: { value: string; page: string }[]
  socials: { value: string; page: string }[]
  /** The listed phones that the site shows too. */
  seenPhones?: string[]
}

export interface Area {
  label: string
  lat: number
  lng: number
  box: Box
  /** Rings of the real boundary, outer and holes, as [lng, lat]. Absent for a point with a radius. */
  polygons?: [number, number][][][]
  /** Drawn by hand on the map, so it is used exactly as it is. */
  drawn?: boolean
  radiusKm?: number
}

export interface SearchInput {
  terms: string[]
  area: Area
  max: number
  includeDoubtful: boolean
  includeNameMatches: boolean
  needPhone: boolean
  needEmail: boolean
  website: 'any' | 'with' | 'without'
  includeClosed: boolean
  /** Words in a name that leave a business out, such as a chain. */
  without: string[]
  /** Entries marked wrong by hand. */
  wrong: Set<string>
  /** Allows an area that needs a lot of map data. */
  large: boolean
}

/** The search as it was filled in, kept so that it can be run again. */
export interface Form {
  terms: string[]; typed: string; place: string; radius: string; max: string; doubtful: boolean
  website: SearchInput['website']; needPhone: boolean; needEmail: boolean; byName: boolean; closed: boolean; read: boolean
  without: string; onlyNew: boolean; large: boolean
}

/** Counts per small square of the map: every business there, and those of the searched kind. */
export type Squares = Record<string, [all: number, same: number]>

export interface Run {
  id: string
  title: string
  startedAt: string
  finishedAt: string
  status: 'running' | 'done' | 'stopped' | 'failed'
  message: string
  release: string
  listings: Listing[]
  form?: Form
  areas?: Area[]
  squares?: Squares
  /** True when every business in the area was looked at, so gaps on the competitor map are real. */
  whole?: boolean
  /** Set when this run only shows what is new since an earlier one. */
  newSince?: string
}
