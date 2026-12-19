import React, { useState as S, useEffect as E, useLayoutEffect as L, useRef as R, lazy, Suspense } from 'react'
import Markdown from 'react-markdown'
import { parse as parseHelp } from '../agents/11-tuntun-mutual/engine.js'
import { Icon, briefSubtitle, deliverableOf, goto, to } from './common'
import { IChevron, IClose, ILayers, IPlus, IPlane, ISidebar, IStop, ISun, IMoon, IUser } from './icons'
import { useTheme } from './theme'
import { useAuth } from './auth'
import { AuthModal } from './AuthModal'
import { Resizer } from './Resizer'
import { Host, Welcome } from './Welcome'
import { Sidebar } from './Sidebar'
import { StepsCard } from './StepsCard'
import { Think } from './Think'
import { scrub, clean, detectPrivate } from './privacy.mjs'
import { normalizeGfmTables, remarkGfmTable } from './remarkGfmTable.mjs'
import './studio.css'
import { WorkRail } from './WorkRail'

function cellText(node) {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(cellText).join('')
  if (React.isValidElement(node)) return cellText(node.props?.children)
  return ''
}

function parseSortVal(raw) {
  const s = String(raw || '').trim()
  const num = Number(s.replace(/[¥￥$,%\s元人单分次条件小时]/g, ''))
  if (s && /[\d]/.test(s) && Number.isFinite(num) && /^[-+¥￥$€£\d,.\s%元人单分次条件小时]+$/.test(s)) {
    return { kind: 'num', v: num }
  }
  return { kind: 'str', v: s }
}

function SortableMarkdownTable({ children, ...props }) {
  const [sort, setSort] = S({ col: -1, dir: 'none' })
  const kids = React.Children.toArray(children)
  const thead = kids.find((el) => React.isValidElement(el) && el.type === 'thead')
  const tbody = kids.find((el) => React.isValidElement(el) && el.type === 'tbody')

  if (!thead || !tbody) {
    return (
      <div className="reply-table-wrap">
        <table {...props}>{children}</table>
      </div>
    )
  }

  const headRow = React.Children.toArray(thead.props?.children)[0]
  const thList = React.isValidElement(headRow) ? React.Children.toArray(headRow.props?.children) : []
  const bodyRows = React.Children.toArray(tbody.props?.children)

  const toggleCol = (idx) => {
    setSort((prev) => {
      if (prev.col !== idx) return { col: idx, dir: 'asc' }
      if (prev.dir === 'asc') return { col: idx, dir: 'desc' }
      return { col: -1, dir: 'none' }
    })
  }

  const sortedRows =
    sort.dir === 'none' || sort.col < 0
      ? bodyRows
      : bodyRows
          .map((row, idx) => {
            const cells = React.isValidElement(row) ? React.Children.toArray(row.props?.children) : []
            return { row, idx, val: parseSortVal(cellText(cells[sort.col])) }
          })
          .sort((a, b) => {
            let cmp = 0
            if (a.val.kind === 'num' && b.val.kind === 'num') cmp = a.val.v - b.val.v
            else cmp = String(a.val.v).localeCompare(String(b.val.v), 'zh-CN', { numeric: true })
            if (cmp === 0) return a.idx - b.idx
            return sort.dir === 'asc' ? cmp : -cmp
          })
          .map((x) => x.row)

  const enhancedHead = React.isValidElement(headRow)
    ? React.cloneElement(
        headRow,
        {},
        thList.map((th, i) => {
          if (!React.isValidElement(th)) return th
          const active = sort.col === i && sort.dir !== 'none'
          const ariaSort = active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'
          const mark = active ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : ' ↕'
          return React.cloneElement(th, {
            key: i,
            tabIndex: 0,
            'aria-sort': ariaSort,
            className: ((th.props?.className || '') + ' reply-th-sort' + (active ? ' is-sorted' : '')).trim(),
            onClick: () => toggleCol(i),
            onKeyDown: (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                toggleCol(i)
              }
            },
            children: (
              <>
                {th.props?.children}
                <span className="reply-sort-ic" aria-hidden="true">
                  {mark}
                </span>
              </>
            ),
          })
        }),
      )
    : headRow

  return (
    <div className="reply-table-wrap">
      <table {...props}>
        <thead>{enhancedHead}</thead>
        <tbody>{sortedRows}</tbody>
      </table>
    </div>
  )
}

const MD_PLUGINS = [remarkGfmTable]
const MD_COMPONENTS = {
  img: () => null,
  table: SortableMarkdownTable,
}

const modules = import.meta.glob('../agents/*/Canvas.jsx')
const panels = Object.fromEntries(
  Object.entries(modules).map(([p, load]) => [p.split('/')[2], lazy(load)]),
)

const initial = () => ({ key: crypto.randomUUID(), messages: [], canvas: {}, draft: '' })
const find = (id, rows) => rows.find((r) => r.id === id) || rows[0]

function saved(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key))
    return Array.isArray(parsed) && parsed.length ? parsed : [initial()]
  } catch {
    return [initial()]
  }
}

const skillLabels = {
  matching: '顺路匹配',
  'privacy-and-escrow': '隐私与托管校验',
  'menu-steward': '堂食菜单与售罄管理',
  'voice-bookkeeping': '口语记账与备料预测',
  'sentiment-triage': '评价分类',
  'wuhan-shop-voice': '武汉门店语气',
  prepress: '印刷检查',
  'member-care': '熟客合规触达',
  'three-turn-extract': '开店信息提取',
  'maturity-matrix': '企业成熟度评估',
  'three-questions-evoke': '三问写信',
  heritage: '双语街区讲解',
  'accessible-roster': '无障碍排班与安全交接',
}

async function readEvents(response, receive) {
  if (!response.ok) throw Error((await response.json().catch(() => ({}))).message || '请求未完成')
  const reader = response.body.getReader(),
    decode = new TextDecoder()
  let buf = '',
    finished = false
  while (true) {
    const { done, value } = await reader.read()
    buf += decode.decode(value, { stream: !done })
    if (done) break
    const blocks = buf.split('\n\n')
    buf = blocks.pop()
    for (const b of blocks) {
      const event = b.match(/^event:\s*(.+)$/m)?.[1]?.trim()
      const data = JSON.parse(b.match(/^data:\s*(.+)$/m)?.[1] || '{}')
      if (event === 'error') throw Error(data.message)
      if (event === 'done') finished = true
      receive(event, data)
    }
  }
  if (!finished) throw Error('连接中断，请重试。')
}

// 右栏「过程」：每一轮的完整步骤，最新的在上面
function Trail({ messages, live }) {
  const turns = []
  messages.forEach((msg, i) => {
    if (msg.role === 'assistant' && msg.steps?.length) {
      const q = messages.slice(0, i).reverse().find((x) => x.role === 'user')
      turns.push({ key: i, q: q?.content, steps: msg.steps, ms: msg.stats?.latencyMs || 0, status: 'done' })
    }
  })
  if (live) turns.push({ key: 'live', q: live.prompt, steps: live.steps, ms: live.ms, status: live.status })
  if (!turns.length) return <div className="trail-empty">发送消息后在此查看执行步骤</div>
  return (
    <div className="trail hub-stagger">
      {turns.reverse().map((t) => (
        <section key={t.key}>
          {t.q && <h4>{t.q}</h4>}
          <StepsCard steps={t.steps} status={t.status} totalMs={t.ms} />
        </section>
      ))}
    </div>
  )
}

