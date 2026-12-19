import test from 'node:test'
import assert from 'node:assert/strict'
import { init, open, act, tick, rank, credit, samples, diary } from '../agents/11-tuntun-mutual/engine.js'
import { clean, detectPrivate } from '../src/privacy.mjs'

const card = { kind: '带饭', place: '二号楼门口', due: '12:30', fee: 5 }
const consent = { pay: true, meet: true, location: true }

test('撤单后迟到的接单消息不能再次划转积分', () => {
  const state = { ...init(), allowPlace: true }
  const order = open(state, card, consent, 0)
  const [helper] = order.pending
  act(state, order.id, 'cancel', 0, true, 1)
  assert.throws(() => act(state, order.id, 'offer', helper, true, 2))
  tick(state, 600000)
  assert.deepEqual(state.entries.map(entry => entry.delta), [-5, 5])
  assert.equal(state.held, 0)
  assert.equal(state.cash[0], 200)
})

test('拒绝公开地点不会发出邀请或冻结积分', () => {
  const state = init()
  assert.throws(() => open(state, card, consent))
  assert.deepEqual(state, init())
})

test('脱敏不修改原始记录，保留公共交接点和数字', () => {
  const payload = { card, rows: ['demo@example.org', 5] }
  const safe = clean(payload)
  assert.deepEqual(safe, { card, rows: ['[邮箱已隐藏]', 5] })
  assert.equal(payload.rows[0], 'demo@example.org')
  assert.deepEqual(detectPrivate('demo@example.org'), { detected: true, scrubbed: '[邮箱已隐藏]' })
})

test('没有历史订单时信用与履约率均为零', () => {
  const { score, rate, votes } = credit([], 0)
  assert.deepEqual([score, rate, votes], [0, 0, 0])
})

test('缺少交接点时不推荐候选人', () => {
  assert.deepEqual(rank(init(), { ...card, place: '' }), [])
  assert.ok(rank(init(), card).length > 0)
})

test('取消的借书日记保留退款事件且不显示送达', () => {
  const lines = diary(samples()[2])
  assert.equal(lines.at(-1), '进度 · 已退回')
  assert.ok(lines.some(line => line.includes('取消')))
  assert.ok(!lines.some(line => line.includes('已送达')))
})
