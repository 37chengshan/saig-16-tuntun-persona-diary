import React, { useId } from 'react'
export default function ObjectIcon({ n }) {
  const id = useId(),
    paint = 'url(#' + id + ')',
    pale = 'url(#' + id + 'b)',
    ink = 'oklch(48% .16 var(--h))'
  return (
    <svg className="figure" viewBox="0 0 84 84" aria-hidden="true">
      <defs>
        {[false, true].map((light) => (
          <linearGradient key={String(light)} id={id + (light ? 'b' : '')} x2=".68" y2="1">
            <stop stopColor={light ? 'white' : 'oklch(92% .11 var(--h))'} />
            <stop offset=".45" stopColor={light ? '#fffdf8' : 'oklch(76% .17 var(--h))'} />
            <stop offset="1" stopColor={light ? 'oklch(87% .065 var(--h))' : 'oklch(56% .19 var(--h))'} />
          </linearGradient>
        ))}
      </defs>
      <g fill={paint} strokeLinejoin="round" strokeLinecap="round" transform="rotate(-10 42 42)">
        {n === '30' ? (
          <>
            <rect x="15" y="27" width="54" height="45" rx="7" fill={pale} />
            <rect x="23" y="44" width="20" height="18" rx="3" />
            <rect x="49" y="43" width="13" height="29" rx="3" fill={ink} />
            <path d="M12 31L20 14H64L72 31Z" />
            {[0, 1, 2, 3, 4].map((i) => (
              <path
                key={i}
                d={'M' + (12 + 12 * i) + ' 31v4a6 6 0 0012 0v-4L' + (20 + 8.8 * (i + 1)) + ' 14h-8.8Z'}
                fill={i % 2 ? pale : paint}
              />
            ))}
          </>
        ) : n === '31' ? (
          <>
            {[22, 36, 53].map((h, i) => (
              <g key={i} transform={'translate(' + (11 + i * 22) + ' ' + (64 - h) + ')'}>
                <rect y="1" width="18" height={h} rx="4" />
                <path d={'M13 4l5-4v' + h + 'l-5 3Z'} fill={ink} opacity=".45" />
                <ellipse cx="9" cy="2" rx="9" ry="3" fill="#c4e9ff" />
              </g>
            ))}
            <path stroke={ink} strokeWidth="4" fill="none" d="M9 31L38 10m-11 0h11v10" />
          </>
        ) : n === '33' ? (
          <g transform="rotate(47 42 42)">
            <rect x="21" y="6" width="42" height="72" rx="21" fill={pale} />
            <path d="M21 42V27a21 21 0 0142 0v15Z" />
            <path d="M28 33V24Q29 19 33 17" fill="none" stroke="white" strokeWidth="5" opacity=".63" />
            <path d="M42 48l3 8 8 3-8 2-3 9-3-9-8-2 8-3Z" />
          </g>
        ) : n === '19' ? (
          <>
            <path d="M24 14H60Q76 14 76 30V48Q76 63 60 63H35L17 74L19 62Q8 59 8 48V30Q8 14 24 14" />
            <path d="M42 54Q16 36 31 28Q37 25 42 32Q47 25 53 28Q68 36 42 54" fill={pale} />
          </>
        ) : n === '20' ? (
          <>
            <rect x="22" y="10" width="48" height="61" rx="5" transform="rotate(17 46 40)" />
            <rect x="12" y="10" width="48" height="61" rx="5" fill={pale} />
            <circle cx="43" cy="26" r="9" />
            <path d="M17 50L31 30L42 42L48 38L55 50Z" />
            <path d="M19 57H46M19 63H34" stroke={ink} strokeWidth="3" />
          </>
        ) : n === '11' ? (
          <>
            <rect x="14" y="30" width="56" height="40" rx="5" />
            <path d="M42 28C-6 20 42 -8 42 28C42 -8 90 20 42 28" stroke={ink} strokeWidth="6" fill="none" />
            <rect x="9" y="25" width="66" height="15" rx="5" />
            <path d="M36 25H48V70H36Z" fill={pale} />
          </>
        ) : (
          <>
            <path d="M21 71V26L42 7L63 26V71Z" />
            <path d="M13 28L42 4L71 28M16 71H68" stroke={ink} strokeWidth="6" fill="none" />
            <circle cx="42" cy="39" r="13" fill={pale} />
            <path d="M42 31V39L48 42M35 62H49" fill="none" stroke={ink} strokeWidth="4" />
          </>
        )}
      </g>
    </svg>
  )
}
