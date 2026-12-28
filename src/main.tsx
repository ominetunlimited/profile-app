import '@/shared/ui/ominet/icon-tokens.css'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './App'
import { preloadRoute } from './app/router'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import './app/theme'
import './index.css'

// Public pages arrive already rendered. Load their code first, then adopt that HTML instead of redrawing it.
// The inline script in those pages empties #root for anyone whose view differs (signed in, another language).
preloadRoute(window.location.pathname)
  .catch(() => {}) // a failed chunk is handled by the lazy route itself
  .finally(() => {
    const root = document.getElementById('root')!
    const app = (
      <StrictMode>
        <App />
      </StrictMode>
    )
    if (root.hasChildNodes()) hydrateRoot(root, app)
    else createRoot(root).render(app)
  })

// Fade the boot splash out once the app has painted, after a short minimum so it never flashes.
const splash = document.getElementById('boot-splash')
if (splash) {
  const wait = Math.max(0, 700 - performance.now())
  window.setTimeout(() => {
    requestAnimationFrame(() => {
      splash.classList.add('is-done')
      window.setTimeout(() => splash.remove(), 450)
    })
  }, wait)
}

// After a new deployment an open tab may ask for an old page file. Reload once to pick up the new one.
window.addEventListener('vite:preloadError', () => {
  if (sessionStorage.getItem('reloaded')) return
  sessionStorage.setItem('reloaded', '1')
  window.location.reload()
})
