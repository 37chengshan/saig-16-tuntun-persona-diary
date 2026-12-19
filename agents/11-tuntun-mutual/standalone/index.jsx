import React, { useState, useEffect, useCallback } from 'react'
import { KubaiIcon } from '../../../src/KubaiIcon'
import {
  STORAGE_KEYS,
  ORDER_SUITE_META,
  readSharedAuthUser,
  loadStandaloneSuiteState,
  saveStandaloneSuiteState,
  loadMemoryOSState,
  saveMemoryOSState,
} from './memoryStore.mjs'
import { Demo12Privacy } from './Demo12Privacy.jsx'
import { Demo13Ledger } from './Demo13Ledger.jsx'
import { Demo14TrustGraph } from './Demo14TrustGraph.jsx'
import { Demo15RouteMatch } from './Demo15RouteMatch.jsx'
import { Demo16MemoryOS } from './Demo16MemoryOS.jsx'
import {useTrace} from '../Progress.jsx'
import '../flow.css'
import './standalone.css'

function readCurrentTheme() {
  if (typeof document !== 'undefined' && document.documentElement?.dataset?.theme === 'dark') {
    return 'dark'
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage?.getItem(STORAGE_KEYS.HUB_THEME) === 'dark') {
      return 'dark'
    }
  } catch {}
  return 'light'
}

function toggleGlobalTheme(cur) {
  const next = cur === 'dark' ? 'light' : 'dark'
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = next
    document.documentElement.style.colorScheme = next
  }
  try {
    window.localStorage.setItem(STORAGE_KEYS.HUB_THEME, next)
    window.dispatchEvent(new CustomEvent('hub-theme-change', { detail: next }))
  } catch {}
  return next
}

export function SortableTh({ label, colKey, sort, onSort, align = 'left' }) {
  const active = sort?.key === colKey && sort.dir !== 'none'
  const arrow = active ? (sort.dir === 'asc' ? '↑' : '↓') : '↕'
  return (
    <th
      scope="col"
      tabIndex={0}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`is-sortable ${active ? 'is-sorted' : ''}`}
      style={{ textAlign: align }}
      onClick={() => onSort(colKey)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSort(colKey)
        }
      }}
    >
      <span>{label}</span>{' '}
      <span aria-hidden="true" style={{ opacity: active ? 1 : 0.42, fontSize: 11 }}>
        {arrow}
      </span>
    </th>
  )
}

