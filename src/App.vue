<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { currentTheme, saveTheme, type Theme } from '@/theme'
import { vtNavigating } from '@/router'
import { useBootStore } from '@/stores/boot'
import { useTerminalStore } from '@/stores/terminal'
import { useScenicStore } from '@/stores/scenic'
import { useWorldStore } from '@/stores/world'
import { soundscape } from '@/lib/soundscape'
import BootLoader from '@/components/BootLoader.vue'
import GardenRoomBackdrop from '@/components/GardenRoomBackdrop.vue'
import PlaneSprite from '@/components/PlaneSprite.vue'
import BackToTop from '@/components/BackToTop.vue'
import WorldAtmosphereLayer from '@/components/WorldAtmosphereLayer.vue'
import StudioXRayHud from '@/components/StudioXRayHud.vue'
import RouteCurtainOverlay from '@/components/RouteCurtainOverlay.vue'

// 终端、自定义光标与 HR 速览舱在首屏外异步加载,不阻塞初始绘制。
const CursorFx = defineAsyncComponent(() => import('@/components/CursorFx.vue'))
const ZenTerminalModal = defineAsyncComponent(() => import('@/components/ZenTerminalModal.vue'))
const RecruiterHubModal = defineAsyncComponent(() => import('@/components/RecruiterHubModal.vue'))

const terminal = useTerminalStore()
const scenic = useScenicStore()
const world = useWorldStore()
const router = useRouter()

const route = useRoute()
const isAdminRoute = computed(() => route.path.startsWith('/admin'))

const currentRoomMeta = computed(() => {
  const path = route.path
  if (route.name === 'not-found') return { code: 'ROOM I', label: '铁门迷雾 · Beyond the Gate' }
  if (path === '/about') return { code: 'ROOM II', label: '玻璃温室 · Glasshouse' }
  if (path.startsWith('/projects')) return { code: 'ROOM III', label: '标本工作室 · Herbarium Studio' }
  if (path.startsWith('/posts')) return { code: 'ROOM IV', label: '苔藓水庭院 · Water Courtyard' }
  if (path.startsWith('/categories')) return { code: 'ROOM III', label: '档案抽屉柜 · Filing Cabinet' }
  if (path.startsWith('/tags')) return { code: 'ROOM III', label: '植物吊牌墙 · Botanical Tags' }
  if (path.startsWith('/search')) return { code: 'ROOM III', label: '目录检索台 · Index Desk' }
  return { code: 'ROOM V', label: '黄昏露台 · Sunset Terrace' }
})

const ROOM_COMPASS = [
  { to: '/', label: '大门', sub: 'Gate', match: (p: string) => p === '/' },
  { to: '/about', label: '温室', sub: 'About', match: (p: string) => p === '/about' },
  { to: '/projects', label: '标本室', sub: 'Works', match: (p: string) => p.startsWith('/projects') },
  { to: '/posts', label: '水庭院', sub: 'Notes', match: (p: string) => p.startsWith('/posts') },
  {
    to: '/categories',
    label: '档案柜',
    sub: 'Archive',
    match: (p: string) => p.startsWith('/categories') || p.startsWith('/tags'),
  },
  { to: '/search', label: '检索台', sub: 'Index', match: (p: string) => p.startsWith('/search') },
] as const

function toggleGlobalSoundscape() {
  const active = soundscape.toggle()
  world.setSoundscapeEnabled(active)
  if (active) {
    soundscape.updateParams({
      progress: world.gardenProgress,
      wind: world.wind,
      isRaining: world.isRaining,
      isHome: route.path === '/',
    })
    soundscape.playChime()
  }
}

// 路由组件是懒加载的:首个视图挂载前 <main> 是空的,页脚会先画在首屏里、再被整个顶出视口,
// 记成一次 0.18 的布局偏移。等初始导航完成(含异步组件)再渲染页脚;两者落在同一帧,无中间态。
const routeReady = ref(false)
void router
  .isReady()
  .then(() => {
    routeReady.value = true
  })
  .catch(() => {})

