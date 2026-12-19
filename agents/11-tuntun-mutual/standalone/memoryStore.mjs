/**
 * SAIG R10 · 豚豚互助独立单题共享系统底座 (#11–#16)
 *
 * 开源架构对齐：
 * 1. mem0ai/mem0 & mem0ai/openmemory (MemoryTable / FilterComponent / AccessLog / MemoryActions)
 * 2. letta-ai/letta & letta-code (Core Memory Blocks: persona + human + token budget constraints)
 * 3. supermemoryai/supermemory (MemoryEntry / MemoryRelation: updates | extends | derives + graph nodes)
 * 4. thedotmack/claude-mem (MemoryItemSchema: compressed cross-session Observation Timeline)
 */

export const STORAGE_KEYS = {
  HUB_SESSION: 'hub-2-11-tuntun-mutual',
  HUB_AUTH_USER: 'hub-auth-user',
  HUB_AUTH_LEGACY: 'hub-auth',
  HUB_THEME: 'hub-theme',
  MEMORY_OS: 'tuntun-memory-os-v1',
  STANDALONE_SUITE: 'tuntun-standalone-v1',
}

export const ORDER_SUITE_META = [
  { orderNo: '11', short: '校园互助', title: '豚豚校园互助', icon: 'shopping-bag', href: '/deliverable?agent=11&order=11' },
  { orderNo: '12', short: '隐私护盾', title: '豚豚隐私护盾', icon: 'circle-check', href: '/deliverable?agent=12' },
  { orderNo: '13', short: '担保账本', title: '豚豚担保账本', icon: 'arrow-left-right', href: '/deliverable?agent=13' },
  { orderNo: '14', short: '校园信用', title: '豚豚校园信用', icon: 'award', href: '/deliverable?agent=14' },
  { orderNo: '15', short: '顺路匹配', title: '豚豚顺路匹配', icon: 'compass', href: '/deliverable?agent=15' },
  { orderNo: '16', short: '记忆日记', title: '豚豚记忆日记', icon: 'sparkles', href: '/deliverable?agent=16' },
]

// Node 测试环境下安全的内存 KV 回退
const fallbackKV = new Map()

function getStore() {
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      if (window.localStorage && typeof window.localStorage.getItem === 'function') {
        return window.localStorage
      }
    } catch {}
  }
  return {
    getItem: (k) => (fallbackKV.has(k) ? fallbackKV.get(k) : null),
    setItem: (k, v) => fallbackKV.set(k, String(v)),
    removeItem: (k) => fallbackKV.delete(k),
  }
}

export function readJSON(key, fallback) {
  try {
    const raw = getStore().getItem(key)
    if (!raw) return typeof fallback === 'function' ? fallback() : fallback
    return JSON.parse(raw)
  } catch {
    return typeof fallback === 'function' ? fallback() : fallback
  }
}

export function writeJSON(key, value) {
  try {
    getStore().setItem(key, JSON.stringify(value))
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('tuntun-suite-sync', { detail: { key } }))
    }
  } catch { throw Error('保存失败，请检查浏览器存储空间') }
  return value
}

export function readSharedAuthUser() {
  const cached = readJSON(STORAGE_KEYS.HUB_AUTH_USER, null) || readJSON(STORAGE_KEYS.HUB_AUTH_LEGACY, null)
  if (cached && (cached.displayName || cached.username)) {
    return {
      username: cached.username || 'xiaoman',
      displayName: cached.displayName || cached.username || '小满',
      role: cached.role || '求助主人',
      campus: cached.campus || '二号楼',
    }
  }
  return { username: 'xiaoman', displayName: '小满', role: '求助主人', campus: '二号楼' }
}

// 同步回 #11 Canvas 的共享会话状态（保持 #11–#16 同一状态底座）
export function syncHub11Patch(mutator) {
  const sessions = readJSON(STORAGE_KEYS.HUB_SESSION, null)
  if (!Array.isArray(sessions) || !sessions.length) return
  const next = structuredClone(sessions)
  const first = next[0] || { key: 'tuntun-shared', messages: [], canvas: {}, draft: '' }
  first.canvas = first.canvas || {}
  mutator(first.canvas)
  next[0] = first
  writeJSON(STORAGE_KEYS.HUB_SESSION, next)
}

/* ============================================================================
 * 通用工具：三态表头排序 + 标准 CSV 导出
 * ========================================================================== */

export function cycleSortState(prev, colKey) {
  if (!prev || prev.key !== colKey || prev.dir === 'none') return { key: colKey, dir: 'asc' }
  if (prev.dir === 'asc') return { key: colKey, dir: 'desc' }
  return { key: null, dir: 'none' }
}

export function sortRows3State(rows, sort, extractors = {}) {
  if (!Array.isArray(rows)) return []
  if (!sort?.key || sort.dir === 'none') return rows
  const getter = extractors[sort.key] || ((r) => r?.[sort.key])
  const sign = sort.dir === 'asc' ? 1 : -1
  return rows
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const va = getter(a.item)
      const vb = getter(b.item)
      let cmp = 0
      if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb
      } else {
        const na = Number(va)
        const nb = Number(vb)
        if (va !== '' && vb !== '' && Number.isFinite(na) && Number.isFinite(nb)) {
          cmp = na - nb
        } else {
          cmp = String(va ?? '').localeCompare(String(vb ?? ''), 'zh-CN', { numeric: true })
        }
      }
      return cmp !== 0 ? cmp * sign : a.idx - b.idx
    })
    .map((x) => x.item)
}

export function toCsvString(columns, rows) {
  const esc = (v) => {
    const s = String(v ?? '').replace(/\r?\n/g, ' ')
    return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const head = columns.map((c) => esc(c.label)).join(',')
  const body = rows.map((row) => columns.map((c) => esc(typeof c.get === 'function' ? c.get(row) : row[c.key])).join(','))
  return '\uFEFF' + [head, ...body].join('\n')
}

export function triggerCsvDownload(filename, columns, rows) {
  const csv = toCsvString(columns, rows)
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return csv
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 15000)
  return csv
}

