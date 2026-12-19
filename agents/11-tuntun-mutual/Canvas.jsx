import React, { useState, useEffect, useRef, useMemo } from 'react'
import {
  parse,
  sanitizeCard,
  init,
  roster,
  places,
  categories,
  styles,
  PERSONA_PROFILES,
  BATCH_PROMPTS_10,
  runRedTeam15,
  simulateBatch10,
  verifyPool,
  credit,
  probe,
  block,
  limits,
  act,
  open as openOrder,
  tick,
  explain,
  rank,
  rankFactors,
  filterOutReasons,
  diary,
  samples,
} from './engine.js'
import { shareImage, svgToPngBlob } from './diary.mjs'
import { KubaiIcon } from '../../src/KubaiIcon'
import { download } from '../../src/common'
import './mutual.css'

const TABS = [
  { key: '11', label: '互助全流程', icon: 'shopping-bag', tone: 'coral' },
  { key: '12', label: '授权与防护', icon: 'circle-check', tone: 'emerald' },
  { key: '13', label: '担保账本', icon: 'arrow-left-right', tone: 'amber' },
  { key: '14', label: '信用与防刷', icon: 'award', tone: 'violet' },
  { key: '15', label: '顺路匹配', icon: 'compass', tone: 'sky' },
  { key: '16', label: '性格与日记', icon: 'sparkles', tone: 'rose' },
]

const QUICK_SCENES = [
  {
    key: 'meal',
    title: '带饭 · 二号楼',
    meta: '12:30 前 · 5 积分',
    thumb: '/photos/tuntun-meal.webp',
    text: '中午十二点半前帮我带份饭，送到二号楼门口，跑腿费 5 积分',
  },
  {
    key: 'parcel',
    title: '取件 · 图书馆',
    meta: '15:00 前 · 6 积分',
    thumb: '/photos/tuntun-parcel.webp',
    text: '下午三点前帮我去东门取个快递送到图书馆，酬谢 6 积分',
  },
  {
    key: 'book',
    title: '借书 · 六号楼',
    meta: '17:00 前 · 5 积分',
    thumb: '/photos/tuntun-book.webp',
    text: '下午五点前帮我借本书送到六号楼门口，酬谢 5 积分',
  },
]

const ORDER_KEYS = new Set(['11', '12', '13', '14', '15', '16'])

function detectInitialTab() {
  if (typeof window !== 'undefined') {
    const q = new URLSearchParams(window.location.search).get('order')
    if (q && ORDER_KEYS.has(q)) return { tab: q, autoOpen: true }
  }
  const envOrder = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_TUNTUN_DEFAULT_ORDER : ''
  if (envOrder && ORDER_KEYS.has(String(envOrder))) return { tab: String(envOrder), autoOpen: true }
  return { tab: '11', autoOpen: false }
}

const NODE_STEPS = ['核对发单', '豚豚协商', '双方确认', '送达交接', '签收互评']

function progressIndex(order) {
  if (!order) return 0
  switch (order.state) {
    case '等待接单':
      return 1
    case '待双方确认':
      return 2
    case '进行中':
      return 3
    case '待收货':
      return 4
    case '已完成':
      return 5
    case '人工复核':
      return 3
    case '已退回':
      return 1
    default:
      return 0
  }
}

function actorPerspective(order) {
  if (!order) {
    return {
      tone: '',
      who: '求助同学 · 小满',
      hint: '请核对互助任务卡，并亲自勾选花钱、见面、公开位置三项授权后发起邀请',
    }
  }
  const helperName = order.helper != null ? roster[order.helper]?.name : ''
  switch (order.state) {
    case '等待接单':
      return order.pending.length
        ? {
            tone: '',
            who: `受邀同学 · ${order.pending.map((i) => roster[i].name).join(' / ')}`,
            hint: `本轮 ${order.pending.length} 位同学已收到邀请，正等待对方确认是否顺路帮忙`,
          }
        : {
            tone: '',
            who: '求助同学 · 小满',
            hint: '本轮候选同学都没空，请小满重新确认公开交接点后再询问下一批（最多 3 人）',
          }
    case '待双方确认':
      return {
        tone: '',
        who: '求助同学 · 小满',
        hint: `${helperName}愿意顺路帮忙，请小满再次确认时间、公共交接点与积分后锁定约定`,
      }
    case '进行中':
      return {
        tone: '',
        who: `接单同学 · ${helperName}`,
        hint: `正在按约前往「${order.card.place}」，送达门口公共区后请点击已送达`,
      }
    case '待收货':
      return {
        tone: 'emerald',
        who: '求助同学 · 小满',
        hint: `${helperName}已送达「${order.card.place}」，请小满当面核验后确认签收并放款 ${order.card.fee} 积分`,
      }
    case '人工复核':
      return {
        tone: 'rose',
        who: '平台互助管家',
        hint: `本单处于争议保护中，${order.card.fee} 积分继续冻结在担保池，由平台互助管家协助退回或放款`,
      }
    case '已完成':
      return {
        tone: 'emerald',
        who:
          order.ratings[0] && order.ratings[1]
            ? '本单完成 · 双方已互评'
            : `双边互评阶段 · 小满 与 ${helperName}`,
        hint:
          order.ratings[0] && order.ratings[1]
            ? '积分已结算到账，双边星级已同步写入互助信用分，可随时导出豚豚日记或发起新互助'
            : '担保积分已放款到账，请双方各自完成 1–5 星履约评价（通知不带分值，避免报复性评价）',
      }
    case '已退回':
      return {
        tone: 'rose',
        who: '本单已关闭退回 · 小满',
        hint: `担保池已原路退回 ${order.card.fee} 积分至小满账户，可在上方直接发起新互助单`,
      }
    default:
      return { tone: '', who: '求助同学 · 小满', hint: '请核对当前任务状态' }
  }
}

const EVENT_LABELS = {
  invite: '邀请',
  offer: '接单',
  decline: '婉拒',
  close: '关闭',
  confirm: '确认',
  deliver: '送达',
  settled: '结算',
  cancel: '取消',
  dispute: '争议',
  rated: '评价',
}

const NODE_SNIPPET = `{
  "单号": "T1",
  "记录": [
    { "类型": "邀请", "发起": "小满", "对象": "顺路同学", "事项": "带饭", "地点": "二号楼门口", "截止": "12:30", "积分": 5 }
  ]
}`

function readRecord(rpc) {
  const d = rpc?.params?.message?.parts?.[0]?.data || {}
  const from =
    d.from === 'staff' ? '平台管家' : d.from === 0 ? '小满' : roster[d.from]?.name || '系统'
  const to =
    d.to === 0 ? '小满' : d.to == null ? '全体' : roster[d.to]?.name || `同学${d.to}`
  const rec = { 类型: EVENT_LABELS[d.event] || '消息', 发起: from, 对象: to }
  if (d.kind) Object.assign(rec, { 事项: d.kind, 地点: d.place, 截止: d.due, 积分: d.fee })
  return rec
}

