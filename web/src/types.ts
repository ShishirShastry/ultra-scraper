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
}

/** What the business's own website said. Only the app on the computer can fill this in. */
export interface WebsiteCheck {
  url: string
  checkedAt: string
  ok: boolean
  problem: string
  nameOnSite: boolean
  phoneOnSite: boolean
  emailOnSite: boolean
  emails: { value: string; page: string }[]
  phones: { value: string; page: string }[]
  socials: { value: string; page: string }[]
}

export interface Area {
  label: string
  lat: number
  lng: number
  box: Box
  /** Rings of the real boundary, outer and holes, as [lng, lat]. Absent for a point with a radius. */
  polygons?: [number, number][][][]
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
}

export interface Run {
  id: string
  title: string
  startedAt: string
  finishedAt: string
  status: 'running' | 'done' | 'stopped' | 'failed'
  message: string
  release: string
  listings: Listing[]
}
