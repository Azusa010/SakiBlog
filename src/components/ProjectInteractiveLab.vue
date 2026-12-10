<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { soundscape } from '@/lib/soundscape'

defineProps<{
  projectId: string
}>()

// 1. SakiBlog: Bundle optimization comparison + live Web Audio DSP preview
const perfMode = ref<'after' | 'before'>('after')
const dspPlaying = ref(false)
const perfBars = computed(() =>
  perfMode.value === 'after'
    ? [
        { label: 'Home Entry JS (gzip)', value: '118 KB', pct: 12 },
        { label: 'First Load Total (LCP)', value: '410 KB', pct: 15 },
        { label: 'Monaco Editor (Lazy /admin)', value: '0 KB on /', pct: 4 },
        { label: 'WebGL2 + Web Audio DSP', value: 'Zero-Dep', pct: 8 },
      ]
    : [
        { label: 'Home Entry JS (before split)', value: '1.84 MB', pct: 68 },
        { label: 'First Load Total (before opt)', value: '9.60 MB', pct: 98 },
        { label: 'Monaco Bundled Eagerly', value: '3.80 MB', pct: 86 },
        { label: 'Heavy 3D + Audio Assets', value: '2.95 MB', pct: 74 },
      ],
)

function triggerDspDemo() {
  if (!soundscape.isEnabled()) {
    soundscape.enable()
    dspPlaying.value = true
  }
  soundscape.playChime()
  window.setTimeout(() => soundscape.playWaterDrop(0.25), 140)
}

// 2. Personal Agent: Tool-Calling Permission Gate Sandbox
interface ToolRequest {
  id: number
  tool: string
  args: string
  risk: 'LOW' | 'HIGH'
  status: 'pending' | 'approved' | 'denied'
}

const agentRequests = ref<ToolRequest[]>([
  {
    id: 1,
    tool: 'fs.read_workspace_file',
    args: '{ "path": "docs/architecture.md", "mode": "readonly" }',
    risk: 'LOW',
    status: 'approved',
  },
  {
    id: 2,
    tool: 'shell.exec_command',
    args: '{ "cmd": "pytest -q backend/tests", "timeout": 30 }',
    risk: 'HIGH',
    status: 'pending',
  },
  {
    id: 3,
    tool: 'fs.write_patch',
    args: '{ "target": "src/agent/policy.py", "bytes": 412 }',
    risk: 'HIGH',
    status: 'pending',
  },
])

function resolveToolRequest(id: number, decision: 'approved' | 'denied') {
  soundscape.playKeyClick()
  agentRequests.value = agentRequests.value.map((r) => (r.id === id ? { ...r, status: decision } : r))
}

function resetAgentSandbox() {
  agentRequests.value = agentRequests.value.map((r, idx) => ({
    ...r,
    status: idx === 0 ? 'approved' : 'pending',
  }))
}

// 3. SakiFlow: Interactive AI Workflow DAG Runner
const flowCacheEnabled = ref(true)
const flowStage = ref(0)
const flowRunning = ref(false)
let flowTimers: number[] = []

const flowNodes = computed(() => [
  { id: 'input', name: 'Prompt Loader', ms: 12, tokens: '128 tok', detail: 'System + Context 规范化' },
  {
    id: 'retrieve',
    name: flowCacheEnabled.value ? 'Semantic Cache (HIT)' : 'Vector Retriever',
    ms: flowCacheEnabled.value ? 8 : 94,
    tokens: flowCacheEnabled.value ? '0 tok' : '640 tok',
    detail: flowCacheEnabled.value ? '命中 LRU 向量缓存，跳过重复嵌入' : 'Top-5 知识切片召回',
  },
  { id: 'llm', name: 'Reasoning LLM', ms: 215, tokens: '482 tok', detail: 'Structured JSON Output' },
  { id: 'guard', name: 'Schema Validator', ms: 6, tokens: '0 tok', detail: 'Zod / Pydantic 类型守卫通过' },
])