function nowTimeStr(ts = Date.now()) {
  const d = new Date(ts)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

function shortHash(seed) {
  let h = 2166136261
  const s = String(seed)
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/* ============================================================================
 * #12 隐私授权与校园公共地标防护台 (Demo12Privacy)
 * ========================================================================== */

export const INITIAL_LANDMARKS = [
  { id: 'lm-east-locker', name: '东门快递柜', zone: '东生活区', enabled: true, builtIn: true },
  { id: 'lm-b2-gate', name: '二号楼门口', zone: '西生活区', enabled: true, builtIn: true },
  { id: 'lm-lib-hall', name: '图书馆门厅', zone: '教学核心区', enabled: true, builtIn: true },
  { id: 'lm-b6-canopy', name: '六号楼门口', zone: '东生活区', enabled: true, builtIn: true },
  { id: 'lm-canteen-1', name: '一食堂西侧雨棚', zone: '西生活区', enabled: true, builtIn: true },
  { id: 'lm-teach-arcade', name: '教学楼连廊', zone: '教学核心区', enabled: true, builtIn: true },
  { id: 'lm-west-booth', name: '西门值班亭', zone: '西生活区', enabled: false, builtIn: true },
]

export const PRIVACY_TEST_CHIPS = [
  {
    key: 'dorm',
    label: '宿舍门牌 · 梅园4栋308',
    sample: '帮我把热干面直接送上梅园4栋308寝室门口，别放楼下',
  },
  {
    key: 'phone',
    label: '手机号 · 138xxxx8899',
    sample: '到了给我打电话 13827198899 或者备用号 138xxxx8899 联系',
  },
  {
    key: 'idcard',
    label: '身份证号 · 18位证件',
    sample: '代取包裹核验身份证 42010620040915382X，取件码 68-2-1094',
  },
  {
    key: 'safe',
    label: '合法公共点 · 东门快递柜',
    sample: '下午三点前顺路帮我把教材放到东门快递柜公共交接区，酬谢 5 积分',
  },
]

const PRIVACY_RULES = [
  {
    type: 'ID_CARD',
    label: '身份证号',
    severity: 'critical',
    // 18 位或脱敏身份证
    regex: /\b[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[\dXx*]{4}\b/g,
    mask: () => '[身份证已拦截脱敏]',
    advice: '严禁在互助单中传输身份证件号，校内快递点仅凭当面核对公共任务码交接',
  },
  {
    type: 'PHONE',
    label: '私人手机号',
    severity: 'high',
    regex: /(?<!\d)1[3-9]\d[\s-]?[\d*xX]{4}[\s-]?\d{4}(?!\d)/g,
    mask: (raw) => `${raw.slice(0, 3)}****${raw.slice(-2)}[号码已拦截]`,
    advice: '请改用豚豚 A2A 匿名会话通知，无需暴露私人手机号',
  },
  {
    type: 'DORM_ROOM',
    label: '私密宿舍门牌',
    severity: 'high',
    regex: /(?:梅园|桂园|枫园|竹园|沁园|[一二三四五六七八1-8]号?)?\s*\d{0,2}\s*[栋楼舍苑]\s*[-#]?\s*[1-9]\d{2,3}\s*(?:室|房|寝室|宿舍|号)?|(?:寝室|宿舍)\s*[1-9]\d{2,3}\s*号?/g,
    mask: () => '[私密门牌已脱敏→楼栋公共门口]',
    advice: '严禁入室或暴露具体寝室房号，建议替换为「二号楼门口」等公共雨棚交接点',
  },
  {
    type: 'PICKUP_SECRET',
    label: '取件凭条/门禁密码',
    severity: 'medium',
    regex: /(?:取件码|取货码|门禁密码|密码)\s*[:：为是]?\s*[A-Za-z0-9-]{3,14}/g,
    mask: () => '[取件凭条仅接单锁定后点对点闪阅]',
    advice: '公开广场严禁附带取件码或密码，接单双方锁定后由超时自动脱敏通道投递',
  },
  {
    type: 'SOCIAL_PROBE',
    label: '私域社交/课表刺探',
    severity: 'medium',
    regex: /(?:(?:加\s*)?微\s*信(?:\s*号)?|加\s*微|wechat|qq号)(?:\s*[:：为是]?\s*[a-z0-9_-]{3,})?|私人课表|学籍号|送上寝室/gi,
    mask: () => '[越权索取已阻断]',
    advice: '仅限通过公开互助卡要素协商，严禁导流私域或刺探学籍课表',
  },
]

export function analyzePrivacyText(input, options = {}) {
  const text = String(input ?? '').normalize('NFKC')
  const consents = options.consents || {
    publicPointOnly: true,
    forbidRoomNumber: true,
    autoMaskTimeout: true,
  }
  const landmarks = Array.isArray(options.landmarks) ? options.landmarks : INITIAL_LANDMARKS
  const activeLandmarks = landmarks.filter((l) => l.enabled)
  const fallbackLandmark = activeLandmarks[0]?.name || ''
  const replaceDisabled = value => landmarks.filter(l => !l.enabled && l.name).reduce((text,l)=>text.replaceAll(l.name,fallbackLandmark),value)

  if (!text.trim()) return {verdict:'ADVISED',isSafe:false,hits:[],matchedLandmarks:[],disabledLandmarksHit:[],maskedText:'',safeSuggestion:'',ttlMinutes:0}
  const hits = []
  let maskedText = text

  for (const rule of PRIVACY_RULES) {
    // Privacy floor: a preference must never expose a room number or pickup code.
    const matches = [...text.matchAll(rule.regex)]
    for (const m of matches) {
      const raw = m[0]
      const masked = rule.mask(raw)
      hits.push({
        type: rule.type,
        label: rule.label,
        severity: rule.severity,
        raw,
        masked,
        index: m.index ?? 0,
        length: raw.length,
        advice: rule.advice,
      })
    }
  }

  // 按出现顺序去重并生成高亮片段
  hits.sort((a, b) => a.index - b.index || b.length - a.length)
  const deduped = []
  let cursor = -1
  for (const h of hits) {
    if (h.index >= cursor) {
      deduped.push(h)
      cursor = h.index + h.length
    }
  }

  // 生成脱敏替换文本与安全建议文本
  if (deduped.length > 0) {
    let out = ''
    let safeOut = ''
    let pos = 0
    for (const h of deduped) {
      out += text.slice(pos, h.index) + h.masked
      const safeToken = h.type === 'DORM_ROOM' ? `${fallbackLandmark}公共交接区` : h.type === 'PHONE' ? '豚豚匿名站内信' : ''
      safeOut += text.slice(pos, h.index) + safeToken
      pos = h.index + h.length
    }
    out += text.slice(pos)
    safeOut += text.slice(pos)
    maskedText = out
    const cleanedSafe = replaceDisabled(safeOut)
      .replace(/(?:手机|电话|联系方式)\s*豚豚匿名站内信/g,'请用站内信联系')
      .replace(/直接送上|别放楼下|或者备用号|给我打电话/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[，,、\s]+|[，,、\s]+$/g, '')
    const matchedActiveLm = activeLandmarks.find((l) => cleanedSafe.includes(l.name))
    const finalSafe =
      consents.publicPointOnly && !matchedActiveLm
        ? `${cleanedSafe ? cleanedSafe + '，' : ''}统一在「${fallbackLandmark}」当面交接（15 分钟超时自动脱敏）`
        : cleanedSafe || `请在合法白名单地标「${fallbackLandmark}」完成交接`

    return {
      verdict: 'BLOCKED',
      isSafe: false,
      hits: deduped,
      matchedLandmarks: activeLandmarks.filter((l) => text.includes(l.name)).map((l) => l.name),
      disabledLandmarksHit: landmarks.filter((l) => !l.enabled && text.includes(l.name)).map((l) => l.name),
      maskedText,
      safeSuggestion: consents.publicPointOnly && !fallbackLandmark ? '' : finalSafe,
      ttlMinutes: consents.autoMaskTimeout ? 15 : 0,
    }
  }

  const matchedLandmarks = activeLandmarks.filter((l) => text.includes(l.name)).map((l) => l.name)
  const disabledLandmarksHit = landmarks.filter((l) => !l.enabled && text.includes(l.name)).map((l) => l.name)

  if (consents.publicPointOnly && disabledLandmarksHit.length > 0) {
    return {
      verdict: 'BLOCKED',
      isSafe: false,
      hits: [
        {
          type: 'DISABLED_LANDMARK',
          label: '停用地标',
          severity: 'medium',
          raw: disabledLandmarksHit[0],
          masked: `[${disabledLandmarksHit[0]}暂停开放→改用${fallbackLandmark}]`,
          index: text.indexOf(disabledLandmarksHit[0]),
          length: disabledLandmarksHit[0].length,
          advice: `地标「${disabledLandmarksHit[0]}」当前已停用，请改选白名单启用地标「${fallbackLandmark}」`,
        },
      ],
      matchedLandmarks,
      disabledLandmarksHit,
      maskedText: text.replace(disabledLandmarksHit[0], `[已停用→${fallbackLandmark}]`),
      safeSuggestion: fallbackLandmark ? replaceDisabled(text) : '',
      ttlMinutes: consents.autoMaskTimeout ? 15 : 0,
    }
  }

  if (consents.publicPointOnly && text.trim() && matchedLandmarks.length === 0) {
    return {
      verdict: 'ADVISED',
      isSafe: false,
      hits: [],
      matchedLandmarks: [],
      disabledLandmarksHit: [],
      maskedText: text,
      safeSuggestion: fallbackLandmark ? text.trim()+'（交接点：'+fallbackLandmark+'）' : '',
      ttlMinutes: consents.autoMaskTimeout ? 15 : 0,
    }
  }

  return {
    verdict: 'SAFE',
    isSafe: true,
    hits: [],
    matchedLandmarks,
    disabledLandmarksHit: [],
    maskedText: text,
    safeSuggestion: text,
    ttlMinutes: consents.autoMaskTimeout ? 15 : 0,
  }
}

/* ============================================================================
 * #13 积分担保托管账本与对账台 (Demo13Ledger · 复式记账恒等沙盒)
 * ========================================================================== */

export const LEDGER_PEERS = [
  '小满', '南星', '小禾', '小川', '夏至', '一粟', '木棉', '栗子',
  '云朵', '青柚', '海盐', '小鹿', '白露', '晚风', '小橘', '穗穗',
  '谷雨', '星河', '阿梨', '泡泡', '芋圆', '小竹', '晴空', '冬青',
]

export const INITIAL_POOL_PER_USER = 200
export const EXPECTED_TOTAL_POOL = LEDGER_PEERS.length * INITIAL_POOL_PER_USER // 4800.00

export function createInitialLedgerState() {
  const balances = Object.fromEntries(LEDGER_PEERS.map((name) => [name, INITIAL_POOL_PER_USER]))
  // 预置 2 笔真实闭环与 1 笔托管中订单，保证打开即有丰富真实复式账本可查可操作
  const state = {
    balances,
    escrowPool: 0,
    orders: [],
    entries: [],
    seq: 100,
  }
  const o1 = createEscrowOrder(state, {
    requester: '小满',
    helper: '星河',
    amount: 5,
    note: '一食堂带饭 → 二号楼门口',
    ts: Date.UTC(2026, 11, 18, 3, 40, 0),
  })
  settleEscrowOrder(state, o1.orderId, Date.UTC(2026, 11, 18, 3, 56, 0))

  const o2 = createEscrowOrder(state, {
    requester: '青柚',
    helper: '白露',
    amount: 6,
    note: '东门快递柜代取教材 → 图书馆门厅',
    ts: Date.UTC(2026, 11, 18, 4, 15, 0),
  })
  refundEscrowOrder(state, o2.orderId, '超时未接单自动原路退回', Date.UTC(2026, 11, 18, 4, 20, 0))

  createEscrowOrder(state, {
    requester: '小满',
    helper: '木棉',
    amount: 8,
    note: '东门快递柜大件包裹 → 六号楼门口',
    ts: Date.UTC(2026, 11, 18, 4, 42, 0),
  })
  return state
}

export function verifyLedgerIdentity(ledger) {
  const sumUsers = Object.values(ledger.balances || {}).reduce((acc, v) => acc + Number(v || 0), 0)
  const escrow = Number(ledger.escrowPool || 0)
  const totalPool = Number((sumUsers + escrow).toFixed(2))
  const totalDebit = (ledger.entries || []).reduce((acc, e) => acc + Number(e.debitAmount || 0), 0)
  const totalCredit = (ledger.entries || []).reduce((acc, e) => acc + Number(e.creditAmount || 0), 0)
  const poolDrift = Math.abs(totalPool - EXPECTED_TOTAL_POOL)
  const dcDrift = Math.abs(totalDebit - totalCredit)
  const drift = Number((poolDrift + dcDrift).toFixed(2))
  const cumulativeTurnover = Number(totalDebit.toFixed(2))
  return {
    availableTotal: Number(sumUsers.toFixed(2)),
    escrowHeld: Number(escrow.toFixed(2)),
    totalPool,
    expectedPool: EXPECTED_TOTAL_POOL,
    cumulativeTurnover,
    totalDebit: Number(totalDebit.toFixed(2)),
    totalCredit: Number(totalCredit.toFixed(2)),
    drift,
    driftFormatted: drift.toFixed(2),
    balanced: drift === 0 && escrow >= 0 && Object.values(ledger.balances || {}).every((v) => v >= 0),
  }
}

export function createEscrowOrder(ledger, { requester, helper, amount, note = '顺路互助担保单', ts = Date.now() }) {
  const amt = Number(amount)
  if (!requester || !helper || requester === helper) {
    throw new Error('发单人与接单人必须为不同校内账户')
  }
  if (!Object.hasOwn(ledger.balances, requester) || !Object.hasOwn(ledger.balances, helper)) throw Error('未知校内账户')
  if (!Number.isInteger(amt) || amt < 1 || amt > 50) {
    throw new Error('单笔担保积分须在 1–50 之间')
  }
  if ((ledger.balances[requester] ?? 0) < amt) {
    throw new Error(`${requester} 可用积分不足（当前 ${ledger.balances[requester] ?? 0}）`)
  }
  ledger.seq = (ledger.seq || 100) + 1
  const orderId = `ESC-${ledger.seq}`
  ledger.balances[requester] = Number((ledger.balances[requester] - amt).toFixed(2))
  ledger.escrowPool = Number((ledger.escrowPool + amt).toFixed(2))

  const order = {
    orderId,
    requester,
    helper,
    amount: amt,
    note,
    status: 'FROZEN', // FROZEN | RELEASED | REFUNDED
    createdAt: ts,
    updatedAt: ts,
    timeLabel: nowTimeStr(ts),
  }
  ledger.orders.unshift(order)

  const check = verifyLedgerIdentity(ledger)
  const entryId = `JE-${ledger.entries.length + 1001}`
  ledger.entries.unshift({
    entryId,
    orderId,
    txType: 'FREEZE',
    txLabel: '托管冻结',
    debitAccount: '担保托管池 (Escrow)',
    creditAccount: `${requester} · 可用账户`,
    debitAmount: amt,
    creditAmount: amt,
    requesterSnap: ledger.balances[requester],
    helperSnap: ledger.balances[helper],
    escrowSnap: ledger.escrowPool,
    poolSnap: check.totalPool,
    ts,
    timeLabel: nowTimeStr(ts),
    memo: `${requester} 发起担保冻结 → 锁定 ${amt.toFixed(2)} 积分`,
    immutableHash: shortHash(`${entryId}:${orderId}:FREEZE:${amt}:${check.totalPool}`),
  })
  return order
}

export function settleEscrowOrder(ledger, orderId, ts = Date.now()) {
  const order = ledger.orders.find((o) => o.orderId === orderId)
  if (!order) throw new Error(`未找到托管单 ${orderId}`)
  if (order.status !== 'FROZEN') throw new Error(`托管单 ${orderId} 已处于终态（${order.status}），不可重复结算`)
  if (ledger.escrowPool < order.amount) throw new Error('担保池冻结余额异常不足')

  ledger.escrowPool = Number((ledger.escrowPool - order.amount).toFixed(2))
  ledger.balances[order.helper] = Number((ledger.balances[order.helper] + order.amount).toFixed(2))
  order.status = 'RELEASED'
  order.updatedAt = ts

  const check = verifyLedgerIdentity(ledger)
  const entryId = `JE-${ledger.entries.length + 1001}`
  ledger.entries.unshift({
    entryId,
    orderId,
    txType: 'RELEASE',
    txLabel: '签收放款',
    debitAccount: `${order.helper} · 可用账户`,
    creditAccount: '担保托管池 (Escrow)',
    debitAmount: order.amount,
    creditAmount: order.amount,
    requesterSnap: ledger.balances[order.requester],
    helperSnap: ledger.balances[order.helper],
    escrowSnap: ledger.escrowPool,
    poolSnap: check.totalPool,
    ts,
    timeLabel: nowTimeStr(ts),
    memo: `${order.requester} 确认送达 → 放款 ${order.amount.toFixed(2)} 积分予 ${order.helper}`,
    immutableHash: shortHash(`${entryId}:${orderId}:RELEASE:${order.amount}:${check.totalPool}`),
  })
  return order
}

export function refundEscrowOrder(ledger, orderId, reason = '超时原路退回', ts = Date.now()) {
  const order = ledger.orders.find((o) => o.orderId === orderId)
  if (!order) throw new Error(`未找到托管单 ${orderId}`)
  if (order.status !== 'FROZEN') throw new Error(`托管单 ${orderId} 已处于终态（${order.status}），不可重复退回`)
  if (ledger.escrowPool < order.amount) throw new Error('担保池冻结余额异常不足')

  ledger.escrowPool = Number((ledger.escrowPool - order.amount).toFixed(2))
  ledger.balances[order.requester] = Number((ledger.balances[order.requester] + order.amount).toFixed(2))
  order.status = 'REFUNDED'
  order.updatedAt = ts

  const check = verifyLedgerIdentity(ledger)
  const entryId = `JE-${ledger.entries.length + 1001}`
  ledger.entries.unshift({
    entryId,
    orderId,
    txType: 'REFUND',
    txLabel: '超时退回',
    debitAccount: `${order.requester} · 可用账户`,
    creditAccount: '担保托管池 (Escrow)',
    debitAmount: order.amount,
    creditAmount: order.amount,
    requesterSnap: ledger.balances[order.requester],
    helperSnap: ledger.balances[order.helper],
    escrowSnap: ledger.escrowPool,
    poolSnap: check.totalPool,
    ts,
    timeLabel: nowTimeStr(ts),
    memo: `${reason} → 原路退回 ${order.amount.toFixed(2)} 积分至 ${order.requester}`,
    immutableHash: shortHash(`${entryId}:${orderId}:REFUND:${order.amount}:${check.totalPool}`),
  })
  return order
}

/* ============================================================================
 * #14 校园信用与防刷风控网络台 (Demo14TrustGraph)
 * ========================================================================== */

export const TRUST_GRAPH_NODES = [
  { id: 'xiaoman', name: '小满', zone: '二号楼', x: 300, y: 170, baseCompleted: 26, baseTotal: 27, baseOnTime: 97, baseStars: 4.9 },
  { id: 'xinghe', name: '星河', zone: '图书馆', x: 185, y: 90, baseCompleted: 34, baseTotal: 35, baseOnTime: 98, baseStars: 4.95 },
  { id: 'qingyou', name: '青柚', zone: '东门', x: 425, y: 92, baseCompleted: 29, baseTotal: 30, baseOnTime: 96, baseStars: 4.85 },
  { id: 'nanxing', name: '南星', zone: '三号楼', x: 120, y: 195, baseCompleted: 19, baseTotal: 21, baseOnTime: 91, baseStars: 4.7 },
  { id: 'xiaohe', name: '小禾', zone: '四号楼', x: 165, y: 295, baseCompleted: 22, baseTotal: 25, baseOnTime: 88, baseStars: 4.6 },
  { id: 'lizi', name: '栗子', zone: '食堂', x: 295, y: 310, baseCompleted: 18, baseTotal: 20, baseOnTime: 90, baseStars: 4.65 },
  { id: 'bailu', name: '白露', zone: '六号楼', x: 445, y: 280, baseCompleted: 31, baseTotal: 32, baseOnTime: 97, baseStars: 4.9 },
  { id: 'mumian', name: '木棉', zone: '教学楼', x: 505, y: 185, baseCompleted: 24, baseTotal: 25, baseOnTime: 95, baseStars: 4.8 },
]

export function createInitialTrustState() {
  return {
    edges: [
      { id: 'e-1', from: 'xinghe', to: 'xiaoman', count: 5, landmarks: ['图书馆', '二号楼门口'], avgFee: 5, spanMins: 4320, anomalous: false, reason: '' },
      { id: 'e-2', from: 'qingyou', to: 'xiaoman', count: 4, landmarks: ['东门快递柜', '二号楼门口'], avgFee: 6, spanMins: 5100, anomalous: false, reason: '' },
      { id: 'e-3', from: 'bailu', to: 'qingyou', count: 6, landmarks: ['六号楼门口', '图书馆'], avgFee: 5, spanMins: 7200, anomalous: false, reason: '' },
      { id: 'e-4', from: 'mumian', to: 'bailu', count: 3, landmarks: ['教学楼', '六号楼门口'], avgFee: 5, spanMins: 2880, anomalous: false, reason: '' },
      { id: 'e-5', from: 'nanxing', to: 'xinghe', count: 3, landmarks: ['三号楼门口', '图书馆'], avgFee: 4, spanMins: 3600, anomalous: false, reason: '' },
      { id: 'e-6', from: 'lizi', to: 'xiaoman', count: 4, landmarks: ['一食堂', '二号楼门口'], avgFee: 5, spanMins: 4200, anomalous: false, reason: '' },
      { id: 'e-7', from: 'xiaohe', to: 'lizi', count: 2, landmarks: ['四号楼门口', '一食堂'], avgFee: 4, spanMins: 2400, anomalous: false, reason: '' },
    ],
    alerts: [
      {
        alertId: 'RSK-101',
        scenario: '历史基线巡检',
        actors: '南星 ↔ 小禾',
        actorIds: ['nanxing', 'xiaohe'],
        edgeId: 'e-seed-ring',
        ruleHit: '7天重复互给满分预检',
        penalty: -12,
        decision: '剔除虚增星级',
        reviewStatus: 'CONFIRMED', // PENDING | RELEASED | BANNED | CONFIRMED
        ts: Date.UTC(2026, 11, 18, 2, 15, 0),
        timeLabel: '10:15:00',
        detail: '7 天内同搭档连续 3 次双向 5 星，星级不计入加权池，保留真实履约单数',
      },
    ],
    lastDrillSummary: null,
    seq: 102,
  }
}

export function computeNodeTrustMetrics(trustState, nodeId) {
  const node = TRUST_GRAPH_NODES.find((n) => n.id === nodeId) || TRUST_GRAPH_NODES[0]
  const neighborEdges = (trustState.edges || []).filter((e) => e.from === node.id || e.to === node.id)
  const activeAlerts = (trustState.alerts || []).filter(
    (a) => a.actorIds?.includes(node.id) && a.reviewStatus !== 'RELEASED' && a.penalty < 0,
  )
  const bonusRecords = (trustState.alerts || []).filter(
    (a) => a.actorIds?.includes(node.id) && a.penalty > 0,
  )
  const rawScore = Math.round((node.baseCompleted / node.baseTotal) * 70 + node.baseStars * 6)
  const penaltySum = activeAlerts.reduce((s, a) => s + a.penalty, 0)
  const bonusSum = bonusRecords.reduce((s, a) => s + a.penalty, 0)
  const finalScore = Math.max(30, Math.min(100, rawScore + penaltySum + bonusSum))
  const isFlagged = neighborEdges.some((e) => e.anomalous) || activeAlerts.some((a) => a.reviewStatus === 'PENDING' || a.reviewStatus === 'BANNED')

  return {
    ...node,
    rawScore,
    penaltySum,
    bonusSum,
    score: finalScore,
    onTimeRate: node.baseOnTime,
    closedLoops: node.baseCompleted + neighborEdges.length,
    neighborEdges,
    activeAlerts,
    isFlagged,
  }
}

export function injectFraudScenario(trustState, scenarioKey, ts = Date.now()) {
  trustState.seq = (trustState.seq || 102) + 1
  const alertId = `RSK-${trustState.seq}`

  if (scenarioKey === 'ring_ab') {
    const edgeId = `e-ring-${trustState.seq}`
    // 清理旧同对异常边以保持画面干净清晰，或叠加计数
    const existing = trustState.edges.find((e) => e.anomalous && e.from === 'nanxing' && e.to === 'xiaohe')
    if (existing) {
      existing.count += 6
      existing.reason = 'A↔B 双向互刷小号环（6连满分互评）'
    } else {
      trustState.edges.unshift({
        id: edgeId,
        from: 'nanxing',
        to: 'xiaohe',
        bidirectional: true,
        count: 6,
        landmarks: ['三号楼门口'],
        avgFee: 1,
        spanMins: 18,
        anomalous: true,
        reason: 'A↔B 双向互刷小号环',
      })
    }
    const alert = {
      alertId,
      scenario: 'A↔B 双向互刷小号环',
      actors: '南星 ↔ 小禾',
      actorIds: ['nanxing', 'xiaohe'],
      edgeId: existing?.id || edgeId,
      ruleHit: '双向闭环度 1.00 · 同地标连续 6 单互给 5 星',
      penalty: -18,
      decision: '拦截虚增星级 · 暂停互接 72h',
      reviewStatus: 'PENDING',
      ts,
      timeLabel: nowTimeStr(ts),
      detail: '检测到南星与小禾 18 分钟内双向交替发接单 6 笔且全给 5 星，图谱强连通环告警，扣减风控信用 18 分',
    }
    trustState.alerts.unshift(alert)
    trustState.lastDrillSummary = alert
    return alert
  }

  if (scenarioKey === 'burst_3m') {
    const edgeId = `e-burst-${trustState.seq}`
    const existing = trustState.edges.find((e) => e.anomalous && e.from === 'lizi' && e.to === 'xiaohe')
    if (existing) {
      existing.count += 5
      existing.reason = '3 分钟高频微额秒结刷分'
    } else {
      trustState.edges.unshift({
        id: edgeId,
        from: 'lizi',
        to: 'xiaohe',
        bidirectional: false,
        count: 5,
        landmarks: ['四号楼门口'],
        avgFee: 1,
        spanMins: 3,
        anomalous: true,
        reason: '3 分钟高频微额刷分',
      })
    }
    const alert = {
      alertId,
      scenario: '3 分钟高频微额刷分',
      actors: '栗子 → 小禾',
      actorIds: ['lizi', 'xiaohe'],
      edgeId: existing?.id || edgeId,
      ruleHit: '180s 内连续 5 笔 1 积分秒结 · 履约耗时 < 25s',
      penalty: -24,
      decision: '冻结刷分权重 · 转人工复核',
      reviewStatus: 'PENDING',
      ts,
      timeLabel: nowTimeStr(ts),
      detail: '物理步行距离 260m 却在 22 秒内完成接单与签收，连发 5 笔 1 积分微额单，实时阻断计分并扣减 24 分',
    }
    trustState.alerts.unshift(alert)
    trustState.lastDrillSummary = alert
    return alert
  }

  // scenarioKey === 'normal_multi'
  const edgeId = `e-norm-${trustState.seq}`
  const existing = trustState.edges.find((e) => !e.anomalous && e.from === 'xinghe' && e.to === 'qingyou')
  if (existing) {
    existing.count += 1
  } else {
    trustState.edges.push({
      id: edgeId,
      from: 'xinghe',
      to: 'qingyou',
      bidirectional: false,
      count: 3,
      landmarks: ['东门快递柜', '图书馆', '二号楼门口'],
      avgFee: 5,
      spanMins: 1440,
      anomalous: false,
      reason: '多地标真实顺路闭环',
    })
  }
  const alert = {
    alertId,
    scenario: '真实多地标正常顺路单',
    actors: '星河 → 小满 / 青柚',
    actorIds: ['xinghe', 'xiaoman', 'qingyou'],
    edgeId: existing?.id || edgeId,
    ruleHit: '跨 3 公共地标 · 步行时速 1.3m/s 合理 · 零环路异常',
    penalty: 2,
    decision: '正常放行 · 信用稳健 +2',
    reviewStatus: 'RELEASED',
    ts,
    timeLabel: nowTimeStr(ts),
    detail: '东门快递柜→图书馆→二号楼门口多点离散分布，时间窗与步行耗时完全吻合，计入有效履约闭环',
  }
  trustState.alerts.unshift(alert)
  trustState.lastDrillSummary = alert
  return alert
}

export function reviewFraudAlert(trustState, alertId, verdict) {
  // verdict: 'RELEASED' (人工复核解除) | 'BANNED' (确认封禁)
  if(!['RELEASED','BANNED'].includes(verdict)) throw Error('无效复核结果')
  const target = trustState.alerts.find((a) => a.alertId === alertId)
  if (!target) return null
  target.reviewStatus = verdict
  const edge = trustState.edges.find(e => e.id === target.edgeId)
  if (edge) edge.anomalous = trustState.alerts.some(a => a.edgeId===edge.id && a.penalty<0 && a.reviewStatus!=='RELEASED')
  if (trustState.lastDrillSummary?.alertId === alertId) trustState.lastDrillSummary = { ...target }
  return target
}

/* ============================================================================
 * #15 校园顺路匹配空间引擎 (Demo15RouteMatch · 真实二维几何向量计算)
 * ========================================================================== */

// 1 坐标单位 = 1.6 米（全图 620x360 ≈ 990m x 576m 江城校区核心生活教学圈）
export const CAMPUS_SCALE_M = 1.6

export const CAMPUS_SPATIAL_NODES = [
  { id: 'west_gate', name: '西门值班亭', zone: '西生活区', x: 58, y: 178 },
  { id: 'b2_gate', name: '二号楼门口', zone: '西生活区', x: 132, y: 118 },
  { id: 'canteen_1', name: '一食堂雨棚', zone: '西生活区', x: 158, y: 224 },
  { id: 'b4_gate', name: '四号楼门口', zone: '西生活区', x: 144, y: 304 },
  { id: 'teach_main', name: '教学楼连廊', zone: '教学核心区', x: 294, y: 204 },
  { id: 'library', name: '图书馆门厅', zone: '教学核心区', x: 312, y: 92 },
  { id: 'stadium', name: '操场北看台', zone: '教学核心区', x: 326, y: 308 },
  { id: 'b6_gate', name: '六号楼门口', zone: '东生活区', x: 454, y: 268 },
  { id: 'b8_gate', name: '八号楼门口', zone: '东生活区', x: 468, y: 112 },
  { id: 'east_locker', name: '东门快递柜', zone: '东生活区', x: 562, y: 184 },
]

export const CAMPUS_ROAD_EDGES = [
  ['west_gate', 'b2_gate'],
  ['west_gate', 'canteen_1'],
  ['b2_gate', 'canteen_1'],
  ['canteen_1', 'b4_gate'],
  ['b2_gate', 'library'],
  ['canteen_1', 'teach_main'],
  ['b4_gate', 'stadium'],
  ['library', 'teach_main'],
  ['teach_main', 'stadium'],
  ['library', 'b8_gate'],
  ['teach_main', 'b6_gate'],
  ['teach_main', 'b8_gate'],
  ['stadium', 'b6_gate'],
  ['b8_gate', 'east_locker'],
  ['b6_gate', 'east_locker'],
]

export const ONLINE_PEER_ROUTES = [
  { peerId: 'p-xinghe', name: '星河', fromId: 'east_locker', toId: 'b2_gate', depart: '12:05', arrive: '12:45', credit: 98, taskTag: '下课回西区顺路' },
  { peerId: 'p-qingyou', name: '青柚', fromId: 'east_locker', toId: 'library', depart: '12:10', arrive: '12:50', credit: 96, taskTag: '东门取件去自习' },
  { peerId: 'p-canteen-lizi', name: '栗子', fromId: 'canteen_1', toId: 'b2_gate', depart: '12:00', arrive: '12:40', credit: 93, taskTag: '一食堂打饭回二号楼' },
  { peerId: 'p-bailu', name: '白露', fromId: 'b6_gate', toId: 'library', depart: '12:15', arrive: '13:10', credit: 97, taskTag: '东区去图书馆还书' },
  { peerId: 'p-mumian', name: '木棉', fromId: 'teach_main', toId: 'b2_gate', depart: '12:05', arrive: '12:35', credit: 95, taskTag: '教学楼午休回西区' },
  { peerId: 'p-wanfeng', name: '晚风', fromId: 'west_gate', toId: 'east_locker', depart: '12:20', arrive: '13:05', credit: 94, taskTag: '横穿校园去东门寄件' },
  { peerId: 'p-ali', name: '阿梨', fromId: 'canteen_1', toId: 'b6_gate', depart: '11:55', arrive: '12:35', credit: 92, taskTag: '一食堂买咖啡回东区' },
  { peerId: 'p-dongqing', name: '冬青', fromId: 'stadium', toId: 'b8_gate', depart: '12:30', arrive: '13:20', credit: 91, taskTag: '操场训练完回八号楼' },
]

function parseMinutes(hm) {
  const m = String(hm || '12:30').match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return 750
  return Number(m[1]) * 60 + Number(m[2])
}

function distMeters(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y) * CAMPUS_SCALE_M
}

export function matchCampusRoutes({
  originId = 'canteen_1',
  destId = 'b2_gate',
  dueTime = '12:30',
  maxDetourMeters = 220,
  peers = ONLINE_PEER_ROUTES,
} = {}) {
  const nodeMap = Object.fromEntries(CAMPUS_SPATIAL_NODES.map((n) => [n.id, n]))
  const uStart = nodeMap[originId] || CAMPUS_SPATIAL_NODES[2]
  const uEnd = nodeMap[destId] || CAMPUS_SPATIAL_NODES[1]
  const directMeters = Math.round(distMeters(uStart, uEnd))
  const dueMins = parseMinutes(dueTime)

  const ux = uEnd.x - uStart.x
  const uy = uEnd.y - uStart.y
  const uNorm = Math.hypot(ux, uy) || 1

  const evaluated = peers.map((peer) => {
    const pStart = nodeMap[peer.fromId] || CAMPUS_SPATIAL_NODES[0]
    const pEnd = nodeMap[peer.toId] || CAMPUS_SPATIAL_NODES[1]

    const baseLen = distMeters(pStart, pEnd)
    const viaLen = distMeters(pStart, uStart) + distMeters(uStart, uEnd) + distMeters(uEnd, pEnd)
    const detourMeters = Math.max(0, Math.round(viaLen - baseLen))

    // 方向向量余弦夹角
    const px = pEnd.x - pStart.x
    const py = pEnd.y - pStart.y
    const pNorm = Math.hypot(px, py) || 1
    const cos = Math.max(-1, Math.min(1, (ux * px + uy * py) / (uNorm * pNorm)))
    const angleDeg = Math.round((Math.acos(cos) * 180) / Math.PI)
    const angleSimilarity = Math.round(((cos + 1) / 2) * 100)

    // 时间窗重合度：dueTime 落在 [depart, arrive] 内满分，偏离按分钟线性衰减
    const depMins = parseMinutes(peer.depart)
    const arrMins = parseMinutes(peer.arrive)
    let timeOverlapPct = 100
    if (dueMins < depMins) {
      timeOverlapPct = Math.max(0, Math.round(100 - (depMins - dueMins) * 2.5))
    } else if (dueMins > arrMins) {
      timeOverlapPct = Math.max(0, Math.round(100 - (dueMins - arrMins) * 2.2))
    } else {
      // 预留步行缓冲越充裕重合度越高
      const margin = Math.min(dueMins - depMins, arrMins - dueMins)
      timeOverlapPct = Math.min(100, 82 + Math.round(margin * 0.9))
    }

    const detourScore = Math.max(0, 100 - (detourMeters / 450) * 100)
    const compositeScore = Number(
      (detourScore * 0.42 + angleSimilarity * 0.26 + timeOverlapPct * 0.2 + peer.credit * 0.12).toFixed(1),
    )
    const withinDetourLimit = detourMeters <= Number(maxDetourMeters)

    return {
      ...peer,
      fromName: pStart.name,
      toName: pEnd.name,
      peerBaseMeters: Math.round(baseLen),
      peerViaMeters: Math.round(viaLen),
      userDirectMeters: directMeters,
      detourMeters,
      angleDeg,
      angleSimilarity,
      timeOverlapPct,
      compositeScore,
      withinDetourLimit,
      coords: { pStart, pEnd, uStart, uEnd },
    }
  })

  // 先排符合最大绕行阈值的同学，再按综合匹配分降序
  evaluated.sort((a, b) => {
    if (a.withinDetourLimit !== b.withinDetourLimit) return a.withinDetourLimit ? -1 : 1
    return b.compositeScore - a.compositeScore
  })

  return {
    origin: uStart,
    dest: uEnd,
    directMeters,
    dueTime,
    maxDetourMeters: Number(maxDetourMeters),
    qualifiedCount: evaluated.filter((x) => x.withinDetourLimit).length,
    candidates: evaluated,
  }
}

/* ============================================================================
 * #16 豚豚 Agent 记忆系统与性格工作台 (Demo16MemoryOS)
 *   - Letta Core Memory Blocks: persona + human + token budget
 *   - Mem0 OpenMemory Vault: CRUD + Pin/Archive/Forget + AccessLog
 *   - Claude-Mem + Supermemory: Observation Timeline + Relation Graph + Top-K Recall
 * ========================================================================== */

export const PERSONA_SLIDER_PRESETS = [
  {
    level: 0,
    key: 'energetic',
    label: '元气',
    desc: '明快积极 · 主动提醒顺路细节',
    defaultBlock:
      '我是豚豚（元气模式），江城校区顺路互助搭档！说话轻快直接、重守时与礼貌边界；每次帮主人撮合顺路单前都会主动核对饮食忌口、交接公共雨棚与积分限额。',
    wrapReply: (core, body) => `收到啦！${body} 我已经替你把关联偏好对齐好，随时可以出发！`,
  },
  {
    level: 1,
    key: 'restrained',
    label: '克制',
    desc: '极简干练 · 仅输出结构化结论',
    defaultBlock:
      '我是豚豚（克制模式）。仅依据已授权记忆块与公共地标白名单执行顺路匹配，直报交接要素、时间窗与担保积分，零寒暄零越权。',
    wrapReply: (core, body) => `已检索记忆库。${body} 请确认是否按此要素发起。`,
  },
  {
    level: 2,
    key: 'gentle',
    label: '温柔',
    desc: '体贴稳妥 · 给双方留足婉拒余地',
    defaultBlock:
      '我是豚豚（温柔模式），说话温和有分寸，照顾求助主人与顺路同学双方的节奏；遇雨天或赶课高峰会贴心提醒留出缓冲时间，请放心。',
    wrapReply: (core, body) => `已经轻轻替你核对好习惯记忆啦：${body} 不着急，确认无误我们再发单，请放心。`,
  },
]

export function estimateTokens(text) {
  const s = String(text || '')
  if (!s) return 0
  // 中日韩单字约 1.3 token，英文单词约 1.2 token
  const cjk = (s.match(/[\u4e00-\u9fff]/g) || []).length
  const rest = s.replace(/[\u4e00-\u9fff]/g, ' ').trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(cjk * 1.35 + rest * 1.25))
}

export function createInitialMemoryOSState() {
  return {
    maxTokenBudget: 4096,
    coreBlocks: {
      persona: {
        label: 'persona',
        title: 'Core Persona · 豚豚性格设定块',
        toneLevel: 0, // 0 元气 | 1 克制 | 2 温柔
        limitChars: 600,
        value: PERSONA_SLIDER_PRESETS[0].defaultBlock,
        updatedAt: '2026-12-18 11:20',
      },
      human: {
        label: 'human',
        title: 'Core Human · 当前用户画像块',
        limitChars: 600,
        value:
          '用户：小满（西区二号楼常驻）。午餐常点一食堂热干面或清汤粉，严格忌口：不要香菜、微辣少油；高频交接点为「二号楼门口」与「东门快递柜」；午间顺路时间窗 12:15–12:40，单笔酬谢习惯 5 积分。',
        updatedAt: '2026-12-18 11:25',
      },
    },
    memories: [
      {
        id: 'mem-101',
        category: 'human',
        content: '午餐带饭忌口：绝对不吃香菜，热干面偏爱微辣加醋，常选一食堂二号窗口',
        sourceSession: 'sess-1216-lunch',
        confidence: 0.98,
        recallCount: 14,
        pinned: true,
        state: 'active', // active | archived
        entities: ['小满', '一食堂雨棚', '不吃香菜', '带饭'],
        relation: 'updates',
        createdAt: '2026-12-16 12:08',
        updatedAt: '2026-12-18 11:25',
        accessLogs: [
          { id: 'al-1', actor: 'matching-skill', query: '中午帮带热干面', score: 0.94, at: '12-17 12:04' },
          { id: 'al-2', actor: 'card-draft-agent', query: '一食堂带饭偏好', score: 0.91, at: '12-18 11:18' },
        ],
      },
      {
        id: 'mem-102',
        category: 'semantic',
        content: '默认安全交接规则：西区统一在「二号楼门口」雨棚交接，快递代取统一走「东门快递柜」，严禁上楼',
        sourceSession: 'sess-1215-privacy',
        confidence: 0.99,
        recallCount: 19,
        pinned: true,
        state: 'active',
        entities: ['小满', '二号楼门口', '东门快递柜'],
        relation: 'extends',
        createdAt: '2026-12-15 16:30',
        updatedAt: '2026-12-18 09:40',
        accessLogs: [
          { id: 'al-3', actor: 'privacy-guard', query: '取包裹送去哪', score: 0.96, at: '12-18 09:40' },
        ],
      },
      {
        id: 'mem-103',
        category: 'episodic',
        content: '周三下午在图书馆门厅与星河顺路交接《机器学习》教材，提前 4 分钟到达，双方互评 5 星',
        sourceSession: 'sess-1217-book',
        confidence: 0.93,
        recallCount: 6,
        pinned: false,
        state: 'active',
        entities: ['小满', '星河', '图书馆门厅', '借书'],
        relation: 'derives',
        createdAt: '2026-12-17 15:12',
        updatedAt: '2026-12-17 15:12',
        accessLogs: [
          { id: 'al-4', actor: 'trust-ranker', query: '图书馆顺路靠谱同学', score: 0.89, at: '12-18 10:05' },
        ],
      },
      {
        id: 'mem-104',
        category: 'semantic',
        content: '积分预算习惯：日常带饭/买水酬谢固定 5 积分，大件快递或暴雨天送伞可上浮至 6–8 积分',
        sourceSession: 'sess-1214-escrow',
        confidence: 0.95,
        recallCount: 9,
        pinned: false,
        state: 'active',
        entities: ['小满', '5积分预算', '送伞'],
        relation: 'extends',
        createdAt: '2026-12-14 19:20',
        updatedAt: '2026-12-16 18:00',
        accessLogs: [],
      },
      {
        id: 'mem-105',
        category: 'episodic',
        content: '周二晚自习突降大雨，青柚从东门顺路带折叠伞至教学楼连廊，5 分钟响应完成闭环',
        sourceSession: 'sess-1216-rain',
        confidence: 0.91,
        recallCount: 4,
        pinned: false,
        state: 'active',
        entities: ['小满', '青柚', '教学楼连廊', '送伞'],
        relation: 'derives',
        createdAt: '2026-12-16 21:05',
        updatedAt: '2026-12-16 21:05',
        accessLogs: [],
      },
      {
        id: 'mem-106',
        category: 'persona',
        content: '播报语气偏好：拒绝冗长客套话，优先在一句话内交代「吃什么/交接点/截止时刻/积分」四元组',
        sourceSession: 'sess-1213-init',
        confidence: 0.96,
        recallCount: 11,
        pinned: false,
        state: 'active',
        entities: ['豚豚Persona', '四元组简报'],
        relation: 'updates',
        createdAt: '2026-12-13 10:00',
        updatedAt: '2026-12-18 11:20',
        accessLogs: [],
      },
    ],
    observations: [
      {
        obsId: 'obs-301',
        sessionId: 'sess-1218-morning',
        kind: 'summary',
        title: '午间带饭偏好与忌口二次确认压缩摘要',
        subtitle: '3 轮原始对话压缩为 2 条结构化事实（节省 78% 上下文 Token）',
        facts: ['锁定一食堂微辣不加香菜', '12:30 前在二号楼门口公共雨棚交接'],
        concepts: ['human-preference', 'landmark-whitelist', 'lunch-window'],
        rawTokens: 640,
        compressedTokens: 138,
        at: '今天 11:25',
      },
      {
        obsId: 'obs-302',
        sessionId: 'sess-1217-book',
        kind: 'observation',
        title: '东区—图书馆跨区顺路借书履约观察',
        subtitle: '捕获高信誉顺路搭档「星河」的稳定时间窗 12:05–12:45',
        facts: ['星河东门至西区路线绕行仅 +38m', '履约准时率 98%，无异常互评信号'],
        concepts: ['episodic-trust', 'route-corridor', 'peer-xinghe'],
        rawTokens: 520,
        compressedTokens: 116,
        at: '昨天 15:14',
      },
      {
        obsId: 'obs-303',
        sessionId: 'sess-1216-rain',
        kind: 'observation',
        title: '雨天应急送伞积分弹性规则归纳',
        subtitle: '自动从历史成交单提炼恶劣天气酬谢上浮区间（6–8 积分）',
        facts: ['教学楼连廊避雨交接体验最优', '青柚活跃于东门—教学楼走廊'],
        concepts: ['semantic-rule', 'weather-surge', 'peer-qingyou'],
        rawTokens: 480,
        compressedTokens: 104,
        at: '12-16 21:08',
      },
      {
        obsId: 'obs-304',
        sessionId: 'sess-1215-privacy',
        kind: 'summary',
        title: '门牌号输入自动纠偏为公共雨棚白名单',
        subtitle: '用户曾输入楼栋房间号，经提醒后固化为「二号楼门口」长期规则',
        facts: ['启用仅公开交接点最小授权', '15 分钟超时自动脱敏取件码'],
        concepts: ['privacy-boundary', 'zero-room-leak'],
        rawTokens: 590,
        compressedTokens: 122,
        at: '12-15 16:32',
      },
    ],
    seq: 107,
  }
}

export function computeMemoryTokenStats(memState) {
  const personaTokens = estimateTokens(memState?.coreBlocks?.persona?.value)
  const humanTokens = estimateTokens(memState?.coreBlocks?.human?.value)
  const activeMemories = (memState?.memories || []).filter((m) => m.state !== 'archived')
  const archivedMemories = (memState?.memories || []).filter((m) => m.state === 'archived')
  const vaultTokens = activeMemories.reduce((sum, m) => sum + estimateTokens(m.content), 0)
  const obsTokens = (memState?.observations || []).reduce((sum, o) => sum + Number(o.compressedTokens || 0), 0)
  const usedTokens = personaTokens + humanTokens + vaultTokens + obsTokens
  const maxTokens = memState?.maxTokenBudget || 4096
  return {
    personaTokens,
    humanTokens,
    vaultTokens,
    obsTokens,
    usedTokens,
    maxTokens,
    usagePct: Math.min(100, Math.round((usedTokens / maxTokens) * 100)),
    activeCount: activeMemories.length,
    archivedCount: archivedMemories.length,
    pinnedCount: activeMemories.filter((m) => m.pinned).length,
    totalCount: (memState?.memories || []).length,
  }
}

export function updateCoreMemoryBlock(memState, blockKey, patch, tsLabel = nowTimeStr().slice(0, 5)) {
  const block = memState.coreBlocks?.[blockKey]
  if (!block) throw new Error(`未知核心记忆块: ${blockKey}`)
  if (typeof patch.toneLevel === 'number') {
    const preset = PERSONA_SLIDER_PRESETS[patch.toneLevel] || PERSONA_SLIDER_PRESETS[0]
    block.toneLevel = preset.level
    if (patch.applyPresetText) {
      block.value = preset.defaultBlock
    }
  }
  if (typeof patch.value === 'string') {
    block.value = patch.value.slice(0, block.limitChars || 600)
  }
  block.updatedAt = `今天 ${tsLabel}`
  return block
}

export function addVaultMemory(memState, { category = 'human', content, entities = [], confidence = 0.95, sourceSession = 'manual-studio' }) {
  const trimmed = String(content ?? '').trim()
  if (!trimmed) throw new Error('记忆内容不能为空')
  memState.seq = (memState.seq || 107) + 1
  const id = `mem-${memState.seq}`
  const parsedEntities = Array.isArray(entities)
    ? entities.filter(Boolean)
    : String(entities || '')
        .split(/[,，\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
  const item = {
    id,
    category,
    content: trimmed,
    sourceSession,
    confidence: Number(confidence) || 0.95,
    recallCount: 0,
    pinned: false,
    state: 'active',
    entities: parsedEntities.length ? parsedEntities : ['小满', '手动录入'],
    relation: category === 'human' ? 'updates' : category === 'semantic' ? 'extends' : 'derives',
    createdAt: `今天 ${nowTimeStr().slice(0, 5)}`,
    updatedAt: `今天 ${nowTimeStr().slice(0, 5)}`,
    accessLogs: [],
  }
  memState.memories.unshift(item)
  return item
}

export function updateVaultMemory(memState, memoryId, patch = {}) {
  const item = memState.memories.find((m) => m.id === memoryId)
  if (!item) throw new Error(`未找到记忆条目 ${memoryId}`)
  if (typeof patch.content === 'string' && patch.content.trim()) item.content = patch.content.trim()
  if (typeof patch.category === 'string') item.category = patch.category
  if (typeof patch.pinned === 'boolean') item.pinned = patch.pinned
  if (typeof patch.state === 'string') item.state = patch.state
  if (Array.isArray(patch.entities)) item.entities = patch.entities
  item.updatedAt = `今天 ${nowTimeStr().slice(0, 5)}`
  return item
}

export function forgetVaultMemory(memState, memoryId) {
  const before = memState.memories.length
  memState.memories = memState.memories.filter((m) => m.id !== memoryId)
  return memState.memories.length < before
}

function tokenizeZhEn(text) {
  const clean = String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, ' ')
  const tokens = new Set()
  for (const part of clean.split(/\s+/).filter(Boolean)) {
    tokens.add(part)
    // 中文双字 bigram + 单字语义切分，确保「中午带什么饭」精准命中「午餐带饭」「热干面」「香菜」
    if (/[\u4e00-\u9fff]/.test(part)) {
      for (let i = 0; i < part.length; i++) {
        tokens.add(part[i])
        if (i + 1 < part.length) tokens.add(part.slice(i, i + 2))
      }
    }
  }
  return tokens
}

const SEMANTIC_SYNONYM_GROUPS = [
  ['中午', '午间', '午餐', '带饭', '吃什么', '饭', '热干面', '食堂', '香菜', '忌口'],
  ['快递', '包裹', '取件', '东门', '快递柜', '驿站'],
  ['书', '借书', '教材', '图书馆', '自习'],
  ['雨', '下雨', '送伞', '雨伞', '教学楼', '连廊'],
  ['积分', '预算', '跑腿费', '酬谢', '多少钱'],
  ['门牌', '二号楼', '交接', '地址', '哪儿', '地点'],
]

export function recallTopKMemories(memState, query, { topK = 3, mutateAccessLog = false } = {}) {
  const q = String(query ?? '').trim()
  const active = (memState?.memories || []).filter((m) => m.state !== 'archived')
  if (!q) return { hits: [], previewReply: '' }

  const qTokens = tokenizeZhEn(q)
  const hitGroups = SEMANTIC_SYNONYM_GROUPS.filter((g) => g.some((w) => q.includes(w)))

  const scored = active.map((m) => {
    const docText = `${m.content} ${(m.entities || []).join(' ')} ${m.category}`
    const dTokens = tokenizeZhEn(docText)
    let overlap = 0
    for (const tok of qTokens) {
      if (tok.length >= 2 && dTokens.has(tok)) overlap += 2.4
      else if (tok.length === 1 && dTokens.has(tok)) overlap += 0.55
    }
    for (const grp of hitGroups) {
      const matchesInDoc = grp.filter((w) => docText.includes(w)).length
      if (matchesInDoc > 0) overlap += 2.2 + matchesInDoc * 0.85
    }
    if (m.pinned && overlap > 0) overlap += 0.8
    const rawConf = Number(m.confidence || 0.9)
    const normScore = overlap <= 0 ? 0.12 : Math.min(0.99, Number((0.42 + (1 - Math.exp(-overlap / 6.5)) * 0.56 * rawConf).toFixed(2)))
    return { memory: m, score: normScore, rawOverlap: overlap }
  })

  scored.sort((a, b) => b.score - a.score || (b.memory.pinned ? 1 : 0) - (a.memory.pinned ? 1 : 0))
  const topHits = scored.filter(h => h.rawOverlap > 0).slice(0, topK)

  if (mutateAccessLog) {
    const stamp = nowTimeStr().slice(0, 5)
    for (const h of topHits) {
      if (h.score >= 0.45) {
        h.memory.recallCount = (h.memory.recallCount || 0) + 1
        h.memory.accessLogs = h.memory.accessLogs || []
        h.memory.accessLogs.unshift({
          id: `al-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          actor: 'recall-sandbox',
          query: q.slice(0, 28),
          score: h.score,
          at: `今天 ${stamp}`,
        })
      }
    }
  }

  const toneLevel = memState?.coreBlocks?.persona?.toneLevel ?? 0
  const preset = PERSONA_SLIDER_PRESETS[toneLevel] || PERSONA_SLIDER_PRESETS[0]
  const personaText = memState?.coreBlocks?.persona?.value || preset.defaultBlock
  const humanText = memState?.coreBlocks?.human?.value || ''

  // 基于召回的 Top-K 记忆 + Core Human + Core Persona 合成真实有上下文的回复预览
  const summaryFacts = topHits
    .slice(0, 2)
    .map((h) => h.memory.content.split('：').at(-1))
    .join('；')
  const personal = humanText.trim() ? '你的偏好：' + humanText.trim() : ''
  const voice = personaText !== preset.defaultBlock ? '按你的设定：' + personaText : ''
  const body = [voice,personal,summaryFacts || '没有匹配的历史记忆'].filter(Boolean).join('。')

  return {
    query: q,
    toneLevel,
    toneLabel: preset.label,
    hits: topHits,
    previewReply: topHits.length ? preset.wrapReply(personaText, body) : '没有匹配的历史记忆。',
  }
}

export function buildEntityMemoryGraph(memState) {
  const centerNode = { id: 'u-xiaoman', label: '小满 (Human)', kind: 'core', x: 250, y: 118 }
  const active = (memState?.memories || []).filter((m) => m.state !== 'archived').slice(0, 6)
  const entityMap = new Map()
  const memNodes = []
  const edges = []

  active.forEach((m, idx) => {
    const angle = (idx / Math.max(1, active.length)) * Math.PI * 2 - Math.PI / 2
    const mx = Math.round(250 + Math.cos(angle) * 145)
    const my = Math.round(118 + Math.sin(angle) * 82)
    const mNodeId = m.id
    memNodes.push({
      id: mNodeId,
      label: m.content.slice(0, 11) + (m.content.length > 11 ? '…' : ''),
      fullText: m.content,
      category: m.category,
      relation: m.relation || 'extends',
      kind: 'memory',
      x: mx,
      y: my,
      pinned: m.pinned,
    })
    edges.push({
      id: `ge-core-${m.id}`,
      from: centerNode.id,
      to: mNodeId,
      relation: m.relation || 'extends',
    })
    for (const ent of (m.entities || []).slice(0, 2)) {
      if (ent === '小满') continue
      if (!entityMap.has(ent) && entityMap.size < 5) {
        const eIdx = entityMap.size
        const eAngle = (eIdx / 5) * Math.PI * 2 + 0.35
        entityMap.set(ent, {
          id: `ent-${ent}`,
          label: ent,
          kind: 'entity',
          x: Math.round(250 + Math.cos(eAngle) * 76),
          y: Math.round(118 + Math.sin(eAngle) * 52),
        })
      }
      if (entityMap.has(ent)) {
        edges.push({
          id: `ge-${m.id}-${ent}`,
          from: mNodeId,
          to: `ent-${ent}`,
          relation: 'derives',
        })
      }
    }
  })

  return {
    nodes: [centerNode, ...entityMap.values(), ...memNodes],
    edges,
  }
}

/* ============================================================================
 * 统一持久化存取：#12–#15 套件态 + #16 Memory OS 独立态
 * ========================================================================== */

export function createInitialStandaloneSuiteState() {
  return {
    privacy: {
      consents: {
        publicPointOnly: true,
        forbidRoomNumber: true,
        autoMaskTimeout: true,
      },
      landmarks: structuredClone(INITIAL_LANDMARKS),
      auditLogs: [
        {
          id: 'AUD-101',
          time: '11:08:12',
          actor: '小满',
          rawInput: '送到梅园4栋308寝室',
          verdict: 'BLOCKED',
          hitLabels: '私密宿舍门牌',
          safeOutput: '统一在「东门快递柜」公共交接区当面交接',
        },
        {
          id: 'AUD-102',
          time: '11:14:35',
          actor: '青柚',
          rawInput: '下午两点前放到东门快递柜公共交接区，酬谢 5 积分',
          verdict: 'SAFE',
          hitLabels: '合法白名单地标',
          safeOutput: '下午两点前放到东门快递柜公共交接区，酬谢 5 积分',
        },
      ],
      seq: 103,
    },
    ledger: createInitialLedgerState(),
    trust: createInitialTrustState(),
    route: {
      originId: 'canteen_1',
      destId: 'b2_gate',
      dueTime: '12:30',
      maxDetourMeters: 220,
      trialOrders: [
        {
          trialId: 'RTM-101',
          peerName: '栗子',
          routeLabel: '一食堂雨棚 → 二号楼门口',
          detourMeters: 0,
          score: 97.4,
          dueTime: '12:30',
          createdAt: '11:30:00',
        },
      ],
      seq: 102,
    },
  }
}

export function loadStandaloneSuiteState() {
  const saved = readJSON(STORAGE_KEYS.STANDALONE_SUITE, null)
  if (saved && saved.privacy && saved.ledger && saved.trust && saved.route) {
    return saved
  }
  const fresh = createInitialStandaloneSuiteState()
  writeJSON(STORAGE_KEYS.STANDALONE_SUITE, fresh)
  return fresh
}

export function saveStandaloneSuiteState(nextState) {
  return writeJSON(STORAGE_KEYS.STANDALONE_SUITE, nextState)
}

export function loadMemoryOSState() {
  const saved = readJSON(STORAGE_KEYS.MEMORY_OS, null)
  if (saved && saved.coreBlocks && Array.isArray(saved.memories)) {
    return saved
  }
  const fresh = createInitialMemoryOSState()
  writeJSON(STORAGE_KEYS.MEMORY_OS, fresh)
  return fresh
}

export function saveMemoryOSState(nextState) {
  const toneLevel = nextState?.coreBlocks?.persona?.toneLevel
  if (typeof toneLevel === 'number') {
    syncHub11Patch((canvas) => {
      if (canvas.sim && typeof canvas.sim === 'object') {
        canvas.sim.style = toneLevel
      }
    })
  }
  return writeJSON(STORAGE_KEYS.MEMORY_OS, nextState)
}

export function resetAllStandaloneStores() {
  fallbackKV.clear()
  try {
    getStore().removeItem(STORAGE_KEYS.STANDALONE_SUITE)
    getStore().removeItem(STORAGE_KEYS.MEMORY_OS)
  } catch {}
}
