<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { fetchPosts, type PostSummary } from '@/api/posts'
import BotanicalRootMap from '@/components/BotanicalRootMap.vue'
import { soundscape } from '@/lib/soundscape'
import { vSplit } from '@/directives/split'

defineOptions({
  name: 'PostsView',
})

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  gsap.registerPlugin(ScrollTrigger)
}

const PAGE_SIZE = 10
const route = useRoute()
const router = useRouter()

const posts = ref<PostSummary[]>([])
const total = ref(0)
const status = ref<'loading' | 'ready' | 'error'>('loading')
const viewMode = ref<'scroll' | 'roots'>('scroll')
const blogEl = ref<HTMLElement | null>(null)
let ctx: gsap.Context | null = null

function switchViewMode(mode: 'scroll' | 'roots') {
  viewMode.value = mode
  soundscape.playPageTurn()
}

const page = computed(() => {
  const raw = Number(route.query.page)
  return Number.isInteger(raw) && raw >= 1 ? raw : 1
})
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

async function load() {
  status.value = 'loading'
  try {
    const data = await fetchPosts(page.value, PAGE_SIZE)
    posts.value = data.items
    total.value = data.total
    status.value = 'ready'
  } catch {
    status.value = 'error'
  }
}

function goPage(target: number) {
  if (status.value === 'loading') return
  router.push({ query: target > 1 ? { page: String(target) } : {} })
}

function initAnimations() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return
  }
  ctx?.revert()
  ctx = gsap.context(() => {
    gsap.utils.toArray<HTMLElement>('.gs-reveal').forEach((elem) => {
      ScrollTrigger.create({
        trigger: elem,
        start: 'top 85%',
        onEnter: () => {
          gsap.fromTo(
            elem,
            { y: 35, opacity: 0 },
            { y: 0, opacity: 1, duration: 1.2, ease: 'power2.out', overwrite: 'auto' },
          )
        },
        once: true,
      })
    })
  }, blogEl.value ?? undefined)
}

onMounted(() => {
  initAnimations()
})

watch(page, load, { immediate: true })

watch(
  () => [status.value, posts.value],
  async () => {
    if (status.value !== 'ready') return
    await nextTick()
    initAnimations()
  },
)

onBeforeUnmount(() => {
  ctx?.revert()
})
</script>