function runFlowSimulation() {
  for (const t of flowTimers) window.clearTimeout(t)
  flowTimers = []
  flowRunning.value = true
  flowStage.value = 0
  soundscape.playKeyClick()

  flowNodes.value.forEach((_, idx) => {
    const t = window.setTimeout(() => {
      flowStage.value = idx + 1
      if (idx === flowNodes.value.length - 1) {
        flowRunning.value = false
        soundscape.playChime()
      }
    }, (idx + 1) * 190)
    flowTimers.push(t)
  })
}

// 4. SakiVault: Instant Local Anime Catalog Search
const vaultQuery = ref('')
const vaultItems = ref([
  { id: 1, title: '葬送的芙莉莲', studio: 'MADHOUSE', ep: '28 / 28', status: '已完成' },
  { id: 2, title: '孤独摇滚！', studio: 'CloverWorks', ep: '12 / 12', status: '已完成' },
  { id: 3, title: '迷宫饭', studio: 'TRIGGER', ep: '24 / 24', status: '已完成' },
  { id: 4, title: '物语系列 第外季', studio: 'SHAFT', ep: '10 / 14', status: '追番中' },
  { id: 5, title: '京吹部 第三季', studio: 'Kyoto Animation', ep: '13 / 13', status: '已完成' },
])

const vaultFiltered = computed(() => {
  const q = vaultQuery.value.trim().toLowerCase()
  if (!q) return vaultItems.value
  return vaultItems.value.filter(
    (item) => item.title.toLowerCase().includes(q) || item.studio.toLowerCase().includes(q),
  )
})

function toggleVaultStatus(id: number) {
  soundscape.playKeyClick()
  vaultItems.value = vaultItems.value.map((item) =>
    item.id === id ? { ...item, status: item.status === '已完成' ? '追番中' : '已完成' } : item,
  )
}

// 5. RAG_DEMO: Live Chunk Similarity Scoring
const ragQuery = ref('WebGL shader water refraction')
const RAG_CORPUS = [
  {
    id: 'c1',
    source: 'gardenWebGL.ts',
    text: 'Scene 4 lotus pond fluid wave equation computes gradient normal for real-time UV refraction and Fresnel caustics.',
  },
  {
    id: 'c2',
    source: 'soundscape.ts',
    text: 'Zero-asset Web Audio API pink noise synthesis routed through Biquad filters and AnalyserNode FFT telemetry.',
  },
  {
    id: 'c3',
    source: 'personal_agent.py',
    text: 'Local-first tool calling gateway enforcing explicit human approval on high-risk filesystem and shell commands.',
  },
  {
    id: 'c4',
    source: 'vite.config.ts',
    text: 'Code splitting isolates 3.8MB Monaco editor chunk off the home critical path to reduce first load by 90%.',
  },
]

const ragResults = computed(() => {
  const terms = ragQuery.value
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fa5]+/)
    .filter((t) => t.length >= 2)
  return RAG_CORPUS.map((chunk) => {
    const hay = `${chunk.source} ${chunk.text}`.toLowerCase()
    let hits = 0
    for (const t of terms) {
      if (hay.includes(t)) hits += 1
    }
    const score = terms.length === 0 ? 0.5 : Math.min(0.99, 0.18 + (hits / terms.length) * 0.81)
    return { ...chunk, score: Number(score.toFixed(2)) }
  }).sort((a, b) => b.score - a.score)
})

onBeforeUnmount(() => {
  for (const t of flowTimers) window.clearTimeout(t)
})
</script>

