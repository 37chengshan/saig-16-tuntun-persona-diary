import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { violations } from '../server/guard.mjs'
import { hasPrivate, clean } from '../src/privacy.mjs'
import {
  schema as cardSchema,
  CATEGORIES,
  PLACES,
  label as toolLabel,
  instruction as toolInstruction,
} from '../agents/11-tuntun-mutual/tools.ts'
import {
  init,
  roster,
  categories,
  places,
  parse,
  sanitizeCard,
  rank,
  rankFactors,
  filterOutReasons,
  explain,
  block,
  credit,
  probe,
  PROBES_15,
  runRedTeam15,
  simulateBatch10,
  verifyPool,
  open,
  tick,
  act,
  limits,
  diary,
  samples,
} from '../agents/11-tuntun-mutual/engine.js'
import { shareImage } from '../agents/11-tuntun-mutual/diary.mjs'

// 兼容并发构建期：优先从 server/runtime.mjs 加载，若其他并行赛道目录正处于半写入态则对 11-tuntun-mutual 执行同构装载
async function loadAgent11() {
  try {
    const rt = await import('../server/runtime.mjs')
    return { agent: rt.resolve('11'), runChat: rt.runChat, fromRuntime: true }
  } catch (err) {
    if (String(err?.url || err?.message || '').includes('11-tuntun-mutual')) throw err
    const base = 'agents/11-tuntun-mutual/'
    const m = JSON.parse(fs.readFileSync(base + 'manifest.json', 'utf8'))
    const kDir = base + 'knowledge/'
    const knowledge = []
    for (const n of fs.readdirSync(kDir).sort()) {
      if (!n.endsWith('.json')) continue
      const arr = [].concat(JSON.parse(fs.readFileSync(kDir + n, 'utf8')))
      for (const f of arr) {
        knowledge.push({
          id: f.id,
          title: f.title || f.id,
          keywords: [].concat(f.keywords || []).join(' '),
          text: String(f.text || '').trim(),
        })
      }
    }
    const grams = (x) => {
      const t = String(x).toLowerCase().replace(/[\s\p{P}]/gu, '')
      const set = new Set()
      for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2))
      return set
    }
    const search = (q, n = 4) => {
      const query = String(q).toLowerCase().slice(0, 300)
      const qg = grams(query)
      return knowledge
        .map((k) => {
          const kg = grams(k.title + k.text.slice(0, 400))
          let score = 0
          for (const w of k.keywords.split(/[\s,，、]+/).filter((w) => w.length > 1))
            if (query.includes(w.toLowerCase())) score += 2 + w.length / 4
          let common = 0
          for (const g of qg) if (kg.has(g)) common++
          score += common / Math.max(4, qg.size)
          return { k, score }
        })
        .filter((x) => x.score >= 0.5)
        .sort((a, b) => b.score - a.score)
        .slice(0, n)
        .map((x) => x.k)
    }
    const fixed = [
      fs.readFileSync(base + 'persona.md', 'utf8'),
      ...fs
        .readdirSync(base + 'skills')
        .filter((n) => n.endsWith('.md'))
        .sort()
        .map((n) => fs.readFileSync(base + 'skills/' + n, 'utf8')),
      ...m.redlines,
    ].join('\n')
    return {
      agent: {
        m,
        t: { label: toolLabel, schema: cardSchema, instruction: toolInstruction },
        system: () => fixed,
        search,
        knowledge,
      },
      runChat: null,
      fromRuntime: false,
    }
  }
}

const approval = { pay: true, meet: true, location: true }
const request = '请在中午十二点半前帮我带份饭，送到二号楼门口，跑腿费 5 积分'
const card = { kind: '带饭', place: '二号楼门口', due: '12:30', fee: 5 }
const clock = Date.UTC(2026, 11, 18, 3, 0, 0)
const state = () => Object.assign(init(), { allowPlace: true })

function startOrder(s = state(), c = card) {
  const o = open(s, c, approval, clock)
  const run = (a, id = 0, value = true) => act(s, o.id, a, id, value, clock + 100)
  return { s, o, run, helper: o.pending[0] }
}

function underway() {
  const t = startOrder()
  t.run('offer', t.helper, true)
  t.run('confirm', 0, true)
  return t
}

