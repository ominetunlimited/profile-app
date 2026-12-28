import { lazy, type ComponentType } from 'react'

/**
 * React.lazy with a preload step. A pre-rendered page must have its code ready before the first client render,
 * otherwise React would swap the finished HTML for a loading spinner and back again.
 */
export function preloadableLazy<P extends object>(load: () => Promise<ComponentType<P>>) {
  let Loaded: ComponentType<P> | null = null
  const Lazy = lazy(async () => ({ default: await load() }))
  function Page(props: P) {
    const Component = (Loaded ?? Lazy) as ComponentType<P>
    return <Component {...props} />
  }
  Page.preload = async () => {
    Loaded = await load()
  }
  return Page
}
