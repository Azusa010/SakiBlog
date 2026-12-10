<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  CATEGORY_LABELS,
  PROJECTS_DATA,
  type ProjectCategory,
  type ProjectItem,
} from '@/data/projects'
import { useTerminalStore } from '@/stores/terminal'
import { getProjectImage } from '@/lib/projects'
import { soundscape } from '@/lib/soundscape'
import { vSplit } from '@/directives/split'

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  gsap.registerPlugin(ScrollTrigger)
}

const terminal = useTerminalStore()
const activeCategory = ref<ProjectCategory>('all')
const categories: ProjectCategory[] = ['all', 'fullstack', 'creative', 'tool']
const viewMode = ref<'stream' | 'bench'>('bench')
const portfolioEl = ref<HTMLElement | null>(null)
let ctx: gsap.Context | null = null

// Interactive Tactile Specimen Bench drag & specular tilt state
const cardOffsets = ref<Record<string, { x: number; y: number; rot: number; z: number }>>({})
const cardTilts = ref<Record<string, { rx: number; ry: number; gx: number; gy: number }>>({})
let topZ = 10
let dragState: { id: string; startX: number; startY: number; origX: number; origY: number } | null = null

function getOffset(id: string, index: number) {
  if (!cardOffsets.value[id]) {
    const angles = [-2.2, 1.8, -1.4, 2.4, -1.8, 1.2]
    cardOffsets.value[id] = { x: 0, y: 0, rot: angles[index % angles.length] ?? 0, z: index + 1 }
  }
  return cardOffsets.value[id]!
}

