import React, { useEffect, useRef, useState } from 'react'
import { Icon, Mark, goto, to } from './common'
import { MASCOT_NAMES, mascotSrc } from './Welcome'
import { IChat, IChevron, ILayers, IPlus, ISearch, ISidebar, ITrash, IUser } from './icons'
import './sidebar.css'

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '')
const WINDOW = 1_000_000
const short = (n) => (n < 1000 ? String(n) : n < 1e6 ? (n / 1000).toFixed(n < 1e4 ? 1 : 0) + 'k' : (n / 1e6).toFixed(1) + 'M')
// 当前对话占了多少上下文：有模型回报就用真实数，没有就按字数估
function contextUsed(session) {
  const msgs = session?.messages || []
  const real = [...msgs].reverse().find((x) => x.stats?.inputTokens)?.stats
  if (real) return { n: real.inputTokens + (real.outputTokens || 0), exact: true, parts: real.breakdown }
  if (!msgs.length) return { n: 0, exact: true }
  const chars = msgs.reduce((t, x) => t + (x.content?.length || 0), 0)
  return { n: 3000 + Math.round(chars * 0.6), exact: false }
}
const PARTS = [
  ['messages', '对话', '#3b82f6'],
  ['tools', '工具', '#f97316'],
  ['skills', '技能', '#14b8a6'],
  ['knowledge', '知识资料', '#eab308'],
  ['canvas', '画布内容', '#8b5cf6'],
  ['prompt', '系统提示', '#71717a'],
]
const pct = (n) => {
  const v = (n / WINDOW) * 100
  return (v < 0.1 && n ? '<0.1' : v.toFixed(1)) + '%'
}
// 左下角上下文：一行用量，点开看每部分占多少（参照 Claude 的 Context 面板）
function ContextMeter({ session, onNewChat }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => !box.current?.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    addEventListener('pointerdown', close)
    addEventListener('keydown', esc)
    return () => {
      removeEventListener('pointerdown', close)
      removeEventListener('keydown', esc)
    }
  }, [open])
  const { n, exact, parts } = contextUsed(session)
  const rows = parts ? PARTS.filter(([k]) => parts[k] > 0) : []
  return (
    <div className="sb-ctx-wrap" ref={box}>
      {open && (
        <div className="ctx-pop" role="dialog" aria-label="上下文用量">
          <b className="ctx-title">上下文</b>
          <div className="ctx-sum">
            <span>{pct(n)} 已用</span>
            <span>
              {exact ? '' : '≈'}
              {short(n)} / 1M
            </span>
          </div>
          <div className="ctx-bar">
            {rows.length ? (
              rows.map(([k, , c]) => <i key={k} style={{ width: Math.max((parts[k] / WINDOW) * 100, 0.6) + '%', background: c }} />)
            ) : (
              <i style={{ width: (n ? Math.max((n / WINDOW) * 100, 0.6) : 0) + '%', background: '#3b82f6' }} />
            )}
          </div>
          <ul className="ctx-list">
            {rows.map(([k, label, c]) => (
              <li key={k}>
                <i style={{ background: c }} />
                <span>{label}</span>
                <em>{short(parts[k])}</em>
                <b>{pct(parts[k])}</b>
              </li>
            ))}
            {!rows.length && n > 0 && (
              <li>
                <i style={{ background: '#3b82f6' }} />
                <span>对话（估算）</span>
                <em>{short(n)}</em>
                <b>{pct(n)}</b>
              </li>
            )}
            <li className="free">
              <i />
              <span>空闲</span>
              <em>{short(WINDOW - n)}</em>
              <b>{pct(WINDOW - n)}</b>
            </li>
          </ul>
          <div className="ctx-foot">
            <span>还剩 {short(WINDOW - n)}</span>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onNewChat()
              }}
            >
              开新对话
            </button>
          </div>
        </div>
      )}
      <button type="button" className="sb-ctx" aria-expanded={open} onClick={() => setOpen(!open)} title={'上下文已用 ' + n.toLocaleString() + ' / 1,000,000'}>
        <span>上下文</span>
        <span className="sb-ctx-bar">
          <i style={{ width: (n ? Math.max((n / WINDOW) * 100, 2) : 0) + '%' }} />
        </span>
        <b>
          {exact ? '' : '≈'}
          {short(n)}
          <small> / 1M</small>
        </b>
      </button>
    </div>
  )
}