<template>
  <div id="blog" ref="blogEl" class="blog-view w-full">
    <div class="pt-6 md:pt-10 px-4 md:px-10 max-w-[1140px] mx-auto pb-20">
      <!-- Courtyard Field Journal Ledger Shell -->
      <div class="journal-ledger">
        <!-- Header -->
        <header class="journal-header gs-reveal">
          <p class="journal-kicker">
            ROOM IV · WATER COURTYARD · Archive · 全部卷轴
          </p>
          <h1 v-split class="journal-title font-display text-5xl md:text-7xl">
            Field Notes.
          </h1>
          <p class="journal-lead">
            摊开在苔藓水庭院石台上的手记簿，按岁月经纬拾取的思考与实践碎片，共计 {{ total }} 篇。
          </p>

          <div
            v-if="status === 'ready' && posts.length > 0"
            class="mt-6 flex flex-wrap gap-2.5"
            role="group"
            aria-label="文章视图切换"
          >
            <button
              type="button"
              class="journal-mode-btn"
              :class="viewMode === 'scroll' ? 'is-active' : ''"
              :aria-pressed="viewMode === 'scroll'"
              @click="switchViewMode('scroll')"
            >
              手记目录页
            </button>
            <button
              type="button"
              class="journal-mode-btn"
              :class="viewMode === 'roots' ? 'is-active' : ''"
              :aria-pressed="viewMode === 'roots'"
              @click="switchViewMode('roots')"
            >
              植物根系星图 · Root Map
            </button>
          </div>
        </header>

        <!-- Loading State -->
        <div v-if="status === 'loading'" class="py-20 text-center journal-state font-mono text-sm">
          <p>正在翻开水庭院手记目录…</p>
        </div>

        <!-- Error State -->
        <div v-else-if="status === 'error'" class="py-20 text-center">
          <p class="journal-state text-base mb-6 font-sans">文章加载失败，请稍后重试。</p>
          <button
            type="button"
            class="journal-retry-btn"
            @click="load"
          >
            重试
          </button>
        </div>

        <!-- Empty State -->
        <div v-else-if="posts.length === 0" class="py-20 text-center journal-state font-sans text-base">
          <p>还没有已发布的文章，静候新篇。</p>
        </div>

        <!-- Editorial Split Stream / Botanical Root Map -->
        <template v-else>
          <BotanicalRootMap v-if="viewMode === 'roots'" :posts="posts" />

          <div v-else class="posts-editorial-stream flex flex-col" aria-label="文章列表">
            <article
              v-for="(post, idx) in posts"
              :key="post.id"
              class="blog-row group gs-reveal"
              tabindex="0"
              role="button"
              :aria-label="post.title"
              @click="soundscape.playPageTurn(); router.push(`/posts/${post.id}`)"
              @keydown.enter="soundscape.playPageTurn(); router.push(`/posts/${post.id}`)"
            >
              <!-- Left: Entry Index, Date, Category, Reading Time -->
              <div class="blog-meta pt-1 pr-4">
                <span class="entry-no">ENTRY {{ String((page - 1) * PAGE_SIZE + idx + 1).padStart(2, '0') }}</span>
                <time
                  class="entry-date font-accent block mb-2"
                  :datetime="post.published_at"
                >
                  {{ post.published_at.slice(0, 10) }}
                </time>

                <div v-if="post.category" class="mb-2">
                  <span class="entry-cat">
                    {{ post.category.name }}
                  </span>
                </div>

                <div v-if="post.reading_minutes" class="entry-time font-mono text-xs">
                  {{ post.reading_minutes }} min read
                </div>
              </div>

              <!-- Right: Title, Summary, Tags -->
              <div class="blog-body min-w-0">
                <h2 class="blog-title font-display text-3xl md:text-4xl mb-3 leading-snug">
                  <RouterLink
                    :to="`/posts/${post.id}`"
                    class="block focus:outline-none"
                    :style="{ viewTransitionName: `post-title-${post.id}` }"
                    @click.stop="soundscape.playPageTurn()"
                  >
                    {{ post.title }}
                  </RouterLink>
                </h2>

                <p class="entry-summary max-w-2xl text-base leading-relaxed font-sans mb-5">
                  {{ post.summary }}
                </p>

                <div class="flex flex-wrap items-center gap-2.5">
                  <span
                    v-for="tag in post.tags"
                    :key="tag.id"
                    class="entry-tag"
                  >
                    #{{ tag.name }}
                  </span>

                  <RouterLink
                    :to="`/posts/${post.id}`"
                    class="entry-read-link"
                    @click.stop="soundscape.playPageTurn()"
                  >
                    <span>展卷细读</span>
                    <span class="transition-transform group-hover:translate-x-1">→</span>
                  </RouterLink>
                </div>
              </div>
            </article>
          </div>

          <!-- Pagination -->
          <nav
            v-if="totalPages > 1"
            class="pagination flex items-center justify-between pt-10 mt-8"
            aria-label="分页导航"
          >
            <button
              type="button"
              class="page-btn"
              :disabled="page <= 1"
              @click="goPage(page - 1)"
            >
              ← 上一卷
            </button>
            <span class="page-info font-mono text-xs tracking-wider">
              第 {{ page }} / {{ totalPages }} 卷 · 共 {{ total }} 篇
            </span>
            <button
              type="button"
              class="page-btn"
              :disabled="page >= totalPages"
              @click="goPage(page + 1)"
            >
              下一卷 →
            </button>
          </nav>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.blog-view {
  min-height: 100vh;
  color: #182318;
}

.journal-ledger {
  position: relative;
  padding: clamp(2rem, 4.5vw, 3.75rem) clamp(1.5rem, 4.5vw, 3.5rem);
  border-radius: 8px;
  border: 1px solid #cbbba0;
  border-left: 9px solid #2b3c2a;
  background: linear-gradient(175deg, rgba(248, 243, 234, 0.96), rgba(238, 230, 214, 0.94));
  box-shadow:
    0 32px 80px rgba(8, 14, 10, 0.45),
    inset 0 0 0 1px rgba(255, 255, 255, 0.55);
}