function onSpecimenPointerDown(id: string, index: number, e: PointerEvent) {
  if ((e.target as HTMLElement).closest('a, button')) return
  const current = getOffset(id, index)
  topZ += 1
  current.z = topZ
  dragState = {
    id,
    startX: e.clientX,
    startY: e.clientY,
    origX: current.x,
    origY: current.y,
  }
  const onMove = (ev: PointerEvent) => {
    if (!dragState) return
    const target = cardOffsets.value[dragState.id]
    if (!target) return
    target.x = dragState.origX + (ev.clientX - dragState.startX)
    target.y = dragState.origY + (ev.clientY - dragState.startY)
  }
  const onUp = () => {
    dragState = null
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
}

function onSpecimenMove(id: string, e: PointerEvent) {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  const nx = (e.clientX - rect.left) / Math.max(1, rect.width)
  const ny = (e.clientY - rect.top) / Math.max(1, rect.height)
  cardTilts.value[id] = {
    rx: (0.5 - ny) * 10,
    ry: (nx - 0.5) * 12,
    gx: nx * 100,
    gy: ny * 100,
  }
}

function onSpecimenLeave(id: string) {
  cardTilts.value[id] = { rx: 0, ry: 0, gx: 50, gy: 50 }
}

function switchProjectsMode(mode: 'stream' | 'bench') {
  viewMode.value = mode
  soundscape.playPageTurn()
}

function tidyBench() {
  cardOffsets.value = {}
  soundscape.playPageTurn()
}

const filteredProjects = computed<ProjectItem[]>(() => {
  if (activeCategory.value === 'all') {
    return PROJECTS_DATA
  }
  return PROJECTS_DATA.filter((p) => p.category === activeCategory.value)
})

function countByCategory(cat: ProjectCategory): number {
  if (cat === 'all') return PROJECTS_DATA.length
  return PROJECTS_DATA.filter((p) => p.category === cat).length
}

function initAnimations() {
  if (typeof window === 'undefined') {
    return
  }
  ctx?.revert()
  ctx = gsap.context(() => {
    gsap.utils.toArray<HTMLElement>('.gs-reveal').forEach((elem) => {
      // 1. Scrub fade-in + move up for the whole item
      gsap.fromTo(
        elem,
        { y: 80, opacity: 0 },
        { 
          y: 0, 
          opacity: 1, 
          ease: 'none', 
          scrollTrigger: {
            trigger: elem,
            start: 'top 95%',
            end: 'top 50%',
            scrub: 0.5
          }
        }
      )
      
      // 2. Parallax for the text
      const text = elem.querySelector('.parallax-text')
      if (text) {
        gsap.fromTo(
          text,
          { yPercent: -15 },
          { 
            yPercent: 15, 
            ease: 'none', 
            scrollTrigger: {
              trigger: elem,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true
            }
          }
        )
      }

      // 3. Parallax for the image
      const img = elem.querySelector('.parallax-img')
      if (img) {
        gsap.fromTo(
          img,
          { yPercent: -10, scale: 1 },
          { 
            yPercent: 10, 
            scale: 1.05, 
            ease: 'none', 
            scrollTrigger: {
              trigger: elem,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true
            }
          }
        )
      }
    })
  }, portfolioEl.value ?? undefined)
}
onMounted(() => {
  initAnimations()
})

watch(filteredProjects, async () => {
  await nextTick()
  initAnimations()
})

onBeforeUnmount(() => {
  ctx?.revert()
})
</script>

<template>
  <div id="portfolio" ref="portfolioEl" class="portfolio-view w-full">
    <div class="pt-8 md:pt-12 px-4 md:px-10 max-w-[1360px] mx-auto pb-20">
      <!-- Herbarium Studio Header Plaque -->
      <header class="studio-header mb-12 md:mb-16 gs-reveal">
        <p class="studio-kicker">
          ROOM III · HERBARIUM STUDIO · 作品集与工坊
        </p>
        <h1 v-split class="studio-title font-display text-5xl md:text-7xl">
          Pressed Specimens.
        </h1>
        <p class="studio-lead">
          每一件软件作品都像一枚压制在橡木工作台上的植物标本——可以拖起来端详、翻转，或进入展厅细看。
        </p>

        <!-- Category Filters & Display Mode Switch -->
        <div class="flex flex-wrap items-center justify-between gap-4 mt-8">
          <div class="flex flex-wrap gap-2.5" role="tablist" aria-label="作品分类筛选">
            <button
              v-for="cat in categories"
              :key="cat"
              type="button"
              role="tab"
              class="filter-pill studio-pill"
              :class="activeCategory === cat ? 'is-selected' : ''"
              :aria-selected="activeCategory === cat"
              @click="activeCategory = cat"
            >
              <span>{{ CATEGORY_LABELS[cat] }}</span>
              <span class="ml-1.5 opacity-65">({{ countByCategory(cat) }})</span>
            </button>
          </div>

          <div class="flex items-center gap-2" role="group" aria-label="陈列模式切换">
            <button
              type="button"
              class="studio-mode-btn"
              :class="viewMode === 'bench' ? 'is-active' : ''"
              @click="switchProjectsMode('bench')"
            >
              实体标本台 · Bench
            </button>
            <button
              type="button"
              class="studio-mode-btn"
              :class="viewMode === 'stream' ? 'is-active' : ''"
              @click="switchProjectsMode('stream')"
            >
              沉浸画卷
            </button>
          </div>
        </div>
      </header>

      <!-- Tactile Draggable Herbarium Specimen Bench -->
      <section v-if="viewMode === 'bench'" class="specimen-bench" aria-label="可拖拽标本陈列台">
        <div class="bench-toolbar">
          <span class="font-mono text-xs tracking-widest text-slate-400">
            HERBARIUM SPECIMEN BENCH · 可自由拖拽摆弄亚克力标本盒，或点击进入深度展厅
          </span>
          <button type="button" class="bench-tidy-btn" @click="tidyBench">
            整理桌面
          </button>
        </div>

        <div class="bench-grid">
          <div
            v-for="(project, index) in filteredProjects"
            :key="project.id"
            class="specimen-case"
            :style="{
              zIndex: getOffset(project.id, index).z,
              transform: `translate3d(${getOffset(project.id, index).x}px, ${getOffset(project.id, index).y}px, 0) perspective(900px) rotate(${getOffset(project.id, index).rot}deg) rotateX(${(cardTilts[project.id]?.rx ?? 0).toFixed(2)}deg) rotateY(${(cardTilts[project.id]?.ry ?? 0).toFixed(2)}deg)`,
              '--glare-x': `${(cardTilts[project.id]?.gx ?? 50).toFixed(1)}%`,
              '--glare-y': `${(cardTilts[project.id]?.gy ?? 50).toFixed(1)}%`,
            }"
            @pointerdown="onSpecimenPointerDown(project.id, index, $event)"
            @pointermove="onSpecimenMove(project.id, $event)"
            @pointerleave="onSpecimenLeave(project.id)"
          >
            <div class="specimen-glare" aria-hidden="true" />
            <div class="specimen-pin" aria-hidden="true" />
            <div class="specimen-plate-media">
              <img :src="getProjectImage(project, index)" :alt="project.title" loading="lazy" />
              <span class="specimen-plate-no">SPECIMEN 0{{ index + 1 }} · {{ project.year }}</span>
            </div>
            <div class="specimen-plate-body">
              <p class="specimen-plate-cat">{{ project.category.toUpperCase() }} · {{ project.statusLabel }}</p>
              <h2 class="specimen-plate-title font-display">{{ project.title }}</h2>
              <p class="specimen-plate-sub">{{ project.subtitle }}</p>
              <p v-if="project.metrics" class="specimen-plate-metrics">{{ project.metrics }}</p>
              <div class="specimen-plate-tags">
                <span v-for="tech in project.tags.slice(0, 3)" :key="tech">{{ tech }}</span>
              </div>
              <RouterLink :to="`/projects/${project.id}`" class="port-item specimen-plate-link">
                检视标本与影像 →
              </RouterLink>
            </div>
          </div>
        </div>
      </section>

      <!-- Projects Stream (Vertical Immersive) -->
      <section v-else class="projects-list flex flex-col" aria-label="全部作品">
        <RouterLink
          v-for="(project, index) in filteredProjects"
          :key="project.id"
          :to="`/projects/${project.id}`"
          class="port-item group gs-reveal"
          :aria-label="`查看 ${project.title} 项目详情`"
        >
          <!-- Left Content (Extreme Minimalism) -->
          <div class="z-10 relative pointer-events-none max-w-2xl py-12 md:py-0">
            <p class="font-accent text-slate-500 mb-4 tracking-widest text-sm flex items-center gap-3 transition-colors group-hover:text-blue-300/80">
              <span>{{ String(index + 1).padStart(2, '0') }} — {{ project.category.toUpperCase() }}</span>
            </p>

            <h2 class="font-display text-[12vw] md:text-[10vw] leading-[0.9] tracking-tight text-slate-200 port-title whitespace-nowrap parallax-text"
              :style="{ viewTransitionName: `project-title-${project.id}` }"
            >
              {{ project.title }}
            </h2>
            
            <div class="mt-8 opacity-0 -translate-x-4 transition-all duration-500 group-hover:opacity-100 group-hover:translate-x-0">
              <span class="text-xs font-mono uppercase tracking-[0.2em] text-slate-400">Explore Work ↗</span>
            </div>
          </div>

          <!-- Background Image Wrap (Scaling on hover) -->
          <div
            class="port-img-wrap"
            :class="index % 2 === 1 ? 'port-img-wrap-alt' : ''"
            :style="{ viewTransitionName: `project-media-${project.id}` }"
          >
            <img
              :src="getProjectImage(project, index)"
              :alt="project.title"
              class="port-img parallax-img" style="height: 120%; width: 100%; object-fit: cover; position: absolute; top: -10%; left: 0;"
              loading="lazy"
            />
          </div>
        </RouterLink>
      </section>

      <!-- Footer & Terminal Speedrun -->
      <footer class="studio-footer mt-16 pt-8 flex flex-col md:flex-row justify-between items-center gap-6 gs-reveal">
        <p class="studio-quote font-accent italic">
          "Crafted at the intersection of logic and stillness."
        </p>
        <div class="flex items-center gap-4">
          <span class="text-xs font-mono text-[#d5b278] uppercase tracking-widest">Studio Console</span>
          <button
            type="button"
            class="btn-open-terminal studio-cli-btn"
            @click="terminal.open()"
          >
            <span>&gt;_ Open Terminal</span>
          </button>
        </div>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.portfolio-view {
  min-height: 100vh;
  color: var(--color-text, #e2e8f0);
}

.font-display {
  font-family: var(--font-display, 'Cormorant Garamond', serif);
}

.font-accent {
  font-family: var(--font-accent, 'EB Garamond', serif);
  font-style: italic;
}

/* Portfolio Vertical Immersive (only inside .projects-list) */
.projects-list .port-item {
  min-height: 55vh;
  position: relative;
  display: flex;
  align-items: center;
  border-bottom: 1px solid rgba(244, 239, 230, 0.14);
  cursor: pointer;
  padding: 4rem 0;
}

@media (min-width: 768px) {
  .projects-list .port-item {
    height: 75vh;
    min-height: 600px;
    padding: 0;
  }
}

.projects-list .port-item:hover .port-title {
  color: #f4d9a6;
  transform: translateX(1rem);
}



.port-title {
  transition: all 0.8s cubic-bezier(0.23, 1, 0.32, 1);
}

.port-img-wrap {
  position: absolute;
  right: 5%;
  top: 10%;
  width: 48%;
  height: 80%;
  overflow: hidden;
  opacity: 1;
  transition: all 0.8s cubic-bezier(0.23, 1, 0.32, 1);
  pointer-events: none;
  border-radius: 4px;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
}

.port-img-wrap-alt {
  right: auto;
  left: 42%;
}

@media (max-width: 767px) {
  .port-img-wrap {
    display: none;
  }
}

.port-item:hover .port-img-wrap {
  transform: scale(1.02) rotate(-1deg);
  box-shadow: 0 30px 60px rgba(0, 0, 0, 0.5);
}

.port-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition:
    transform 0.8s cubic-bezier(0.23, 1, 0.32, 1),
    filter 0.8s cubic-bezier(0.23, 1, 0.32, 1);
}

