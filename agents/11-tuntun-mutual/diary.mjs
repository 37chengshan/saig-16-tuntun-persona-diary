import { diary, roster } from './engine.js'

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.codePointAt(0)};`)

const PALETTES = [
  {
    accent: '#D96B27',
    paper: '#FFF9F2',
    band: '#FFF2E2',
    ink: '#3F2417',
    muted: '#8A634F',
    dolphinBody: '#6EB2CC',
    badge: '元气手记 · 活力随行',
  },
  {
    accent: '#236673',
    paper: '#F4F9FA',
    band: '#E6F2F4',
    ink: '#133238',
    muted: '#52737A',
    dolphinBody: '#5E9EB5',
    badge: '简洁手记 · 按约直达',
  },
  {
    accent: '#B45F6D',
    paper: '#FFF6F7',
    band: '#FCEBEE',
    ink: '#46232D',
    muted: '#875A66',
    dolphinBody: '#86B6CC',
    badge: '温柔手记 · 从容互助',
  },
]

// Original Yangtze finless porpoise schematic vector drawn solely for SAIG T02 demonstration.
export function dolphin(x, y, color = '#79b5ce', scale = 1, style = 0) {
  const mouth =
    style === 0
      ? 'M-34 -1q7 9 15 0'
      : style === 1
        ? 'M-33 0q6 3 13 0'
        : 'M-34 -1q7 7 14 -1'
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cy="24" rx="46" ry="8.5" fill="#bfdfdf" opacity="0.55"/>
    <path d="M-4 18Q-42 14 -38 -7C-35 -38 7 -47 20 -19Q26 -6 32 -11L38 -19L44 -8Q56 -9 60 -1Q49 5 40 0Q28 35 -4 18Z" fill="${color}" stroke="#2b5667" stroke-width="1.6"/>
    <path d="M-37 0Q-19 1 -9 -4Q-2 20 33 8C21 27 -28 24 -37 0Z" fill="#fffaf4"/>
    <circle cx="-18" cy="-12" r="3.5" fill="#213b45"/>
    <circle cx="-19.1" cy="-13.1" r="1.1" fill="#ffffff"/>
    <path d="${mouth} M-3 -24Q6 -10 2 8L17 12" stroke="#7d4324" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <ellipse cx="-11" cy="-4" rx="4.5" ry="2.1" fill="#f9bda9" opacity="0.88"/>
  </g>`
}

export function desensitizeLines(order) {
  const [heading, , ...events] = diary(order)
  const safeEvents = events.map((line) => {
    let cleanLine = String(line)
    if (order.card.place) cleanLine = cleanLine.replaceAll(order.card.place, '约定交接点')
    if (order.card.due) cleanLine = cleanLine.replaceAll(order.card.due, '约定时间')
    for (const person of roster) {
      cleanLine = cleanLine.replaceAll(person.name, person.id === 0 ? '我' : '同学')
    }
    return cleanLine
  })
  return { heading, safeEvents }
}

export function shareImage(order) {
  // Keep every event in order. Never include public meeting point, due time, nicknames, or credit score.
  const styleIdx = [0, 1, 2].includes(order?.style) ? order.style : 0
  const theme = PALETTES[styleIdx]
  const { heading, safeEvents } = desensitizeLines(order)
  const height = 492 + safeEvents.length * 58
  const metaJson = JSON.stringify({
    AIGC: {
      Label: '1',
      ContentProducer: '豚豚互助',
      ProduceID: String(order.id || 'T1'),
      ReservedCode1: '',
      ContentPropagator: '豚豚互助',
      PropagateID: String(order.id || 'T1'),
      ReservedCode2: '',
    },
  })

  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${height}" viewBox="0 0 900 ${height}" role="img" aria-label="豚豚日记，${escape(order.state)}">
  <metadata>${metaJson}</metadata>
  <rect width="900" height="${height}" fill="${theme.paper}"/>
  <rect x="28" y="28" width="844" height="${height - 56}" rx="20" fill="none" stroke="${theme.accent}" stroke-opacity="0.22" stroke-width="1.5"/>
  <path d="M29 148Q264 208 452 134T871 142V48Q871 29 852 29H48Q29 29 29 48Z" fill="${theme.band}" opacity="0.82"/>
  <g fill="${theme.ink}" font-family="-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif">
    <text x="68" y="84" font-size="22" letter-spacing="2.5" fill="${theme.muted}">豚豚青年互助　|　${escape(theme.badge)}</text>
    <text x="68" y="186" font-size="50" font-weight="600">${escape(order.card.kind)}的一天</text>
    <text x="68" y="246" font-size="28" fill="${theme.muted}">${escape(heading)}</text>
    <rect x="68" y="268" width="176" height="36" rx="18" fill="#ffffff" stroke="${theme.accent}" stroke-opacity="0.45" stroke-width="1.2"/>
    <text x="156" y="293" font-size="20" text-anchor="middle" fill="${theme.accent}" font-weight="600">状态 · ${escape(order.state)}</text>
    ${dolphin(702, 168, theme.dolphinBody, 2.35, styleIdx)}
    <path d="M90 348V${height - 172}" stroke="${theme.accent}" stroke-width="2" stroke-dasharray="4 5" opacity="0.42"/>
    ${safeEvents
      .map(
        (line, i) =>
          `<g transform="translate(90 ${348 + i * 58})"><circle r="8" fill="${i === safeEvents.length - 1 ? theme.accent : '#ffffff'}" stroke="${theme.accent}" stroke-width="2.5"/><text x="34" y="9" font-size="27" fill="${theme.ink}">${escape(line)}</text></g>`,
      )
      .join('')}
    <path d="M68 ${height - 106}H832" stroke="${theme.accent}" stroke-opacity="0.28" stroke-width="1.2"/>
    <text x="68" y="${height - 56}" font-size="19" fill="${theme.muted}">虚拟互助记录 · AI 生成 · 已脱敏</text>
    <text x="832" y="${height - 56}" font-size="19" text-anchor="end" fill="${theme.muted}">形象仅限本题展示，不作商用</text>
  </g>
</svg>`
}

export async function svgToPngBlob(svgText, scale = 2) {
  const matchW = Number(svgText.match(/width="(\d+)"/)?.[1] || 900)
  const matchH = Number(svgText.match(/height="(\d+)"/)?.[1] || 820)
  const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(Error('分享图光栅化失败，请导出 SVG 原稿'))
      el.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = matchW * scale
    canvas.height = matchH * scale
    const ctx = canvas.getContext('2d')
    ctx.scale(scale, scale)
    ctx.drawImage(img, 0, 0, matchW, matchH)
    return await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG 编码未完成'))), 'image/png', 0.96)
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
