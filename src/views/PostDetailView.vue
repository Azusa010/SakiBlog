<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ApiError, fetchPost, type PostDetail as PostDetailData } from '@/api/posts'
import { estimateReadingMinutes, renderMarkdown } from '@/markdown'
import { scrollToElement } from '@/lib/smoothScroll'
import { soundscape } from '@/lib/soundscape'
import { useCountUp } from '@/utils/countUp'

/**
 * 文章详情页(SRS FR-ARTICLE-001 ~ 008):
 * 双栏协同先锋阅读流: 侧翼动态阅读中枢 + 65ch 黄金可读正文。
 */
const route = useRoute()

const post = ref<PostDetailData | null>(null)
const status = ref<'loading' | 'ready' | 'error' | 'not-found'>('loading')
const contentEl = ref<HTMLElement | null>(null)
const activeHeading = ref('')
const folioPaperMode = ref(true)
const readProgress = ref(0)

function toggleFolioPaper() {
  folioPaperMode.value = !folioPaperMode.value
  soundscape.playPageTurn()
}

let onScrollProgress: (() => void) | null = null
onMounted(() => {
  onScrollProgress = () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
    readProgress.value = Math.max(0, Math.min(1, window.scrollY / max))
  }
  window.addEventListener('scroll', onScrollProgress, { passive: true })
  onScrollProgress()
})

const renderedContent = computed(() => (post.value ? renderMarkdown(post.value.content) : ''))
const readingMinutes = computed(() => (post.value ? estimateReadingMinutes(post.value.content) : 0))
const displayMinutes = useCountUp(readingMinutes)

interface TocItem {
  id: string
  text: string
  level: number
}

const toc = computed<TocItem[]>(() => {
  if (!post.value) return []
  const doc = new DOMParser().parseFromString(renderedContent.value, 'text/html')
  return Array.from(doc.querySelectorAll('h2, h3, h4')).map((el, index) => ({
    id: `heading-${index}`,
    text: el.textContent ?? '',
    level: Number(el.tagName[1]),
  }))
})

let headingObserver: IntersectionObserver | null = null

watch(renderedContent, async () => {
  await nextTick()
  const headings = contentEl.value?.querySelectorAll('h2, h3, h4') ?? []
  headings.forEach((el, index) => el.setAttribute('id', `heading-${index}`))

  headingObserver?.disconnect()
  if (typeof IntersectionObserver === 'function' && headings.length > 0) {
    headingObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            activeHeading.value = entry.target.id
          }
        }
      },
      { rootMargin: '-15% 0px -70% 0px' },
    )
    headings.forEach((el) => headingObserver?.observe(el))
  }
})

onBeforeUnmount(() => {
  headingObserver?.disconnect()
  if (onScrollProgress) window.removeEventListener('scroll', onScrollProgress)
})

function scrollToHeading(id: string) {
  const el = document.getElementById(id)
  if (el) scrollToElement(el)
}

// 代码块的"复制"按钮在 v-html 里生成(markdown.ts),这里用事件委托接住
async function onContentClick(event: MouseEvent) {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button.code-copy')
  if (!button) return
  const code = button.closest('.code-block')?.querySelector('code')?.textContent ?? ''
  try {
    await navigator.clipboard.writeText(code)
    button.textContent = '已复制 ✓'
  } catch {
    button.textContent = '复制失败'
  }
  window.setTimeout(() => {
    button.textContent = '复制'
  }, 1600)
}

async function load() {
  status.value = 'loading'
  try {
    post.value = await fetchPost(String(route.params.id))
    status.value = 'ready'
  } catch (error) {
    status.value = error instanceof ApiError && error.status === 404 ? 'not-found' : 'error'
  }
}

watch(() => route.params.id, load, { immediate: true })
</script>

