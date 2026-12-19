import { useEffect, useState } from 'react'

const KEY = 'hub-theme'

export function readTheme() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {}
  return 'light'
}

export function applyTheme(mode) {
  const next = mode === 'dark' ? 'dark' : 'light'
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = next
    document.documentElement.style.colorScheme = next
  }
  return next
}

export function initTheme() {
  return applyTheme(readTheme())
}

export function setThemeMode(mode) {
  const next = applyTheme(mode)
  try {
    localStorage.setItem(KEY, next)
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('hub-theme-change', { detail: next }))
  }
  return next
}

export function useTheme() {
  const [theme, setTheme] = useState(() => initTheme())

  useEffect(() => {
    const sync = () => setTheme(applyTheme(readTheme()))
    const onCustom = (e) => setTheme(applyTheme(e.detail))
    const onStorage = (e) => {
      if (e.key === KEY) sync()
    }
    window.addEventListener('hub-theme-change', onCustom)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('hub-theme-change', onCustom)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const toggle = () => setThemeMode(theme === 'dark' ? 'light' : 'dark')
  return [theme, toggle]
}
