<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { fetchSearch, type SearchResult } from '@/api/posts'
import { soundscape } from '@/lib/soundscape'
import { useCountUp } from '@/utils/countUp'
import PostCard from '@/components/PostCard.vue'

/**
 * 搜索结果页(SRS FR-SEARCH-004 ~ 006):
 * 标本室目录检索台——内置实体卡片索引输入框。
 */
const route = useRoute()
const router = useRouter()

const query = computed(() => String(route.query.q ?? '').trim())
const draftQuery = ref(query.value)
const result = ref<SearchResult | null>(null)
const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')

async function load() {
  status.value = 'loading'
  try {
    result.value = await fetchSearch(query.value)
    status.value = 'ready'
  } catch {
    status.value = 'error'
  }
}

function submitSearch() {
  const q = draftQuery.value.trim()
  soundscape.playPageTurn()
  void router.push(q ? { path: '/search', query: { q } } : { path: '/search' })
}

watch(
  query,
  (q) => {
    draftQuery.value = q
    if (q) void load()
    else status.value = 'idle'
  },
  { immediate: true },
)

const displayTotal = useCountUp(computed(() => result.value?.total ?? 0))
</script>

<template>
  <div class="index-desk-page">
    <section class="index-desk-card">
      <span class="desk-kicker">ROOM III · LIBRARY CARD INDEX · 档案室目录检索台</span>
      <h1 class="desk-title">全域检索</h1>
      <p class="desk-sub">穿透标题、正文、分类与植物吊牌的档案索引卡片机。</p>

      <form class="index-search-form" @submit.prevent="submitSearch">
        <input
          v-model="draftQuery"
          type="search"
          class="index-search-input"
          placeholder="输入关键词翻找档案（例：Vue、FastAPI、Agent）…"
          aria-label="搜索全站文章"
        />
        <button type="submit" class="index-search-btn">
          翻找档案 →
        </button>
      </form>
    </section>

    <div v-if="status === 'idle'" class="desk-state">
      <p>在上方索引卡输入关键词，开始查找文章。</p>
    </div>

    <div v-else-if="status === 'loading'" class="desk-state">
      <div class="state-spinner" aria-hidden="true" />
      <p>正在翻检目录索引卡…</p>
    </div>

    <div v-else-if="status === 'error'" class="desk-state">
      <p>搜索失败，请稍后重试。</p>
      <button type="button" class="retry-btn" @click="load">重试</button>
    </div>

    <template v-else-if="result">
      <p v-reveal="0" class="result-count">
        关键词「{{ result.query }}」共匹配 <span class="kinetic-number">{{ displayTotal }}</span> 篇文章
      </p>

      <div v-if="result.items.length === 0" class="desk-state">
        <p>没有找到匹配的文章。</p>
        <p>换个关键词试试，或 <RouterLink to="/posts" class="desk-link">浏览全部文章</RouterLink>。</p>
      </div>

      <div v-else class="post-feed">
        <PostCard v-for="(post, index) in result.items" :key="post.id" :post="post" :index="index" />
      </div>
    </template>
  </div>
</template>

<style scoped>
.index-desk-page {
  position: relative;
  max-width: 66rem;
  margin-inline: auto;
  padding: 1rem 0.5rem 2rem;
}

.index-desk-card {
  padding: clamp(1.75rem, 4vw, 3rem);
  margin-bottom: 1.75rem;
  border-radius: 8px;
  border: 1px solid #cbbba0;
  border-top: 6px solid #2b3c2a;
  background: linear-gradient(175deg, rgba(248, 243, 234, 0.96), rgba(238, 230, 214, 0.94));
  color: #182318;
  box-shadow: 0 28px 70px rgba(8, 14, 10, 0.42);
}

.desk-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.16em;
  color: #7c4d3e;
  margin-bottom: 0.5rem;
}

.desk-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(2.4rem, 5vw, 3.6rem);
  font-weight: 500;
  color: #162017;
  line-height: 1;
}

.desk-sub {
  margin: 0.65rem 0 1.4rem;
  color: #4b5848;
  font-size: 0.95rem;
}

.index-search-form {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
}

.index-search-input {
  flex: 1 1 240px;
  padding: 0.75rem 1rem;
  border: 1px solid rgba(56, 70, 54, 0.32);
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.78);
  color: #182318;
  font-family: var(--font-mono);
  font-size: 0.9rem;
  outline: none;
}

.index-search-input:focus {
  border-color: #9e4b42;
  background: #ffffff;
}

.index-search-btn {
  padding: 0.75rem 1.35rem;
  border: 1px solid #182318;
  border-radius: 2px;
  background: #182318;
  color: #f4efe6;
  font-family: var(--font-mono);
  font-size: 0.8rem;
  letter-spacing: 0.1em;
  cursor: pointer;
}

.index-search-btn:hover {
  background: #283827;
}

.desk-state {
  padding: 2.75rem 1.5rem;
  text-align: center;
  border-radius: 8px;
  border: 1px solid #cbbba0;
  background: rgba(246, 240, 228, 0.92);
  color: #4b5848;
}

.desk-link {
  color: #8c3f37;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.result-count {
  margin: 0 0 1.25rem;
  padding: 0.45rem 0.9rem;
  display: inline-block;
  border-radius: 2px;
  background: rgba(18, 27, 19, 0.82);
  border: 1px solid rgba(213, 178, 120, 0.35);
  color: #f4efe6;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  letter-spacing: 0.08em;
}

.state-spinner {
  width: 24px;
  height: 24px;
  margin: 0 auto 0.75rem;
  border: 2px solid rgba(45, 62, 44, 0.2);
  border-top-color: #233223;
  border-radius: 999px;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.retry-btn {
  margin-top: 0.75rem;
  padding: 0.45rem 1.1rem;
  border: 1px solid #182318;
  background: #182318;
  color: #f4efe6;
  cursor: pointer;
}
</style>
