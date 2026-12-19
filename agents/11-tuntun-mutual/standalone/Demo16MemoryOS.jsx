import React, { useState, useMemo } from 'react'
import { KubaiIcon } from '../../../src/KubaiIcon'
import {
  PERSONA_SLIDER_PRESETS,
  estimateTokens,
  computeMemoryTokenStats,
  updateCoreMemoryBlock,
  addVaultMemory,
  updateVaultMemory,
  forgetVaultMemory,
  recallTopKMemories,
  buildEntityMemoryGraph,
} from './memoryStore.mjs'

const CATEGORY_FILTERS = [
  { key: 'all', label: '全部记忆' },
  { key: 'persona', label: '性格核心块' },
  { key: 'human', label: '用户偏好' },
  { key: 'episodic', label: '情景事件' },
  { key: 'semantic', label: '习惯规则' },
]

const CATEGORY_LABEL = {
  persona: 'Core Persona',
  human: 'Human 偏好',
  episodic: 'Episodic 情景',
  semantic: 'Semantic 规则',
}

const STATE_FILTERS = [
  { key: 'active', label: '活跃中' },
  { key: 'pinned', label: '已置顶' },
  { key: 'archived', label: '已归档' },
]

const RECALL_TEST_CHIPS = [
  '中午带什么饭',
  '帮我去东门取个快递包裹',
  '晚自习下大雨没带伞',
]

