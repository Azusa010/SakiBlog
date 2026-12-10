<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { PostSummary } from '@/api/posts'
import { soundscape } from '@/lib/soundscape'

const props = defineProps<{
  posts: PostSummary[]
}>()

const router = useRouter()
const hoveredId = ref<number | null>(null)

interface RootNode {
  post: PostSummary
  x: number
  y: number
  catName: string
  catX: number
  catY: number
}

const layout = computed(() => {
  const width = 960
  const height = 560
  const trunkX = width / 2
  const trunkY = 58

  const byCat = new Map<string, PostSummary[]>()
  for (const post of props.posts) {
    const key = post.category?.name ?? '随笔'
    const list = byCat.get(key) ?? []
    list.push(post)
    byCat.set(key, list)
  }

  const categories = Array.from(byCat.entries())
  const catCount = Math.max(1, categories.length)
  const catNodes: Array<{ name: string; x: number; y: number; count: number }> = []
  const postNodes: RootNode[] = []

  categories.forEach(([name, items], cIdx) => {
    const spread = catCount === 1 ? 0.5 : 0.16 + (cIdx / (catCount - 1)) * 0.68
    const catX = width * spread
    const catY = 175 + (cIdx % 2) * 32
    catNodes.push({ name, x: catX, y: catY, count: items.length })

    const n = items.length
    items.forEach((post, pIdx) => {
      const localSpread = n === 1 ? 0 : (pIdx / (n - 1) - 0.5) * Math.min(240, 90 * n)
      const x = Math.max(84, Math.min(width - 84, catX + localSpread))
      const y = 310 + ((pIdx * 53 + cIdx * 37) % 185)
      postNodes.push({ post, x, y, catName: name, catX, catY })
    })
  })

  // Shared-tag underground cross-tendrils between posts
  const tagLinks: Array<{ x1: number; y1: number; x2: number; y2: number; tag: string; a: number; b: number }> = []
  for (let i = 0; i < postNodes.length; i++) {
    for (let j = i + 1; j < postNodes.length; j++) {
      const a = postNodes[i]!
      const b = postNodes[j]!
      const shared = a.post.tags.find((ta) => b.post.tags.some((tb) => tb.id === ta.id))
      if (shared) {
        tagLinks.push({
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
          tag: shared.name,
          a: a.post.id,
          b: b.post.id,
        })
      }
    }
  }

  return { width, height, trunkX, trunkY, catNodes, postNodes, tagLinks }
})

const hoveredPost = computed(() =>
  layout.value.postNodes.find((n) => n.post.id === hoveredId.value)?.post ?? null,
)

function openPost(id: number) {
  soundscape.playPageTurn()
  void router.push(`/posts/${id}`)
}

function bezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const cy1 = y1 + (y2 - y1) * 0.45
  const cy2 = y1 + (y2 - y1) * 0.72
  return `M ${x1} ${y1} C ${x1} ${cy1}, ${x2} ${cy2}, ${x2} ${y2}`
}
</script>