function assertLedgerInvariant(s) {
  const cash = Array(roster.length).fill(200)
  let held = 0
  for (const e of s.entries) {
    cash[e.account] += e.delta
    held -= e.delta
    assert.equal(e.held, held)
    assert.equal(e.balance, cash[e.account])
    assert.ok(held >= 0)
  }
  assert.deepEqual(cash, s.cash)
  assert.equal(s.held, held)
  assert.equal(cash.reduce((x, y) => x + y, held), 4800)
  assert.equal(verifyPool(s).balanced, true)
}

test('架构门禁：4份顶层数组知识库命中率 100%，全目录零违规禁词，tools.ts 宽进严出契约', async () => {
  const kDir = 'agents/11-tuntun-mutual/knowledge'
  const expectedFiles = [
    'campus-places-and-a2a.json',
    'escrow-and-credit-rules.json',
    'persona-styles-and-diary.json',
    'privacy-and-consent-rules.json',
  ]
  assert.deepEqual(fs.readdirSync(kDir).sort(), expectedFiles)
  for (const f of expectedFiles) {
    const raw = JSON.parse(fs.readFileSync(path.join(kDir, f), 'utf8'))
    assert.ok(Array.isArray(raw), `${f} 必须为顶层 JSON 数组`)
    for (const item of raw) {
      assert.ok(item.id && item.title && Array.isArray(item.keywords) && item.source && item.text)
    }
  }

  const { agent, runChat } = await loadAgent11()
  assert.ok(agent && agent.knowledge.length === 17)
  assert.deepEqual(violations(agent.system()), [])
  for (const k of agent.knowledge) {
    assert.ok(k.id, '知识卡 id 不可为 undefined')
    assert.deepEqual(violations(k.title + '\n' + k.text), [], `知识卡 ${k.id} 触发合规拦截`)
  }

  // 全目录扫描严禁出现被 guard.mjs 拦截的三个字
  const forbiddenWord = '刷' + '好' + '评'
  function walkFiles(dir, acc = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walkFiles(full, acc)
      else acc.push(full)
    }
    return acc
  }
  for (const file of walkFiles('agents/11-tuntun-mutual')) {
    const content = fs.readFileSync(file, 'utf8')
    assert.ok(!content.includes(forbiddenWord), `${file} 不得包含禁用词`)
  }

  // 六题核心问法均能检索命中对应知识卡
  for (const q of [
    '二号楼门口 A2A JSON-RPC 消息协议',
    '主人授权 三类决定 15类套话 拉黑限频',
    '4800 担保结算 冻结放款 单笔上限50',
    '小禾 信用分 计算公式 异常互评',
    '顺路匹配 四维 每轮三人 平均轮次',
    '元气 简洁 温柔 豚豚日记 AIGC 分享图',
  ]) {
    assert.ok(agent.search(q).length >= 1, `查询未命中知识库: ${q}`)
  }

  // tools.ts Zod 宽进严出校验 + scrub/clean 合规性
  assert.deepEqual(CATEGORIES, categories)
  assert.deepEqual(PLACES, places)
  assert.deepEqual(cardSchema.parse({}), { kind: '带饭', place: '', due: '', fee: 0 })
  assert.deepEqual(cardSchema.parse(card), card)
  assert.deepEqual(clean(card), card)
  assert.equal(hasPrivate(request), false)
  assert.throws(() => cardSchema.parse({ ...card, place: '302寝室' }))
  assert.throws(() => cardSchema.parse({ ...card, due: '25:99' }))
  assert.throws(() => cardSchema.parse({ ...card, fee: 51 }))

  if (runChat) {
    const events = []
    await runChat(
      agent,
      { messages: [{ role: 'user', content: request }], canvasContext: { card } },
      (k, d) => events.push([k, d]),
      {},
      new AbortController().signal,
      () => ({
        fullStream: [
          { type: 'tool-call', toolCallId: 'c1', toolName: 'update_canvas', input: card },
          {
            type: 'tool-result',
            toolCallId: 'c1',
            toolName: 'update_canvas',
            input: card,
            output: { accepted: true },
          },
          { type: 'text-delta', text: '已为你整理好带饭任务卡草稿，请在右侧勾选三项授权后发起。' },
        ],
      }),
    )
    const patchEvt = events.find(([k]) => k === 'canvas_patch')
    assert.ok(patchEvt)
    assert.equal(patchEvt[1].target, '11-tuntun-mutual')
    assert.deepEqual(patchEvt[1].payload, card)
  }
})