function makeSteps(m, promptText) {
  const now = Date.now()
  const isTuntun = m.orderNo === '11'
  return [
    {
      id: 'understand',
      label: isTuntun ? '整理需求' : '理解需求',
      title: isTuntun ? '正在整理事项、地点、时间和积分' : '正在理解对话与当前上下文',
      status: 'running',
      startedAt: now,
      ms: null,
      logs: [{ text: '已接收：' + promptText.slice(0, 26) + (promptText.length > 26 ? '…' : '') }],
    },
    {
      id: 'verify',
      label: isTuntun ? '隐私核验' : '规则核验',
      title: isTuntun ? '正在核验隐私授权红线' : '正在核验业务规则与边界',
      status: 'pending',
      startedAt: null,
      ms: null,
      logs: [],
    },
    {
      id: 'tool',
      label: isTuntun ? '写入工作台' : m.panel,
      title: isTuntun ? '正在检索校内顺路同学并写入工作台' : '正在写入右侧工作台 · ' + m.panel,
      status: 'pending',
      startedAt: null,
      ms: null,
      logs: [],
    },
    {
      id: 'compose',
      label: '生成答复',
      title: '正在整理回复内容',
      status: 'pending',
      startedAt: null,
      ms: null,
      logs: [],
    },
  ]
}

function hasExplicitOpenParam() {
  if (typeof location === 'undefined') return false
  const sp = new URLSearchParams(location.search)
  return sp.get('open') === '1' || Boolean(sp.get('order') || sp.get('preset'))
}

function hasAssistantToolDelivery(messages) {
  if (!Array.isArray(messages) || !messages.length) return false
  return messages.some((msg) => {
    if (!msg || msg.role !== 'assistant') return false
    if (typeof msg.hasPatch === 'boolean') return msg.hasPatch
    if (msg.patch && typeof msg.patch === 'object' && Object.keys(msg.patch).length > 0) return true
    if (Array.isArray(msg.patches) && msg.patches.length > 0) return true
    if (Array.isArray(msg.toolCalls) && msg.toolCalls.length > 0) return true
    return (
      Array.isArray(msg.steps) &&
      msg.steps.some(
        (st) =>
          st?.id === 'tool' &&
          st.status === 'done' &&
          !String(st.title || '').startsWith('检索知识库'),
      )
    )
  })
}

function privateCanvas(c) {
  return c?.sealed ? {sealed:c.sealed} : {}
}

function sessionHasToolDelivery(curSession, agent) {
  if (!curSession) return false
  const c = curSession.canvas
  if (agent?.orderNo === '33' && c?.sealed) return true
  if (agent?.orderNo === '20') return Boolean(c?.started)
  if (agent?.orderNo === '19') {
    return Boolean(c?.rows?.length > 0 || hasAssistantToolDelivery(curSession.messages))
  }
  if (curSession.canvasDelivered === true) return true
  if (hasAssistantToolDelivery(curSession.messages)) return true
  if (!c || typeof c !== 'object') return false
  if (Array.isArray(curSession.messages) && curSession.messages.length > 0) {
    return Boolean(c.suggestHandoff || c.sealed || c.card)
  }
  // Initial example values are not an assistant delivery.
  return false
}

function shouldAutoOpen(curSession, agent) {
  if(agent?.orderNo==='20')return !matchMedia('(max-width:900px)').matches || hasExplicitOpenParam()
  return Boolean(hasExplicitOpenParam() || sessionHasToolDelivery(curSession, agent))
}

export function DeliverablePage({ m, data }) {
  const [theme, toggleTheme] = useTheme()
  const auth = useAuth()
  const [authOpen, setAuthOpen] = S(false)
  const k = 'hub-2-' + m.id
  const [sessions, store] = S(() => saved(k))
  const s = sessions[0]
  const Canvas = panels[m.id]
  const desk = R()
  const active = find(s.canvas.active, s.canvas.rows || [])

  E(() => {
    try {
      localStorage.setItem(
        k,
        JSON.stringify(
          sessions.map((r) => ({
            ...r,
            canvas: m.orderNo === '33' ? privateCanvas(r.canvas) : r.canvas,
            draft: m.orderNo === '33' ? '' : scrub(r.draft),
          })),
        ),
      )
    } catch {setSaveError(true)}
  }, [sessions, k, m.orderNo])
  const [saveError,setSaveError]=S(false)

  const update = (fn) => store((prev) => (prev[0]?.key === s.key ? [fn(prev[0]), ...prev.slice(1)] : prev))
  const change = (patch) =>
    update((old) => ({
      ...old,
      canvas: { ...old.canvas, ...(typeof patch === 'function' ? patch(old.canvas) : patch) },
    }))

  return (
    <div className="deliverable-shell" style={{ '--h': m.oklchHue }}>
      {['30','31','33','34'].includes(m.orderNo) && <WorkRail m={m} data={data} />}
      <header className="deliverable-bar" data-tuntun={m.orderNo==='11'||undefined}>
        <a
          className="deliverable-back"
          href={to(m)}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return
            e.preventDefault()
            goto(to(m))
          }}
        >
          ← 返回对话工作台
        </a>
        <span className="deliverable-sep" aria-hidden="true" />
        <Icon m={m} size={17} />
        <b>{m.name}</b>
        <small>{m.panel}</small>
        <span className="stretch" />
        <button
          type="button"
          className={'deliverable-auth-btn' + (auth.user ? ' is-authed' : '')}
          onClick={() => setAuthOpen(true)}
          title={auth.user ? `当前账号：${auth.user.displayName}` : '登录数命账号'}
        >
          {auth.user ? <span className="deliverable-auth-dot" /> : <IUser size={13} />}
          <span>{auth.user ? auth.user.displayName : '登录'}</span>
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? '切换浅色主题' : '切换深色主题'}
          title={theme === 'dark' ? '切换浅色主题' : '切换深色主题'}
        >
          {theme === 'dark' ? <ISun size={15} /> : <IMoon size={15} />}
        </button>
        <button type="button" className="line" onClick={() => window.print()}>
          打印 / 存 PDF
        </button>
      </header>
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        auth={auth}
        currentAppId={m.id}
        currentAppName={m.name}
        contextLabel={m.name}
      />
      {saveError && <p role="alert">未能保存到本机，请立即导出备份后再离开。</p>}
      <main className="deliverable-body">
        <Suspense fallback={<div className="center">正在载入{m.panel}…</div>}>
          {Canvas ? (
            <Canvas
              standalone={true}
              authUser={auth.user}
              onOpenAuth={() => setAuthOpen(true)}
              c={s.canvas}
              change={change}
              patchMeta={null}
              active={active}
              chat={(prompt) => goto(to(m) + '&q=' + encodeURIComponent(prompt))}
              open={() => {}}
              busy={false}
              onImport={(rows) =>
                update((old) => ({
                  ...old,
                  canvas: { ...old.canvas, rows: [...rows, ...(old.canvas.rows || [])], active: rows[0]?.id },
                }))
              }
              phase={() => {}}
              showError={() => {}}
              desk={desk}
              sessionKey={s.key}
              configured={data.configured}
              output=""
            />
          ) : (
            <div className="center">暂无独立成品视图</div>
          )}
        </Suspense>
      </main>
    </div>
  )
}