<template>
  <article class="article-page">
    <div v-if="status === 'loading'" class="state-box loading">
      <div class="state-spinner" aria-hidden="true"></div>
      <p>正在展卷…</p>
    </div>

    <div v-else-if="status === 'not-found'" class="state-box not-found">
      <h1>文章不存在</h1>
      <p>这篇文章可能已被删除，或尚未公开。</p>
      <p class="state-links">
        <RouterLink to="/posts">返回文章列表</RouterLink> 或
        <RouterLink to="/">回首页</RouterLink>
      </p>
    </div>

    <div v-else-if="status === 'error'" class="state-box error">
      <p>文章加载失败，请稍后重试。</p>
      <button type="button" class="retry-btn" @click="load">重试</button>
    </div>

    <template v-else-if="post">
      <div class="reader-shell">
        <!-- 侧翼阅读中枢 (Left Rail) -->
        <aside class="reader-rail">
          <div class="rail-sticky">
            <RouterLink to="/posts" class="rail-back">
              <span>← 全部卷轴</span>
            </RouterLink>

            <div class="reading-meta">
              <span class="meta-kicker">READING SPEED</span>
              <span class="meta-time">
                预计 <span class="kinetic-number">{{ displayMinutes }}</span> 分钟
              </span>
            </div>

            <button
              type="button"
              class="folio-mode-toggle"
              :class="{ 'is-paper': folioPaperMode }"
              :aria-pressed="folioPaperMode"
              @click="toggleFolioPaper"
            >
              <span>{{ folioPaperMode ? '🌙 切换极夜护眼' : '📖 切回纸本手记' }}</span>
            </button>

            <!-- 目录索引 (Toc) -->
            <nav v-if="toc.length > 0" v-reveal="1" class="toc" aria-label="文章目录">
              <strong class="toc-title">目录</strong>
              <ol>
                <li
                  v-for="heading in toc"
                  :key="heading.id"
                  :class="`level-${heading.level}`"
                >
                  <a
                    :href="`#${heading.id}`"
                    :class="{ active: heading.id === activeHeading }"
                    @click.prevent="scrollToHeading(heading.id)"
                  >
                    {{ heading.text }}
                  </a>
                </li>
              </ol>
            </nav>

          </div>
        </aside>

        <!-- 正文阅读主轴 (Right Main) -->
        <main class="reader-main" :class="{ 'is-folio-paper': folioPaperMode }">
          <!-- Crimson Silk Bookmark Ribbon tracking scroll progress -->
          <div
            v-if="folioPaperMode"
            class="silk-ribbon"
            :style="{ height: `${Math.round(52 + readProgress * 120)}px` }"
            aria-hidden="true"
          />
          <header class="post-header">
            <div class="header-tags">
              <span v-if="post.category" class="cat-badge">{{ post.category.name }}</span>
              <span v-for="tag in post.tags" :key="tag.id" class="tag-badge">#{{ tag.name }}</span>
            </div>

            <h1 class="post-title" :style="{ viewTransitionName: `post-title-${post.id}` }">
              {{ post.title }}
            </h1>

            <p v-reveal="0" class="post-meta">
              <time :datetime="post.published_at">{{ post.published_at.slice(0, 10) }}</time>
              <span v-if="post.category"> · {{ post.category.name }}</span>
              <span v-if="post.tags.length > 0"> · {{ post.tags.map((tag) => tag.name).join('、') }}</span>
              <span> · 预计阅读 <span class="kinetic-number">{{ displayMinutes }}</span> 分钟</span>
            </p>
          </header>

          <!-- renderMarkdown 输出已安全转义 -->
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div ref="contentEl" v-reveal="2" class="post-content" @click="onContentClick" v-html="renderedContent"></div>

          <!-- 上下篇导航 -->
          <nav
            v-if="post.prev || post.next"
            v-reveal="3"
            class="post-neighbors"
            aria-label="上下篇"
          >
            <RouterLink
              v-if="post.prev"
              :to="`/posts/${post.prev.id}`"
              class="neighbor neighbor-prev"
            >
              <span class="neighbor-dir">PREVIOUS</span>
              <span class="neighbor-title">← {{ post.prev.title }}</span>
            </RouterLink>
            <span v-else aria-hidden="true"></span>

            <RouterLink
              v-if="post.next"
              :to="`/posts/${post.next.id}`"
              class="neighbor neighbor-next"
            >
              <span class="neighbor-dir">NEXT</span>
              <span class="neighbor-title">{{ post.next.title }} →</span>
            </RouterLink>
          </nav>

          <p class="back-link">
            <RouterLink to="/posts">← 返回文章列表</RouterLink>
          </p>
        </main>
      </div>
    </template>
  </article>
</template>

<style scoped>
.article-page {
  position: relative;
  width: 100%;
  max-width: 78rem;
  margin-inline: 0;
}

.state-box {
  padding: var(--space-2xl) var(--space-md);
  text-align: center;
  background: var(--color-surface);
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
}