.port-item:hover .port-img {
  transform: scale(1.05);
}

/* Tactile Draggable Herbarium Specimen Bench */
.specimen-bench {
  padding: 2rem;
  border-radius: 14px;
  border: 1px solid rgba(196, 180, 152, 0.22);
  background:
    radial-gradient(circle at 20% 20%, rgba(164, 134, 92, 0.12), transparent 55%),
    rgba(12, 18, 22, 0.72);
  backdrop-filter: blur(16px);
}

.bench-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 2rem;
  padding-bottom: 1rem;
  border-bottom: 1px dashed rgba(255, 255, 255, 0.12);
}

.bench-tidy-btn {
  padding: 0.35rem 0.9rem;
  border-radius: 999px;
  border: 1px solid rgba(196, 180, 152, 0.35);
  background: rgba(196, 180, 152, 0.1);
  color: #e8dcc8;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.1em;
  cursor: pointer;
}

.bench-tidy-btn:hover {
  background: rgba(196, 180, 152, 0.22);
}

.bench-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 2rem;
}

.specimen-case {
  position: relative;
  border-radius: 10px;
  border: 1px solid rgba(226, 214, 192, 0.32);
  background: linear-gradient(155deg, rgba(247, 241, 230, 0.96), rgba(235, 226, 209, 0.94));
  color: #1c261c;
  box-shadow:
    0 24px 50px rgba(4, 9, 12, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.75);
  overflow: hidden;
  user-select: none;
  cursor: grab;
  transition: box-shadow 220ms ease;
}

