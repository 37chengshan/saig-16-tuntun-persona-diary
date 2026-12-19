import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { act, init, open as openOrder, roster, sanitizeCard, tick, verifyPool } from '../agents/11-tuntun-mutual/engine.js'

const DEFAULT_LIVE_FILE = '.local/tuntun-live.json'

function liveFilePath() {
  return process.env.HUB_TUNTUN_FILE || DEFAULT_LIVE_FILE
}

function createInitialDoc() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    sim: init(),
    peerReviews: {},
  }
}

let cachedDoc = null
let cachedPath = ''

function loadDoc() {
  const file = liveFilePath()
  if (cachedDoc && cachedPath === file) return cachedDoc
  cachedPath = file
  if (!existsSync(file)) {
    cachedDoc = createInitialDoc()
    saveDoc(cachedDoc)
    return cachedDoc
  }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    if (!parsed || typeof parsed !== 'object' || !parsed.sim || !Array.isArray(parsed.sim.cash)) {
      cachedDoc = createInitialDoc()
      saveDoc(cachedDoc)
      return cachedDoc
    }
    cachedDoc = {
      version: Number(parsed.version) || 1,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      sim: parsed.sim,
      peerReviews: parsed.peerReviews && typeof parsed.peerReviews === 'object' ? parsed.peerReviews : {},
    }
    return cachedDoc
  } catch {
    cachedDoc = createInitialDoc()
    saveDoc(cachedDoc)
    return cachedDoc
  }
}

function saveDoc(doc) {
  const file = liveFilePath()
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  writeFileSync(file + '.tmp', JSON.stringify(doc), { mode: 0o600 })
  renameSync(file + '.tmp', file)
}

// 统一实时 SSE 主题订阅注册表（支持 topic=tuntun / tuntun:11 / all 等）
const subscribers = new Map()

function normalizeTopic(raw) {
  const clean = String(raw || 'tuntun').trim().toLowerCase()
  if (!clean || clean === 'tuntun:11' || clean === '11') return 'tuntun'
  return clean
}

export function subscribeTopic(rawTopic, listener) {
  const topic = normalizeTopic(rawTopic)
  if (!subscribers.has(topic)) subscribers.set(topic, new Set())
  subscribers.get(topic).add(listener)
  return () => {
    const set = subscribers.get(topic)
    if (!set) return
    set.delete(listener)
    if (set.size === 0) subscribers.delete(topic)
  }
}

export function broadcastTopic(rawTopic, event, payload) {
  const topic = normalizeTopic(rawTopic)
  const targets = new Set()
  for (const key of [topic, 'all']) {
    const set = subscribers.get(key)
    if (set) for (const fn of set) targets.add(fn)
  }
  for (const fn of targets) {
    try {
      fn(event, payload)
    } catch {
      // 忽略单个失效客户端的写入异常
    }
  }
}

export function subscriberCount(rawTopic = 'tuntun') {
  const topic = normalizeTopic(rawTopic)
  return (subscribers.get(topic)?.size || 0) + (topic === 'all' ? 0 : subscribers.get('all')?.size || 0)
}

function makePayload(doc, meta = {}) {
  return {
    ok: true,
    topic: 'tuntun',
    version: doc.version,
    updatedAt: doc.updatedAt,
    pool: verifyPool(doc.sim),
    sim: doc.sim,
    peerReviews: doc.peerReviews,
    ...meta,
  }
}

export function getLiveState() {
  const doc = loadDoc()
  const now=Date.now()+doc.sim.offset
  if(doc.sim.orders.some(o => ['等待接单','待双方确认'].includes(o.state) && now>=o.expires)) return commitMutation(copy=>{ tick(copy.sim,now);return {eventType:'order_timeout'} })
  return makePayload(doc)
}

function commitMutation(mutator, meta = {}) {
  const doc = loadDoc()
  const copy = structuredClone(doc)
  const extra = mutator(copy) || {}
  copy.version = (Number(copy.version) || 1) + 1
  copy.updatedAt = new Date().toISOString()
  saveDoc(copy)
  cachedDoc = copy
  const payload = makePayload(copy, { ...meta, ...extra })
  broadcastTopic('tuntun', 'state', payload)
  return payload
}

export function createLiveOrder({ card, consent, preferredPeerId = null, mode='auto' } = {}, actorUser = null) {
  if (!actorUser) return { ok: false, status: 401, message: '登录后才能发单。' }
  if (actorUser.rosterId > 0) return { ok: false, status: 403, message: '顺路同学请在收到求助后接单。' }
  try {
    const cleanCard = sanitizeCard(card || {})
    const consentObj = {
      pay: consent?.pay === true,
      meet: consent?.meet === true,
      location: consent?.location === true,
    }
    let createdOrder = null
    const payload = commitMutation(
      (doc) => {
        doc.sim.allowPlace = Boolean(consentObj.location)
        const order = openOrder(doc.sim, cleanCard, consentObj)
        order.mode=mode==='manual'?'manual':'auto'
        order.revealAt=Date.now()+1900
        order.requester = {
          id: actorUser.id,
          username: actorUser.username,
          displayName: actorUser.displayName,
          rosterId: typeof actorUser?.rosterId === 'number' ? actorUser.rosterId : 0,
        }
        if (preferredPeerId != null) act(doc.sim, order.id, 'assign', 0, preferredPeerId)
        createdOrder = order
        return { eventType: 'order_created', orderId: order.id, actor: order.requester.displayName }
      },
      {},
    )
    return { ok: true, status: 201, order: createdOrder, ...payload }
  } catch (err) {
    return { ok: false, status: 400, message: err?.message || '发单未通过规则校验' }
  }
}

