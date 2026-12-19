import React, { lazy, Suspense, useState, useRef, useLayoutEffect } from 'react'
import { Mark, Link, Icon, Arrow, goto } from './common'
import { ISearch } from './icons'
import Penguin from './Penguin'
import ObjectIcon from './ObjectIcon'
import './portal.css'
const Machine = lazy(() => import('./Machine'))
const related = { police: 'screen', store: 'order', design: 'audit' }
function Carousel({ items, paused }) {
  const container = useRef(),
    freeze = useRef(paused),
    hover = useRef(null)
  freeze.current = paused
  useLayoutEffect(() => {
    const el = container.current,
      rails = [...el.children].map((row) => [...row.children])
    const pref = matchMedia('(prefers-reduced-motion:reduce)')
    let frame,
      prior = 0,
      travel = 0.13,
      visible = true,
      w = 0,
      pitch = 0
    const observer = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible && !frame) frame = requestAnimationFrame(update)
    })
    observer.observe(el)
    const size = new ResizeObserver(() => {
      w = el.clientWidth
      pitch = parseFloat(getComputedStyle(el).getPropertyValue('--pitch'))
    })
    size.observe(el)
    function update(now) {
      frame = 0
      if (!visible) return
      if (!w) {
        w = el.clientWidth
        pitch = parseFloat(getComputedStyle(el).getPropertyValue('--pitch'))
      }
      if (!freeze.current && !pref.matches && !hover.current)
        travel = (travel + Math.min(now - prior, 50) / 7500) % items.length
      prior = now
      const half = w * 0.5,
        radius = Math.max(w * 1.32, 740)
      rails.forEach((nodes, row) => {
        const N = items.length
        nodes.forEach((node, i) => {
          // Both lanes share a clock and a permanent half-slot offset. Project a cylinder onto the viewport.
          const slot = ((i + row * 0.5 - travel + N * 2 + N / 2) % N) - N / 2
          const distance = slot * pitch
          const angle = distance / radius
          const fade = Math.min(
            1,
            Math.max(
              0,
              (Math.min((N * pitch) / 2, half + pitch * 0.85) - Math.abs(distance)) / (pitch * 0.52),
            ),
          )
          if (!fade) {
            node.style.visibility = 'hidden'
            return
          }
          node.style.visibility = 'visible'
          const x = radius * Math.sin(angle),
            depth = radius * (1 - Math.cos(angle))
          const y = -depth * (w < 650 ? 0.46 : 0.235)
          const tilt = -angle * (w < 650 ? 10 : 13)
          node.style.zIndex = hover.current === node ? '100' : String(60 - Math.round(depth / 10))
          node.style.transform =
            'translate3d(' +
            x +
            'px,' +
            y +
            'px,' +
            -depth * 0.48 +
            'px) rotateZ(' +
            tilt +
            'deg) rotateY(' +
            angle +
            'rad)'
          node.style.opacity = String(fade)
        })
      })
      frame = requestAnimationFrame(update)
    }
    frame = requestAnimationFrame(update)
    return () => {
      cancelAnimationFrame(frame)
      size.disconnect()
      observer.disconnect()
    }
  }, [items.length])
  return (
    <div className="flow" ref={container}>
      {[0, 1].map((row) => (
        <div className="strip" key={row}>
          {items.map((_, i) => {
            const m = items[(i + 3 * row) % items.length]
            return (
              <div
                key={m.id}
                className="slot"
                style={{ '--h': m.oklchHue }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') hover.current = e.currentTarget
                }}
                onPointerLeave={() => (hover.current = null)}
              >
                <Link className="tile" m={m} tabIndex={-1}>
                  <ObjectIcon n={m.orderNo} />
                  <span>
                    <b>{m.name}</b>
                    <small>{m.panel}</small>
                  </span>
                  <Arrow />
                </Link>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
function Stage({ items }) {
  const [paused, pause] = useState(false),
    stage = useRef()
  const move = (e) => {
    if (e.pointerType === 'touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = stage.current.getBoundingClientRect()
    stage.current.style.setProperty('--x', (2 * (e.clientX - box.left)) / box.width - 1)
    stage.current.style.setProperty('--y', (2 * (e.clientY - box.top)) / box.height - 1)
  }
  return (
    <div className="stage" ref={stage} onPointerMove={move}>
      <div className="hero">
        <Suspense fallback={null}>
          <Machine stage={stage} />
        </Suspense>
        <h1>
          <Penguin />
          智能体
        </h1>
      </div>
      <Carousel items={items} paused={paused} />
      <div className="controls">
        <button aria-label={paused ? '继续滚动' : '暂停滚动'} onClick={() => pause(!paused)}>
          <svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="2.4" fill="none">
            <path d={paused ? 'M5 3L12 8L5 13Z' : 'M5 3V13M11 3V13'} />
          </svg>
        </button>
      </div>
    </div>
  )
}
export default function Directory({ data, search }) {
  const tools = new URLSearchParams(location.search).get('tab') === 'tools'
  const items = tools
    ? data.tools.filter((t) => !['screen', 'order', 'audit', 'street', 'house'].includes(t.id))
    : data.agents
  return (
    <div className="portal">
      <header className="mast">
        <div>
          <a href="/" className="brand">
            <Mark />
            数命平台
          </a>
          <nav aria-label="切换目录">
            {['智能体', '专业工具'].map((v, i) => (
              <a
                key={v}
                aria-current={!!i === tools ? 'page' : undefined}
                href={i ? '/?tab=tools' : '/'}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey) {
                    e.preventDefault()
                    goto(e.currentTarget.getAttribute('href'))
                    scrollTo(0, 0)
                  }
                }}
              >
                <span>{v}</span>
              </a>
            ))}
          </nav>
          <button className="find" aria-label="快速跳转" onClick={search}>
            <ISearch size={16} />
            <span>快速跳转</span>
            <kbd>⌘ K</kbd>
          </button>
        </div>
      </header>
      <main>
        {!tools && <Stage items={items} />}
        <section className={'catalog' + (tools ? ' tools' : '')}>
          <h2>
            {tools ? '专业工具' : '全部智能体'}
            <sup>{String(items.length).padStart(2, '0')}</sup>
          </h2>
          {items.map((m) => {
            const alt = data.tools.find((t) => t.id === related[m.id])
            return (
              <div className="entry" style={{ '--h': m.oklchHue }} key={m.id}>
                <Link m={m}>
                  <Icon m={m} size={22} />
                  <b>{m.name}</b>
                  <small>{m.subtitle}</small>
                  <span>{m.available === false ? '未连接' : m.panel}</span>
                  <Arrow />
                </Link>
                {alt && (
                  <Link m={alt} className="sub">
                    {alt.name}
                    <Arrow out />
                  </Link>
                )}
              </div>
            )
          })}
          <footer>
            <Mark />
            数命平台
            <span className="stretch" />
            <button onClick={() => scrollTo({ top: 0, behavior: 'smooth' })}>回到顶部 ↑</button>
          </footer>
        </section>
      </main>
    </div>
  )
}
