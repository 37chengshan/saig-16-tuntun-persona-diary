import { init, open, act, tick, verifyPool } from './engine.js'

export const MATCH_MS = 1200
export const JUDGE_MS = 1500
export const ACCEPT_MS = 1600
export const WALK_MS = 6800
export const REFUND_MS = 6500

export function demoOrder(sim, card, consent, mode, now = Date.now()) {
  sim.allowPlace = consent.location === true
  const order = open(sim, card, consent, now + sim.offset)
  order.mode = mode
  order.revealAt = now + MATCH_MS
  order.acceptAt = mode === 'auto' ? order.revealAt + ACCEPT_MS : null
  if (mode === 'refund') order.expires = order.revealAt + REFUND_MS + sim.offset
  return order
}

export function recordProof(order, id, now = Date.now()) {
  if (order?.state !== '人工复核' || !id || order.evidenceId) throw Error('凭证未提交或已处理')
  order.evidenceId = id
  order.judgeAt = now + JUDGE_MS
  order.log.push('凭证已上传，等待模拟裁判回复')
}

export function nextEvent(sim) {
  let next = Infinity
  for (const o of sim.orders) {
    if (o.state === '人工复核' && o.evidenceId && o.judgeAt) next = Math.min(next, o.judgeAt)
    if (o.state === '等待接单' || o.state === '待双方确认') next = Math.min(next, o.expires - sim.offset, o.acceptAt || Infinity)
  }
  return next
}

export function advance(sim, now = Date.now()) {
  const stamp = now + sim.offset
  tick(sim, stamp)
  for (const o of sim.orders) {
    if (o.state === '人工复核' && o.evidenceId && o.judgeAt && now >= o.judgeAt) {
      // Sandbox rule only. The photo is not graded or sent to the chat model.
      act(sim, o.id, o.deliveredAt ? 'release' : 'return', 'staff', true, stamp)
      o.judgeAt = null
      o.log.push('模拟裁判：' + (o.deliveredAt ? '有送达记录，放款给帮忙人。' : '没有送达记录，积分退回。'))
      continue
    }
    if (o.state !== '等待接单' || !o.acceptAt || now < o.acceptAt) continue
    const peer = o.pending.find((id) => !sim.blocked.includes(id))
    if (!peer || !sim.allowPlace) {
      o.acceptAt = null
      continue
    }
    act(sim, o.id, 'offer', peer, true, stamp)
    act(sim, o.id, 'confirm', 0, true, stamp)
    o.log.push('接单同学：我接了，正在前往' + o.card.place + '。')
    o.startedAt = o.acceptAt
    o.acceptAt = null
  }
}

export function transition(sim, id, action, who, value, now = Date.now()) {
  const o = sim.orders.find((x) => x.id === id)
  if (!o) throw Error('订单已更新')
  if (['release', 'return'].includes(action) && !o.evidenceId)
    throw Error('请先上传交接凭证')
  if (action === 'manual') {
    if (o.state !== '等待接单') throw Error('对方已接单')
    o.mode = 'manual'
    o.acceptAt = null
    o.expires = now + sim.offset + 300000
    return
  }
  if (action === 'deliver' && o.startedAt && now < o.startedAt + WALK_MS)
    throw Error('尚未到达交接点')
  if (action === 'expand') sim.allowPlace = true
  act(sim, id, action, who, value, now + sim.offset)
  if (action === 'assign') {
    o.mode = 'manual'
    o.acceptAt = now + ACCEPT_MS
  }
  if (action === 'expand') {
    o.mode = 'manual'
    o.acceptAt = null
    o.revealAt = now + MATCH_MS
  }
}

// Keep simulated orders separate from live orders, including on reload.
export function sandbox(key) {
  const name = 'tuntun-demo-v3:' + key
  const fresh = () => ({ sim: init(), peerReviews: {}, revision: 0 })
  const read = () => JSON.parse(localStorage.getItem(name) || 'null') || fresh()
  const listeners = new Set()
  let snapshot = read()
  function notify() {
    for (const cb of listeners) cb()
  }
  function receive(e) {
    if (e.key !== name) return
    snapshot = read()
    notify()
  }
  return {
    get: () => snapshot,
    subscribe(cb) {
      listeners.add(cb)
      if (listeners.size === 1) {
        window.addEventListener('storage', receive)
        const current = read()
        if (snapshot.revision !== current.revision) snapshot = current
      }
      return () => {
        listeners.delete(cb)
        if (!listeners.size) window.removeEventListener('storage', receive)
      }
    },
    update(fn) {
      const doc = read()
      const result = fn(doc)
      if (result === false) return
      if (!verifyPool(doc.sim).balanced) throw Error('积分核对失败，请重试')
      doc.revision++
      localStorage.setItem(name, JSON.stringify(doc))
      snapshot = doc
      notify()
      return result
    },
  }
}
