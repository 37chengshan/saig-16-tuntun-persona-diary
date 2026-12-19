// SPDX-License-Identifier: MIT
import React, { useEffect, useRef } from 'react'
export const LOOKS = {
  saccades: { state: 'thinking' },
  sonar: { state: 'pulse' },
  rubik: { state: 'cube' },
  working: { state: 'working' },
  connecting: { state: 'connecting' },
}
const dots = Array.from({ length: 116 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 116,
    r = Math.sqrt(1 - y * y),
    a = i * Math.PI * (3 - Math.sqrt(5))
  return [r * Math.cos(a), y, r * Math.sin(a)]
})
export function GrokOrb({ size = 48, look, style, active = false }) {
  const canvas = useRef()
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const g = el.getContext('2d'),
      motion = matchMedia('(prefers-reduced-motion: reduce)'),
      dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2))
    el.width = Math.round(size * dpr)
    el.height = Math.round(size * dpr)
    let ref = 0
    function draw(ms) {
      const state = look?.state,
        speed = state === 'working' ? 2.4 : state === 'connecting' ? 1.7 : state ? 2 : 1,
        t = ms * 0.001 * speed,
        c = Math.cos(t),
        s = Math.sin(t)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, size, size)
      g.fillStyle = getComputedStyle(el).color
      for (const [a, b, z] of dots) {
        const x = a * c - z * s,
          d = z * c + a * s
        const r =
          state === 'cube'
            ? (1 / Math.max(Math.abs(a), Math.abs(b), Math.abs(z))) * 0.72
            : state === 'pulse'
              ? 0.85 + 0.15 * Math.sin(t * 3 + b * 4)
              : state === 'working'
                ? 0.92 + 0.1 * Math.cos(t * 2.4 + x * 4.2 + b * 2.2)
                : state === 'connecting'
                  ? 0.84 + 0.14 * Math.sin(t * 2.2 + Math.abs(b) * 3.6)
                  : 1
        const y =
          state === 'thinking'
            ? b * 0.76 + 0.14 * Math.sin(t + 3 * x)
            : state === 'working'
              ? b * 0.88 + 0.08 * Math.sin(t * 2.6 - x * 2.5)
              : state === 'connecting'
                ? b * 0.42 + Math.sign(b) * (0.32 + 0.06 * Math.sin(t * 2))
                : b
        g.globalAlpha = Math.max(0.18, Math.min(1, 0.54 + 0.44 * d))
        g.beginPath()
        g.arc(
          size * (0.5 + 0.418 * x * r),
          size * (0.5 + 0.418 * y * r),
          Math.max(0.6, size * 0.022) * (1 + 0.32 * d),
          0,
          Math.PI * 2,
        )
        g.fill()
      }
      if (active && !motion.matches) ref = requestAnimationFrame(draw)
    }
    draw(0)
    const onMotionChange = () => {
      cancelAnimationFrame(ref)
      draw(0)
    }
    motion.addEventListener?.('change', onMotionChange)
    return () => {
      cancelAnimationFrame(ref)
      motion.removeEventListener?.('change', onMotionChange)
    }
  }, [size, look, active])
  return (
    <canvas
      ref={canvas}
      width={size * 2}
      height={size * 2}
      style={{ width: size, height: size, color: 'var(--accent)', ...style }}
      aria-hidden="true"
    />
  )
}
