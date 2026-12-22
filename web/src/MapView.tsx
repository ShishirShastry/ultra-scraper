import L from 'leaflet'
import { useEffect, useRef } from 'react'
import type { Listing } from './types'

export function MapView({ listings, onPick }: { listings: Listing[]; onPick: (l: Listing) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const pick = useRef(onPick)
  pick.current = onPick
  useEffect(() => {
    const map = L.map(box.current!, { preferCanvas: true })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map)
    const dots = listings.map(l => {
      const name = document.createElement('span')
      name.textContent = l.name
      return L.circleMarker([l.lat, l.lng], { radius: 7, weight: 2, color: '#fff', fillColor: '#2b1fe0', fillOpacity: 1 })
        .bindTooltip(name).on('click', () => pick.current(l)).addTo(map)
    })
    if (dots.length) map.fitBounds(L.featureGroup(dots).getBounds().pad(0.08), { maxZoom: 16 })
    else map.setView([20.6, 78.9], 4)
    return () => { map.remove() }
  }, [listings])
  return <div className="map" ref={box} role="region" aria-label="Results on a map" />
}
