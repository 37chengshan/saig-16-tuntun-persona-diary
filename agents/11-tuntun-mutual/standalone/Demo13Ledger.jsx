import {Trace} from '../Progress.jsx'
import React, { useState, useMemo } from 'react'
import { KubaiIcon } from '../../../src/KubaiIcon'
import {
  LEDGER_PEERS,
  verifyLedgerIdentity,
  createEscrowOrder,
  settleEscrowOrder,
  refundEscrowOrder,
  cycleSortState,
  sortRows3State,
  triggerCsvDownload,
} from './memoryStore.mjs'
import { SortableTh } from './index.jsx'

const TX_FILTERS = [
  { key: 'ALL', label: '全部双边分录' },
  { key: 'FREEZE', label: '托管冻结' },
  { key: 'RELEASE', label: '签收放款' },
  { key: 'REFUND', label: '超时退回' },
]

export function Demo13Ledger({ ledgerState, commit, trace, sharedUser }) {
  const defaultRequester = LEDGER_PEERS.includes(sharedUser?.displayName) ? sharedUser.displayName : '小满'
  const [requester, setRequester] = useState(defaultRequester)
  const [helper, setHelper] = useState('星河')
  const [amount, setAmount] = useState(6)
  const [note, setNote] = useState('东门快递柜取件 → 二号楼门口')
  const [txFilter, setTxFilter] = useState('ALL')
  const [sort, setSort] = useState({ key: null, dir: 'none' })
  const [selectedEntryId, setSelectedEntryId] = useState(ledgerState.entries?.[0]?.entryId || null)

  const check = useMemo(() => verifyLedgerIdentity(ledgerState), [ledgerState])

  const filteredEntries = useMemo(() => {
    const base =
      txFilter === 'ALL'
        ? ledgerState.entries || []
        : (ledgerState.entries || []).filter((e) => e.txType === txFilter)
    return sortRows3State(base, sort, {
      entryId: (r) => r.entryId,
      timeLabel: (r) => r.timeLabel,
      orderId: (r) => r.orderId,
      txLabel: (r) => r.txLabel,
      debitAmount: (r) => r.debitAmount,
      escrowSnap: (r) => r.escrowSnap,
    })
  }, [ledgerState.entries, txFilter, sort])

  async function transact(label,apply,message) {
    const id=await commit(label,draft=>{
      apply(draft.ledger)
      return draft.ledger.entries[0]?.entryId
    },(next,id)=>{
      if(!id || !verifyLedgerIdentity(next.ledger).balanced)throw Error('账本未平衡，未保存')
    },message)
    if(id)setSelectedEntryId(id)
  }
  const handleCreateOrder = e=>{
    e.preventDefault()
    transact('校验并冻结积分',ledger=>createEscrowOrder(ledger,{requester,helper,amount:Number(amount),note:note.trim()||'校园顺路担保单'}),'积分已冻结')
  }
  const handleSettle=id=>transact('核对并放款',ledger=>settleEscrowOrder(ledger,id),'已放款')
  const handleRefund=id=>transact('核对并退回',ledger=>refundEscrowOrder(ledger,id,'演练超时原路退回'),'积分已退回')

  const inspectedEntry = (ledgerState.entries || []).find((e) => e.entryId === selectedEntryId) || null
  const frozenOrders = (ledgerState.orders || []).filter((o) => o.status === 'FROZEN')

  return (
    <div className={`saig-st-shell ${inspectedEntry ? 'has-inspector' : ''}`}>
      {/* 左轨 200px：分录类型筛选 + 账户快照 */}
      <aside className="saig-st-rail" aria-label="账本分类与筛选">
        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>分录类型筛选</span>
            <span className="saig-st-mono">{ledgerState.entries?.length || 0}</span>
          </div>
          {TX_FILTERS.map((f) => {
            const count =
              f.key === 'ALL'
                ? ledgerState.entries?.length || 0
                : (ledgerState.entries || []).filter((e) => e.txType === f.key).length
            return (
              <button
                key={f.key}
                type="button"
                className={`saig-st-nav-btn ${txFilter === f.key ? 'is-selected' : ''}`}
                onClick={() => setTxFilter(f.key)}
              >
                <span>{f.label}</span>
                <span className="saig-st-mono" style={{ fontSize: 11 }}>{count}</span>
              </button>
            )
          })}
        </div>

        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>活跃账户余额</span>
            <span className="saig-st-mono">24户</span>
          </div>
          {['小满', '星河', '青柚', '白露', '木棉', '栗子'].map((name) => (
            <div key={name} className="saig-st-kv-row" style={{ fontSize: 11.5 }}>
              <span>{name}</span>
              <strong className="saig-st-mono">{(ledgerState.balances?.[name] ?? 200).toFixed(2)}</strong>
            </div>
          ))}
        </div>

        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>守恒恒等式</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--st-ink-2)', lineHeight: 1.55 }}>
            24 账户可用总和 + 担保托管池 ≡ <strong className="saig-st-mono">4,800.00</strong> 积分
          </div>
        </div>
      </aside>

      {/* 中间主画布 */}
      <main className="saig-st-main">
        {/* 顶部 4 枚 Figma 风格极简大数字 KPI */}
        <section className="saig-st-kpi-strip" aria-label="账本核心指标">
          <div className="saig-st-kpi-cell">
            <span className="saig-st-kpi-label">全校可用积分</span>
            <span className="saig-st-kpi-val">{check.availableTotal.toFixed(2)}</span>
            <span className="saig-st-kpi-sub">{requester} 当前 {(ledgerState.balances?.[requester] ?? 0).toFixed(2)}</span>
          </div>
          <div className="saig-st-kpi-cell">
            <span className="saig-st-kpi-label">托管冻结中</span>
            <span className="saig-st-kpi-val">{check.escrowHeld.toFixed(2)}</span>
            <span className="saig-st-kpi-sub">{frozenOrders.length} 笔在途托管单</span>
          </div>
          <div className="saig-st-kpi-cell">
            <span className="saig-st-kpi-label">累计流转发生额</span>
            <span className="saig-st-kpi-val">{check.cumulativeTurnover.toFixed(2)}</span>
            <span className="saig-st-kpi-sub">借方 {check.totalDebit.toFixed(2)} = 贷方 {check.totalCredit.toFixed(2)}</span>
          </div>
          <div className="saig-st-kpi-cell">
            <span className="saig-st-kpi-label">对账误差校验</span>
            <span className={`saig-st-kpi-val ${check.balanced ? 'is-ok' : ''}`}>
              {check.driftFormatted}
            </span>
            <span className="saig-st-kpi-sub">{check.balanced ? '恒等守恒 4800.00' : '存在账实偏差'}</span>
          </div>
        </section>

        {/* 中间：积分托管 */}
        <section className="saig-st-pane">
          <div className="saig-st-pane-head">
            <h2 className="saig-st-pane-title">
              <KubaiIcon name="arrow-left-right" size={15} tone="amber" />
              <span>积分托管</span>
            </h2>
            <span className="saig-st-badge is-ok">仅结算一次</span>
          </div>

          <form
            onSubmit={handleCreateOrder}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
              gap: 10,
              alignItems: 'end',
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 4 }}>
                发单人（出资冻结）
              </label>
              <select
                className="saig-st-select"
                value={requester}
                onChange={(e) => setRequester(e.target.value)}
              >
                {LEDGER_PEERS.slice(0, 12).map((p) => (
                  <option key={p} value={p}>
                    {p} ({ledgerState.balances?.[p] ?? 200})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 4 }}>
                接单人（履约收款）
              </label>
              <select
                className="saig-st-select"
                value={helper}
                onChange={(e) => setHelper(e.target.value)}
              >
                {LEDGER_PEERS.slice(0, 18).map((p) => (
                  <option key={p} value={p}>
                    {p} ({ledgerState.balances?.[p] ?? 200})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 4 }}>
                担保积分 (1–50)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                className="saig-st-input saig-st-mono"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <div style={{ gridColumn: 'span 2' }}>
              <label style={{ display: 'block', fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 4 }}>
                互助交接摘要
              </label>
              <input
                type="text"
                className="saig-st-input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例如：一食堂带饭 → 二号楼门口"
              />
            </div>

            <div>
              <button type="submit" disabled={trace.busy} className="saig-st-btn saig-st-btn-accent" style={{ width: '100%' }}>
                冻结积分建单
              </button>
            </div>
          </form>

          <Trace trace={trace}/>

          {/* 在途与最近托管单状态流转列表 */}
          <div className="saig-st-flat-list" style={{ marginTop: 14 }}>
            {(ledgerState.orders || []).slice(0, 5).map((ord) => (
              <div
                key={ord.orderId}
                className="saig-st-flat-item"
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span className="saig-st-mono" style={{ fontWeight: 600 }}>{ord.orderId}</span>
                  <span
                    className={`saig-st-badge ${
                      ord.status === 'RELEASED'
                        ? 'is-ok'
                        : ord.status === 'FROZEN'
                          ? 'is-warn'
                          : ''
                    }`}
                  >
                    {ord.status === 'FROZEN' ? '托管冻结中' : ord.status === 'RELEASED' ? '已放款结算' : '已原路退回'}
                  </span>
                  <span>
                    <strong>{ord.requester}</strong> → <strong>{ord.helper}</strong>
                  </span>
                  <span className="saig-st-mono" style={{ color: 'var(--st-accent)', fontWeight: 600 }}>
                    {ord.amount.toFixed(2)} 积分
                  </span>
                  <span style={{ color: 'var(--st-ink-3)', fontSize: 12 }}>{ord.note}</span>
                </div>

                {ord.status === 'FROZEN' ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="saig-st-btn saig-st-btn-sm saig-st-btn-tint"
                      disabled={trace.busy} onClick={() => handleSettle(ord.orderId)}
                    >
                      确认送达放款
                    </button>
                    <button
                      type="button"
                      className="saig-st-btn saig-st-btn-sm"
                      disabled={trace.busy} onClick={() => handleRefund(ord.orderId)}
                    >
                      触发超时原路退回
                    </button>
                  </div>
                ) : (
                  <span className="saig-st-mono" style={{ fontSize: 11, color: 'var(--st-ink-3)' }}>
                    终态已锁定
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 底部：不可篡改复式记账双边分录表 */}
        <section className="saig-st-pane">
          <div className="saig-st-pane-head">
            <h2 className="saig-st-pane-title">
              <span>复式记账双边分录台账</span>
              <span className="saig-st-badge saig-st-mono">{filteredEntries.length} 笔</span>
            </h2>
            <button
              type="button"
              className="saig-st-btn saig-st-btn-sm"
              onClick={() =>
                triggerCsvDownload(
                  'tuntun-13-double-entry-ledger.csv',
                  [
                    { key: 'entryId', label: '分录号' },
                    { key: 'timeLabel', label: '记账时间' },
                    { key: 'orderId', label: '关联托管单' },
                    { key: 'txLabel', label: '动作类型' },
                    { key: 'debitAccount', label: '借方科目(Dr)' },
                    { key: 'creditAccount', label: '贷方科目(Cr)' },
                    { key: 'debitAmount', label: '发生额' },
                    { key: 'escrowSnap', label: '托管池快照' },
                    { key: 'poolSnap', label: '全池恒等快照' },
                    { key: 'immutableHash', label: '防篡改摘要' },
                  ],
                  filteredEntries,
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
                  <SortableTh label="分录号" colKey="entryId" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="时间" colKey="timeLabel" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="托管单" colKey="orderId" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="类型" colKey="txLabel" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <th>借方科目 (Debit)</th>
                  <th>贷方科目 (Credit)</th>
                  <SortableTh label="双边金额" colKey="debitAmount" align="right" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="托管池快照" colKey="escrowSnap" align="right" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((row) => {
                  const selected = row.entryId === selectedEntryId
                  return (
                    <tr
                      key={row.entryId}
                      className={selected ? 'is-selected' : ''}
                      onClick={() => setSelectedEntryId(selected ? null : row.entryId)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td className="saig-st-mono">{row.entryId}</td>
                      <td className="saig-st-mono">{row.timeLabel}</td>
                      <td className="saig-st-mono">{row.orderId}</td>
                      <td>
                        <span
                          className={`saig-st-badge ${
                            row.txType === 'RELEASE'
                              ? 'is-ok'
                              : row.txType === 'FREEZE'
                                ? 'is-warn'
                                : ''
                          }`}
                        >
                          {row.txLabel}
                        </span>
                      </td>
                      <td>{row.debitAccount}</td>
                      <td>{row.creditAccount}</td>
                      <td className="saig-st-mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {row.debitAmount.toFixed(2)}
                      </td>
                      <td className="saig-st-mono" style={{ textAlign: 'right' }}>
                        {row.escrowSnap.toFixed(2)}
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
      {inspectedEntry && (
        <aside className="saig-st-inspector" aria-label="复式分录检查器">
          <div className="saig-st-ins-head">
            <h3 className="saig-st-ins-title">分录检查器 · {inspectedEntry.entryId}</h3>
            <button
              type="button"
              className="saig-st-btn saig-st-btn-sm"
              onClick={() => setSelectedEntryId(null)}
            >
              收起
            </button>
          </div>

          <div className="saig-st-kv-list">
            <div className="saig-st-kv-row">
              <span>关联托管单</span>
              <strong className="saig-st-mono">{inspectedEntry.orderId}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>借方 (Dr)</span>
              <strong>{inspectedEntry.debitAccount} +{inspectedEntry.debitAmount.toFixed(2)}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>贷方 (Cr)</span>
              <strong>{inspectedEntry.creditAccount} -{inspectedEntry.creditAmount.toFixed(2)}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>发单户余额快照</span>
              <strong className="saig-st-mono">{inspectedEntry.requesterSnap.toFixed(2)}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>接单户余额快照</span>
              <strong className="saig-st-mono">{inspectedEntry.helperSnap.toFixed(2)}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>托管池快照</span>
              <strong className="saig-st-mono">{inspectedEntry.escrowSnap.toFixed(2)}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>全池总和校验</span>
              <strong className="saig-st-mono" style={{ color: 'var(--st-ok)' }}>
                {inspectedEntry.poolSnap.toFixed(2)}
              </strong>
            </div>
            <div className="saig-st-kv-row">
              <span>防篡改 Hash</span>
              <code className="saig-st-mono">{inspectedEntry.immutableHash}</code>
            </div>
          </div>

          <div>
            <div className="saig-st-sec-label" style={{ marginBottom: 4 }}>审计摘要</div>
            <div className="saig-st-notice">{inspectedEntry.memo}</div>
          </div>
        </aside>
      )}
    </div>
  )
}
