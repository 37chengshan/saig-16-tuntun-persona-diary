// 晴晴工作室的角色与快捷入口，移植自 agent-web/src/jc/pages/JcStudioPage.jsx。
import React, { useState, useEffect } from 'react'
import { Mascot, useMascotMachine } from './Mascot'
import { IChevron, IPlus, ILayers } from './icons'
import { Icon } from './common'
import { GrokOrb, LOOKS } from '@orb'
import './welcome.css'
export function Host({ phase, small, onTap, presence }) {
  const machine = useMascotMachine()
  useEffect(() => {
    if (presence === 'orb-only' || phase === 'idle') return
    if (phase === 'complete' || phase === 'error')
      machine.setBase('idle', phase === 'complete' ? 'success' : 'fail')
    else machine.setBase(phase === 'thinking' ? 'thinking' : 'working')
  }, [phase, presence])
  if (presence === 'orb-only') {
    const look =
      phase === 'thinking'
        ? LOOKS.thinking
        : phase === 'calling_tool' || phase === 'streaming'
          ? LOOKS.working || LOOKS.thinking
          : LOOKS.rubik
    return (
      <div className={'host host-orb ' + (small ? 'small' : 'big')}>
        <button
          type="button"
          className="host-av host-av-orb"
          onClick={onTap}
          aria-label="智能引擎状态"
          title="切换工作台"
        >
          <GrokOrb active={phase !== 'idle'} size={small ? 42 : 68} look={look} />
        </button>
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
      <span className="host-name">晴晴</span>
    </div>
  )
}
export function Welcome({ m, open, load, attach, fill, demo, tools }) {
  const [spread, expand] = useState(false)
  const review = m.orderNo === '19'
  const cards = [
    [m.panel, m.subtitle, open, <Icon m={m} size={23} />],
    review
      ? ['试用样例', '导入 50 条模拟评价', demo, <GrokOrb active size={22} look={LOOKS.rubik} />]
      : ['从示例开始', m.quickStarters[0].prompt, fill, <GrokOrb active size={22} look={LOOKS.rubik} />],
    ['导入资料', review ? '截图、CSV 或文本文件' : '图片识别或文本文件', attach, <IPlus />],
    ['技能与工具', m.tool, tools, <ILayers />],
  ]
  return (
    <div className="welcome">
      <p>{review && load ? '先看看需要回复的评价吧。' : m.placeholder}</p>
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
