import { flushSync } from 'react-dom'
import React, { useEffect, useRef, useState } from 'react'
import { KubaiIcon } from './KubaiIcon'

// 平滑插值滚动数字（tabular-nums 防抖动，完整响应 prefers-reduced-motion）
export function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  duration = 420,
  format = true,
  className = '',
}) {
  const num = Number(value)
  const valid = Number.isFinite(num)
  const [shown, setShown] = useState(() => (valid ? num : 0))
  const fromRef = useRef(valid ? num : 0)

  useEffect(() => {
    if (!valid) return
    const startVal = fromRef.current
    if (startVal === num) {
      setShown(num)
      return
    }
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced || duration <= 0) {
      fromRef.current = num
      setShown(num)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      const cur = startVal + (num - startVal) * eased
      fromRef.current = cur
      setShown(cur)
      if (p < 1) raf = requestAnimationFrame(tick)
      else {
        fromRef.current = num
        setShown(num)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [num, valid, duration])

  if (!valid) {
    return (
      <span className={'hub-num ' + className}>
        {prefix}
        {value ?? '—'}
        {suffix}
      </span>
    )
  }

  const formatted = format
    ? new Intl.NumberFormat('zh-CN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(shown)
    : shown.toFixed(decimals)

  return (
    <span className={'hub-num ' + className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  )
}
export function Icon({ m, size = 19 }) {
  return (
    <span className="ic" style={{ '--shop-accent': 'oklch(0.65 0.15 ' + m.oklchHue + ')' }}>
      <KubaiIcon size={size} name={m.kubaiIcon} />
    </span>
  )
}
export function Mark() {
  return (
    <svg className="mark" width="29" height="29" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="3.3" strokeLinecap="round">
        {[0, 1, 2].map((i) => (
          <path key={i} d="M3 13 C11 14 9 3 17 5 S21 14 29 6" transform={'translate(0 ' + i * 7 + ')'} />
        ))}
      </g>
    </svg>
  )
}
export function Arrow({ out = false }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={out ? 'external' : 'arrow'}
    >
      <path d="M2 8h12M9 3l5 5-5 5" />
    </svg>
  )
}
export async function post(url, data, signal) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
    signal,
  })
  const d = await res.json()
  if (!res.ok) throw Error(d.message || '操作未完成')
  return d
}
export function download(name, blob) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 20000)
}
export const order = ['30', '31', '33', '34', '17', '18', '19', '20', '21', '11', '23']
export const to = (m) => (m.orderNo ? '/studio?agent=' + m.orderNo : '/tool?id=' + m.id)
export function goto(path) {
  if (path === location.pathname + location.search) return
  const move = () => {
    history.pushState(null, '', path)
    flushSync(() => window.dispatchEvent(new Event('popstate')))
    scrollTo(0, 0)
  }
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    document.startViewTransition(move)
  else move()
}
export function Link({ m, children, ...props }) {
  return (
    <a
      {...props}
      href={to(m)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        goto(to(m))
      }}
    >
      {children}
    </a>
  )
}