export function Demo16MemoryOS({ memoryState, updateMemoryOS, sharedUser }) {
  const [activeView, setActiveView] = useState('core') // 'core' | 'vault' | 'timeline'
  const [catFilter, setCatFilter] = useState('all')
  const [stateFilter, setStateFilter] = useState('active')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedMemId, setSelectedMemId] = useState(memoryState.memories?.[0]?.id || null)

  // Core Memory Blocks 本地受控编辑态
  const [personaDraft, setPersonaDraft] = useState(memoryState.coreBlocks?.persona?.value || '')
  const [humanDraft, setHumanDraft] = useState(memoryState.coreBlocks?.human?.value || '')
  const [coreSavedNotice, setCoreSavedNotice] = useState('')

  // Memory Vault 新增与行内编辑态
  const [newCat, setNewCat] = useState('human')
  const [newContent, setNewContent] = useState('')
  const [newEntities, setNewEntities] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editingText, setEditingText] = useState('')

  // Timeline & Graph 实时召回沙盒
  const [recallInput, setRecallInput] = useState('中午带什么饭')

  const tokenStats = useMemo(() => computeMemoryTokenStats(memoryState), [memoryState])
  const graphData = useMemo(() => buildEntityMemoryGraph(memoryState), [memoryState])

  const recallResult = useMemo(
    () => recallTopKMemories(memoryState, recallInput, { topK: 3, mutateAccessLog: false }),
    [memoryState, recallInput],
  )
  const recalledIdSet = useMemo(
    () => new Set(recallResult.hits.map((h) => h.memory.id)),
    [recallResult.hits],
  )

  const filteredMemories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return (memoryState.memories || [])
      .filter((m) => {
        if (catFilter !== 'all' && m.category !== catFilter) return false
        if (stateFilter === 'active' && m.state === 'archived') return false
        if (stateFilter === 'pinned' && (!m.pinned || m.state === 'archived')) return false
        if (stateFilter === 'archived' && m.state !== 'archived') return false
        if (q) {
          const hay = `${m.content} ${(m.entities || []).join(' ')} ${m.sourceSession}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0))
  }, [memoryState.memories, catFilter, stateFilter, searchQuery])

  const inspectedMemory = (memoryState.memories || []).find((m) => m.id === selectedMemId) || null
  const toneLevel = memoryState.coreBlocks?.persona?.toneLevel ?? 0
  const activePreset = PERSONA_SLIDER_PRESETS[toneLevel] || PERSONA_SLIDER_PRESETS[0]

  const handleToneSlider = (nextLevel) => {
    const lvl = Number(nextLevel)
    const preset = PERSONA_SLIDER_PRESETS[lvl] || PERSONA_SLIDER_PRESETS[0]
    setPersonaDraft(preset.defaultBlock)
    updateMemoryOS((draft) => {
      updateCoreMemoryBlock(draft, 'persona', { toneLevel: lvl, applyPresetText: true })
    })
    setCoreSavedNotice(`已切换至「${preset.label}」核心块并实时写入 localStorage`)
  }

  const handleSaveCoreBlocks = () => {
    updateMemoryOS((draft) => {
      updateCoreMemoryBlock(draft, 'persona', { value: personaDraft })
      updateCoreMemoryBlock(draft, 'human', { value: humanDraft })
    })
    setCoreSavedNotice('persona 与 human 核心记忆块已持久化保存，召回语气已即时生效')
  }

  const handleCreateMemory = (e) => {
    e.preventDefault()
    if (!newContent.trim()) return
    let createdId = null
    updateMemoryOS((draft) => {
      const created = addVaultMemory(draft, {
        category: newCat,
        content: newContent,
        entities: newEntities,
        confidence: 0.96,
        sourceSession: `studio-${sharedUser?.username || 'xiaoman'}`,
      })
      createdId = created.id
    })
    setNewContent('')
    setNewEntities('')
    if (createdId) setSelectedMemId(createdId)
  }

  const handleSaveInlineEdit = (memId) => {
    if (!editingText.trim()) return
    updateMemoryOS((draft) => {
      updateVaultMemory(draft, memId, { content: editingText })
    })
    setEditingId(null)
    setEditingText('')
  }

  const handleTogglePin = (mem) => {
    updateMemoryOS((draft) => {
      updateVaultMemory(draft, mem.id, { pinned: !mem.pinned })
    })
  }

  const handleToggleArchive = (mem) => {
    updateMemoryOS((draft) => {
      updateVaultMemory(draft, mem.id, { state: mem.state === 'archived' ? 'active' : 'archived' })
    })
  }

  const handleForget = (memId) => {
    updateMemoryOS((draft) => {
      forgetVaultMemory(draft, memId)
    })
    if (selectedMemId === memId) setSelectedMemId(null)
  }

  const handleCommitRecallAudit = (queryText) => {
    const q = (queryText ?? recallInput).trim()
    if (!q) return
    setRecallInput(q)
    updateMemoryOS((draft) => {
      recallTopKMemories(draft, q, { topK: 3, mutateAccessLog: true })
    })
  }

  return (
    <div className={`saig-st-shell ${inspectedMemory ? 'has-inspector' : ''}`}>
      {/* 左轨 200px：Mem0 风格分类筛选 + 实时搜索 + Letta Token 容量条 */}
      <aside className="saig-st-rail" aria-label="Mem0 记忆分类与检索">
        <div className="saig-st-rail-sec">
          <input
            type="search"
            className="saig-st-input"
            placeholder="检索记忆与实体…"
            aria-label="搜索记忆关键词"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              if (activeView === 'core') setActiveView('vault')
            }}
          />
        </div>

        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>记忆分类</span>
            <span className="saig-st-mono">{tokenStats.totalCount}</span>
          </div>
          {CATEGORY_FILTERS.map((cat) => {
            const count =
              cat.key === 'all'
                ? (memoryState.memories || []).length
                : (memoryState.memories || []).filter((m) => m.category === cat.key).length
            return (
              <button
                key={cat.key}
                type="button"
                className={`saig-st-nav-btn ${catFilter === cat.key ? 'is-selected' : ''}`}
                onClick={() => {
                  setCatFilter(cat.key)
                  if (activeView === 'core' && cat.key !== 'all') setActiveView('vault')
                }}
              >
                <span>{cat.label}</span>
                <span className="saig-st-mono" style={{ fontSize: 11 }}>{count}</span>
              </button>
            )
          })}
        </div>

        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>生命周期状态</span>
          </div>
          <div className="saig-st-chip-row">
            {STATE_FILTERS.map((sf) => (
              <button
                key={sf.key}
                type="button"
                className={`saig-st-chip ${stateFilter === sf.key ? 'is-selected' : ''}`}
                onClick={() => {
                  setStateFilter(sf.key)
                  if (activeView === 'core') setActiveView('vault')
                }}
              >
                <span>{sf.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="saig-st-rail-sec">
          <div className="saig-st-sec-label">
            <span>上下文容量</span>
            <span className="saig-st-mono">{tokenStats.usagePct}%</span>
          </div>
          <div className="saig-st-meter" title="Letta Context Window Memory Budget">
            <div className="saig-st-meter-fill" style={{ width: `${tokenStats.usagePct}%` }} />
          </div>
          <div className="saig-st-mono" style={{ fontSize: 11, color: 'var(--st-ink-2)' }}>
            {tokenStats.usedTokens} / {tokenStats.maxTokens} tok
          </div>
          <div style={{ fontSize: 11, color: 'var(--st-ink-3)', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span>Core Blocks: {tokenStats.personaTokens + tokenStats.humanTokens} tok</span>
            <span>Active Vault: {tokenStats.vaultTokens} tok ({tokenStats.activeCount}条)</span>
            <span>Compressed Obs: {tokenStats.obsTokens} tok</span>
          </div>
        </div>
      </aside>

      {/* 中间主画布：3 视图切换 (Letta Core Blocks / Mem0 Vault / Claude-Mem Timeline & Graph) */}
      <main className="saig-st-main">
        <div
          className="saig-st-pane"
          style={{
            padding: '10px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            background: 'var(--st-bg)',
            flexWrap: 'wrap',
          }}
        >
          <div className="saig-st-switcher" role="tablist" aria-label="记忆工作台三视图">
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'core'}
              className={`saig-st-switch-item ${activeView === 'core' ? 'is-active' : ''}`}
              onClick={() => setActiveView('core')}
            >
              ① Core Memory Blocks
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'vault'}
              className={`saig-st-switch-item ${activeView === 'vault' ? 'is-active' : ''}`}
              onClick={() => setActiveView('vault')}
            >
              ② Memory Vault ({filteredMemories.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'timeline'}
              className={`saig-st-switch-item ${activeView === 'timeline' ? 'is-active' : ''}`}
              onClick={() => setActiveView('timeline')}
            >
              ③ Episodic Timeline &amp; Graph
            </button>
          </div>

          <span className="saig-st-badge saig-st-mono">
            当前性格：{activePreset.label} · 持久化键 tuntun-memory-os-v1
          </span>
        </div>

        {/* 视图 ①：Core Memory Blocks (照抄 Letta ADE) */}
        {activeView === 'core' && (
          <section className="saig-st-pane">
            <div className="saig-st-pane-head">
              <h2 className="saig-st-pane-title">
                <KubaiIcon name="sparkles" size={15} tone="rose" />
                <span>Letta Core Memory Blocks（常驻系统上下文块）</span>
              </h2>
              <button
                type="button"
                className="saig-st-btn saig-st-btn-accent"
                onClick={handleSaveCoreBlocks}
              >
                保存核心记忆块
              </button>
            </div>

            {/* 三档豚豚性格滑块 */}
            <div
              style={{
                padding: '12px 14px',
                border: '1px solid var(--st-line)',
                borderRadius: 7,
                background: 'var(--st-bg)',
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                <span style={{ fontWeight: 600, fontSize: 12.5 }}>
                  豚豚性格三档滑块：{activePreset.label}（{activePreset.desc}）
                </span>
                <div className="saig-st-chip-row">
                  {PERSONA_SLIDER_PRESETS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      className={`saig-st-chip ${toneLevel === p.level ? 'is-selected' : ''}`}
                      onClick={() => handleToneSlider(p.level)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={1}
                value={toneLevel}
                onChange={(e) => handleToneSlider(e.target.value)}
                aria-label="豚豚性格档位滑块"
                style={{ width: '100%', accentColor: 'var(--st-accent)' }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--st-ink-3)' }}>
                <span>0 · 元气明快</span>
                <span>1 · 克制干练</span>
                <span>2 · 温柔稳妥</span>
              </div>
            </div>

            {/* 双栏 Core Blocks 编辑区：persona + human */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 14 }}>
              <div style={{ border: '1px solid var(--st-line)', borderRadius: 7, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div>
                    <span className="saig-st-badge is-warn saig-st-mono">block: persona</span>
                  </div>
                  <span className="saig-st-mono" style={{ fontSize: 11, color: 'var(--st-ink-3)' }}>
                    {personaDraft.length}/{memoryState.coreBlocks.persona.limitChars} 字 · ~{estimateTokens(personaDraft)} tok
                  </span>
                </div>
                <textarea
                  className="saig-st-textarea"
                  rows={5}
                  aria-label="persona 性格核心块"
                  value={personaDraft}
                  onChange={(e) => setPersonaDraft(e.target.value)}
                />
                <div className="saig-st-meter" style={{ marginTop: 8 }}>
                  <div
                    className="saig-st-meter-fill"
                    style={{
                      width: `${Math.min(100, Math.round((personaDraft.length / 600) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              <div style={{ border: '1px solid var(--st-line)', borderRadius: 7, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div>
                    <span className="saig-st-badge is-ok saig-st-mono">block: human ({sharedUser?.displayName || '小满'})</span>
                  </div>
                  <span className="saig-st-mono" style={{ fontSize: 11, color: 'var(--st-ink-3)' }}>
                    {humanDraft.length}/{memoryState.coreBlocks.human.limitChars} 字 · ~{estimateTokens(humanDraft)} tok
                  </span>
                </div>
                <textarea
                  className="saig-st-textarea"
                  rows={5}
                  aria-label="human 用户画像核心块"
                  value={humanDraft}
                  onChange={(e) => setHumanDraft(e.target.value)}
                />
                <div className="saig-st-meter" style={{ marginTop: 8 }}>
                  <div
                    className="saig-st-meter-fill"
                    style={{
                      width: `${Math.min(100, Math.round((humanDraft.length / 600) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {coreSavedNotice && (
              <div className="saig-st-notice" style={{ marginTop: 12, color: 'var(--st-ok)' }}>
                <span>{coreSavedNotice}</span>
              </div>
            )}

            {/* 实时模拟对话语气反馈条 */}
            <div
              style={{
                marginTop: 16,
                padding: '12px 14px',
                border: '1px solid var(--st-line)',
                borderRadius: 7,
                background: 'var(--st-bg)',
              }}
            >
              <div style={{ fontSize: 11, color: 'var(--st-ink-3)', marginBottom: 4 }}>
                实时对话语气受控预览（测试句：「{recallInput}」）
              </div>
              <div style={{ fontSize: 13, color: 'var(--st-ink)', lineHeight: 1.6 }}>
                {recallResult.previewReply}
              </div>
            </div>
          </section>
        )}

        {/* 视图 ②：Memory Vault (照抄 Mem0 OpenMemory) */}
        {activeView === 'vault' && (
          <section className="saig-st-pane">
            <div className="saig-st-pane-head">
              <h2 className="saig-st-pane-title">
                <KubaiIcon name="grid" size={15} tone="coral" />
                <span>Mem0 OpenMemory 记忆库（增删改归档与审计）</span>
              </h2>
              <span className="saig-st-badge saig-st-mono">
                活跃 {tokenStats.activeCount} · 置顶 {tokenStats.pinnedCount} · 归档 {tokenStats.archivedCount}
              </span>
            </div>

            {/* 新增记忆输入条 */}
            <form
              onSubmit={handleCreateMemory}
              style={{
                display: 'grid',
                gridTemplateColumns: '120px minmax(180px, 2fr) minmax(130px, 1fr) auto',
                gap: 8,
                marginBottom: 14,
                alignItems: 'center',
              }}
            >
              <select
                className="saig-st-select"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                aria-label="新记忆分类"
              >
                <option value="human">用户偏好 (Human)</option>
                <option value="semantic">习惯规则 (Semantic)</option>
                <option value="episodic">情景事件 (Episodic)</option>
                <option value="persona">性格指令 (Persona)</option>
              </select>
              <input
                type="text"
                className="saig-st-input"
                placeholder="新增原子记忆（例如：周五下午常在图书馆三楼自习，只收静音消息）…"
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
              />
              <input
                type="text"
                className="saig-st-input"
                placeholder="关联实体（逗号分隔）"
                value={newEntities}
                onChange={(e) => setNewEntities(e.target.value)}
              />
              <button
                type="submit"
                className="saig-st-btn saig-st-btn-accent"
                disabled={!newContent.trim()}
              >
                新增记忆
              </button>
            </form>

            {/* 记忆平铺流（发丝分割，点击查看右侧 AccessLog 检查器） */}
            <div className="saig-st-flat-list">
              {filteredMemories.map((mem) => {
                const isSelected = mem.id === selectedMemId
                const isEditing = mem.id === editingId
                return (
                  <div
                    key={mem.id}
                    className={`saig-st-flat-item ${isSelected ? 'is-active' : ''}`}
                    onClick={() => setSelectedMemId(mem.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="saig-st-mono" style={{ fontSize: 11, color: 'var(--st-ink-3)' }}>
                          {mem.id}
                        </span>
                        <span className="saig-st-badge">{CATEGORY_LABEL[mem.category] || mem.category}</span>
                        {mem.pinned && <span className="saig-st-badge is-warn">已置顶</span>}
                        {mem.state === 'archived' && <span className="saig-st-badge">已归档</span>}
                        {(mem.entities || []).map((ent) => (
                          <span key={ent} style={{ fontSize: 11, color: 'var(--st-accent)' }}>
                            #{ent}
                          </span>
                        ))}
                      </div>

                      <div
                        style={{ display: 'flex', gap: 5 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="saig-st-btn saig-st-btn-sm"
                          onClick={() => handleTogglePin(mem)}
                        >
                          {mem.pinned ? '取消置顶' : '置顶'}
                        </button>
                        <button
                          type="button"
                          className="saig-st-btn saig-st-btn-sm"
                          onClick={() => {
                            setEditingId(mem.id)
                            setEditingText(mem.content)
                          }}
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          className="saig-st-btn saig-st-btn-sm"
                          onClick={() => handleToggleArchive(mem)}
                        >
                          {mem.state === 'archived' ? '恢复' : '归档'}
                        </button>
                        <button
                          type="button"
                          className="saig-st-btn saig-st-btn-sm saig-st-btn-danger"
                          onClick={() => handleForget(mem.id)}
                        >
                          遗忘
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div
                        style={{ display: 'flex', gap: 6, marginTop: 4 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          className="saig-st-input"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                        />
                        <button
                          type="button"
                          className="saig-st-btn saig-st-btn-tint"
                          onClick={() => handleSaveInlineEdit(mem.id)}
                        >
                          保存
                        </button>
                        <button
                          type="button"
                          className="saig-st-btn"
                          onClick={() => setEditingId(null)}
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <div style={{ fontSize: 13, color: 'var(--st-ink)', lineHeight: 1.55 }}>
                        {mem.content}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 14, fontSize: 11, color: 'var(--st-ink-3)' }} className="saig-st-mono">
                      <span>来源: {mem.sourceSession}</span>
                      <span>置信度: {Math.round((mem.confidence || 0.95) * 100)}%</span>
                      <span>被召回: {mem.recallCount || 0} 次</span>
                      <span>更新: {mem.updatedAt}</span>
                    </div>
                  </div>
                )
              })}

              {filteredMemories.length === 0 && (
                <div style={{ padding: '24px 12px', color: 'var(--st-ink-3)', textAlign: 'center' }}>
                  当前筛选条件下暂无记忆条目
                </div>
              )}
            </div>
          </section>
        )}

        {/* 视图 ③：Episodic Timeline & Graph (照抄 Claude-Mem + Supermemory) */}
        {activeView === 'timeline' && (
          <>
            <section className="saig-st-pane">
              <div className="saig-st-pane-head">
                <h2 className="saig-st-pane-title">
                  <KubaiIcon name="search" size={15} tone="sky" />
                  <span>实时记忆召回测试与性格回复预览</span>
                </h2>
                <span className="saig-st-badge is-ok saig-st-mono">
                  Top-{recallResult.hits.length} Hybrid Recall
                </span>
              </div>

              <div className="saig-st-chip-row" style={{ marginBottom: 8 }}>
                {RECALL_TEST_CHIPS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className={`saig-st-chip ${recallInput === q ? 'is-selected' : ''}`}
                    onClick={() => handleCommitRecallAudit(q)}
                  >
                    <span>{q}</span>
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  className="saig-st-input"
                  value={recallInput}
                  onChange={(e) => setRecallInput(e.target.value)}
                  placeholder="输入一句话测试实时记忆召回（如：中午带什么饭）…"
                />
                <button
                  type="button"
                  className="saig-st-btn saig-st-btn-accent"
                  onClick={() => handleCommitRecallAudit(recallInput)}
                >
                  召回并记录审计
                </button>
              </div>

              {/* 命中 Top-K 高亮列表 + 带性格语气的生成回复预览 */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginTop: 12 }}>
                <div style={{ border: '1px solid var(--st-line)', borderRadius: 7, padding: 12 }}>
                  <div className="saig-st-sec-label" style={{ marginBottom: 8 }}>
                    <span>命中 Top-K 记忆条目</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {recallResult.hits.map((hit, i) => (
                      <div
                        key={hit.memory.id}
                        onClick={() => setSelectedMemId(hit.memory.id)}
                        style={{
                          paddingBottom: 6,
                          borderBottom: i < recallResult.hits.length - 1 ? '1px dashed var(--st-line)' : 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 2 }}>
                          <strong style={{ color: 'var(--st-accent)' }}>
                            #{i + 1} · {hit.memory.id} ({CATEGORY_LABEL[hit.memory.category]})
                          </strong>
                          <span className="saig-st-mono" style={{ color: 'var(--st-ok)', fontWeight: 600 }}>
                            score {hit.score.toFixed(2)}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--st-ink)' }}>{hit.memory.content}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ border: '1px solid var(--st-line)', borderRadius: 7, padding: 12, background: 'var(--st-bg)' }}>
                  <div className="saig-st-sec-label" style={{ marginBottom: 8 }}>
                    <span>带性格语气回复预览 ({activePreset.label}模式)</span>
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.65, color: 'var(--st-ink)' }}>
                    {recallResult.previewReply || '请输入测试问题以触发记忆召回'}
                  </div>
                </div>
              </div>
            </section>

            {/* Supermemory 实体关联图谱 + Claude-Mem 跨会话压缩观察日志时间线 */}
            <section className="saig-st-pane">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
                <div>
                  <div className="saig-st-pane-head">
                    <h3 className="saig-st-pane-title">
                      <span>Supermemory 实体关联小图谱</span>
                    </h3>
                    <span className="saig-st-badge saig-st-mono">updates / extends / derives</span>
                  </div>
                  <div className="saig-st-canvas-frame">
                    <svg viewBox="0 0 500 236" width="100%" height="226" role="img" aria-label="记忆实体关联图谱">
                      {graphData.edges.map((e) => {
                        const a = graphData.nodes.find((n) => n.id === e.from)
                        const b = graphData.nodes.find((n) => n.id === e.to)
                        if (!a || !b) return null
                        const highlighted = recalledIdSet.has(a.id) || recalledIdSet.has(b.id)
                        return (
                          <line
                            key={e.id}
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            stroke={highlighted ? 'var(--st-accent)' : 'var(--st-line-strong)'}
                            strokeWidth={highlighted ? 1.8 : 1}
                            strokeDasharray={e.relation === 'derives' ? '3 3' : undefined}
                          />
                        )
                      })}
                      {graphData.nodes.map((node) => {
                        const isRecalled = recalledIdSet.has(node.id)
                        const isCore = node.kind === 'core'
                        return (
                          <g
                            key={node.id}
                            transform={`translate(${node.x}, ${node.y})`}
                            onClick={() => node.kind === 'memory' && setSelectedMemId(node.id)}
                            style={{ cursor: node.kind === 'memory' ? 'pointer' : 'default' }}
                          >
                            <circle
                              r={isCore ? 17 : node.kind === 'memory' ? 11 : 8}
                              fill={
                                isCore
                                  ? 'var(--st-accent)'
                                  : isRecalled
                                    ? 'var(--st-accent-soft)'
                                    : 'var(--st-surface)'
                              }
                              stroke={isCore || isRecalled ? 'var(--st-accent)' : 'var(--st-line-strong)'}
                              strokeWidth={isRecalled ? 2 : 1.2}
                            />
                            <text
                              y={isCore ? 29 : 21}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight={isCore || isRecalled ? '600' : '500'}
                              fill={isRecalled ? 'var(--st-accent)' : 'var(--st-ink-2)'}
                            >
                              {node.label}
                            </text>
                          </g>
                        )
                      })}
                    </svg>
                  </div>
                </div>

                <div>
                  <div className="saig-st-pane-head">
                    <h3 className="saig-st-pane-title">
                      <span>Claude-Mem 跨会话观察压缩时间线</span>
                    </h3>
                  </div>
                  <div className="saig-st-flat-list">
                    {(memoryState.observations || []).map((obs) => (
                      <div key={obs.obsId} className="saig-st-flat-item" style={{ padding: '9px 6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <strong style={{ fontSize: 12.5 }}>{obs.title}</strong>
                          <span className="saig-st-badge is-ok saig-st-mono">
                            {obs.rawTokens}→{obs.compressedTokens} tok
                          </span>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--st-ink-2)' }}>{obs.subtitle}</div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 11, color: 'var(--st-ink-3)' }}>
                          <span className="saig-st-mono">{obs.at} · {obs.sessionId}</span>
                          {obs.facts.map((f) => (
                            <span key={f} style={{ color: 'var(--st-ink)' }}>· {f}</span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* 右侧 280px Figma Inspector：Mem0 AccessLog 访问审计日志与元数据 */}
      {inspectedMemory && (
        <aside className="saig-st-inspector" aria-label="记忆详情与访问审计检查器">
          <div className="saig-st-ins-head">
            <h3 className="saig-st-ins-title">记忆检查器 · {inspectedMemory.id}</h3>
            <button
              type="button"
              className="saig-st-btn saig-st-btn-sm"
              onClick={() => setSelectedMemId(null)}
            >
              收起
            </button>
          </div>

          <div className="saig-st-kv-list">
            <div className="saig-st-kv-row">
              <span>分类</span>
              <strong>{CATEGORY_LABEL[inspectedMemory.category] || inspectedMemory.category}</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>状态</span>
              <strong>
                {inspectedMemory.state === 'archived' ? '已归档' : '活跃'}{' '}
                {inspectedMemory.pinned ? '· 置顶' : ''}
              </strong>
            </div>
            <div className="saig-st-kv-row">
              <span>来源会话</span>
              <code className="saig-st-mono">{inspectedMemory.sourceSession}</code>
            </div>
            <div className="saig-st-kv-row">
              <span>置信度</span>
              <strong className="saig-st-mono">{Math.round((inspectedMemory.confidence || 0.95) * 100)}%</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>累计被召回</span>
              <strong className="saig-st-mono">{inspectedMemory.recallCount || 0} 次</strong>
            </div>
            <div className="saig-st-kv-row">
              <span>图谱关系</span>
              <code className="saig-st-mono">{inspectedMemory.relation || 'extends'}</code>
            </div>
          </div>

          <div>
            <div className="saig-st-sec-label" style={{ marginBottom: 6 }}>
              <span>Mem0 Access Log 访问审计 ({inspectedMemory.accessLogs?.length || 0})</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(inspectedMemory.accessLogs || []).length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--st-ink-3)' }}>暂无被检索命中记录</div>
              ) : (
                inspectedMemory.accessLogs.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="saig-st-notice"
                    style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                      <strong className="saig-st-mono" style={{ fontSize: 11 }}>{log.actor}</strong>
                      <span className="saig-st-mono" style={{ fontSize: 11, color: 'var(--st-ok)' }}>
                        {Number(log.score).toFixed(2)}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--st-ink-2)' }}>
                      查询：「{log.query}」 · {log.at}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  )
}