<template>
  <section class="root-map-shell" aria-label="植物根系星图视图">
    <div class="root-map-header">
      <span class="root-map-kicker">SUBTERRANEAN ARCHIVE · 植物根系知识网络</span>
      <span class="root-map-hint">悬停发光根节预览，点击潜入正文</span>
    </div>

    <div class="root-map-canvas-wrap">
      <svg
        :viewBox="`0 0 ${layout.width} ${layout.height}`"
        class="root-map-svg"
        role="img"
        aria-label="文章根系关联图"
      >
        <defs>
          <radialGradient id="rootBudGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#f6d89c" stop-opacity="0.95" />
            <stop offset="55%" stop-color="#93c5fd" stop-opacity="0.45" />
            <stop offset="100%" stop-color="#93c5fd" stop-opacity="0" />
          </radialGradient>
        </defs>

        <!-- Primary Roots: Trunk -> Categories -->
        <path
          v-for="cat in layout.catNodes"
          :key="`trunk-${cat.name}`"
          :d="bezierPath(layout.trunkX, layout.trunkY, cat.x, cat.y)"
          class="root-primary"
        />

        <!-- Secondary Roots: Categories -> Posts -->
        <path
          v-for="node in layout.postNodes"
          :key="`branch-${node.post.id}`"
          :d="bezierPath(node.catX, node.catY, node.x, node.y)"
          class="root-secondary"
          :class="{ 'is-lit': hoveredId === node.post.id }"
        />

        <!-- Shared-Tag Fine Mycelium Threads -->
        <path
          v-for="(link, idx) in layout.tagLinks"
          :key="`tag-${idx}`"
          :d="`M ${link.x1} ${link.y1} Q ${(link.x1 + link.x2) / 2} ${Math.max(link.y1, link.y2) + 46} ${link.x2} ${link.y2}`"
          class="root-mycelium"
          :class="{ 'is-lit': hoveredId === link.a || hoveredId === link.b }"
        />

        <!-- Central Seed Node -->
        <g :transform="`translate(${layout.trunkX}, ${layout.trunkY})`">
          <circle r="20" fill="url(#rootBudGlow)" opacity="0.7" />
          <circle r="6" class="seed-core" />
          <text y="-16" text-anchor="middle" class="seed-label">SAKI ROOT</text>
        </g>

        <!-- Category Knots -->
        <g
          v-for="cat in layout.catNodes"
          :key="`cat-${cat.name}`"
          :transform="`translate(${cat.x}, ${cat.y})`"
        >
          <circle r="7" class="cat-knot" />
          <text y="-13" text-anchor="middle" class="cat-label">
            {{ cat.name }} ({{ cat.count }})
          </text>
        </g>

        <!-- Interactive Post Buds -->
        <g
          v-for="node in layout.postNodes"
          :key="`post-${node.post.id}`"
          :transform="`translate(${node.x}, ${node.y})`"
          class="post-bud"
          :class="{ 'is-lit': hoveredId === node.post.id }"
          tabindex="0"
          role="button"
          :aria-label="`打开文章：${node.post.title}`"
          @mouseenter="hoveredId = node.post.id; soundscape.playChime()"
          @focus="hoveredId = node.post.id"
          @mouseleave="hoveredId = null"
          @blur="hoveredId = null"
          @click="openPost(node.post.id)"
          @keydown.enter="openPost(node.post.id)"
        >
          <circle r="22" fill="url(#rootBudGlow)" class="bud-halo" />
          <circle r="5.5" class="bud-core" />
          <text y="20" text-anchor="middle" class="bud-label">
            {{ node.post.title.length > 14 ? node.post.title.slice(0, 14) + '…' : node.post.title }}
          </text>
        </g>
      </svg>

      <!-- Active Node Specimen Readout -->
      <div class="root-readout">
        <template v-if="hoveredPost">
          <span class="readout-date">{{ hoveredPost.published_at.slice(0, 10) }} · {{ hoveredPost.category?.name ?? '随笔' }}</span>
          <strong class="readout-title">{{ hoveredPost.title }}</strong>
          <p class="readout-summary">{{ hoveredPost.summary || '点击该发光根节以展开完整手记。' }}</p>
        </template>
        <template v-else>
          <span class="readout-date">ROOT NETWORK READY · {{ posts.length }} NODES</span>
          <strong class="readout-title">把指针移向任意发光根节</strong>
          <p class="readout-summary">同一标签的文章之间连着纤细的地下菌丝；点击节点直接进入正文。</p>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.root-map-shell {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: radial-gradient(ellipse at 50% 0%, rgba(30, 52, 42, 0.35), rgba(8, 14, 20, 0.72));
  backdrop-filter: blur(18px);
  padding: 1.5rem;
}

:root[data-theme='light'] .root-map-shell {
  background: radial-gradient(ellipse at 50% 0%, rgba(226, 236, 224, 0.75), rgba(246, 242, 233, 0.92));
}

.root-map-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1rem;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  color: var(--color-text-muted);
}

.root-map-canvas-wrap {
  position: relative;
}

.root-map-svg {
  width: 100%;
  height: auto;
  display: block;
}

.root-primary {
  fill: none;
  stroke: rgba(147, 197, 253, 0.32);
  stroke-width: 2;
}

.root-secondary {
  fill: none;
  stroke: rgba(148, 163, 184, 0.28);
  stroke-width: 1.3;
  transition: stroke 260ms ease, stroke-width 260ms ease;
}

.root-secondary.is-lit {
  stroke: #f5d38c;
  stroke-width: 2.2;
}

.root-mycelium {
  fill: none;
  stroke: rgba(125, 211, 252, 0.16);
  stroke-width: 1;
  stroke-dasharray: 3 5;
  transition: stroke 260ms ease;
}

.root-mycelium.is-lit {
  stroke: rgba(245, 211, 140, 0.72);
  stroke-width: 1.5;
}

.seed-core {
  fill: #f6d89c;
}

.seed-label {
  fill: var(--color-text-muted);
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.18em;
}

.cat-knot {
  fill: #93c5fd;
  stroke: rgba(15, 23, 42, 0.8);
  stroke-width: 2;
}

.cat-label {
  fill: var(--color-text);
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
}

.post-bud {
  cursor: pointer;
  outline: none;
}

.bud-halo {
  opacity: 0.45;
  transition: opacity 220ms ease, transform 220ms ease;
}

.bud-core {
  fill: #e2e8f0;
  stroke: #0f172a;
  stroke-width: 1.5;
  transition: fill 220ms ease, r 220ms ease;
}

.bud-label {
  fill: var(--color-text-muted);
  font-size: 11px;
  transition: fill 220ms ease;
}

.post-bud:hover .bud-halo,
.post-bud.is-lit .bud-halo {
  opacity: 0.95;
}

.post-bud:hover .bud-core,
.post-bud.is-lit .bud-core {
  fill: #f6d89c;
}

.post-bud:hover .bud-label,
.post-bud.is-lit .bud-label {
  fill: var(--color-text);
}

.root-readout {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--color-border);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.readout-date {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.1em;
  color: var(--color-accent);
}

.readout-title {
  font-family: var(--font-display);
  font-size: 1.35rem;
  font-weight: 500;
  color: var(--color-text);
}

.readout-summary {
  margin: 0;
  font-size: 0.9rem;
  color: var(--color-text-muted);
}
</style>
