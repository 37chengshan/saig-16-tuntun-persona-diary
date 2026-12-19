// Copyright (c) 2026 Kubai087. Licensed under the Kubai Icons License.
// Renders Kubai Duotone 16-grid two-tone solid icons with crisp 1px negative-space knockouts.
import * as React from 'react'
import { KUBAI_DUOTONE_ICONS, type KubaiIconDef, type KubaiIconName, type KubaiLayer } from './kubai-data'

export type KubaiTone =
  | 'brand'
  | 'amber'
  | 'emerald'
  | 'sky'
  | 'coral'
  | 'violet'
  | 'rose'
  | 'neutral'

const TONE_PALETTES: Record<KubaiTone, { a: string; b: string }> = {
  brand: {
    a: 'var(--shop-accent)',
    b: 'color-mix(in srgb, var(--shop-accent) 36%, #ffffff)',
  },
  amber: { a: '#D97706', b: '#FDE19A' },
  emerald: { a: '#15803D', b: '#A7E8C2' },
  sky: { a: '#0369A1', b: '#A8DCFA' },
  coral: { a: '#D94F2A', b: '#FBC7B6' },
  violet: { a: '#6D28D9', b: '#CFC0FA' },
  rose: { a: '#DC2626', b: '#FCAFAF' },
  neutral: { a: '#4D4B45', b: '#CFCBC2' },
}

export interface KubaiIconProps extends React.SVGProps<SVGSVGElement> {
  name: KubaiIconName
  size?: number
  tone?: KubaiTone
}

const FIT_SQUARE = 13 / 12
const fmt = (v: number) => Number(v.toFixed(3))

function renderShape(
  s: { d: string; sw?: number },
  paint: string,
  k: number,
  extra = 0,
  key?: React.Key,
) {
  if (s.sw) {
    return (
      <path
        key={key}
        d={s.d}
        fill="none"
        stroke={paint}
        strokeWidth={fmt((s.sw + extra) / k)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )
  }
  if (extra) {
    return (
      <path
        key={key}
        d={s.d}
        fill={paint}
        stroke={paint}
        strokeWidth={fmt(extra / k)}
        strokeLinejoin="round"
      />
    )
  }
  return <path key={key} d={s.d} fill={paint} />
}

export function KubaiIcon({
  name,
  size = 18,
  tone = 'brand',
  className = '',
  style,
  ...rest
}: KubaiIconProps) {
  const uid = React.useId().replace(/:/g, '')
  const icon: KubaiIconDef = KUBAI_DUOTONE_ICONS[name]
  const palette = TONE_PALETTES[tone] ?? TONE_PALETTES.brand
  const k = icon.key === 'square' ? FIT_SQUARE : 1

  const defs: React.ReactNode[] = []
  const pieces: Array<{ part: string; node: React.ReactNode }> = []

  icon.layers.forEach((l: KubaiLayer, i: number) => {
    const part = l.part ?? `#${i}`
    if (l.gap) {
      const maskId = `${uid}-gap${i}`
      defs.push(
        <mask key={maskId} id={maskId} maskUnits="userSpaceOnUse" x="-2" y="-2" width="20" height="20">
          <rect x="-2" y="-2" width="20" height="20" fill="#ffffff" />
          {renderShape(l, '#000000', k, l.gap * 2)}
        </mask>,
      )
      for (const p of pieces) {
        if (p.part !== part) {
          p.node = (
            <g key={`wrap-${maskId}-${p.part}`} mask={`url(#${maskId})`}>
              {p.node}
            </g>
          )
        }
      }
    }

    const paint = l.tone === 'b' ? palette.b : palette.a
    let node: React.ReactNode = renderShape(l, paint, k, 0, `layer-${i}`)

    if (l.clip) {
      const clipId = `${uid}-clip${i}`
      defs.push(
        <clipPath key={clipId} id={clipId} clipPathUnits="userSpaceOnUse">
          <path d={l.clip} />
        </clipPath>,
      )
      node = (
        <g key={`cg-${i}`} clipPath={`url(#${clipId})`}>
          {node}
        </g>
      )
    }

    if (l.cut && l.cut.length > 0) {
      const cutId = `${uid}-cut${i}`
      defs.push(
        <mask key={cutId} id={cutId} maskUnits="userSpaceOnUse" x="-2" y="-2" width="20" height="20">
          <rect x="-2" y="-2" width="20" height="20" fill="#ffffff" />
          {l.cut.map((c, ci) => renderShape(c, '#000000', k, 0, `cut-${ci}`))}
        </mask>,
      )
      node = (
        <g key={`mk-${i}`} mask={`url(#${cutId})`}>
          {node}
        </g>
      )
    }

    pieces.push({ part, node })
  })

  const body = pieces.map((p, idx) => <React.Fragment key={idx}>{p.node}</React.Fragment>)

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      aria-hidden="true"
      className={`kubai-ico shrink-0 ${className}`}
      style={style}
      {...rest}
    >
      {defs.length > 0 ? <defs>{defs}</defs> : null}
      {k !== 1 ? <g transform={`translate(8 8) scale(${fmt(k)}) translate(-8 -8)`}>{body}</g> : body}
    </svg>
  )
}
