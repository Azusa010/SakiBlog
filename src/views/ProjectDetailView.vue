<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { CATEGORY_LABELS, type ProjectItem } from '@/data/projects'
import { getProject, getProjectImage, getProjectNeighbors, getScrubVideo } from '@/lib/projects'
import ProjectInteractiveLab from '@/components/ProjectInteractiveLab.vue'

const route = useRoute()
const project = computed<ProjectItem | undefined>(() => getProject(String(route.params.id)))
const neighbors = computed(() => (project.value ? getProjectNeighbors(project.value) : { previous: null, next: null }))
const image = computed(() => (project.value ? getProjectImage(project.value) : ''))

function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/*
 * 桌面端(精确指针 + 允许动效)把主图做成电影式 hero:视频通栏铺满首屏并被钉住,
 * 滚轮就是播放头——滚到哪放到哪。手机与减少动效时保持原来的自动播放布局。
 * 必须在首次渲染前定下来,否则 <video> 会先自动播放起来。
 */
const scrub =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: fine)').matches &&
  !reducedMotion()

const allowMotion = ref(!reducedMotion())
let motionQuery: MediaQueryList | null = null

function updateMotion(event: MediaQueryListEvent | MediaQueryList) {
  allowMotion.value = !event.matches
}

const heroEl = ref<HTMLElement | null>(null)
const mediaEl = ref<HTMLElement | null>(null)
const videoEl = ref<HTMLVideoElement | null>(null)

/*
 * 滚动即播放头:主图由 CSS sticky 钉住(见样式),这里只把钉住期间的滚动进度换成视频时间。
 * 不引 GSAP——这个页面是全站最轻的,为一个滚动联动多下 43KB(gzip)的动画库不划算。
 */
function startScrub(video: HTMLVideoElement, hero: HTMLElement, media: HTMLElement): () => void {
  const frame = 1 / 20
  let target = 0
  let current = 0
  let rafId = 0
  let lastTime = -1

  const render = () => {
    rafId = 0
    // 阻尼追随,手感相当于 scrub 的平滑
    current += (target - current) * 0.2
    const duration = video.duration
    if (duration && Number.isFinite(duration)) {
      // 对齐到 20fps 的帧网格:同一帧不重复 seek(每次 seek 最多解码 12 帧)
      const next = Math.min(Math.round((current * duration) / frame) * frame, Math.max(duration - frame, 0))
      if (Math.abs(next - lastTime) >= frame - 1e-4) {
        lastTime = next
        video.currentTime = next
      }
    }
    // 追上滚动位置就停:页面静止时没有任何开销
    if (Math.abs(target - current) > 0.0005) rafId = requestAnimationFrame(render)
  }
  const measure = () => {
    // 钉住期间可滚动的距离 = hero 高度 − 主图高度
    const range = hero.offsetHeight - media.offsetHeight
    target = range > 0 ? Math.min(Math.max((window.scrollY - hero.offsetTop) / range, 0), 1) : 0
    rafId ||= requestAnimationFrame(render)
  }

  window.addEventListener('scroll', measure, { passive: true })
  window.addEventListener('resize', measure)
  measure()
  return () => {
    cancelAnimationFrame(rafId)
    window.removeEventListener('scroll', measure)
    window.removeEventListener('resize', measure)
  }
}

let stopScrub: (() => void) | null = null

onMounted(() => {
  if (typeof window.matchMedia !== 'function') return
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  updateMotion(motionQuery)
  motionQuery.addEventListener('change', updateMotion)

  if (scrub && videoEl.value && heroEl.value && mediaEl.value) {
    stopScrub = startScrub(videoEl.value, heroEl.value, mediaEl.value)
  }
})

onBeforeUnmount(() => {
  stopScrub?.()
  motionQuery?.removeEventListener('change', updateMotion)
})
</script>

