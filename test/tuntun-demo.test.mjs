import { test } from 'node:test'
import assert from 'node:assert/strict'
import { init, verifyPool } from '../agents/11-tuntun-mutual/engine.js'
import {
  demoOrder,
  nextEvent,
  recordProof,
  JUDGE_MS,
  transition,
  advance,
  MATCH_MS,
  ACCEPT_MS,
  WALK_MS,
  REFUND_MS,
} from '../agents/11-tuntun-mutual/demo.js'
const card = { kind: '带饭', place: '二号楼门口', due: '12:30', fee: 5 }
const consent = { location: true, pay: true, meet: true }
const start = Date.now()
const accept = start + MATCH_MS + ACCEPT_MS
const arrive = accept + WALK_MS

test('自动匹配只推进到到达，交接和放款分开', () => {
  const sim = init(),
    o = demoOrder(sim, card, consent, 'auto', start)
  advance(sim, accept - 1)
  assert.equal(o.state, '等待接单')
  advance(sim, accept)
  assert.equal(o.state, '进行中')
  assert.throws(() =>
    transition(sim, o.id, 'deliver', o.helper, true, arrive - 1),
  )
  advance(sim, arrive + 1)
  assert.equal(o.state, '进行中')
  transition(sim, o.id, 'deliver', o.helper, true, arrive + 2)
  assert.equal(o.state, '待收货')
  assert.equal(sim.held, 5)
  transition(sim, o.id, 'receive', 0, true, arrive + 3)
  assert.equal(sim.held, 0)
  assert.ok(verifyPool(sim).balanced)
})
test('改派后按第二人接单，未上传不可裁定，同一笔不可重复退款', () => {
  const sim = init(),
    o = demoOrder(sim, card, consent, 'auto', start)
  transition(sim, o.id, 'manual', 0, true, accept - 1000)
  advance(sim, accept + 1000)
  assert.equal(o.state, '等待接单')
  const other = o.pending[1]
  transition(sim, o.id, 'assign', 0, other, accept + 1001)
  advance(sim, accept + 1001 + ACCEPT_MS)
  assert.equal(o.helper, other)
  assert.equal(sim.held, 5)
  transition(sim, o.id, 'dispute', 0, true, arrive + 4000)
  assert.throws(() =>
    transition(sim, o.id, 'return', 'staff', true, arrive + 5000),
  )
  o.evidenceId = 'sample'
  transition(sim, o.id, 'return', 'staff', true, arrive + 5000)
  assert.throws(() =>
    transition(sim, o.id, 'return', 'staff', true, arrive + 6000),
  )
  assert.equal(sim.held, 0)
  assert.equal(sim.cash[0], 200)
})
test('超时只退该单，撤单不再被自动接单，三项授权缺一不可', () => {
  const sim = init()
  for (const k of Object.keys(consent))
    assert.throws(() =>
      demoOrder(sim, card, { ...consent, [k]: false }, 'auto', start),
    )
  const a = demoOrder(sim, card, consent, 'refund', start),
    b = demoOrder(sim, card, consent, 'manual', start),
    c = demoOrder(sim, card, consent, 'auto', start)
  transition(sim, c.id, 'cancel', 0, true, start + 500)
  advance(sim, start + MATCH_MS + REFUND_MS)
  assert.equal(a.state, '已退回')
  assert.equal(c.state, '已退回')
  assert.equal(b.state, '等待接单')
  assert.equal(sim.held, 5)
  assert.ok(verifyPool(sim).balanced)
})

for (const delivered of [false,true]) {
  test('Demo 裁判仅在凭证成功后延迟处理，完成后刷新不重复结算：' + (delivered?'已送达':'未送达'),()=>{
    const sim=init()
    const order=demoOrder(sim,card,consent,'auto',start)
    assert.equal(nextEvent(sim),accept)
    advance(sim,accept)
    if(delivered) transition(sim,order.id,'deliver',order.helper,true,arrive+5)
    transition(sim,order.id,'dispute',0,true,arrive+10)
    assert.throws(()=>recordProof(order,'',arrive+12))
    assert.equal(nextEvent(sim),Infinity)
    advance(sim,arrive+30000)
    assert.equal(sim.held,5)
    recordProof(order,'test-proof',arrive+31000)
    const deadline=arrive+31000+JUDGE_MS
    assert.equal(nextEvent(sim),deadline)
    assert.ok(JUDGE_MS>=1000 && JUDGE_MS<=2000)
    assert.ok(ACCEPT_MS>=1000 && ACCEPT_MS<=2000)
    advance(sim,deadline-1)
    assert.equal(order.state,'人工复核')
    const loaded=JSON.parse(JSON.stringify(sim))
    advance(loaded,deadline);advance(loaded,deadline+9000)
    assert.equal(loaded.orders[0].state,delivered?'已完成':'已退回')
    assert.equal(loaded.held,0)
    assert.equal(loaded.entries.length,2)
    assert.equal(loaded.cash[0],delivered?195:200)
    assert.equal(nextEvent(loaded),Infinity)
    assert.ok(verifyPool(loaded).balanced)
  })
}

test('手动派单成功即冻结，未选人撤单只退一次，其他订单不受影响',()=>{
  const sim=init()
  demoOrder(sim,card,consent,'manual',start)
  const available=sim.cash[0], held=sim.held
  const o=demoOrder(sim,{...card,fee:9},consent,'manual',start+1)
  assert.equal(o.state,'等待接单')
  assert.equal(o.helper==null,true)
  assert.equal(sim.cash[0],available-9)
  assert.equal(sim.held,held+9)
  transition(sim,o.id,'cancel',0,true,start+2000)
  assert.throws(()=>transition(sim,o.id,'cancel',0,true,start+2100))
  assert.equal(sim.cash[0],available)
  assert.equal(sim.held,held)
  assert.ok(verifyPool(sim).balanced)
})