.journal-header {
  padding-bottom: 2rem;
  border-bottom: 1px solid rgba(56, 70, 54, 0.2);
  margin-bottom: 1rem;
}

.journal-kicker {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #7c4d3e;
  margin-bottom: 0.65rem;
}

.journal-title {
  color: #162017;
  line-height: 0.98;
}

.journal-lead {
  margin-top: 0.85rem;
  max-width: 36rem;
  color: #465445;
  font-size: 0.98rem;
  line-height: 1.7;
}

.journal-mode-btn {
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.08em;
  padding: 0.42rem 0.95rem;
  border-radius: 2px;
  border: 1px solid rgba(45, 62, 44, 0.28);
  background: rgba(255, 255, 255, 0.45);
  color: #364535;
  transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease;
}

.journal-mode-btn:hover {
  border-color: #9e4b42;
}

.journal-mode-btn.is-active {
  background: #182318;
  border-color: #182318;
  color: #f4efe6;
}

.journal-state {
  color: #536051;
}

.journal-retry-btn {
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  padding: 0.5rem 1.2rem;
  border-radius: 2px;
  border: 1px solid #182318;
  background: #182318;
  color: #f4efe6;
}

.font-display {
  font-family: var(--font-display, 'Cormorant Garamond', serif);
}

.font-accent {
  font-family: var(--font-accent, 'EB Garamond', serif);
  font-style: italic;
}

/* Ledger Entry Row */
.blog-row {
  border-bottom: 1px dashed rgba(56, 70, 54, 0.22);
  padding: 2.25rem 0.5rem;
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
  align-items: start;
  cursor: pointer;
  transition: background-color 260ms ease, padding-inline 260ms ease;
}

@media (min-width: 768px) {
  .blog-row {
    grid-template-columns: 2.4fr 7.6fr;
    gap: 2.5rem;
  }
}

.blog-row:hover {
  background: rgba(45, 62, 44, 0.05);
}

.blog-row:hover .blog-title {
  color: #9e4b42;
}

.entry-no {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  letter-spacing: 0.16em;
  color: #8b7a5e;
  margin-bottom: 0.2rem;
}

.entry-date {
  color: #4b5848;
  letter-spacing: 0.08em;
  font-size: 0.95rem;
}

.entry-cat {
  display: inline-block;
  font-family: var(--font-mono);
  font-size: 0.7rem;
  letter-spacing: 0.08em;
  padding: 0.16rem 0.55rem;
  border: 1px solid rgba(158, 75, 66, 0.35);
  background: rgba(158, 75, 66, 0.08);
  color: #8c3f37;
}

.entry-time {
  color: #6a7566;
}

.blog-title {
  color: #162017;
  transition: color 240ms ease;
}

.entry-summary {
  color: #3f4d3e;
}

.entry-tag {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  padding: 0.15rem 0.55rem;
  border: 1px solid rgba(56, 70, 54, 0.2);
  background: rgba(255, 255, 255, 0.42);
  color: #445343;
}

.entry-read-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.1em;
  color: #182318;
  border-bottom: 1px solid rgba(24, 35, 24, 0.4);
  margin-left: 0.35rem;
  text-decoration: none;
}

.pagination {
  border-top: 1px solid rgba(56, 70, 54, 0.2);
}

.page-btn {
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: 0.76rem;
  padding: 0.45rem 0.95rem;
  border-radius: 2px;
  border: 1px solid rgba(45, 62, 44, 0.32);
  background: rgba(255, 255, 255, 0.5);
  color: #182318;
  transition: background-color 180ms ease, color 180ms ease;
}

.page-btn:hover:not(:disabled) {
  background: #182318;
  color: #f4efe6;
}

.page-btn:disabled {
  opacity: 0.35;
  pointer-events: none;
}

.page-info {
  color: #536051;
}
</style>