// FR-THEME-003/004: 手动切换主题并记忆偏好; 支持的浏览器走 View Transition
const theme = ref<Theme>(currentTheme())

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

/*
 * 路由切换的淡入淡出走 Web Animations,而不是 CSS 过渡类:
 * View Transition 的回调期间浏览器不出帧,CSS 过渡永远等不到结束,新页面就进不了快照(标题/图片飞行无从谈起)。
 * 其余导航(前进/后退等)照常播 250ms 的淡入淡出。
 */
const ROUTE_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'

function routeMotion(el: Element, done: () => void, keyframes: Keyframe[]) {
  if (prefersReducedMotion() || typeof (el as HTMLElement).animate !== 'function') {
    done()
    return
  }
  if (vtNavigating.value) {
    // 过渡期间直接放行,但不能同步放行:out-in 会在同一次 patch 里重入更新,占位节点还没挂上,Vue 直接抛错。
    // 挪到本次刷新之后(微任务在过渡回调里照常运行)。
    void nextTick(done)
    return
  }
  ;(el as HTMLElement).animate(keyframes, { duration: 250, easing: ROUTE_EASE }).finished.then(done, done)
}

const onRouteLeave = (el: Element, done: () => void) => routeMotion(el, done, [{ opacity: 1 }, { opacity: 0 }])
const onRouteEnter = (el: Element, done: () => void) =>
  routeMotion(el, done, [
    { opacity: 0, transform: 'translateY(10px)' },
    { opacity: 1, transform: 'none' },
  ])

