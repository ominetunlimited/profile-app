import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Renders a fixed-width document (CV / Portfolio template) at its natural size
 * and scales it to the width of its container, so the same real, data-bound
 * template can be a 200px thumbnail or a full-width preview without a second
 * layout. `maxHeight` crops (for thumbnails); omit it to show the whole page.
 */
export function ScaledPreview({ children, naturalWidth = 794, maxHeight, minRatio, className = '' }: { children: ReactNode; naturalWidth?: number; maxHeight?: number; minRatio?: number; className?: string }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.3)
  const [h, setH] = useState(0)
  const [w, setW] = useState(0)

  useLayoutEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const measure = () => {
      const s = Math.min(1, o.clientWidth / naturalWidth)
      setScale(s)
      setH(i.offsetHeight * s)
      setW(o.clientWidth)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(o)
    ro.observe(i)
    return () => ro.disconnect()
  }, [naturalWidth])

  return (
    <div ref={outer} className={`w-full overflow-hidden ${className}`} style={{ height: maxHeight ? Math.min(h, maxHeight) : Math.max(h, minRatio ? w * minRatio : 0) || undefined }}>
      <div ref={inner} style={{ width: naturalWidth, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        {children}
      </div>
    </div>
  )
}