.state-spinner {
  width: 24px;
  height: 24px;
  margin: 0 auto var(--space-xs);
  border: 2px solid var(--color-border);
  border-top-color: var(--color-accent);
  border-radius: var(--radius-pill);
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.retry-btn {
  padding: var(--space-3xs) var(--space-md);
  background: transparent;
  border: 1px solid var(--color-accent);
  color: var(--color-accent);
  border-radius: var(--radius-xs);
  cursor: pointer;
}

/* 双栏协同先锋布局 */
.reader-shell {
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr);
  gap: clamp(2rem, 3.5vw, 3.5rem);
  align-items: start;
}

.reader-rail {
  position: relative;
}

.rail-sticky {
  position: sticky;
  top: 5.75rem;
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  padding: 1.25rem;
  background: rgba(20, 29, 21, 0.84);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(213, 178, 120, 0.3);
  border-radius: 6px;
  color: #f4efe6;
}

.rail-back {
  font-family: var(--font-mono);
  font-size: 0.78rem;
  letter-spacing: 0.1em;
  color: #d5b278;
  text-decoration: none;
  transition: color var(--dur-fast) ease;
}

.rail-back:hover {
  color: #f8f3e8;
}

.reading-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-family: var(--font-mono);
  font-size: 0.75rem;
}

.meta-kicker {
  font-size: 0.65rem;
  letter-spacing: 0.18em;
  color: var(--color-text-dim);
}

.meta-time {
  color: var(--color-accent);
}

.toc {
  display: flex;
  flex-direction: column;
  gap: var(--space-2xs);
  padding-top: var(--space-xs);
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.toc-title {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-text-dim);
}

.toc ol {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.toc li {
  font-size: 0.82rem;
  line-height: 1.4;
}

.toc li.level-3 {
  padding-left: var(--space-2xs);
}

.toc li.level-4 {
  padding-left: var(--space-sm);
}

.toc a {
  color: var(--color-text-muted);
  transition: color var(--dur-fast) ease;
}

.toc a:hover,
.toc a.active {
  color: var(--color-accent);
}

/* 正文主轴 */
.reader-main {
  width: 100%;
  max-width: 52rem;
  min-width: 0;
}

.post-header {
  margin-bottom: var(--space-xl);
  padding-bottom: var(--space-md);
  border-bottom: 1px solid var(--color-border);
}

.header-tags {
  display: flex;
  align-items: center;
  gap: var(--space-2xs);
  margin-bottom: var(--space-2xs);
}

.cat-badge {
  padding: 2px var(--space-2xs);
  border-radius: var(--radius-xs);
  background: var(--color-accent-glow);
  color: var(--color-accent);
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.1em;
}

.tag-badge {
  color: var(--color-text-dim);
  font-family: var(--font-mono);
  font-size: 0.72rem;
}

.post-title {
  margin: 0 0 var(--space-2xs);
  font-size: clamp(2rem, 3.8vw, 2.85rem);
  line-height: 1.25;
}

.post-meta {
  color: var(--color-text-dim);
  font-family: var(--font-mono);
  font-size: 0.75rem;
  letter-spacing: 0.08em;
}

/* Markdown 排版深度样式 */
.post-content {
  /* 代码高亮色板:深色为冷调蓝绿,浅色整体压深一档 */
  --code-kw: #93c5fd;
  --code-str: #86efac;
  --code-num: #fcd34d;
  --code-fn: #bfdbfe;
  --code-dec: #c4b5fd;
  --code-cmt: #64748b;
  font-size: 1.05rem;
  line-height: 1.85;
  color: var(--color-text);
  word-break: break-word;
}

:root[data-theme='light'] .post-content {
  --code-kw: #1d4ed8;
  --code-str: #047857;
  --code-num: #b45309;
  --code-fn: #1e40af;
  --code-dec: #6d28d9;
  --code-cmt: #94a3b8;
}

/* 金句拉引(> [!quote])与首字下沉:由 markdown.ts 生成标记,原先没有对应样式 */
:deep(.pull-quote) {
  margin: var(--space-xl) 0;
  padding: var(--space-xs) 0 var(--space-xs) var(--space-md);
  border-left: 2px solid var(--color-accent);
  font-family: var(--font-accent);
  font-style: italic;
  font-size: clamp(1.35rem, 2.4vw, 1.75rem);
  line-height: 1.5;
  color: var(--color-text);
}

:deep(.pull-quote p) {
  margin: 0;
}

:deep(.drop-cap) {
  float: left;
  padding: 0.06em 0.12em 0 0;
  color: var(--color-accent);
  font-family: var(--font-display);
  font-size: 4.4em;
  font-weight: 500;
  line-height: 0.8;
}

/* 代码块:语言标签 + 复制按钮 + 行号(CSS 计数器) */
:deep(.code-block) {
  margin: var(--space-lg) 0;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-secondary);
}