<template>
  <section class="interactive-lab" aria-label="可交互工程实验台">
    <div class="lab-head">
      <div>
        <span class="lab-eyebrow">INTERACTIVE ENGINEERING SLICE · 在线实证沙盒</span>
        <h2 class="lab-title">动手验货 · Live Lab</h2>
      </div>
      <span class="lab-badge">{{ projectId.toUpperCase() }}</span>
    </div>

    <!-- 1. SakiBlog Lab -->
    <div v-if="projectId === 'sakiblog'" class="lab-body">
      <div class="lab-toolbar">
        <div class="lab-seg">
          <button
            type="button"
            class="seg-btn"
            :class="{ 'is-active': perfMode === 'after' }"
            @click="perfMode = 'after'"
          >
            优化后（线上现态 · 0.4MB）
          </button>
          <button
            type="button"
            class="seg-btn"
            :class="{ 'is-active': perfMode === 'before' }"
            @click="perfMode = 'before'"
          >
            优化前（未分片 · 9.6MB）
          </button>
        </div>
        <button type="button" class="lab-action-btn" @click="triggerDspDemo">
          {{ dspPlaying ? '再试听水滴风铃 ♫' : '试听 Web Audio 合成声景 ♫' }}
        </button>
      </div>

      <div class="perf-bars">
        <div v-for="bar in perfBars" :key="bar.label" class="perf-row">
          <div class="perf-meta">
            <span>{{ bar.label }}</span>
            <strong>{{ bar.value }}</strong>
          </div>
          <div class="perf-track">
            <div
              class="perf-fill"
              :class="perfMode === 'before' ? 'is-heavy' : 'is-lean'"
              :style="{ width: `${bar.pct}%` }"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- 2. Personal Agent Lab -->
    <div v-else-if="projectId === 'personal-agent'" class="lab-body">
      <div class="lab-toolbar">
        <span class="lab-note">模拟 AI Agent 发起 Tool Call，高危操作必须经人工门禁审批：</span>
        <button type="button" class="lab-action-btn" @click="resetAgentSandbox">重置审批队列</button>
      </div>
      <ul class="gate-list">
        <li v-for="req in agentRequests" :key="req.id" class="gate-item">
          <div class="gate-info">
            <div class="gate-top">
              <code class="gate-tool">{{ req.tool }}</code>
              <span class="gate-risk" :class="`is-${req.risk.toLowerCase()}`">{{ req.risk }} RISK</span>
            </div>
            <code class="gate-args">{{ req.args }}</code>
          </div>
          <div class="gate-controls">
            <template v-if="req.status === 'pending'">
              <button type="button" class="gate-btn is-allow" @click="resolveToolRequest(req.id, 'approved')">
                批准执行
              </button>
              <button type="button" class="gate-btn is-deny" @click="resolveToolRequest(req.id, 'denied')">
                拦截拒绝
              </button>
            </template>
            <span v-else class="gate-status" :class="`is-${req.status}`">
              {{ req.status === 'approved' ? 'APPROVED ✓' : 'DENIED ✕' }}
            </span>
          </div>
        </li>
      </ul>
    </div>

    <!-- 3. SakiFlow Lab -->
    <div v-else-if="projectId === 'saki-flow'" class="lab-body">
      <div class="lab-toolbar">
        <label class="lab-check">
          <input v-model="flowCacheEnabled" type="checkbox" />
          <span>启用 Semantic Cache 语义缓存</span>
        </label>
        <button type="button" class="lab-action-btn" :disabled="flowRunning" @click="runFlowSimulation">
          {{ flowRunning ? '执行 DAG 中…' : '运行工作流 DAG ▶' }}
        </button>
      </div>
      <div class="flow-grid">
        <div
          v-for="(node, idx) in flowNodes"
          :key="node.id"
          class="flow-node"
          :class="{ 'is-done': idx < flowStage, 'is-active': flowRunning && idx === flowStage }"
        >
          <div class="flow-node-head">
            <strong>{{ node.name }}</strong>
            <span>{{ node.ms }}ms</span>
          </div>
          <p class="flow-node-detail">{{ node.detail }}</p>
          <span class="flow-node-tok">{{ node.tokens }}</span>
        </div>
      </div>
    </div>

    <!-- 4. SakiVault Lab -->
    <div v-else-if="projectId === 'saki-vault'" class="lab-body">
      <div class="lab-toolbar">
        <input
          v-model="vaultQuery"
          type="search"
          class="lab-input"
          placeholder="输入作品名或制作公司实时检索（例：Kyoto, TRIGGER）…"
          aria-label="检索本地作品索引"
        />
        <span class="lab-note">命中 {{ vaultFiltered.length }} 条 · 耗时 &lt; 0.2ms</span>
      </div>
      <ul class="vault-list">
        <li v-for="item in vaultFiltered" :key="item.id" class="vault-row">
          <div>
            <strong>{{ item.title }}</strong>
            <span class="vault-sub">{{ item.studio }} · {{ item.ep }}</span>
          </div>
          <button type="button" class="vault-pill" @click="toggleVaultStatus(item.id)">
            {{ item.status }}
          </button>
        </li>
      </ul>
    </div>

    <!-- 5. RAG_DEMO Lab -->
    <div v-else class="lab-body">
      <div class="lab-toolbar">
        <input
          v-model="ragQuery"
          type="search"
          class="lab-input"
          placeholder="输入检索词（如 webgl, audio, monaco, agent）…"
          aria-label="向量切片检索关键词"
        />
      </div>
      <ul class="rag-list">
        <li v-for="res in ragResults.slice(0, 3)" :key="res.id" class="rag-row">
          <div class="rag-meta">
            <code>{{ res.source }}</code>
            <strong>Score {{ res.score }}</strong>
          </div>
          <p>{{ res.text }}</p>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.interactive-lab {
  width: min(100% - 2rem, var(--content-wide));
  margin: 1.5rem auto 0;
  padding: clamp(1.5rem, 3.2vw, 2.35rem) max(1.5rem, 5vw);
  box-sizing: border-box;
  border-radius: 8px;
  border: 1px solid #cbbba0;
  border-left: 6px solid #233223;
  background: rgba(248, 243, 234, 0.96);
  color: #182318;
}

