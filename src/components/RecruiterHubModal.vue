<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useWorldStore } from '@/stores/world'
import { soundscape } from '@/lib/soundscape'
import { GITHUB_PROFILE } from '@/data/profile'

const world = useWorldStore()
const router = useRouter()

const dialogRef = ref<HTMLDialogElement | null>(null)
const copiedEmail = ref(false)
let copyTimer: number | null = null

let supportsDisplayTransitionCache: boolean | undefined
function canTransitionDisplay(): boolean {
  if (supportsDisplayTransitionCache !== undefined) return supportsDisplayTransitionCache
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false
  }
  const probe = document.createElement('div')
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;'
  document.body.appendChild(probe)
  const beforeDisplay = getComputedStyle(probe).display
  probe.style.display = 'none'
  supportsDisplayTransitionCache = beforeDisplay === 'block' && getComputedStyle(probe).display === 'block'
  probe.remove()
  return supportsDisplayTransitionCache
}

function supportsTopLayerExit(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay()
  )
}

async function closeTopLayer() {
  const el = dialogRef.value
  if (!el || !el.open) {
    world.closeRecruiter()
    return
  }
  if (!supportsTopLayerExit()) {
    el.setAttribute('data-closing', '')
    const animations = typeof el.getAnimations === 'function' ? el.getAnimations({ subtree: true }) : []
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise<void>((r) => window.setTimeout(r, 420)),
      ])
    }
    if (!el.hasAttribute('data-closing')) return
    el.removeAttribute('data-closing')
  }
  el.close()
}

async function copyEmail() {
  try {
    await navigator.clipboard.writeText(GITHUB_PROFILE.email)
    copiedEmail.value = true
    soundscape.playChime()
    if (copyTimer !== null) window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
      copiedEmail.value = false
    }, 2200)
  } catch {
    window.location.href = `mailto:${GITHUB_PROFILE.email}`
  }
}

function printProfile() {
  soundscape.playPageTurn()
  window.print()
}

function navigateTo(path: string) {
  void closeTopLayer().then(() => router.push(path))
}

watch(
  () => world.recruiterOpen,
  (open) => {
    const dlg = dialogRef.value
    if (!dlg) return
    if (open && !dlg.open) {
      dlg.removeAttribute('data-closing')
      soundscape.playPageTurn()
      if (typeof dlg.showModal === 'function') {
        dlg.showModal()
      }
    } else if (!open && dlg.open) {
      void closeTopLayer()
    }
  },
)

let cleanupDialogListeners: (() => void) | null = null

onMounted(() => {
  const dlg = dialogRef.value
  if (!dlg) return

  const onClose = () => {
    dlg.removeAttribute('data-closing')
    world.closeRecruiter()
  }
  const onCancel = (e: Event) => {
    e.preventDefault()
    void closeTopLayer()
  }
  dlg.addEventListener('close', onClose)
  dlg.addEventListener('cancel', onCancel)

  // Mandatory fallback for browsers without <dialog closedby="any"> support (e.g., Safari)
  let onBackdropClick: ((e: MouseEvent) => void) | null = null
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    onBackdropClick = (event: MouseEvent) => {
      if (event.target !== dlg) return
      const rect = dlg.getBoundingClientRect()
      const isInside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width
      if (!isInside) {
        void closeTopLayer()
      }
    }
    dlg.addEventListener('click', onBackdropClick)
  }

  cleanupDialogListeners = () => {
    dlg.removeEventListener('close', onClose)
    dlg.removeEventListener('cancel', onCancel)
    if (onBackdropClick) dlg.removeEventListener('click', onBackdropClick)
  }
})

onBeforeUnmount(() => {
  if (copyTimer !== null) window.clearTimeout(copyTimer)
  cleanupDialogListeners?.()
})
</script>

