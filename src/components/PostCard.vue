<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { PostSummary } from '@/api/posts'

defineProps<{
  post: PostSummary
  /** 列表中的序号(从 0 开始),用于展示编号与非对称排版 */
  index?: number
}>()
</script>

<template>
  <article
    v-reveal="index"
    v-spotlight
    class="post-card"
    :class="{ 'is-featured': index === 0 }"
  >
    <div class="card-glass" aria-hidden="true"></div>

    <div class="post-content">
      <div class="post-head">
        <span v-if="index !== undefined" class="post-no" aria-hidden="true">
          NO.{{ String(index + 1).padStart(2, '0') }}
        </span>
        <span v-if="post.category" class="post-category">
          {{ post.category.name }}
        </span>
      </div>

      <h2 class="post-title">
        <RouterLink
          :to="`/posts/${post.id}`"
          :style="{ viewTransitionName: `post-title-${post.id}` }"
        >
          {{ post.title }}
        </RouterLink>
      </h2>

      <p class="post-summary">{{ post.summary }}</p>

      <div class="post-footer">
        <time class="post-date" :datetime="post.published_at">
          {{ post.published_at.slice(0, 10) }}
        </time>

        <div v-if="post.tags.length > 0" class="post-tags">
          <span v-for="tag in post.tags" :key="tag.id" class="tag-chip">
            #{{ tag.name }}
          </span>
        </div>

        <RouterLink :to="`/posts/${post.id}`" class="post-arrow" aria-label="阅读文章">
          <span>阅读</span>
          <svg class="arrow-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </RouterLink>
      </div>
    </div>
  </article>
</template>

<style scoped>
.post-card {
  position: relative;
  margin-bottom: var(--space-md);
  padding: var(--space-md) var(--space-lg);
  border-radius: 6px;
  background: linear-gradient(175deg, rgba(248, 243, 234, 0.96), rgba(238, 230, 214, 0.94));
  border: 1px solid #cbbba0;
  border-left: 5px solid #2b3c2a;
  color: #182318;
  transition:
    transform var(--dur-base) var(--ease-out),
    border-color var(--dur-base) ease,
    box-shadow var(--dur-base) ease;
  overflow: hidden;
  box-shadow: 0 12px 32px rgba(8, 14, 10, 0.28);
}

.card-glass {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(
    280px circle at var(--px, 50%) var(--py, 50%),
    rgba(213, 178, 120, 0.22),
    transparent 70%
  );
  opacity: 0;
  transition: opacity var(--dur-base) ease;
}

.post-card:hover {
  transform: translateY(-3px);
  border-color: #9e4b42;
  box-shadow: 0 18px 40px rgba(8, 14, 10, 0.38);
}

.post-card:hover .card-glass {
  opacity: 1;
}

/* 首张索引卡略加重装帧边 */
.post-card.is-featured {
  padding: var(--space-lg) var(--space-xl);
  border-left-color: #9e4b42;
}

.post-card.is-featured .post-title {
  font-size: clamp(1.35rem, 2.4vw, 1.8rem);
}

.post-content {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-2xs);
}

.post-head {
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.14em;
}

.post-no {
  color: #8b7653;
  font-weight: 600;
}

.post-category {
  padding: 1px 0.45rem;
  border: 1px solid rgba(158, 75, 66, 0.35);
  background: rgba(158, 75, 66, 0.08);
  color: #8c3f37;
}

.post-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(1.2rem, 1.9vw, 1.45rem);
  font-weight: 600;
  line-height: 1.3;
}

.post-title a {
  color: #162017;
  text-decoration: none;
  transition: color var(--dur-fast) ease;
}

.post-title a:hover {
  color: #9e4b42;
}

.post-summary {
  margin: var(--space-3xs) 0 0;
  color: #465445;
  font-size: 0.925rem;
  line-height: 1.65;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.post-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-sm);
  margin-top: var(--space-xs);
  padding-top: var(--space-xs);
  border-top: 1px dashed rgba(56, 70, 54, 0.2);
  font-family: var(--font-mono);
  font-size: 0.74rem;
  color: #647161;
}

.post-date {
  letter-spacing: 0.1em;
}

.post-tags {
  display: flex;
  align-items: center;
  gap: var(--space-2xs);
  flex-wrap: wrap;
}

.tag-chip {
  color: #536051;
}

.post-arrow {
  display: inline-flex;
  align-items: center;
  gap: var(--space-3xs);
  color: #182318;
  font-size: 0.74rem;
  letter-spacing: 0.1em;
  text-decoration: none;
  transition:
    transform var(--dur-fast) var(--ease-out),
    color var(--dur-fast) ease;
}

.arrow-icon {
  width: 0.85rem;
  height: 0.85rem;
  transition: transform var(--dur-fast) var(--ease-out);
}

.post-card:hover .post-arrow {
  color: #9e4b42;
}

.post-card:hover .arrow-icon {
  transform: translateX(3px);
}

@media (max-width: 640px) {
  .post-card {
    padding: var(--space-sm) var(--space-md);
  }

  .post-card.is-featured {
    padding: var(--space-md) var(--space-md);
  }

  .post-tags {
    display: none;
  }
}
</style>
