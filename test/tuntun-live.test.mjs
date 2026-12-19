import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-tuntun-live-'))
process.env.HUB_AUTH_FILE = path.join(tmpDir, 'hub-auth.json')
process.env.HUB_TUNTUN_FILE = path.join(tmpDir, 'tuntun-live.json')
process.env.HUB_TOOLS = '0'

const { default: app } = await import('../server/main.mjs')
const { subscribeTopic } = await import('../server/tuntun-live.mjs')

async function req(urlPath, { method = 'GET', body, token } = {}) {
  const headers = { Host: '127.0.0.1:4180' }
  if (method === 'POST') headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await app.fetch(
    new Request('http://127.0.0.1:4180' + urlPath, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  )
  return { status: res.status, json: await res.json() }
}

test('#11 双端实时共享状态 API 与 SSE 广播：小满发单 -> 星河接单 -> 小满确认 -> 星河送达 -> 小满签收互评 -> 4800 守恒', async () => {
  const loginA = await req('/api/auth/login', {
    method: 'POST',
    body: { username: 'xiaoman', password: '123456' },
  })
  const loginB = await req('/api/auth/login', {
    method: 'POST',
    body: { username: 'xinghe', password: '123456' },
  })
  assert.equal(loginA.status, 200)
  assert.equal(loginB.status, 200)

  const events = []
  const unsub = subscribeTopic('tuntun', (ev, payload) => {
    events.push({ ev, eventType: payload.eventType, version: payload.version, state: payload.sim?.orders?.at(-1)?.state })
  })

  try {
    // 1. 小满发单
    const created = await req('/api/tuntun/orders', {
      method: 'POST',
      token: loginA.json.token,
      body: {
        card: { kind: '带饭', place: '二号楼门口', due: '12:30', fee: 5 },
        consent: { pay: true, meet: true, location: true },
      },
    })
    assert.equal(created.status, 201)
    const orderId = created.json.order.id
    assert.equal(created.json.pool.totalPool, 4800)
    assert.equal(created.json.sim.held, 5)
    assert.equal(created.json.sim.cash[0], 195)

    // 2. 星河接单
    const offered = await req(`/api/tuntun/orders/${orderId}/action`, {
      method: 'POST',
      token: loginB.json.token,
      body: { action: 'offer' },
    })
    assert.equal(offered.status, 200)
    assert.equal(offered.json.sim.orders.at(-1).state, '待双方确认')
    assert.equal(offered.json.sim.orders.at(-1).helper, 17)

    // 3. 小满确认锁定
    const confirmed = await req(`/api/tuntun/orders/${orderId}/action`, {
      method: 'POST',
      token: loginA.json.token,
      body: { action: 'confirm' },
    })
    assert.equal(confirmed.status, 200)
    assert.equal(confirmed.json.sim.orders.at(-1).state, '进行中')

    // 4. 星河送达
    const delivered = await req(`/api/tuntun/orders/${orderId}/action`, {
      method: 'POST',
      token: loginB.json.token,
      body: { action: 'deliver' },
    })
    assert.equal(delivered.status, 200)
    assert.equal(delivered.json.sim.orders.at(-1).state, '待收货')

    // 5. 小满签收并提交文字评价
    const signed = await req(`/api/tuntun/orders/${orderId}/action`, {
      method: 'POST',
      token: loginA.json.token,
      body: {
        action: 'sign_review',
        stars: 5,
        reviewText: '非常准时，热干面还是热乎的！',
        reviewTags: ['准时送达', '热乎完好'],
      },
    })
    assert.equal(signed.status, 200)
    assert.equal(signed.json.sim.orders.at(-1).state, '已完成')
    assert.equal(signed.json.sim.cash[17], 205)
    assert.equal(signed.json.sim.held, 0)
    assert.equal(signed.json.pool.balanced, true)
    assert.equal(signed.json.peerReviews['17'][0].text, '非常准时，热干面还是热乎的！')

    // 校验 5 次变更全部同步触发 SSE 广播
    assert.deepEqual(
      events.map((e) => e.eventType),
      ['order_created', 'order_offered', 'order_confirmed', 'order_delivered', 'order_signed'],
    )

    // 6. 重置状态恢复 4800 初值
    const reset = await req('/api/tuntun/reset', { method: 'POST', token: loginA.json.token, body: {} })
    assert.equal(reset.status, 200)
    assert.equal(reset.json.sim.orders.length, 0)
    assert.equal(reset.json.sim.cash[17], 200)
  } finally {
    unsub()
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})
