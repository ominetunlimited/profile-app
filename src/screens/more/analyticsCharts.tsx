import { useId } from 'react'

/** Small dependency-free SVG charts. Colours come from design tokens so light and dark both work. */

export function MonthlyAreaChart({ points, label }: { points: { label: string; value: number }[]; label: string }) {
  const gid = useId().replace(/:/g, '')
  const W = 320
  const H = 140
  const pad = { l: 24, r: 8, t: 10, b: 22 }
  const max = Math.max(1, ...points.map((p) => p.value))
  const step = (W - pad.l - pad.r) / Math.max(1, points.length - 1)
  const x = (i: number) => pad.l + i * step
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b)
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p.value)}`).join(' ')
  const area = `${line} L${x(points.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`
  const ticks = [0, Math.ceil(max / 2), max].filter((v, i, a) => a.indexOf(v) === i)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor="var(--accent)" stopOpacity="0.28" />
          <stop offset="95%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray="3 3" />
          <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" fontSize="9" fill="var(--text-2)">{t}</text>
        </g>
      ))}
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <g key={p.label + i}>
          <circle cx={x(i)} cy={y(p.value)} r="3" fill="var(--accent)" />
          <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="9.5" fill="var(--text-2)">{p.label}</text>
          <title>{`${p.label}: ${p.value}`}</title>
        </g>
      ))}
    </svg>
  )
}

export function RadarChart({ axes, label }: { axes: { label: string; pct: number }[]; label: string }) {
  const W = 320
  const S = 220
  const cx = W / 2
  const c = S / 2
  const R = 70
  const n = axes.length
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const pt = (i: number, r: number) => `${cx + Math.cos(ang(i)) * r},${c + Math.sin(ang(i)) * r}`
  const ring = (f: number) => axes.map((_, i) => pt(i, R * f)).join(' ')
  const shape = axes.map((a, i) => pt(i, (R * Math.max(2, Math.min(100, a.pct))) / 100)).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${S}`} role="img" aria-label={label} className="mx-auto h-auto w-full max-w-[340px]">
      {[0.25, 0.5, 0.75, 1].map((f) => <polygon key={f} points={ring(f)} fill="none" stroke="var(--border)" />)}
      {axes.map((_, i) => <line key={i} x1={cx} y1={c} x2={cx + Math.cos(ang(i)) * R} y2={c + Math.sin(ang(i)) * R} stroke="var(--border)" />)}
      <polygon points={shape} fill="var(--accent)" fillOpacity="0.16" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      {axes.map((a, i) => {
        const lx = cx + Math.cos(ang(i)) * (R + 14)
        const ly = c + Math.sin(ang(i)) * (R + 14)
        return (
          <text key={a.label} x={lx} y={ly} textAnchor={Math.abs(lx - cx) < 6 ? 'middle' : lx > cx ? 'start' : 'end'} dominantBaseline="middle" fontSize="9" fill="var(--text-1)">
            {a.label}
          </text>
        )
      })}
    </svg>
  )
}
