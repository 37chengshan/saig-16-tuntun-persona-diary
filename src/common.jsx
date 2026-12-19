import { flushSync } from 'react-dom'
import React, { useEffect, useRef, useState } from 'react'
import { KubaiIcon } from './KubaiIcon'

// 平滑插值滚动数字（tabular-nums 防抖动，完整响应 prefers-reduced-motion）
export function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  duration = 420,
  format = true,
  className = '',
}) {
  const num = Number(value)
  const valid = Number.isFinite(num)
  const [shown, setShown] = useState(() => (valid ? num : 0))
  const fromRef = useRef(valid ? num : 0)

  useEffect(() => {
    if (!valid) return
    const startVal = fromRef.current
    if (startVal === num) {
      setShown(num)
      return
    }
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced || duration <= 0) {
      fromRef.current = num
      setShown(num)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      const cur = startVal + (num - startVal) * eased
      fromRef.current = cur
      setShown(cur)
      if (p < 1) raf = requestAnimationFrame(tick)
      else {
        fromRef.current = num
        setShown(num)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [num, valid, duration])

  if (!valid) {
    return (
      <span className={'hub-num ' + className}>
        {prefix}
        {value ?? '—'}
        {suffix}
      </span>
    )
  }

  const formatted = format
    ? new Intl.NumberFormat('zh-CN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(shown)
    : shown.toFixed(decimals)

  return (
    <span className={'hub-num ' + className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  )
}
export function Icon({ m, size = 19 }) {
  return (
    <span className="ic" style={{ '--shop-accent': 'oklch(0.65 0.15 ' + m.oklchHue + ')' }}>
      <KubaiIcon size={size} name={m.kubaiIcon} />
    </span>
  )
}
export function Mark() {
  return (
    <svg className="mark" width="29" height="29" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="3.3" strokeLinecap="round">
        {[0, 1, 2].map((i) => (
          <path key={i} d="M3 13 C11 14 9 3 17 5 S21 14 29 6" transform={'translate(0 ' + i * 7 + ')'} />
        ))}
      </g>
    </svg>
  )
}
export function Arrow({ out = false }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={out ? 'external' : 'arrow'}
    >
      <path d="M2 8h12M9 3l5 5-5 5" />
    </svg>
  )
}
export async function post(url, data, signal) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
    signal,
  })
  const d = await res.json()
  if (!res.ok) throw Error(d.message || '操作未完成')
  return d
}
export function download(name, blob) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 20000)
}
export const order = ['30', '31', '33', '34', '17', '18', '19', '20', '21', '11', '23']

const BRIEF_SUBTITLES = {
  '11': '校园顺路带饭与互助',
  '17': '堂食配餐、接单与改价',
  '18': '口语记账与明日备料',
  '19': '截图识别与评价批复',
  '20': '印刷海报与门店图文',
  '21': '熟客登记、兑券与提醒',
  '23': '老建筑讲解与双语礼宾',
  '30': '三句话生成小店与取餐码',
  '31': '流程梳理与转型诊断书',
  '33': '写给未来的加密信',
  '34': '无障碍排班与上岗结算',
  store: '收银、后厨与记账会员',
  print: '物料核算与印前检查',
}

const BRIEF_GREETINGS = {
  '11': '想请顺路同学帮什么忙？',
  '17': '今天几位用餐，有什么忌口？',
  '18': '口述今日收支，或问明日备料。',
  '19': '粘贴评价，或拖入截图与表格。',
  '20': '这次海报想主打什么卖点？',
  '21': '登记新熟客，或查积分与复购。',
  '23': '想了解哪栋老建筑或入住服务？',
  '30': '说说店名、卖什么、在哪儿取。',
  '31': '哪项重复工作最占团队时间？',
  '33': '有什么话想留给未来的自己？',
  '34': '安排本周排班、打卡或上岗计时。',
}

const BRIEF_STARTERS = {
  '11': '带饭到二号楼 · 5 积分',
  '17': '老人小孩不辣堂食配单',
  '18': '卖面收入与进货拆账',
  '19': '导入 50 条模拟评价',
  '20': '鱼籽口感标题与六篇短文',
  '21': '李阿姨生日入会领券',
  '23': '巴公房子建成年代与特点',
  '30': '汉口花铺东门花束菜单',
  '31': '12 人批发团队抄单诊断',
  '33': '唤起今日记忆的写信提问',
  '34': '20 人排班与必修打卡',
}

