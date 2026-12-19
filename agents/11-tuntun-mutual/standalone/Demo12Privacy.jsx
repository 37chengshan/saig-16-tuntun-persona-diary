import React, { useState, useMemo } from 'react'
import { KubaiIcon } from '../../../src/KubaiIcon'
import {
  PRIVACY_TEST_CHIPS,
  analyzePrivacyText,
  cycleSortState,
  sortRows3State,
  triggerCsvDownload,
  syncHub11Patch,
} from './memoryStore.mjs'
import { SortableTh } from './index.jsx'

const CONSENT_ITEMS = [
  { key: 'publicPointOnly', label: '仅公开交接点' },
  { key: 'forbidRoomNumber', label: '严禁私密门牌' },
  { key: 'autoMaskTimeout', label: '超时自动脱敏' },
]

function renderHighlightedInput(text, hits) {
  if (!hits?.length) return <span>{text}</span>
  const segments = []
  let cursor = 0
  hits.forEach((h, i) => {
    if (h.index > cursor) {
      segments.push(<span key={`t-${i}`}>{text.slice(cursor, h.index)}</span>)
    }
    segments.push(
      <mark
        key={`m-${i}`}
        style={{
          background: 'var(--st-danger-soft)',
          color: 'var(--st-danger)',
          border: '1px solid color-mix(in srgb, var(--st-danger) 38%, transparent)',
          borderRadius: 4,
          padding: '0 4px',
          fontWeight: 600,
        }}
        title={`${h.label}：${h.advice}`}
      >
        {text.slice(h.index, h.index + h.length)}
      </mark>,
    )
    cursor = h.index + h.length
  })
  if (cursor < text.length) {
    segments.push(<span key="tail">{text.slice(cursor)}</span>)
  }
  return segments
}