function toggleTheme(event?: MouseEvent) {
  const next: Theme = theme.value === 'dark' ? 'light' : 'dark'
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void> }
  }
  if (!prefersReducedMotion() && typeof doc.startViewTransition === 'function') {
    const transition = doc.startViewTransition(() => saveTheme(next))
    const button = event?.currentTarget as HTMLElement | undefined
    if (button) {
      const rect = button.getBoundingClientRect()
      const x = rect.left + rect.width / 2
      const y = rect.top + rect.height / 2
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`],
            },
            { duration: 420, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' },
          )
        })
        .catch(() => {})
    }
  } else {
    saveTheme(next)
  }
  theme.value = next
}

// 滚动感知: 驱动 N5 悬浮胶囊导航自适应微缩
const isScrolled = ref(false)
const boot = useBootStore()
const isHome = computed(() => route.path === '/')
const isScreenshotMode = computed(() =>
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('screenshot'),
)

watch(
  () => route.path,
  (path) => {
    if (path === '/') {
      // 首页交由 HomeView 视差流控制，默认呈现场景 0
      scenic.setScene(0)
    } else if (path === '/projects') {
      scenic.setScene(1)
    } else if (path.startsWith('/posts')) {
      scenic.setScene(2)
    } else if (path === '/about') {
      scenic.setScene(0)
    } else {
      scenic.setScene(1)
    }
  },
  { immediate: true },
)

watch(
  () => terminal.isOpen,
  (open) => {
    scenic.setDimmed(open)
  },
)

let scrollListener: (() => void) | null = null

onMounted(() => {
  if (prefersReducedMotion()) {
    boot.finish()
  }

  const checkScroll = () => {
    isScrolled.value = window.scrollY > 40
  }
  window.addEventListener('scroll', checkScroll, { passive: true })
  checkScroll()
  scrollListener = () => {
    window.removeEventListener('scroll', checkScroll)
  }
})

onBeforeUnmount(() => {
  scrollListener?.()
})
</script>

<template>
  <div class="layout" :class="{ 'is-garden-room': !isHome && !isAdminRoute }">
    <!-- 4K 植物园实景房间底座 (所有对外内页统一落在同一座植物园的对应房间里) -->
    <GardenRoomBackdrop v-if="!isHome && !isAdminRoute" />

    <!-- 无边框角落导览 (非首页公共房间: 与首页一致的克制角落印记, 消灭传统网站导航栏) -->
    <header
      v-if="!isHome && !isAdminRoute"
      class="room-corner-header"
      aria-label="房间方位与快捷工具"
    >
      <div class="room-corner-left">
        <RouterLink to="/" class="room-brand-seal" title="返回植物园大门">
          Saki
        </RouterLink>
        <span class="room-plaque">
          <span class="room-plaque-code">{{ currentRoomMeta.code }}</span>
          <span class="room-plaque-name">{{ currentRoomMeta.label }}</span>
        </span>
      </div>

      <div class="room-corner-right">
        <button
          type="button"
          class="room-tool-btn room-tool-btn--brass"
          title="打开个人工程档案与能力评估"
          @click="world.openRecruiter()"
        >
          ABOUT ME
        </button>

        <button
          type="button"
          class="room-tool-btn"
          :class="{ 'is-active': world.soundscapeEnabled }"
          :aria-pressed="world.soundscapeEnabled"
          title="开启或关闭空间声场"
          @click="toggleGlobalSoundscape"
        >
          <span class="room-sound-bars" aria-hidden="true"><i /><i /><i /></span>
          <span>{{ world.soundscapeEnabled ? '声景开' : '声景' }}</span>
        </button>

        <button
          type="button"
          class="room-tool-btn"
          :aria-label="theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'"
          :title="theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'"
          @click="toggleTheme($event)"
        >
          {{ theme === 'dark' ? '昼' : '夜' }}
        </button>

        <button
          type="button"
          class="room-tool-btn room-tool-btn--cli"
          aria-label="打开终端"
          title="打开花园物理控制台 (Ctrl+K)"
          @click="terminal.toggle()"
        >
          &gt;_
        </button>
      </div>
    </header>

    <!-- 管理后台极简顶栏 -->
    <nav
      v-else-if="isAdminRoute"
      class="top-nav fixed top-0 left-0 w-full z-[100] px-4 md:px-16 py-5 flex justify-between items-center"
    >
      <RouterLink to="/" class="text-base tracking-widest uppercase text-slate-300 font-accent hover:text-white transition-colors">
        Saki · Admin
      </RouterLink>
      <div class="flex items-center gap-6 text-xs tracking-widest uppercase text-slate-400">
        <RouterLink to="/" class="hover:text-white">回花园</RouterLink>
        <RouterLink to="/posts" class="hover:text-white">文章</RouterLink>
      </div>
    </nav>

    <div v-if="!isHome" class="route-progress" aria-hidden="true"></div>

    <main class="site-main" :class="{ 'is-home': isHome, 'is-room-main': !isHome && !isAdminRoute }">
      <!-- 缓存文章列表页, 返回时保留筛选/分页/滚动状态(FR-LIST-006) -->
      <!-- 过渡用上面的 JS 钩子(:css="false"),不要改回 CSS 类:见 routeMotion 的说明 -->
      <RouterView v-slot="{ Component }">
        <Transition :css="false" mode="out-in" @leave="onRouteLeave" @enter="onRouteEnter">
          <KeepAlive include="PostsView">
            <component :is="Component" />
          </KeepAlive>
        </Transition>
      </RouterView>
    </main>

    <!-- 底部悬浮「植物园房间穿行罗盘」——替代传统网站版权页脚 -->
    <nav
      v-if="routeReady && !isHome && !isAdminRoute"
      class="garden-room-compass"
      aria-label="植物园房间穿行"
    >
      <div class="compass-dock">
        <RouterLink
          v-for="room in ROOM_COMPASS"
          :key="room.to"
          :to="room.to"
          class="compass-item"
          :class="{ 'is-here': room.match(route.path) }"
          @click="soundscape.playPageTurn()"
        >
          <span class="compass-cn">{{ room.label }}</span>
          <span class="compass-en">{{ room.sub }}</span>
        </RouterLink>
      </div>
    </nav>

    <Transition name="boot">
      <!-- 非首页落地时的兜底载入层 -->
      <BootLoader v-if="!boot.done && !isHome" @done="boot.finish()" />
    </Transition>

    <PlaneSprite />

    <WorldAtmosphereLayer />
    <StudioXRayHud />
    <RouteCurtainOverlay />

    <!-- 音乐律动的全页光晕:仅播放时显示,随低频呼吸 -->
    <div class="vibe-aura" aria-hidden="true"></div>

    <CursorFx v-if="!isScreenshotMode" />

    <RecruiterHubModal v-if="!isAdminRoute" />
    <ZenTerminalModal />
    <BackToTop v-if="!isHome" />
  </div>
</template>

<style scoped>
.layout {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

/* Minimal Editorial Nav Link Styles */
/*
 * 顶部衬底:由页面底色渐隐的薄纱。原先靠 mix-blend-difference 保证可读,
 * 但压在亮色视频或某些背景上时文字会反相成深色,等于隐形。
 */
.top-nav {
  background: linear-gradient(
    to bottom,
    color-mix(in oklab, var(--color-bg) 82%, transparent),
    transparent
  );
}

.nav-icon {
  display: inline-flex;
  align-items: center;
}

.nav-icon svg {
  width: 1.05em;
  height: 1.05em;
}

.nav-link {
  position: relative;
  overflow: hidden;
  cursor: pointer;
  transition: color 0.4s ease;
}
.nav-link::after {
  content: '';
  position: absolute;
  bottom: -4px;
  left: 0;
  width: 0%;
  height: 1px;
  background: currentColor;
  transition: width 0.6s cubic-bezier(0.23, 1, 0.32, 1);
}
.nav-link:hover::after,
.nav-link.active::after {
  width: 100%;
}
.nav-link.active {
  color: var(--t-white);
}

/* N5 悬浮毛玻璃胶囊导航 */
.site-header {
  position: fixed;
  top: var(--space-md);
  left: 0;
  right: 0;
  z-index: var(--z-nav, 50);
  display: flex;
  justify-content: center;
  pointer-events: none;
  transition:
    transform var(--dur-base) var(--ease-out),
    opacity var(--dur-slow) ease;
}

.site-header.boot-hidden {
  opacity: 0;
  transform: translateY(-16px);
}

.nav-pill {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  padding: var(--space-2xs) var(--space-md);
  background: var(--color-surface);
  backdrop-filter: var(--backdrop-blur);
  -webkit-backdrop-filter: var(--backdrop-blur);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.28);
  transition:
    background-color var(--dur-base) ease,
    border-color var(--dur-base) ease,
    padding var(--dur-base) var(--ease-out),
    box-shadow var(--dur-base) ease;
}

.site-header.is-scrolled .nav-pill {
  padding-block: var(--space-3xs);
  background: var(--color-surface-hover);
  border-color: var(--color-border-glow);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.45);
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2xs);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  letter-spacing: 0.22em;
  font-weight: 500;
  text-decoration: none;
  padding: var(--space-3xs) var(--space-2xs);
  border-radius: var(--radius-sm);
  transition: color var(--dur-fast) ease;
}

.brand:hover {
  color: var(--color-accent);
}

.brand-mark {
  width: 1.125rem;
  height: 0.875rem;
  color: var(--color-accent);
}

.pill-divider {
  width: 1px;
  height: 1rem;
  background: var(--color-border);
  opacity: 0.7;
}

.site-nav {
  display: flex;
  align-items: center;
  gap: var(--space-3xs);
  font-size: 0.84rem;
  letter-spacing: 0.08em;
}

.site-nav a {
  position: relative;
  padding: var(--space-3xs) var(--space-2xs);
  border-radius: var(--radius-xs);
  color: var(--color-text-muted);
  transition:
    color var(--dur-fast) ease,
    background-color var(--dur-fast) ease;
}

.site-nav a:hover,
.site-nav a.router-link-active {
  color: var(--color-accent-high);
  background: var(--color-accent-glow);
}

.pill-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2xs);
}

.search-form {
  display: flex;
  align-items: center;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  padding: 2px var(--space-2xs);
  transition: border-color var(--dur-fast) ease;
}

.search-form:focus-within {
  border-color: var(--color-accent);
}

.search-form input {
  width: 5.5rem;
  padding: 2px 4px;
  border: none;
  background: transparent;
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: 0.75rem;
  letter-spacing: 0.1em;
  outline: none;
}

.search-form input::placeholder {
  color: var(--color-text-dim);
}

.search-form button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  padding: 2px;
}

.search-form button:hover {
  color: var(--color-accent);
}

.search-icon {
  width: 0.85rem;
  height: 0.85rem;
}

.theme-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  font-size: 0.875rem;
  transition:
    color var(--dur-fast) ease,
    border-color var(--dur-fast) ease,
    background-color var(--dur-fast) ease;
}

.theme-toggle:hover {
  color: var(--color-accent-high);
  border-color: var(--color-accent);
  background: var(--color-accent-glow);
}

.terminal-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-accent);
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: -0.05em;
  transition:
    color var(--dur-fast) ease,
    border-color var(--dur-fast) ease,
    background-color var(--dur-fast) ease,
    transform var(--dur-fast) ease;
}

.terminal-toggle:hover {
  color: var(--color-accent-high);
  border-color: var(--color-accent);
  background: var(--color-accent-glow);
  transform: translateY(-1px);
}

/* 核心内容区 */
.site-main {
  position: relative;
  z-index: 1;
  flex: 1;
  width: 100%;
  max-width: var(--content-wide);
  margin: 0 auto;
  padding: calc(var(--space-3xl) + var(--space-lg)) max(var(--space-md), 3vw) var(--space-xl);
}

.site-main.is-home {
  max-width: 100%;
  margin: 0;
  padding: 0;
}

.site-main.is-room-main {
  padding-top: clamp(4.75rem, 9vh, 6.5rem);
  padding-bottom: 6.5rem;
}

/* 电影式 hero 的作品页:主图要通栏贴顶(见 ProjectDetailView 的 .is-scrub),内容区同样不留白、不限宽 */
.site-main:has(.project-detail.is-scrub) {
  max-width: none;
  margin: 0;
  padding: 0;
}

/* 极客禅意 Colophon 页脚 */
.site-footer {
  position: relative;
  z-index: 1;
  margin-top: auto;
  border-top: 1px solid rgba(147, 197, 253, 0.14);
  background: rgba(10, 20, 15, 0.72);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  color: var(--color-text-muted);
  font-family: var(--font-mono);
  font-size: 0.75rem;
  letter-spacing: 0.14em;
  padding: var(--space-lg) var(--space-md);
}

:root[data-theme='light'] .site-footer {
  border-top-color: rgba(59, 130, 246, 0.14);
  background: rgba(242, 247, 244, 0.78);
}

.footer-inner {
  max-width: var(--content-wide);
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-md);
  flex-wrap: wrap;
}

.footer-status {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2xs);
  color: var(--color-text-dim);
  transition: color var(--dur-fast) ease;
}

.footer-status.interactive {
  cursor: pointer;
  padding: 2px 6px;
  border-radius: var(--radius-xs);
}

.footer-status.interactive:hover {
  color: var(--color-accent);
  background: var(--color-accent-glow);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--color-code-cyan);
  box-shadow: 0 0 8px var(--color-code-cyan);
}

.footer-tagline {
  margin: 0;
  font-family: var(--font-sans);
  color: var(--color-text-muted);
  font-style: italic;
  font-size: 0.85rem;
}

.footer-copy {
  color: var(--color-text-dim);
}

@media (max-width: 768px) {
  .site-header {
    top: var(--space-2xs);
    padding-inline: var(--space-2xs);
  }

  .nav-pill {
    flex-wrap: wrap;
    justify-content: center;
    padding: var(--space-2xs) var(--space-xs);
    gap: var(--space-2xs);
  }

  .brand-name {
    display: none;
  }

  .search-form input {
    width: 4rem;
  }

  .footer-inner {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-sm);
  }
}

/* ===== Gardencore 全站统一房间角落导览 & 底部穿行罗盘 ===== */
.room-corner-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 80;
  padding: clamp(1rem, 2.5vh, 1.75rem) clamp(1.25rem, 4vw, 3.25rem);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  pointer-events: none;
}

.room-corner-left,
.room-corner-right {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  pointer-events: auto;
}

.room-brand-seal {
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-size: 1.55rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: #f6f0e4;
  text-decoration: none;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  background: rgba(18, 27, 19, 0.72);
  border: 1px solid rgba(213, 178, 120, 0.28);
  backdrop-filter: blur(10px);
  transition: border-color 200ms ease, transform 200ms ease;
}

.room-brand-seal:hover {
  border-color: #d5b278;
  transform: translateY(-1px);
}

.room-plaque {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.36rem 0.85rem;
  border-radius: 999px;
  background: rgba(18, 27, 19, 0.68);
  border: 1px solid rgba(244, 239, 230, 0.16);
  backdrop-filter: blur(10px);
  color: #ebe2d0;
  font-size: 0.75rem;
}

.room-plaque-code {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  letter-spacing: 0.14em;
  color: #d5b278;
}

.room-plaque-name {
  font-family: var(--font-sans);
  letter-spacing: 0.04em;
  opacity: 0.9;
}

.room-tool-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.42rem 0.85rem;
  border-radius: 2px;
  border: 1px solid rgba(213, 178, 120, 0.32);
  background: rgba(20, 29, 21, 0.78);
  color: #f4efe6;
  font-family: var(--font-mono);
  font-size: 0.76rem;
  letter-spacing: 0.06em;
  cursor: pointer;
  backdrop-filter: blur(10px);
  transition: border-color 180ms ease, background-color 180ms ease, transform 180ms ease;
}

.room-tool-btn:hover {
  border-color: #d5b278;
  background: rgba(34, 48, 35, 0.9);
  transform: translateY(-1px);
}

.room-tool-btn.is-active {
  background: #f4efe6;
  color: #182318;
  border-color: #f4efe6;
}

.room-tool-btn--cli {
  font-weight: 600;
}

.room-tool-btn--brass {
  background: #d5b278;
  border-color: #d5b278;
  color: #162017;
  font-weight: 600;
}

.room-tool-btn--brass:hover {
  background: #e5c690;
  color: #162017;
}

.room-sound-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 10px;
}

.room-sound-bars i {
  display: block;
  width: 2px;
  height: 4px;
  background: currentColor;
}

.room-tool-btn.is-active .room-sound-bars i:nth-child(1) {
  animation: room-eq 0.9s ease-in-out infinite alternate;
}
.room-tool-btn.is-active .room-sound-bars i:nth-child(2) {
  animation: room-eq 0.65s ease-in-out 0.2s infinite alternate;
}
.room-tool-btn.is-active .room-sound-bars i:nth-child(3) {
  animation: room-eq 1.1s ease-in-out 0.35s infinite alternate;
}

@keyframes room-eq {
  from { height: 3px; }
  to { height: 10px; }
}

.garden-room-compass {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 1.1rem;
  z-index: 75;
  display: flex;
  justify-content: center;
  padding-inline: 0.75rem;
  pointer-events: none;
}

.compass-dock {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.35rem 0.45rem;
  border-radius: 999px;
  background: rgba(18, 27, 19, 0.84);
  border: 1px solid rgba(213, 178, 120, 0.3);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 14px 36px rgba(6, 12, 8, 0.48);
  max-width: 100%;
  overflow-x: auto;
}

.compass-item {
  display: inline-flex;
  align-items: baseline;
  gap: 0.32rem;
  padding: 0.42rem 0.82rem;
  border-radius: 999px;
  text-decoration: none;
  color: rgba(244, 239, 230, 0.76);
  white-space: nowrap;
  transition: background-color 200ms ease, color 200ms ease;
}

.compass-item:hover {
  color: #f8f3e8;
  background: rgba(244, 239, 230, 0.1);
}

.compass-item.is-here {
  background: #f4efe6;
  color: #182318;
}

.compass-cn {
  font-size: 0.8rem;
  font-weight: 500;
}

.compass-en {
  font-family: var(--font-mono);
  font-size: 0.64rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  opacity: 0.68;
}

@media (max-width: 767px) {
  .room-plaque {
    display: none;
  }

  .compass-en {
    display: none;
  }

  .compass-item {
    padding: 0.38rem 0.68rem;
  }
}
</style>