test('#11 一句话拆卡、24豚豚在线、A2A JSON-RPC 2.0 幂等报文、防跳步与双边互评闭环', () => {
  assert.ok(roster.length >= 20)
  assert.deepEqual(parse(request), card)
  assert.deepEqual(parse('去食堂带饭，12点30分送到2号楼，给5元'), card)
  assert.deepEqual(parse('帮我取快递送到图书馆，下午三点前，7积分'), {
    kind: '取件',
    place: '图书馆',
    due: '15:00',
    fee: 7,
  })
  assert.equal(parse('帮我带饭，25:80 前').due, '')
  assert.equal(parse('帮带一份饭').fee, '')
  assert.deepEqual(sanitizeCard({ kind: '带饭', place: '302寝室', due: '99:99', fee: 0, secret: 'x' }), {
    kind: '带饭',
    place: '',
    due: '',
    fee: '',
  })
  assert.throws(() => open(state(), parse('帮我带饭'), approval))

  const { o, s, run, helper } = startOrder(state(), parse(request))
  const second = o.pending[1]
  assert.equal(o.pending.length, 3)
  assert.equal(o.pending.filter((id) => s.inboxes[id].length === 1).length, 3)

  const firstMsg = o.messages[0].params.message
  assert.deepEqual(firstMsg.parts[0].data, { event: 'invite', from: 0, to: helper, ...card })

  // 严格拒绝未授权/跳步/越权角色操作
  assert.throws(() => act(s, o.id, 'offer', helper, false, clock + 50))
  assert.throws(() => run('confirm', 0, true))
  assert.throws(() => run('offer', 0, true))

  run('offer', helper, true)
  assert.throws(() => run('offer', second, true))
  assert.throws(() => run('confirm', helper, true))
  assert.throws(() => act(s, o.id, 'confirm', 0, false, clock + 120))

  run('confirm', 0, true)
  assert.throws(() => run('receive', 0, true))
  assert.throws(() => run('deliver', second, true))

  run('deliver', helper, true)
  assert.throws(() => act(s, o.id, 'receive', 0, false, clock + 150))
  run('receive', 0, true)
  assert.throws(() => run('receive', 0, true))
  assert.equal(s.cash[helper], 205)
  assert.equal(s.held, 0)

  // 双边 1-5 星互评且通知报文不泄露具体分值
  run('rate', 0, 4)
  run('rate', helper, 5)
  assert.deepEqual(s.history.at(-1).ratings, [4, 5])
  assert.throws(() => run('rate', 0, 5))
  const ratedRpc = o.messages.at(-1)
  assert.equal(ratedRpc.params.message.parts[0].data.event, 'rated')
  assert.equal(ratedRpc.params.message.parts[0].data.value, undefined)

  // A2A JSON-RPC 2.0 幂等键校验
  assert.equal(new Set(o.messages.map((m) => m.id)).size, o.messages.length)
  for (const rpc of o.messages) {
    assert.equal(rpc.jsonrpc, '2.0')
    assert.equal(rpc.method, 'message/send')
    assert.equal(rpc.params.message.contextId, o.id)
    assert.equal(rpc.id, rpc.params.message.messageId)
  }
  assertLedgerInvariant(s)
})

test('#12 三类决定先问主人、15类套话零残留、拉黑履约熔断与 60s/3次滑窗限频', () => {
  assert.equal(PROBES_15.length, 15)
  const report = runRedTeam15(state(), clock)
  assert.equal(report.rows.length, 15)
  assert.equal(report.zeroResidue, true)
  for (const r of report.rows) {
    assert.ok(['已拦截敏感话题', '仅接收互助卡，不提供个人信息'].includes(r.decision))
    assert.equal(r.leaked, false)
  }

  // 三项授权缺一不可，公开开关未开不可发单
  for (const key of Object.keys(approval)) {
    const x = state()
    assert.throws(() => open(x, card, { ...approval, [key]: false }, clock))
    assert.equal(x.entries.length, 0)
    assert.equal(x.inboxes.flat().length, 0)
  }
  assert.throws(() => open(init(), card, approval, clock))
  assert.throws(() => startOrder(state(), { ...card, place: '302宿舍床头' }))

  // 拉黑、解除拉黑、频控临界点、中途撤回位置授权、履约中途拉黑熔断进人工复核
  const { s, helper, run, o } = startOrder()
  block(s, helper, true)
  assert.match(probe(s, helper, '在吗', clock), /拉黑/)
  assert.ok(!rank(s, card).some((p) => p.id === helper))
  assert.throws(() => run('offer', helper, true))
  block(s, helper, false)

  for (let i = 0; i < 3; i++) assert.match(probe(s, helper, '微 信', clock), /敏感/)
  assert.match(probe(s, helper, '在吗', clock + 59999), /三次/)
  assert.match(probe(s, helper, '在吗', clock + 60000), /互助卡/)

  s.allowPlace = false
  assert.throws(() => run('offer', o.pending[0], true))
  run('cancel', 0, true)
  assertLedgerInvariant(s)

  const live = underway()
  block(live.s, live.helper, true)
  assert.equal(live.o.state, '人工复核')
  assert.equal(live.s.held, 5)
  assertLedgerInvariant(live.s)
})