.specimen-case:active {
  cursor: grabbing;
  box-shadow: 0 32px 68px rgba(4, 9, 12, 0.62);
}

.specimen-glare {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 2;
  background: radial-gradient(
    circle 180px at var(--glare-x, 50%) var(--glare-y, 50%),
    rgba(255, 255, 255, 0.38),
    transparent 70%
  );
  mix-blend-mode: soft-light;
}

.specimen-pin {
  position: absolute;
  top: 10px;
  left: 50%;
  width: 11px;
  height: 11px;
  transform: translateX(-50%);
  border-radius: 999px;
  background: radial-gradient(circle at 35% 35%, #f6dfb2, #9b7a48);
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.35);
  z-index: 3;
}

.specimen-plate-media {
  position: relative;
  height: 170px;
  overflow: hidden;
  border-bottom: 1px solid rgba(40, 52, 39, 0.14);
}

.specimen-plate-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}

.specimen-plate-no {
  position: absolute;
  left: 0.75rem;
  bottom: 0.65rem;
  padding: 0.18rem 0.5rem;
  background: rgba(20, 29, 20, 0.8);
  color: #f4efe6;
  font-family: var(--font-mono);
  font-size: 0.66rem;
  letter-spacing: 0.12em;
}

.specimen-plate-body {
  padding: 1.15rem 1.25rem 1.3rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.specimen-plate-cat {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  letter-spacing: 0.1em;
  color: #5d6a5a;
}

.specimen-plate-title {
  margin: 0;
  font-size: 1.85rem;
  line-height: 1.05;
  color: #162017;
}

.specimen-plate-sub {
  margin: 0;
  font-size: 0.86rem;
  color: #3f4e3e;
}

.specimen-plate-metrics {
  margin: 0.2rem 0 0;
  padding: 0.35rem 0.55rem;
  border-left: 2.5px solid #2b4a33;
  background: rgba(35, 50, 35, 0.08);
  font-family: var(--font-mono);
  font-size: 0.68rem;
  line-height: 1.4;
  color: #1f2e1f;
}

.specimen-plate-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.25rem;
}

