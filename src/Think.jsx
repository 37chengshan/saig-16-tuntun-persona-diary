// 对话里的思考与工具调用折叠块：自然中文动作标签 + 矢量状态图标 + 单行胶囊 + 二级原始参数折叠
import { memo, useEffect, useRef, useState } from 'react'
import { GrokOrb, LOOKS } from '@orb'
import { ICheck, IChevron } from './icons'
import './think.css'

const fmt = (ms) =>
  ms == null ? '' : ms < 1000 ? Math.max(1, Math.round(ms)) + 'ms' : (ms / 1000).toFixed(1) + 's'

const TOOL_ZH_MAP = {
  update_canvas: '正在写入右侧工作台',
  search_knowledge: '正在检索本地知识库',
  parse_card: '正在拆解互助四元组',
  rank_peers: '正在检索校内顺路同学',
  verify_privacy: '正在核验隐私授权红线',
}

function humanizeTitle(raw = '', id = '') {
  const text = String(raw || '').trim()
  if (!text) {
    if (id === 'understand') return '正在理解任务意图'
    if (id === 'verify') return '正在核验隐私授权红线'
    if (id === 'tool') return '正在写入右侧工作台'
    if (id === 'compose') return '正在组织回复内容'
    return '正在处理步骤'
  }
  if (TOOL_ZH_MAP[text]) return TOOL_ZH_MAP[text]
  return text
    .replace(/\bupdate_canvas\b/gi, '写入右侧工作台')
    .replace(/\bsearch_knowledge\b/gi, '检索本地知识库')
    .replace(/^调用工具\s*·\s*/, '正在执行 · ')
    .replace(/^检索知识库\s*·\s*/, '正在检索 · ')
}

function humanizeSummary(raw = '') {
  return String(raw || '')
    .replace(/\bupdate_canvas\b/gi, '右侧工作台')
    .replace(/\bsearch_knowledge\b/gi, '本地知识库')
}

function StepStateIcon({ status }) {
  if (status === 'running') {
    return (
      <span className="think-st-ic is-running" aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="none" className="think-spin">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.8" />
          <path d="M8 2a6 6 0 0 1 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </span>
    )
  }
  if (status === 'error') {
    return <span className="think-st-ic is-error" aria-hidden="true" />
  }
  return (
    <span className="think-st-ic is-done" aria-hidden="true">
      <ICheck size={10} sw={2.6} />
    </span>
  )
}

function LiveTimer({ t0 }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 100)
    return () => clearInterval(id)
  }, [])
  return <span className="think-time">{((Date.now() - t0) / 1000).toFixed(1)}s</span>
}

export const Think = memo(function Think({ steps = [], status = 'done', t0, totalMs, onMore, onRetry }) {
  const live = status === 'running'
  const [open, setOpen] = useState(false)
  const [openRawId, setOpenRawId] = useState(null)
  const show = live || open
  const box = useRef(null)

  useEffect(() => {
    const b = box.current
    if (b && live) b.scrollTop = b.scrollHeight
  }, [steps, live])

  const visibleSteps = steps.filter((st) => st.status !== 'pending')
  const running = visibleSteps.find((t) => t.status === 'running')
  const doneCount = visibleSteps.filter((t) => t.status === 'done').length
  const orbLook = running?.id === 'tool' ? LOOKS.working || LOOKS.saccades : LOOKS.saccades
  const label = live
    ? running
      ? humanizeTitle(running.title, running.id)
      : '正在思考处理'
    : status === 'error'
      ? '执行未完成'
      : `已完成 ${doneCount || visibleSteps.length || 1} 步调用 · ${fmt(totalMs || 0)}`

  return (
    <div className={'think ' + (live ? 'live' : status === 'error' ? 'error' : 'done') + (show ? ' open' : '')}>
      <button
        type="button"
        className="think-head"
        onClick={() => !live && setOpen(!open)}
        aria-expanded={show}
      >
        {live ? (
          <GrokOrb size={16} look={orbLook} active />
        ) : (
          <StepStateIcon status={status === 'error' ? 'error' : 'done'} />
        )}
        <span className="think-label" key={label}>
          {label}
        </span>
        {live && t0 ? <LiveTimer t0={t0} /> : null}
        {!live && visibleSteps.length > 0 && (
          <span className="think-chev">
            <IChevron size={12} dir="right" />
          </span>
        )}
      </button>

      {onRetry && (
        <button type="button" className="think-retry" onClick={onRetry}>
          重试
        </button>
      )}

      <div className="think-body">
        <div className="think-clip">
          <div className={'think-scroll' + (live ? ' is-live' : '')} ref={box}>
            <ol>
              {visibleSteps.map((st) => {
                const last = st.logs?.[st.logs.length - 1]
                const rawPayload = st.rawArgs || (st.knowledge?.length ? st.knowledge.map((k) => k.label) : null)
                const rawExpanded = openRawId === st.id
                return (
                  <li key={st.id} className={'think-step is-' + (st.status || 'done')}>
                    <span className="think-step-badge">
                      <StepStateIcon status={st.status || 'done'} />
                    </span>
                    <div className="think-step-main">
                      <div className="think-step-top">
                        <b>{st.status === 'running' ? humanizeTitle(st.title, st.id) : humanizeTitle(st.title, st.id).replace(/^正在/, '')}</b>
                        {st.ms != null && st.status !== 'running' && <em>{fmt(st.ms)}</em>}
                      </div>
                      {last?.text && <span className="think-step-desc">{humanizeSummary(last.text)}</span>}
                      {rawPayload && !live && (
                        <div className="think-raw-wrap">
                          <button
                            type="button"
                            className="think-raw-toggle"
                            aria-expanded={rawExpanded}
                            onClick={() => setOpenRawId(rawExpanded ? null : st.id)}
                          >
                            <span>{rawExpanded ? '收起原始参数' : '查看原始参数'}</span>
                            <IChevron size={10} dir={rawExpanded ? 'up' : 'down'} />
                          </button>
                          {rawExpanded && (
                            <pre className="think-raw-pre">
                              {typeof rawPayload === 'string'
                                ? rawPayload
                                : JSON.stringify(rawPayload, null, 2)}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>
          {!live && onMore && (
            <button type="button" className="trace-more" onClick={onMore}>
              在右栏看完整过程
              <IChevron size={11} dir="right" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
})

export const ThinkBlock = Think
export default Think