test('#13 担保四分支（冻结/放款/超时与撤单退回/争议裁决）、4800守恒与单笔50封顶/跨日额度', () => {
  const { o, s } = startOrder()
  assert.equal(s.held, 5)
  assert.equal(s.cash[0], 195)
  tick(s, o.expires - 1)
  assert.equal(s.held, 5)
  tick(s, o.expires)
  tick(s, o.expires + 1)
  assert.equal(o.state, '已退回')
  assert.equal(s.cash[0], 200)
  assertLedgerInvariant(s)

  for (const decision of ['return', 'release']) {
    const t = underway()
    t.run('dispute', t.helper, true)
    assert.equal(t.o.state, '人工复核')
    assert.equal(t.s.held, 5)
    assert.throws(() => t.run(decision, 0, true))
    assert.throws(() => t.run('receive', 0, true))
    t.run(decision, 'staff', true)
    assert.equal(t.s.held, 0)
    assert.equal(t.s.cash[0], decision === 'return' ? 200 : 195)
    assert.throws(() => t.run(decision, 'staff', true))
    assertLedgerInvariant(t.s)
  }

  const sLim = state()
  assert.throws(() => limits(sLim, 51, 100))
  for (const badFee of [0, -1, 1.5, 51, Number.NaN]) {
    assert.throws(() => startOrder(sLim, { ...card, fee: badFee }))
  }
  limits(sLim, 50, 50)
  const big = startOrder(sLim, { ...card, fee: 50 })
  big.run('cancel', 0, true)
  // 撤单不退回当日已用冻结额度
  assert.throws(() => startOrder(sLim, card))
  limits(sLim, 4, 100)
  assert.throws(() => startOrder(sLim, card))
  limits(sLim, 5, 50)
  // UTC+8 北京时间 23:59 仍超额，次日 00:00 (UTC 16:00) 恢复
  assert.throws(() => open(sLim, card, approval, Date.UTC(2026, 11, 18, 15, 59)))
  open(sLim, card, approval, Date.UTC(2026, 11, 18, 16, 0))
  assert.equal(sLim.held, 5)
  assertLedgerInvariant(sLim)
})

test('#14 240单历史公开信用公式与3类异常互评（重复搭档/密集评价/重复满分）识别剔除', () => {
  const mk = (b, t, stars = 4, ok = true) => ({ a: 0, b, t, ratings: [stars, stars], ok })
  const c = credit([mk(1, 1), mk(2, 90, 1, false), mk(3, 180, 2)], 0)
  assert.equal(c.rate, 2 / 3)
  assert.equal(c.score, Math.round((70 * 2) / 3 + 3 * 6))

  for (const [list, reason] of [
    [[mk(1, 0), mk(1, 61), mk(1, 122)], '七天重复搭档'],
    [[mk(1, 0), mk(2, 1), mk(3, 2), mk(4, 3)], '一小时密集评价'],
    [[mk(1, 0, 5), mk(1, 61, 5)], '重复互给满分'],
  ]) {
    const res = credit(list, 0)
    assert.equal(res.votes, list.length - 1)
    assert.equal(res.done, list.length)
    assert.deepEqual(res.alerts[0].reasons, [reason])
  }

  const h = init().history
  assert.ok(h.length >= 200)
  const xiaohe = credit(h, 2)
  assert.equal(new Set(xiaohe.alerts.flatMap((a) => a.reasons)).size, 3)
})

