// 拖拽调宽：竖向分隔条。edge="right" 表示分隔条在元素右边（往右拖变宽），"left" 反之。
// 拖到 collapseAt 以下触发 onCollapse（收起），双击 onToggle；键盘 ←/→ 每次 16px。
// 拖拽用 window 级 pointermove/pointerup（不依赖指针停留在 12px 分隔条上）；
// 窗口失焦、页面隐藏、指针取消、组件卸载都会清掉 is-resizing，避免光标/布局卡在“拖动中”。
import { useEffect, useRef } from 'react'

export function Resizer({
  edge = 'right',
  width,
  min,
  max,
  collapseAt,
  onWidth,
  onCollapse,
  onExpand,
  collapsed,
  onToggle,
  label,
}) {
  const drag = useRef(null)
  const clamp = (w) => Math.max(min, Math.min(max, w))

  const move = (e) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    const w = d.w0 + (e.clientX - d.x0) * (edge === 'right' ? 1 : -1)
    if (collapseAt && w < collapseAt) {
      if (!d.collapsed) {
        d.collapsed = true
        onCollapse?.()
      }
      return
    }
    if (d.collapsed) {
      d.collapsed = false
      onExpand?.()
    }
    onWidth(clamp(w))
  }
  const stop = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    try {
      d.target?.releasePointerCapture?.(d.pointerId)
    } catch {}
    document.documentElement.classList.remove('is-resizing')
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', stop)
    removeEventListener('pointercancel', stop)
  }
  const down = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {}
    drag.current = {
      pointerId: e.pointerId,
      target: e.currentTarget,
      x0: e.clientX,
      w0: collapsed ? collapseAt || min : width,
      collapsed,
    }
    document.documentElement.classList.add('is-resizing')
    addEventListener('pointermove', move)
    addEventListener('pointerup', stop)
    addEventListener('pointercancel', stop)
  }
  const key = (e) => {
    const s = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!s) return
    e.preventDefault()
    onWidth(clamp(width + s * 16 * (edge === 'right' ? 1 : -1)))
  }

  // 窗口失焦 / 页面隐藏 / 组件卸载时兜底清理，防止拖拽状态永久残留。
  useEffect(() => {
    const reset = () => stop()
    window.addEventListener('blur', reset)
    document.addEventListener('visibilitychange', reset)
    return () => {
      window.removeEventListener('blur', reset)
      document.removeEventListener('visibilitychange', reset)
      stop()
    }
  }, [])

  return (
    <div
      className={`resizer resizer-${edge}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={Math.round(width)}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={down}
      onDoubleClick={onToggle}
      onKeyDown={key}
      title={`拖动调整宽度 · 双击${collapsed ? '展开' : '收起'}`}
    >
      <i />
    </div>
  )
}
