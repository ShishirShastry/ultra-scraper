import '@fontsource-variable/onest'
import 'leaflet/dist/leaflet.css'
import './style.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { connect } from './engine/websites'

connect().then(() => createRoot(document.getElementById('root')!).render(<App />))
