<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { fetchTags, type TagWithCount } from '@/api/posts'
import { soundscape } from '@/lib/soundscape'

/** 标签集合页(SRS FR-TAG-001): 标本室牛皮纸植物吊牌墙。 */
const tags = ref<TagWithCount[]>([])
const status = ref<'loading' | 'ready' | 'error'>('loading')

async function load() {
  status.value = 'loading'
  try {
    tags.value = await fetchTags()
    status.value = 'ready'
  } catch {
    status.value = 'error'
  }
}

function tagAngle(index: number): string {
  const angles = [-2.4, 1.8, -1.2, 2.2, -1.9, 1.1, -0.8, 2.5]
  return `${angles[index % angles.length] ?? 0}deg`
}

onMounted(load)
</script>

<template>
  <div class="tags-wall-page">
    <header class="wall-head">
      <div>
        <span class="wall-kicker">ROOM III · SPECIMEN HANG-TAGS · 牛皮纸植物吊牌墙</span>
        <h1 class="wall-title">思考标签</h1>
        <p class="wall-sub">每一枚穿孔牛皮纸吊牌都系着一组跨文章的概念脉络。</p>
      </div>
      <RouterLink to="/categories" class="wall-switch" @click="soundscape.playPageTurn()">
        ← 返回木质档案抽屉柜
      </RouterLink>
    </header>

    <div v-if="status === 'loading'" class="wall-state">
      <div class="state-spinner" aria-hidden="true" />
      <p>正在悬挂植物吊牌…</p>
    </div>

    <div v-else-if="status === 'error'" class="wall-state">
      <p>标签加载失败，请稍后重试。</p>
      <button type="button" class="retry-btn" @click="load">重试</button>
    </div>

    <div v-else-if="tags.length === 0" class="wall-state">
      <p>还没有任何标签。</p>
    </div>

    <div v-else class="pegboard">
      <ul class="tag-wall">
        <li v-for="(tag, index) in tags" :key="tag.id" v-reveal="index">
          <RouterLink
            :to="`/tags/${tag.id}`"
            class="kraft-tag"
            :style="{ '--tag-tilt': tagAngle(index) }"
            @click="soundscape.playPageTurn()"
          >
            <span class="tag-twine" aria-hidden="true" />
            <span class="tag-eyelet" aria-hidden="true" />
            <span class="tag-serial">TAG · {{ String(index + 1).padStart(2, '0') }}</span>
            <span class="tag-name">#{{ tag.name }}</span>
            <span class="tag-count">{{ tag.article_count }} 篇手记</span>
          </RouterLink>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.tags-wall-page {
  position: relative;
  max-width: 72rem;
  margin-inline: auto;
  padding: 1rem 0.5rem 2rem;
}

.wall-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 1.25rem;
  padding: clamp(1.5rem, 3.5vw, 2.5rem);
  margin-bottom: 2rem;
  border-radius: 10px;
  border: 1px solid rgba(213, 178, 120, 0.3);
  background: rgba(18, 27, 19, 0.8);
  backdrop-filter: blur(14px);
}

.wall-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.16em;
  color: #d5b278;
  margin-bottom: 0.55rem;
}

.wall-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(2.4rem, 5vw, 3.8rem);
  font-weight: 500;
  color: #f6f0e4;
  line-height: 1;
}

.wall-sub {
  margin: 0.65rem 0 0;
  color: rgba(244, 239, 230, 0.78);
  font-size: 0.95rem;
}

.wall-switch {
  padding: 0.5rem 1rem;
  border-radius: 2px;
  border: 1px solid rgba(213, 178, 120, 0.45);
  background: rgba(244, 239, 230, 0.08);
  color: #f6f0e4;
  font-family: var(--font-mono);
  font-size: 0.76rem;
  letter-spacing: 0.08em;
  text-decoration: none;
  transition: background-color 180ms ease, color 180ms ease;
}

.wall-switch:hover {
  background: #f4efe6;
  color: #182318;
}

.wall-state {
  padding: 3.5rem 1.5rem;
  text-align: center;
  border-radius: 10px;
  border: 1px solid #cbbba0;
  background: rgba(246, 240, 228, 0.94);
  color: #4b5848;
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

.pegboard {
  padding: 2.25rem 1.75rem;
  border-radius: 10px;
  border: 1px solid rgba(213, 178, 120, 0.25);
  background: rgba(22, 30, 22, 0.78);
  backdrop-filter: blur(12px);
}

.tag-wall {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 2rem 1.5rem;
  justify-content: center;
}

.kraft-tag {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  min-width: 148px;
  padding: 1.8rem 1.25rem 1.1rem;
  background: linear-gradient(175deg, #efe4ce, #dfcfb0);
  border: 1px solid #b59d76;
  clip-path: polygon(16% 0, 84% 0, 100% 18%, 100% 100%, 0 100%, 0 18%);
  color: #1b261b;
  text-decoration: none;
  transform-origin: top center;
  transform: rotate(var(--tag-tilt, 0deg));
  box-shadow: 0 14px 28px rgba(6, 10, 7, 0.38);
  transition: transform 280ms cubic-bezier(0.16, 1, 0.3, 1), background-color 220ms ease;
}

.kraft-tag:hover {
  transform: rotate(0deg) translateY(-4px) scale(1.04);
}

.tag-twine {
  position: absolute;
  top: -16px;
  left: 50%;
  width: 1.5px;
  height: 22px;
  background: #a48a62;
  transform: translateX(-50%);
}

.tag-eyelet {
  position: absolute;
  top: 10px;
  left: 50%;
  width: 11px;
  height: 11px;
  border-radius: 999px;
  transform: translateX(-50%);
  background: #233022;
  border: 2px solid #b08f57;
}

.tag-serial {
  font-family: var(--font-mono);
  font-size: 0.62rem;
  letter-spacing: 0.14em;
  color: #756245;
}

.tag-name {
  font-family: var(--font-display);
  font-size: 1.35rem;
  font-weight: 600;
  color: #182318;
}

.tag-count {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  color: #8c463c;
  padding-top: 0.25rem;
  border-top: 1px dashed rgba(56, 70, 54, 0.25);
}
</style>
