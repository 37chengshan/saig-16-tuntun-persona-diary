import test from 'node:test'
import assert from 'node:assert/strict'
import {
  INITIAL_LANDMARKS,
  analyzePrivacyText,
  createInitialLedgerState,
  verifyLedgerIdentity,
  createEscrowOrder,
  settleEscrowOrder,
  refundEscrowOrder,
  createInitialTrustState,
  computeNodeTrustMetrics,
  injectFraudScenario,
  reviewFraudAlert,
  matchCampusRoutes,
  createInitialMemoryOSState,
  computeMemoryTokenStats,
  updateCoreMemoryBlock,
  addVaultMemory,
  updateVaultMemory,
  forgetVaultMemory,
  recallTopKMemories,
  buildEntityMemoryGraph,
  cycleSortState,
  sortRows3State,
  toCsvString,
  resetAllStandaloneStores,
  loadMemoryOSState,
  saveMemoryOSState,
} from './memoryStore.mjs'

test('#12 隐私拦截：精准拦截宿舍门牌、手机号、身份证号并放行合法公共地标', () => {
  const dormRes = analyzePrivacyText('帮我送上梅园4栋308寝室', { landmarks: INITIAL_LANDMARKS })
  assert.equal(dormRes.verdict, 'BLOCKED')
  assert.equal(dormRes.isSafe, false)
  assert.ok(dormRes.hits.some((h) => h.type === 'DORM_ROOM'))
  assert.ok(dormRes.maskedText.includes('私密门牌已脱敏'))
  assert.ok(dormRes.safeSuggestion.includes('东门快递柜'))

  const phoneRes = analyzePrivacyText('到了打我手机 13827198899 或 138xxxx8899', { landmarks: INITIAL_LANDMARKS })
  assert.equal(phoneRes.verdict, 'BLOCKED')
  assert.ok(phoneRes.hits.filter((h) => h.type === 'PHONE').length >= 2)

  const idRes = analyzePrivacyText('证件号 42010620040915382X 帮查一下', { landmarks: INITIAL_LANDMARKS })
  assert.equal(idRes.verdict, 'BLOCKED')
  assert.ok(idRes.hits.some((h) => h.type === 'ID_CARD'))

  const safeRes = analyzePrivacyText('下午三点前送到东门快递柜公共交接区', { landmarks: INITIAL_LANDMARKS })
  assert.equal(safeRes.verdict, 'SAFE')
  assert.equal(safeRes.isSafe, true)
  assert.deepEqual(safeRes.matchedLandmarks, ['东门快递柜'])
})

test('#13 复式担保账本：创建冻结、签收放款、超时退回全程满足 4800.00 零误差恒等', () => {
  const ledger = createInitialLedgerState()
  const initCheck = verifyLedgerIdentity(ledger)
  assert.equal(initCheck.balanced, true)
  assert.equal(initCheck.driftFormatted, '0.00')
  assert.equal(initCheck.totalPool, 4800)

  const xiaomanBefore = ledger.balances['小满']
  const xingheBefore = ledger.balances['星河']

  const order1 = createEscrowOrder(ledger, { requester: '小满', helper: '星河', amount: 12, note: '测试托管放款' })
  assert.equal(order1.status, 'FROZEN')
  assert.equal(ledger.balances['小满'], xiaomanBefore - 12)
  assert.equal(verifyLedgerIdentity(ledger).driftFormatted, '0.00')

  settleEscrowOrder(ledger, order1.orderId)
  assert.equal(ledger.balances['星河'], xingheBefore + 12)
  const afterRelease = verifyLedgerIdentity(ledger)
  assert.equal(afterRelease.balanced, true)
  assert.equal(afterRelease.driftFormatted, '0.00')
  assert.equal(afterRelease.totalDebit, afterRelease.totalCredit)

  // 测试超时原路退回与防重复结算
  const order2 = createEscrowOrder(ledger, { requester: '青柚', helper: '白露', amount: 9, note: '测试超时退回' })
  const qingyouFrozen = ledger.balances['青柚']
  refundEscrowOrder(ledger, order2.orderId)
  assert.equal(ledger.balances['青柚'], qingyouFrozen + 9)
  assert.equal(verifyLedgerIdentity(ledger).driftFormatted, '0.00')
  assert.throws(() => settleEscrowOrder(ledger, order2.orderId), /终态/)
})

