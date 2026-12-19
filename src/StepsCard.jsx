import React, { useEffect, useState } from 'react'
import { IBook, ICheck, IChevron, IClose } from './icons'
import './steps.css'

const fmtSec = (ms) => (ms == null ? '' : ms < 100 ? Math.max(1, Math.round(ms)) + 'ms' : (ms / 1000).toFixed(1) + 's')

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// 纯 React 安全切分高亮匹配词（零 innerHTML）
function HighlightSnippet({ text, terms }) {
  if (!text) return null
  const cleanTerms = Array.from(new Set((terms || []).map((t) => String(t).trim()).filter(Boolean))).sort(
    (a, b) => b.length - a.length,
  )
  if (!cleanTerms.length) return <>{text}</>
  const re = new RegExp('(' + cleanTerms.map(escapeRegExp).join('|') + ')', 'gi')
  const parts = String(text).split(re)
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="kb-hl">
            {part}
          </mark>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        ),
      )}
    </>
  )
}

function KnowledgeChips({ items }) {
  const [openId, setOpenId] = useState(null)
  if (!items?.length) return null
  return (
    <div className="kb-box" role="region" aria-label="知识库命中引文">
      <div className="kb-head">
        <span className="kb-head-ic">
          <IBook size={12} sw={1.9} />
        </span>
        <b>本地知识检索命中</b>
        <em className="hub-num">{items.length} 条</em>
      </div>
      <div className="kb-chips">
        {items.map((item, idx) => {
          const key = item.id || String(idx)
          const expanded = openId === key
          return (
            <div key={key} className={'kb-item' + (expanded ? ' is-open' : '')}>
              <button
                type="button"
                className="kb-chip"
                aria-expanded={expanded}
                onClick={() => setOpenId(expanded ? null : key)}
              >
                <span className="kb-chip-title">{item.label}</span>
                {item.matchedTerms?.length > 0 && (
                  <span className="kb-chip-hits hub-num">{item.matchedTerms.length} 词</span>
                )}
                <span className="kb-chip-chev">
                  <IChevron size={11} dir="right" />
                </span>
              </button>
              <div className="kb-drawer" aria-hidden={!expanded || undefined}>
                <div className="kb-drawer-in">
                  <div className="kb-meta">
                    <span className="kb-src">{item.source}</span>
                    {item.id && <code className="kb-id">{item.id}</code>}
                  </div>
                  {item.snippet ? (
                    <p className="kb-snippet">
                      <HighlightSnippet text={item.snippet} terms={item.matchedTerms} />
                    </p>
                  ) : (
                    <p className="kb-snippet kb-snippet-empty">已作为本次回答的核验依据载入。</p>
                  )}
                  {item.matchedTerms?.length > 0 && (
                    <div className="kb-terms">
                      {item.matchedTerms.slice(0, 8).map((term) => (
                        <span key={term} className="kb-term">
                          {term}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function NodeIcon({ status }) {
  if (status === 'done') {
    return (
      <span className="steps-glyph" key="done">
        <ICheck size={12} sw={2.4} />
      </span>
    )
  }
  if (status === 'error') {
    return (
      <span className="steps-glyph" key="err">
        <IClose size={12} sw={2.3} />
      </span>
    )
  }
  if (status === 'running') {
    return (
      <svg className="steps-arc" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10.5" stroke="var(--steps-ring, #e4e4e7)" strokeWidth="2" />
        <path d="M12 1.5A10.5 10.5 0 0 1 22.5 12" stroke="var(--accent, #18181b)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    )
  }
  return null
}

function LogIcon({ tone }) {
  if (tone === 'ok') return <ICheck size={12} sw={2.4} />
  if (tone === 'err') return <IClose size={12} sw={2.3} />
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <circle cx="6" cy="6" r="2.2" fill="currentColor" opacity="0.6" />
    </svg>
  )
}

export function StepsCard({ steps, status, totalMs, defaultCollapsed = false, onStop, onRetry }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const [picked, setPicked] = useState(null)
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    if (status !== 'running') return
    setCollapsed(false)
    setPicked(null)
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [status])

  if (!steps?.length) return null

  const activeIdx = Math.max(
    0,
    steps.findIndex((s) => s.status === 'running' || s.status === 'error'),
  )
  const lastDoneIdx = steps.reduce((acc, s, i) => (s.status === 'done' ? i : acc), 0)
  const focusIdx =
    picked != null && steps[picked]
      ? picked
      : status === 'done'
        ? lastDoneIdx
        : activeIdx
  const focus = steps[focusIdx]
  const doneCount = steps.filter((s) => s.status === 'done').length
  const stepNum = Math.min(steps.length, Math.max(1, activeIdx + 1))
  const seenKb = new Set()
  const allKnowledge = steps
    .flatMap((s) => (Array.isArray(s.knowledge) ? s.knowledge : []))
    .filter((item) => {
      const key = item?.id || item?.label
      if (!key || seenKb.has(key)) return false
      seenKb.add(key)
      return true
    })

  const liveMs =
    focus.ms != null
      ? focus.ms
      : focus.status === 'running' && focus.startedAt
        ? Math.max(0, now - focus.startedAt)
        : null

  if (collapsed && status !== 'running') {
    return (
      <button
        type="button"
        className={'steps-compact ' + (status === 'error' ? 'is-error' : '')}
        onClick={() => setCollapsed(false)}
      >
        <span className="steps-compact-ic">
          {status === 'error' ? <IClose size={10} sw={2.5} /> : <ICheck size={10} sw={2.5} />}
        </span>
        <span>
          {status === 'error' ? '未完成' : '已完成'} · {fmtSec(totalMs || 0)} · {doneCount}/{steps.length} 步
        </span>
        <IChevron size={12} dir="down" />
      </button>
    )
  }

  return (
    <div className="steps-shell" role="region" aria-label="执行步骤">
      <div className="steps-bar">
        <button
          type="button"
          className="steps-bar-btn"
          onClick={() => status !== 'running' && setCollapsed(true)}
          disabled={status === 'running'}
        >
          <span>执行过程</span>
          <span className="steps-bar-sub">{steps.length} 步</span>
          {status !== 'running' && <IChevron size={12} dir="up" />}
        </button>
        <span className={'steps-pill is-' + status}>
          <i className="steps-pill-dot" />
          <span key={status + '-' + stepNum} className="steps-pill-num">
            {status === 'running'
              ? `第 ${stepNum}/${steps.length} 步`
              : status === 'done'
                ? `已完成 · ${fmtSec(totalMs || 0)}`
                : '未完成'}
          </span>
        </span>
      </div>

      <div className="steps-track-card">
        <div className="steps-track">
          {steps.map((st, i) => (
            <React.Fragment key={st.id}>
              <button
                type="button"
                className={
                  'steps-node-wrap is-' +
                  st.status +
                  (i === focusIdx && status !== 'running' ? ' is-selected' : '')
                }
                onClick={() => status !== 'running' && setPicked(i)}
                aria-label={st.label}
              >
                <span className="steps-circle">
                  <NodeIcon status={st.status} />
                </span>
                <span className="steps-node-label">{st.label}</span>
                <span className="steps-node-ms">{fmtSec(st.ms)}</span>
              </button>
              {i < steps.length - 1 && (
                <span
                  className={'steps-conn ' + (st.status === 'done' ? 'is-filled' : '')}
                  aria-hidden="true"
                >
                  <i />
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="steps-detail-card">
        <div className="steps-detail-inner" key={focus.id + '-' + focus.status}>
          <div className="steps-detail-head">
            <b>{focus.title || focus.label}</b>
            <span>{fmtSec(liveMs)}</span>
          </div>
          {focus.logs?.length ? (
            <ul className="steps-logs">
              {focus.logs.slice(-4).map((l, idx) => (
                <li key={idx + '-' + l.text} className={'steps-log-row ' + (l.tone ? 'is-' + l.tone : '')}>
                  <span className="steps-log-ic">
                    <LogIcon tone={l.tone} />
                  </span>
                  <span>{l.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="steps-skel" aria-hidden="true" />
          )}
        </div>
      </div>

      {allKnowledge.length > 0 && <KnowledgeChips items={allKnowledge} />}

      {(status === 'running' && onStop) || (status === 'error' && onRetry) ? (
        <div className="steps-foot">
          <small>{status === 'error' ? '已完成步骤已保留，可原地重试' : '正在按步骤执行，可随时中止'}</small>
          {status === 'running' && onStop && (
            <button type="button" className="steps-cta" onClick={onStop}>
              中止
            </button>
          )}
          {status === 'error' && onRetry && (
            <button type="button" className="steps-cta" onClick={onRetry}>
              重试当前步
            </button>
          )}
        </div>
      ) : null}
    </div>
  )
}
