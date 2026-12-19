import React, { useState, useMemo } from 'react'
import { KubaiIcon } from '../../../src/KubaiIcon'
import {
  CAMPUS_SPATIAL_NODES,
  CAMPUS_ROAD_EDGES,
  matchCampusRoutes,
  createEscrowOrder,
} from './memoryStore.mjs'

export function Demo15RouteMatch({ routeState, updateSuite, sharedUser }) {
  const originId = routeState.originId || 'canteen_1'
  const destId = routeState.destId || 'b2_gate'
  const dueTime = routeState.dueTime || '12:30'
  const maxDetourMeters = routeState.maxDetourMeters ?? 220

  const [selectedPeerId, setSelectedPeerId] = useState(null)
  const [clickPickMode, setClickPickMode] = useState('dest') // 'origin' | 'dest'
  const [trialBanner, setTrialBanner] = useState('')

  const matchResult = useMemo(
    () =>
      matchCampusRoutes({
        originId,
        destId,
        dueTime,
        maxDetourMeters,
      }),
    [originId, destId, dueTime, maxDetourMeters],
  )

  const nodeMap = useMemo(
    () => Object.fromEntries(CAMPUS_SPATIAL_NODES.map((n) => [n.id, n])),
    [],
  )

  const activePeer =
    matchResult.candidates.find((c) => c.peerId === selectedPeerId) ||
    matchResult.candidates[0] ||
    null

  const patchRouteParam = (key, val) => {
    setTrialBanner('');setSelectedPeerId(null)
    updateSuite((draft) => {
      draft.route[key] = val
    })
  }

  const handleMapNodeClick = (nodeId) => {
    if (clickPickMode === 'origin') {
      if (nodeId !== destId) patchRouteParam('originId', nodeId)
      setClickPickMode('dest')
    } else {
      if (nodeId !== originId) patchRouteParam('destId', nodeId)
      setClickPickMode('origin')
    }
  }

  const handleLaunchTrialOrder = (candidate) => {
    if (!candidate) return
    if (!candidate.withinDetourLimit || !candidate.timeOverlapPct) return setTrialBanner('不满足绕行或时间限制，请重新选择')
    const now = new Date()
    const p = (n) => String(n).padStart(2, '0')
    const timeStr = `${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`
    const routeLabel = `${matchResult.origin.name} → ${matchResult.dest.name}`

    try {
    updateSuite((draft) => {
      draft.route.seq = (draft.route.seq || 102) + 1
      const trialId = `RTM-${draft.route.seq}`
      draft.route.trialOrders.unshift({
        trialId,
        peerName: candidate.name,
        routeLabel,
        detourMeters: candidate.detourMeters,
        score: candidate.compositeScore,
        dueTime,
        createdAt: timeStr,
      })
      // 同步在共享 #13 担保账本生成一笔真实 5 积分托管试单，串联整套 #11–#16 演示
      const reqName = draft.ledger.balances[sharedUser?.displayName] != null ? sharedUser.displayName : '小满'
      if (reqName === candidate.name) throw Error('不能向自己派单')
      const escrow = createEscrowOrder(draft.ledger, {
          requester: reqName,
          helper: candidate.name,
          amount: 5,
          note: `顺路试单 ${routeLabel} (绕行+${candidate.detourMeters}m)`,
        })
      draft.route.trialOrders[0].escrowId=escrow.orderId
    })
    } catch (error) {setTrialBanner(error.message);return}
    setTrialBanner(`已向 ${candidate.name} 发起顺路试单（绕行 +${candidate.detourMeters}m · 匹配分 ${candidate.compositeScore}），并同步写入 #13 担保账本`)
  }

  return (
    <div className={`saig-st-shell ${activePeer ? 'has-inspector' : ''}`}>
      {/* 左轨 200px：起终点参数控制 + 实时重排顺路榜单 */}
      <aside className="saig-st-rail" aria-label="路线参数与顺路榜">
        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>我的互助路线</span>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 3 }}>
              我的起点（取物点）
            </label>
            <select
              className="saig-st-select"
              value={originId}
              onChange={(e) => patchRouteParam('originId', e.target.value)}
            >
              {CAMPUS_SPATIAL_NODES.map((n) => (
                <option key={n.id} value={n.id} disabled={n.id === destId}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 3 }}>
              我的终点（交接点）
            </label>
            <select
              className="saig-st-select"
              value={destId}
              onChange={(e) => patchRouteParam('destId', e.target.value)}
            >
              {CAMPUS_SPATIAL_NODES.map((n) => (
                <option key={n.id} value={n.id} disabled={n.id === originId}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 3 }}>
              期望送达截止时间
            </label>
            <input
              type="time"
              className="saig-st-input saig-st-mono"
              value={dueTime}
              onChange={(e) => patchRouteParam('dueTime', e.target.value || '12:30')}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
              <span style={{ color: 'var(--st-ink-3)' }}>最大绕行阈值</span>
              <strong className="saig-st-mono" style={{ color: 'var(--st-accent)' }}>
                {maxDetourMeters}m
              </strong>
            </div>
            <input
              type="range"
              min={50}
              max={500}
              step={10}
              value={maxDetourMeters}
              onChange={(e) => patchRouteParam('maxDetourMeters', Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--st-accent)' }}
              aria-label="最大可接受绕行米数"
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--st-ink-3)' }}>
              <span>50m</span>
              <span>250m</span>
              <span>500m</span>
            </div>
          </div>
        </div>

        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>实时顺路榜单</span>
            <span className="saig-st-mono">
              {matchResult.qualifiedCount}/{matchResult.candidates.length}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {matchResult.candidates.map((cand, idx) => {
              const selected = activePeer?.peerId === cand.peerId
              return (
                <button
                  key={cand.peerId}
                  type="button"
                  className={`saig-st-nav-btn ${selected ? 'is-selected' : ''}`}
                  style={{ opacity: cand.withinDetourLimit ? 1 : 0.48, height: 32 }}
                  onClick={() => setSelectedPeerId(cand.peerId)}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {idx + 1}. {cand.name} (+{cand.detourMeters}m)
                  </span>
                  <span className="saig-st-mono" style={{ fontSize: 11 }}>
                    {cand.compositeScore}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </aside>

      {/* 中间主画布：江城校园空间路线匹配图 + 匹配矩阵 */}
      <main className="saig-st-main">
        <section className="saig-st-pane">
          <div className="saig-st-pane-head">
            <h2 className="saig-st-pane-title">
              <KubaiIcon name="compass" size={15} tone="sky" />
              <span>江城校区二维几何顺路匹配画布</span>
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="saig-st-badge saig-st-mono">
                直线 {matchResult.directMeters}m · 阈值 ≤ {maxDetourMeters}m
              </span>
              <span className="saig-st-badge is-ok">
                点选地标可切换{clickPickMode === 'origin' ? '起点' : '终点'}
              </span>
            </div>
          </div>

          <div className="saig-st-canvas-frame">
            <svg
              viewBox="0 0 620 368"
              width="100%"
              height="336"
              role="img"
              aria-label="江城校园顺路空间路线图"
              style={{ display: 'block' }}
            >
              <defs>
                <pattern id="saigMapGrid" width="28" height="28" patternUnits="userSpaceOnUse">
                  <path d="M 28 0 L 0 0 0 28" fill="none" stroke="var(--st-line)" strokeWidth="0.7" />
                </pattern>
                <marker id="arrowUser" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--st-accent)" />
                </marker>
                <marker id="arrowPeer" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--st-ok)" />
                </marker>
              </defs>

              <rect width="620" height="368" fill="url(#saigMapGrid)" />

              {/* 校区片区淡水印标签 */}
              <text x="108" y="34" fontSize="11" fontWeight="600" fill="var(--st-ink-3)" textAnchor="middle">
                西生活区
              </text>
              <text x="310" y="34" fontSize="11" fontWeight="600" fill="var(--st-ink-3)" textAnchor="middle">
                教学核心区
              </text>
              <text x="505" y="34" fontSize="11" fontWeight="600" fill="var(--st-ink-3)" textAnchor="middle">
                东生活区
              </text>

              {/* 校园道路线框底图 */}
              {CAMPUS_ROAD_EDGES.map(([aid, bid]) => {
                const a = nodeMap[aid]
                const b = nodeMap[bid]
                if (!a || !b) return null
                return (
                  <line
                    key={`${aid}-${bid}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="var(--st-line-strong)"
                    strokeWidth="1.2"
                  />
                )
              })}

              {/* 选中顺路同学的原始路线 + 接驳虚线 */}
              {activePeer && (
                <g>
                  {/* 同学原出行向量 */}
                  <line
                    x1={activePeer.coords.pStart.x}
                    y1={activePeer.coords.pStart.y - 4}
                    x2={activePeer.coords.pEnd.x}
                    y2={activePeer.coords.pEnd.y - 4}
                    stroke="var(--st-ok)"
                    strokeWidth="2.4"
                    markerEnd="url(#arrowPeer)"
                  />
                  {/* 同学起点→我的起点，我的终点→同学终点 绕行衔接虚线 */}
                  <polyline
                    points={`${activePeer.coords.pStart.x},${activePeer.coords.pStart.y} ${matchResult.origin.x},${matchResult.origin.y} ${matchResult.dest.x},${matchResult.dest.y} ${activePeer.coords.pEnd.x},${activePeer.coords.pEnd.y}`}
                    fill="none"
                    stroke="var(--st-ok)"
                    strokeWidth="1.4"
                    strokeDasharray="4 4"
                    opacity="0.75"
                  />
                </g>
              )}

              {/* 我的互助需求路径 */}
              <line
                x1={matchResult.origin.x}
                y1={matchResult.origin.y + 3}
                x2={matchResult.dest.x}
                y2={matchResult.dest.y + 3}
                stroke="var(--st-accent)"
                strokeWidth="2.8"
                markerEnd="url(#arrowUser)"
              />

              {/* 10 个校园地标节点 */}
              {CAMPUS_SPATIAL_NODES.map((node) => {
                const isOrigin = node.id === originId
                const isDest = node.id === destId
                const isPeerEndpoint =
                  activePeer && (node.id === activePeer.fromId || node.id === activePeer.toId)
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => handleMapNodeClick(node.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    {(isOrigin || isDest) && (
                      <circle
                        r="15"
                        fill="var(--st-accent-soft)"
                        stroke="var(--st-accent)"
                        strokeWidth="1.2"
                      />
                    )}
                    <circle
                      r={isOrigin || isDest ? 7 : isPeerEndpoint ? 6 : 4.5}
                      fill={
                        isOrigin || isDest
                          ? 'var(--st-accent)'
                          : isPeerEndpoint
                            ? 'var(--st-ok)'
                            : 'var(--st-surface)'
                      }
                      stroke={
                        isOrigin || isDest
                          ? 'var(--st-accent)'
                          : isPeerEndpoint
                            ? 'var(--st-ok)'
                            : 'var(--st-ink-2)'
                      }
                      strokeWidth="1.6"
                    />
                    <text
                      y="20"
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight={isOrigin || isDest ? '600' : '500'}
                      fill={isOrigin || isDest ? 'var(--st-accent)' : 'var(--st-ink)'}
                    >
                      {isOrigin ? `[起] ${node.name}` : isDest ? `[终] ${node.name}` : node.name}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 14, fontSize: 11.5, color: 'var(--st-ink-2)' }}>
              <span>
                <strong style={{ color: 'var(--st-accent)' }}>━━▶</strong> 我的需求：{matchResult.origin.name} → {matchResult.dest.name}
              </span>
              {activePeer && (
                <span>
                  <strong style={{ color: 'var(--st-ok)' }}>━━▶</strong> {activePeer.name}路线：{activePeer.fromName} → {activePeer.toName}（绕行 +{activePeer.detourMeters}m）
                </span>
              )}
            </div>
            {activePeer && (
              <button
                type="button"
                className="saig-st-btn saig-st-btn-accent"
                onClick={() => handleLaunchTrialOrder(activePeer)}
              >
                与 {activePeer.name} 一键发起匹配试单
              </button>
            )}
          </div>

          {trialBanner && (
            <div className="saig-st-notice" style={{ marginTop: 10, color: 'var(--st-ok)' }}>
              <span>{trialBanner}</span>
            </div>
          )}
        </section>

        {/* 底部：顺路几何计算排行明细表 */}
        <section className="saig-st-pane">
          <div className="saig-st-pane-head">
            <h2 className="saig-st-pane-title">
              <span>在线同学空间向量评分明细</span>
            </h2>
            <span className="saig-st-badge saig-st-mono">
              已创建试单 {routeState.trialOrders?.length || 0} 笔
            </span>
          </div>

          <div className="saig-st-table-wrap">
            <table className="saig-st-table">
              <thead>
                <tr>
                  <th>排名 / 同学</th>
                  <th>出行起止路线</th>
                  <th>在线时间窗</th>
                  <th style={{ textAlign: 'right' }}>绕行增量</th>
                  <th style={{ textAlign: 'right' }}>方向夹角相似度</th>
                  <th style={{ textAlign: 'right' }}>时间窗重合度</th>
                  <th style={{ textAlign: 'right' }}>综合匹配分</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {matchResult.candidates.map((cand, idx) => {
                  const selected = activePeer?.peerId === cand.peerId
                  return (
                    <tr
                      key={cand.peerId}
                      className={selected ? 'is-selected' : ''}
                      style={{ cursor: 'pointer', opacity: cand.withinDetourLimit ? 1 : 0.52 }}
                      onClick={() => setSelectedPeerId(cand.peerId)}
                    >
                      <td>
                        <strong>#{idx + 1} {cand.name}</strong>
                      </td>
                      <td>
                        {cand.fromName} → {cand.toName}
                      </td>
                      <td className="saig-st-mono">
                        {cand.depart}–{cand.arrive}
                      </td>
                      <td className="saig-st-mono" style={{ textAlign: 'right' }}>
                        <span className={`saig-st-badge ${cand.withinDetourLimit ? 'is-ok' : 'is-warn'}`}>
                          +{cand.detourMeters}m
                        </span>
                      </td>
                      <td className="saig-st-mono" style={{ textAlign: 'right' }}>
                        {cand.angleSimilarity}% ({cand.angleDeg}°)
                      </td>
                      <td className="saig-st-mono" style={{ textAlign: 'right' }}>
                        {cand.timeOverlapPct}%
                      </td>
                      <td className="saig-st-mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {cand.compositeScore}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="saig-st-btn saig-st-btn-sm"
                          onClick={() => handleLaunchTrialOrder(cand)}
                        >
                          发起试单
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* 右侧 280px Figma Inspector */}
      {activePeer && (
        <aside className="saig-st-inspector" aria-label="顺路空间向量检查器">
          <div className="saig-st-ins-head">
            <h3 className="saig-st-ins-title">路线检查器 · {activePeer.name}</h3>
            <span className={`saig-st-badge ${activePeer.withinDetourLimit ? 'is-ok' : 'is-warn'}`}>
              {activePeer.withinDetourLimit ? '阈值内顺路' : '超出绕行阈值'}
            </span>
          </div>

          <div className="saig-st-kv-list">
            <div className="saig-st-kv-row">
              <span>行程事由</span>
              <strong>{activePeer.taskTag}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>原路线长</span>
              <strong className="saig-st-mono">{activePeer.peerBaseMeters} m</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>带单总长</span>
              <strong className="saig-st-mono">{activePeer.peerViaMeters} m</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>绕行增量 Δd</span>
              <strong className="saig-st-mono" style={{ color: 'var(--st-accent)' }}>
                +{activePeer.detourMeters} m
              </strong>
            </div>
            <div className="saig-st-kv-row">
              <span>方向夹角相似度</span>
              <strong className="saig-st-mono">
                {activePeer.angleSimilarity}% (夹角 {activePeer.angleDeg}°)
              </strong>
            </div>
            <div className="saig-st-kv-row">
              <span>时间窗重合度</span>
              <strong className="saig-st-mono">{activePeer.timeOverlapPct}%</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>互助信用分</span>
              <strong className="saig-st-mono">{activePeer.credit}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>综合顺路得分</span>
              <strong className="saig-st-mono" style={{ fontSize: 15, color: 'var(--st-ok)' }}>
                {activePeer.compositeScore}
              </strong>
            </div>
          </div>

          {routeState.trialOrders?.length > 0 && (
            <div>
              <div className="saig-st-sec-label" style={{ marginBottom: 6 }}>
                <span>最近发起试单</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {routeState.trialOrders.slice(0, 3).map((t) => (
                  <div key={t.trialId} className="saig-st-notice" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                      <strong className="saig-st-mono">{t.trialId} · {t.peerName} {t.escrowId||''}</strong>
                      <span className="saig-st-mono">+{t.detourMeters}m</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--st-ink-3)' }}>
                      {t.routeLabel} · {t.dueTime} 前
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      )}
    </div>
  )
}