<template>
  <article v-if="project" class="project-detail" :class="{ 'is-scrub': scrub }">
    <header ref="heroEl" class="project-hero">
      <div class="hero-copy">
        <RouterLink to="/projects" class="back-link">← 返回作品集</RouterLink>
        <p class="project-subtitle">{{ project.subtitle }}</p>
        <!-- 标题与主图带共享元素名:从作品列表点进来时,缩略图飞成这张通栏主图 -->
        <h1 :style="{ viewTransitionName: `project-title-${project.id}` }">{{ project.title }}</h1>
      </div>

      <div
        ref="mediaEl"
        class="project-media"
        :style="{ viewTransitionName: `project-media-${project.id}` }"
      >
        <video
          v-if="project.videoUrl"
          ref="videoEl"
          :src="scrub ? getScrubVideo(project.videoUrl) : project.videoUrl"
          :poster="image"
          :autoplay="allowMotion && !scrub"
          loop
          muted
          playsinline
          :preload="scrub ? 'auto' : 'metadata'"
          aria-label="项目演示视频"
        ></video>
        <img v-else :src="image" :alt="`${project.title} 项目视觉`" />
      </div>

      <div class="project-brief">
        <p class="project-description">{{ project.description }}</p>
        <dl class="project-facts">
          <div><dt>类别</dt><dd>{{ CATEGORY_LABELS[project.category] }}</dd></div>
          <div><dt>年份</dt><dd>{{ project.year }}</dd></div>
          <div><dt>状态</dt><dd>{{ project.statusLabel }}</dd></div>
        </dl>
        <div class="project-actions">
          <a v-if="project.demoUrl" :href="project.demoUrl" target="_blank" rel="noopener noreferrer">
            查看演示 <span aria-hidden="true">↗</span>
          </a>
          <a v-if="project.githubUrl" :href="project.githubUrl" target="_blank" rel="noopener noreferrer">
            源代码 <span aria-hidden="true">↗</span>
          </a>
          <RouterLink v-if="project.articleUrl" :to="project.articleUrl">阅读相关文章</RouterLink>
        </div>
      </div>
    </header>

    <section class="project-story" aria-labelledby="highlights-title">
      <div>
        <h2 id="highlights-title">项目亮点</h2>
        <p class="story-note">从架构到交互，这个作品最重要的几个决定。</p>
      </div>
      <ul class="highlight-list">
        <li v-for="highlight in project.highlights" :key="highlight">
          <span class="highlight-mark" aria-hidden="true"></span>
          {{ highlight }}
        </li>
      </ul>
    </section>

    <ProjectInteractiveLab :project-id="project.id" />

    <section class="project-stack" aria-labelledby="stack-title">
      <h2 id="stack-title">技术栈</h2>
      <ul>
        <li v-for="tag in project.tags" :key="tag">{{ tag }}</li>
      </ul>
      <p v-if="project.metrics" class="project-metrics">{{ project.metrics }}</p>
    </section>

    <nav class="project-neighbors" aria-label="相邻作品">
      <RouterLink v-if="neighbors.previous" :to="`/projects/${neighbors.previous.id}`" class="neighbor previous">
        <span>上一个作品</span>
        <strong>{{ neighbors.previous.title }}</strong>
      </RouterLink>
      <span v-else></span>
      <RouterLink v-if="neighbors.next" :to="`/projects/${neighbors.next.id}`" class="neighbor next">
        <span>下一个作品</span>
        <strong>{{ neighbors.next.title }}</strong>
      </RouterLink>
    </nav>
  </article>

  <section v-else class="not-found" aria-labelledby="missing-title">
    <h1 id="missing-title">没有找到这个作品</h1>
    <p>它可能已被移除，或链接地址有误。</p>
    <RouterLink to="/projects">返回作品集</RouterLink>
  </section>
</template>

<style scoped>
.project-detail,
.not-found {
  width: min(100% - 2rem, var(--content-wide));
  margin-inline: auto;
  padding: 9rem 0 6rem;
}

.project-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  grid-template-rows: auto 1fr;
  gap: 0 clamp(2rem, 6vw, 6rem);
  align-items: start;
}

.hero-copy {
  grid-column: 1;
  grid-row: 1;
  align-self: end;
}

.project-brief {
  grid-column: 1;
  grid-row: 2;
  align-self: start;
}

.project-media {
  grid-column: 2;
  grid-row: 1 / 3;
  position: relative;
  align-self: center;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-radius: var(--radius-md);
  background: var(--color-bg-secondary);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.28);
}

.project-media :is(video, img) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.back-link {
  width: fit-content;
  margin-bottom: 2rem;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.project-subtitle {
  margin-bottom: 0.75rem;
  color: var(--color-accent);
  font-family: var(--font-accent);
  font-size: 1.125rem;
  font-style: italic;
}

h1 {
  margin-bottom: 1.25rem;
  font-size: clamp(3rem, 7vw, 6.5rem);
  line-height: 0.95;
  letter-spacing: -0.035em;
  overflow-wrap: anywhere;
}

.project-description {
  max-width: 34rem;
  margin-top: 2.5rem;
  color: var(--color-text-muted);
}

.project-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem 2.5rem;
  margin: 2rem 0;
  padding-top: 1.25rem;
  border-top: 1px solid var(--color-border);
}

