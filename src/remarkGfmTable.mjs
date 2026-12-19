// 零依赖轻量 GFM 表格增强插件（支持标准多行 Markdown 表格 + 单行粘连管道表格自动拆行 + 单元格内行内粗体/代码语法）

const DELIM_CELL_RE = /^:?-+:?$/

function isDelimiterCells(cells) {
  return cells.length >= 2 && cells.every((c) => DELIM_CELL_RE.test(c.trim()))
}

function splitTableCells(line) {
  let s = String(line || '').trim()
  if (!s.includes('|')) return null
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  const cells = []
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      cur += '|'
      i++
    } else if (s[i] === '|') {
      cells.push(cur.trim())
      cur = ''
    } else {
      cur += s[i]
    }
  }
  cells.push(cur.trim())
  return cells
}

function parseAlign(delimCells) {
  return delimCells.map((raw) => {
    const c = raw.trim()
    const left = c.startsWith(':')
    const right = c.endsWith(':')
    if (left && right) return 'center'
    if (right) return 'right'
    if (left) return 'left'
    return null
  })
}

// 解析单元格内的轻量行内格式（**粗体**、`code`、*斜体*、~~删除线~~）
function parseInlineCell(text) {
  const src = String(text ?? '')
  if (!src) return []
  const nodes = []
  const tokenRe = /(\*\*([^*]+)\*\*|`([^`]+)`|~~([^~]+)~~|\*([^*]+)\*)/g
  let lastIdx = 0
  let m
  while ((m = tokenRe.exec(src)) !== null) {
    if (m.index > lastIdx) {
      nodes.push({ type: 'text', value: src.slice(lastIdx, m.index) })
    }
    if (m[2] !== undefined) {
      nodes.push({ type: 'strong', children: [{ type: 'text', value: m[2] }] })
    } else if (m[3] !== undefined) {
      nodes.push({ type: 'inlineCode', value: m[3] })
    } else if (m[4] !== undefined) {
      nodes.push({ type: 'delete', children: [{ type: 'text', value: m[4] }] })
    } else if (m[5] !== undefined) {
      nodes.push({ type: 'emphasis', children: [{ type: 'text', value: m[5] }] })
    }
    lastIdx = m.index + m[0].length
  }
  if (lastIdx < src.length) {
    nodes.push({ type: 'text', value: src.slice(lastIdx) })
  }
  return nodes.length ? nodes : [{ type: 'text', value: src }]
}

// 预处理：修复 LLM 单行输出 `| 品名 | 价格 | 单位 | |---|---|---| | 桂花糕 | 16元 | 盒 |` 及表前缺空行粘连段落问题
export function normalizeGfmTables(markdown) {
  const src = String(markdown ?? '')
  if (!src.includes('|')) return src

  const lines = src.replace(/\r\n/g, '\n').split('\n')
  const expanded = []
  let inFence = false

  for (const line of lines) {
    if (/^\s*(?:```|~~~)/.test(line)) {
      inFence = !inFence
      expanded.push(line)
      continue
    }
    if (inFence) {
      expanded.push(line)
      continue
    }
    // 检测单行内嵌 `|---|---|` 分隔行的压缩管道表：在 `| |` 行边界处拆分为多行
    if (/\|\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|/.test(line) && /\|\s+\|/.test(line)) {
      let rest = line
      // 若压缩表前粘了引导文字（如 "商品清单如下：| 品名 | 价格 |"），先在首个 `|` 前断开
      const leadMatch = rest.match(/^([^|]+?[：:。！？])\s*(\|.+)$/)
      if (leadMatch) {
        expanded.push(leadMatch[1])
        expanded.push('')
        rest = leadMatch[2]
      }
      const subRows = rest
        .split(/\|\s+(?=\|)/)
        .map((seg, idx, arr) => {
          let row = seg.trim()
          if (!row.startsWith('|')) row = '| ' + row
          if (idx < arr.length - 1 && !row.endsWith('|')) row = row + ' |'
          return row
        })
        .filter(Boolean)
      expanded.push(...subRows)
    } else {
      expanded.push(line)
    }
  }

  // 确保表格块（首行含 `|` + 次行为 `|---|---|` 分隔行）与上方普通正文之间有空行，避免 CommonMark 吞入上一段落
  const out = []
  inFence = false
  for (let i = 0; i < expanded.length; i++) {
    const cur = expanded[i]
    if (/^\s*(?:```|~~~)/.test(cur)) {
      inFence = !inFence
      out.push(cur)
      continue
    }
    if (!inFence && i + 1 < expanded.length) {
      const headCells = splitTableCells(cur)
      const nextCells = splitTableCells(expanded[i + 1])
      if (
        headCells &&
        headCells.length >= 2 &&
        nextCells &&
        isDelimiterCells(nextCells) &&
        out.length > 0 &&
        out[out.length - 1].trim() !== '' &&
        !splitTableCells(out[out.length - 1])
      ) {
        out.push('')
      }
    }
    out.push(cur)
  }
  return out.join('\n')
}

function paragraphToString(node) {
  let out = ''
  const walk = (n) => {
    if (!n) return
    if (n.type === 'text') out += n.value
    else if (n.type === 'inlineCode') out += '`' + n.value + '`'
    else if (n.type === 'strong') {
      out += '**'
      ;(n.children || []).forEach(walk)
      out += '**'
    } else if (n.type === 'emphasis') {
      out += '*'
      ;(n.children || []).forEach(walk)
      out += '*'
    } else if (n.type === 'break') {
      out += '\n'
    } else if (Array.isArray(n.children)) {
      n.children.forEach(walk)
    }
  }
  walk(node)
  return out
}

function convertParagraphIfTable(node) {
  const raw = paragraphToString(node)
  if (!raw.includes('|') || !raw.includes('-')) return null
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length < 2) return null

  // 找到分隔行位置（通常为第 2 行，兼容段落首行夹带简短导语的情况）
  let delimIdx = -1
  for (let i = 1; i < lines.length; i++) {
    const c = splitTableCells(lines[i])
    const prev = splitTableCells(lines[i - 1])
    if (c && isDelimiterCells(c) && prev && prev.length >= 2) {
      delimIdx = i
      break
    }
  }
  if (delimIdx < 1) return null

  const leadLines = lines.slice(0, delimIdx - 1)
  const headerCells = splitTableCells(lines[delimIdx - 1])
  const delimCells = splitTableCells(lines[delimIdx])
  if (!headerCells || !delimCells || headerCells.length < 2) return null

  const colCount = headerCells.length
  const align = parseAlign(delimCells).slice(0, colCount)
  while (align.length < colCount) align.push(null)

  const bodyLines = []
  const tailLines = []
  let tableEnded = false
  for (let i = delimIdx + 1; i < lines.length; i++) {
    if (!tableEnded && lines[i].includes('|')) {
      const cells = splitTableCells(lines[i])
      if (cells && cells.length >= 2) {
        bodyLines.push(cells)
        continue
      }
    }
    tableEnded = true
    tailLines.push(lines[i])
  }

  const makeRow = (cells) => {
    const normalized = cells.slice(0, colCount)
    while (normalized.length < colCount) normalized.push('')
    return {
      type: 'tableRow',
      children: normalized.map((cellText) => ({
        type: 'tableCell',
        children: parseInlineCell(cellText),
      })),
    }
  }

  const replacement = []
  if (leadLines.length) {
    replacement.push({
      type: 'paragraph',
      children: [{ type: 'text', value: leadLines.join('\n') }],
    })
  }
  replacement.push({
    type: 'table',
    align,
    children: [makeRow(headerCells), ...bodyLines.map(makeRow)],
  })
  if (tailLines.length) {
    replacement.push({
      type: 'paragraph',
      children: [{ type: 'text', value: tailLines.join('\n') }],
    })
  }
  return replacement
}

function transformContainer(parent) {
  if (!parent || !Array.isArray(parent.children)) return
  const next = []
  for (const child of parent.children) {
    if (child.type === 'paragraph') {
      const converted = convertParagraphIfTable(child)
      if (converted) {
        next.push(...converted)
        continue
      }
    } else if (child.children) {
      transformContainer(child)
    }
    next.push(child)
  }
  parent.children = next
}

export function remarkGfmTable() {
  return (tree) => {
    transformContainer(tree)
  }
}
