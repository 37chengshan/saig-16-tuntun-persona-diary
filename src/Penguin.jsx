import React from 'react'
export default function Penguin() {
  return (
    <svg className="penguin" viewBox="0 0 200 132" aria-hidden="true">
      <defs>
        <radialGradient id="coat" cx=".36" cy=".2" r=".79">
          <stop stopColor="#535962" />
          <stop offset=".68" stopColor="#20252e" />
          <stop offset="1" stopColor="#11131a" />
        </radialGradient>
        <radialGradient id="belly" cx=".49" cy=".34" r=".68">
          <stop stopColor="#fff" />
          <stop offset=".65" stopColor="#fcfbfa" />
          <stop offset="1" stopColor="#c4c5cd" />
        </radialGradient>
        <linearGradient id="beak" x2="0" y2="1">
          <stop stopColor="#ffce53" />
          <stop offset="1" stopColor="#f17c0e" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="99" rx="81" ry="6" opacity=".12" />
      <path d="M26 96Q14 59 53 48H144Q186 60 172 96Z" fill="url(#coat)" />
      <g className="face">
        <path
          d="M43 71Q42 22 90 16Q84 14 82 6Q94 6 100 15Q101 4 115 3L110 16Q157 23 157 71C157 112 43 112 43 71"
          fill="url(#coat)"
        />
        <path d="M100 48C82 28 55 45 54 69C52 109 148 109 146 69C145 45 118 28 100 48" fill="url(#belly)" />
        {[77, 123].map((x) => (
          <g key={x}>
            <ellipse cx={x + (x < 100 ? -9 : 9)} cy="78" rx="8" ry="4.5" fill="#ffa38e" opacity=".55" />
            <g className="eye">
              <ellipse cx={x} cy="65" rx="5.5" ry="7.5" fill="#161925" />
              <circle cx={x - 1.5} cy="62" r="1.8" fill="white" />
            </g>
          </g>
        ))}
        <path d="M89 74Q100 63 111 74Q113 79 100 84Q87 79 89 74" fill="url(#beak)" />
        <path d="M90 76Q100 81 110 76" fill="none" stroke="#d56817" />
      </g>
      <path d="M46 66C32 63 12 78 10 112Q12 133 37 108Q55 92 46 66" fill="url(#coat)" />
      <path
        className="wing"
        d="M154 66C168 63 188 78 190 112Q188 133 163 108Q145 92 154 66"
        fill="url(#coat)"
      />
    </svg>
  )
}