.project-facts div {
  min-width: 7rem;
}

.project-facts dt {
  color: var(--color-text-dim);
  font-size: 0.75rem;
}

.project-facts dd {
  margin: 0.25rem 0 0;
  color: var(--color-text);
  font-size: 0.875rem;
}

.project-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.project-actions a {
  display: inline-flex;
  gap: 0.75rem;
  align-items: center;
  min-height: 44px;
  padding: 0.65rem 1rem;
  border: 1px solid var(--color-border-glow);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-size: 0.875rem;
  transition: background-color var(--dur-fast) ease, border-color var(--dur-fast) ease;
}

.project-actions a:first-child {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--color-accent-ink);
}

.project-actions a:hover {
  background: var(--color-surface-hover);
  border-color: var(--color-accent);
  color: var(--color-text);
}

/* ---------- 电影式 hero(桌面端) ----------
   主图通栏铺满首屏,用 sticky 钉住;标题块叠在它上面、随滚动上移,
   它比首屏高出的那 90svh 就是钉住期间的滚动距离(脚本据此换算视频进度)。
   简介跟在后面,落在正常的页面底色上。压在视频上的文字固定为亮色。 */
.project-detail.is-scrub {
  width: 100%;
  padding-top: 0;
}

.is-scrub .project-hero {
  display: flex;
  flex-direction: column;
}

.is-scrub .project-media {
  position: sticky;
  top: 0;
  order: -1;
  width: 100vw;
  height: 100svh;
  aspect-ratio: auto;
  border-radius: 0;
  box-shadow: none;
}

.is-scrub .project-media::after {
  content: 'SCROLL TO PLAY · 滚动播放';
  position: absolute;
  right: max(1rem, 6vw);
  bottom: 2.5rem;
  color: rgba(226, 232, 240, 0.7);
  font-family: var(--font-mono);
  font-size: 0.7rem;
  letter-spacing: 0.28em;
  pointer-events: none;
}

/* 一开始滚就淡出(不支持滚动时间线的浏览器里一直显示) */
@supports (animation-timeline: scroll()) {
  .is-scrub .project-media::after {
    animation: hint-fade linear both;
    animation-timeline: scroll(root);
    animation-range: 0 160px;
  }
}

@keyframes hint-fade {
  to {
    opacity: 0;
  }
}

.is-scrub .hero-copy {
  position: relative;
  z-index: 1;
  /* 网格里的 align-self: end 到了纵向 flex 里会变成"靠右 + 收缩",必须拉满 */
  align-self: stretch;
  margin-top: -100svh;
  min-height: 190svh;
  padding: 30svh max(1rem, 6vw) var(--space-xl);
  background: linear-gradient(
    to top,
    transparent 0%,
    transparent 38%,
    rgba(3, 7, 13, 0.5) 68%,
    rgba(3, 7, 13, 0.58) 100%
  );
}

.is-scrub .back-link {
  margin-bottom: 1.25rem;
  color: #cbd5e1;
}

.is-scrub h1 {
  color: #f8fafc;
  font-size: clamp(3.5rem, 10vw, 10rem);
  text-shadow: 0 2px 40px rgba(0, 0, 0, 0.45);
}

/* 简介是一张从画面下方升上来、盖在影片上的标本规格档案纸:与植物园材质一脉相承 */
.is-scrub .project-brief {
  position: relative;
  z-index: 1;
  width: min(100% - 2rem, var(--content-wide));
  margin: var(--space-2xl) auto 0;
  padding: var(--space-2xl) max(1.5rem, 5vw);
  border: 1px solid #cbbba0;
  border-top: 6px solid #233223;
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(247, 242, 232, 0.96), rgba(238, 230, 214, 0.95));
  color: #182318;
  box-shadow: 0 -18px 60px rgba(8, 14, 10, 0.45);
}

.is-scrub :is(.project-story, .project-stack, .project-neighbors) {
  width: min(100% - 2rem, var(--content-wide));
  margin-inline: auto;
  padding: clamp(2rem, 4vw, 3rem) max(1.5rem, 5vw);
  box-sizing: border-box;
  border-radius: 8px;
  border: 1px solid #cbbba0;
  background: rgba(246, 240, 228, 0.95);
  color: #182318;
}

