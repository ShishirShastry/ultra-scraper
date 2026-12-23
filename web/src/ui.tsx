import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { Listing } from './types'

export const Logo = ({ size = 34 }: { size?: number }) => <img src="icon.svg" width={size} height={size} alt="" />
export const when = (s: string) => new Date(s).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const None = () => <span className="none">Not found</span>
export const bare = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }

export function Check({ on, set, children, note, disabled }: { on: boolean; set: (v: boolean) => void; children: ReactNode; note?: string; disabled?: boolean }) {
  return <label className="check"><input type="checkbox" checked={on} disabled={disabled} onChange={e => set(e.target.checked)} /><span>{children}{note && <small>{note}</small>}</span></label>
}

/** A panel that slides over the right side of the page. */
export function Sheet({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.showModal() }, [])
  return <dialog ref={box} className={wide ? 'wide' : ''} onClose={close} onClick={e => { if (e.target === box.current) box.current?.close() }} aria-label={title}>
    <div className="sheet"><header><h2>{title}</h2><button className="button quiet" onClick={() => box.current?.close()}>Close</button></header>{children}</div>
  </dialog>
}

export function Links({ l }: { l: Listing }) {
  const links = ([[l.website && bare(l.website), l.website], ['Instagram', l.instagram], ['Facebook', l.facebook], ['LinkedIn', l.linkedin]] as [string, string][]).filter(x => x[1])
  return links.length ? <>{links.map(([n, u]) => <a key={u} href={u} target="_blank" rel="noreferrer">{n}</a>)}</> : <None />
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