export default function Studio({ m, data, search }) {
  const k = 'hub-2-' + m.id
  const [sessionState, setSessionState] = S(() => {
    const list = saved(k)
    if (m.orderNo === '11' && new URLSearchParams(location.search).get('demo') === '1') {
      list[0] = { ...list[0], canvas: { ...list[0].canvas, demoMode: true } }
    }
    return {agentId: m.id, list}
  })
  const sessions = sessionState.agentId === m.id ? sessionState.list : saved(k)
  const store = (updater) =>
    setSessionState((prev) => {
      const base = prev.agentId === m.id ? prev.list : saved('hub-2-' + m.id)
      const next = typeof updater === 'function' ? updater(base) : updater
      return { agentId: m.id, list: next }
    })

  const [mobilePanel, setMobilePanel] = S(false),
    [width, resize] = S(m.defaultPanelWidth || 560),
    [panel, toggle] = S(() => shouldAutoOpen(sessions[0], m)),
    [sbCollapsed, setSbCollapsed] = S(() => {
      try {
        return localStorage.getItem('hub-sb-collapsed') === '1'
      } catch {
        return false
      }
    }),
    [drawerOpen, setDrawerOpen] = S(false),
    [sbBusy, setSbBusy] = S(false),
    [toast, setToast] = S(null),
    [fault, fail] = S('')
  const toastTimer = R(null)
  const s = sessions[0]

  E(() => {
    modules[`../agents/${m.id}/Canvas.jsx`]?.()
    const nextList = saved('hub-2-' + m.id)
    setSessionState((prev) => (prev.agentId === m.id ? prev : { agentId: m.id, list: nextList }))
    resize(m.defaultPanelWidth || 560)
    setMobilePanel(false)
    setSbBusy(false)
    fail('')
    toggle(shouldAutoOpen(nextList[0], m))
  }, [m.id, m.defaultPanelWidth])

  E(() => () => clearTimeout(toastTimer.current), [])
  const pushToast = (text, undo) => {
    clearTimeout(toastTimer.current)
    setToast({ text, undo, id: Date.now() })
    toastTimer.current = setTimeout(() => setToast(null), undo ? 4600 : 2600)
  }

  E(() => {
    try {
      localStorage.setItem('hub-sb-collapsed', sbCollapsed ? '1' : '0')
    } catch {}
  }, [sbCollapsed])

  E(() => {
    if (sessionState.agentId !== m.id) return
    try {
      localStorage.setItem(
        k,
        JSON.stringify(
          sessionState.list.map((r) => ({
            ...r,
            canvas:
              m.orderNo === '33'
                ? privateCanvas(r.canvas)
                : r.canvas.rows
                  ? {
                      ...r.canvas,
                      rows: r.canvas.rows.map((v) => ({
                        ...v,
                        draft: scrub(v.draft),
                        versions: v.versions.map(scrub),
                      })),
                    }
                  : r.canvas,
            draft: m.orderNo === '33' ? '' : scrub(r.draft),
          })),
        ),
      )
    } catch {
      fail('本机存储已满，请先导出内容。')
    }
  }, [sessionState, k, m.id, m.orderNo])

  E(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey)) return
      const key = e.key.toLowerCase()
      if (key === 'b') {
        e.preventDefault()
        setSbCollapsed((v) => !v)
      }
      if (e.key === '\\') {
        e.preventDefault()
        toggle((v) => !v)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const update = (fn) => store((prev) => (prev[0]?.key === s.key ? [fn(prev[0]), ...prev.slice(1)] : prev))
  const select = (rec, autoOpen = shouldAutoOpen(rec, m)) => {
    store((prev) => [
      rec,
      ...prev.filter(
        (x) => x.key !== rec.key && (x.messages.length || sessionHasToolDelivery(x, m) || x.draft),
      ),
    ])
    setMobilePanel(false)
    toggle(autoOpen)
  }
  const deleteSession = (r) => {
    const prevList = sessions
    const rest = prevList.filter((x) => x.key !== r.key)
    const nextList = rest.length ? rest : [initial()]
    store(nextList)
    if (r.key === s.key) {
      setMobilePanel(false)
      toggle(rest.length ? shouldAutoOpen(nextList[0], m) : false)
    }
    pushToast('已删除当前会话', () => {
      store(prevList)
      if (r.key === s.key) toggle(shouldAutoOpen(prevList[0], m))
      setToast(null)
    })
  }
  const openPanel = () => {
    setMobilePanel(true)
    toggle(true)
  }
  const closePanel = () => {
    setMobilePanel(false)
    toggle(false)
  }
  const [narrow, setNarrow] = S(() => window.matchMedia('(max-width: 900px)').matches)
  E(() => {
    const media = window.matchMedia('(max-width: 900px)')
    const onChange = () => setNarrow(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  const panelVisible = m.orderNo === '11' && narrow ? mobilePanel : panel
  const togglePanel = () => {
    if (panelVisible) closePanel()
    else openPanel()
  }

  const panelCount =
    m.orderNo === '19'
      ? s.canvas.rows?.filter((r) => !r.done).length || 0
      : m.orderNo === '30'
        ? s.canvas.items?.length || 0
        : m.orderNo === '17'
          ? s.canvas.pendingOrderCount ?? s.canvas.orders?.length ?? s.canvas.cart?.length ?? 0
          : m.orderNo === '18'
            ? s.canvas.entryCount ?? s.canvas.entries?.length ?? 0
            : m.orderNo === '21'
              ? s.canvas.totalMembers ?? s.canvas.members?.length ?? 0
              : 0

  const auth = useAuth()
  const [authOpen, setAuthOpen] = S(false)
  return (
    <div
      className={
        'shell ' +
        (mobilePanel ? 'inpanel ' : '') +
        (panel ? 'panel-open ' : 'off ') +
        (drawerOpen ? 'drawer-on ' : '') +
        (sbCollapsed ? 'sb-mini ' : '')
      }
      style={{ '--h': m.oklchHue, '--panel': width + 'px' }}
    >
      <Sidebar
        m={m}
        data={data}
        sessions={sessions}
        currentKey={s.key}
        collapsed={sbCollapsed}
        onToggleCollapse={() => setSbCollapsed((v) => !v)}
        drawerOpen={drawerOpen}
        onCloseDrawer={() => setDrawerOpen(false)}
        panelOpen={panelVisible}
        onTogglePanel={togglePanel}
        onNewChat={() => select(initial(), m.orderNo==='20' && !narrow)}
        onSelectSession={(rec) => select(rec)}
        onDeleteSession={deleteSession}
        onSearch={search}
        busy={sbBusy}
        panelCount={panelCount}
        authUser={auth.user}
        onOpenAuth={() => setAuthOpen(true)}
      />
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        auth={auth}
        currentAppId={m.id}
        currentAppName={m.name}
        contextLabel="数命平台"
      />
      <Workspace
        {...{
          s,
          m,
          data,
          update,
          open: openPanel,
          close: closePanel,
          panel: panelVisible,
          toggle: togglePanel,
          setDrawerOpen,
          width,
          resize,
          fault,
          onBusyChange: setSbBusy,
          pushToast,
          authUser: auth.user,
          onOpenAuth: () => setAuthOpen(true),
        }}
        key={m.id + ':' + s.key}
      />
      {toast && (
        <div className="hub-toast" role="status" aria-live="polite" key={toast.id}>
          <span>{toast.text}</span>
          {toast.undo && (
            <button type="button" className="hub-toast-btn" onClick={toast.undo}>
              撤销
            </button>
          )}
          <button
            type="button"
            className="hub-toast-close"
            aria-label="关闭提示"
            onClick={() => setToast(null)}
          >
            <IClose size={13} />
          </button>
        </div>
      )}
    </div>
  )
}

function Workspace({
  s,
  m,
  data,
  update,
  open,
  close,
  panel,
  toggle,
  setDrawerOpen,
  width,
  resize,
  fault,
  onBusyChange,
  authUser,
  onOpenAuth,
}) {
  const [theme, toggleTheme] = useTheme()
  const [tools, setTools] = S(false)
  const [state, phase] = S({ phase: 'idle' }),
    [error, fail] = S(''),
    [output, write] = S(''),
    [liveSteps, setLiveSteps] = S([]),
    [boardTab, setBoardTab] = S('canvas'),
    [patchMeta, setPatchMeta] = S(null),
    [tabPill, setTabPill] = S({ x: 0, w: 0, ready: false }),
    [runStatus, setRunStatus] = S('idle'),
    [runStarted, setRunStarted] = S(0),
    [retry, again] = S(null),
    [listening, listen] = S(false),
    [preview, thumb] = S(''),
    [showJump, setShowJump] = S(false),
    [manualCanvas, setManualCanvas] = S(() => hasExplicitOpenParam() || sessionHasToolDelivery(s, m))

  const mountedAt = R(Date.now())
  const safeCanvasOpen = () => {
    if (!hasExplicitOpenParam() && Date.now() - mountedAt.current < 450) return
    setBoardTab('canvas')
    setManualCanvas(true)
    open()
  }

  const ctrl = R(),
    scroller = R(),
    threadInner = R(),
    stick = R(true),
    file = R(),
    desk = R(),
    input = R(),
    voice = R(),
    boardRef = R(),
    tabsRef = R(),
    skillsBtnRef = R(),
    skillsPopRef = R(),
    lastToolRef = R(''),
    alive = R(true)

  E(() => {
    if (!tools) return
    const onDown = (e) => {
      if (!skillsPopRef.current?.contains(e.target) && !skillsBtnRef.current?.contains(e.target)) {
        setTools(false)
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setTools(false)
    }
    addEventListener('pointerdown', onDown)
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('pointerdown', onDown)
      removeEventListener('keydown', onKey)
    }
  }, [tools])

  E(
    () => () => {
      alive.current = false
      ctrl.current?.abort()
      voice.current?.abort()
    },
    [],
  )

  E(() => {
    if (preview) return () => URL.revokeObjectURL(preview)
  }, [preview])

  // 贴底锁滚（用户上滑不抢滚，流式生长不跳动）
  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 72
    stick.current = near
    setShowJump(!near && (s.messages.length > 0 || runStatus === 'running'))
  }
  L(() => {
    const el = scroller.current
    if (el && stick.current && (s.messages.length || output || liveSteps.length)) {
      el.scrollTop = el.scrollHeight
    }
  }, [s.messages.length, output, liveSteps, runStatus])

  E(() => {
    const el = scroller.current,
      inner = threadInner.current
    if (!el || !inner || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      if (stick.current && (s.messages.length || runStatus === 'running')) {
        el.scrollTop = el.scrollHeight
      }
    })
    ro.observe(inner)
    return () => ro.disconnect()
  }, [s.messages.length > 0, runStatus === 'running'])

  const Canvas = panels[m.id],
    c = s.canvas,
    active = find(c.active, c.rows || []),
    review = m.orderNo === '19'
  const busy = ['thinking', 'calling_tool', 'streaming'].includes(state.phase)

  E(() => {
    onBusyChange?.(busy)
    return () => onBusyChange?.(false)
  }, [busy, onBusyChange])

  // 右栏「内容 / 过程」滑动胶囊精准定位
  L(() => {
    const wrap = tabsRef.current
    if (!wrap) return
    const activeBtn = wrap.querySelector('[role="tab"][aria-selected="true"]')
    if (!activeBtn) return
    const measure = () => {
      setTabPill({ x: activeBtn.offsetLeft, w: activeBtn.offsetWidth, ready: true })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(wrap)
    return () => ro.disconnect()
  }, [boardTab, panel, m.panel, s.messages.length, liveSteps.length])

  // canvas_patch 落地后自动滚动至 [data-patch-key] 并触发细线脉冲高亮
  E(() => {
    if (!patchMeta?.seq || boardTab !== 'canvas' || !panel) return
    const root = boardRef.current
    if (!root) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timers = []
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const nodes = [...root.querySelectorAll('[data-patch-key]')]
        if (!nodes.length) return
        const keySet = new Set(patchMeta.keys || [])
        const matched = nodes.filter((el) => {
          const attr = el.getAttribute('data-patch-key') || ''
          return attr.split(/[\s,]+/).some((k) => keySet.has(k))
        })
        const targets = matched.length ? matched : [nodes[0]]
        targets[0]?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' })
        targets.forEach((el) => {
          el.classList.remove('hub-patch-hit')
          void el.offsetWidth
          el.classList.add('hub-patch-hit')
          timers.push(
            setTimeout(() => {
              el.classList.remove('hub-patch-hit')
            }, 1200),
          )
        })
      })
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      timers.forEach(clearTimeout)
    }
  }, [patchMeta?.seq, boardTab, panel, manualCanvas])

  function change(patch) {
    update((old) => ({
      ...old,
      ...(manualCanvas ? { canvasDelivered: true } : {}),
      canvas: { ...old.canvas, ...(typeof patch === 'function' ? patch(old.canvas) : patch) },
    }))
  }
  const setDraft = (draft) => update((old) => ({ ...old, draft }))
  const showTrail = () => {
    setBoardTab('steps')
    open()
  }
  // 从总站带过来的一句话：填进输入框，地址栏去掉 q
  E(() => {
    const q = new URLSearchParams(location.search).get('q')
    if (!q) return
    setDraft(q)
    history.replaceState(null, '', location.pathname + '?agent=' + m.orderNo)
  }, [])
  const showError = (message) => {
    fail(message)
    phase({ phase: 'error' })
  }

  async function chat(prompt, context = active, fresh = false) {
    if (ctrl.current || !prompt.trim()) return
    const rawPrompt = prompt.trim()
    const priv = detectPrivate(rawPrompt)
    if (m.orderNo === '23' && priv.scrubbed.includes('[证件已隐藏]')) {
      update((old) => ({ ...old, draft: '', canvasDelivered: true }))
      setManualCanvas(true)
      open()
      setBoardTab('canvas')
      change({
        mode: 'bagong_house',
        suggestHandoff: true,
        handoffCategory: 'checkin_id',
        handoffNoteScrubbed: '住客输入疑似护照或身份证号，已在本机拦截（未发送、未存储），请前台人工核验。',
      })
      showError(
        '已本机拦截证件号码（未发送、未落盘）：请勿在此输入护照或身份证号，请通过右侧「转前台人工办理」或大堂前台核验。 / Passport/ID blocked locally (never sent or stored). Please use Front Desk handoff.',
      )
      return
    }
    const text = priv.scrubbed
    if (review && (!context || context.done)) {
      showError('请先在批复台导入或选中一条待回复评价。')
      return
    }
    const localHelp = m.orderNo === '11' && /带.{0,4}饭|帮我|求助|取件|取快递|借书|送伞|带咖啡|帮忙/.test(text) && !/取消|不要|不用|怎么|如何/.test(text) ? parseHelp(text) : null
    const helpSeq = Date.now()
    const originalDraft = c.draftSeq
    if (localHelp) {
      setPatchMeta(prev=>({seq:(prev?.seq||0)+1,keys:Object.keys(localHelp),at:Date.now(),queue:[]}))
      change({ card:localHelp, draftSeq:helpSeq, activeTab:'11' })
      setManualCanvas(true)
      setBoardTab('canvas')
      if (!window.matchMedia('(max-width: 900px)').matches) open()
    }
    const abort = new AbortController()
    ctrl.current = abort
    stick.current = true
    again({ prompt: text, context, fresh })
    // 提交瞬间立刻清空输入框，防止文字滞留
    update((old) => (old.draft.trim() === prompt.trim() ? { ...old, draft: '' } : old))
    fail('')
    write('')
    const t0 = Date.now()
    setRunStarted(t0)
    let stepsData = makeSteps(m, text)
    let usedTool = false
    setLiveSteps(stepsData)
    setRunStatus('running')
    if (!localHelp && m.orderNo !== '11') {
      setBoardTab('steps')
      if (!window.matchMedia('(max-width: 900px)').matches) open()
    }
    phase({ phase: 'thinking', label: '正在整理' })

    const setStep = (id, fn) => {
      stepsData = stepsData.map((st) => (st.id === id ? fn(st) : st))
      setLiveSteps(stepsData)
    }
    const finishStep = (id, extraLog) => {
      const now = Date.now()
      setStep(id, (st) => ({
        ...st,
        status: 'done',
        ms: st.ms ?? Math.max(80, now - (st.startedAt || t0)),
        logs: extraLog ? [...st.logs, extraLog] : st.logs,
      }))
    }

    const userMsg = { role: 'user', content: text }

    const apiMessages = fresh ? [userMsg] : [...s.messages, userMsg]
    const ctx = review
      ? { review: context.text, issues: context.issues, previous: context.draft, tone: context.tone }
      : m.orderNo === '33'
        ? {}
        : m.orderNo === '11'
          ? {
              activeTab: c.activeTab || '11',
              card: localHelp || c.card,
              style: c.tuntunStatus?.style ?? 0,
              orderState: c.tuntunStatus?.state || '无活动单',
              held: c.tuntunStatus?.held || 0,
            }
          : m.orderNo === '30' ? {name:c.name,owner:c.owner,category:c.category,address:c.address,hours:c.hours,items:c.items,facts:c.facts}
          : m.orderNo === '31'
            ? { note: c.note, answers: c.answers }
            : c
    const patches = []
    let reply = '',
      stats,
      log = []

    const applyPatchToCanvas = (prevCanvas, incomingPatch) => {
      if (!incomingPatch || typeof incomingPatch !== 'object') return prevCanvas
      const canvas = { ...prevCanvas }
      if (review) {
        canvas.rows = (canvas.rows || []).map((r) => {
          if (r.id !== context.id || r.done) return r
          const versions = Array.from(
            new Set([...(r.versions || []), r.draft, incomingPatch.reply].filter(Boolean)),
          )
          return {
            ...r,
            versions,
            draft: incomingPatch.reply || r.draft,
            tone: context.tone,
          }
        })
      } else if (m.orderNo === '11') {
        if (canvas.draftSeq !== (localHelp ? helpSeq : originalDraft)) return canvas
        canvas.card = localHelp ? { ...incomingPatch, ...localHelp, kind:localHelp.kind === '其他互助' ? incomingPatch.kind : localHelp.kind } : incomingPatch
        canvas.draftSeq = helpSeq
        canvas.activeTab = '11'
      } else {
        Object.assign(canvas, incomingPatch)
        if (m.orderNo==='30') Object.assign(canvas,{published:false,compliance:[],fixtureId:''})

      }
      return canvas
    }

    try {
      const res = await fetch('/api/hub/agents/' + m.orderNo + '/chat', {
        method: 'POST',
        signal: abort.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionKey: s.key, messages: apiMessages.slice(-24), canvasContext: clean(ctx) }),
      })
      await readEvents(res, (type, d) => {
        if (type === 'orb_state') phase(d)
        if (type === 'sources') {
          const allSources = Array.isArray(d.sources) ? d.sources : []
          const labels = allSources.map((x) => x.label)
          const knowledgeHits = allSources
            .filter((x) => x.kind === 'knowledge')
            .map((x) => ({
              id: x.id || x.label,
              label: x.label,
              source: x.source || m.name + '本地知识库',
              matchedTerms: Array.isArray(x.matchedTerms) ? x.matchedTerms : [],
              snippet: x.snippet || '',
            }))
          for (const lb of labels) {
            if (!log.includes(lb)) log.push(lb)
          }
          if (stepsData.find((x) => x.id === 'understand')?.status !== 'done') {
            finishStep('understand', { text: '上下文已就绪', tone: 'ok' })
          }
          setStep('verify', (st) => {
            const seen = new Set()
            const mergedKb = [...(st.knowledge || []), ...knowledgeHits].filter((item) => {
              const k = item?.id || item?.label
              if (!k || seen.has(k)) return false
              seen.add(k)
              return true
            })
            return {
              ...st,
              status: st.status === 'done' ? 'done' : 'running',
              startedAt: st.startedAt || Date.now(),
              knowledge: mergedKb,
              logs: [
                ...allSources.filter((x) => x.kind !== 'knowledge').map((x) => ({ text: '已加载 ' + x.label })),
                ...(mergedKb.length
                  ? [{ text: '命中本地知识 ' + mergedKb.length + ' 条', tone: 'ok' }]
                  : []),
              ],
            }
          })
        }
        if (type === 'tool_start') {
          usedTool = true
          lastToolRef.current = d.label || m.tool
          log.push(d.label)
          if (stepsData.find((x) => x.id === 'verify')?.status !== 'done') {
            finishStep('verify', { text: '隐私与规则边界核验通过', tone: 'ok' })
          }
          const isKbSearch = d.name === 'search_knowledge' || d.label === '查资料'
          const isTuntun = m.orderNo === '11'
          setStep('tool', (st) => ({
            ...st,
            status: 'running',
            startedAt: st.startedAt || Date.now(),
            title: isKbSearch
              ? '正在检索校内知识与规则'
              : isTuntun
                ? '正在核对互助单'
                : '正在写入右侧工作台 · ' + (d.label || m.panel),
            logs: [
              ...(st.logs || []).slice(-3),
              { text: isKbSearch ? '正在检索本地知识库…' : '正在写入' + (d.label || m.panel) + '结构化草稿' },
            ],
          }))
        }
        if (type === 'tool_end') {
          log.push(d.summary + ' · ' + (d.ok ? d.ms + ' ms' : '未通过'))
          const isKbSearch = d.name === 'search_knowledge'
          setStep('tool', (st) => ({
            ...st,
            status: d.ok ? 'done' : 'running',
            ms: (st.ms || 0) + (d.ms || 0),
            rawArgs: d.rawArgs ?? st.rawArgs ?? null,
            logs: [
              ...st.logs,
              d.ok
                ? { text: isKbSearch ? d.summary + '，已注入核验上下文' : d.summary + '已写入右侧工作台', tone: 'ok' }
                : { text: '检测到需调整用语，正在自动修正', tone: 'err' },
            ],
          }))
        }
        if (type === 'reset_delta') {
          reply = typeof d?.text === 'string' ? d.text : ''
          write(reply)
        }
        if (type === 'delta') {
          if (!reply) {
            if (stepsData.find((x) => x.id === 'verify')?.status !== 'done') {
              finishStep('verify', { text: '规则核验通过', tone: 'ok' })
            }
            if (!usedTool) {
              stepsData = stepsData.filter((x) => x.id !== 'tool')
            } else if (stepsData.find((x) => x.id === 'tool')?.status !== 'done') {
              finishStep('tool')
            }
            setStep('compose', (st) => ({
              ...st,
              status: 'running',
              startedAt: Date.now(),
              logs: [{ text: '正在组织并输出答复' }],
            }))
          }
          reply += d.text
          write(reply)
        }
        if (type === 'canvas_patch' && d.target === m.id) {
          const payload = d.payload
          patches.push(payload)
          update((old) => ({ ...old, canvasDelivered: true, canvas: applyPatchToCanvas(old.canvas, payload) }))
          const keys = typeof payload === 'object' && payload ? Object.keys(payload) : []
          setPatchMeta((prev) => {
            const nextSeq = (prev?.seq || 0) + 1
            return {
              seq: nextSeq,
              keys,
              at: Date.now(),
              tool: lastToolRef.current || m.tool,
              queue: [...(prev?.queue || []).slice(-15), { seq: nextSeq, payload }],
            }
          })
          // AI 写入画布时自动切到画布页签并平滑展开右侧工作区
          setManualCanvas(true)
          if (m.orderNo !== '11') {
            setBoardTab('canvas')
            open()
          }
        }
        if (type === 'done') stats = d
      })
      if (abort.signal.aborted) return
      const finalSteps = stepsData.map((st) =>
        st.status === 'done'
          ? st
          : {
              ...st,
              status: 'done',
              ms: st.ms ?? Math.max(80, Date.now() - (st.startedAt || t0)),
              logs: st.id === 'compose' ? [...st.logs, { text: '答复已完成', tone: 'ok' }] : st.logs,
            },
      )
      const lastPatch = patches.at(-1)
      update((old) => ({
        ...old,
        ...(patches.length > 0 ? { canvasDelivered: true } : {}),
        messages: [
          ...old.messages,
          userMsg,
          {
            role: 'assistant',
            content:
              reply ||
              (review && lastPatch?.reply
                ? '已结合评价要点起草掌柜回复并同步到右侧批复台，请核对承诺尺度后确认定稿。'
                : ''),
            stats: stats || { latencyMs: Date.now() - t0, stepCount: finalSteps.length },
            steps: finalSteps,
            hasPatch: patches.length > 0,
            log,
          },
        ],
      }))
      if (patches.length > 0 && m.orderNo !== '11') {
        setBoardTab('canvas')
        setManualCanvas(true)
        open()
      }
      again(null)
      thumb('')
      write('')
      setLiveSteps([])
      setRunStatus('idle')
      phase({ phase: 'complete' })
    } catch (e) {
      if (!abort.signal.aborted) {
        const failedSteps = stepsData.map((st) =>
          st.status === 'running'
            ? {
                ...st,
                status: 'error',
                ms: Math.max(80, Date.now() - (st.startedAt || t0)),
                logs: [...st.logs, { text: e.message || '请求未完成', tone: 'err' }],
              }
            : st,
        )
        setLiveSteps(failedSteps)
        setRunStatus('error')
        showError(e.message)
      } else {
        setLiveSteps([])
        setRunStatus('idle')
        phase({ phase: 'idle' })
      }
      write('')
    } finally {
      ctrl.current = null
    }
  }

  function submit() {
    if (!s.draft.trim() || busy) return
    if (review && (!active || s.asImport || !data.configured)) {
      desk.current?.ingest(s.draft)
      return
    }
    chat(s.draft)
  }

  async function attach(f) {
    if (!f || busy) return
    try {
      if (f.size > 8 * 1024 * 1024) throw Error('文件不能超过 8 MB')
      let t
      if (f.type.startsWith('image/')) {
        thumb(URL.createObjectURL(f))
        phase({ phase: 'calling_tool', label: '本机识别图片' })
        const r = await fetch('/api/hub/ocr', { method: 'POST', body: f })
        const result = await r.json()
        if (!r.ok) throw Error(result.message)
        t = result.text
      } else t = scrub(await f.text())
      if (!alive.current) return
      phase({ phase: 'idle' })
      fail('')
      if (review && /\.(txt|csv)$/i.test(f.name)) desk.current?.ingest(t, f.name.endsWith('.csv'))
      else update((old) => ({ ...old, draft: t, asImport: review }))
    } catch (e) {
      showError(e.message)
    }
  }

  function speech() {
    if (listening) {
      voice.current?.stop()
      return
    }
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Speech) return showError('浏览器不支持语音输入。')
    const a = (voice.current = new Speech())
    a.lang = 'zh-CN'
    a.processLocally = true
    if (!('available' in Speech)) return showError('此浏览器不支持本地语音，请使用键盘听写。')
    a.onresult = (e) => setDraft(s.draft + scrub(e.results[0][0].transcript))
    a.onend = () => listen(false)
    a.onerror = () => showError('本地语音不可用，请检查语言包和权限。')
    try {
      a.start()
      listen(true)
    } catch {
      listen(false)
    }
  }

  const onImport = (rows) => {
    update((old) => ({
      ...old,
      asImport: false,
      canvasDelivered: true,
      draft: '',
      title: '评价批复 · ' + rows.length + ' 条',
      canvas: { ...old.canvas, rows: [...rows, ...(old.canvas.rows || [])], active: rows[0].id },
    }))
    setManualCanvas(true)
    open()
    thumb('')
    fail('')
    phase({ phase: 'complete' })
    if (data.configured && !rows[0].localOnly) chat('请根据当前评价起草一份诚恳的简短回复。', rows[0], true)
  }

  const fileProps = {
    onDragOver: (e) => e.preventDefault(),
    onDrop: (e) => {
      e.preventDefault()
      attach(e.dataTransfer.files[0])
    },
    onPaste: (e) => {
      if (e.clipboardData.files.length) {
        e.preventDefault()
        attach(e.clipboardData.files[0])
      }
    },
  }

  // 自适应输入框高度，无多余滚动条
  E(() => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    const next = Math.min(146, Math.max(36, el.scrollHeight))
    el.style.height = next + 'px'
    el.style.overflowY = el.scrollHeight > 146 ? 'auto' : 'hidden'
  }, [s.draft])

  const starter = m.quickStarters[0]
  const ext = deliverableOf(m)
  const hasDelivered = Boolean(
    patchMeta?.seq > 0 || sessionHasToolDelivery(s, m) || (review && c.rows?.length > 0),
  )
  const showFullCanvas = m.orderNo==='11' || m.orderNo==='20' || manualCanvas || hasDelivered
  const isEmpty = !s.messages.length && runStatus === 'idle' && !error
  const latestKnowledgeCount = (() => {
    const srcSteps = runStatus !== 'idle' ? liveSteps : [...s.messages].reverse().find((x) => x.role === 'assistant' && x.steps?.length)?.steps
    return (srcSteps || []).reduce((acc, st) => acc + (st.knowledge?.length || 0), 0)
  })()

  return (
    <>
      <section className={'chat ws-fade'+(m.orderNo==='20'?' noodle-chat':'')+(isEmpty&&m.orderNo!=='20'?' is-empty':'')} {...fileProps}>
        <header className="stage-bar" data-tuntun={m.orderNo === '11' || undefined}>
          <button
            className="mobile icon-btn"
            aria-label="打开侧栏"
            title="打开侧栏"
            onClick={() => setDrawerOpen(true)}
          >
            <ISidebar size={16} />
          </button>
          <Icon m={m} size={18} />
          <div className="stage-title">
            <b>{m.name}</b>
            <small className="desktop">{briefSubtitle(m)}</small>
          </div>
          <span className="stretch" />
          {m.orderNo === '11' && <button className="line" role="switch" aria-checked={!!c.demoMode} onClick={() => {
            change({demoMode:!c.demoMode,activeTab:'11',tuntunStatus:null})
            const url = new URL(location.href)
            if (url.searchParams.has('demo')) { url.searchParams.delete('demo'); history.replaceState(null,'',url) }
            setBoardTab('canvas'); setManualCanvas(true)
            if (!c.demoMode && !window.matchMedia('(max-width: 900px)').matches) open()
            else close()
            input.current?.focus({preventScroll:true})
          }}>{c.demoMode ? '退出 Demo' : '开启 Demo'}</button>}
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? '切换浅色主题' : '切换深色主题'}
            title={theme === 'dark' ? '切换浅色主题' : '切换深色主题'}
          >
            {theme === 'dark' ? <ISun size={15} /> : <IMoon size={15} />}
          </button>
          {m.orderNo !== '11' && <a className="panel-ext-btn desktop" href={ext.href} target="_blank" rel="noreferrer" title={ext.label}>
            <span>独立页</span><span aria-hidden="true">↗</span>
          </a>}
          <button
            className={'panel-trigger ' + (panel ? 'is-open' : '')}
            onClick={toggle}
            aria-expanded={panel}
            aria-label={m.orderNo==='11' ? (panel ? '收起订单' : '打开订单') : undefined}
            title={(panel ? '收起' : '打开') + m.panel + ' (⌘\\)'}
          >
            <ILayers size={14} />
            <span>{m.orderNo==='11' ? '订单' : m.panel}</span>
            <IChevron size={13} dir={panel ? 'right' : 'left'} />
          </button>
        </header>

        <div className="thread" ref={scroller} onScroll={onScroll} aria-live="polite">
          <div className="thread-inner" ref={threadInner}>
            {m.orderNo==='20' && isEmpty ? <div className="noodle-tip">{c.started?'直接说想怎么改':'试试「做张复古海报，突出鱼籽口感」'}</div> : isEmpty ? (
              <div className="intro">
                <Host m={m} phase={state.phase} presence={m.stagePresence} onTap={toggle} />
                <Welcome part="title" m={m} load={c.rows?.length} />
              </div>
            ) : (
              <Host m={m} small phase={state.phase} presence={m.stagePresence} onTap={toggle} />
            )}

            {s.messages.map((msg, i) =>
              msg.role === 'user' ? (
                <div key={i} className="mine">
                  {msg.content}
                </div>
              ) : (
                <div key={i} className="reply">
                  {msg.steps?.length ? (
                    <Think steps={msg.steps} status="done" totalMs={msg.stats?.latencyMs || 0} onMore={showTrail} />
                  ) : msg.stats ? (
                    <details className="legacy-trace">
                      <summary>
                        已完成 · {(msg.stats.latencyMs / 1000).toFixed(1)}s · {msg.stats.stepCount || 1} 步
                      </summary>
                      {(msg.log || []).map((t, j) => (
                        <div key={j}>{t}</div>
                      ))}
                    </details>
                  ) : null}
                  <div className="reply-body">
                    <Markdown skipHtml remarkPlugins={MD_PLUGINS} components={MD_COMPONENTS}>
                      {normalizeGfmTables(msg.content)}
                    </Markdown>
                  </div>
                </div>
              ),
            )}

            {runStatus !== 'idle' && (
              <div className="live-turn">
                {retry?.prompt && <div className="mine">{retry.prompt}</div>}
                <div className="reply">
                  <Think
                    steps={liveSteps}
                    status={runStatus}
                    t0={runStarted}
                    totalMs={Date.now() - runStarted}
                    onMore={showTrail}
                    onRetry={
                      runStatus === 'error' && retry
                        ? () => chat(retry.prompt, retry.context, retry.fresh)
                        : undefined
                    }
                  />
                  {output && (
                    <div className="reply-body">
                      <Markdown skipHtml remarkPlugins={MD_PLUGINS} components={MD_COMPONENTS}>
                        {normalizeGfmTables(output)}
                      </Markdown>
                    </div>
                  )}
                </div>
              </div>
            )}

            {(fault || (error && runStatus !== 'error')) && (
              <div className="error-bar" role="alert">
                <span>{fault || error}</span>
                {retry && (
                  <button className="steps-cta" onClick={() => chat(retry.prompt, retry.context, retry.fresh)}>
                    重试
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {showJump && (
          <button
            className="jump-btn"
            aria-label="回到最新"
            title="回到最新"
            onClick={() => {
              const el = scroller.current
              if (!el) return
              stick.current = true
              setShowJump(false)
              el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
            }}
          >
            <IChevron size={15} dir="down" />
          </button>
        )}

        <div className="dock">
          <div className="compose">
            {preview && (
              <div className="thumb">
                <img alt="本机预览" src={preview} />
                <span>{busy ? '识别中…' : error ? '请核对文字' : '已脱敏，可编辑发送'}</span>
                <button
                  aria-label="清除附件"
                  onClick={() => {
                    thumb('')
                    update((old) => ({ ...old, draft: '', asImport: false }))
                  }}
                >
                  <IClose size={14} />
                </button>
              </div>
            )}
            {active && !s.asImport && data.configured && (
              <div className="context">
                <span>正在修改「{active.text.slice(0, 16)}…」</span>
                <button onClick={() => update((old) => ({ ...old, asImport: true }))}>导入新评价</button>
              </div>
            )}
            <div className="composer">
              <textarea
                rows={1}
                ref={input}
                maxLength={12000}
                aria-label="对话输入"
                value={s.draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  m.orderNo==='20' ? (c.started?'说说想怎么改…':'输入海报主题…') : m.orderNo === '33'
                    ? '这里聊写信提示，私信请写在右侧时间胶囊'
                    : review
                      ? active && !s.asImport && data.configured
                        ? '告诉晴晴想怎么改这条回复…'
                        : '输入或粘贴顾客评价，或拖入截图…'
                      : '输入消息…'
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    submit()
                  }
                }}
              />
              <input
                hidden
                type="file"
                ref={file}
                accept={m.composerCapabilities.fileImportAccept.join(',')}
                onChange={(e) => {
                  attach(e.target.files[0])
                  e.target.value = ''
                }}
              />
              <div className="composer-tools">
                <button type="button" title="添加图片或文件" aria-label="添加文件" onClick={() => file.current.click()}>
                  <IPlus size={16} />
                </button>
                <button
                  type="button"
                  onClick={speech}
                  className={listening ? 'is-listening' : ''}
                  title="本机语音输入"
                  aria-label="本机语音输入"
                >
                  {listening ? (
                    <IStop size={15} />
                  ) : (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.65"
                      strokeLinecap="round"
                    >
                      <rect x="9" y="2" width="6" height="13" rx="3" />
                      <path d="M5 11a7 7 0 0014 0M12 18v4" />
                    </svg>
                  )}
                </button>
                {busy ? (
                  <button
                    type="button"
                    className="send stop"
                    title="停止生成"
                    aria-label="停止生成"
                    onClick={() => ctrl.current?.abort()}
                  >
                    <IStop size={13} />
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={review && (!active || s.asImport || !data.configured) ? '导入评价' : '发送'}
                    className="send"
                    disabled={!s.draft.trim() || busy}
                    onClick={submit}
                  >
                    <IPlane size={14} />
                  </button>
                )}
              </div>
            </div>
          </div>
          {isEmpty && m.orderNo !== '20' && (
                  <Welcome
            part="rest"
            m={m}
            load={c.rows?.length}
            open={() => {
              setManualCanvas(true)
              open()
              requestAnimationFrame(() => {
                const first = document.querySelector(
                  '.board input:not([type=hidden]),.board textarea,.board select,.board .empty button,.board .page button',
                )
                first?.focus({ preventScroll: true })
              })
            }}
            attach={() => file.current.click()}
            fill={(textPrompt) => {
              const msg = typeof textPrompt === 'string' && textPrompt.trim() ? textPrompt : starter.prompt
              chat(msg)
            }}
            onQuickSend={(item) => {
              if (!item) return
              if (item.actionType === 'import_fixture') {
                setManualCanvas(true)
                open()
                requestAnimationFrame(() => desk.current?.demo())
              } else if (item.prompt) {
                chat(item.prompt)
              }
            }}
            demo={() => {
              setManualCanvas(true)
              open()
              requestAnimationFrame(() => desk.current?.demo())
            }}
            tools={() => {
              open()
              setTools(true)
            }}
          />
          )}
        </div>
      </section>

      {panel && (
        <Resizer
          edge="left"
          width={width}
          min={380}
          max={920}
          onWidth={resize}
          onCollapse={close}
          onExpand={open}
          collapseAt={240}
          collapsed={!panel}
          onToggle={toggle}
          label="画布宽度"
        />
      )}

      <section className="board" ref={boardRef} aria-hidden={!panel || undefined}>
        <div className="board-inner">
          <header className="board-bar" data-tuntun={m.orderNo === '11' || undefined}>
            <button className={m.orderNo==='11'?'tt-return-chat':'mobile'} onClick={() => {close();input.current?.focus({preventScroll:true})}}>
              {m.orderNo==='11' ? '← 返回对话' : '← 对话'}
            </button>
            <div className="board-tabs" role="tablist" ref={tabsRef}>
              <i
                className={'board-tabs-ink' + (tabPill.ready ? ' ready' : '')}
                aria-hidden="true"
                style={{
                  width: tabPill.w + 'px',
                  transform: `translate3d(${tabPill.x}px, 0, 0)`,
                }}
              />
              <button role="tab" aria-selected={boardTab === 'canvas'} onClick={() => setBoardTab('canvas')}>
                <Icon m={m} size={15} />
                {m.panel}
              </button>
              <button role="tab" aria-selected={boardTab === 'steps'} onClick={() => setBoardTab('steps')}>
                <span>过程</span>
                {latestKnowledgeCount > 0 && <em className="board-tab-badge">{latestKnowledgeCount}</em>}
              </button>
            </div>
            <span className="stretch" />
            {review && (
              <small className="hub-num">
                {c.rows?.filter((r) => r.done).length || 0} / {c.rows?.length || 0} 已定稿
              </small>
            )}
            {m.orderNo !== '11' && <a
              className="line board-ext-link" aria-label={ext.label}
              href={ext.href}
              target="_blank"
              rel="noreferrer"
              title={ext.label}
            >
              <span>新页打开</span>
              <span aria-hidden="true">↗</span>
            </a>}
            <button
              ref={skillsBtnRef}
              aria-expanded={tools}
              aria-haspopup="dialog"
              className="line"
              onClick={() => setTools(!tools)}
            >
              {m.orderNo === '11' ? <span><span className="tt-long-caption">技能与</span>工具</span> : '技能与工具'} {tools ? '⌃' : '⌄'}
            </button>
            {m.orderNo !== '11' && <button className="desktop icon-btn" title="收起画布 (⌘\)" aria-label="收起画布" onClick={close}>
              <IClose size={15} />
            </button>}
          </header>
          {tools && (
            <div className="skills" ref={skillsPopRef} role="dialog" aria-label="技能与工具">
              <b>已加载技能</b>
              {m.skills.map((f) => (
                <span key={f}>✓　{skillLabels[f] || f}</span>
              ))}
              <b>工具</b>
              <span>
                {m.tool}　·　{m.panel}
              </span>
              <small>{data.configured ? '在线模型已就绪' : '离线本机模式'}</small>
            </div>
          )}
          {boardTab === 'steps' && (
            <div className="board-pane-in" key="pane-steps">
              <Trail
                messages={s.messages}
                live={
                  runStatus !== 'idle'
                    ? { prompt: retry?.prompt, steps: liveSteps, status: runStatus, ms: Date.now() - runStarted }
                    : null
                }
              />
            </div>
          )}
          {boardTab === 'canvas' && !showFullCanvas && (
            <div className="board-ready-wrap board-pane-in" key="pane-ready">
              <div className="board-ready-card">
                <div className="board-ready-ic">
                  <Icon m={m} size={22} />
                </div>
                <h3>{m.panel}</h3>
                <div className="board-ready-actions">
                  {starter?.prompt && <button type="button" className="board-ready-try" disabled={busy} onClick={()=>{if(review){setManualCanvas(true);desk.current?.demo()}else chat(starter.prompt)}}>运行示例</button>}
                  <button
                    type="button"
                    className="board-ready-primary"
                    onClick={() => setManualCanvas(true)}
                  >
                    打开工作台
                  </button>
                  <a
                    className="line"
                    href={ext.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span>{ext.label}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>
            </div>
          )}
          <Suspense fallback={<div className="center">正在打开…</div>}>
            <div className={'board-canvas' + (boardTab === 'canvas' && showFullCanvas ? ' is-shown' : ' off')}>
              {(showFullCanvas || review) && (
                <Canvas
                  {...{
                    standalone: false,
                    authUser,
                    onOpenAuth,
                    c,
                    change,
                    patchMeta,
                    active,
                    chat,
                    open: safeCanvasOpen,
                    busy,
                    onImport,
                    phase,
                    showError,
                    desk,
                    sessionKey: s.key,
                    configured: data.configured,
                    output,
                  }}
                />
              )}
            </div>
          </Suspense>
        </div>
      </section>
    </>
  )
}