.lab-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding-bottom: 0.85rem;
  margin-bottom: 1rem;
  border-bottom: 1px solid rgba(40, 52, 39, 0.16);
}

.lab-eyebrow {
  display: block;
  font-family: var(--font-mono, monospace);
  font-size: 0.66rem;
  letter-spacing: 0.14em;
  color: #7c4d3e;
}

.lab-title {
  margin: 0.2rem 0 0;
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-size: 1.75rem;
  color: #162017;
}

.lab-badge {
  padding: 0.25rem 0.6rem;
  border-radius: 4px;
  background: #182318;
  color: #f4efe6;
  font-family: var(--font-mono, monospace);
  font-size: 0.68rem;
  letter-spacing: 0.1em;
}

.lab-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.lab-seg {
  display: inline-flex;
  border-radius: 6px;
  border: 1px solid rgba(40, 52, 39, 0.24);
  overflow: hidden;
}

.seg-btn {
  padding: 0.4rem 0.8rem;
  border: none;
  background: rgba(255, 255, 255, 0.6);
  color: #3a4639;
  font-family: var(--font-mono, monospace);
  font-size: 0.72rem;
  cursor: pointer;
}

.seg-btn.is-active {
  background: #182318;
  color: #f6efe2;
}

.lab-action-btn {
  padding: 0.45rem 0.9rem;
  border-radius: 4px;
  border: 1px solid #8b4a3e;
  background: #8b4a3e;
  color: #faf6ee;
  font-family: var(--font-mono, monospace);
  font-size: 0.74rem;
  cursor: pointer;
}

.lab-action-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}

.lab-note {
  font-size: 0.82rem;
  color: #465445;
}

.lab-input {
  flex: 1;
  min-width: 14rem;
  padding: 0.48rem 0.75rem;
  border-radius: 6px;
  border: 1px solid rgba(40, 52, 39, 0.28);
  background: #fff;
  color: #182318;
  font-size: 0.84rem;
}

.lab-check {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.84rem;
  color: #233223;
  cursor: pointer;
}

.perf-bars {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.85rem 1.5rem;
}

.perf-meta {
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono, monospace);
  font-size: 0.74rem;
  margin-bottom: 0.28rem;
}

.perf-track {
  height: 8px;
  border-radius: 999px;
  background: rgba(40, 52, 39, 0.12);
  overflow: hidden;
}

