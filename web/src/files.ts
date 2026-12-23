const LATEST = 'https://github.com/ShishirShastry/ultra-scraper/releases/latest/download/Ultra-Scraper-'
export const REPO = 'https://github.com/ShishirShastry/ultra-scraper'

export interface File { name: string; kind: string; url: string }
export const FILES: File[] = [
  { name: 'Windows', kind: 'Installer', url: LATEST + 'Windows-Setup.exe' },
  { name: 'Mac with an M chip', kind: 'Disk image', url: LATEST + 'Mac-Apple-silicon.dmg' },
  { name: 'Mac with an Intel chip', kind: 'Disk image', url: LATEST + 'Mac-Intel.dmg' },
  { name: 'Linux', kind: 'tar.gz', url: LATEST + 'Linux-x64.tar.gz' },
]
export const PORTABLE = LATEST + 'Windows-portable.zip'

export type System = 'windows' | 'mac' | 'linux' | ''
/** The visitor's own system, or nothing for phones and tablets, which the app doesn't run on. */
export function systemOf(agent: string, touch = 0): System {
  if (/android|iphone|ipad|ipod|mobile|cros/i.test(agent) || (/macintosh/i.test(agent) && touch > 1)) return ''
  return /windows/i.test(agent) ? 'windows' : /macintosh|mac os/i.test(agent) ? 'mac' : /linux|x11/i.test(agent) ? 'linux' : ''
}
