import { useCallback, useEffect, useState } from 'react'
import { BINDABLE_APPS, product } from './products.mjs'

const TOKEN_KEY = 'hub-auth-token'
const USER_CACHE_KEY = 'hub-auth-user'
const AUTH_EVENT = 'hub-auth-change'

export function isDemoModeEnabled() {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('demo') === '1'
}

export const DEMO_ACCOUNTS = [
  { username: 'xiaoman', displayName: '小满', role: '求助主人', campus: '二号楼' },
  { username: 'xinghe', displayName: '星河', role: '顺路同学', campus: '图书馆' },
  { username: 'qingyou', displayName: '青柚', role: '顺路同学', campus: '东门' },
]

export { BINDABLE_APPS }

export function findAppMeta(rawApp) {
  return product(rawApp) || BINDABLE_APPS[0]
}

export function authorizeUrl(app, redirect) {
  const origin = location.hostname.endsWith('.citygenius.top') ? 'https://hub.citygenius.top' : location.origin
  const url = new URL('/auth/authorize', origin)
  url.searchParams.set('app', app)
  url.searchParams.set('redirect', new URL(redirect, location.origin).href)
  if (isDemoModeEnabled()) url.searchParams.set('demo', '1')
  return url.href
}

export function readAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

function readCachedUser() {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function persistAuth(user, token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else if (token === '') localStorage.removeItem(TOKEN_KEY)
    if (user) localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user))
    else localStorage.removeItem(USER_CACHE_KEY)
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTH_EVENT, { detail: { user: user || null } }))
  }
}

function authHeaders() {
  const headers = { 'Content-Type': 'application/json' }
  const tok = readAuthToken()
  if (tok) headers.Authorization = `Bearer ${tok}`
  return headers
}

export async function authorizeApp({ appId, redirect }) {
  const res = await fetch('/api/auth/authorize', {
    method: 'POST',
    headers: authHeaders(),
    credentials: 'same-origin',
    body: JSON.stringify({ app: appId || 'hub-platform', redirect }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) throw new Error(data.message || '授权跳转失败')
  return data
}

export async function exchangeAuthCodeClient(code, appId = '') {
  const res = await fetch('/auth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ code, app: appId }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) throw new Error(data.message || '授权码校验失败')
  persistAuth(data.user, data.token || '')
  return data
}

// The shell and the workspace may mount together. Consume each single-use code only once.
let exchanging

export function useAuth() {
  const [user, setUser] = useState(() => readCachedUser())
  const [loading, setLoading] = useState(true)

  const refreshMe = useCallback(async () => {
    try {
      if (typeof window !== 'undefined') {
        const u = new URL(window.location.href)
        const code = u.searchParams.get('code')
        if (code && code.startsWith('sc_')) {
          if (exchanging?.code !== code) {
            exchanging = { code, result: exchangeAuthCodeClient(code).finally(() => {
              u.searchParams.delete('code')
              window.history.replaceState(null, '', u.pathname + u.search + u.hash)
              exchanging = null
            }) }
          }
          const exchanged = await exchanging.result
          setUser(exchanged.user)
          return
        }
      }
      const res = await fetch('/api/auth/me', {
        headers: authHeaders(),
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => ({}))
      if (data?.ok && data.authenticated && data.user) {
        setUser(data.user)
        try {
          localStorage.setItem(USER_CACHE_KEY, JSON.stringify(data.user))
        } catch {}
      } else {
        setUser(null)
        try {
          localStorage.removeItem(USER_CACHE_KEY)
          localStorage.removeItem(TOKEN_KEY)
        } catch {}
      }
    } catch {
      // 网络波动时保留本地缓存，避免闪烁
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshMe()
    const onCustom = (e) => {
      setUser(e.detail?.user || null)
    }
    const onStorage = (e) => {
      if (e.key === USER_CACHE_KEY || e.key === TOKEN_KEY) {
        setUser(readCachedUser())
        refreshMe()
      }
    }
    window.addEventListener(AUTH_EVENT, onCustom)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(AUTH_EVENT, onCustom)
      window.removeEventListener('storage', onStorage)
    }
  }, [refreshMe])

  const login = useCallback(async ({ username, password, bindApps = [], localApp }) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username, password, bindApps, localApp }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) throw new Error(data.message || '登录失败')
    persistAuth(data.user, data.token || '')
    setUser(data.user)
    return data.user
  }, [])

  const register = useCallback(async ({ username, password, displayName, campus, bindApps = [], localApp }) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username, password, displayName, campus, bindApps, localApp }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) throw new Error(data.message || '注册失败')
    persistAuth(data.user, data.token || '')
    setUser(data.user)
    return data.user
  }, [])

  const bindApp = useCallback(async (appId, bind = true) => {
    const res = await fetch('/api/auth/bind', {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'same-origin',
      body: JSON.stringify({ appId, bind }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) throw new Error(data.message || '绑定操作失败')
    persistAuth(data.user, null)
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'same-origin',
        body: JSON.stringify({}),
      })
    } catch {}
    persistAuth(null, '')
    setUser(null)
  }, [])

  return { user, loading, login, register, bindApp, logout, refreshMe }
}