const clipText = (s, max = 16) => {
  const t = String(s || '').trim()
  return t.length > max ? t.slice(0, max) + '…' : t
}

export const briefSubtitle = (m) =>
  BRIEF_SUBTITLES[m?.orderNo] || BRIEF_SUBTITLES[m?.id] || clipText(m?.subtitle, 16)

export const briefGreeting = (m) =>
  BRIEF_GREETINGS[m?.orderNo] || clipText(m?.placeholder, 18)

export const briefStarter = (m) => {
  if (BRIEF_STARTERS[m?.orderNo]) return BRIEF_STARTERS[m.orderNo]
  const q0 = m?.quickStarters?.[0]
  if (q0?.label && q0.label !== '填入示例') return clipText(q0.label, 14)
  return clipText(q0?.prompt, 16)
}

export const to = (m) => (m.orderNo ? '/studio?agent=' + m.orderNo : '/tool?id=' + m.id)
const LOCAL_DELIVERABLE_LINKS = {
  '17': { href: 'http://127.0.0.1:4191/m?table=A03', label: '打开完整点单页' },
  '18': { href: 'http://127.0.0.1:4191/?tab=ledger', label: '打开完整记账台' },
  '21': { href: 'http://127.0.0.1:4191/?tab=members', label: '打开完整会员台' },
  '23': { href: 'http://127.0.0.1:3052/', label: '打开独立导览页' },
  '34': { href: 'http://127.0.0.1:4192/', label: '打开独立排班页' },
}
const PUBLIC_SUBDOMAINS = {
  '11': { sub: 'tuntun', path: '/', label: '打开独立豚豚互助' },
  '17': { sub: 'taoxianju', path: '/m?table=A03', label: '打开完整点单页' },
  '18': { sub: 'taoxianju', path: '/?tab=ledger', label: '打开完整记账台' },
  '19': { sub: 'review', path: '/', label: '打开独立评价批复台' },
  '20': { sub: 'poster', path: '/', label: '打开独立海报工坊' },
  '21': { sub: 'taoxianju', path: '/?tab=members', label: '打开完整会员台' },
  '23': { sub: 'heritage', path: '/', label: '打开独立导览页' },
  '30': { sub: 'shop', path: '/', label: '打开独立一句话开店' },
  '31': { sub: 'diag', path: '/', label: '打开独立诊断平台' },
  '33': { sub: 'mark', path: '/', label: '打开独立时光胶囊' },
  '34': { sub: 'cafe', path: '/', label: '打开独立排班页' },
}
export function deliverableOf(m) {
  if (!m) return { href: '/studio', label: '打开完整页' }
  if (['30','31','33'].includes(m.orderNo)) return {href:'/deliverable?agent='+m.orderNo,label:'打开'+m.panel}
  if (m.orderNo==='34') return {href:'/tool?id=cafe',label:'打开咖啡厅工作台'}
  if (typeof location !== 'undefined' && location.hostname.endsWith('.citygenius.top')) {
    const pub = PUBLIC_SUBDOMAINS[m.orderNo]
    if (pub) return { href: `https://${pub.sub}.citygenius.top${pub.path}`, label: pub.label }
  }
  return LOCAL_DELIVERABLE_LINKS[m.orderNo] || { href: '/deliverable?agent=' + m.orderNo, label: '新页面打开' + (m.panel || '成品') }
}
export function goto(path) {
  if (path === location.pathname + location.search) return
  const stayingInStudio = location.pathname === '/studio' && path.startsWith('/studio')
  const move = () => {
    history.pushState(null, '', path)
    flushSync(() => window.dispatchEvent(new Event('popstate')))
    if (!stayingInStudio) scrollTo(0, 0)
  }
  if (!stayingInStudio && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    document.startViewTransition(move)
  else move()
}
export function Link({ m, children, ...props }) {
  return (
    <a
      {...props}
      href={to(m)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        goto(to(m))
      }}
    >
      {children}
    </a>
  )
}
