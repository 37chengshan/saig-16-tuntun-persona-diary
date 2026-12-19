import React, { useEffect, useState, useRef } from 'react'
import { categories, places, parse, roster, credit } from './engine.js'
import { WALK_MS } from './demo.js'
import { KubaiIcon as Icon } from '../../src/KubaiIcon'
import './flow.css'
import { Progress } from './Progress'

const photo = (kind) =>
  ({
    带饭: 'tuntun-meal',
    取件: 'tuntun-parcel',
    借书: 'tuntun-book',
    带咖啡: 'shop-coffee-800',
  })[kind] || 'campus-walk-800'
const titles = ['带饭', '取件', '借书']
const modes = [
  ['auto', '智能派单'],
  ['manual', '我来选人'],
  ['refund', '超时退回'],
]
const destinations = [
  [86, 60],
  [113, 158],
  [345, 175],
  [286, 59],
  [176, 39],
  [161, 181],
  [367, 77],
  [292, 189],
  [222, 86],
  [383, 134],
  [65, 163],
  [74, 111],
  [35, 90],
  [236, 158],
]
const remaining = (o, now) => Math.max(0, Math.ceil((o.expires - now) / 1000))
const nameOf = (o) =>
  o.helperAccount?.displayName || roster[o.helper]?.name || '顺路同学'
function photoUrl(kind) {
  return '/photos/' + photo(kind) + '.webp'
}

