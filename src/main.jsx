import React, { useState as S, useEffect as E } from 'react'
import { createRoot } from 'react-dom/client'
import { Mark, Icon, Link, Arrow, goto, to, order } from './common'
import { ISearch, IClose } from './icons'
import Studio from './Studio'
import './hub.css'
import Directory from './Portal'
function Picker({ data, close }) {
  const [q, set] = S(''),
    [n, choose] = S(0)
  const found = [...data.agents, ...data.tools].filter((m) =>
    (m.name + ' ' + (m.panel || '') + ' ' + (m.subtitle || '')).toLowerCase().includes(q.trim().toLowerCase()),
  )
  E(() => {
    const d = document.querySelector('#picker')
    d.showModal()
    d.querySelector('input').focus()
  }, [])
  E(() => {
    document.querySelector('#picker .chosen')?.scrollIntoView({ block: 'nearest' })
  }, [n])
  return (
    <dialog
      id="picker"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div>
        <header>
          <ISearch />
          <input
            aria-label="搜索工具"
            placeholder="搜索名称或功能"
            value={q}
            onChange={(e) => {
              set(e.target.value)
              choose(0)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !found.length) return
              if (e.key === 'Enter') {
                goto(to(found[n]))
                close()
              }
              if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
                e.preventDefault()
                choose((n + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length)
              }
            }}
          />
          <button aria-label="关闭搜索" onClick={close}>
            <IClose />
          </button>
        </header>
        <div className="results">
          {found.map((m, i) => (
            <Link className={i === n ? 'chosen' : ''} key={m.id} m={m}>
              <Icon m={m} />
              {m.name}
              <span className="stretch" />
              <Arrow />
            </Link>
          ))}
          {!found.length && <p>没有找到匹配的工具</p>}
        </div>
      </div>
    </dialog>
  )
}
function App() {
  const [data, update] = S(null),
    [error, fail] = S(''),
    [url, route] = S(location.href),
    [picker, show] = S(false)
  E(() => {
    let active = true
    async function load() {
      try {
        const h = await fetch('/api/hub/health').then((r) => r.json())
        const rank = (no) => {
          const i = order.indexOf(no)
          return i === -1 ? 999 : i
        }
        h.agents.sort((a, b) => rank(a.orderNo) - rank(b.orderNo))
        const tools = h.lock
          ? []
          : await fetch('/api/hub/tools')
              .then((r) => r.json())
              .catch(() => [])
        if (active) {
          update({ ...h, tools })
          fail('')
        }
      } catch {
        fail('无法连接本机服务')
      }
    }
    load()
    const interval = setInterval(() => {
      if (!document.hidden && location.pathname !== '/studio') load()
    }, 30000)
    const change = () => {
      route(location.href)
      show(false)
    }
    addEventListener('popstate', change)
    return () => {
      clearInterval(interval)
      active = false
      removeEventListener('popstate', change)
    }
  }, [])
  E(() => {
    function keys(e) {
      if (!data || data.lock || !(e.metaKey || e.ctrlKey)) return
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault()
        show((p) => !p)
      }
      if (e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault()
        goto('/')
      }
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [data])
  if (!data)
    return (
      <main className="center">
        {error ? <button onClick={() => location.reload()}>{error} · 重试</button> : <Mark />}
      </main>
    )
  const { pathname, searchParams: p } = new URL(url),
    id = data.lock || p.get('agent') || '19',
    m = data.agents.find((x) => x.id === id || x.orderNo === id),
    t = data.tools.find((x) => x.id === p.get('id'))
  const search = () => show(true)
  document.title = data.lock || pathname === '/studio' ? m?.name || '工作室' : t?.name || '数命平台'
  return (
    <>
      {picker && <Picker data={data} close={() => show(false)} />}
      {data.lock || pathname === '/studio' ? (
        m ? (
          <Studio key={m.id} {...{ m, data, search }} />
        ) : (
          <a href="/">找不到这个智能体，返回总站</a>
        )
      ) : pathname === '/tool' ? (
        <div className="native">
          <header>
            <a href="/#list">← 返回总站</a>
            <b>{t?.name || '专业工具'}</b>
            <span className="stretch" />
            <a href="/">书架</a>
            {t?.available && (
              <a href={t.url} target="_blank" rel="noreferrer">
                在新窗口打开 ↗
              </a>
            )}
          </header>
          {t?.available ? (
            <iframe title={t.name} src={t.url} allow="fullscreen" />
          ) : (
            <div className="center">
              <p>本地服务未连接</p>
              <button onClick={() => location.reload()}>重新检测</button>
            </div>
          )}
        </div>
      ) : (
        <Directory key={url} {...{ data, search }} />
      )}
    </>
  )
}
createRoot(document.querySelector('#root')).render(<App />)