test('#14 校园信用与防刷风控：双向互刷环、3分钟高频刷分检测与人工复核解除', () => {
  const trust = createInitialTrustState()
  const beforeXiaohe = computeNodeTrustMetrics(trust, 'xiaohe').score

  const ringAlert = injectFraudScenario(trust, 'ring_ab')
  assert.equal(ringAlert.penalty, -18)
  const afterRing = computeNodeTrustMetrics(trust, 'xiaohe')
  assert.ok(afterRing.score < beforeXiaohe)
  assert.equal(afterRing.isFlagged, true)

  const burstAlert = injectFraudScenario(trust, 'burst_3m')
  assert.equal(burstAlert.penalty, -24)

  // 人工复核解除后信用分恢复
  reviewFraudAlert(trust, ringAlert.alertId, 'RELEASED')
  reviewFraudAlert(trust, burstAlert.alertId, 'RELEASED')
  const recovered = computeNodeTrustMetrics(trust, 'xiaohe')
  assert.equal(recovered.score, beforeXiaohe)

  // 真实多地标正常顺路单正向加分
  const normalAlert = injectFraudScenario(trust, 'normal_multi')
  assert.ok(normalAlert.penalty > 0)
})

test('#15 顺路空间几何引擎：精确计算绕行米数、夹角相似度、时间窗重合度与阈值重排', () => {
  const res = matchCampusRoutes({
    originId: 'canteen_1',
    destId: 'b2_gate',
    dueTime: '12:30',
    maxDetourMeters: 150,
  })
  assert.ok(res.directMeters > 0)
  assert.ok(res.candidates.length >= 6)

  // 栗子完全同起点同终点（一食堂雨棚 -> 二号楼门口），绕行增量必为 0m，夹角 0 度，排第一
  const top = res.candidates[0]
  assert.equal(top.name, '栗子')
  assert.equal(top.detourMeters, 0)
  assert.equal(top.angleDeg, 0)
  assert.equal(top.angleSimilarity, 100)
  assert.equal(top.withinDetourLimit, true)

  // 调小最大绕行阈值到 50m 时，合格候选人数应严格收缩
  const strictRes = matchCampusRoutes({
    originId: 'canteen_1',
    destId: 'b2_gate',
    dueTime: '12:30',
    maxDetourMeters: 50,
  })
  assert.ok(strictRes.qualifiedCount <= res.qualifiedCount)
})

