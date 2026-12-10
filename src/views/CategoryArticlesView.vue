<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ApiError, fetchCategory, fetchPostsOfCategory, type PostSummary } from '@/api/posts'
import { useCountUp } from '@/utils/countUp'
import PostCard from '@/components/PostCard.vue'

/**
 * 分类文章页(SRS FR-CATEGORY-002 ~ 004):
 * 展示当前分类名称、结果数量与该分类下的公开文章。
 */
const route = useRoute()

const category = ref<{ id: number; name: string; article_count: number } | null>(null)
const posts = ref<PostSummary[]>([])
const status = ref<'loading' | 'ready' | 'error' | 'not-found'>('loading')

async function load() {
  status.value = 'loading'
  try {
    category.value = await fetchCategory(String(route.params.id))
    posts.value = (await fetchPostsOfCategory(String(route.params.id))).items
    status.value = 'ready'
  } catch (error) {
    status.value = error instanceof ApiError && error.status === 404 ? 'not-found' : 'error'
  }
}

watch(() => route.params.id, load, { immediate: true })

const displayCount = useCountUp(computed(() => category.value?.article_count ?? 0))
</script>

<template>
  <section class="taxonomy-detail-page">
    <p v-if="status === 'loading'" class="state-box">正在拉开档案抽屉…</p>

    <div v-else-if="status === 'not-found'" class="state-box">
      <h1>分类不存在</h1>
      <p>这个分类可能已被删除。</p>
      <p><RouterLink to="/categories">返回分类集合</RouterLink> 或 <RouterLink to="/posts">浏览全部文章</RouterLink></p>
    </div>

    <div v-else-if="status === 'error'" class="state-box">
      <p>文章加载失败,请稍后重试。</p>
      <button type="button" @click="load">重试</button>
    </div>

    <template v-else-if="category">
      <header class="drawer-open-head">
        <RouterLink to="/categories" class="drawer-back">← 合上抽屉 · 返回档案柜</RouterLink>
        <h1 v-reveal="0">分类:{{ category.name }}</h1>
        <p v-reveal="1" class="result-count">共 {{ displayCount }} 篇文章</p>
      </header>

      <div v-if="posts.length === 0" class="state-box">
        <p>该分类下暂无公开文章。</p>
        <p><RouterLink to="/posts">浏览全部文章</RouterLink> 或 <RouterLink to="/categories">返回分类集合</RouterLink></p>
      </div>
      <PostCard v-for="(post, index) in posts" v-else :key="post.id" :post="post" :index="index" />
    </template>
  </section>
</template>

<style scoped>
.taxonomy-detail-page {
  position: relative;
  max-width: 66rem;
  margin-inline: auto;
  padding: 1rem 0.5rem 2rem;
}

.drawer-open-head {
  padding: 1.75rem 2rem;
  margin-bottom: 1.5rem;
  border-radius: 8px;
  border: 1px solid rgba(213, 178, 120, 0.3);
  background: rgba(18, 27, 19, 0.82);
  backdrop-filter: blur(12px);
  color: #f6f0e4;
}

.drawer-back {
  display: inline-block;
  margin-bottom: 0.75rem;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.1em;
  color: #d5b278;
  text-decoration: none;
}

.drawer-open-head h1 {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(2rem, 4vw, 3rem);
  font-weight: 500;
  color: #f6f0e4;
}

.result-count {
  margin: 0.45rem 0 0;
  color: rgba(244, 239, 230, 0.76);
  font-family: var(--font-mono);
  font-size: 0.75rem;
  letter-spacing: 0.1em;
}

.state-box {
  padding: 2.5rem 1.5rem;
  text-align: center;
  border-radius: 8px;
  border: 1px solid #cbbba0;
  background: rgba(246, 240, 228, 0.94);
  color: #4b5848;
}

.state-box button {
  padding: 0.45rem 1rem;
  border: 1px solid #182318;
  background: #182318;
  color: #f4efe6;
  cursor: pointer;
}
</style>
