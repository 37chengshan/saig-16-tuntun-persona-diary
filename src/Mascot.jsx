const BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '')
// 猫猫接待员：两个 <video> 双缓冲，新片段可播放后交叉淡入，避免闪黑。
import { useEffect, useRef, useState } from 'react'

const reduced =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
// Safari 不支持 VP9 透明通道：降级为静帧
const canAlphaWebm =
  typeof document !== 'undefined' &&
  document.createElement('video').canPlayType('video/webm; codecs="vp9"') !== '' &&
  !/^((?!chrome|android).)*safari/i.test(navigator.userAgent)

export function Mascot({
  clip,
  loop,
  onEnded,
  onTap,
  size = 120,
  label = '晴晴',
  still = false,
  decorative = false,
}) {
  const off = reduced || !canAlphaWebm || still
  const refs = [useRef(null), useRef(null)]
  const [front, setFront] = useState(-1)
  const cur = useRef({ clip: null, slot: 0 })
  const endedRef = useRef(onEnded)
  endedRef.current = onEnded

  useEffect(() => {
    if (off) return
    const same = cur.current.clip === clip
    const slot = same ? cur.current.slot : 1 - cur.current.slot
    const v = refs[slot].current
    if (!v) return
    v.loop = loop
    if (same) {
      if (!loop && !reduced) {
        v.currentTime = 0
        v.play().catch(() => {})
      }
      return
    }
    const prev = cur.current
    cur.current = { clip, slot }
    let shown = false
    const go = () => {
      shown = true
      v.play().catch(() => {})
      setFront(slot)
    }
    v.addEventListener('canplay', go, { once: true })
    v.src = `${BASE}/mascot/${clip}.webm`
    v.load()
    return () => {
      v.removeEventListener('canplay', go)
      if (!shown) cur.current = prev // 被打断（含 StrictMode 重放）时回滚，下次重新加载
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip, loop, off])

  const handleEnded = (slot) => () => {
    if (slot === cur.current.slot) endedRef.current?.()
  }

  const Tag = decorative ? 'span' : 'button'
  return (
    <Tag
      className="cat"
      style={{ width: size, height: size }}
      onClick={onTap}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined}
    >
      <img
        src={`${BASE}/mascot/idle.webp`}
        alt=""
        className="cat-media"
        style={{ opacity: off || front < 0 ? 1 : 0 }}
      />
      {!off &&
        [0, 1].map((s) => (
          <video
            key={s}
            ref={refs[s]}
            muted
            playsInline
            preload="auto"
            onEnded={handleEnded(s)}
            className="cat-media"
            style={{ opacity: front === s ? 1 : 0 }}
          />
        ))}
    </Tag>
  )
}

// 状态机：queue 是依次播放一次的片段，base 是循环底座。
export function useMascotMachine() {
  const [m, setM] = useState({ queue: ['peek', 'wave'], base: 'idle' })
  const clip = m.queue[0] ?? m.base
  const loop = m.queue.length === 0
  return {
    clip,
    loop,
    onEnded: () => setM((s) => (s.queue.length ? { ...s, queue: s.queue.slice(1) } : s)),
    once: (...clips) => setM((s) => ({ ...s, queue: clips })),
    setBase: (base, ...intro) => setM((s) => (s.base === base && !intro.length ? s : { base, queue: intro })),
    current: m,
  }
}