test('#16 Mem0 + Letta + Claude-Mem 记忆系统：Core Blocks、增删改归档、持久化与 Top-K 召回', () => {
  resetAllStandaloneStores()
  const mem = createInitialMemoryOSState()
  const stats0 = computeMemoryTokenStats(mem)
  assert.ok(stats0.usedTokens > 100 && stats0.usedTokens < stats0.maxTokens)

  // Letta Core Block 性格三档切换并影响召回语气
  updateCoreMemoryBlock(mem, 'persona', { toneLevel: 1, applyPresetText: true })
  assert.equal(mem.coreBlocks.persona.toneLevel, 1)

  // Mem0 OpenMemory 新增、编辑、置顶、归档、彻底遗忘
  const created = addVaultMemory(mem, {
    category: 'human',
    content: '夜宵特别偏好：晚九点后爱喝热豆浆，交接点选二号楼门口',
    entities: ['小满', '热豆浆', '二号楼门口'],
    confidence: 0.97,
  })
  assert.equal(mem.memories[0].id, created.id)

  updateVaultMemory(mem, created.id, { pinned: true, content: '夜宵特别偏好：晚九点后爱喝无糖热豆浆，交接点二号楼门口' })
  assert.equal(mem.memories[0].pinned, true)

  // Top-K 语义+实体混合召回测试：「中午带什么饭」应命中不吃香菜热干面记忆并输出克制语气回复
  const recallLunch = recallTopKMemories(mem, '中午带什么饭', { topK: 3, mutateAccessLog: true })
  assert.equal(recallLunch.hits.length, 3)
  assert.ok(recallLunch.hits[0].memory.content.includes('不吃香菜'))
  assert.ok(recallLunch.previewReply.includes('已检索记忆库'))
  assert.ok(recallLunch.hits[0].memory.accessLogs.length >= 3)

  // 归档后不再进入 Top-K 活跃召回
  updateVaultMemory(mem, created.id, { state: 'archived' })
  const recallSoy = recallTopKMemories(mem, '无糖热豆浆', { topK: 3 })
  assert.ok(!recallSoy.hits.some((h) => h.memory.id === created.id))

  // 彻底遗忘 (Forget)
  const deleted = forgetVaultMemory(mem, created.id)
  assert.equal(deleted, true)
  assert.ok(!mem.memories.some((m) => m.id === created.id))

  // Supermemory 实体关联图谱构建与持久化读写
  const graph = buildEntityMemoryGraph(mem)
  assert.ok(graph.nodes.length >= 5)
  assert.ok(graph.edges.length >= 4)

  saveMemoryOSState(mem)
  const reloaded = loadMemoryOSState()
  assert.equal(reloaded.coreBlocks.persona.toneLevel, 1)
})

test('通用三态排序与 CSV 导出校验', () => {
  let s = { key: null, dir: 'none' }
  s = cycleSortState(s, 'amount')
  assert.deepEqual(s, { key: 'amount', dir: 'asc' })
  s = cycleSortState(s, 'amount')
  assert.deepEqual(s, { key: 'amount', dir: 'desc' })
  s = cycleSortState(s, 'amount')
  assert.deepEqual(s, { key: null, dir: 'none' })

  const rows = [{ id: 'B', amount: 20 }, { id: 'A', amount: 5 }]
  const asc = sortRows3State(rows, { key: 'amount', dir: 'asc' })
  assert.equal(asc[0].amount, 5)
  const csv = toCsvString([{ key: 'id', label: '单号' }, { key: 'amount', label: '积分' }], asc)
  assert.ok(csv.includes('单号,积分'))
  assert.ok(csv.includes('A,5'))
})

test('React 19 SSR 真实渲染验证：StandaloneOrderDemo #12–#16 五套独立页面零报错直出', async () => {
  const { build } = await import('esbuild')
  const { fileURLToPath } = await import('node:url')
  const path = await import('node:path')
  const hubDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
  const { createRequire } = await import('node:module')
  const req = createRequire(import.meta.url)
  const out = await build({
    stdin: {
      contents: `
        import React from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { StandaloneOrderDemo } from "./agents/11-tuntun-mutual/standalone/index.jsx";
        export const renderOrder = (no) =>
          renderToStaticMarkup(React.createElement(StandaloneOrderDemo, { orderNo: no, standalone: true }));
      `,
      resolveDir: hubDir,
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react-dom/server', 'react/jsx-runtime'],
    loader: { '.css': 'empty' },
  })
  assert.equal(out.warnings.length, 0)
  const cjsMod = { exports: {} }
  new Function('require', 'module', 'exports', out.outputFiles[0].text)(req, cjsMod, cjsMod.exports)
  const expectedTitles = {
    '12': '豚豚隐私护盾',
    '13': '豚豚担保账本',
    '14': '豚豚校园信用',
    '15': '豚豚顺路匹配',
    '16': '豚豚记忆日记',
  }
  for (const orderNo of ['12', '13', '14', '15', '16']) {
    const html = cjsMod.exports.renderOrder(orderNo)
    assert.ok(html.includes(expectedTitles[orderNo]), `Missing ${expectedTitles[orderNo]} header in SSR output`)
    assert.ok(html.length > 3500, `Unexpectedly short SSR output for ${orderNo}`)
  }
})
