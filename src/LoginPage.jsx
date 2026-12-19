import React, { useMemo, useState } from 'react'
import { authorizeApp, authorizeUrl, DEMO_ACCOUNTS, findAppMeta, isDemoModeEnabled } from './auth'
import { useTheme } from './theme'
import { KubaiIcon } from './KubaiIcon'
import { IMoon, ISun } from './icons'
import './login.css'

const TONE_VARS = {
  amber: {
    '--login-accent': '#D97706',
    '--login-accent-hover': '#B45309',
    '--login-accent-soft': '#FFFBEB',
    '--login-accent-border': '#FDE68A',
  },
  emerald: {
    '--login-accent': '#0F766E',
    '--login-accent-hover': '#115E59',
    '--login-accent-soft': '#ECFDF5',
    '--login-accent-border': '#A7F3D0',
  },
  coral: {
    '--login-accent': '#EA580C',
    '--login-accent-hover': '#C2410C',
    '--login-accent-soft': '#FFF7ED',
    '--login-accent-border': '#FED7AA',
  },
  sky: {
    '--login-accent': '#0284C7',
    '--login-accent-hover': '#0369A1',
    '--login-accent-soft': '#F0F9FF',
    '--login-accent-border': '#BAE6FD',
  },
  violet: {
    '--login-accent': '#4F46E5',
    '--login-accent-hover': '#4338CA',
    '--login-accent-soft': '#EEF2FF',
    '--login-accent-border': '#C7D2FE',
  },
  rose: {
    '--login-accent': '#E11D48',
    '--login-accent-hover': '#BE123C',
    '--login-accent-soft': '#FFF1F2',
    '--login-accent-border': '#FECDD3',
  },
}

export function LoginPage({ auth }) {
  const [theme, toggleTheme] = useTheme()
  const params = useMemo(
    () => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()),
    [],
  )
  const appKey = params.get('app') || location.hostname.split('.')[0]
  const appMeta = findAppMeta(appKey)
  const central = location.pathname === '/auth/authorize' || appMeta.id === 'hub-platform'
  const localApp = central ? undefined : appMeta.id
  const redirect = params.get('redirect') || ''
  const showDemo = useMemo(() => isDemoModeEnabled(), [])

  const [mode, setMode] = useState('login')
  const [forceForm, setForceForm] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const backTarget = appMeta.route

  async function completeRedirect() {
    if (redirect) {
      const issued = await authorizeApp({ appId: appMeta.id, redirect })
      window.location.href = issued.redirectUrl
      return
    }
    window.location.assign(backTarget)
  }

  async function handleContinue() {
    setBusy(true)
    setErr('')
    try {
      await completeRedirect()
    } catch (e) {
      setErr(e.message || '授权失败，请重试')
      setBusy(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const bindApps = ['hub-platform', appMeta.id].filter(Boolean)
      const fields = { username, password, bindApps, localApp }
      if (mode === 'login') {
        await auth.login(fields)
      } else {
        await auth.register({ ...fields, displayName })
      }
      await completeRedirect()
    } catch (ex) {
      setErr(ex.message || '登录失败')
      setBusy(false)
    }
  }

  async function handleDemoLogin(acc) {
    setBusy(true)
    setErr('')
    try {
      await auth.login({
        username: acc.username,
        password: '123456',
        bindApps: ['hub-platform', appMeta.id].filter(Boolean),
      })
      await completeRedirect()
    } catch (ex) {
      setErr(ex.message || '登录失败')
      setBusy(false)
    }
  }

  const brandTitle = appMeta.name.replace(/^#[\d/#-]+\s*/, '')
  const showContinue = auth.user && !forceForm && (!auth.user.localApp || auth.user.localApp === localApp)
  const accentStyle = TONE_VARS[appMeta.tone] || TONE_VARS.violet

  return (
    <div className="hub-login-shell" style={accentStyle}>
      <div className="hub-login-media">
        <img src={appMeta.photo} alt={brandTitle} fetchPriority="high" />
      </div>

      <main className="hub-login-pane">
        <div className="hub-login-top">
          <a href={backTarget} className="hub-login-ghost">
            返回{brandTitle}
          </a>
          <button
            type="button"
            className="hub-login-icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? '切换浅色' : '切换深色'}
          >
            {theme === 'dark' ? <ISun size={15} /> : <IMoon size={15} />}
          </button>
        </div>

        <div className="hub-login-box">
          <div className="hub-login-brand">
            <div className="hub-login-logo" aria-hidden="true">
              <KubaiIcon name={appMeta.icon || 'sparkles'} size={20} tone={appMeta.tone || 'indigo'} />
            </div>
            <h1>{brandTitle}</h1>
          </div>

          {err && (
            <div className="hub-login-err" role="alert">
              {err}
            </div>
          )}

          {auth.loading ? <div role="status">正在检查登录状态…</div> : showContinue ? (
            <div className="hub-login-continue">
              <button
                type="button"
                className="hub-login-sso"
                disabled={busy}
                onClick={handleContinue}
              >
                {busy ? '正在进入…' : `以 ${auth.user.displayName} 继续`}
              </button>

              <button type="button" className="hub-login-text-btn" disabled={busy}
                onClick={() => { setErr(''); setForceForm(true) }}>
                切换账号
              </button>
            </div>
          ) : (
            <>
              {!central && (
                <>
                  <a className="hub-login-sso" href={authorizeUrl(appMeta.id, redirect || backTarget)}>
                    <KubaiIcon name="sparkles" size={16} tone={appMeta.tone} />
                    用数命账号登录
                  </a>
                  <div className="hub-login-divider">或</div>
                </>
              )}

              {showDemo && (
                <div className="hub-login-demo-row">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      className="hub-login-demo-chip"
                      disabled={busy}
                      onClick={() => handleDemoLogin(acc)}
                    >
                      <b>{acc.displayName}</b>
                      <small>{acc.role}</small>
                    </button>
                  ))}
                </div>
              )}

              <form className="hub-login-form" method="post" onSubmit={handleSubmit}>
                <label className="hub-login-field" htmlFor="hub-login-username">
                  <span>账号 / 手机号</span>
                  <input
                    id="hub-login-username"
                    name="username"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="输入账号或手机号"
                    autoComplete="username"
                  />
                </label>

                {mode === 'register' && (
                  <label className="hub-login-field" htmlFor="hub-login-name">
                    <span>昵称</span>
                    <input
                      id="hub-login-name"
                      name="nickname"
                      autoComplete="nickname"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="显示昵称"
                    />
                  </label>
                )}

                <label className="hub-login-field" htmlFor="hub-login-password">
                  <span>密码</span>
                  <input
                    id="hub-login-password"
                    name="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="输入密码"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  />
                </label>

                <button type="submit" className={central ? 'hub-login-sso' : 'hub-login-outline is-full'} disabled={busy}>
                  {busy ? '处理中…' : mode === 'register' ? '注册并登录' : central ? '登录数命账号' : '本地账号登录'}
                </button>
              </form>

              <div className="hub-login-foot">
                <span>{mode === 'login' ? '还没有账号？' : '已有账号？'}</span>
                <button
                  type="button"
                  className="hub-login-text-btn"
                  onClick={() => {
                    setMode((m) => (m === 'login' ? 'register' : 'login'))
                    setErr('')
                  }}
                >
                  {mode === 'login' ? '注册账号' : '返回登录'}
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
