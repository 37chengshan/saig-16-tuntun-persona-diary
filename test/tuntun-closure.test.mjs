import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as store from '../agents/11-tuntun-mutual/standalone/memoryStore.mjs'
import {init, roster, BATCH_PROMPTS_10, simulateBatch10} from '../agents/11-tuntun-mutual/engine.js'
import {demoOrder, advance, ACCEPT_MS, MATCH_MS} from '../agents/11-tuntun-mutual/demo.js'
import {desensitizeLines} from '../agents/11-tuntun-mutual/diary.mjs'

const reload = value => JSON.parse(JSON.stringify(value))

test('#12 复检：混合联系方式与多个停用地标一次替换，重读无残留',()=>{
  const landmarks = store.INITIAL_LANDMARKS.map((l,i)=>({...l,enabled:i===0}))
  const inspect = text => store.analyzePrivacyText(text,{landmarks})
  const first = inspect('帮忙带饭，二号楼门口或西门值班亭，１３８-００００-００００，加微信 xiao_man99')
  assert.equal(first.isSafe,false)
  assert.doesNotMatch(first.safeSuggestion,/138|0000|xiao_man99|二号楼门口|西门值班亭/)
  assert.match(first.safeSuggestion,/东门快递柜/)
  const again = inspect(reload(first.safeSuggestion))
  assert.equal(again.isSafe,true)
  assert.equal(again.safeSuggestion,first.safeSuggestion)
  const none=store.analyzePrivacyText('帮忙带饭',{landmarks:[]})
  assert.equal(none.isSafe,false)
  assert.equal(none.safeSuggestion,'')
})

test('#13 无效账号不能扣款，放款后重读不能重复结算或退回',()=>{
  const l=store.createInitialLedgerState()
  const [requester,helper]=Object.keys(l.balances)
  const before=reload(l)
  assert.throws(()=>store.createEscrowOrder(l,{requester,helper:'不存在',amount:9}))
  assert.deepEqual(l,before)
  const {orderId}=store.createEscrowOrder(l,{requester,helper,amount:9})
  store.settleEscrowOrder(l,orderId)
  const restored=reload(l)
  assert.throws(()=>store.settleEscrowOrder(restored,orderId))
  assert.throws(()=>store.refundEscrowOrder(restored,orderId))
  assert.deepEqual(restored,l)
  assert.equal(restored.balances[helper],before.balances[helper]+9)
  assert.equal(store.verifyLedgerIdentity(restored).drift,0)
})

test('#14 同一关系两条告警，逐条解除才清除异常',()=>{
  const graph=store.createInitialTrustState()
  const a=store.injectFraudScenario(graph,'ring_ab')
  const b=store.injectFraudScenario(graph,'ring_ab')
  assert.equal(a.edgeId,b.edgeId)
  store.reviewFraudAlert(graph,a.alertId,'RELEASED')
  const loaded=reload(graph)
  const edge=loaded.edges.find(e=>e.id===b.edgeId)
  assert.equal(edge.anomalous,true)
  store.reviewFraudAlert(loaded,b.alertId,'RELEASED')
  assert.equal(edge.anomalous,false)
  assert.equal(loaded.lastDrillSummary.reviewStatus,'RELEASED')
})

test('#15 缺项拒绝，无候选不报平均，屏蔽后复算不再邀请',()=>{
  assert.throws(()=>simulateBatch10(['帮我带饭']))
  const input=BATCH_PROMPTS_10.slice(0,1)
  const first=simulateBatch10(input).rows[0].helperId
  assert.notEqual(first,null)
  const rerun=simulateBatch10(input,{blocked:[first]})
  assert.ok(rerun.rows[0].rounds.every(r=>r.candidates.every(c=>c.id!==first)))
  const none=simulateBatch10(input,{blocked:roster.map(p=>p.id)})
  assert.equal(none.avgRounds,null)
  assert.equal(none.passAvgUnder3,false)
  assert.equal(none.acceptedCount,0)
})

test('#16 核心修改、归档、遗忘和无关输入在重读后生效',()=>{
  const memory=store.createInitialMemoryOSState()
  const {id}=store.addVaultMemory(memory,{content:'nebula318'})
  store.updateVaultMemory(memory,id,{pinned:true})
  store.updateCoreMemoryBlock(memory,'human',{value:'不要辣椒'})
  const read=q=>store.recallTopKMemories(reload(memory),q)
  assert.match(read('nebula318').previewReply,/不要辣椒/)
  assert.equal(read('zzqqx789').hits.length,0)
  assert.doesNotMatch(read('zzqqx789').previewReply,/不要辣椒/)
  store.updateVaultMemory(memory,id,{state:'archived'})
  assert.equal(read('nebula318').hits.length,0)
  store.updateVaultMemory(memory,id,{state:'active'})
  assert.equal(store.forgetVaultMemory(memory,id),true)
  assert.equal(read('nebula318').hits.length,0)
})

test('#16 接单日志进入分享图前去掉地点、时间和同学昵称',()=>{
  const s=init(),start=Date.now()
  const o=demoOrder(s,{kind:'带饭',place:'二号楼门口',due:'12:30',fee:5},{pay:true,meet:true,location:true},'auto',start)
  advance(s,start+MATCH_MS+ACCEPT_MS)
  assert.match(o.log.join(' '),/二号楼门口/)
  const text=JSON.stringify(desensitizeLines(o))
  assert.doesNotMatch(text,/二号楼门口|12:30/)
  assert.ok(!text.includes(roster[o.helper].name))
})