:deep(.code-bar) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.35rem 0.6rem 0.35rem 1.1rem;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text-dim);
  font-family: var(--font-mono);
  font-size: 0.68rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

:deep(.code-copy) {
  padding: 0.15rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-text-muted);
  font-family: var(--font-mono);
  font-size: 0.7rem;
  letter-spacing: 0.12em;
  cursor: pointer;
  transition:
    color var(--dur-fast) ease,
    border-color var(--dur-fast) ease;
}

:deep(.code-copy:hover) {
  border-color: var(--color-accent);
  color: var(--color-accent-high);
}

:deep(.cl) {
  position: relative;
  display: block;
  padding-left: 3.8rem;
}

:deep(.cl::before) {
  position: absolute;
  left: 0;
  width: 2.7rem;
  color: var(--color-text-dim);
  content: counter(line);
  counter-increment: line;
  text-align: right;
  opacity: 0.5;
  font-variant-numeric: tabular-nums;
}

:deep(.tok-kw) {
  color: var(--code-kw);
  font-weight: 500;
}

:deep(.tok-str) {
  color: var(--code-str);
}

:deep(.tok-num) {
  color: var(--code-num);
}

:deep(.tok-fn) {
  color: var(--code-fn);
}

:deep(.tok-dec) {
  color: var(--code-dec);
}

:deep(.tok-cmt) {
  color: var(--code-cmt);
  font-style: italic;
}

:deep(.post-content h2) {
  margin-top: var(--space-2xl);
  margin-bottom: var(--space-sm);
  padding-bottom: var(--space-3xs);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  font-size: clamp(1.45rem, 2.4vw, 1.9rem);
  letter-spacing: 0.01em;
}

:deep(.post-content h3) {
  margin-top: var(--space-xl);
  margin-bottom: var(--space-2xs);
  font-size: clamp(1.2rem, 1.8vw, 1.45rem);
}

:deep(.post-content h4) {
  margin-top: var(--space-lg);
  margin-bottom: var(--space-3xs);
  font-size: 1.15rem;
}

:deep(.post-content p) {
  margin-bottom: var(--space-md);
}

:deep(.post-content blockquote) {
  margin: var(--space-lg) 0;
  padding: var(--space-sm) var(--space-md);
  border-left: 3px solid var(--color-accent);
  background: var(--color-surface);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  font-style: italic;
  color: var(--color-text-muted);
}

:deep(.post-content pre) {
  margin: var(--space-lg) 0;
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-md);
  overflow-x: auto;
}

:deep(.post-content code) {
  font-family: var(--font-mono);
  font-size: 0.88em;
}

:deep(.post-content pre code) {
  font-size: 0.9em;
  line-height: 1.65;
}

/* 代码块外壳(.code-block)已经带了边框和底色,里面的 pre 要还原成裸的。必须写在上面那条 pre 规则之后:两者优先级相同 */
:deep(.code-block pre) {
  margin: 0;
  padding: var(--space-md) var(--space-md) var(--space-md) 0;
  border: none;
  background: transparent;
  backdrop-filter: none;
  counter-reset: line;
}

:deep(.code-block pre code) {
  font-size: 0.875rem;
}

:deep(.post-content hr) {
  height: 1px;
  margin: var(--space-xl) 0;
  border: 0;
  background: var(--color-border);
}

:deep(.post-content ul),
:deep(.post-content ol) {
  margin-bottom: var(--space-md);
  padding-left: var(--space-lg);
}

:deep(.post-content li) {
  margin-bottom: var(--space-2xs);
  line-height: 1.8;
}

:deep(.post-content table) {
  width: 100%;
  margin: var(--space-lg) 0;
  border-collapse: collapse;
}

:deep(.post-content th),
:deep(.post-content td) {
  padding: var(--space-xs) var(--space-sm);
  border: 1px solid var(--color-border);
}