export function performLiveAction(orderId, body = {}, actorUser = null) {
  if (!actorUser) return { ok: false, status: 401, message: '请先登录。' }
  const action = String(body?.action || '').trim()
  if (!action) return { ok: false, status: 400, message: '缺少操作类型' }
  const current = getLiveState().sim.orders.find(item => item.id === orderId)
  if (!current || current.id !== orderId) return { ok: false, status: 409, message: '当前订单已更新。' }
  const requester = actorUser.id === current.requester?.id
  const helper = actorUser.id === current.helperAccount?.id
  const allowed = action === 'offer' || action === 'decline'
    ? !requester && actorUser.rosterId > 0 && roster[actorUser.rosterId]
    : action === 'deliver' ? helper
    : ['rate','dispute','evidence'].includes(action) ? requester || helper
    : action === 'return' || action === 'release' ? actorUser.role === '复核员'
    : requester
  if (!allowed) return { ok: false, status: 403, message: '当前账号不能执行此操作。' }

  try {
    const payload = commitMutation((doc) => {
      const sim = doc.sim
      const order = sim.orders.find(item => item.id === orderId)

      if (action === 'timeout') {
        if (Date.now()+sim.offset < order.expires) throw Error('尚未超时')
        tick(sim)
        return { eventType: 'order_timeout', orderId: order.id, actor: actorUser?.displayName || '系统' }
      }

      if (action === 'sign_review') {
        if (order.state !== '待收货' || order.helper == null) {
          throw Error('当前订单尚未送达，无法签收')
        }
        const helperId = order.helper
        const helperName = roster[helperId]?.name || '同学'
        const stars = Number.isInteger(Number(body.stars)) ? Math.min(5, Math.max(1, Number(body.stars))) : 5
        const tags = Array.isArray(body.reviewTags) ? body.reviewTags.map(String).slice(0, 5) : []
        const rawText = String(body.reviewText || '').trim().slice(0, 120)
        const combinedText =
          rawText ||
          (tags.length ? `${tags.join('、')}，谢谢${helperName}帮忙！` : `按约送达${order.card.place}，感谢${helperName}！`)
        const reviewerName = actorUser?.displayName || order.requester?.displayName || '小满'

        act(sim, order.id, 'receive', 0, true)
        act(sim, order.id, 'rate', 0, stars)
        order.reviewText = combinedText
        order.reviewTags = tags
        const list = Array.isArray(doc.peerReviews[helperId]) ? doc.peerReviews[helperId] : []
        const newEntry = {
          id: `${order.id}-${Date.now()}`,
          reviewer: reviewerName,
          time: '刚刚 · 本单新评',
          stars,
          kind: order.card.kind,
          place: order.card.place,
          text: combinedText,
          tags,
          isNew: true,
        }
        doc.peerReviews[helperId] = [newEntry, ...list].slice(0, 30)
        return { eventType: 'order_signed', orderId: order.id, actor: reviewerName }
      }

      if (action === 'offer') {
        const helperId = actorUser.rosterId
        if (order.mode==='manual' && !order.assignedTo) throw Error('等待求助方指定同学')
        if (order.assignedTo != null && helperId !== order.assignedTo) throw Error('此单已指定其他同学')
        if (!order.pending.includes(helperId)) throw Error('本轮未受邀')
        act(sim, order.id, 'offer', helperId, true)
        order.helperAccount = {
          id: actorUser.id,
          username: actorUser.username,
          displayName: actorUser.displayName,
          rosterId: helperId,
        }
        return {
          eventType: 'order_offered',
          orderId: order.id,
          actor: order.helperAccount.displayName,
        }
      }

      if (action === 'decline') {
        const helperId = actorUser.rosterId
        act(sim, order.id, 'decline', helperId, true)
        return { eventType: 'order_declined', orderId: order.id, actor: actorUser?.displayName || roster[helperId]?.name }
      }

      if (action === 'confirm') {
        act(sim, order.id, 'confirm', 0, true)
        return { eventType: 'order_confirmed', orderId: order.id, actor: actorUser?.displayName || '小满' }
      }

      if (action === 'deliver') {
        const who = actorUser.rosterId
        act(sim, order.id, 'deliver', who, true)
        return { eventType: 'order_delivered', orderId: order.id, actor: actorUser?.displayName || roster[who]?.name }
      }

      if (action === 'evidence') {
        if (order.state !== '人工复核' || !requester && !helper || !/^[a-f0-9]{32}$/.test(body.value)) throw Error('凭证无效')
        order.evidenceId = body.value
        order.log.push('凭证已上传，等待裁定')
        return {eventType:'order_evidence',orderId}
      }
      if (action === 'expand') {
        sim.allowPlace = true
        act(sim, order.id, 'expand', 0, true)
        return { eventType: 'order_expanded', orderId: order.id, actor: actorUser?.displayName || '小满' }
      }

      if (['release','return'].includes(action) && !order.evidenceId) throw Error('等待上传凭证')
      const who = actorUser.role === '复核员' ? 'staff' : requester ? 0 : actorUser.rosterId
      const val = body.value !== undefined ? body.value : true
      act(sim, order.id, action, who, val)
      return { eventType: `order_${action}`, orderId: order.id, actor: actorUser?.displayName || String(who) }
    })

    return { ok: true, status: 200, ...payload }
  } catch (err) {
    return { ok: false, status: 400, message: err?.message || '操作未通过规则校验' }
  }
}

export function resetLiveState(actorUser = null) {
  const payload = commitMutation((doc) => {
    doc.sim = init()
    doc.peerReviews = {}
    return { eventType: 'state_reset', actor: actorUser?.displayName || '系统' }
  })
  return { ok: true, status: 200, ...payload }
}
