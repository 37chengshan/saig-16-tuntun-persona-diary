// 对话里的思考行：和晴晴一样的 Grok 点阵球 + 计时 + 步骤实时生长；答完收起成「已思考 X 秒」，完整过程在右栏看。
import { memo, useEffect, useRef, useState } from 'react'
import { GrokOrb, LOOKS } from '@orb'
import { IChevron } from './icons'
import './think.css'

const fmt = (ms) => (ms == null ? '' : ms < 1000 ? Math.max(1, Math.round(ms)) + 'ms' : (ms / 1000).toFixed(1) + 's')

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
  const show = live || open
  const box = useRef(null)
  useEffect(() => {
    const b = box.current
    if (b && live) b.scrollTop = b.scrollHeight
  }, [steps, live])
  const running = steps.find((t) => t.status === 'running')
  const done = steps.filter((t) => t.status === 'done').length
  const orbLook = running?.id === 'tool' ? LOOKS.working || LOOKS.saccades : LOOKS.saccades
  const label = live
    ? running
      ? running.title
      : '正在思考'
    : status === 'error'
      ? '没有完成'
      : '已思考 ' + fmt(totalMs) + (done ? ' · ' + done + ' 步' : '')
  return (
    <div className={'think ' + (live ? 'live' : status === 'error' ? 'error' : 'done') + (show ? ' open' : '')}>
      <button type="button" className="think-head" onClick={() => !live && setOpen(!open)} aria-expanded={show}>
        <GrokOrb size={18} look={orbLook} active={live} />
        <span className="think-label" key={label}>
          {label}
        </span>
        {live && t0 ? <LiveTimer t0={t0} /> : null}
        {!live && steps.length > 0 && (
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
              {steps.map((st) => {
                const last = st.logs?.[st.logs.length - 1]
                return (
                  <li key={st.id} className={'think-step is-' + (st.status || 'wait')}>
                    <i className="think-dot" />
                    <div>
                      <b>{st.title}</b>
                      {last?.text && <span>{last.text}</span>}
                    </div>
                    {st.ms != null && st.status !== 'running' && <em>{fmt(st.ms)}</em>}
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