export function StandaloneOrderDemo({
  orderNo = '16',
  standalone = true,
  authUser = null,
  onOpenAuth = null,
}) {
  const initialOrder = ['12', '13', '14', '15', '16'].includes(String(orderNo)) ? String(orderNo) : '16'
  const [activeOrder, setActiveOrder] = useState(initialOrder)
  const [theme, setTheme] = useState(() => readCurrentTheme())
  const [sharedUser, setSharedUser] = useState(() => authUser || readSharedAuthUser())
  const [suiteState, setSuiteState] = useState(() => loadStandaloneSuiteState())
  const [memoryState, setMemoryState] = useState(() => loadMemoryOSState())

  useEffect(() => {
    const normalized = String(orderNo || '')
    if (['12', '13', '14', '15', '16'].includes(normalized)) {
      setActiveOrder(normalized)
    }
  }, [orderNo])

  useEffect(() => {
    if (authUser) setSharedUser(authUser)
  }, [authUser])

  useEffect(() => {
    const onTheme = (e) => setTheme(e?.detail === 'dark' ? 'dark' : readCurrentTheme())
    const onAuth = (e) => setSharedUser(e?.detail?.user || readSharedAuthUser())
    const onStorage = (e) => {
      if (!e?.key || e.key === STORAGE_KEYS.HUB_THEME) setTheme(readCurrentTheme())
      if (!e?.key || e.key === STORAGE_KEYS.HUB_AUTH_USER || e.key === STORAGE_KEYS.HUB_AUTH_LEGACY) {
        setSharedUser(readSharedAuthUser())
      }
      if (!e?.key || e.key === STORAGE_KEYS.STANDALONE_SUITE) {
        setSuiteState(loadStandaloneSuiteState())
      }
      if (!e?.key || e.key === STORAGE_KEYS.MEMORY_OS) {
        setMemoryState(loadMemoryOSState())
      }
    }
    window.addEventListener('hub-theme-change', onTheme)
    window.addEventListener('hub-auth-change', onAuth)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('hub-theme-change', onTheme)
      window.removeEventListener('hub-auth-change', onAuth)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  // Validate before scheduling the render so errors reach the calling form.
  const updateSuite = useCallback((mutator) => {
    const next = structuredClone(loadStandaloneSuiteState())
    mutator(next)
    saveStandaloneSuiteState(next)
    setSuiteState(next)
  }, [])

  const updateMemoryOS = useCallback((mutator) => {
    const next = structuredClone(loadMemoryOSState())
    mutator(next)
    saveMemoryOSState(next)
    setMemoryState(next)
  }, [])

  const trace=useTrace()
  const [notice,notify]=useState(null)
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>notify(null),1900)
    return ()=>clearTimeout(timer)
  },[notice])
  async function commit(label,mutate,verify,message){
    try {
      const value=await trace.run([
        ['读取最新记录',()=>loadStandaloneSuiteState()],
        [label,source=>{
          const next=structuredClone(source)
          const result=mutate(next)
          return {source,next,result}
        }],
        ['核对并保存',({source,next,result})=>{
          verify(next,result)
          if(JSON.stringify(loadStandaloneSuiteState())!==JSON.stringify(source))throw Error('记录已变化，请重试')
          saveStandaloneSuiteState(next)
          setSuiteState(next)
          return result
        }],
      ])
      if(value)notify({text:message})
      return value
    } catch(error){notify({text:error.message})}
  }
  const currentMeta = ORDER_SUITE_META.find((x) => x.orderNo === activeOrder) || ORDER_SUITE_META[5]
  const ORDER_TONES = { '11': 'coral', '12': 'emerald', '13': 'amber', '14': 'violet', '15': 'sky', '16': 'rose' }
  const currentTone = ORDER_TONES[activeOrder] || 'coral'

  return (
    <div className="saig-st-root" data-theme={theme} data-order={activeOrder} data-standalone={standalone ? '1' : '0'}>
      <header className="saig-st-topbar">
        <div className="saig-st-brand">
          <a href="/studio?agent=11">← 豚豚对话</a>
          <span className="saig-st-brand-ic">
            <KubaiIcon name={currentMeta.icon} size={16} tone={currentTone} />
          </span>
          <h1 className="saig-st-title">{currentMeta.title} · 独立演练</h1>
        </div>

        <div className="saig-st-spacer" />

        <div className="saig-st-meta-group">
          <button
            type="button"
            className="saig-st-user-chip"
            onClick={() => onOpenAuth && onOpenAuth()}
            title="数命账号"
          >
            <span className="saig-st-dot" />
            <span>{sharedUser?.displayName || '小满'}</span>
          </button>
          <button
            type="button"
            className="saig-st-btn saig-st-btn-sm"
            onClick={() => setTheme((cur) => toggleGlobalTheme(cur))}
            title={theme === 'dark' ? '浅色模式' : '深色模式'}
          >
            {theme === 'dark' ? '浅色' : '深色'}
          </button>
        </div>
      </header>

      {notice && <div role="status" className="saig-st-toast">{notice.text}</div>}
      {activeOrder === '12' && (
        <Demo12Privacy
          privacyState={suiteState.privacy}
          updateSuite={updateSuite}
          sharedUser={sharedUser}
        />
      )}
      {activeOrder === '13' && (
        <Demo13Ledger
          ledgerState={suiteState.ledger}
          commit={commit} trace={trace}
          sharedUser={sharedUser}
        />
      )}
      {activeOrder === '14' && (
        <Demo14TrustGraph
          trustState={suiteState.trust}
          commit={commit} trace={trace}
          sharedUser={sharedUser}
        />
      )}
      {activeOrder === '15' && (
        <Demo15RouteMatch
          routeState={suiteState.route}
          ledgerState={suiteState.ledger}
          updateSuite={updateSuite}
          sharedUser={sharedUser}
        />
      )}
      {activeOrder === '16' && (
        <Demo16MemoryOS
          memoryState={memoryState}
          updateMemoryOS={updateMemoryOS}
          sharedUser={sharedUser}
        />
      )}
    </div>
  )
}

export default StandaloneOrderDemo
