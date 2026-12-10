<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { fetchCategories, type CategoryWithCount } from '@/api/posts'
import { soundscape } from '@/lib/soundscape'

/** 分类集合页(SRS FR-CATEGORY-001): 标本室木质档案抽屉柜。 */
const categories = ref<CategoryWithCount[]>([])
const status = ref<'loading' | 'ready' | 'error'>('loading')

async function load() {
  status.value = 'loading'
  try {
    categories.value = await fetchCategories()
    status.value = 'ready'
  } catch {
    status.value = 'error'
  }
}

onMounted(load)
</script>

<template>
  <div class="cabinet-page">
    <header class="cabinet-head">
      <div>
        <span class="cabinet-kicker">ROOM III · ARCHIVE CABINET · 标本室木质抽屉柜</span>
        <h1 class="cabinet-title">全域分类</h1>
        <p class="cabinet-sub">拉开任一只带铜牌插卡的档案抽屉，取出对应主题的笔记卷宗。</p>
      </div>
      <RouterLink to="/tags" class="cabinet-switch" @click="soundscape.playPageTurn()">
        切换至植物吊牌墙 →
      </RouterLink>
    </header>

    <div v-if="status === 'loading'" class="cabinet-state">
      <div class="state-spinner" aria-hidden="true" />
      <p>正在整理抽屉编号…</p>
    </div>

    <div v-else-if="status === 'error'" class="cabinet-state">
      <p>分类加载失败，请稍后重试。</p>
      <button type="button" class="retry-btn" @click="load">重试</button>
    </div>

    <div v-else-if="categories.length === 0" class="cabinet-state">
      <p>还没有任何分类。</p>
    </div>

    <ul v-else class="drawer-grid">
      <li v-for="(category, index) in categories" :key="category.id" v-reveal="index">
        <RouterLink
          :to="`/categories/${category.id}`"
          class="wood-drawer"
          @click="soundscape.playShutterSlide()"
        >
          <div class="drawer-brass-frame">
            <span class="drawer-no">DRAWER {{ String(index + 1).padStart(2, '0') }}</span>
            <strong class="drawer-name">{{ category.name }}</strong>
            <span class="drawer-count">{{ category.article_count }} 卷存档</span>
          </div>
          <div class="drawer-handle" aria-hidden="true">
            <span class="handle-screw" />
            <span class="handle-bar" />
            <span class="handle-screw" />
          </div>
          <span class="drawer-action">拉开抽屉 →</span>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.cabinet-page {
  position: relative;
  max-width: 72rem;
  margin-inline: auto;
  padding: 1rem 0.5rem 2rem;
}

.cabinet-head {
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

.cabinet-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.16em;
  color: #d5b278;
  margin-bottom: 0.55rem;
}

.cabinet-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(2.4rem, 5vw, 3.8rem);
  font-weight: 500;
  color: #f6f0e4;
  line-height: 1;
}

.cabinet-sub {
  margin: 0.65rem 0 0;
  color: rgba(244, 239, 230, 0.78);
  font-size: 0.95rem;
}

.cabinet-switch {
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

.cabinet-switch:hover {
  background: #f4efe6;
  color: #182318;
}

.cabinet-state {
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

.drawer-grid {
  list-style: none;
  margin: 0;
  padding: 1.5rem;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 1.35rem;
  border-radius: 10px;
  border: 2px solid #4a3b2a;
  background: linear-gradient(180deg, rgba(46, 36, 26, 0.92), rgba(33, 25, 18, 0.94));
  box-shadow: 0 28px 70px rgba(6, 10, 7, 0.55);
}

.wood-drawer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 1.35rem 1.15rem 1.1rem;
  border-radius: 4px;
  border: 1px solid #6b543b;
  background:
    repeating-linear-gradient(
      90deg,
      rgba(255, 232, 200, 0.02) 0px,
      rgba(255, 232, 200, 0.02) 3px,
      transparent 3px,
      transparent 9px
    ),
    linear-gradient(175deg, #4b3a28, #36281c);
  box-shadow:
    inset 0 1px 0 rgba(255, 235, 205, 0.14),
    0 10px 24px rgba(0, 0, 0, 0.35);
  text-decoration: none;
  transition: transform 240ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 240ms ease, border-color 240ms ease;
}

.wood-drawer:hover {
  transform: translateY(-6px);
  border-color: #d5b278;
  box-shadow:
    inset 0 1px 0 rgba(255, 235, 205, 0.25),
    0 22px 36px rgba(0, 0, 0, 0.5);
}

.drawer-brass-frame {
  width: 100%;
  padding: 0.85rem 0.95rem;
  border: 2px solid #b59257;
  border-radius: 2px;
  background: linear-gradient(180deg, #f8f2e6, #eae0cc);
  box-shadow: inset 0 1px 4px rgba(30, 22, 14, 0.25);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.25rem;
}

.drawer-no {
  font-family: var(--font-mono);
  font-size: 0.64rem;
  letter-spacing: 0.16em;
  color: #7c6748;
}

.drawer-name {
  font-family: var(--font-display);
  font-size: 1.55rem;
  font-weight: 600;
  color: #182318;
  line-height: 1.2;
}

.drawer-count {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  color: #8c463c;
}

.drawer-handle {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.handle-screw {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: radial-gradient(circle at 35% 35%, #f5dfb0, #8a6c3b);
}

.handle-bar {
  width: 58px;
  height: 12px;
  border-radius: 0 0 12px 12px;
  border: 2.5px solid #c7a467;
  border-top: none;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.38);
}

.drawer-action {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  letter-spacing: 0.12em;
  color: rgba(244, 239, 230, 0.65);
  transition: color 200ms ease;
}

.wood-drawer:hover .drawer-action {
  color: #f5dfb0;
}
</style>
