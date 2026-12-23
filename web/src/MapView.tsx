import L from 'leaflet'
import { useEffect, useRef, useState } from 'react'
import { around } from './engine/geo'
import { gapsOf, placeOf, SIDE, widthAt } from './engine/rivals'
import type { Area, Listing, Run } from './types'

function tiles(map: L.Map) {
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map)
}

/** Every result as a dot. With `run`, also how crowded each square is, and the busy squares that have none. */
export function MapView({ listings, onPick, run }: { listings: Listing[]; onPick: (l: Listing) => void; run?: Run }) {
  const box = useRef<HTMLDivElement>(null)
  const pick = useRef(onPick)
  pick.current = onPick
  const free = run ? gapsOf(run) : []
  const across = Math.round(widthAt(listings[0]?.lat ?? 0) / 50) * 50
  useEffect(() => {
    const map = L.map(box.current!, { preferCanvas: true })
    tiles(map)
    const text = (s: string) => Object.assign(document.createElement('span'), { textContent: s })
    if (run?.squares) {
      const most = Math.max(1, ...Object.values(run.squares).map(s => s[1]))
      for (const [k, [all, same]] of Object.entries(run.squares)) if (same) {
        const p = placeOf(k)
        L.rectangle([[p.south, p.west], [p.south + SIDE, p.west + SIDE]], { stroke: false, fillColor: '#d8335b', fillOpacity: 0.16 + 0.54 * Math.sqrt(same / most) })
          .bindTooltip(text(`${same} of this kind, ${all} businesses in all`)).addTo(map)
      }
      free.forEach((g, i) => L.marker([g.lat, g.lng], { icon: L.divIcon({ className: 'gap', html: String(i + 1), iconSize: [28, 28] }), title: `Gap ${i + 1}` })
        .bindTooltip(text(`None of this kind here or next to it, among ${g.others} other businesses`)).addTo(map))
    }
    const dots = listings.map(l => L.circleMarker([l.lat, l.lng], { radius: run ? 4 : 7, weight: run ? 1 : 2, color: '#fff', fillColor: '#2b1fe0', fillOpacity: 1 })
      .bindTooltip(text(l.name)).on('click', () => pick.current(l)).addTo(map))
    if (dots.length) map.fitBounds(L.featureGroup(dots).getBounds().pad(0.08), { maxZoom: 16 })
    else map.setView([20.6, 78.9], 4)
    return () => { map.remove() }
  }, [listings, run])
  return <>
    <div className="map" ref={box} role="region" aria-label={run ? 'Competitor map' : 'Results on a map'} />
    {run && <div className="rivals">
      <p><b>Redder squares hold more of what you searched for.</b> Each square is about {across} metres wide{across < 500 && ' and 550 metres high'}.</p>
      {!run.squares ? <p>This run was made before competitor maps existed. Run the search again to see one.</p>
        : !run.whole ? <p>Gaps are not shown, because this search stopped before it had seen the whole area. Raise “At most” and run it again.</p>
          : !free.length ? <p>No gaps found: every busy square has one nearby.</p>
            : <><p>Numbered spots are busy with other businesses but have none of this kind in the map data, there or in the squares around them. The data can miss some, so look before you decide.</p>
              <ol>{free.map(g => <li key={g.square}><a href={`https://www.google.com/maps/search/?api=1&query=${g.lat.toFixed(5)},${g.lng.toFixed(5)}`} target="_blank" rel="noreferrer">{g.lat.toFixed(4)}, {g.lng.toFixed(4)}</a>, {g.others} other businesses</li>)}</ol></>}
    </div>}
  </>
}

/** Draws an area by clicking its corners. */
export function DrawMap({ from, done, close }: { from?: Area; done: (a: Area) => void; close: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const [points, setPoints] = useState<[number, number][]>([])
  useEffect(() => {
    const map = L.map(box.current!, { doubleClickZoom: false })
    tiles(map)
    layer.current = L.layerGroup().addTo(map)
    const [w, s, e, n] = (from ?? around(12.97, 77.6, 12, '')).box
    map.fitBounds([[s, w], [n, e]])
    map.on('click', e => setPoints(p => [...p, [e.latlng.lat, e.latlng.wrap().lng]]))
    return () => { map.remove() }
  }, [])
  useEffect(() => {
    layer.current?.clearLayers()
    if (points.length > 1) L.polygon(points, { color: '#2b1fe0', weight: 3, fillOpacity: 0.12, interactive: false }).addTo(layer.current!)
    for (const p of points) L.circleMarker(p, { radius: 6, color: '#fff', weight: 2, fillColor: '#2b1fe0', fillOpacity: 1, interactive: false }).addTo(layer.current!)
  }, [points])
  const use = () => {
    const lats = points.map(p => p[0]), lngs = points.map(p => p[1])
    const [s, n, w, e] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)]
    done({ label: 'the area you drew', drawn: true, lat: (s + n) / 2, lng: (w + e) / 2, box: [w, s, e, n], polygons: [[[...points, points[0]].map(([a, b]) => [b, a] as [number, number])]] })
  }
  return <div className="draw">
    <p>Click each corner of the area. {points.length < 3 ? 'Three corners or more make an area.' : `${points.length} corners so far.`}</p>
    <div className="map" ref={box} role="application" aria-label="Map to draw on" />
    <div className="row"><button className="button main" disabled={points.length < 3} onClick={use}>Use this area</button>
      <button className="button quiet" disabled={!points.length} onClick={() => setPoints(p => p.slice(0, -1))}>Undo corner</button>
      <button className="button quiet" disabled={!points.length} onClick={() => setPoints([])}>Start again</button><button className="button quiet" onClick={close}>Cancel</button></div>
  </div>
}
