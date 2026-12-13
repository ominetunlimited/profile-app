import React, { useId } from 'react';
import { ICONS } from './icons-data.js';
const AC = 'var(--icon-accent,#0B8CD0)', KO = 'var(--icon-knockout,#fff)';
const grad = (id, c) => (
  <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="22" y2="22">
    {c.map((v, i) => <stop key={i} offset={i / 2} style={{ stopColor: v }} />)}
  </linearGradient>
);
export function OminetIcon({ name, variant = 'outline', size = 24, strokeWidth = 1.75, title, state, style, ...rest }) {
  const uid = useId().replace(/:/g, '');
  const ic = ICONS[name];
  if (!ic) return null;
  const B = 'gb' + uid, C = 'gc' + uid;
  const T = {
    outline: { b: ['none', 'currentColor'], k: ['none', AC], c: ['none', AC], l: ['none', 'currentColor'], a: ['none', AC] },
    solid: { b: ['currentColor', 'currentColor'], k: ['none', KO], c: [AC, AC], l: ['none', 'currentColor'], a: ['none', AC] },
    branded: { b: [`url(#${B})`, 'none'], k: ['none', '#fff'], c: [`url(#${C})`, 'none'], l: ['none', `url(#${B})`], a: ['none', `url(#${C})`] },
  }[variant];
  const label = title || ic.name;
  return (
    <svg className="oi-icon" data-state={state} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} role="img" aria-label={label} style={style} {...rest}>
      <title>{label}</title>
      {variant === 'branded' && <defs>
        {grad(B, ['var(--icon-gb0,#05E1F7)', 'var(--icon-gb1,#2B58E8)', 'var(--icon-gb2,#8E0FEF)'])}
        {grad(C, ['var(--icon-gc0,#D24CF7)', 'var(--icon-gc1,#E23A7E)', 'var(--icon-gc2,#F5A04F)'])}
      </defs>}
      {ic.p.map(([c, d, w], i) => (
        <path key={i} d={d} fill={T[c][0]} stroke={T[c][1]} strokeWidth={w || (variant === 'solid' && c === 'l' ? 2.25 : strokeWidth)} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}
export default OminetIcon;