.is-scrub .project-story,
.is-scrub .project-stack {
  margin-top: 1.5rem;
}

.is-scrub .project-neighbors {
  margin-top: 1.5rem;
  margin-bottom: 3rem;
}

.project-detail:not(.is-scrub) {
  padding: clamp(2rem, 4vw, 3.25rem);
  margin-top: 1.25rem;
  border-radius: 10px;
  border: 1px solid #cbbba0;
  border-top: 6px solid #233223;
  background: rgba(246, 240, 228, 0.95);
  color: #182318;
  box-shadow: 0 28px 72px rgba(8, 14, 10, 0.45);
}

.project-detail .project-description,
.project-detail .story-note,
.project-detail .project-facts dt,
.project-detail .neighbor span,
.project-detail .project-metrics {
  color: #536050;
}

.project-detail .project-facts dd,
.project-detail .neighbor strong,
.project-detail h2,
.project-detail .highlight-list li {
  color: #182318;
}

.project-detail:not(.is-scrub) h1,
.project-detail:not(.is-scrub) .back-link {
  color: #182318;
}

.project-detail .project-subtitle {
  color: #8b4a3e;
}

.project-detail .project-facts,
.project-detail .highlight-list li,
.project-detail .project-story,
.project-detail .project-neighbors {
  border-color: rgba(56, 70, 54, 0.18);
}

.project-detail .highlight-mark {
  background: #9e4b42;
}

.project-detail .project-stack li {
  border-color: rgba(56, 70, 54, 0.24);
  background: rgba(45, 62, 44, 0.06);
  color: #2b382a;
}

.project-detail .project-actions a {
  border-color: rgba(45, 62, 44, 0.32);
  color: #182318;
  background: rgba(255, 255, 255, 0.5);
  border-radius: 2px;
}

.project-detail .project-actions a:first-child {
  background: #182318;
  border-color: #182318;
  color: #f4efe6;
}

.project-detail .project-actions a:hover {
  background: #283827;
  border-color: #9e4b42;
  color: #f4efe6;
}

.not-found {
  padding: 3rem;
  border-radius: 10px;
  border: 1px solid #cbbba0;
  background: rgba(246, 240, 228, 0.94);
  color: #182318;
}

.not-found p {
  color: #4b5848;
}

.project-story {
  display: grid;
  grid-template-columns: 1fr 1.5fr;
  gap: 3rem;
  margin-top: clamp(4rem, 9vw, 8rem);
  padding-top: 3rem;
  border-top: 1px solid var(--color-border);
}

.story-note {
  max-width: 26rem;
  color: var(--color-text-muted);
}

.highlight-list,
.project-stack ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.highlight-list li {
  display: flex;
  gap: 1rem;
  align-items: baseline;
  padding: 1rem 0;
  border-bottom: 1px solid var(--color-border);
  font-size: clamp(1.05rem, 1.8vw, 1.35rem);
}

.highlight-mark {
  flex: 0 0 6px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-accent);
}

.project-stack {
  margin-top: 4rem;
}

.project-stack ul {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.project-stack li {
  padding: 0.4rem 0.85rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  font-family: var(--font-mono);
  font-size: 0.8125rem;
}

.project-neighbors {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  margin-top: 5rem;
  padding-top: 2rem;
  border-top: 1px solid var(--color-border);
}

.neighbor {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  color: var(--color-text-muted);
}

.neighbor span {
  font-size: 0.75rem;
}

.neighbor strong {
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 500;
}

.neighbor.next {
  text-align: right;
}

.not-found {
  max-width: var(--content-width);
  min-height: 70vh;
  padding-top: 18vh;
}

.not-found p {
  color: var(--color-text-muted);
}

@media (max-width: 767px) {
  .project-detail,
  .not-found {
    padding-top: 7rem;
  }

  .project-hero {
    grid-template-columns: 1fr;
  }

  .project-media {
    order: -1;
    grid-column: 1;
    grid-row: 1;
    aspect-ratio: 16 / 10;
  }

  .hero-copy {
    grid-row: 2;
  }

  .project-brief {
    grid-row: 3;
  }

  .project-story {
    grid-template-columns: 1fr;
    gap: 1rem;
  }

  .project-neighbors {
    gap: 1rem;
  }

  .neighbor strong {
    font-size: 1.35rem;
    overflow-wrap: anywhere;
  }
}
</style>
