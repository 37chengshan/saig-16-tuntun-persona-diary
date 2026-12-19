import React, {useEffect,useRef,useState} from 'react'

// Local adaptation of AffectUI Run traces. Each span measures the named work only.
export function useTrace(){
  const [rows,setRows]=useState([])
  const running=useRef(false)
  const version=useRef(0)
  useEffect(()=>()=>{version.current++},[])
  function reset(){version.current++;running.current=false;setRows([])}
  async function run(steps){
    if(running.current)return
    running.current=true
    const current=++version.current
    const list=steps.map(([name])=>({name,state:'等待'}))
    let value,elapsed=0
    try{
      for(const [i,[,fn]] of steps.entries()){
        if(current!==version.current)return
        list[i]={...list[i],state:'进行中',start:elapsed}
        setRows([...list])
        // Yield to the browser so the current operation is visible before CPU work.
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        if(current!==version.current)return
        const start=performance.now()
        try{value=await fn(value)}catch(error){
          list[i]={...list[i],state:'失败',error:error.message,dur:performance.now()-start}
          if(current===version.current)setRows([...list])
          throw error
        }
        const dur=performance.now()-start
        list[i]={...list[i],state:'完成',dur}
        elapsed+=dur
        if(current===version.current)setRows([...list])
      }
      if(current===version.current)return value
    }finally{if(current===version.current)running.current=false}
  }
  return {rows,run,reset,busy:rows.some(r=>r.state==='进行中')}
}
export function Trace({trace}){
  const [selected,select]=useState(-1)
  if(!trace.rows.length)return null
  const total=trace.rows.reduce((n,r)=>n+(r.dur||0),0)||1
  return <div className="trace-rows" aria-live="polite">
    {trace.rows.map((r,i)=><React.Fragment key={r.name}>
      <button type="button" className={'tr-row '+(r.error?'failed ': '')+(selected===i?'selected':'')} aria-expanded={selected===i} onClick={()=>select(selected===i?-1:i)}>
        <span className="tr-name">{r.state==='完成'?'✓':r.state==='进行中'?'◌':r.error?'!':'○'} {r.name}</span>
        <span className="gantt-track">{r.dur!=null&&<i className="gantt-bar" style={{left:Math.min(97,r.start/total*100)+'%',width:Math.max(2.2,r.dur/total*100)+'%'}}/>}</span>
        <span className="gantt-dur">{r.error?'失败':r.dur==null?r.state: (r.dur<1?'<1':Math.round(r.dur))+' ms'}</span>
      </button>
      {(selected===i||r.error)&&<small>{r.error||r.name} · {r.dur==null?'—':r.dur.toFixed(2)+' ms'}</small>}
    </React.Fragment>)}
  </div>
}

// MediCore visit progress: only order events can advance a milestone.
export function Progress({order:o,matching,reached,uploading}){
  const closed=['已退回','已完成'].includes(o.state)
  const dispute=o.disputedAt || o.state==='人工复核' || o.verdict
  if (!dispute && o.state==='待双方确认') return <Steps labels={['匹配','接单','双方确认','送达','签收']} current={2} />
  if (!dispute && o.state==='已退回') return <Steps labels={['发单','已退回']} current={2} />
  const steps=dispute ? ['发起争议','上传凭证','裁定','结算'] : ['匹配','接单','到达','送达','签收']
  const current=closed?steps.length:dispute?(o.evidenceId?2:1):matching?0:o.state==='等待接单'?1:o.state==='进行中'?(reached?3:2):4
  return <Steps labels={steps} current={current} uploading={uploading} />
}
function Steps({labels,current,uploading}) {
  return <ol className="progress" aria-label="订单进度">{labels.map((label,i)=><li key={label} className={'step '+(i===current?'live':i>current?'pending':'done')} aria-current={i===current?'step':undefined} style={{'--d':i*45+'ms'}}>{label==='上传凭证'&&uploading?'上传中':label}</li>)}</ol>
}
