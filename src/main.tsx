import '@/shared/ui/ominet/icon-tokens.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import './app/theme'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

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
