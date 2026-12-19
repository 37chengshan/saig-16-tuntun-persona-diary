import {Trace} from '../Progress.jsx'
import React, { useState, useMemo } from 'react'
import { KubaiIcon } from '../../../src/KubaiIcon'
import {
  TRUST_GRAPH_NODES,
  computeNodeTrustMetrics,
  injectFraudScenario,
  reviewFraudAlert,
  cycleSortState,
  sortRows3State,
  triggerCsvDownload,
} from './memoryStore.mjs'
import { SortableTh } from './index.jsx'

const DRILL_ACTIONS = [
  {
    key: 'ring_ab',
    label: '① 注入 A↔B 双向互刷小号环',
    focusNode: 'xiaohe',
    tone: 'danger',
  },
  {
    key: 'burst_3m',
    label: '② 注入 3 分钟高频微额刷分',
    focusNode: 'lizi',
    tone: 'danger',
  },
  {
    key: 'normal_multi',
    label: '③ 多地标正常顺路单',
    focusNode: 'xinghe',
    tone: 'ok',
  },
]

export function Demo14TrustGraph({ trustState, commit, trace }) {
  const [selectedNodeId, setSelectedNodeId] = useState('xiaohe')
  const [sort, setSort] = useState({ key: null, dir: 'none' })

  const allNodesMetrics = useMemo(
    () => TRUST_GRAPH_NODES.map((n) => computeNodeTrustMetrics(trustState, n.id)),
    [trustState],
  )
  const nodeMap = useMemo(
    () => Object.fromEntries(allNodesMetrics.map((n) => [n.id, n])),
    [allNodesMetrics],
  )

  const inspectedNode = selectedNodeId ? nodeMap[selectedNodeId] || allNodesMetrics[0] : null

  const verify = (next,alert)=>{
    if(!alert)throw Error('记录不存在，请刷新')
    const edge=next.trust.edges.find(e=>e.id===alert.edgeId)
    const flagged=next.trust.alerts.some(a=>a.edgeId===alert.edgeId && a.penalty<0 && a.reviewStatus!=='RELEASED')
    if(edge && edge.anomalous!==flagged)throw Error('告警与关系不一致，未保存')
  }
  const handleRunDrill = async drill=>{
    const alert=await commit('记录演练场景',draft=>injectFraudScenario(draft.trust,drill.key),verify,'演练记录已保存')
    if(alert)setSelectedNodeId(drill.focusNode)
  }
  const handleManualReview = (id,verdict)=>commit('复核关联告警',draft=>reviewFraudAlert(draft.trust,id,verdict),verify,verdict==='RELEASED'?'已解除此条告警':'已封禁')

  const sortedAlerts = useMemo(
    () =>
      sortRows3State(trustState.alerts || [], sort, {
        alertId: (r) => r.alertId,
        timeLabel: (r) => r.timeLabel,
        scenario: (r) => r.scenario,
        actors: (r) => r.actors,
        penalty: (r) => r.penalty,
        reviewStatus: (r) => r.reviewStatus,
      }),
    [trustState.alerts, sort],
  )

  const activeAnomalyEdges = (trustState.edges || []).filter((e) => e.anomalous).length

  return (
    <div className={`saig-st-shell ${inspectedNode ? 'has-inspector' : ''}`}>
      {/* 左轨 200px：攻防演练动作 + 校内节点列表 */}
      <aside className="saig-st-rail" aria-label="防刷演练与节点目录">
        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>实时防刷攻防演练</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {DRILL_ACTIONS.map((d) => (
              <button
                key={d.key}
                type="button"
                className={`saig-st-btn ${d.tone === 'danger' ? 'saig-st-btn-tint' : ''}`}
                style={{ justifyContent: 'flex-start', height: 32, fontSize: 11.5 }}
                disabled={trace.busy} onClick={() => handleRunDrill(d)}
              >
                <span>{d.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>同学信用节点</span>
            <span className="saig-st-mono">{allNodesMetrics.length}</span>
          </div>
          {allNodesMetrics.map((node) => (
            <button
              key={node.id}
              type="button"
              className={`saig-st-nav-btn ${selectedNodeId === node.id ? 'is-selected' : ''}`}
              onClick={() => setSelectedNodeId(node.id)}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 999,
                    background: node.isFlagged ? 'var(--st-danger)' : 'var(--st-ok)',
                  }}
                />
                <span>{node.name}</span>
              </span>
              <span
                className="saig-st-mono"
                style={{ fontSize: 11.5, color: node.isFlagged ? 'var(--st-danger)' : 'var(--st-ink-2)' }}
              >
                {node.score} 分
              </span>
            </button>
          ))}
        </div>
      </aside>

      {/* 中间主画布 */}
      <main className="saig-st-main">
        <section className="saig-st-pane">
          <div className="saig-st-pane-head">
            <h2 className="saig-st-pane-title">
              <KubaiIcon name="award" size={15} tone="violet" />
              <span>信用关系</span>
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className={`saig-st-badge ${activeAnomalyEdges > 0 ? 'is-danger' : 'is-ok'}`}>
                {activeAnomalyEdges > 0 ? `${activeAnomalyEdges} 条异常关系` : '当前无异常关系'}
              </span>
            </div>
          </div>

          <Trace trace={trace}/>
          {/* 高颜值 SVG 互动信用关系图谱 */}
          <div className="saig-st-canvas-frame">
            <svg
              viewBox="0 0 620 376"
              width="100%"
              height="340"
              role="img"
              aria-label="校园信用与防刷风控关系网络"
              style={{ display: 'block' }}
            >
              <defs>
                <pattern id="saigTrustGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                  <path
                    d="M 32 0 L 0 0 0 32"
                    fill="none"
                    stroke="var(--st-line)"
                    strokeWidth="0.75"
                  />
                </pattern>
              </defs>
              <rect width="620" height="376" fill="url(#saigTrustGrid)" />

              {/* 连边层 */}
              {(trustState.edges || []).map((edge) => {
                const a = nodeMap[edge.from]
                const b = nodeMap[edge.to]
                if (!a || !b) return null
                const mx = (a.x + b.x) / 2
                const my = (a.y + b.y) / 2
                const isRelated = selectedNodeId === a.id || selectedNodeId === b.id

                if (edge.anomalous) {
                  // 双向互刷环绘制弧形双回路 + 红色闪烁
                  const dx = b.x - a.x
                  const dy = b.y - a.y
                  const cx = mx - dy * 0.24
                  const cy = my + dx * 0.24
                  const cx2 = mx + dy * 0.24
                  const cy2 = my - dx * 0.24
                  return (
                    <g key={edge.id}>
                      <path
                        d={`M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`}
                        fill="none"
                        stroke="var(--st-danger)"
                        strokeDasharray="6 4"
                        className="saig-st-fraud-edge"
                      />
                      {edge.bidirectional && (
                        <path
                          d={`M ${b.x} ${b.y} Q ${cx2} ${cy2} ${a.x} ${a.y}`}
                          fill="none"
                          stroke="var(--st-danger)"
                          strokeDasharray="5 4"
                          className="saig-st-fraud-edge"
                        />
                      )}
                      <rect
                        x={mx - 48}
                        y={my - 10}
                        width="96"
                        height="19"
                        rx="4"
                        fill="var(--st-surface)"
                        stroke="var(--st-danger)"
                        strokeWidth="1"
                      />
                      <text
                        x={mx}
                        y={my + 3}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill="var(--st-danger)"
                      >
                        {edge.reason.slice(0, 9)} · {edge.count}单
                      </text>
                    </g>
                  )
                }

                return (
                  <g key={edge.id}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={isRelated ? 'var(--st-accent)' : 'var(--st-line-strong)'}
                      strokeWidth={isRelated ? 1.8 : 1.1}
                    />
                    <text
                      x={mx}
                      y={my - 4}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="var(--st-ink-3)"
                    >
                      {edge.count}次
                    </text>
                  </g>
                )
              })}

              {/* 同学节点层 */}
              {allNodesMetrics.map((node) => {
                const selected = node.id === selectedNodeId
                const strokeColor = node.isFlagged
                  ? 'var(--st-danger)'
                  : selected
                    ? 'var(--st-accent)'
                    : 'var(--st-line-strong)'
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => setSelectedNodeId(node.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    {selected && (
                      <circle
                        r="30"
                        fill="none"
                        stroke={node.isFlagged ? 'var(--st-danger)' : 'var(--st-accent)'}
                        strokeWidth="1.2"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      r="23"
                      fill="var(--st-surface)"
                      stroke={strokeColor}
                      strokeWidth={selected || node.isFlagged ? 2 : 1.2}
                    />
                    <text
                      y="-2"
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="600"
                      fill="var(--st-ink)"
                    >
                      {node.name}
                    </text>
                    <text
                      y="12"
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="var(--st-font-mono)"
                      fill={node.isFlagged ? 'var(--st-danger)' : 'var(--st-ok)'}
                    >
                      {node.score}分
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          {trustState.lastDrillSummary && (
            <div className="saig-st-notice" style={{ marginTop: 10 }}>
              <span>
                最新演练：<strong>{trustState.lastDrillSummary.scenario}</strong>（{trustState.lastDrillSummary.actors}）— {trustState.lastDrillSummary.detail}
              </span>
              <span
                className={`saig-st-badge saig-st-mono ${
                  trustState.lastDrillSummary.penalty < 0 ? 'is-danger' : 'is-ok'
                }`}
              >
                {trustState.lastDrillSummary.penalty > 0
                  ? `+${trustState.lastDrillSummary.penalty}`
                  : trustState.lastDrillSummary.penalty}{' '}
                分
              </span>
            </div>
          )}
        </section>

        {/* 风控告警与人工复核台账 */}
        <section className="saig-st-pane">
          <div className="saig-st-pane-head">
            <h2 className="saig-st-pane-title">
              <span>风控告警与人工复核台账</span>
              <span className="saig-st-badge saig-st-mono">{sortedAlerts.length} 条</span>
            </h2>
            <button
              type="button"
              className="saig-st-btn saig-st-btn-sm"
              onClick={() =>
                triggerCsvDownload(
                  'tuntun-14-risk-alerts.csv',
                  [
                    { key: 'alertId', label: '告警单号' },
                    { key: 'timeLabel', label: '时间' },
                    { key: 'scenario', label: '风控场景' },
                    { key: 'actors', label: '涉及账号' },
                    { key: 'ruleHit', label: '命中特征' },
                    { key: 'penalty', label: '信用分变动' },
                    { key: 'decision', label: '引擎决策' },
                    { key: 'reviewStatus', label: '复核状态' },
                  ],
                  sortedAlerts,
                )
              }
            >
              导出 CSV
            </button>
          </div>

          <div className="saig-st-table-wrap">
            <table className="saig-st-table">
              <thead>
                <tr>
                  <SortableTh label="单号" colKey="alertId" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="时间" colKey="timeLabel" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="场景" colKey="scenario" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="涉及对象" colKey="actors" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <th>命中特征与拦截决策</th>
                  <SortableTh label="分值" colKey="penalty" align="right" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="状态" colKey="reviewStatus" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <th>人工复核操作</th>
                </tr>
              </thead>
              <tbody>
                {sortedAlerts.map((row) => (
                  <tr key={row.alertId}>
                    <td className="saig-st-mono">{row.alertId}</td>
                    <td className="saig-st-mono">{row.timeLabel}</td>
                    <td>{row.scenario}</td>
                    <td><strong>{row.actors}</strong></td>
                    <td style={{ fontSize: 11.5 }}>
                      <div>{row.ruleHit}</div>
                      <div style={{ color: 'var(--st-ink-3)' }}>{row.decision}</div>
                    </td>
                    <td
                      className="saig-st-mono"
                      style={{
                        textAlign: 'right',
                        fontWeight: 600,
                        color: row.penalty < 0 ? 'var(--st-danger)' : 'var(--st-ok)',
                      }}
                    >
                      {row.penalty > 0 ? `+${row.penalty}` : row.penalty}
                    </td>
                    <td>
                      <span
                        className={`saig-st-badge ${
                          row.reviewStatus === 'RELEASED'
                            ? 'is-ok'
                            : row.reviewStatus === 'BANNED'
                              ? 'is-danger'
                              : 'is-warn'
                        }`}
                      >
                        {row.reviewStatus === 'RELEASED'
                          ? '已复核放行'
                          : row.reviewStatus === 'BANNED'
                            ? '已封禁拦截'
                            : row.reviewStatus==='CONFIRMED'?'历史已确认':'待复核'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="saig-st-btn saig-st-btn-sm"
                          disabled={trace.busy || row.reviewStatus === 'RELEASED'}
                          onClick={() => handleManualReview(row.alertId, 'RELEASED')}
                        >
                          解除
                        </button>
                        {row.penalty < 0 && (
                          <button
                            type="button"
                            className="saig-st-btn saig-st-btn-sm saig-st-btn-danger"
                            disabled={trace.busy || row.reviewStatus === 'BANNED'}
                            onClick={() => handleManualReview(row.alertId, 'BANNED')}
                          >
                            封禁
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* 右侧 280px Figma Inspector：点选任意同学节点查看信用明细 */}
      {inspectedNode && (
        <aside className="saig-st-inspector" aria-label="同学信用检查器">
          <div className="saig-st-ins-head">
            <h3 className="saig-st-ins-title">节点检查器 · {inspectedNode.name}</h3>
            <button
              type="button"
              className="saig-st-btn saig-st-btn-sm"
              onClick={() => setSelectedNodeId(null)}
            >
              收起
            </button>
          </div>

          <div className="saig-st-kv-list">
            <div className="saig-st-kv-row">
              <span>常驻片区</span>
              <strong>{inspectedNode.zone}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>实时信用分</span>
              <strong
                className="saig-st-mono"
                style={{ color: inspectedNode.isFlagged ? 'var(--st-danger)' : 'var(--st-ok)', fontSize: 15 }}
              >
                {inspectedNode.score} / 100
              </strong>
            </div>
            <div className="saig-st-kv-row">
              <span>基线履约得分</span>
              <strong className="saig-st-mono">{inspectedNode.rawScore} 分</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>风控扣分 / 奖励</span>
              <strong className="saig-st-mono">
                {inspectedNode.penaltySum} / +{inspectedNode.bonusSum}
              </strong>
            </div>
            <div className="saig-st-kv-row">
              <span>历史准时率</span>
              <strong className="saig-st-mono">{inspectedNode.onTimeRate}%</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>有效互助闭环</span>
              <strong className="saig-st-mono">{inspectedNode.closedLoops} 单</strong>
            </div>
          </div>

          <div>
            <div className="saig-st-sec-label" style={{ marginBottom: 6 }}>
              <span>关联邻边 ({inspectedNode.neighborEdges.length})</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {inspectedNode.neighborEdges.map((e) => {
                const peerId = e.from === inspectedNode.id ? e.to : e.from
                const peerName = nodeMap[peerId]?.name || peerId
                return (
                  <div
                    key={e.id}
                    className="saig-st-notice"
                    style={{
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: 3,
                      borderColor: e.anomalous ? 'var(--st-danger)' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                      <strong>↔ {peerName}</strong>
                      <span className="saig-st-mono">{e.count} 单 · 均 {e.avgFee} 分</span>
                    </div>
                    <div style={{ fontSize: 11, color: e.anomalous ? 'var(--st-danger)' : 'var(--st-ink-3)' }}>
                      {e.anomalous ? `异常告警：${e.reason}` : `地标：${e.landmarks.join(' / ')}`}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </aside>
      )}
    </div>
  )
}
