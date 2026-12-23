import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Home } from './Home'
import { addressNow, onTool } from './address'

const App = lazy(() => import('./App').then(m => ({ default: m.App })))

/** The app opens on the search. The website opens on its front page, with the search tool at #search. */
export function Site({ inApp }: { inApp: boolean }) {
  const [address, setAddress] = useState(addressNow)
  const [used, setUsed] = useState(false)
  const tool = inApp || onTool(address)
  const before = useRef('')
  const section = tool ? '' : address.name
  useEffect(() => {
    const moved = () => setAddress(addressNow())
    addEventListener('hashchange', moved)
    addEventListener('popstate', moved)
    return () => { removeEventListener('hashchange', moved); removeEventListener('popstate', moved) }
  }, [])
  useEffect(() => {
    if (tool) setUsed(true)
    if (!inApp) document.title = tool ? 'Search | Ultra Scraper' : 'Ultra Scraper: find real businesses anywhere, free'
    else document.title = 'Ultra Scraper'
    // On the front page the browser itself goes to a section. Coming from elsewhere, the section was not drawn yet when it looked.
    const from = before.current
    before.current = tool ? 'tool' : 'home'
    if (from === before.current) return
    const part = section && document.getElementById(section)
    if (part) part.scrollIntoView({ behavior: 'instant' })
    else scrollTo({ top: 0, behavior: 'instant' })
  }, [tool, section])
  return <>
    {!tool && <Home />}
    {/* The tool stays alive behind the front page, so that a running search and its results are still there. */}
    {(tool || used) && <div hidden={!tool}><Suspense fallback={<p className="closed" role="status">Opening the search</p>}><App /></Suspense></div>}
  </>
}
