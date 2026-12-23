import '@fontsource-variable/onest'
import './style.css'
import { createRoot } from 'react-dom/client'
import { Site } from './Site'

/** The app's own page only ever runs on this computer, so the website doesn't load the code that talks to it. */
const here = ['127.0.0.1', 'localhost'].includes(location.hostname)
const app = here ? import('./engine/websites').then(w => w.connect()) : Promise.resolve(false)
app.then(inApp => createRoot(document.getElementById('root')!).render(<Site inApp={inApp} />))
