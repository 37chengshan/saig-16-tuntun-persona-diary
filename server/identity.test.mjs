import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BINDABLE_APPS, product } from '../src/products.mjs'

const tmp = mkdtempSync(join(tmpdir(), 'hub-identity-'))
process.env.HUB_AUTH_FILE = join(tmp, 'accounts.json')
process.env.HUB_TUNTUN_FILE = join(tmp, 'orders.json')
const { default: app } = await import('./main.mjs')
test.after(() => rmSync(tmp, { recursive: true, force: true }))

function request(path, token, body) {
  const headers = { Host: '127.0.0.1:4180', 'Content-Type': 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  return app.request('http://127.0.0.1:4180' + path, {
    method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body),
  })
}
async function register(username, localApp) {
  const res = await request('/api/auth/register', null, { username, password: 'test-only-password', localApp })
  assert.equal(res.status, 201)
  return (await res.json()).token
}

test('24 个产品独立绑定，跨产品本地同名账号不混用', async () => {
  const apps = Array.from({ length: 24 }, (_, i) => product(i + 11))
  assert.equal(new Set(apps.map((p) => p.id)).size, 24)
  assert.equal(BINDABLE_APPS.length, 25)
  const token = await register('host', '11')
  const other = await register('host', '23')
  const self = await (await request('/api/auth/me', token)).json()
  const separate = await (await request('/api/auth/me', other)).json()
  assert.equal(self.user.localApp,product('11').id)
  assert.notEqual(self.user.id,separate.user.id)
  const card = {kind:'带饭',place:'二号楼门口',due:'12:30',fee:5}
  const denied = await request('/api/tuntun/orders', other, {card, consent:{pay:true,meet:true,location:true}})
  assert.equal(denied.status,401)
  const blocked = await request('/api/auth/authorize', token, { app: '23', redirect: '/tool?id=street' })
  assert.equal(blocked.status, 403)
  assert.equal((await request('/api/auth/login', null, { username: 'host', password: 'test-only-password' })).status, 401)
})

test('数命授权保留业务参数、片段，授权码单次兑换，非法回调不渲染', async () => {
  const token = await register('organizer')
  const url = '/tool?id=plan&view=admin#details'
  const res = await request('/api/auth/authorize', token, { app: '24', redirect: url })
  const data = await res.json()
  const target = new URL(data.redirectUrl, 'http://localhost')
  assert.equal(target.searchParams.get('code'), data.code)
  assert.equal(target.searchParams.get('view'), 'admin')
  assert.equal(target.hash, '#details')
  const body = { code: data.code, app: 'culture' }
  assert.equal((await request('/auth/token', null, body)).status, 200)
  assert.equal((await request('/auth/token', null, body)).status, 400)
  for (const path of ['/login', '/auth/login', '/auth/authorize']) {
    assert.equal((await request(path + '?app=17&redirect=' + encodeURIComponent('https://example.org/'))).status, 400)
  }
})

test('独立服务只公开豚豚与对应事件流', async () => {
  const health = await (await request('/api/hub/health')).json()
  assert.equal(health.lock,'11')
  assert.deepEqual(health.agents.map(m=>m.orderNo),['11'])
  assert.equal((await request('/api/stream?topic=other')).status,400)
  assert.equal((await request('/api/taoxianju/orders')).status,404)
})

test('求助者、访客和另一位求助者不能代接单或撤单', async () => {
  const a = await register('sender')
  const b = await register('other')
  const body = { card: { kind: '带饭', place: '二号楼门口', due: '12:30', fee: 5 }, consent: { pay: true, meet: true, location: true } }
  assert.equal((await request('/api/tuntun/orders', null, body)).status, 401)
  const created = await (await request('/api/tuntun/orders', a, body)).json()
  const path = '/api/tuntun/orders/' + created.order.id + '/action'
  assert.equal((await request(path, a, { action: 'offer', who: 17 })).status, 403)
  assert.equal((await request(path, b, { action: 'cancel' })).status, 403)
  const state = await (await request('/api/tuntun/state')).json()
  assert.equal(state.sim.held, 5)
  assert.equal(state.sim.orders.at(-1).state, '等待接单')
})