:deep(.post-content th) {
  background: var(--color-surface);
  font-family: var(--font-mono);
  font-size: 0.85rem;
}

:deep(.post-content img) {
  max-width: 100%;
  height: auto;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border);
}

/* 上下篇导航 */
.post-neighbors {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-md);
  margin-top: var(--space-2xl);
  padding-top: var(--space-lg);
  border-top: 1px solid var(--color-border);
}

.neighbor {
  display: flex;
  flex-direction: column;
  gap: var(--space-3xs);
  padding: var(--space-sm);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  transition: all var(--dur-fast) ease;
}

.neighbor:hover {
  border-color: var(--color-accent);
  box-shadow: 0 4px 16px var(--color-accent-glow);
}

.neighbor-dir {
  font-family: var(--font-mono);
  font-size: 0.65rem;
  letter-spacing: 0.18em;
  color: var(--color-text-dim);
}

.neighbor-title {
  color: var(--color-text);
  font-size: 0.9rem;
}

.back-link {
  margin-top: var(--space-xl);
  font-size: 0.88rem;
}

@media (max-width: 900px) {
  .article-page {
    max-width: 100%;
  }

  .reader-shell {
    grid-template-columns: 1fr;
    gap: var(--space-lg);
  }

  .reader-rail {
    display: none;
  }

  .reader-main {
    max-width: 100%;
  }

  .post-neighbors {
    grid-template-columns: 1fr;
  }
}

/* Tactile Cotton-Paper Field Notebook Surface + Crimson Silk Bookmark */
.folio-mode-toggle {
  width: 100%;
  padding: 0.5rem 0.75rem;
  border-radius: var(--radius-xs);
  border: 1px solid var(--color-border);
  background: rgba(255, 255, 255, 0.04);
  color: var(--color-text-muted);
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  cursor: pointer;
  text-align: left;
  transition: border-color 200ms ease, color 200ms ease, background-color 200ms ease;
}

.folio-mode-toggle:hover,
.folio-mode-toggle.is-paper {
  border-color: #c8a97e;
  color: #f4dfba;
  background: rgba(200, 169, 126, 0.14);
}

.reader-main.is-folio-paper {
  position: relative;
  padding: clamp(2rem, 4vw, 3.5rem);
  border-radius: 6px;
  border: 1px solid #d7cab2;
  border-left: 7px solid #354634;
  background:
    linear-gradient(180deg, rgba(255, 252, 245, 0.96), rgba(244, 237, 224, 0.97));
  color: #1f281f;
  box-shadow:
    0 24px 64px rgba(8, 12, 10, 0.42),
    inset 0 0 0 1px rgba(255, 255, 255, 0.55);
  transition: background 320ms ease, color 320ms ease, padding 320ms ease;
}

.reader-main.is-folio-paper .post-title {
  color: #162017;
}

.reader-main.is-folio-paper .post-meta,
.reader-main.is-folio-paper .tag-badge {
  color: #5b6659;
}

.reader-main.is-folio-paper .cat-badge {
  background: rgba(45, 62, 44, 0.12);
  color: #2c432b;
}

.reader-main.is-folio-paper .post-content {
  color: #243024;
  --code-kw: #1d4ed8;
  --code-str: #047857;
  --code-num: #b45309;
  --code-fn: #1e40af;
  --code-dec: #6d28d9;
  --code-cmt: #748073;
}

.reader-main.is-folio-paper :deep(.post-content h2) {
  border-bottom-color: rgba(45, 62, 44, 0.18);
  color: #162017;
}

.reader-main.is-folio-paper :deep(.post-content blockquote) {
  background: rgba(226, 215, 196, 0.45);
  border-left-color: #9e4b42;
  color: #3b463a;
}

.reader-main.is-folio-paper .neighbor {
  background: rgba(235, 227, 211, 0.72);
  border-color: #cfc0a6;
}

.reader-main.is-folio-paper .neighbor-title {
  color: #182318;
}

.silk-ribbon {
  position: absolute;
  top: -1px;
  right: 2.25rem;
  width: 18px;
  background: linear-gradient(90deg, #8b332d, #b3473f 55%, #7e2b26);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - 10px), 0 100%);
  box-shadow: 0 6px 14px rgba(64, 18, 14, 0.35);
  transition: height 120ms linear;
  pointer-events: none;
}
</style>