.specimen-plate-tags span {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  padding: 0.12rem 0.45rem;
  border: 1px solid rgba(40, 52, 39, 0.2);
  color: #303d2f;
}

.specimen-plate-link {
  margin-top: 0.65rem;
  align-self: flex-start;
  font-family: var(--font-mono);
  font-size: 0.76rem;
  letter-spacing: 0.08em;
  color: #182318;
  border-bottom: 1px solid #182318;
  padding-bottom: 2px;
  text-decoration: none;
}

.specimen-plate-link:hover {
  color: #8b3d35;
  border-bottom-color: #8b3d35;
}

/* Herbarium Studio Header & Controls */
.studio-header {
  padding: clamp(1.75rem, 3.5vw, 2.75rem);
  border-radius: 10px;
  border: 1px solid rgba(213, 178, 120, 0.28);
  background: rgba(18, 27, 19, 0.78);
  backdrop-filter: blur(14px);
}

.studio-kicker {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #d5b278;
  margin-bottom: 0.65rem;
}

.studio-title {
  color: #f6f0e4;
  line-height: 0.98;
}

.studio-lead {
  margin-top: 0.9rem;
  max-width: 38rem;
  color: rgba(244, 239, 230, 0.78);
  font-size: 0.96rem;
  line-height: 1.7;
}

.studio-pill,
.studio-mode-btn {
  padding: 0.42rem 0.95rem;
  border-radius: 2px;
  border: 1px solid rgba(244, 239, 230, 0.22);
  background: rgba(244, 239, 230, 0.06);
  color: rgba(244, 239, 230, 0.8);
  font-family: var(--font-mono);
  font-size: 0.73rem;
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease;
}

.studio-pill:hover,
.studio-mode-btn:hover {
  border-color: #d5b278;
  color: #f8f3e8;
}

.studio-pill.is-selected,
.studio-mode-btn.is-active {
  background: #f4efe6;
  color: #182318;
  border-color: #f4efe6;
}

.studio-footer {
  border-top: 1px solid rgba(213, 178, 120, 0.24);
}

.studio-quote {
  color: rgba(244, 239, 230, 0.74);
  font-size: 0.96rem;
}

.studio-cli-btn {
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: 0.76rem;
  padding: 0.5rem 1rem;
  border-radius: 2px;
  border: 1px solid rgba(213, 178, 120, 0.45);
  background: rgba(20, 29, 21, 0.82);
  color: #f4efe6;
  transition: background-color 180ms ease, color 180ms ease;
}

.studio-cli-btn:hover {
  background: #f4efe6;
  color: #182318;
}

</style>
