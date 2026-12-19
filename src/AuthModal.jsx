import React, { useEffect, useMemo, useState } from 'react'
import { authorizeUrl, BINDABLE_APPS, DEMO_ACCOUNTS, findAppMeta, isDemoModeEnabled } from './auth'
import { ICheck, IClose, ILogout, IUser } from './icons'
import { KubaiIcon } from './KubaiIcon'
import './auth.css'

export function AuthModal({ open, onClose, auth, currentAppId: appKey, contextLabel = '数命平台' }) {
  const currentAppId = findAppMeta(appKey).id
  const showDemo = useMemo(() => isDemoModeEnabled(), [open])
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [campus, setCampus] = useState('')
  const [autoBind, setAutoBind] = useState(true)
  const [appQuery, setAppQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!open) return
    setErr('')
    setNotice('')
    setAppQuery('')
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const user = auth?.user
  const q = appQuery.trim().toLowerCase()
  const appList = q ? BINDABLE_APPS.filter((x) => (x.name + ' ' + x.id).toLowerCase().includes(q)) : BINDABLE_APPS

  async function handleQuickSwitch(acc) {
    setBusy(true)
    setErr('')
    setNotice('')
    try {
      const bindApps = autoBind ? ['hub-platform', currentAppId].filter(Boolean) : []
      await auth.login({ username: acc.username, password: '123456', bindApps })
      setNotice(`已切换为「${acc.displayName}」`)
    } catch (e) {
      setErr(e.message || '切换失败')
    } finally {
      setBusy(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    setNotice('')
    try {
      const bindApps = autoBind ? ['hub-platform', currentAppId].filter(Boolean) : []
      if (mode === 'login') {
        await auth.login({ username, password, bindApps })
        setNotice('已登录')
      } else {
        await auth.register({ username, password, displayName, campus, bindApps })
        setNotice('已注册并登录')
      }
    } catch (ex) {
      setErr(ex.message || '操作失败')
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleBind(appId, bound) {
    setBusy(true)
    setErr('')
    try {
      await auth.bindApp(appId, !bound)
      setNotice(!bound ? '已绑定' : '已解除绑定')
    } catch (ex) {
      setErr(ex.message || '绑定失败')
    } finally {
      setBusy(false)
    }
  }

  const loginPageHref = authorizeUrl(currentAppId, location.href)

  return (
    <div
      className="hub-auth-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={user ? '数命账号与已绑定应用' : '登录数命账号'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="hub-auth-card">
        <header className="hub-auth-head">
          <div className="hub-auth-title">
            <span className="hub-auth-ic">
              <IUser size={16} />
            </span>
            <div>
              <b>{user ? user.displayName : contextLabel}</b>
              <small>{user?.localApp ? '本地账号' : user ? '@' + user.username + ' · 已绑定 ' + user.boundApps.length + ' / ' + BINDABLE_APPS.length : '数命账号'}</small>
            </div>
          </div>
          <button type="button" className="hub-auth-close" aria-label="关闭弹窗" onClick={onClose}>
            <IClose size={15} />
          </button>
        </header>

        {err && (
          <div className="hub-auth-msg is-err" role="alert">
            {err}
          </div>
        )}
        {notice && !err && (
          <div className="hub-auth-msg is-ok" role="status">
            {notice}
          </div>
        )}

        {user ? (
          <div className="hub-auth-body">
            <div className="hub-auth-profile">
              <div className="hub-auth-avatar"><IUser size={19} /></div>
              <div className="hub-auth-meta">
                <div className="hub-auth-name-row">
                  <b>{user.displayName}</b>
                  <span className="hub-auth-pill">{user.role}</span>
                  {user.platformBound && (
                    <span className="hub-auth-pill is-bound">
                      <ICheck size={11} sw={2.4} /> 数命已绑定
                    </span>
                  )}
                </div>
                <small>{user.campus}</small>
              </div>
            </div>

            {showDemo && (
              <div className="hub-auth-sec">
                <span className="hub-auth-sec-label">演示身份切换 (?demo=1)</span>
                <div className="hub-auth-demo-row">
                  {DEMO_ACCOUNTS.map((acc) => {
                    const isCur = user.username === acc.username
                    return (
                      <button
                        key={acc.username}
                        type="button"
                        disabled={busy || isCur}
                        className={'hub-auth-demo-chip' + (isCur ? ' is-current' : '')}
                        onClick={() => handleQuickSwitch(acc)}
                      >
                        <b>{acc.displayName}</b>
                        <small>{isCur ? '当前' : acc.role}</small>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {!user.localApp && (
            <div className="hub-auth-sec">
              <div className="hub-auth-sec-head">
                <span className="hub-auth-sec-label">绑定应用</span>
                <input
                  type="search"
                  className="hub-auth-filter"
                  value={appQuery}
                  onChange={(e) => setAppQuery(e.target.value)}
                  placeholder="筛选产品"
                  aria-label="筛选应用"
                />
              </div>
              <div className="hub-auth-bind-list is-scroll">
                {appList.map((item) => {
                  const bound = user.boundApps.includes(item.id)
                  return (
                    <div key={item.id} className="hub-auth-bind-row">
                      <div className="hub-auth-bind-left">
                        <span className={`hub-auth-app-ic tone-${item.tone || 'neutral'}`}>
                          <KubaiIcon name={item.icon || 'sparkles'} size={14} tone={item.tone || 'neutral'} />
                        </span>
                        <b>{item.name}</b>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        className={'hub-auth-bind-btn' + (bound ? ' is-bound' : '')}
                        onClick={() => handleToggleBind(item.id, bound)}
                      >
                        {bound ? '已绑定' : '绑定'}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
            )}

            <footer className="hub-auth-foot">
              <button
                type="button"
                className="hub-auth-logout"
                disabled={busy}
                onClick={async () => {
                  await auth.logout()
                  setNotice('已退出登录')
                }}
              >
                <ILogout size={14} />
                <span>退出登录</span>
              </button>
              <button type="button" className="hub-auth-primary" onClick={onClose}>
                完成
              </button>
            </footer>
          </div>
        ) : (
          <div className="hub-auth-body">
            <a href={loginPageHref} className="hub-auth-primary is-full hub-auth-link-btn">
              用数命账号登录
            </a>

            <div className="hub-auth-divider">或</div>

            <div className="hub-auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={mode === 'login' ? 'is-active' : ''}
                onClick={() => {
                  setMode('login')
                  setErr('')
                }}
              >
                本地账号登录
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={mode === 'register' ? 'is-active' : ''}
                onClick={() => {
                  setMode('register')
                  setErr('')
                }}
              >
                注册账号
              </button>
            </div>

            {showDemo && (
              <div className="hub-auth-sec">
                <span className="hub-auth-sec-label">演示账号 (?demo=1)</span>
                <div className="hub-auth-demo-row">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      disabled={busy}
                      className={'hub-auth-demo-chip' + (username === acc.username ? ' is-picked' : '')}
                      onClick={() => {
                        setUsername(acc.username)
                        setPassword('123456')
                        handleQuickSwitch(acc)
                      }}
                    >
                      <b>{acc.displayName}</b>
                      <small>{acc.role}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form className="hub-auth-form" onSubmit={handleSubmit}>
              <label className="hub-auth-field">
                <span>账号 / 手机号</span>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="输入账号或手机号"
                  autoComplete="username"
                />
              </label>

              {mode === 'register' && (
                <div className="hub-auth-grid-2">
                  <label className="hub-auth-field">
                    <span>昵称</span>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="显示昵称"
                    />
                  </label>
                  <label className="hub-auth-field">
                    <span>所在地点</span>
                    <input
                      type="text"
                      value={campus}
                      onChange={(e) => setCampus(e.target.value)}
                      placeholder="选填"
                    />
                  </label>
                </div>
              )}

              <label className="hub-auth-field">
                <span>密码</span>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="不少于 6 位"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
              </label>

              <label className="hub-auth-check">
                <input type="checkbox" checked={autoBind} onChange={(e) => setAutoBind(e.target.checked)} />
                <span>同步绑定当前产品</span>
              </label>

              <button type="submit" className="hub-auth-outline is-full" disabled={busy}>
                {busy ? '处理中…' : mode === 'login' ? '登录' : '注册并登录'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
