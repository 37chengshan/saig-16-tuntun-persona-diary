import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Mark } from './common'
import Studio from './Studio'
import { useAuth, findAppMeta } from './auth'
import { AuthModal } from './AuthModal'
import { LoginPage } from './LoginPage'
import { initTheme } from './theme'
import './hub.css'
import './dark.css'

const Standalone = React.lazy(() => import('../agents/11-tuntun-mutual/standalone/index.jsx').then(m => ({default:m.StandaloneOrderDemo})))
initTheme()
const locationUrl = new URL(location.href)
const id = locationUrl.searchParams.get('agent')
if (location.pathname === '/deliverable' && ['11','11-tuntun-mutual'].includes(id)) {
  locationUrl.pathname='/studio'
  locationUrl.searchParams.set('agent','11')
  for (const key of ['pair','view']) locationUrl.searchParams.delete(key)
  history.replaceState(null,'',locationUrl)
}
function App() {
  const auth = useAuth()
  const [open,setOpen] = useState(false)
  const [data,setData] = useState(null)
  const [error,setError] = useState(false)
  useEffect(()=>{
    const controller = new AbortController()
    fetch('/api/hub/health',{signal:controller.signal}).then(r=>r.json()).then(h=>{
      if (!h.ok || h.lock!=='11' || !h.agents.length) throw Error('未加载豚豚')
      setData({...h,tools:[]})
    }).catch(()=>{if(!controller.signal.aborted)setError(true)})
    return ()=>controller.abort()
  },[])
  if (['/login','/auth/login','/auth/authorize'].includes(location.pathname)) return <LoginPage auth={auth}/>
  if (location.pathname==='/deliverable' && ['12','13','14','15','16'].includes(id)) {
    const app=findAppMeta(id)
    return <React.Suspense fallback={<Mark/>}>
      <Standalone orderNo={id} standalone authUser={auth.user} onOpenAuth={()=>setOpen(true)}/>
      <AuthModal open={open} onClose={()=>setOpen(false)} auth={auth} currentAppId={app.id} currentAppName={app.name} contextLabel={app.name}/>
    </React.Suspense>
  }
  if(error)return <main className="center"><button onClick={()=>location.reload()}>重新连接</button></main>
  if(!data)return <main className="center"><Mark/></main>
  return <Studio m={data.agents[0]} data={data} search={()=>location.assign('/studio?agent=11')}/>
}
createRoot(document.querySelector('#root')).render(<App/>)