<template>
  <dialog
    ref="dialogRef"
    class="recruiter-dialog"
    closedby="any"
    aria-labelledby="about-me-hub-title"
  >
    <div class="hub-shell">
      <!-- Top Header: GitHub Identity & Actions -->
      <header class="hub-header">
        <div class="hub-identity">
          <img
            src="/images/conservatory-crest.webp"
            alt="Azusa010 Conservatory Crest"
            class="hub-crest"
            width="56"
            height="56"
          />
          <div>
            <div class="hub-kicker-row">
              <span class="hub-kicker">ABOUT ME · GITHUB PROFILE</span>
              <span class="hub-status-pill">{{ GITHUB_PROFILE.availability }}</span>
            </div>
            <h2 id="about-me-hub-title" class="hub-name">{{ GITHUB_PROFILE.handle }}</h2>
            <p class="hub-headline">{{ GITHUB_PROFILE.roleBadge }}</p>
          </div>
        </div>

        <div class="hub-actions no-print">
          <button type="button" class="hub-btn hub-btn--brass" @click="copyEmail">
            {{ copiedEmail ? '已复制邮箱 ✓' : GITHUB_PROFILE.email }}
          </button>
          <button type="button" class="hub-btn" @click="printProfile">
            打印 / PDF
          </button>
          <a
            :href="GITHUB_PROFILE.githubUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="hub-btn"
          >
            GitHub ↗
          </a>
          <button
            type="button"
            class="hub-close"
            aria-label="关闭 About Me 档案"
            @click="closeTopLayer()"
          >
            关闭
          </button>
        </div>
      </header>

      <!-- Intro & Currently Strip -->
      <section class="hub-intro" aria-label="个人简介与近期动态">
        <p class="hub-summary">{{ GITHUB_PROFILE.tagline }}</p>
        <div class="currently-grid">
          <div v-for="item in GITHUB_PROFILE.currently" :key="item.label" class="currently-card">
            <span class="currently-label">{{ item.label }}</span>
            <p class="currently-val">{{ item.value }}</p>
          </div>
        </div>
      </section>

      <!-- Featured GitHub Projects -->
      <section aria-label="核心开源项目">
        <h3 class="section-heading">核心项目 · Featured Projects</h3>
        <div class="featured-grid">
          <article
            v-for="proj in GITHUB_PROFILE.featuredProjects"
            :key="proj.id"
            class="featured-card"
          >
            <div class="featured-head">
              <div>
                <h4 class="featured-title">{{ proj.name }}</h4>
                <p class="featured-sub">{{ proj.subtitle }}</p>
              </div>
              <div class="featured-links no-print">
                <a
                  v-if="proj.docsUrl"
                  :href="proj.docsUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="mini-link"
                >
                  Docs
                </a>
                <a
                  :href="proj.repoUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="mini-link mini-link--solid"
                >
                  GitHub ↗
                </a>
              </div>
            </div>

            <p class="featured-summary">{{ proj.summary }}</p>

            <ul class="featured-bullets">
              <li v-for="bullet in proj.bullets" :key="bullet">{{ bullet }}</li>
            </ul>

            <div class="tag-row">
              <span v-for="tech in proj.stack" :key="tech" class="skill-tag">{{ tech }}</span>
            </div>
          </article>
        </div>
      </section>

      <!-- Open Source Contributions & More Projects -->
      <div class="bottom-grid">
        <section class="panel-box" aria-label="开源社区贡献">
          <h3 class="section-heading">开源贡献 · Open Source (Merged)</h3>
          <ul class="pr-list">
            <li v-for="pr in GITHUB_PROFILE.openSourceContributions" :key="pr.url" class="pr-item">
              <a :href="pr.url" target="_blank" rel="noopener noreferrer" class="pr-link">
                <div class="pr-top">
                  <strong>{{ pr.repo }} <span>{{ pr.prLabel }}</span></strong>
                  <span class="pr-badge">{{ pr.status }}</span>
                </div>
                <p class="pr-desc">{{ pr.summary }}</p>
              </a>
            </li>
          </ul>
        </section>

        <section class="panel-box" aria-label="更多应用与技术栈">
          <h3 class="section-heading">更多应用与技术栈</h3>
          <ul class="more-list">
            <li v-for="mp in GITHUB_PROFILE.moreProjects" :key="mp.name" class="more-item">
              <div class="more-top">
                <a :href="mp.repoUrl" target="_blank" rel="noopener noreferrer" class="more-name">
                  {{ mp.name }} ↗
                </a>
                <span class="more-stack">{{ mp.stack.join(' · ') }}</span>
              </div>
              <p class="more-desc">{{ mp.summary }}</p>
            </li>
          </ul>

          <div class="stack-wrap">
            <span v-for="lang in GITHUB_PROFILE.coreLanguages" :key="lang" class="skill-tag skill-tag--dark">
              {{ lang }}
            </span>
            <span v-for="tool in GITHUB_PROFILE.ecosystemTools" :key="tool" class="skill-tag">
              {{ tool }}
            </span>
          </div>
        </section>
      </div>

      <!-- Footer Quick Navigation -->
      <footer class="hub-quick-routes no-print">
        <button type="button" class="route-pill" @click="navigateTo('/about')">
          前往完整 About 页面 →
        </button>
        <button type="button" class="route-pill" @click="navigateTo('/projects')">
          作品集陈列台 →
        </button>
        <button type="button" class="route-pill" @click="navigateTo('/posts')">
          技术笔记卷轴 →
        </button>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