.perf-fill {
  height: 100%;
  transition: width 360ms cubic-bezier(0.16, 1, 0.3, 1), background-color 240ms ease;
}

.perf-fill.is-lean {
  background: linear-gradient(90deg, #2b5838, #0e7490);
}

.perf-fill.is-heavy {
  background: linear-gradient(90deg, #b45309, #9e4b42);
}

.gate-list,
.vault-list,
.rag-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.gate-item,
.vault-row,
.rag-row {
  padding: 0.65rem 0.85rem;
  border-radius: 6px;
  border: 1px solid rgba(40, 52, 39, 0.16);
  background: rgba(255, 255, 255, 0.62);
}

.gate-item,
.vault-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.65rem;
}

.gate-top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.2rem;
}

.gate-tool {
  font-family: var(--font-mono, monospace);
  font-size: 0.78rem;
  font-weight: 600;
  color: #162017;
}

.gate-risk {
  padding: 1px 6px;
  border-radius: 3px;
  font-family: var(--font-mono, monospace);
  font-size: 0.64rem;
}

.gate-risk.is-high {
  background: rgba(158, 75, 66, 0.16);
  color: #8b3d35;
}

.gate-risk.is-low {
  background: rgba(35, 92, 58, 0.14);
  color: #1f4d31;
}

.gate-args {
  font-size: 0.72rem;
  color: #536051;
}

.gate-controls {
  display: flex;
  gap: 0.4rem;
}

.gate-btn {
  padding: 0.3rem 0.68rem;
  border-radius: 4px;
  border: 1px solid transparent;
  font-family: var(--font-mono, monospace);
  font-size: 0.7rem;
  cursor: pointer;
}

.gate-btn.is-allow {
  background: #233223;
  color: #f4efe6;
}

.gate-btn.is-deny {
  border-color: #9e4b42;
  background: transparent;
  color: #8b3d35;
}

.gate-status {
  font-family: var(--font-mono, monospace);
  font-size: 0.72rem;
  font-weight: 600;
}

.gate-status.is-approved {
  color: #1f5c35;
}

.gate-status.is-denied {
  color: #9e4b42;
}

.flow-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.75rem;
}

.flow-node {
  padding: 0.75rem;
  border-radius: 8px;
  border: 1px solid rgba(40, 52, 39, 0.2);
  background: rgba(255, 255, 255, 0.55);
  transition: border-color 220ms ease, background-color 220ms ease, transform 220ms ease;
}

.flow-node.is-active {
  border-color: #b45309;
  transform: translateY(-2px);
}

.flow-node.is-done {
  border-color: #235c3a;
  background: rgba(226, 245, 232, 0.65);
}

.flow-node-head {
  display: flex;
  justify-content: space-between;
  font-size: 0.8rem;
  margin-bottom: 0.25rem;
}

.flow-node-head span {
  font-family: var(--font-mono, monospace);
  font-size: 0.72rem;
  color: #7c4d3e;
}

.flow-node-detail {
  margin: 0 0 0.35rem;
  font-size: 0.75rem;
  color: #465445;
}

.flow-node-tok {
  font-family: var(--font-mono, monospace);
  font-size: 0.66rem;
  color: #233223;
}

.vault-sub {
  margin-left: 0.65rem;
  font-size: 0.76rem;
  color: #536051;
}

.vault-pill {
  padding: 0.26rem 0.65rem;
  border-radius: 999px;
  border: 1px solid rgba(40, 52, 39, 0.26);
  background: #f4efe6;
  font-family: var(--font-mono, monospace);
  font-size: 0.7rem;
  cursor: pointer;
}

.rag-meta {
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono, monospace);
  font-size: 0.74rem;
  color: #233223;
  margin-bottom: 0.25rem;
}

.rag-meta strong {
  color: #8b3d35;
}

.rag-row p {
  margin: 0;
  font-size: 0.82rem;
  color: #3a4639;
}

@media (max-width: 767px) {
  .perf-bars {
    grid-template-columns: 1fr;
  }
}
</style>
