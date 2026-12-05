<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { fetchPosts, type PostSummary } from '@/api/posts'
import { CATEGORY_LABELS, PROJECTS_DATA } from '@/data/projects'
import { vSplit } from '@/directives/split'

/**
 * 首页收尾的"内容桥":把 mood board 接到真实的笔记与作品上。
 * 首页原先以一句 "To be continued..." 结束,除了顶部导航没有任何通往文章的入口。
 * 标题带 view-transition-name:点进详情页时,标题会飞成详情页的标题(见 router/index.ts)。
 */
const posts = ref<PostSummary[]>([])
const notesStatus = ref<'loading' | 'ready' | 'error'>('loading')
const works = PROJECTS_DATA.slice(0, 4)

onMounted(async () => {
  try {
    posts.value = (await fetchPosts(1, 4)).items
    notesStatus.value = 'ready'
  } catch {
    notesStatus.value = 'error'
  }
})

const pad = (n: number) => String(n).padStart(2, '0')
</script>

<template>
  <section class="bridge" aria-label="笔记与作品索引">
    <h2 v-split class="bridge-title">To be <span class="bridge-accent">continued</span></h2>

    <div class="bridge-grid">
      <div class="ledger">
        <p class="ledger-head">
          <span>From the Notebook</span>
          <span class="ledger-cn">最新笔记</span>
        </p>

        <ul v-if="posts.length > 0" class="ledger-list">
          <li v-for="(post, i) in posts" :key="post.id" v-reveal="i">
            <RouterLink :to="`/posts/${post.id}`" class="row">
              <span class="row-no">{{ pad(i + 1) }}</span>
              <time class="row-meta" :datetime="post.published_at">{{
                post.published_at.slice(0, 10)
              }}</time>
              <span class="row-title" :style="{ viewTransitionName: `post-title-${post.id}` }">{{
                post.title
              }}</span>
              <span class="row-arrow" aria-hidden="true">→</span>
            </RouterLink>
          </li>
        </ul>

        <!-- 新站还没有文章(或接口不可达)时也要像个完整的收尾,而不是一个坏掉的列表 -->
        <p v-else class="ledger-empty">
          <template v-if="notesStatus === 'loading'">正在翻开卷轴…</template>
          <template v-else-if="notesStatus === 'error'">笔记暂时取不到。</template>
          <template v-else>第一篇笔记还在装订。</template>
          <RouterLink to="/posts" class="ledger-link">去看看卷轴 →</RouterLink>
        </p>
      </div>

      <div class="ledger">
        <p class="ledger-head">
          <span>Selected Works</span>
          <span class="ledger-cn">精选作品</span>
        </p>

        <ul class="ledger-list">
          <li v-for="(project, i) in works" :key="project.id" v-reveal="i + 1">
            <RouterLink :to="`/projects/${project.id}`" class="row">
              <span class="row-no">{{ pad(i + 1) }}</span>
              <!-- 作品行没有日期:标题占满中间两列,下面挂一行类别 -->
              <span
                class="row-title row-title--work"
                :style="{ viewTransitionName: `project-title-${project.id}` }"
              >
                {{ project.title }}
                <span class="row-cat">{{ CATEGORY_LABELS[project.category].split(' · ')[0] }}</span>
              </span>
              <span class="row-arrow" aria-hidden="true">↗</span>
            </RouterLink>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.bridge {
  padding: 7rem max(var(--space-md), 5vw) 8rem;
  border-top: 1px solid color-mix(in oklab, var(--t-white) 6%, transparent);
}

.bridge-title {
  margin: 0 0 var(--space-2xl);
  font-family: var(--font-display);
  font-weight: 500;
  font-size: clamp(3.25rem, 9vw, 8.5rem);
  line-height: 0.95;
  letter-spacing: -0.02em;
  color: var(--t-heading);
}

.bridge-accent {
  font-family: var(--font-accent);
  font-style: italic;
  color: var(--t-blue-200);
}

.bridge-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(2rem, 6vw, 6rem);
}

.ledger-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--space-sm);
  margin: 0 0 var(--space-sm);
  padding-bottom: var(--space-2xs);
  border-bottom: 1px solid color-mix(in oklab, var(--t-white) 14%, transparent);
  font-family: var(--font-accent);
  font-style: italic;
  font-size: 1.15rem;
  color: var(--t-heading-2);
}

.ledger-cn {
  font-family: var(--font-mono);
  font-style: normal;
  font-size: 0.7rem;
  letter-spacing: 0.2em;
  color: var(--t-dim);
}

.ledger-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* 行 = 编号 | 日期 | 标题 | 箭头 */
.row {
  display: grid;
  grid-template-columns: 2.25rem auto minmax(0, 1fr) auto;
  align-items: baseline;
  gap: var(--space-sm);
  padding: 1.15rem 0;
  border-bottom: 1px solid color-mix(in oklab, var(--t-white) 8%, transparent);
  color: var(--t-heading);
  transition: padding-left var(--dur-base) var(--ease-out);
}

.row-no,
.row-meta {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  color: var(--t-dim);
  white-space: nowrap;
}

.row-title {
  min-width: 0;
  font-family: var(--font-display);
  font-size: clamp(1.5rem, 2.6vw, 2.1rem);
  font-weight: 500;
  line-height: 1.15;
  transition: color var(--dur-base) ease;
}

.row-title--work {
  grid-column: 2 / 4;
}

.row-cat {
  display: block;
  margin-top: 0.2rem;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  font-weight: 400;
  letter-spacing: 0.2em;
  color: var(--t-dim);
}

.row-arrow {
  justify-self: end;
  font-family: var(--font-mono);
  font-size: 1rem;
  color: var(--t-accent);
  opacity: 0;
  transform: translateX(-8px);
  transition:
    opacity var(--dur-base) ease,
    transform var(--dur-base) var(--ease-out);
}

.row:hover {
  padding-left: 0.6rem;
}

.row:hover .row-title {
  color: var(--t-accent);
}

.row:hover .row-arrow {
  opacity: 1;
  transform: none;
}

.ledger-empty {
  margin: 0;
  padding: 1.15rem 0;
  border-bottom: 1px solid color-mix(in oklab, var(--t-white) 8%, transparent);
  color: var(--t-body);
}

.ledger-link {
  margin-left: 0.75rem;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  letter-spacing: 0.12em;
  color: var(--t-accent);
}

@media (max-width: 767px) {
  .bridge {
    padding-top: 5rem;
    padding-bottom: 5rem;
  }

  .bridge-grid {
    grid-template-columns: 1fr;
    gap: var(--space-xl);
  }

  /* 窄屏去掉日期列,标题占两列 */
  .row-meta {
    display: none;
  }

  .row-title {
    grid-column: 2 / 4;
  }
}
</style>