/* Top-Layer Entry & Exit Animation + Scroll Containment (modern-web-guidance) */
.recruiter-dialog {
  margin: auto;
  padding: 0;
  width: min(60rem, 94vw);
  max-height: 88dvh;
  border-radius: 14px;
  border: 1px solid #cbbba0;
  background: linear-gradient(175deg, #f8f3e8, #eee5d4);
  color: #182318;
  box-shadow: 0 36px 96px rgba(6, 12, 10, 0.58);
  opacity: 0;
  transition-property: opacity, transform, display, overlay;
  transition-duration: 0.28s;
  transition-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
  transition-behavior: allow-discrete;
}

@media (prefers-reduced-motion: no-preference) {
  .recruiter-dialog {
    transform: translateY(12px) scale(0.97);
  }
}

.recruiter-dialog:modal {
  overscroll-behavior: contain;
}

.recruiter-dialog::backdrop {
  overflow: hidden;
  overscroll-behavior: contain;
  background-color: rgba(14, 21, 16, 0);
  backdrop-filter: blur(6px);
  transition-property: background-color, display, overlay;
  transition-duration: 0.28s;
  transition-timing-function: ease-out;
  transition-behavior: allow-discrete;
}

:is(.recruiter-dialog[open]):where(:not([data-closing])) {
  opacity: 1;
}

@media (prefers-reduced-motion: no-preference) {
  :is(.recruiter-dialog[open]):where(:not([data-closing])) {
    transform: translateY(0) scale(1);
  }
}

:is(.recruiter-dialog[open]):where(:not([data-closing]))::backdrop {
  background-color: rgba(14, 21, 16, 0.72);
}

@starting-style {
  :is(.recruiter-dialog[open]):where(:not([data-closing])) {
    opacity: 0;
  }

  :is(.recruiter-dialog[open]):where(:not([data-closing]))::backdrop {
    background-color: rgba(14, 21, 16, 0);
  }
}

@media (prefers-reduced-motion: no-preference) {
  @starting-style {
    :is(.recruiter-dialog[open]):where(:not([data-closing])) {
      transform: translateY(12px) scale(0.97);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .recruiter-dialog,
  .recruiter-dialog::backdrop {
    transition-duration: 0.1s;
  }
}

.hub-shell {
  padding: clamp(1.2rem, 2.5vw, 1.85rem);
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}

.hub-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid rgba(40, 52, 39, 0.18);
}

.hub-identity {
  display: flex;
  align-items: center;
  gap: 0.95rem;
}

.hub-crest {
  width: 56px;
  height: 56px;
  border-radius: 999px;
  object-fit: cover;
  border: 2px solid #9d7e4a;
  box-shadow: 0 6px 18px rgba(24, 34, 24, 0.25);
  flex-shrink: 0;
}

.hub-kicker-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
}

.hub-kicker {
  font-family: var(--font-mono, monospace);
  font-size: 0.66rem;
  letter-spacing: 0.14em;
  color: #6b5c43;
}

.hub-status-pill {
  padding: 0.12rem 0.52rem;
  border-radius: 999px;
  background: rgba(35, 92, 58, 0.1);
  border: 1px solid rgba(35, 92, 58, 0.26);
  font-family: var(--font-mono, monospace);
  font-size: 0.62rem;
  color: #1f4d31;
}

.hub-name {
  margin: 0.15rem 0 0;
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-size: 1.85rem;
  font-variant-numeric: lining-nums;
  line-height: 1.05;
  color: #162017;
}

.hub-headline {
  margin: 0.15rem 0 0;
  font-size: 0.85rem;
  color: #465445;
}

.hub-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.hub-btn {
  padding: 0.42rem 0.82rem;
  border-radius: 4px;
  border: 1px solid rgba(40, 52, 39, 0.26);
  background: rgba(255, 255, 255, 0.68);
  color: #182318;
  font-family: var(--font-mono, monospace);
  font-size: 0.72rem;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease;
}

.hub-btn:hover {
  border-color: #8b3d35;
  background: #fff;
}

.hub-btn--brass {
  background: #182318;
  border-color: #182318;
  color: #f6efe2;
}

.hub-btn--brass:hover {
  background: #273727;
}

.hub-close {
  padding: 0.42rem 0.85rem;
  border-radius: 999px;
  border: 1px solid #bca989;
  background: transparent;
  color: #3a4639;
  font-size: 0.78rem;
  cursor: pointer;
}

.hub-summary {
  margin: 0 0 0.8rem;
  font-size: 0.92rem;
  line-height: 1.62;
  color: #263425;
}

.currently-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.65rem;
}

.currently-card {
  padding: 0.65rem 0.78rem;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.56);
  border: 1px solid rgba(56, 70, 54, 0.16);
}