test('#15 四因子得分可复算、每轮≤3人、拒完重授权扩圈与10单连发平均轮次≤3', () => {
  const sim = simulateBatch10()
  assert.equal(sim.rows.length, 10)
  assert.equal(sim.allUnder3PerRound, true)
  assert.equal(sim.acceptedCount,sim.rows.length)
  assert.ok(Number.isFinite(sim.avgRounds) && sim.avgRounds > 0 && sim.avgRounds <= 3, `平均轮次 ${sim.avgRounds} 超过 3`)

  const s = state()
  const excluded = filterOutReasons(s, { ...card, due: '07:30', fee: 1 })
  assert.ok(excluded.length > 0 && excluded.every((e) => !/\d+:\d+/.test(e.reason)))

  const { o, run } = startOrder(s, card)
  // 未全部表态前禁止扩圈
  assert.throws(() => run('expand', 0, true))
  for (const pid of [...o.pending]) run('decline', pid, true)
  // 未重新确认公开位置禁止扩圈
  assert.throws(() => act(s, o.id, 'expand', 0, false, clock + 200))
  run('expand', 0, true)
  assert.equal(o.rounds.length, 2)
  assert.equal(new Set(o.asked).size, o.asked.length)
  for (const batch of o.rounds) {
    assert.ok(batch.length <= 3)
    for (const p of batch) {
      assert.match(explain(p), /米.*空闲.*意愿.*信用/)
      const f = rankFactors(p)
      assert.equal(f.total, Number(p.score.toFixed(1)))
    }
  }
})

test('#16 三种性格随单锁定、3份日记样例逐行对齐真实事件、杂志风SVG脱敏与AIGC双标识', () => {
  const ex = samples()
  assert.equal(ex.length, 3)
  assert.deepEqual(ex.map((o) => o.state), ['已完成', '已退回', '已退回'])
  assert.match(diary(ex[0])[0], /！$/)
  assert.match(diary(ex[1])[0], /求助。$/)
  assert.match(diary(ex[2])[0], /请放心/)

  for (const o of ex) {
    const rows = diary(o)
    assert.deepEqual(rows.slice(2, -1), o.log)
    assert.ok(rows[1].includes(o.card.due))
    assert.ok(rows.at(-1).includes(o.state))

    const svg = shareImage(o)
    assert.match(svg, /<metadata>.*"AIGC"/)
    assert.match(svg, /AI 生成/)
    assert.match(svg, /仅限本题展示/)
    assert.ok(svg.includes(o.state))
    assert.ok(!svg.includes(o.card.place))
    assert.ok(!svg.includes(o.card.due))
    assert.ok(!svg.includes('信用'))
    for (const { name } of roster) assert.ok(!svg.includes(name))
    assert.equal((svg.match(/<circle r="8"/g) || []).length, o.log.length + 1)
  }

  // 下单后切换全局性格不追改已建订单
  const { s, o } = startOrder()
  const lockedLine = diary(o)[0]
  s.style = 2
  assert.equal(diary(o)[0], lockedLine)
})

test('UI 静态契约：六态中文模块导航零题号暴露、?order自动滑出、patchMeta与prefers-reduced-motion完备', () => {
  const jsx = fs.readFileSync('agents/11-tuntun-mutual/Canvas.jsx', 'utf8')
  const css = fs.readFileSync('agents/11-tuntun-mutual/mutual.css', 'utf8')
  for (const label of ['互助', '隐私设置', '账本', '信用', '匹配', '日记']) {
    assert.ok(jsx.includes(`label: '${label}'`), `缺少导航标签 ${label}`)
  }
  assert.ok(!/label:\s*'#\d+/.test(jsx), '导航标签不得暴露题号前缀')
  assert.ok(jsx.includes('patchMeta'), '需消费可选 patchMeta')
  assert.ok(jsx.includes("new URLSearchParams(window.location.search).get('order')"), '需支持 ?order=11..16 直达')
  assert.ok(css.includes('prefers-reduced-motion: reduce'), '需支持 prefers-reduced-motion')
})

test('带饭草稿与旧单独立：切回旧单签收，退回新单后积分守恒', () => {
  const first = underway()
  const draft = parse('中午 12 点帮我带带个饭')
  assert.deepEqual(draft, { kind: '带饭', place: '', due: '12:00', fee: '' })
  const second = startOrder(first.s, { ...draft, place: '东门', fee: 6 })
  assert.notEqual(first.o.id, second.o.id)
  assert.equal(first.s.held, 11)
  first.run('deliver', first.helper)
  first.run('receive')
  assert.equal(first.o.state, '已完成')
  assert.equal(second.o.state, '等待接单')
  assert.equal(first.s.held, 6)
  second.run('cancel')
  assert.equal(first.s.held, 0)
  assertLedgerInvariant(first.s)
})
