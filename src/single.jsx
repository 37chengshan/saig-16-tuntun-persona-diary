import React from 'react'
import { createRoot } from 'react-dom/client'
import Studio from './Studio'
import './hub.css'
const root = createRoot(document.querySelector('#root'))
fetch('/api/hub/health')
  .then((r) => r.json())
  .then((data) => {
    if (data.agents.length !== 1) throw Error()
    const m = data.agents[0]
    document.title = m.name
    root.render(<Studio m={m} data={{ ...data, lock: m.id, tools: [] }} />)
  })
  .catch(() => root.render(<button onClick={() => location.reload()}>连接失败，重试</button>))