.currently-label {
  display: block;
  font-family: var(--font-mono, monospace);
  font-size: 0.66rem;
  letter-spacing: 0.1em;
  color: #8b4a3e;
  margin-bottom: 0.22rem;
}

.currently-val {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.48;
  color: #233223;
}

.section-heading {
  margin: 0 0 0.65rem;
  font-family: var(--font-mono, monospace);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #6b5c43;
}

.featured-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.85rem;
}

.featured-card {
  padding: 0.9rem 1rem;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.64);
  border: 1px solid rgba(56, 70, 54, 0.2);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.featured-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.5rem;
}

.featured-title {
  margin: 0;
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-size: 1.42rem;
  line-height: 1.05;
  color: #162017;
}

.featured-sub {
  margin: 0.15rem 0 0;
  font-size: 0.76rem;
  color: #7c4d3e;
}

.featured-links {
  display: flex;
  gap: 0.35rem;
}

.mini-link {
  padding: 0.22rem 0.52rem;
  border-radius: 4px;
  border: 1px solid rgba(40, 52, 39, 0.25);
  background: #f7f1e5;
  color: #182318;
  font-family: var(--font-mono, monospace);
  font-size: 0.66rem;
  text-decoration: none;
}

.mini-link--solid {
  background: #182318;
  border-color: #182318;
  color: #f6efe2;
}

.featured-summary {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.52;
  color: #2b382a;
}

.featured-bullets {
  margin: 0;
  padding-left: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
  font-size: 0.75rem;
  line-height: 1.48;
  color: #3b483a;
}

.tag-row,
.stack-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 0.32rem;
  margin-top: auto;
}

.skill-tag {
  padding: 0.16rem 0.48rem;
  border-radius: 3px;
  background: rgba(35, 50, 35, 0.08);
  border: 1px solid rgba(35, 50, 35, 0.16);
  font-family: var(--font-mono, monospace);
  font-size: 0.66rem;
  color: #233223;
}

.skill-tag--dark {
  background: #182318;
  border-color: #182318;
  color: #f4efe6;
}

.bottom-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.85rem;
}

.panel-box {
  padding: 0.85rem 1rem;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.48);
  border: 1px solid rgba(56, 70, 54, 0.16);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.pr-list,
.more-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.pr-link {
  display: block;
  padding: 0.5rem 0.65rem;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.66);
  border: 1px solid rgba(56, 70, 54, 0.14);
  text-decoration: none;
  color: inherit;
  transition: border-color 160ms ease;
}

.pr-link:hover {
  border-color: #2b5838;
}

.pr-top,
.more-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.pr-top strong {
  font-size: 0.82rem;
  color: #162017;
}

.pr-top strong span {
  font-family: var(--font-mono, monospace);
  font-size: 0.72rem;
  color: #5b6959;
}

.pr-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(22, 163, 74, 0.14);
  border: 1px solid rgba(22, 163, 74, 0.3);
  color: #166534;
  font-family: var(--font-mono, monospace);
  font-size: 0.62rem;
  font-weight: 600;
}

.pr-desc,
.more-desc {
  margin: 0.22rem 0 0;
  font-size: 0.75rem;
  line-height: 1.44;
  color: #425041;
}

.more-item {
  padding-bottom: 0.45rem;
  border-bottom: 1px dashed rgba(56, 70, 54, 0.16);
}

.more-item:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.more-name {
  font-weight: 600;
  font-size: 0.82rem;
  color: #162017;
  text-decoration: none;
}

.more-name:hover {
  color: #8b3d35;
}

.more-stack {
  font-family: var(--font-mono, monospace);
  font-size: 0.64rem;
  color: #6b5c43;
}

.hub-quick-routes {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  padding-top: 0.65rem;
  border-top: 1px solid rgba(40, 52, 39, 0.14);
}

.route-pill {
  padding: 0.38rem 0.78rem;
  border-radius: 999px;
  border: 1px solid rgba(40, 52, 39, 0.24);
  background: rgba(255, 255, 255, 0.55);
  color: #182318;
  font-family: var(--font-mono, monospace);
  font-size: 0.68rem;
  cursor: pointer;
}

.route-pill:hover {
  background: #182318;
  color: #f6efe2;
}

@media (max-width: 860px) {
  .currently-grid,
  .featured-grid,
  .bottom-grid {
    grid-template-columns: 1fr;
  }
}

/* Print-ready Clean A4 Resume Mode */
@media print {
  .recruiter-dialog {
    position: static;
    width: 100%;
    max-height: none;
    border: none;
    box-shadow: none;
    background: #fff;
    color: #111;
  }

  .no-print {
    display: none !important;
  }
}
</style>
