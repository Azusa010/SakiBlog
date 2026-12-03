<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { CATEGORY_LABELS, type ProjectItem } from '@/data/projects'
import { getProject, getProjectImage, getProjectNeighbors } from '@/lib/projects'

const route = useRoute()
const project = computed<ProjectItem | undefined>(() => getProject(String(route.params.id)))
const neighbors = computed(() => (project.value ? getProjectNeighbors(project.value) : { previous: null, next: null }))
const image = computed(() => (project.value ? getProjectImage(project.value) : ''))
const allowMotion = ref(
  typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function' ||
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
)
let motionQuery: MediaQueryList | null = null

function updateMotion(event: MediaQueryListEvent | MediaQueryList) {
  allowMotion.value = !event.matches
}

onMounted(() => {
  if (typeof window.matchMedia !== 'function') return
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  updateMotion(motionQuery)
  motionQuery.addEventListener('change', updateMotion)
})

onBeforeUnmount(() => {
  motionQuery?.removeEventListener('change', updateMotion)
})
</script>

<template>
  <article v-if="project" class="project-detail">
    <header class="project-hero">
      <RouterLink to="/projects" class="back-link">← 返回作品集</RouterLink>
      <div class="hero-copy">
        <p class="project-subtitle">{{ project.subtitle }}</p>
        <h1>{{ project.title }}</h1>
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
      <div class="project-media">
        <video
          v-if="project.videoUrl"
          :src="project.videoUrl"
          :poster="image"
          :autoplay="allowMotion"
          loop
          muted
          playsinline
          preload="metadata"
          aria-label="项目演示视频"
        ></video>
        <img v-else :src="image" :alt="`${project.title} 项目视觉`" />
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
  gap: clamp(2rem, 6vw, 6rem);
  align-items: center;
}

.back-link {
  grid-column: 1 / -1;
  width: fit-content;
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

.project-media {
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

  .project-hero,
  .project-story {
    grid-template-columns: 1fr;
  }

  .project-media {
    order: -1;
    aspect-ratio: 16 / 10;
  }

  .project-story {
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