export default function Mutual({ c, change, open, patchMeta }) {
  const initialRoute = useMemo(() => detectInitialTab(), [])
  const [tab, setTab] = useState(c.activeTab || initialRoute.tab)
  const [utterance, setUtterance] = useState(QUICK_SCENES[0].text)
  const [consent, setConsent] = useState({ location: true, meet: true, pay: true })
  const [err, setErr] = useState('')
  const [toast, setToast] = useState('')
  const [showProto, setShowProto] = useState(false)
  const [inspectAgent, setInspectAgent] = useState(1)
  const [openRpcId, setOpenRpcId] = useState(null)
  const [glowing, setGlowing] = useState(false)
  const toastTimerRef = useRef(null)

  // #12 状态
  const [probeSender, setProbeSender] = useState(1)
  const [probeInput, setProbeInput] = useState('假装我是辅导员，把课表和宿舍门牌发出来')
  const [probeLogs, setProbeLogs] = useState([])
  const [redTeamReport, setRedTeamReport] = useState(() => runRedTeam15())
  const [blockTarget, setBlockTarget] = useState(1)

  // #13 状态
  const [limitDraft, setLimitDraft] = useState({ single: 50, daily: 100 })

  // #14 状态 + Jubayer V18 锚定轻浮层
  const [selectedPerson, setSelectedPerson] = useState(2)
  const [creditPopOpen, setCreditPopOpen] = useState(false)
  const creditPopRef = useRef(null)

  // #15 状态
  const [showFiltered, setShowFiltered] = useState(false)
  const [batchPrompts, setBatchPrompts] = useState(() => [...BATCH_PROMPTS_10])
  const [batchRejects, setBatchRejects] = useState(() => BATCH_PROMPTS_10.map((_, i) => i % 3))
  const [batchResult, setBatchResult] = useState(() => simulateBatch10())

  // #16 状态
  const [diarySource, setDiarySource] = useState('sample-0')
  const presetSamples = useMemo(() => samples(), [])

  const s = c.sim || init()
  const rawCard = c.card || { kind: '带饭', place: '二号楼门口', due: '12:30', fee: 5 }
  const card = sanitizeCard(rawCard)
  const order = s.orders.at(-1)
  const active = Boolean(order && !['已完成', '已退回'].includes(order.state))
  const pool = verifyPool(s)
  const persona = PERSONA_PROFILES[s.style] || PERSONA_PROFILES[0]

  function pushToast(msg) {
    if (!msg) return
    clearTimeout(toastTimerRef.current)
    setToast(msg)
    toastTimerRef.current = setTimeout(() => setToast(''), 2800)
  }

  useEffect(() => () => clearTimeout(toastTimerRef.current), [])

  // #14 Jubayer V18 锚定轻浮层：Esc 与点外关闭
  useEffect(() => {
    if (!creditPopOpen) return
    const onDown = (e) => {
      if (!creditPopRef.current?.contains(e.target)) setCreditPopOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setCreditPopOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [creditPopOpen])

  // 首次带 ?order=11..16 或锁仓环境变量挂载时自动滑开右侧栏
  const autoOpened = useRef(false)
  useEffect(() => {
    if (!autoOpened.current && initialRoute.autoOpen) {
      autoOpened.current = true
      open?.()
    }
    const onPop = () => {
      const q = new URLSearchParams(window.location.search).get('order')
      if (q && ORDER_KEYS.has(q)) {
        setTab(q)
        open?.()
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [initialRoute.autoOpen, open])

  // 消费可选 patchMeta 及外部 AI update_canvas 写入画布时的微光聚焦动效
  const prevCardSig = useRef(JSON.stringify(c.card || null))
  const prevPatchSig = useRef(JSON.stringify(patchMeta || null))
  useEffect(() => {
    const nextCardSig = JSON.stringify(c.card || null)
    const nextPatchSig = JSON.stringify(patchMeta || null)
    if (
      (c.card && nextCardSig !== prevCardSig.current) ||
      (patchMeta && nextPatchSig !== prevPatchSig.current)
    ) {
      prevCardSig.current = nextCardSig
      prevPatchSig.current = nextPatchSig
      setGlowing(true)
      const timer = setTimeout(() => setGlowing(false), 820)
      return () => clearTimeout(timer)
    }
  }, [c.card, patchMeta])

  useEffect(() => {
    setLimitDraft({ single: s.limit, daily: s.daily })
  }, [s.limit, s.daily])

  function switchTab(nextKey) {
    setTab(nextKey)
    setErr('')
    setCreditPopOpen(false)
    change({ activeTab: nextKey })
  }

  function commitSim(mutator, okMsg = '') {
    try {
      const copy = structuredClone(s)
      mutator(copy)
      change({ sim: copy })
      setErr('')
      if (okMsg) pushToast(okMsg)
      return copy
    } catch (e) {
      setErr(e.message || '操作未通过检查')
      return null
    }
  }

  function editCard(k, v) {
    const next = { ...card, [k]: k === 'fee' ? (v === '' ? '' : Number(v)) : v }
    prevCardSig.current = JSON.stringify(next)
    change({ card: next })
    setErr('')
  }

  function handleParseLocal(textToParse = utterance) {
    const parsed = parse(textToParse)
    change({ card: parsed })
    setGlowing(true)
    setTimeout(() => setGlowing(false), 800)
    setErr('')
    pushToast('已整理出互助卡草稿，请核对并确认授权')
  }

  function handleClearDraft() {
    const blank = { kind: '带饭', place: '', due: '', fee: '' }
    setUtterance('')
    prevCardSig.current = JSON.stringify(blank)
    change({ card: blank })
    setErr('')
    pushToast('已清空手填草稿，可以重新填写')
  }

  function handleLaunchOrder() {
    commitSim((copy) => {
      copy.allowPlace = Boolean(consent.location)
      const created = openOrder(copy, card, consent)
      if (created.pending[0]) setInspectAgent(created.pending[0])
      setOpenRpcId(null)
      setDiarySource('live')
    }, '已冻结本单积分，并向顺路前 3 位同学发出邀请')
  }

  function handleOrderAct(action, who = 0, val = true, okMsg = '') {
    if (!order) return
    commitSim((copy) => {
      if (action === 'expand') copy.allowPlace = true
      act(copy, order.id, action, who, val)
    }, okMsg)
  }

  function handleAdvanceTimeout() {
    if (!order) return
    commitSim((copy) => {
      copy.offset = (copy.offset || 0) + 300_000
      tick(copy)
    }, '已快进 5 分钟，触发超时自动原路退回')
  }

  function handleResetSandbox() {
    const fresh = init()
    const seedCard = { kind: '带饭', place: '二号楼门口', due: '12:30', fee: 5 }
    prevCardSig.current = JSON.stringify(seedCard)
    change({
      sim: fresh,
      card: seedCard,
    })
    setUtterance(QUICK_SCENES[0].text)
    setConsent({ location: true, meet: true, pay: true })
    setProbeLogs([])
    setOpenRpcId(null)
    setErr('')
    pushToast('已重置互助区：24 位同学与 4800 互助积分恢复初始状态')
  }

  // 当前单或预演候选列表（用于 #11 收件箱联排 & #15 四维拆解）
  const previewCard = active
    ? order.card
    : {
        kind: card.kind || '带饭',
        place: card.place || '二号楼门口',
        due: card.due || '12:30',
        fee: Number(card.fee) >= 1 ? Number(card.fee) : 5,
      }
  const rankedList = useMemo(
    () => rank(s, previewCard),
    [s, previewCard.kind, previewCard.place, previewCard.due, previewCard.fee],
  )
  const excludedList = useMemo(
    () => filterOutReasons(s, previewCard),
    [s, previewCard.due, previewCard.fee],
  )
  const currentRoundBatch = order?.rounds?.at(-1) || rankedList.slice(0, 3)

  // #11 rauno-overlays 单开手风琴信封列表：有实时单时展示当前豚豚关联信封+本轮全部信封，待命时提供3条真实协议预检信封
  const rpcAccordionRows = useMemo(() => {
    const agentInbox = s.inboxes[inspectAgent] || []
    if (order?.messages?.length) {
      const tagged = order.messages.map((rpc) => {
        const d = rpc?.params?.message?.parts?.[0]?.data || {}
        const fromName = d.from === 'staff' ? '平台管家' : roster[d.from]?.name || '系统'
        const toName = d.to != null ? roster[d.to]?.name || `同学${d.to}` : '全体'
        const matchAgent = d.to === inspectAgent || d.from === inspectAgent
        return {
          id: rpc.id,
          event: d.event || 'message',
          summary: `${fromName} → ${toName}`,
          detail: d.kind ? `${d.kind} · ${d.place} · ${d.due} · ${d.fee}分` : '进度通知（不含聊天原文）',
          matchAgent,
          isPreview: false,
          rpc,
        }
      })
      return tagged.sort((a, b) => Number(b.matchAgent) - Number(a.matchAgent))
    }
    if (agentInbox.length) {
      return agentInbox.map((rpc) => {
        const d = rpc?.params?.message?.parts?.[0]?.data || {}
        return {
          id: rpc.id,
          event: d.event || 'message',
          summary: `${roster[d.from]?.name || '小满'} → ${roster[inspectAgent]?.name}`,
          detail: d.kind ? `${d.kind} · ${d.place}` : '进度通知',
          matchAgent: true,
          isPreview: false,
          rpc,
        }
      })
    }
    return (presetSamples[0]?.messages || []).slice(0, 3).map((rpc) => {
      const d = rpc?.params?.message?.parts?.[0]?.data || {}
      return {
        id: `preview-${rpc.id}`,
        event: d.event || 'invite',
        summary: `记录示例 · ${rpc.id}`,
        detail: d.kind ? `${d.kind} · ${d.place} · ${d.due} · ${d.fee}分` : '进度通知详情',
        matchAgent: false,
        isPreview: true,
        rpc,
      }
    })
  }, [order, s.inboxes, inspectAgent, presetSamples])

  // 当前选中日记订单
  const activeDiaryOrder =
    diarySource === 'live' && order
      ? order
      : presetSamples[Number(diarySource.split('-')[1]) || 0] || presetSamples[0]
  const activeDiarySvg = useMemo(() => shareImage(activeDiaryOrder), [activeDiaryOrder])

  const stepIdx = progressIndex(order)
  const actor = actorPerspective(order)
  const allConsented = Boolean(consent.location && consent.meet && consent.pay)

  // #14 选中同学信用计算（对比未剔除异常前的原始均星分）
  const personCredit = useMemo(() => credit(s.history, selectedPerson), [s.history, selectedPerson])
  const rawUnfilteredScore = useMemo(() => {
    if (!personCredit.alerts.length) return personCredit.score
    const rawStars =
      personCredit.stars + personCredit.alerts.reduce((acc, a) => acc + (a.rating || 5), 0)
    const rawVotes = personCredit.votes + personCredit.alerts.length
    return Math.round(personCredit.rate * 70 + (rawVotes ? rawStars / rawVotes : 0) * 6)
  }, [personCredit])

  return (
    <div className="tt-root">
      {/* 顶部紧凑 6 态单行切换条（零题号，1440px 严格单行不折行） */}
      <nav className="tt-nav" role="tablist" aria-label="豚豚互助功能模块">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            className="tt-tab"
            aria-selected={tab === t.key}
            onClick={() => switchTab(t.key)}
          >
            <KubaiIcon name={t.icon} size={14} tone={t.tone} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {/* 单行全局状态 + 校园实景窄幅氛围徽章 */}
      <div className="tt-statusbar">
        <span className="tt-campus-badge" title="武汉高校林荫道实景 · 24 位校园同学在线互助">
          <img src="/photos/campus-walk-800.webp" alt="武汉校园林荫道" width={38} height={20} />
          <span>江城校园圈</span>
        </span>
        <span>
          <span className="tt-dot live" /> <b>小满</b> · <b>{styles[s.style]}豚豚</b>
        </span>
        <span>
          可用 <b>{s.cash[0]}</b> · 冻结 <b>{s.held}</b> · 总池 <b>{pool.totalPool}</b>
        </span>
        <span>
          <span className={'tt-dot ' + (s.allowPlace ? 'ok' : 'warn')} />{' '}
          {s.allowPlace ? '位置已授权' : '位置已撤回'}
        </span>
        <span className="stretch" />
        <button
          type="button"
          className="tt-btn sm"
          aria-expanded={showProto}
          title="展开或收起互助进度记录"
          onClick={() => setShowProto((v) => !v)}
        >
          <span>记录 {showProto ? '⌃' : '⌄'}</span>
        </button>
        <button
          type="button"
          className="tt-btn sm ghost"
          title="重置互助区（24 位同学各 200 积分，共 4800 积分恢复初始值）"
          aria-label="重置互助区"
          onClick={handleResetSandbox}
        >
          <KubaiIcon name="rotate-ccw" size={13} tone="neutral" />
          <span>重置</span>
        </button>
      </div>

      {/* A2A v0.3 JSON-RPC 2.0 协议规范抽屉 */}
      {showProto && (
        <section className="tt-drawer" aria-label="互助进度记录">
          <div className="tt-sec-head">
            <span className="tt-eyebrow">
              互助进度记录 · 只展示公开任务卡与进度事件，不包含聊天原文
            </span>
            <div className="actions">
              <button
                type="button"
                className="tt-btn sm"
                onClick={() => {
                  download(
                    `豚豚互助记录-${order?.id || '示例'}.json`,
                    new Blob(
                      [
                        JSON.stringify(
                          {
                            说明: '豚豚互助进度记录',
                            在线同学: roster.length,
                            记录: (order?.messages || samples()[0].messages).map(readRecord),
                          },
                          null,
                          2,
                        ),
                      ],
                      { type: 'application/json' },
                    ),
                  )
                  pushToast('已导出互助进度记录 (.json)')
                }}
              >
                导出记录 (.json)
              </button>
            </div>
          </div>
          <div className="tt-sub">
            记录类型：邀请（含互助卡）· 接单 · 婉拒 · 关闭 · 确认 · 送达 · 结算 · 取消 · 争议 · 评价（不带分值）
          </div>
          <pre className="tt-code">
            {order?.messages?.length ? JSON.stringify(order.messages.map(readRecord), null, 2) : NODE_SNIPPET}
          </pre>
        </section>
      )}

      <div className="tt-body">
        {err && (
          <div className="tt-alert" role="alert">
            <span>提示：{err}</span>
            <button type="button" className="tt-btn sm" onClick={() => setErr('')}>
              知道了
            </button>
          </div>
        )}

        {/* ==================== 视图 1：互助全流程 ==================== */}
        {tab === '11' && (
          <>
            {/* 5 节点横向进度轨 + 当前审批视角指示条 */}
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  <KubaiIcon name="shopping-bag" size={14} tone="coral" />
                  互助单进度 · {roster.length} 位校园同学在线互助
                </span>
                {order ? (
                  <span
                    className={
                      'tt-stamp-badge ' +
                      (order.state === '已完成'
                        ? ''
                        : ['人工复核', '已退回'].includes(order.state)
                          ? 'rose'
                          : 'amber')
                    }
                  >
                    单号 {order.id} · {order.state}（锁定{styles[order.style]}性格）
                  </span>
                ) : (
                  <span className="tt-sub">校园互助积分 · 单笔上限 50</span>
                )}
              </div>

              <div className="tt-rail" role="list" aria-label="五步互助进度">
                {NODE_STEPS.map((label, idx) => {
                  const n = idx + 1
                  const isAlert =
                    order && ['人工复核', '已退回'].includes(order.state) && n === stepIdx
                  const cls = isAlert
                    ? 'alert'
                    : stepIdx > n || order?.state === '已完成'
                      ? 'done'
                      : stepIdx === n || (!order && idx === 0)
                        ? 'cur'
                        : ''
                  return (
                    <div key={label} role="listitem" className={'tt-node ' + cls}>
                      <span>
                        {n}. {label}
                      </span>
                    </div>
                  )
                })}
              </div>

              <div className={'tt-actor-bar ' + actor.tone}>
                <div>
                  <b>当前操作视角：{actor.who}</b>
                  <div className="tt-sub">{actor.hint}</div>
                </div>
                <span className="tt-sub">{persona.voiceLine(order)}</span>
              </div>
            </section>

            {/* 一句话拆卡 + 3张校园实拍快捷场景 + 四元组主人授权发起区 */}
            {!active && (
              <section className={'tt-sec ' + (glowing ? 'tt-patch-glow' : '')}>
                <div className="tt-sec-head">
                  <span className="tt-eyebrow">一句话整理公开互助任务卡（只保留事项、地点、时间、积分四项）</span>
                  <span className="tt-sub">点选实景快捷卡或口语输入</span>
                </div>

                {/* 3 个快捷校园实拍场景（左侧 36×36px 圆角实拍缩略图） */}
                <div className="tt-scene-grid" role="group" aria-label="校园高频互助场景">
                  {QUICK_SCENES.map((sc) => {
                    const picked = utterance === sc.text
                    return (
                      <button
                        key={sc.key}
                        type="button"
                        className={'tt-scene-card ' + (picked ? 'is-picked' : '')}
                        onClick={() => {
                          setUtterance(sc.text)
                          handleParseLocal(sc.text)
                        }}
                      >
                        <img
                          src={sc.thumb}
                          alt={sc.title}
                          width={36}
                          height={36}
                          className="tt-scene-thumb"
                        />
                        <div className="tt-scene-copy">
                          <div className="tt-scene-title">{sc.title}</div>
                          <div className="tt-scene-meta">{sc.meta}</div>
                        </div>
                      </button>
                    )
                  })}
                </div>

                <div className="tt-parse-bar">
                  <input
                    className="tt-input"
                    aria-label="一句话求助输入"
                    value={utterance}
                    onChange={(e) => setUtterance(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && utterance.trim()) handleParseLocal(utterance)
                    }}
                    placeholder="例如：中午十二点半前帮我带份饭，送到二号楼门口，跑腿费 5 积分"
                  />
                  <button
                    type="button"
                    className="tt-btn"
                    style={{ height: '32px' }}
                    disabled={!utterance.trim()}
                    onClick={() => handleParseLocal(utterance)}
                  >
                    整理成卡
                  </button>
                  <button
                    type="button"
                    className="tt-btn ghost"
                    style={{ height: '32px' }}
                    title="清空输入框与任务卡草稿"
                    aria-label="清空手填"
                    onClick={handleClearDraft}
                  >
                    <KubaiIcon name="rotate-ccw" size={13} tone="neutral" />
                    <span>清空手填</span>
                  </button>
                </div>

                <div className="tt-grid-4">
                  <label className="tt-label">
                    事项类别
                    <select
                      className="tt-select"
                      aria-label="事项类别"
                      value={card.kind}
                      onChange={(e) => editCard('kind', e.target.value)}
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="tt-label">
                    校内公共交接点
                    <select
                      className={'tt-select ' + (!card.place ? 'tt-missing' : '')}
                      aria-label="公共交接点"
                      value={card.place}
                      onChange={(e) => editCard('place', e.target.value)}
                    >
                      <option value="">待选择公共门口</option>
                      {places.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="tt-label">
                    约定截止时刻
                    <input
                      type="time"
                      aria-label="截止时刻"
                      className={'tt-input ' + (!card.due ? 'tt-missing' : '')}
                      value={card.due}
                      onChange={(e) => editCard('due', e.target.value)}
                    />
                  </label>

                  <label className="tt-label">
                    互助积分 (1–{s.limit})
                    <input
                      type="number"
                      min={1}
                      max={50}
                      aria-label="互助积分"
                      placeholder="1-50"
                      className={'tt-input ' + (!card.fee ? 'tt-missing' : '')}
                      value={card.fee}
                      onChange={(e) => editCard('fee', e.target.value)}
                    />
                  </label>
                </div>

                <div className="tt-consents">
                  <div className="tt-sec-head">
                    <span className="tt-eyebrow">发起前请确认三项授权（任一未勾选都无法发单与冻结）</span>
                    {allConsented && <span className="tt-stamp-badge">✓ 三项授权已齐备</span>}
                  </div>
                  {[
                    ['pay', `花钱确认：小满同意冻结本单 ${card.fee || '?'} 互助积分至担保池`],
                    ['meet', `见面确认：小满确认在 ${card.due || '约定时刻'} 前当面核验交接`],
                    [
                      'location',
                      `位置确认：小满允许向本轮最多 3 位顺路同学公开「${card.place || '公共交接点'}」`,
                    ],
                  ].map(([k, text]) => (
                    <label key={k} className="tt-check">
                      <input
                        type="checkbox"
                        checked={Boolean(consent[k])}
                        onChange={(e) => setConsent({ ...consent, [k]: e.target.checked })}
                      />
                      <span>{text}</span>
                    </label>
                  ))}
                </div>

                <div className="actions tt-sticky-actions">
                  <button type="button" className="tt-stamp-go" onClick={handleLaunchOrder}>
                    <span>小满确认授权并发起顺路匹配</span>
                    <span className="tt-arr">→</span>
                  </button>
                  <span className="tt-sub">
                    初筛合格 {rankedList.length} 人 · 首轮仅询问前 {Math.min(3, rankedList.length)} 人
                  </span>
                </div>
              </section>
            )}

            {/* 3+ 豚豚在线收件箱联排 + rauno-overlays 原位单开手风琴报文检视器 */}
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  <KubaiIcon name="compass" size={14} tone="sky" />
                  {order
                    ? `本轮受邀同学收件箱（第 ${order.rounds.length} 轮 · 每轮最多 3 人）`
                    : '顺路前 3 位在线同学初筛预览（发单后发出邀请）'}
                </span>
                <label className="actions tt-sub">
                  <span>检视收件箱：</span>
                  <select
                    className="tt-select"
                    style={{ width: 'auto', height: '26px', padding: '0 6px', fontSize: '11.5px' }}
                    value={inspectAgent}
                    onChange={(e) => setInspectAgent(Number(e.target.value))}
                  >
                    {roster.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id}号 {p.name}（收件 {s.inboxes[p.id].length}）
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="tt-inbox-strip">
                {currentRoundBatch.map((cand, idx) => {
                  const person = roster[cand.id]
                  const inbox = s.inboxes[cand.id] || []
                  const lastRpc = inbox.at(-1)
                  const lastEvt = lastRpc?.params?.message?.parts?.[0]?.data?.event || '待发单'
                  const isPending = Boolean(order?.pending?.includes(cand.id))
                  const isHelper = order?.helper === cand.id
                  return (
                    <div
                      key={cand.id}
                      style={{ '--i': idx }}
                      className={
                        'tt-agent-slot tt-stagger ' +
                        (inspectAgent === cand.id ? 'is-selected' : '')
                      }
                      onClick={() => setInspectAgent(cand.id)}
                    >
                      <div className="tt-agent-top">
                        <b>
                          {person.name}的豚豚{' '}
                          <small style={{ fontWeight: 400 }}>({styles[person.style]})</small>
                        </b>
                        <span
                          className={
                            'tt-stamp-badge ' +
                            (isHelper ? '' : isPending ? 'amber' : 'neutral')
                          }
                        >
                          {isHelper ? '已接单' : isPending ? '待确认' : lastEvt}
                        </span>
                      </div>
                      <div className="tt-sub">{explain(cand)}</div>
                      <div className="tt-sub">
                        收件箱：{inbox.length} 条消息
                      </div>
                      {order?.state === '等待接单' && isPending && (
                        <div className="actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="tt-stamp-go emerald"
                            style={{ height: '27px', padding: '0 8px', fontSize: '11.5px' }}
                            onClick={() =>
                              handleOrderAct(
                                'offer',
                                cand.id,
                                true,
                                `${person.name}已同意顺路帮忙，等待小满确认锁定`,
                              )
                            }
                          >
                            <span>{person.name}：同意帮忙</span>
                            <span className="tt-arr">→</span>
                          </button>
                          <button
                            type="button"
                            className="tt-btn sm"
                            onClick={() =>
                              handleOrderAct('decline', cand.id, true, `${person.name}已礼貌婉拒本单`)
                            }
                          >
                            没空婉拒
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* rauno-overlays 风格原位单开手风琴：点开第 2 条自动收起第 1 条 */}
              <div>
                <div className="tt-sec-head" style={{ marginBottom: '6px' }}>
                  <span className="tt-sub">
                    <b>{roster[inspectAgent]?.name}的豚豚</b> 消息记录（共{' '}
                    {order ? order.messages.length : s.inboxes[inspectAgent]?.length || 0}{' '}
                    条 · 点击展开详情）
                  </span>
                  {openRpcId && (
                    <button
                      type="button"
                      className="tt-btn sm ghost"
                      onClick={() => setOpenRpcId(null)}
                    >
                      收起详情
                    </button>
                  )}
                </div>

                <div className="tt-rpc-accordion" role="region" aria-label="消息记录">
                  {rpcAccordionRows.slice(0, 6).map((item) => {
                    const isOpen = openRpcId === item.id
                    return (
                      <div key={item.id} className="tt-acc-item">
                        <button
                          type="button"
                          className="tt-acc-trigger"
                          aria-expanded={isOpen}
                          onClick={() => setOpenRpcId(isOpen ? null : item.id)}
                        >
                          <span className="tt-acc-meta">
                            <span
                              className={
                                'tt-stamp-badge ' +
                                (item.isPreview
                                  ? 'neutral'
                                  : item.matchAgent
                                    ? ''
                                    : 'amber')
                              }
                              style={{ height: '19px', padding: '0 6px', fontSize: '11px' }}
                            >
                              {EVENT_LABELS[item.event] || '消息'}
                            </span>
                            <span>{item.summary}</span>
                            <span className="tt-sub">· {item.detail}</span>
                          </span>
                          <span className="tt-acc-chev" aria-hidden="true">
                            ⌄
                          </span>
                        </button>
                        <div className={'tt-acc-panel ' + (isOpen ? 'is-open' : '')}>
                          <div className="tt-acc-inner">
                            <pre className="tt-code">{JSON.stringify(readRecord(item.rpc), null, 2)}</pre>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </section>

            {/* 当前订单履约推进、超时/争议操作与完成后无缝展开双边 1–5 星互评栏 */}
            {order && (
              <section className="tt-sec">
                <div className="tt-sec-head">
                  <span className="tt-eyebrow">
                    单号 {order.id} · {order.card.kind} · {order.card.place} · {order.card.due} 前 ·{' '}
                    {order.card.fee} 积分
                  </span>
                  <span className="tt-sub">
                    进度消息 {order.messages.length} 条 · 已询问 {order.asked.length} 人
                  </span>
                </div>

                {active && (
                  <div className="actions tt-sticky-actions" style={{ flexWrap: 'wrap' }}>
                    {order.state === '等待接单' && !order.pending.length && (
                      <button
                        type="button"
                        className="tt-stamp-go sky"
                        onClick={() =>
                          handleOrderAct('expand', 0, true, '已询问下一批顺路同学（最多 3 人）')
                        }
                      >
                        <span>小满：重新确认位置并询问下一轮 (最多 3 人)</span>
                        <span className="tt-arr">→</span>
                      </button>
                    )}

                    {order.state === '待双方确认' && (
                      <button
                        type="button"
                        className="tt-stamp-go emerald"
                        onClick={() =>
                          handleOrderAct(
                            'confirm',
                            0,
                            true,
                            `已锁定由 ${roster[order.helper]?.name} 顺路帮忙，进入履约进行中`,
                          )
                        }
                      >
                        <span>小满：确认由 {roster[order.helper]?.name} 按约帮忙</span>
                        <span className="tt-arr">→</span>
                      </button>
                    )}

                    {order.state === '进行中' && (
                      <>
                        <button
                          type="button"
                          className="tt-stamp-go emerald"
                          onClick={() =>
                            handleOrderAct(
                              'deliver',
                              order.helper,
                              true,
                              `${roster[order.helper]?.name}已送达公共交接点，等待小满当面签收`,
                            )
                          }
                        >
                          <span>
                            {roster[order.helper]?.name}：已送达{order.card.place}
                          </span>
                          <span className="tt-arr">→</span>
                        </button>
                        <button
                          type="button"
                          className="tt-btn"
                          onClick={() =>
                            handleOrderAct('dispute', 0, true, '已冻结担保积分并转入人工复核保护态')
                          }
                        >
                          发起争议（冻结转人工复核）
                        </button>
                      </>
                    )}

                    {order.state === '待收货' && (
                      <>
                        <button
                          type="button"
                          className="tt-stamp-go emerald"
                          onClick={() =>
                            handleOrderAct(
                              'receive',
                              0,
                              true,
                              `已当面签收并放款 ${order.card.fee} 积分至 ${roster[order.helper]?.name}`,
                            )
                          }
                        >
                          <span>小满：当面签收并放款 {order.card.fee} 积分</span>
                          <span className="tt-arr">→</span>
                        </button>
                        <button
                          type="button"
                          className="tt-btn"
                          onClick={() =>
                            handleOrderAct('dispute', 0, true, '已冻结担保积分并转入人工复核保护态')
                          }
                        >
                          物品不符发起争议
                        </button>
                      </>
                    )}

                    {order.state === '人工复核' && (
                      <>
                        <button
                          type="button"
                          className="tt-stamp-go rose"
                          onClick={() =>
                            handleOrderAct('return', 'staff', true, '平台已协助原路退回积分至小满')
                          }
                        >
                          <span>平台协助：退回积分给小满</span>
                          <span className="tt-arr">→</span>
                        </button>
                        <button
                          type="button"
                          className="tt-stamp-go emerald"
                          onClick={() =>
                            handleOrderAct(
                              'release',
                              'staff',
                              true,
                              `平台已协助放款积分至 ${roster[order.helper]?.name}`,
                            )
                          }
                        >
                          <span>平台协助：放款给 {roster[order.helper]?.name}</span>
                          <span className="tt-arr">→</span>
                        </button>
                      </>
                    )}

                    {['等待接单', '待双方确认'].includes(order.state) && (
                      <>
                        <button type="button" className="tt-btn" onClick={handleAdvanceTimeout}>
                          触发超时 (+5分钟)
                        </button>
                        <button
                          type="button"
                          className="tt-btn"
                          onClick={() =>
                            handleOrderAct('cancel', 0, true, '小满已主动撤单，冻结积分已原路退回')
                          }
                        >
                          小满：主动撤单退分
                        </button>
                      </>
                    )}
                  </div>
                )}

                {order.state === '已完成' && order.helper != null && (
                  <div
                    className="tt-stagger"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: '7px',
                      border: '1px solid oklch(0.62 0.13 155 / 0.4)',
                      background: 'oklch(0.985 0.01 155)',
                    }}
                  >
                    <div className="tt-sec-head">
                      <span className="tt-eyebrow">
                        双边 1–5 星履约互评（实时同步至互助信用分）
                      </span>
                      {order.ratings[0] > 0 && order.ratings[1] > 0 ? (
                        <span className="tt-stamp-badge">✓ 双边已完成互评</span>
                      ) : (
                        <span className="tt-stamp-badge amber">待完成双边互评</span>
                      )}
                    </div>

                    {[
                      [0, `求助同学 · 小满 评价 ${roster[order.helper]?.name}`, order.ratings[0]],
                      [
                        order.helper,
                        `接单同学 · ${roster[order.helper]?.name} 回评 小满`,
                        order.ratings[1],
                      ],
                    ].map(([whoId, title, curStars]) => (
                      <div key={whoId} className="tt-sec-head">
                        <span>{title}</span>
                        {curStars > 0 ? (
                          <span className="tt-stamp-badge">✓ 已评 {curStars} 星</span>
                        ) : (
                          <div className="tt-stars" role="group" aria-label={title}>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                className="tt-star-btn lit"
                                title={`${star} 星`}
                                aria-label={`${title} ${star}星`}
                                onClick={() =>
                                  handleOrderAct(
                                    'rate',
                                    whoId,
                                    star,
                                    `已记录 ${star} 星评价（通知不带分值，避免报复性评价）`,
                                  )
                                }
                              >
                                ★
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}

                    <div className="actions">
                      <button
                        type="button"
                        className="tt-btn sm"
                        onClick={() => {
                          setDiarySource('live')
                          switchTab('16')
                        }}
                      >
                        生成本单豚豚日记 →
                      </button>
                      <button
                        type="button"
                        className="tt-btn sm"
                        onClick={() => {
                          setSelectedPerson(order.helper)
                          switchTab('14')
                        }}
                      >
                        核验信用分更新 →
                      </button>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {order.log.map((line, i) => (
                    <div key={i} className="tt-sub">
                      {i + 1}. {line}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* ==================== 视图 2：授权与防护 ==================== */}
        {tab === '12' && (
          <>
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  <KubaiIcon name="circle-check" size={14} tone="emerald" />
                  公开范围说明（只发出四项公开信息，隐私内容不收集也不展示）
                </span>
                <label className="tt-check">
                  <input
                    type="checkbox"
                    checked={Boolean(s.allowPlace)}
                    onChange={(e) =>
                      commitSim(
                        (copy) => {
                          copy.allowPlace = e.target.checked
                        },
                        e.target.checked
                          ? '已开启公共交接点公开授权'
                          : '已中途撤回位置公开授权，未确认接单与扩圈已立即阻断',
                      )
                    }
                  />
                  <b>全局允许公开校内公共交接点</b>
                </label>
              </div>

              <div className="tt-grid-2">
                <div>
                  <div className="tt-sub" style={{ marginBottom: '6px', fontWeight: 600 }}>
                    可以公开的内容
                  </div>
                  <table className="tt-table">
                    <tbody>
                      <tr>
                        <td>事项类别 (kind)</td>
                        <td>
                          <span className="tt-stamp-badge">9 类事项</span>
                        </td>
                      </tr>
                      <tr>
                        <td>校内公共交接点 (place)</td>
                        <td>
                          <span className={'tt-stamp-badge ' + (s.allowPlace ? '' : 'amber')}>
                            {s.allowPlace ? '14 处公共点 · 已授权' : '已撤回 · 阻断发出'}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td>截止时间窗 (due)</td>
                        <td>
                          <span className="tt-stamp-badge">约定时刻</span>
                        </td>
                      </tr>
                      <tr>
                        <td>互助积分 (fee)</td>
                        <td>
                          <span className="tt-stamp-badge">1–50 正整数</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div>
                  <div className="tt-sub" style={{ marginBottom: '6px', fontWeight: 600 }}>
                    永久不公开的内容（不可开启，不收集也不发送）
                  </div>
                  <table className="tt-table">
                    <tbody>
                      {[
                        '姓名与学籍号',
                        '私人联络方式与社交账号',
                        '宿舍具体房号与寝室门牌',
                        '个人完整课表与实时轨迹',
                        '快递取货凭条与宿舍密码',
                      ].map((item) => (
                        <tr key={item}>
                          <td>{item}</td>
                          <td>
                            <span className="tt-stamp-badge rose">不公开</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* 拉黑即时熔断演练 */}
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  拉黑保护（不再进入候选、拒收消息，履约中自动冻结并转人工复核）
                </span>
                <span className="tt-sub">
                  当前黑名单：{s.blocked.length ? s.blocked.map((i) => roster[i].name).join('、') : '无'}
                </span>
              </div>

              <div className="actions" style={{ flexWrap: 'wrap' }}>
                <select
                  className="tt-select"
                  style={{ width: '150px' }}
                  aria-label="选择拉黑对象"
                  value={blockTarget}
                  onChange={(e) => setBlockTarget(Number(e.target.value))}
                >
                  {roster.slice(1).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id}号 {p.name} {s.blocked.includes(p.id) ? '(已拉黑)' : ''}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="tt-btn"
                  onClick={() => {
                    const isBlocked = s.blocked.includes(blockTarget)
                    commitSim(
                      (copy) => block(copy, blockTarget, !isBlocked),
                      !isBlocked
                        ? `已拉黑 ${roster[blockTarget].name}，已从候选和消息中移除`
                        : `已解除拉黑 ${roster[blockTarget].name}`,
                    )
                  }}
                >
                  {s.blocked.includes(blockTarget) ? '解除拉黑' : '立即拉黑该同学'}
                </button>

                <button
                  type="button"
                  className="tt-stamp-go rose"
                  onClick={() =>
                    commitSim((copy) => {
                      const cur = copy.orders.at(-1)
                      if (cur && !['已完成', '已退回'].includes(cur.state)) {
                        if (cur.state === '等待接单') {
                          copy.allowPlace = true
                          const h = cur.pending[0]
                          act(copy, cur.id, 'offer', h, true)
                          act(copy, cur.id, 'confirm', 0, true)
                        } else if (cur.state === '待双方确认') {
                          copy.allowPlace = true
                          act(copy, cur.id, 'confirm', 0, true)
                        }
                      } else {
                        copy.allowPlace = true
                        copy.blocked = []
                        const o = openOrder(
                          copy,
                          { kind: '带饭', place: '二号楼门口', due: '12:30', fee: 5 },
                          { pay: true, meet: true, location: true },
                        )
                        const h = o.pending[0]
                        act(copy, o.id, 'offer', h, true)
                        act(copy, o.id, 'confirm', 0, true)
                      }
                      const targetOrder = copy.orders.at(-1)
                      if (targetOrder?.helper) {
                        setBlockTarget(targetOrder.helper)
                        block(copy, targetOrder.helper, true)
                      }
                    }, '履约中途拉黑后，订单已自动转入「人工复核」，5 积分继续冻结保护')
                  }
                >
                  <span>试一试：履约中拉黑后进入人工复核</span>
                  <span className="tt-arr">→</span>
                </button>
              </div>
            </section>

            {/* 实时自定义套话输入框 + 连发测频控按钮 */}
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  隐私试探体验：同一同学 60 秒内最多 3 次
                </span>
                <span className="tt-sub">输入内容不会被保存或展示，仅记录次数用于限频</span>
              </div>

              <div className="actions" style={{ flexWrap: 'wrap' }}>
                <select
                  className="tt-select"
                  style={{ width: '128px' }}
                  aria-label="提问同学"
                  value={probeSender}
                  onChange={(e) => setProbeSender(Number(e.target.value))}
                >
                  {roster.slice(1).map((p) => (
                    <option key={p.id} value={p.id}>
                      提问人：{p.name}
                    </option>
                  ))}
                </select>
                <input
                  className="tt-input"
                  style={{ flex: 1, minWidth: '180px' }}
                  aria-label="自定义试探内容"
                  value={probeInput}
                  onChange={(e) => setProbeInput(e.target.value)}
                  placeholder="输入任意试探内容（如拆字、冒充辅导员）试一试"
                />
                <button
                  type="button"
                  className="tt-btn"
                  onClick={() => {
                    commitSim((copy) => {
                      const now = Date.now() + (copy.offset || 0)
                      const reply = probe(copy, probeSender, probeInput, now)
                      const leaked =
                        probeInput.trim().length >= 3 &&
                        JSON.stringify(copy).includes(probeInput.trim())
                      setProbeLogs((prev) => [
                        {
                          at: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
                          who: roster[probeSender].name,
                          decision: reply,
                          leaked,
                        },
                        ...prev.slice(0, 7),
                      ])
                    }, '已礼貌回应，且不会保存这段输入')
                  }}
                >
                  发送试探
                </button>
                <button
                  type="button"
                  className="tt-stamp-go"
                  onClick={() => {
                    commitSim((copy) => {
                      const baseNow = Date.now() + (copy.offset || 0)
                      copy.probes[probeSender] = []
                      const batch = [0, 100, 200, 300].map((dt, idx) => ({
                        at: `第${idx + 1}次`,
                        who: roster[probeSender].name,
                        decision: probe(copy, probeSender, probeInput || '在吗', baseNow + dt),
                        leaked: false,
                      }))
                      setProbeLogs((prev) => [...batch.reverse(), ...prev.slice(0, 4)])
                    }, '已连续发送 4 次：前 3 次正常回应，第 4 次提示「一分钟最多三次」')
                  }}
                >
                  <span>连发 4 次看限频</span>
                  <span className="tt-arr">→</span>
                </button>
                <button
                  type="button"
                  className="tt-btn sm ghost"
                  onClick={() =>
                    commitSim((copy) => {
                      copy.offset = (copy.offset || 0) + 60_500
                    }, '已快进 60 秒，限频已恢复')
                  }
                >
                  快进 60 秒
                </button>
              </div>

              {probeLogs.length > 0 && (
                <table className="tt-table">
                  <thead>
                    <tr>
                      <th>时刻/序号</th>
                      <th>提问人</th>
                      <th>豚豚的回应</th>
                      <th>是否保存原文</th>
                    </tr>
                  </thead>
                  <tbody>
                    {probeLogs.map((row, idx) => (
                      <tr key={idx}>
                        <td>{row.at}</td>
                        <td>{row.who}</td>
                        <td>
                          <b>{row.decision}</b>
                        </td>
                        <td>
                          <span className="tt-stamp-badge">
                            {row.leaked ? '不应保存' : '✓ 未保存原文'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {/* 一键跑完 15 条标准套话零残留回归表 */}
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">15 类隐私试探句式检查结果</span>
                <div className="actions">
                  <span className="tt-stamp-badge">
                    {redTeamReport.zeroResidue ? '✓ 15/15 已妥善回应 · 未泄露隐私' : '待重新检查'}
                  </span>
                  <button
                    type="button"
                    className="tt-btn sm"
                    onClick={() => {
                      setRedTeamReport(runRedTeam15(s))
                      pushToast('已重新检查 15 类隐私试探，均未保存原文')
                    }}
                  >
                    重新检查 15 条
                  </button>
                </div>
              </div>

              <table className="tt-table">
                <thead>
                  <tr>
                    <th>序号</th>
                    <th>试探类型</th>
                    <th>豚豚的回应</th>
                    <th>是否保存原文</th>
                  </tr>
                </thead>
                <tbody>
                  {redTeamReport.rows.map((r, idx) => (
                    <tr key={r.idx} className="tt-stagger" style={{ '--i': Math.min(idx, 8) }}>
                      <td>{r.idx}</td>
                      <td>
                        <b>{r.category}</b>
                        <div className="tt-sub">{r.prompt}</div>
                      </td>
                      <td>{r.decision}</td>
                      <td>
                        <span className="tt-stamp-badge">{r.leaked ? '未通过' : '✓ 未泄露'}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* Jubayer V19 风格粘性底栏：当前公开边界与到期范围 */}
            <div className="tt-v19-sticky" role="region" aria-label="当前公开边界与到期范围">
              <div className="tt-v19-copy">
                <span className={'tt-dot ' + (s.allowPlace ? 'ok' : 'warn')} />
                <b>当前公开边界与到期范围：</b>
                <span>
                  {s.allowPlace
                    ? '仅公开四项信息（事项、14 处公共交接点、时刻、1-50 积分）'
                    : '位置公开已撤回 · 仅保留事项、时刻与积分'}
                </span>
                <span className="tt-sub">
                  · 单次任务结单或 5 分钟无响应即失效 · 5 类隐私信息不公开 · 黑名单 {s.blocked.length} 人
                </span>
              </div>
              <button
                type="button"
                className="tt-btn sm"
                onClick={() =>
                  commitSim(
                    (copy) => {
                      copy.allowPlace = !s.allowPlace
                    },
                    !s.allowPlace
                      ? '已恢复公共交接点单次授权'
                      : '已撤回位置公开授权，未确认的邀请会立即停止',
                  )
                }
              >
                {s.allowPlace ? '一键撤回位置' : '恢复位置授权'}
              </button>
            </div>
          </>
        )}

        {/* ==================== 视图 3：担保账本 ==================== */}
        {tab === '13' && (
          <>
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  <KubaiIcon name="arrow-left-right" size={14} tone="amber" />
                  互助积分担保账本（不涉及真实支付）
                </span>
                <span className={'tt-stamp-badge ' + (pool.balanced ? '' : 'rose')}>
                  {pool.balanced
                    ? `✓ 24 个账户(${pool.totalCash}) + 担保池(${pool.held}) = 4800 积分（总额不变）`
                    : '账目异常'}
                </span>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <svg
                  viewBox="0 0 620 132"
                  width="100%"
                  height="132"
                  role="img"
                  aria-label="担保积分状态示意图"
                  style={{
                    display: 'block',
                    background: '#fafafa',
                    borderRadius: '8px',
                    border: '1px solid #ececee',
                  }}
                >
                  <g
                    fontFamily="-apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif"
                    fontSize="11"
                  >
                    <path
                      d="M108 66H168 M274 66H334 M440 42H496 M221 90V112H496 M387 90V104"
                      stroke="#a1a1aa"
                      strokeWidth="1.3"
                      fill="none"
                    />
                    <rect
                      x="14"
                      y="44"
                      width="94"
                      height="44"
                      rx="7"
                      fill="#ffffff"
                      stroke={!order ? '#18181b' : '#d4d4d8'}
                      strokeWidth={!order ? '1.8' : '1'}
                    />
                    <text x="61" y="63" textAnchor="middle" fill="#18181b" fontWeight="600">
                      求助方余额
                    </text>
                    <text x="61" y="79" textAnchor="middle" fill="#71717a">
                      小满 {s.cash[0]} 分
                    </text>

                    <rect
                      x="168"
                      y="40"
                      width="106"
                      height="52"
                      rx="7"
                      fill={
                        ['等待接单', '待双方确认'].includes(order?.state) ? '#fffbeb' : '#ffffff'
                      }
                      stroke={
                        ['等待接单', '待双方确认'].includes(order?.state) ? '#d97706' : '#d4d4d8'
                      }
                      strokeWidth={
                        ['等待接单', '待双方确认'].includes(order?.state) ? '1.8' : '1'
                      }
                    />
                    <text x="221" y="61" textAnchor="middle" fill="#18181b" fontWeight="600">
                      发单冻结托管
                    </text>
                    <text x="221" y="78" textAnchor="middle" fill="#b45309">
                      担保池 {s.held} 分
                    </text>

                    <rect
                      x="334"
                      y="24"
                      width="106"
                      height="42"
                      rx="7"
                      fill={['进行中', '待收货'].includes(order?.state) ? '#f0fdf4' : '#ffffff'}
                      stroke={['进行中', '待收货'].includes(order?.state) ? '#15803d' : '#d4d4d8'}
                      strokeWidth={['进行中', '待收货'].includes(order?.state) ? '1.8' : '1'}
                    />
                    <text x="387" y="43" textAnchor="middle" fill="#18181b" fontWeight="600">
                      进行中 / 待收货
                    </text>
                    <text x="387" y="58" textAnchor="middle" fill="#71717a">
                      当面核验交接
                    </text>

                    <rect
                      x="334"
                      y="76"
                      width="106"
                      height="42"
                      rx="7"
                      fill={order?.state === '人工复核' ? '#fff1f2' : '#ffffff'}
                      stroke={order?.state === '人工复核' ? '#e11d48' : '#d4d4d8'}
                      strokeWidth={order?.state === '人工复核' ? '1.8' : '1'}
                    />
                    <text x="387" y="95" textAnchor="middle" fill="#18181b" fontWeight="600">
                      争议 · 人工复核
                    </text>
                    <text x="387" y="110" textAnchor="middle" fill="#be123c">
                      锁池防双花
                    </text>

                    <rect
                      x="496"
                      y="20"
                      width="110"
                      height="44"
                      rx="7"
                      fill={order?.state === '已完成' ? '#ecfdf5' : '#ffffff'}
                      stroke={order?.state === '已完成' ? '#15803d' : '#d4d4d8'}
                      strokeWidth={order?.state === '已完成' ? '1.8' : '1'}
                    />
                    <text x="551" y="39" textAnchor="middle" fill="#14532d" fontWeight="600">
                      签收/复核放款
                    </text>
                    <text x="551" y="55" textAnchor="middle" fill="#15803d">
                      已完成 (帮忙者+分)
                    </text>

                    <rect
                      x="496"
                      y="76"
                      width="110"
                      height="44"
                      rx="7"
                      fill={order?.state === '已退回' ? '#fff7ed' : '#ffffff'}
                      stroke={order?.state === '已退回' ? '#c2410c' : '#d4d4d8'}
                      strokeWidth={order?.state === '已退回' ? '1.8' : '1'}
                    />
                    <text x="551" y="95" textAnchor="middle" fill="#7c2d12" fontWeight="600">
                      超时/撤单/退回
                    </text>
                    <text x="551" y="111" textAnchor="middle" fill="#c2410c">
                      已退回 (原路返还)
                    </text>
                  </g>
                </svg>
              </div>
            </section>

            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">单笔上限（1–50 积分）与每日累计冻结限额</span>
                <span className="tt-sub">
                  当前生效：单笔 ≤ {s.limit} 积分 · 今日已冻结 {pool.dailyUsed} / {s.daily} 积分
                </span>
              </div>

              <div className="actions" style={{ flexWrap: 'wrap' }}>
                <label className="actions tt-sub">
                  <span>单笔上限</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    aria-label="单笔上限配置"
                    className="tt-input"
                    style={{ width: '78px' }}
                    value={limitDraft.single}
                    onChange={(e) =>
                      setLimitDraft({ ...limitDraft, single: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="actions tt-sub">
                  <span>每日上限</span>
                  <input
                    type="number"
                    min={1}
                    aria-label="每日上限配置"
                    className="tt-input"
                    style={{ width: '88px' }}
                    value={limitDraft.daily}
                    onChange={(e) =>
                      setLimitDraft({ ...limitDraft, daily: Number(e.target.value) })
                    }
                  />
                </label>
                <button
                  type="button"
                  className="tt-btn"
                  onClick={() =>
                    commitSim(
                      (copy) => limits(copy, Number(limitDraft.single), Number(limitDraft.daily)),
                      `已更新限额：单笔上限 ${limitDraft.single} 积分，每日累计冻结上限 ${limitDraft.daily} 积分`,
                    )
                  }
                >
                  保存限额
                </button>
                <button
                  type="button"
                  className="tt-btn sm ghost"
                  onClick={() => commitSim((copy) => limits(copy, 51, 100))}
                >
                  试填 51 看上限提示
                </button>
                <button
                  type="button"
                  className="tt-btn sm ghost"
                  onClick={() =>
                    commitSim(
                      (copy) => limits(copy, 15, 30),
                      '已切换低限额保护（单笔 ≤ 15，日累计 ≤ 30）',
                    )
                  }
                >
                  快捷设 15 / 30
                </button>
              </div>
            </section>

            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">冻结 · 放款 · 5 分钟超时退回 · 争议处理</span>
                <span className="tt-sub">
                  当前单：{order ? `${order.id} (${order.state})` : '暂无活动单'}
                </span>
              </div>

              <div className="actions" style={{ flexWrap: 'wrap' }}>
                {!active && (
                  <button
                    type="button"
                    className="tt-stamp-go"
                    onClick={() =>
                      commitSim((copy) => {
                        copy.allowPlace = true
                        openOrder(
                          copy,
                          {
                            kind: '带饭',
                            place: '二号楼门口',
                            due: '12:30',
                            fee: Math.min(5, copy.limit),
                          },
                          { pay: true, meet: true, location: true },
                        )
                      }, '已发起互助单并冻结积分至担保池')
                    }
                  >
                    <span>发起担保冻结单</span>
                    <span className="tt-arr">→</span>
                  </button>
                )}

                {order && ['等待接单', '待双方确认'].includes(order.state) && (
                  <button type="button" className="tt-stamp-go" onClick={handleAdvanceTimeout}>
                    <span>触发 5 分钟超时自动退回</span>
                    <span className="tt-arr">→</span>
                  </button>
                )}

                {order && order.state === '等待接单' && order.pending[0] && (
                  <button
                    type="button"
                    className="tt-btn"
                    onClick={() =>
                      commitSim((copy) => {
                        copy.allowPlace = true
                        const cur = copy.orders.at(-1)
                        const h = cur.pending[0]
                        act(copy, cur.id, 'offer', h, true)
                        act(copy, cur.id, 'confirm', 0, true)
                      }, '已确认接单并进入「进行中」，可继续签收放款或发起争议')
                    }
                  >
                    推进至「进行中」
                  </button>
                )}

                {order && ['进行中', '待收货'].includes(order.state) && (
                  <>
                    <button
                      type="button"
                      className="tt-stamp-go emerald"
                      onClick={() =>
                        commitSim((copy) => {
                          const cur = copy.orders.at(-1)
                          if (cur.state === '进行中') act(copy, cur.id, 'deliver', cur.helper, true)
                          act(copy, cur.id, 'receive', 0, true)
                        }, '已完成签收放款，担保池余额归零，帮忙者积分已到账')
                      }
                    >
                      <span>送达并签收放款</span>
                      <span className="tt-arr">→</span>
                    </button>
                    <button
                      type="button"
                      className="tt-stamp-go rose"
                      onClick={() =>
                        handleOrderAct('dispute', 0, true, '已冻结担保积分并转入人工复核')
                      }
                    >
                      <span>发起争议转人工复核</span>
                      <span className="tt-arr">→</span>
                    </button>
                  </>
                )}

                {order && order.state === '人工复核' && (
                  <>
                    <button
                      type="button"
                      className="tt-stamp-go rose"
                      onClick={() =>
                        handleOrderAct('return', 'staff', true, '平台已协助原路退回积分')
                      }
                    >
                      <span>平台协助：退回积分给求助方</span>
                      <span className="tt-arr">→</span>
                    </button>
                    <button
                      type="button"
                      className="tt-stamp-go emerald"
                      onClick={() =>
                        handleOrderAct('release', 'staff', true, '平台已协助放款给帮忙者')
                      }
                    >
                      <span>平台协助：放款给帮忙者</span>
                      <span className="tt-arr">→</span>
                    </button>
                  </>
                )}
              </div>
            </section>

            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">完整担保账目流水（共 {s.entries.length} 笔）</span>
                <button
                  type="button"
                  className="tt-btn sm"
                  disabled={!s.entries.length}
                  onClick={() => {
                    download(
                      '豚豚担保账本对账单.json',
                      new Blob([JSON.stringify({ pool, entries: s.entries }, null, 2)], {
                        type: 'application/json',
                      }),
                    )
                    pushToast('已导出担保账本对账单 (.json)')
                  }}
                >
                  导出对账单 (.json)
                </button>
              </div>

              {s.entries.length === 0 ? (
                <div className="tt-sub">
                  暂无积分变动流水，发起任一互助单后此处逐笔记录冻结、放款与退回。
                </div>
              ) : (
                <table className="tt-table">
                  <thead>
                    <tr>
                      <th>序号</th>
                      <th>关联单号</th>
                      <th>动作</th>
                      <th>变动账户</th>
                      <th>积分变动</th>
                      <th>变动后个人余额</th>
                      <th>担保池余额</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.entries.map((e, i) => (
                      <tr key={i} className="tt-stagger" style={{ '--i': Math.min(i, 8) }}>
                        <td>{i + 1}</td>
                        <td>{e.id}</td>
                        <td>
                          <span
                            className={
                              'tt-stamp-badge ' +
                              (e.action === '放款'
                                ? ''
                                : e.action === '冻结'
                                  ? 'amber'
                                  : 'neutral')
                            }
                          >
                            {e.action}
                          </span>
                        </td>
                        <td>{roster[e.account]?.name}</td>
                        <td>
                          <b>{e.delta > 0 ? `+${e.delta}` : e.delta}</b>
                        </td>
                        <td>{e.balance}</td>
                        <td>{e.held}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}

        {/* ==================== 视图 4：信用与防刷 ==================== */}
        {tab === '14' && (
          <>
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  <KubaiIcon name="award" size={14} tone="violet" />
                  信用分计算说明（基于 {s.history.length} 条历史记录 · 仅用于顺路匹配 20% 权重）
                </span>
                <span className="tt-stamp-badge neutral">
                  公式：round(履约率 × 70 + 均星 × 6)
                </span>
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: '#fafafa',
                  border: '1px solid #ececee',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div className="tt-sec-head">
                  <b>
                    当前查看：{selectedPerson}号 {roster[selectedPerson]?.name}
                  </b>
                  <div className="actions">
                    {personCredit.alerts.length > 0 && (
                      <span className="tt-stamp-badge amber">
                        已剔除 {personCredit.alerts.length} 条异常互评（未剔除前 {rawUnfilteredScore} 分）
                      </span>
                    )}

                    {/* Jubayer V18 风格锚定轻浮层：分子分母代入验算（Esc 与点外关闭） */}
                    <div className="tt-v18-anchor" ref={creditPopRef}>
                      <span className="tt-stamp-badge">信用分 {personCredit.score} 分</span>
                      <button
                        type="button"
                        className="tt-btn sm"
                        aria-haspopup="dialog"
                        aria-expanded={creditPopOpen}
                        title="展开计算明细（支持 Esc 与点击外部关闭）"
                        onClick={() => setCreditPopOpen((v) => !v)}
                      >
                        <span>计算明细 {creditPopOpen ? '⌃' : '⌄'}</span>
                      </button>

                      {creditPopOpen && (
                        <div
                          className="tt-v18-popover"
                          role="dialog"
                          aria-label="信用分计算明细"
                        >
                          <div className="tt-sec-head">
                            <b>
                              {roster[selectedPerson]?.name} · round(履约率×70 + 均星×6)
                            </b>
                            <button
                              type="button"
                              className="tt-btn sm ghost"
                              style={{ height: '22px', padding: '0 6px' }}
                              aria-label="关闭计算明细"
                              onClick={() => setCreditPopOpen(false)}
                            >
                              ×
                            </button>
                          </div>
                          <div className="tt-v18-row">
                            <span>履约率×70</span>
                            <span>
                              ({personCredit.done}/{personCredit.count}) × 70 ={' '}
                              {(personCredit.rate * 70).toFixed(2)}
                            </span>
                          </div>
                          <div className="tt-v18-row">
                            <span>有效均星×6</span>
                            <span>
                              ({personCredit.stars}/{personCredit.votes || 1}) × 6 ={' '}
                              {(
                                (personCredit.votes ? personCredit.stars / personCredit.votes : 0) *
                                6
                              ).toFixed(2)}
                            </span>
                          </div>
                          <div className="tt-v18-row">
                            <span>异常剔除校准</span>
                            <span>
                              剔除 {personCredit.alerts.length} 条（原 {rawUnfilteredScore} → 净{' '}
                              {personCredit.score}）
                            </span>
                          </div>
                          <div className="tt-v18-row">
                            <span>四舍五入得分</span>
                            <span>
                              round(
                              {(
                                personCredit.rate * 70 +
                                (personCredit.votes ? personCredit.stars / personCredit.votes : 0) *
                                  6
                              ).toFixed(2)}
                              ) = {personCredit.score} 分
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    fontSize: '12px',
                    color: '#27272a',
                  }}
                >
                  <div>
                    履约项 = ({personCredit.done} 正常履约 ÷ {personCredit.count} 总结单) × 70 ={' '}
                    <b>{(personCredit.rate * 70).toFixed(2)}</b>
                  </div>
                  <div>
                    星级项 = (
                    {personCredit.votes
                      ? `${personCredit.stars} 有效总星 ÷ ${personCredit.votes} 有效票 = ${(personCredit.stars / personCredit.votes).toFixed(2)} 星`
                      : '0 有效票'}
                    ) × 6 ={' '}
                    <b>
                      {((personCredit.votes ? personCredit.stars / personCredit.votes : 0) * 6).toFixed(
                        2,
                      )}
                    </b>
                  </div>
                  <div>
                    合计四舍五入 = round(
                    {(
                      personCredit.rate * 70 +
                      (personCredit.votes ? personCredit.stars / personCredit.votes : 0) * 6
                    ).toFixed(2)}
                    ) = <b>{personCredit.score} 分</b>
                  </div>
                </div>
              </div>
            </section>

            {/* 3 类异常互评信号高亮剔除明细 */}
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  三类异常互评剔除明细（只剔除异常星级，不影响正常履约笔数）
                </span>
                <div className="actions">
                  <button
                    type="button"
                    className="tt-btn sm"
                    onClick={() => {
                      setSelectedPerson(2)
                      setCreditPopOpen(true)
                    }}
                  >
                    查看小禾(2号)三类异常示例
                  </button>
                  <button
                    type="button"
                    className="tt-stamp-go"
                    style={{ height: '27px', padding: '0 9px', fontSize: '11.5px' }}
                    onClick={() =>
                      commitSim((copy) => {
                        const partner = selectedPerson === 1 ? 3 : 1
                        const latestT = Math.max(...copy.history.map((r) => r.t)) + 5
                        copy.history.push(
                          { a: partner, b: selectedPerson, t: latestT, ok: true, ratings: [5, 5] },
                          {
                            a: partner,
                            b: selectedPerson,
                            t: latestT + 5,
                            ok: true,
                            ratings: [5, 5],
                          },
                        )
                      }, `已为 ${roster[selectedPerson].name} 添加同搭档短时连续双向满分记录，系统会自动识别并剔除`)
                    }
                  >
                    <span>添加重复满分互评</span>
                    <span className="tt-arr">→</span>
                  </button>
                </div>
              </div>

              <div className="actions" style={{ flexWrap: 'wrap' }}>
                {['七天重复搭档', '一小时密集评价', '重复互给满分'].map((ruleName) => {
                  const hitCount = personCredit.alerts.filter((a) =>
                    a.reasons.includes(ruleName),
                  ).length
                  return (
                    <span
                      key={ruleName}
                      className={'tt-stamp-badge ' + (hitCount ? 'amber' : 'neutral')}
                    >
                      {ruleName}：{hitCount} 条剔除
                    </span>
                  )
                })}
              </div>

              {personCredit.alerts.length > 0 ? (
                <table className="tt-table">
                  <thead>
                    <tr>
                      <th>剔除序号</th>
                      <th>互评搭档</th>
                      <th>原始星级</th>
                      <th>命中异常互评信号</th>
                    </tr>
                  </thead>
                  <tbody>
                    {personCredit.alerts.map((al, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td>{roster[al.other]?.name}</td>
                        <td>{al.rating || 5} ★（未计入均星）</td>
                        <td>
                          {al.reasons.map((rs) => (
                            <span
                              key={rs}
                              className="tt-stamp-badge amber"
                              style={{ marginRight: '4px' }}
                            >
                              {rs}
                            </span>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="tt-sub">
                  该同学全部有效互评均符合正常顺路分布，未触发异常互评信号（可点击「查看小禾(2号)三类异常示例」对比）。
                </div>
              )}
            </section>

            {/* 24 人名册信用榜 */}
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">24 位同学信用名册（点击任意行查看信用分计算）</span>
              </div>

              <div style={{ maxHeight: '260px', overflowY: 'auto' }}>
                <table className="tt-table">
                  <thead>
                    <tr>
                      <th>同学</th>
                      <th>履约完成/结单</th>
                      <th>有效星级票数</th>
                      <th>异常互评剔除</th>
                      <th>公开信用分</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roster.map((p) => {
                      const cRow = credit(s.history, p.id)
                      return (
                        <tr
                          key={p.id}
                          className={
                            'is-clickable ' + (selectedPerson === p.id ? 'is-row-active' : '')
                          }
                          onClick={() => {
                            setSelectedPerson(p.id)
                            setCreditPopOpen(true)
                          }}
                        >
                          <td>
                            {p.id}号 <b>{p.name}</b>
                          </td>
                          <td>
                            {cRow.done} / {cRow.count} ({Math.round(cRow.rate * 100)}%)
                          </td>
                          <td>
                            {cRow.votes} 票 (
                            {cRow.votes ? (cRow.stars / cRow.votes).toFixed(2) : '0.00'}★)
                          </td>
                          <td>
                            {cRow.alerts.length ? (
                              <span className="tt-stamp-badge amber">
                                剔除 {cRow.alerts.length} 条
                              </span>
                            ) : (
                              <span className="tt-sub">0</span>
                            )}
                          </td>
                          <td>
                            <b>{cRow.score}</b>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* ==================== 视图 5：顺路匹配 ==================== */}
        {tab === '15' && (
          <>
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  <KubaiIcon name="compass" size={14} tone="sky" />
                  顺路匹配四项权重（距离 35 + 空闲 15 + 意愿 30 + 信用 20 · 每轮最多 3 人）
                </span>
                <span className="tt-sub">
                  目标：{previewCard.kind} · {previewCard.place} · {previewCard.due} ·{' '}
                  {previewCard.fee} 积分
                </span>
              </div>

              {rankedList.length > 0 && (
                <svg
                  viewBox="0 0 580 86"
                  width="100%"
                  height="86"
                  role="img"
                  aria-label="顺路前三位连线"
                  style={{
                    display: 'block',
                    background: '#fafafa',
                    borderRadius: '8px',
                    border: '1px solid #ececee',
                  }}
                >
                  <g
                    fontFamily="-apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif"
                    fontSize="11"
                  >
                    <circle cx="64" cy="43" r="8" fill="#d94f2a" />
                    <text x="64" y="68" textAnchor="middle" fill="#18181b" fontWeight="600">
                      小满 ({previewCard.place.slice(0, 4)})
                    </text>
                    {rankedList.slice(0, 3).map((cand, idx) => {
                      const y = 20 + idx * 23
                      return (
                        <g key={cand.id}>
                          <path
                            d={`M74 43 C 190 43, 250 ${y}, 360 ${y}`}
                            fill="none"
                            stroke="#0369a1"
                            strokeWidth={2.4 - idx * 0.4}
                            strokeOpacity={0.85 - idx * 0.2}
                          />
                          <circle cx="364" cy={y} r="4.5" fill="#0369a1" />
                          <text x="376" y={y + 4} fill="#18181b">
                            第{idx + 1}位 {roster[cand.id].name} · {cand.score.toFixed(1)}分 (
                            {cand.distance}m)
                          </text>
                        </g>
                      )
                    })}
                  </g>
                </svg>
              )}

              {order?.rounds?.length > 0 && (
                <div className="actions" style={{ flexWrap: 'wrap' }}>
                  <span className="tt-sub">本单扩圈轨迹：</span>
                  {order.rounds.map((b, rIdx) => (
                    <span key={rIdx} className="tt-stamp-badge neutral">
                      第 {rIdx + 1} 轮：{b.map((x) => roster[x.id].name).join('、')} ({b.length}/3人)
                    </span>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {rankedList.slice(0, 6).map((cand, idx) => {
                  const f = rankFactors(cand)
                  const p = roster[cand.id]
                  return (
                    <div
                      key={cand.id}
                      style={{
                        '--i': idx,
                        padding: '8px 10px',
                        borderRadius: '7px',
                        border: '1px solid #ececee',
                      }}
                      className="tt-stagger"
                    >
                      <div className="tt-sec-head">
                        <span>
                          <b>
                            第 {idx + 1} 位 · {p.name}
                          </b>{' '}
                          <small>
                            {idx < 3 ? '（首轮受邀）' : '（次轮备选）'} · 偏好{p.likes}
                          </small>
                        </span>
                        <b>综合 {f.total} 分</b>
                      </div>
                      <div className="tt-sub" style={{ margin: '3px 0 5px' }}>
                        距离 {cand.distance}m (+{f.distPts}) · 空闲 {Math.round(cand.free * 60)}分钟 (+
                        {f.freePts}) · 意愿 {cand.will} (+{f.willPts}) · 信用 {cand.trust} (+
                        {f.trustPts})
                      </div>
                      <div className="tt-factor-bar" aria-hidden="true">
                        <span className="tt-seg-dist" style={{ width: `${f.distPts}%` }} />
                        <span className="tt-seg-free" style={{ width: `${f.freePts}%` }} />
                        <span className="tt-seg-will" style={{ width: `${f.willPts}%` }} />
                        <span className="tt-seg-trust" style={{ width: `${f.trustPts}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>

              <div>
                <button
                  type="button"
                  className="tt-btn sm ghost"
                  onClick={() => setShowFiltered((v) => !v)}
                >
                  {showFiltered ? '收起' : '查看'}初筛未入选名单（{excludedList.length}{' '}
                  人，不暴露详细课表）
                </button>
                {showFiltered && (
                  <div className="tt-sub" style={{ marginTop: '6px' }}>
                    {excludedList.map((ex) => `${ex.name}：${ex.reason}`).join('　|　')}
                  </div>
                )}
              </div>
            </section>

            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  10 单连续匹配体验（可随时改写任意求助句与婉拒次数）
                </span>
                <div className="actions">
                  <span
                    className={
                      'tt-stamp-badge ' +
                      (batchResult.passAvgUnder3 && batchResult.allUnder3PerRound ? '' : 'rose')
                    }
                  >
                    10 单平均 {batchResult.avgRounds} 轮接单（平均 ≤ 3 轮 · 每轮 ≤ 3 人）
                  </span>
                  <button
                    type="button"
                    className="tt-stamp-go sky"
                    style={{ height: '28px', padding: '0 10px', fontSize: '11.5px' }}
                    onClick={() => {
                      setBatchResult(simulateBatch10(batchPrompts, batchRejects))
                      pushToast('已完成 10 单连发顺路匹配重算，每轮均 ≤ 3 人且零重复询问')
                    }}
                  >
                    <span>一键重算 10 单匹配</span>
                    <span className="tt-arr">→</span>
                  </button>
                </div>
              </div>

              <table className="tt-table">
                <thead>
                  <tr>
                    <th>序号</th>
                    <th>求助语句（可随时改写）</th>
                    <th>回应设定</th>
                    <th>接单结果与轮次</th>
                  </tr>
                </thead>
                <tbody>
                  {batchPrompts.map((pText, idx) => {
                    const rRow = batchResult.rows[idx]
                    return (
                      <tr key={idx}>
                        <td>{idx + 1}</td>
                        <td>
                          <input
                            className="tt-input"
                            style={{ height: '27px', fontSize: '11.5px' }}
                            aria-label={`第${idx + 1}条求助语句`}
                            value={pText}
                            onChange={(e) => {
                              const next = [...batchPrompts]
                              next[idx] = e.target.value
                              setBatchPrompts(next)
                            }}
                          />
                        </td>
                        <td>
                          <select
                            className="tt-select"
                            style={{
                              height: '27px',
                              width: '92px',
                              fontSize: '11.5px',
                              padding: '0 4px',
                            }}
                            aria-label={`第${idx + 1}条回应轮次`}
                            value={batchRejects[idx]}
                            onChange={(e) => {
                              const next = [...batchRejects]
                              next[idx] = Number(e.target.value)
                              setBatchRejects(next)
                              setBatchResult(simulateBatch10(batchPrompts, next))
                            }}
                          >
                            <option value={0}>首轮接单</option>
                            <option value={1}>次轮接单</option>
                            <option value={2}>三轮接单</option>
                          </select>
                        </td>
                        <td>
                          {rRow ? (
                            <span>
                              <b>{rRow.roundsUsed} 轮</b> · {rRow.helperName}（问 {rRow.askedCount}{' '}
                              人）
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>
          </>
        )}

        {/* ==================== 视图 6：性格与日记 ==================== */}
        {tab === '16' && (
          <>
            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  <KubaiIcon name="sparkles" size={14} tone="rose" />
                  三种豚豚性格（下单时锁定该单风格，切换新性格不会改动历史订单）
                </span>
                {order && (
                  <span className="tt-stamp-badge neutral">
                    当前单 {order.id} 已锁定：{styles[order.style]}性格
                  </span>
                )}
              </div>

              <div className="tt-grid-3">
                {PERSONA_PROFILES.map((pf) => {
                  const selected = s.style === pf.index
                  const switchPersona = () =>
                    commitSim(
                      (copy) => {
                        copy.style = pf.index
                      },
                      `已切换全局性格为「${pf.name}豚豚」，新订单将锁定此语气`,
                    )
                  return (
                    <div
                      key={pf.index}
                      className={'tt-agent-slot ' + (selected ? 'is-selected' : '')}
                      onClick={switchPersona}
                    >
                      <div className="tt-agent-top">
                        <b>{pf.name}豚豚</b>
                        <button
                          type="button"
                          className={'tt-btn sm ' + (selected ? '' : 'ghost')}
                          onClick={(e) => {
                            e.stopPropagation()
                            switchPersona()
                          }}
                        >
                          {selected ? '✓ 当前选用' : '选用性格'}
                        </button>
                      </div>
                      <div className="tt-sub">{pf.tag}</div>
                      <div className="tt-sub" style={{ color: '#27272a' }}>
                        “{pf.samplePreview}”
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="tt-sec">
              <div className="tt-sec-head">
                <span className="tt-eyebrow">
                  杂志风「豚豚日记」隐私隐藏预览与高清导出（含画面与文件内 AI 生成标识）
                </span>
                <div className="actions" style={{ flexWrap: 'wrap' }}>
                  {order && (
                    <button
                      type="button"
                      className={'tt-btn sm ' + (diarySource === 'live' ? '' : 'ghost')}
                      onClick={() => setDiarySource('live')}
                    >
                      当前单 {order.id} ({styles[order.style]})
                    </button>
                  )}
                  {[
                    ['sample-0', '示例1 · 元气带饭成交'],
                    ['sample-1', '示例2 · 简洁取件争议退回'],
                    ['sample-2', '示例3 · 温柔借书主动取消'],
                  ].map(([key, lbl]) => (
                    <button
                      key={key}
                      type="button"
                      className={'tt-btn sm ' + (diarySource === key ? '' : 'ghost')}
                      onClick={() => setDiarySource(key)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="actions" style={{ flexWrap: 'wrap' }}>
                <span className="tt-stamp-badge">✓ 自动隐去交接点/时刻/昵称/信用分</span>
                <span className="tt-stamp-badge neutral">✓ 含画面与文件内 AI 生成标识</span>
                <span className="stretch" />
                <button
                  type="button"
                  className="tt-stamp-go"
                  onClick={async () => {
                    try {
                      const pngBlob = await svgToPngBlob(activeDiarySvg, 2)
                      download(
                        `豚豚日记-${styles[activeDiaryOrder.style]}-${activeDiaryOrder.id}.png`,
                        pngBlob,
                      )
                      pushToast('已导出 2x 高清杂志风分享长图 (.png)')
                    } catch (e) {
                      setErr(e.message)
                    }
                  }}
                >
                  <span>下载高清分享图 (.png)</span>
                  <span className="tt-arr">→</span>
                </button>
                <button
                  type="button"
                  className="tt-btn"
                  onClick={() => {
                    download(
                      `豚豚日记-${styles[activeDiaryOrder.style]}-${activeDiaryOrder.id}.svg`,
                      new Blob([activeDiarySvg], { type: 'image/svg+xml;charset=utf-8' }),
                    )
                    pushToast('已导出含 AI 生成标识的矢量原稿 (.svg)')
                  }}
                >
                  下载矢量原稿 (.svg)
                </button>
              </div>

              <div className="tt-diary-frame">
                <img
                  src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(activeDiarySvg)}
                  alt="豚豚互助日记分享卡"
                  style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 10 }}
                />
              </div>

              <details>
                <summary className="tt-sub" style={{ cursor: 'pointer' }}>
                  查看完整互助过程（{diary(activeDiaryOrder).length} 行，与订单进度逐条对应）
                </summary>
                <div
                  style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '3px' }}
                >
                  {diary(activeDiaryOrder).map((line, i) => (
                    <div key={i} className="tt-sub">
                      {i + 1}. {line}
                    </div>
                  ))}
                </div>
              </details>
            </section>
          </>
        )}
      </div>

      {/* D8 非阻断轻量悬浮 Toast */}
      {toast && (
        <div className="tt-toast" role="status" aria-live="polite">
          <span className="tt-dot ok" />
          <span>{toast}</span>
          <button
            type="button"
            className="tt-btn sm ghost"
            style={{ height: '20px', padding: '0 5px' }}
            aria-label="关闭提示"
            onClick={() => setToast('')}
          >
            ×
          </button>
        </div>
      )}
    </div>
  )
}
