// 晴晴工作室的角色与快捷入口，移植自 agent-web/src/jc/pages/JcStudioPage.jsx。
import React, { useState, useEffect } from 'react'
import { Mascot, useMascotMachine } from './Mascot'
import { IChevron, IPlus, ILayers } from './icons'
import { Icon, briefGreeting, briefStarter } from './common'
import { GrokOrb, LOOKS } from '@orb'
import './welcome.css'
import Tuntun from '../agents/11-tuntun-mutual/Tuntun'
const BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '')

export const MASCOT_NAMES = {
  '11': '豚豚',
  '17': '小面仙',
  '18': '算盘掌柜',
  '19': '晴晴',
  '20': '海报画师',
  '21': '招财猫',
  '23': '巴公导览',
  '30': '市集摊主',
  '31': '智策顾问',
  '33': '时光邮差',
  '34': '同心咖啡师',
}

export function mascotSrc(m) {
  if (m?.orderNo === '11') return BASE + '/mascot/tuntun-yangtze.png'
  if (!m?.orderNo || m.orderNo === '19') return `${BASE}/mascot/idle.webp`
  return `${BASE}/mascot/agent-${m.orderNo}.webp`
}

export function Host({ m, phase, small, onTap, presence }) {
  const machine = useMascotMachine()
  const [bouncing, setBouncing] = useState(false)
  const [imgErr, setImgErr] = useState(false)
  const useCat = m?.orderNo === '19' || (!m?.orderNo && presence !== 'orb-only')

  useEffect(() => {
    setImgErr(false)
  }, [m?.orderNo])

  useEffect(() => {
    if (!useCat || phase === 'idle') return
    if (phase === 'complete' || phase === 'error')
      machine.setBase('idle', phase === 'complete' ? 'success' : 'fail')
    else machine.setBase(phase === 'thinking' ? 'thinking' : 'working')
  }, [phase, useCat])

  if (!useCat) {
    const working = phase === 'thinking' || phase === 'calling_tool' || phase === 'streaming'
    const charName = MASCOT_NAMES[m?.orderNo] || m?.name || '助手'
    const sz = small ? 54 : 96
    return (
      <div className={'host host-char ' + (small ? 'small ' : 'big ') + (working ? 'is-busy' : '')}>
        <button
          type="button"
          className={'host-av host-av-char' + (bouncing ? ' is-tap' : '')}
          style={{ width: sz, height: sz }}
          onClick={() => {
            setBouncing(true)
            setTimeout(() => setBouncing(false), 360)
            onTap?.()
          }}
          aria-label={charName}
          title={charName + ' · 点击切换工作台'}
        >
          {m?.orderNo === '11' ? <Tuntun src={mascotSrc(m)} busy={working} /> : !imgErr && m?.orderNo ? (
            <img
              src={mascotSrc(m)}
              alt={charName}
              width={sz}
              height={sz}
              onError={() => setImgErr(true)}
            />
          ) : (
            <span className="host-char-fallback">
              <Icon m={m} size={small ? 24 : 38} />
            </span>
          )}
        </button>
        {!small && <span className="host-name">{charName}</span>}
      </div>
    )
  }
  return (
    <div className={'host ' + (small ? 'small' : 'big')}>
      <div className="host-av">
        <Mascot
          size={small ? 58 : 104}
          clip={machine.clip}
          loop={machine.loop}
          onTap={() => {
            machine.once('tap', 'wave')
            onTap?.()
          }}
          onEnded={machine.onEnded}
        />
      </div>
      {!small && <span className="host-name">晴晴</span>}
    </div>
  )
}
export function Welcome({ m, part, open, load, attach, fill, demo, tools, onQuickSend }) {
  const [spread, expand] = useState(false)
  const review = m.orderNo === '19'
  const starters = Array.isArray(m.quickStarters) ? m.quickStarters : []
  const runStarter = (item) => {
    if (!item) return
    if (onQuickSend) {
      onQuickSend(item)
      return
    }
    if (item.actionType === 'import_fixture') demo?.()
    else fill?.(item.prompt)
  }
  const chipLabel = (item, idx) => {
    if (item.label && item.label !== '填入示例') return item.label
    if (idx === 0) return briefStarter(m)
    return (item.prompt || '').slice(0, 14)
  }
  const cards = [
    [m.panel, '打开分栏工作台', open, <Icon m={m} size={23} />],
    review
      ? ['试用样例', '导入 50 条模拟评价', demo, <GrokOrb active size={22} look={LOOKS.rubik} />]
      : ['试试示例', briefStarter(m), () => runStarter(starters[0]), <GrokOrb active size={22} look={LOOKS.rubik} />],
    ['导入资料', review ? '截图、CSV 或文本' : '截图或文本文件', attach, <IPlus />],
    ['技能与工具', m.tool, tools, <ILayers />],
  ]
  const greeting = review && load ? '先看看待回复的评价。' : briefGreeting(m)
  if (part === 'title') return <h1 className="welcome-title">{greeting}</h1>
  if (part === 'rest')
    return (
      <div className="welcome-rest">
        {starters.length > 0 && (
          <div className="welcome-starters" role="group" aria-label="快捷示例任务">
            {starters.map((item, idx) => (
              <button key={idx} type="button" className="welcome-chip" title={item.prompt} onClick={() => runStarter(item)}>
                <span>{chipLabel(item, idx)}</span>
                <span className="welcome-chip-arr" aria-hidden="true">→</span>
              </button>
            ))}
          </div>
        )}
        <div className="tpl-grid">
          {cards.map(([label, caption, run, icon], i) => (
            <button key={i} type="button" className="tpl-card" style={{ '--i': i }} onClick={() => run?.()}>
              <span className="tpl-ph">{icon}</span>
              <span className="tpl-t">
                <b>{label}</b>
                <span>{caption}</span>
              </span>
              <IChevron size={14} dir="right" />
            </button>
          ))}
        </div>
      </div>
    )
  return (
    <div className="welcome">
      <p>{review && load ? '先看看待回复的评价。' : briefGreeting(m)}</p>
      {starters.length > 0 && (
        <div className="welcome-starters" role="group" aria-label="快捷示例任务">
          {starters.map((item, idx) => (
            <button
              key={idx}
              type="button"
              className="welcome-chip"
              title={item.prompt}
              onClick={() => runStarter(item)}
            >
              <span>{chipLabel(item, idx)}</span>
              <span className="welcome-chip-arr" aria-hidden="true">→</span>
            </button>
          ))}
        </div>
      )}
      <div
        className={'deck ' + (spread ? 'is-open' : '')}
        onMouseEnter={() => expand(true)}
        onMouseLeave={() => expand(false)}
        onFocus={() => expand(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) expand(false)
        }}
      >
        {cards.map(([label, caption, run, icon], i) => (
          <button
            key={i}
            className="deck-card"
            tabIndex={spread || i === 0 ? 0 : -1}
            style={{ '--i': i, zIndex: 5 - i }}
            onClick={() => (spread || i === 0 ? run() : expand(true))}
          >
            <span className="deck-ph">{icon}</span>
            <span className="deck-t">
              <b>{label}</b>
              <span>{caption}</span>
            </span>
            <IChevron size={14} dir="right" />
          </button>
        ))}
      </div>
      {!spread && (
        <button className="deck-hint" onClick={() => expand(true)}>
          展开全部 <IChevron size={13} />
        </button>
      )}
    </div>
  )
}