function MapView({ order: o, card, progress, matching, pick }) {
  const ix = places.indexOf(card.place),
    [x, y] = destinations[ix] || [215, 109]
  const id = o?.helper ?? o?.assignedTo ?? o?.pending[0] ?? 1
  const startX = x < 210 ? 352 : 63,
    startY = 46 + (id % 3) * 52
  const points = [
    [startX, startY],
    [startX, 108],
    [x, 108],
    [x, y],
  ]
  const path = 'M' + points.map((pt) => pt.join(' ')).join(' L')
  const pin = useRef(null)
  useEffect(() => {
    const node = pin.current
    if (!node || progress === null) return
    const route = node.previousElementSibling
    const len = route.getTotalLength()
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const update = (f) => {
      const p = route.getPointAtLength(len * f)
      node.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ')')
    }
    update(progress)
    if (reduced || progress >= 1) return
    let frame
    const begin = performance.now()
    function draw(t) {
      const part = Math.min(1, progress + (t - begin) / WALK_MS)
      update(part)
      if (part < 1) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [path, progress])
  return (
    <div className="tf-map" aria-label="校园示意路线">
      <svg
        viewBox="0 0 420 220"
        role="img"
        aria-label={'送往' + (card.place || '待选地点')}
      >
        <rect width="420" height="220" fill="var(--land)" />
        <path
          d="M-15 178Q87 181 114 204T254 229M270 -10Q292 42 424 18"
          stroke="var(--pond)"
          strokeWidth="44"
          fill="none"
        />
        {[
          [20, 23, 96, 52],
          [170, 12, 77, 67],
          [293, 36, 54, 47],
          [224, 154, 85, 45],
          [329, 146, 86, 49],
          [80, 141, 56, 27],
        ].map(([a, b, w, h]) => (
          <rect
            key={a}
            x={a}
            y={b}
            width={w}
            height={h}
            rx="8"
            fill="var(--block)"
          />
        ))}
        <path
          d="M0 108H420M63 0V220M141 0V220M265 0V220M352 0V220M0 29H420M0 188H420"
          fill="none"
          stroke="var(--road)"
          strokeWidth="10"
        />
        <path
          d="M-10 147L108 94L202 116L305 81L432 46"
          fill="none"
          stroke="var(--road)"
          strokeWidth="5"
        />
        {[
          [50, 48, '西区'],
          [206, 51, '图书馆'],
          [277, 179, '教学楼'],
          [370, 50, '东区'],
          [72, 198, '操场'],
        ].map(([a, b, label]) => (
          <text
            key={a}
            x={a}
            y={b}
            fontSize="11"
            textAnchor="middle"
            fill="var(--dim)"
          >
            {label}
          </text>
        ))}
        {!o &&
          ['东门', '图书馆', '教学楼', '二号楼门口', '食堂']
            .filter((label) => label !== card.place)
            .map((label) => {
              const [a, b] = destinations[places.indexOf(label)]
              return (
                <g
                  key={label}
                  role="button"
                  tabIndex={0}
                  aria-label={'选择' + label}
                  onClick={() => pick(label)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') pick(label)
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <circle cx={a} cy={b} r="11" fill="var(--paper)" />
                  <circle cx={a} cy={b} r="5" fill="#478e88" />
                  <text
                    x={a}
                    y={b + 22}
                    textAnchor="middle"
                    fill="var(--ink)"
                    fontSize="10"
                  >
                    {label}
                  </text>
                </g>
              )
            })}
        {matching && (
          <g transform={'translate(' + x + ' ' + y + ')'}>
            {[0, 1, 2].map((i) => (
              <circle
                className="tf-scan"
                key={i}
                r="70"
                style={{ animationDelay: i * 0.36 + 's' }}
              />
            ))}
          </g>
        )}
        {ix >= 0 && (
          <g transform={'translate(' + x + ' ' + y + ')'}>
            <circle r="11" fill="var(--paper)" />
            <circle r="6" fill="#df6537" />
            <rect
              x="-34"
              y="-33"
              width="68"
              height="21"
              rx="6"
              fill="var(--paper)"
            />
            <text
              y="-19"
              fontSize="11"
              fontWeight="600"
              textAnchor="middle"
              fill="var(--ink)"
            >
              {card.place}
            </text>
          </g>
        )}
        {progress !== null && (
          <>
            <path
              d={path}
              stroke="#19877f"
              strokeWidth="3.5"
              strokeLinejoin="round"
              strokeDasharray="6 4"
              fill="none"
            />
            <g ref={pin} data-rider="true">
              <circle
                r="15"
                fill="var(--paper)"
                stroke="#19877f"
                strokeWidth="2"
              />
              <image
                href="/mascot/tuntun-yangtze.png"
                x="-16"
                y="-16"
                width="32"
                height="32"
              />
            </g>
          </>
        )}
      </svg>
      <small>校园示意图</small>
    </div>
  )
}

export function Composer({ card, changeCard, launch, scenes, demo, notify }) {
  const [sentence, setSentence] = useState('')
  const [mode, setMode] = useState('auto')
  const [checks, setChecks] = useState([false, false, false])
  const [pending, setPending] = useState(false)
  const signature = JSON.stringify(card)
  useEffect(() => setChecks([false, false, false]), [signature, mode, demo])
  const update = (key, value) =>
    changeCard({
      ...card,
      [key]: key === 'fee' && value !== '' ? Number(value) : value,
    })
  const allowed = checks.every(Boolean)
  function submit(e) {
    e.preventDefault()
    if (sentence.trim()) return notify('先点「填入」更新订单')
    if (!allowed) return notify('请先确认本单的积分、见面和位置授权')
    if (pending) return
    setPending(true)
    Promise.resolve(
      launch(mode, { pay: checks[0], meet: checks[1], location: checks[2] }),
    ).finally(() => setPending(false))
  }
  return (
    <form className="tf-compose" onSubmit={submit}>
      <div className="tf-scenes">
        {scenes.map((sc, i) => (
          <button
            type="button"
            aria-pressed={card.kind === sc.kind}
            key={sc.key}
            onClick={() => {
              changeCard(parse(sc.text))
              setSentence('')
              notify('已选' + sc.kind + '，可修改时间和地点')
            }}
          >
            <img src={photoUrl(titles[i])} alt="" />
            <span>{sc.title}</span>
          </button>
        ))}
      </div>
      <div className="tf-sentence">
        <Icon name="sparkles" tone="amber" />
        <input
          aria-label="一句话求助"
          placeholder="一句话发单，例如 12 点带饭到东门，5 积分"
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.currentTarget.nextElementSibling.click()
            }
          }}
        />
        <button
          type="button"
          disabled={!sentence.trim()}
          onClick={() => {
            changeCard(parse(sentence))
            setSentence('')
            notify('已填入订单')
          }}
        >
          填入 ↵
        </button>
      </div>
      <div className="tf-fields">
        {[
          ['kind', '事项', categories, 'shopping-bag', 'coral'],
          ['place', '交接点', places, 'map-pin', 'emerald'],
          ['due', '送到时间', null, 'clock', 'sky'],
          ['fee', '跑腿积分', null, 'award', 'amber'],
        ].map(([key, label, list, icon, tone]) => (
          <label key={key} data-patch-key={key}>
            <span>
              <Icon name={icon} tone={tone} size={15} />
              {label}
            </span>
            {list ? (
              <select
                required
                aria-label={label}
                value={card[key]}
                onChange={(e) => update(key, e.target.value)}
              >
                <option value="">请选择</option>
                {list.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            ) : (
              <input
                required
                aria-label={label}
                type={key === 'due' ? 'time' : 'number'}
                min={key === 'fee' ? 1 : undefined}
                max={key === 'fee' ? 50 : undefined}
                placeholder="1–50"
                value={card[key]}
                onChange={(e) => update(key, e.target.value)}
              />
            )}
          </label>
        ))}
      </div>
      <details className="tf-map-picker">
        <summary>从地图选交接点</summary>
        <MapView
          card={card}
          progress={null}
          pick={(place) => update('place', place)}
        />
      </details>
      <div className="tf-choice">
        {modes.slice(0, demo ? 3 : 2).map(([v, label]) => (
          <button
            key={v}
            type="button"
            aria-pressed={v === mode}
            onClick={() => setMode(v)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="tf-consent">
        {[
          '托管' + (card.fee ? ' ' + card.fee + ' 积分' : '积分'),
          '同意见面',
          '公开交接点',
        ].map((l, i) => (
          <label key={i}>
            <input
              type="checkbox"
              checked={checks[i]}
              onChange={() =>
                setChecks((a) => a.map((v, j) => (i === j ? !v : v)))
              }
            />
            {l}
          </label>
        ))}
      </div>
      <div className="tf-end">
        <span>
          {sentence.trim()
            ? '点「填入」更新下方信息'
            : '待发 · ' + (card.place || '待选地点') + ' · ' + (card.due || '待定时间')}
        </span>
        <button className="tf-primary" disabled={pending || !!sentence.trim()}>
          {pending
            ? '发单中…'
            : mode === 'manual'
              ? '发单并选人 →'
              : '确认发单 →'}
        </button>
      </div>
    </form>
  )
}
export function OrderView({
  order: o,
  sim,
  demo,
  requester,
  helper,
  staff,
  me,
  perform,
  sign,
  inspect,
  upload,
  notify,
  openLog,
  newOrder,
}) {
  const [now, time] = useState(Date.now)
  const [uploading, setUploading] = useState(false)
  const [judge, setJudge] = useState(false)
  useEffect(() => setJudge(false), [o.evidenceId])
  const waiting = o.state === '等待接单',
    walking = o.state === '进行中',
    delivered = o.state === '待收货',
    disputed = o.state === '人工复核'
  const matching = waiting && now < o.revealAt
  const reached = walking && demo && now >= o.startedAt + WALK_MS
  const progress = walking
    ? demo
      ? Math.min(1, Math.max(0, (now - o.startedAt) / WALK_MS))
      : null
    : delivered || o.state === '已完成'
      ? 1
      : null
  const card = o.card,
    peer = nameOf(o),
    batch = o.rounds.at(-1) || []
  const title = matching
    ? '智能匹配中'
    : waiting
      ? o.assignedTo
        ? '等待接单'
        : o.mode === 'manual'
          ? '选择顺路同学'
          : '已匹配 ' + o.pending.length + ' 人'
      : walking
        ? reached
          ? '已到达交接点'
          : '正在完成中'
        : delivered
          ? '已送达 · 待签收'
          : disputed
            ? o.evidenceId
              ? '等待裁定'
              : '待上传凭证'
            : o.state
  useEffect(() => {
    if (!waiting && !(walking && demo && !reached)) return
    const id = setInterval(() => time(Date.now()), 100)
    return () => clearInterval(id)
  }, [waiting, walking, demo, reached])
  const candidates = batch.filter((c) => o.pending.includes(c.id))
  const received = candidates.filter(c => sim.inboxes?.[c.id]?.some(msg => {
    const m=msg.params?.message
    return m?.contextId===o.id && m.parts?.[0]?.data?.event==='invite' && m.parts[0].data.to===c.id
  })).length
  const evidence =
    '/api/tuntun/orders/' +
    o.id +
    '/evidence/' +
    o.evidenceId +
    (demo ? '?demo=1' : '')
  const act = (a, who = 0, value = true, msg) => perform(a, who, value, msg)
  return (
    <section className="tf-order" data-waiting={waiting || undefined}>
      <header className="tf-summary">
        <img src={photoUrl(card.kind)} alt="" />
        <div>
          <small>
            {o.id} · {card.kind} · {card.fee} 积分
          </small>
          <h2 aria-live="polite">{title}</h2>
          <span>
            {card.due} 前 · {card.place}
          </span>
        </div>
        <button type="button" onClick={openLog}>
          记录 ↗
        </button>
      </header>
      <Progress order={o} matching={matching} reached={reached} uploading={uploading} />
      <MapView order={o} card={card} progress={progress} matching={matching} />
      {matching ? (
        <div className="tf-stage" role="status">
          <img src="/mascot/tuntun-yangtze.png" alt="" />
          <div>
            <b>已发出 · 正在核对邀请记录…</b>
          </div>
        </div>
      ) : (
        <>
          {waiting && (
            <>
              <div className="tf-end">
                <b>
                  {o.mode === 'refund'
                    ? '无人接单 · ' +
                      remaining(o, now + sim.offset) +
                      ' 秒后退回'
                    : o.mode === 'manual' && !o.assignedTo
                      ? '手动派单 · ' + received + ' 人收到邀请'
                      : '已发出 · ' + received + ' 人收到邀请'}
                </b>
                {demo && o.mode !== 'manual' && (
                  <button
                    onClick={() => act('manual', 0, true, '已暂停自动接单')}
                  >
                    改为手动
                  </button>
                )}
              </div>
              {candidates.map((c, i) => (
                <div
                  className="tf-peer"
                  key={c.id}
                  style={{ animationDelay: i * 50 + 'ms' }}
                >
                  <Icon
                    name={['compass', 'sparkles', 'coffee'][i]}
                    tone={['sky', 'amber', 'coral'][i]}
                    size={24}
                  />
                  <div>
                    <button onClick={() => inspect(c.id)}>
                      {roster[c.id].name} ↗
                    </button>
                    <small>
                      {c.distance} 米 · 空闲 {Math.round(c.free*60)} 分钟 · 意愿 {c.will} · 信用{' '}
                      {credit(sim.history, c.id).exactScore.toFixed(1)}
                    </small>
                  </div>
                  {requester && !o.assignedTo && (
                    <button
                      className="tf-primary"
                      onClick={() =>
                        act('assign', 0, c.id, '已派给' + roster[c.id].name)
                      }
                    >
                      派给TA
                    </button>
                  )}
                  {o.assignedTo === c.id && <span>已指定</span>}
                </div>
              ))}
              {!demo && !requester && o.pending.includes(me) && (
                <div className="tf-actions">
                  <button onClick={() => act('decline', me, true, '已婉拒')}>
                    婉拒
                  </button>
                  <button
                    className="tf-primary"
                    onClick={() =>
                      act('offer', me, true, '已接单，等待对方确认')
                    }
                  >
                    同意帮忙（接单）
                  </button>
                </div>
              )}
              {!o.pending.length && requester && (
                <button
                  className="tf-primary"
                  onClick={() => act('expand', 0, true, '已邀请下一批')}
                >
                  同意公开交接点并扩圈
                </button>
              )}
            </>
          )}
          {o.state === '待双方确认' && (
            <div className="tf-end">
              <b>{peer} 愿意帮忙</b>
              {requester ? (
                <button
                  className="tf-primary"
                  onClick={() => act('confirm', 0, true, '已确认交接')}
                >
                  确认由 {peer} 帮忙
                </button>
              ) : (
                <span>等待求助人确认</span>
              )}
            </div>
          )}
          {walking && (
            <div className="tf-end">
              <div>
                <b>
                  {demo ? peer + '：' : peer + ' · '}{reached ? '我到了，等你交接。' : demo ? '我接了，正在前往' + card.place : '前往' + card.place}
                </b>
                {demo && <progress max="1" value={progress} />}
              </div>
              {(demo || helper) && (
                <button
                  className="tf-primary"
                  disabled={demo && !reached}
                  onClick={() =>
                    act('deliver', o.helper, true, '已送达，等待签收')
                  }
                >
                  已送达
                </button>
              )}
            </div>
          )}
          {delivered && (
            <div className="tf-end">
              <span>
                {peer} 已送达{card.place}
              </span>
              {requester && (
                <button className="tf-primary" onClick={sign}>
                  确认签收并评价
                </button>
              )}
            </div>
          )}
          {(walking || delivered) && (requester || helper) && (
            <button
              className="tf-link"
              onClick={() =>
                act(
                  'dispute',
                  requester ? 0 : me,
                  true,
                  '已发起争议，积分继续冻结',
                )
              }
            >
              发起争议
            </button>
          )}
          {disputed && (
            <div className="tf-proof">
              <strong>
                {o.evidenceId ? '凭证已上传 · 等待裁定' : '请上传交接凭证'}
              </strong>
              <small>仅用虚构材料，请勿上传个人信息</small>
              {o.evidenceId && (
                <a href={evidence} target="_blank" rel="noreferrer">
                  <img src={evidence} alt="交接凭证" />
                  查看凭证 ↗
                </a>
              )}
              {demo && o.evidenceId && <p role="status">模拟裁判正在核对交接记录…</p>}
              {(requester || helper) && !(demo && o.evidenceId) && (
                <label className="tf-primary">
                  {uploading
                    ? '上传中…'
                    : o.evidenceId
                      ? '重新上传'
                      : '上传凭证'}
                  <input
                    type="file"
                    aria-label="上传凭证"
                    disabled={uploading}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={async (e) => {
                      const file = e.target.files[0]
                      e.target.value = ''
                      if (!file) return
                      setUploading(true)
                      try {
                        await upload(file)
                      } catch (error) {
                        notify(error.message)
                      } finally {
                        setUploading(false)
                      }
                    }}
                  />
                </label>
              )}
              {o.evidenceId &&
                !demo && staff &&
                (judge ? (
                  <div className="tf-actions">
                    <button
                      onClick={() =>
                        act('return', 'staff', true, '裁定退回积分')
                      }
                    >
                      裁定退回
                    </button>
                    <button
                      onClick={() => act('release', 'staff', true, '裁定放款')}
                    >
                      裁定放款
                    </button>
                  </div>
                ) : (
                  <button onClick={() => setJudge(true)}>
                    进入裁定
                  </button>
                ))}
            </div>
          )}
          {['已完成', '已退回'].includes(o.state) && (
            <div className="tf-result">
              <h3>
                {demo && o.verdict ? o.log.at(-1) : o.verdict ||
                  (o.state === '已退回' ? o.log.at(-1) : '已放款给' + peer)}
              </h3>
              <strong>{card.fee} 积分</strong>
              {o.reviewText && <p>{o.reviewText}</p>}
              {o.state === '已完成' &&
                [0, o.helper].map((who, i) => (
                  <div key={i} className="tf-end">
                    <span>{i ? peer : '我'}的评价</span>
                    {o.ratings[i] ? (
                      <b>{'★'.repeat(o.ratings[i])}</b>
                    ) : (i ? helper : requester) || demo ? (
                      <span>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            aria-label={n + '星'}
                            onClick={() => act('rate', who, n, '已评价')}
                          >
                            ☆
                          </button>
                        ))}
                      </span>
                    ) : (
                      <span>待评价</span>
                    )}
                  </div>
                ))}
              {requester && (
                <button className="tf-primary" onClick={newOrder}>
                  再发一单 →
                </button>
              )}
            </div>
          )}
        </>
      )}
      {(waiting || o.state === '待双方确认') && requester && (
        <button
          className="tf-link"
          onClick={() => act('cancel', 0, true, '已撤单，积分已退回')}
        >
          撤单并退回 {card.fee} 积分
        </button>
      )}
    </section>
  )
}

export function Feed({ orders, openOrder, messages }) {
  return (
    <section className="tf-feed">
      <h2>{messages ? '消息' : '我的订单'}</h2>
      {!orders.length && (
        <p>{messages ? '收到的邀请和订单进度会出现在这里' : '还没有订单'}</p>
      )}
      {orders
        .slice()
        .reverse()
        .map((o) =>
          messages ? (
            <section key={o.id}>
              <button onClick={() => openOrder(o.id)}>
                {o.id} · {o.card.kind} · {o.card.place} ↗
              </button>
              {o.log
                .slice()
                .reverse()
                .map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
            </section>
          ) : (
            <button
              className="tf-summary"
              key={o.id}
              onClick={() => openOrder(o.id)}
            >
              <img alt="" src={photoUrl(o.card.kind)} />
              <div>
                <b>
                  {o.card.kind} · {o.card.place}
                </b>
                <small>
                  {o.id} · {o.card.due} · {o.card.fee} 积分
                </small>
              </div>
              <span>{o.state} ›</span>
            </button>
          ),
        )}
    </section>
  )
}