export function Sidebar({
  m,
  data,
  sessions,
  currentKey,
  collapsed,
  onToggleCollapse,
  drawerOpen,
  onCloseDrawer,
  panelOpen,
  onTogglePanel,
  onNewChat,
  onSelectSession,
  onDeleteSession,
  onSearch,
  busy,
  panelCount,
  authUser,
  onOpenAuth,
}) {
  const locked = !!data.lock
  // 智能体列表：只亮出当前这个，其他的收起来，需要时展开（记住上次选择）
  const [more, setMore] = useState(() => localStorage.getItem('sb-agents-more') === '1')
  const flip = () => {
    localStorage.setItem('sb-agents-more', more ? '0' : '1')
    setMore(!more)
  }
  const nav = (path) => {
    onCloseDrawer()
    goto(path)
  }
  return (
    <>
      <aside className="sb" data-collapsed={collapsed ? 'true' : 'false'} aria-label="智能体侧栏">
        <div className="sb-head">
          {locked ? (
            <div className="sb-brand" aria-label={m.name}>
              <span className="sb-monogram">
                <Icon m={m} size={16} />
              </span>
              <span className="sb-brand-txt">{m.name}</span>
            </div>
          ) : (
            <a
              className="sb-brand"
              href="/"
              title="返回数命平台总站 (⌘⇧H)"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return
                e.preventDefault()
                nav('/')
              }}
            >
              <span className="sb-monogram">
                <Mark />
              </span>
              <span className="sb-brand-txt">数命平台</span>
            </a>
          )}
          <button
            className="sb-collapse"
            onClick={() => (drawerOpen ? onCloseDrawer() : onToggleCollapse())}
            aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
            aria-expanded={!collapsed}
            title={collapsed ? '展开侧栏 (⌘B)' : '收起侧栏 (⌘B)'}
          >
            <ISidebar size={16} />
          </button>
        </div>

        <div className="sb-scroll">
          <div className="sb-group" role="group" aria-label="快捷操作">
            <button
              className="sb-row has-trail"
              onClick={() => {
                onNewChat()
                onCloseDrawer()
              }}
              title="开启新对话"
              aria-label="开启新对话"
            >
              <span className="sb-ic">
                <IPlus size={16} />
              </span>
              <span className="sb-label">新对话</span>
            </button>
            <button
              className={'sb-row has-trail ' + (panelOpen ? 'is-active' : '')}
              onClick={() => {
                onTogglePanel()
                onCloseDrawer()
              }}
              title={(panelOpen ? '收起' : '打开') + m.panel + ' (⌘\\)'}
              aria-label={(panelOpen ? '收起' : '打开') + m.panel}
            >
              <span className="sb-ic">
                <ILayers size={16} />
                <i className={'sb-ic-dot ' + (panelCount > 0 ? 'show' : '')} />
              </span>
              <span className="sb-label">{m.panel}</span>
              {panelCount > 0 && <span className="sb-trail">{panelCount}</span>}
            </button>
            {!locked && onSearch && (
              <button
                className="sb-row has-trail"
                onClick={() => {
                  onCloseDrawer()
                  onSearch()
                }}
                title="快速跳转 (⌘K)"
                aria-label="快速跳转"
              >
                <span className="sb-ic">
                  <ISearch size={16} />
                </span>
                <span className="sb-label">快速跳转</span>
                <span className="sb-trail">⌘K</span>
              </button>
            )}
          </div>

          {!locked && data.agents?.length > 1 && (
            <div className="sb-group" role="group" aria-label="智能体">
              <div className="sb-heading">
                智能体
                {!collapsed && (
                  <button type="button" className="sb-more" aria-expanded={more} onClick={flip}>
                    {more ? '收起' : '其他 ' + (data.agents.length - 1)}
                    <IChevron size={11} dir={more ? 'up' : 'down'} />
                  </button>
                )}
              </div>
              {!more ? (
                [data.agents.find((a) => a.id === m.id)].filter(Boolean).map((a) => (
                  <a
                    key={a.id}
                    href={to(a)}
                    className="sb-row is-active"
                    aria-current="page"
                    title={a.name + ' · ' + a.panel}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey) return
                      e.preventDefault()
                      onCloseDrawer()
                    }}
                  >
                    <span className="sb-ic">
                      <Icon m={a} size={16} />
                    </span>
                    <span className="sb-label">{a.name}</span>
                  </a>
                ))
              ) : (
                <div className="sb-agent-list">
                  {data.agents.map((a) => {
                    const isCur = a.id === m.id
                    return (
                      <a
                        key={a.id}
                        href={to(a)}
                        className={'sb-row' + (isCur ? ' is-active' : '')}
                        aria-current={isCur ? 'page' : undefined}
                        title={a.name + ' · ' + a.panel}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey) return
                          e.preventDefault()
                          if (isCur) onCloseDrawer()
                          else nav(to(a))
                        }}
                      >
                        <span className="sb-ic">
                          <Icon m={a} size={16} />
                        </span>
                        <span className="sb-label">{a.name}</span>
                      </a>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          <div className="sb-group" role="group" aria-label="最近对话">
            <div className="sb-heading">最近对话</div>
            {sessions.map((r) => {
              const active = r.key === currentKey
              const rawLabel = String(r.messages[0]?.content || r.title || r.draft || '').trim()
              const label = rawLabel || '空白会话'
              const itemAria = active ? label + '（当前会话）' : '切换会话：' + label
              return (
                <div className="sb-hist-wrap" key={r.key}>
                  <button
                    className={'sb-row has-trail ' + (active ? 'is-active' : '')}
                    onClick={() => {
                      onSelectSession(r)
                      onCloseDrawer()
                    }}
                    title={label}
                    aria-label={itemAria}
                  >
                    <span className="sb-ic">
                      <IChat size={16} />
                    </span>
                    <span className="sb-label">{label}</span>
                  </button>
                  <button
                    className="sb-del"
                    title={'删除会话：' + label}
                    aria-label={'删除会话：' + label}
                    onClick={() => onDeleteSession(r)}
                  >
                    <ITrash size={13} />
                  </button>
                </div>
              )
            })}
          </div>
        </div>

        <div className="sb-foot">
          <ContextMeter session={sessions.find((r) => r.key === currentKey)} onNewChat={onNewChat} />
          <button
            type="button"
            className={'sb-row has-trail sb-account-btn' + (authUser ? ' is-authed' : '')}
            onClick={() => {
              onCloseDrawer()
              onOpenAuth?.()
            }}
            title={
              authUser
                ? `${authUser.displayName} · 已绑定数命平台 (${authUser.boundApps?.length || 0} 个应用)`
                : '登录并绑定数命平台账号'
            }
            aria-label={authUser ? `${authUser.displayName} 账号与平台绑定` : '登录 · 绑定数命平台'}
          >
            <span className="sb-ic">
              {authUser ? (
                <span className="sb-user-badge">
                  {authUser.displayName.slice(0, 1)}
                  <i />
                </span>
              ) : (
                <IUser size={16} />
              )}
            </span>
            <span className="sb-label">
              {authUser
                ? `${authUser.displayName} · ${authUser.platformBound ? '已绑定数命' : '待绑定'}`
                : '登录 · 绑定数命平台'}
            </span>
            {authUser && (
              <span className="sb-trail sb-bind-count">{authUser.boundApps?.length || 0} 应用</span>
            )}
          </button>
          <button
            className="sb-row"
            onClick={() => {
              onTogglePanel()
              onCloseDrawer()
            }}
            title={(MASCOT_NAMES[m.orderNo] || m.name) + (busy ? '处理中' : '在线 · 点击切换' + m.panel)}
            aria-label={(MASCOT_NAMES[m.orderNo] || m.name) + ' · ' + (busy ? '处理中' : '在线')}
          >
            <span className={'sb-avatar ' + (busy ? 'busy' : '')}>
              <img src={mascotSrc(m)} alt="" />
              <i />
            </span>
            <span className="sb-label">
              {(MASCOT_NAMES[m.orderNo] || m.name) + ' · ' + (busy ? '处理中' : '在线')}
            </span>
          </button>
        </div>
      </aside>
      <div className="sb-scrim" onClick={onCloseDrawer} aria-hidden="true" />
    </>
  )
}
