/** Build-time only: renders one public page to HTML. Never imported by browser code. */
import { StrictMode } from 'react'
import { prerender } from 'react-dom/static'
import { createMemoryRouter } from 'react-router-dom'
import { App } from '../App'
import { documentTitle, preloadRoute, routeObjects } from '@/app/router'
import { routeRegistry } from '@/app/routeRegistry'

export { PRERENDER_PATHS } from './paths'

export async function render(path: string): Promise<{ html: string; title: string }> {
  await preloadRoute(path)
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] })
  let failure: unknown
  const { prelude } = await prerender(
    <StrictMode>
      <App router={router} />
    </StrictMode>,
    { progressiveChunkSize: Infinity, onError: (e) => { failure = e } },
  )
  const html = await new Response(prelude).text()
  if (failure) throw failure
  return { html, title: documentTitle(path, routeRegistry.find((r) => r.path === path)?.screen) }
}