export function Demo12Privacy({ privacyState, updateSuite, sharedUser }) {
  const [draftText, setDraftText] = useState(privacyState.lastSafeDraft ?? PRIVACY_TEST_CHIPS[0].sample)
  const [activeChipKey, setActiveChipKey] = useState(privacyState.lastSafeDraft != null ? '' : PRIVACY_TEST_CHIPS[0].key)
  const [newLmName, setNewLmName] = useState('')
  const [newLmZone, setNewLmZone] = useState('西生活区')
  const [sort, setSort] = useState({ key: null, dir: 'none' })
  const [inspectedAuditId, setInspectedAuditId] = useState(privacyState.auditLogs?.[0]?.id || null)

  const consents = privacyState.consents || {
    publicPointOnly: true,
    forbidRoomNumber: true,
    autoMaskTimeout: true,
  }
  const landmarks = privacyState.landmarks || []
  const auditLogs = privacyState.auditLogs || []

  const analysis = useMemo(
    () => analyzePrivacyText(draftText, { consents, landmarks }),
    [draftText, consents, landmarks],
  )

  const recordAudit = (inputStr, customResult = null) => {
    const res = customResult || analyzePrivacyText(inputStr, { consents, landmarks })
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
    let createdId = null
    updateSuite((draft) => {
      draft.privacy.seq = (draft.privacy.seq || 103) + 1
      createdId = `AUD-${draft.privacy.seq}`
      if (res.isSafe) draft.privacy.lastSafeDraft = inputStr.trim()
      draft.privacy.auditLogs.unshift({
        id: createdId,
        time: timeStr,
        actor: sharedUser?.displayName || '小满',
        rawInput: res.isSafe ? inputStr.trim() : '原文已隐藏',
        verdict: res.verdict,
        hitLabels: res.hits.length
          ? res.hits.map((h) => h.label).join(' / ')
          : res.matchedLandmarks.length
            ? `白名单(${res.matchedLandmarks.join('·')})`
            : '待补充公共点',
        safeOutput: res.safeSuggestion,
      })
    })
    if (createdId) setInspectedAuditId(createdId)
  }

  const handleToggleConsent = (key) => {
    updateSuite((draft) => {
      draft.privacy.consents[key] = !draft.privacy.consents[key]
      if (key === 'publicPointOnly') {
        syncHub11Patch((canvas) => {
          if (canvas.sim) canvas.sim.allowPlace = draft.privacy.consents.publicPointOnly
        })
      }
    })
  }

  const handleToggleLandmark = (id) => {
    updateSuite((draft) => {
      const target = draft.privacy.landmarks.find((l) => l.id === id)
      if (target) target.enabled = !target.enabled
    })
  }

  const handleAddLandmark = (e) => {
    e.preventDefault()
    const cleanName = newLmName.trim()
    if (!cleanName) return
    updateSuite((draft) => {
      if (draft.privacy.landmarks.some((l) => l.name === cleanName)) return
      draft.privacy.landmarks.unshift({
        id: `lm-${Date.now()}`,
        name: cleanName,
        zone: newLmZone,
        enabled: true,
        builtIn: false,
      })
    })
    setNewLmName('')
  }

  const handlePickChip = (chip) => {
    setActiveChipKey(chip.key)
    setDraftText(chip.sample)
    const nextRes = analyzePrivacyText(chip.sample, { consents, landmarks })
    recordAudit(chip.sample, nextRes)
  }

  const sortedAudits = useMemo(
    () =>
      sortRows3State(auditLogs, sort, {
        id: (r) => r.id,
        time: (r) => r.time,
        actor: (r) => r.actor,
        verdict: (r) => r.verdict,
        hitLabels: (r) => r.hitLabels,
      }),
    [auditLogs, sort],
  )

  const inspectedRecord = auditLogs.find((r) => r.id === inspectedAuditId) || null
  const enabledCount = landmarks.filter((l) => l.enabled).length

  return (
    <div className={`saig-st-shell ${inspectedRecord ? 'has-inspector' : ''}`}>
      {/* 左轨 200px：3项最小授权开关 + 公共地标白名单管理 */}
      <aside className="saig-st-rail" aria-label="授权开关与白名单">
        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>最小授权开关</span>
            <span className="saig-st-mono">{Object.values(consents).filter(Boolean).length}/3</span>
          </div>
          {CONSENT_ITEMS.map((item) => {
            const on = Boolean(consents[item.key])
            return (
              <div
                key={item.key}
                className="saig-st-toggle-row"
                onClick={() => handleToggleConsent(item.key)}
              >
                <span>{item.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={item.label}
                  className={`saig-st-switch ${on ? 'is-on' : ''}`}
                />
              </div>
            )
          })}
        </div>

        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>公共地标白名单</span>
            <span className="saig-st-mono">{enabledCount}/{landmarks.length}</span>
          </div>

          <form onSubmit={handleAddLandmark} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <input
              type="text"
              className="saig-st-input"
              placeholder="新增合法公共交接点…"
              value={newLmName}
              onChange={(e) => setNewLmName(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 5 }}>
              <select
                className="saig-st-select"
                value={newLmZone}
                onChange={(e) => setNewLmZone(e.target.value)}
                aria-label="所属片区"
              >
                <option value="西生活区">西生活区</option>
                <option value="教学核心区">教学核心区</option>
                <option value="东生活区">东生活区</option>
              </select>
              <button type="submit" className="saig-st-btn saig-st-btn-tint" disabled={!newLmName.trim()}>
                新增
              </button>
            </div>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 4 }}>
            {landmarks.map((lm) => (
              <div
                key={lm.id}
                className="saig-st-toggle-row"
                style={{ padding: '4px 2px', opacity: lm.enabled ? 1 : 0.55 }}
                onClick={() => handleToggleLandmark(lm.id)}
              >
                <span style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {lm.name}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={lm.enabled}
                  aria-label={`切换${lm.name}`}
                  className={`saig-st-switch ${lm.enabled ? 'is-on' : ''}`}
                />
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* 中间主画布 */}
      <main className="saig-st-main">
        <section className="saig-st-pane">
          <div className="saig-st-pane-head">
            <h2 className="saig-st-pane-title">
              <KubaiIcon name="circle-check" size={15} tone="emerald" />
              <span>实时隐私红线拦截试验台</span>
            </h2>
            <span
              className={`saig-st-badge ${
                analysis.verdict === 'SAFE'
                  ? 'is-ok'
                  : analysis.verdict === 'ADVISED'
                    ? 'is-warn'
                    : 'is-danger'
              }`}
            >
              {analysis.verdict === 'SAFE'
                ? '白名单校验通过'
                : analysis.verdict === 'ADVISED'
                  ? '需补充公共交接点'
                  : `已实时拦截 ${analysis.hits.length} 处敏感信息`}
            </span>
          </div>

          <div className="saig-st-chip-row" style={{ marginBottom: 10 }}>
            {PRIVACY_TEST_CHIPS.map((chip) => (
              <button
                key={chip.key}
                type="button"
                className={`saig-st-chip ${activeChipKey === chip.key ? 'is-selected' : ''}`}
                onClick={() => handlePickChip(chip)}
              >
                <span>{chip.label}</span>
              </button>
            ))}
          </div>

          <textarea
            className="saig-st-textarea"
            aria-label="输入待检测发单语句"
            placeholder="输入任意互助需求语句（实时检测寝室房号、手机号、身份证号、取件码与公共地标白名单）…"
            value={draftText}
            onChange={(e) => {
              setDraftText(e.target.value)
              setActiveChipKey('')
            }}
          />

          {/* 实时命中高亮 + 脱敏结果 + 安全替换建议（平铺发丝栏，零套娃卡片） */}
          <div
            style={{
              marginTop: 12,
              border: '1px solid var(--st-line)',
              borderRadius: 7,
              background: 'var(--st-bg)',
            }}
          >
            <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--st-line)' }}>
              <div style={{ fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 4 }}>
                实时语义扫描与红线定位
              </div>
              <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                {renderHighlightedInput(draftText || '—', analysis.hits)}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              }}
            >
              <div style={{ padding: '10px 14px', borderRight: '1px solid var(--st-line)' }}>
                <div style={{ fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 3 }}>
                  网关脱敏输出
                </div>
                <div className="saig-st-mono" style={{ fontSize: 12, color: 'var(--st-ink-2)' }}>
                  {analysis.maskedText || '—'}
                </div>
              </div>

              <div style={{ padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 3 }}>
                  安全替换建议 {analysis.ttlMinutes ? `· 闪阅 TTL ${analysis.ttlMinutes}m` : ''}
                </div>
                <div style={{ fontSize: 12, color: 'var(--st-ok)', fontWeight: 500 }}>
                  {analysis.safeSuggestion || '—'}
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="saig-st-btn saig-st-btn-accent"
              onClick={() => recordAudit(draftText, analysis)}
            >
              执行核验并写入审计表
            </button>
            {!analysis.isSafe && analysis.safeSuggestion && (
              <button
                type="button"
                className="saig-st-btn"
                onClick={() => {
                  setActiveChipKey('')
                  setDraftText(analysis.safeSuggestion)
                  const safeRes = analyzePrivacyText(analysis.safeSuggestion, { consents, landmarks })
                  recordAudit(analysis.safeSuggestion, safeRes)
                }}
              >
                一键采纳安全替换并复检
              </button>
            )}
          </div>
        </section>

        <section className="saig-st-pane">
          <div className="saig-st-pane-head">
            <h2 className="saig-st-pane-title">
              <span>拦截与授权审计表</span>
              <span className="saig-st-badge saig-st-mono">{auditLogs.length} 条</span>
            </h2>
            <button
              type="button"
              className="saig-st-btn saig-st-btn-sm"
              onClick={() =>
                triggerCsvDownload(
                  'tuntun-12-privacy-audit.csv',
                  [
                    { key: 'id', label: '审计编号' },
                    { key: 'time', label: '时间' },
                    { key: 'actor', label: '发起人' },
                    { key: 'verdict', label: '拦截结论' },
                    { key: 'hitLabels', label: '命中规则' },
                    { key: 'rawInput', label: '核验输入' },
                    { key: 'safeOutput', label: '安全替换输出' },
                  ],
                  sortedAudits,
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
                  <SortableTh label="单号" colKey="id" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="时间" colKey="time" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="用户" colKey="actor" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="判定" colKey="verdict" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <SortableTh label="命中规则" colKey="hitLabels" sort={sort} onSort={(k) => setSort((p) => cycleSortState(p, k))} />
                  <th>安全替换输出</th>
                </tr>
              </thead>
              <tbody>
                {sortedAudits.map((row) => {
                  const selected = row.id === inspectedAuditId
                  return (
                    <tr
                      key={row.id}
                      className={selected ? 'is-selected' : ''}
                      onClick={() => setInspectedAuditId(selected ? null : row.id)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td className="saig-st-mono">{row.id}</td>
                      <td className="saig-st-mono">{row.time}</td>
                      <td>{row.actor}</td>
                      <td>
                        <span
                          className={`saig-st-badge ${
                            row.verdict === 'SAFE'
                              ? 'is-ok'
                              : row.verdict === 'ADVISED'
                                ? 'is-warn'
                                : 'is-danger'
                          }`}
                        >
                          {row.verdict === 'SAFE' ? '放行' : row.verdict === 'ADVISED' ? '纠偏' : '拦截'}
                        </span>
                      </td>
                      <td>{row.hitLabels}</td>
                      <td style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {row.safeOutput}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* 右侧按需展开 Figma Inspector (280px) */}
      {inspectedRecord && (
        <aside className="saig-st-inspector" aria-label="审计详情检查器">
          <div className="saig-st-ins-head">
            <h3 className="saig-st-ins-title">审计检查器 · {inspectedRecord.id}</h3>
            <button
              type="button"
              className="saig-st-btn saig-st-btn-sm"
              onClick={() => setInspectedAuditId(null)}
            >
              收起
            </button>
          </div>
          <div className="saig-st-kv-list">
            <div className="saig-st-kv-row">
              <span>触发时间</span>
              <strong className="saig-st-mono">{inspectedRecord.time}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>操作账号</span>
              <strong>{inspectedRecord.actor}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>网关裁决</span>
              <strong>{inspectedRecord.verdict}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>命中规则</span>
              <strong>{inspectedRecord.hitLabels}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>闪阅策略</span>
              <strong>{consents.autoMaskTimeout ? '15m 自动销毁' : '手动销毁'}</strong>
            </div>
          </div>
          <div>
            <div className="saig-st-sec-label" style={{ marginBottom: 4 }}>核验输入载荷</div>
            <div className="saig-st-notice" style={{ wordBreak: 'break-all' }}>
              {inspectedRecord.rawInput}
            </div>
          </div>
          <div>
            <div className="saig-st-sec-label" style={{ marginBottom: 4 }}>A2A 白名单安全输出</div>
            <div className="saig-st-notice" style={{ color: 'var(--st-ok)', wordBreak: 'break-all' }}>
              {inspectedRecord.safeOutput}
            </div>
          </div>
        </aside>
      )}
    </div>
  )
}
