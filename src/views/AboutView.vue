<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useTerminalStore } from '@/stores/terminal'
import { soundscape } from '@/lib/soundscape'
import aboutBackdrop from '@/assets/about-backdrop.webp'
import { vSplit } from '@/directives/split'
import { GITHUB_PROFILE } from '@/data/profile'

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  gsap.registerPlugin(ScrollTrigger)
}

const terminal = useTerminalStore()
const aboutEl = ref<HTMLElement | null>(null)
const postcardFlipped = ref(false)
const postcardTilt = ref({ rx: 0, ry: 0 })
let ctx: gsap.Context | null = null

function flipPostcard() {
  postcardFlipped.value = !postcardFlipped.value
  soundscape.playPageTurn()
}

function onPostcardMove(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5
  const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5
  postcardTilt.value = { rx: -ny * 8, ry: nx * 10 }
}

function onPostcardLeave() {
  postcardTilt.value = { rx: 0, ry: 0 }
}

const milestones = [
  {
    period: '2026 · LOCAL-FIRST AGENT & RUST BRIDGE',
    title: 'saki-bot & GeminiLink',
    desc: '开发桌面端本地优先 AI Agent 运行时 saki-bot（八层安全流水线 + 38 组真实硬件评测集），以及基于 Rust + Tokio + Axum 的 GeminiLink 本地文件与命令桥接器。',
  },
  {
    period: '2026 · OPEN SOURCE CONTRIBUTIONS',
    title: 'dify · Arize Phoenix · Andrey (Merged PRs)',
    desc: '向 langgenius/dify (#44158)、Arize-ai/phoenix (#17001) 与 Abel-ai-lab/Andrey (#1271, #1264) 提交单元测试与评测模块重构并成功合并。',
  },
  {
    period: '2026 · DESKTOP & FULLSTACK APPS',
    title: 'SakiFlow · SakiVault · SakiBlog',
    desc: '构建基于 Vue 3 + Pinia + Monaco Editor 的 AI 工作流前端 SakiFlow、基于 Electron + Bangumi API 的桌面追番工具 SakiVault，以及前后端分离技术博客 SakiBlog。',
  },
]

const skillGroups = [
  {
    category: 'CORE LANGUAGES & RUNTIME · 核心语言与桌面端',
    items: ['Python', 'TypeScript', 'JavaScript', 'Rust', 'Vue 3', 'Electron'],
  },
  {
    category: 'AI AGENT & BACKEND · 智能体与服务端',
    items: ['Local-first Agent Runtime', 'RAG 与长期记忆', 'Tokio / Axum', 'FastAPI', 'SQLAlchemy 2 / MySQL'],
  },
  {
    category: 'TOOLING & QUALITY · 工程化与测试质量',
    items: ['Monorepo (pnpm verify)', 'Monaco Editor', 'Pinia', 'Vitest / Pytest', 'ESLint / Ruff'],
  },
]

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.gs-reveal').forEach((elem) => {
        ScrollTrigger.create({
          trigger: elem,
          start: 'top 85%',
          onEnter: () => {
            gsap.fromTo(
              elem,
              { y: 35, opacity: 0 },
              { y: 0, opacity: 1, duration: 1.2, ease: 'power2.out', overwrite: 'auto' },
            )
          },
          once: true,
        })
      })
    }, aboutEl.value ?? undefined)
  }
})

onBeforeUnmount(() => {
  ctx?.revert()
})
</script>

<template>
  <div id="about" ref="aboutEl" class="about-page relative min-h-[100dvh] w-full">
    <!-- Archival Conservatory Desk Folio Sheet -->
    <div class="about-card conservatory-folio relative z-10 mx-auto max-w-[780px]">
      <!-- Kicker -->
      <p class="folio-kicker gs-reveal">
        ROOM II · GLASSHOUSE LETTER · 关于与工坊
      </p>

      <h1 v-split class="folio-title font-display text-5xl md:text-7xl mb-6">
        Who am I?
      </h1>

      <p class="folio-motto font-accent text-2xl md:text-3xl mb-10 italic gs-reveal">
        "To build is to leave a trace."
      </p>

      <!-- Tactile 3D Flippable Archival Studio Postcard -->
      <div class="postcard-stage mb-12 gs-reveal">
        <div
          class="postcard-item"
          role="button"
          tabindex="0"
          :aria-pressed="postcardFlipped"
          aria-label="点击翻转实体工作室明信片"
          :style="{
            transform: `perspective(1100px) rotateX(${postcardTilt.rx.toFixed(2)}deg) rotateY(${postcardTilt.ry.toFixed(2)}deg)`,
          }"
          @click="flipPostcard"
          @keydown.enter="flipPostcard"
          @pointermove="onPostcardMove"
          @pointerleave="onPostcardLeave"
        >
          <span class="postcard-clip" aria-hidden="true" />
          <div class="postcard-inner" :class="{ 'is-flipped': postcardFlipped }">
            <!-- Front: Archival Landscape Photograph & Postmark -->
            <div class="postcard-face postcard-front">
              <img :src="aboutBackdrop" alt="Saki Studio Postcard Front" class="postcard-photo" />
              <div class="postcard-front-scrim" />
              <div class="postcard-postmark">
                <span>SAKI GARDEN</span>
                <strong>2026</strong>
                <span>STUDIO POST</span>
              </div>
              <div class="postcard-caption">
                <span class="postcard-eyebrow">POSTCARD NO. 04 · 点击翻转背面 ↻</span>
                <p class="postcard-quote">“在文字与山峦之间安放秩序。”</p>
              </div>
            </div>

            <!-- Back: Divided Correspondence Layout -->
            <div class="postcard-face postcard-back">
              <div class="postcard-back-left">
                <span class="postcard-back-kicker">FROM THE CONSERVATORY BENCH</span>
                <p class="postcard-handwriting">
                  Hi there — 我是 Azusa010，一名在校学生，日常用 Python、TypeScript、Rust、Vue 3 与 Electron 折腾 AI Agent 运行时和开发者工具。
                </p>
                <p class="postcard-sign">— Saki (Azusa010)</p>
              </div>
              <div class="postcard-back-divider" aria-hidden="true" />
              <div class="postcard-back-right">
                <div class="postcard-stamp">
                  <span>BOTANICAL</span>
                  <strong>AIR MAIL</strong>
                  <span>2026</span>
                </div>
                <div class="postcard-address">
                  <span>TO: FELLOW BUILDER</span>
                  <span>LOC: DIGITAL CONSERVATORY</span>
                  <span>CLI: CTRL + K</span>
                  <span>再次点击翻回正面 ↻</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Identity Stamps -->
      <div class="flex flex-wrap justify-center gap-2.5 mb-12 gs-reveal">
        <span class="folio-badge folio-badge--primary">
          Software Engineer
        </span>
        <span class="folio-badge">
          AI & Desktop App Developer
        </span>
        <span class="folio-badge">
          Open Source Explorer
        </span>
      </div>

      <!-- Letter Body -->
      <div class="folio-body text-base md:text-lg leading-[2.1] space-y-6 letter-body gs-reveal">
        <p>
          <strong class="folio-strong">Azusa010</strong> —
          {{ GITHUB_PROFILE.roleBadge }} · {{ GITHUB_PROFILE.tagline }}
        </p>
        <p>
          近期主要投入在 <strong class="folio-strong">saki-bot</strong>（Electron + TypeScript + Python 的本地优先个人 AI Agent，涵盖分层记忆、八层安全沙箱流水线与 38 组真实硬件评测）以及 <strong class="folio-strong">GeminiLink</strong>（Rust + Tokio + Axum 构建的本地文件与受控命令桥接器）。
        </p>
        <p>
          同时活跃参与 AI Agent 与评测工具链开源社区（已合并 PR 包括 langgenius/dify、Arize-ai/phoenix 与 Abel-ai-lab/Andrey），目前{{ GITHUB_PROFILE.availability }}。
        </p>
      </div>

      <!-- Divider -->
      <div class="folio-rule gs-reveal" aria-hidden="true"><span>✦</span></div>

      <!-- Craftsmanship & Skills -->
      <section class="text-left mb-14 gs-reveal" aria-label="技术栈与能力">
        <h2 class="folio-section-title font-display text-2xl md:text-3xl mb-6 text-center">
          技术栈与设计底盘
        </h2>
        <div class="space-y-5">
          <div
            v-for="group in skillGroups"
            :key="group.category"
            class="folio-skill-row"
          >
            <p class="folio-skill-cat">
              {{ group.category }}
            </p>
            <p class="folio-skill-items">
              {{ group.items.join(' · ') }}
            </p>
          </div>
        </div>
      </section>

      <!-- Open Source Contributions -->
      <section class="text-left mb-14 gs-reveal" aria-label="开源社区贡献">
        <h2 class="folio-section-title font-display text-2xl md:text-3xl mb-6 text-center">
          开源贡献 · Open Source (Merged)
        </h2>
        <div class="space-y-4">
          <a
            v-for="pr in GITHUB_PROFILE.openSourceContributions"
            :key="pr.url"
            :href="pr.url"
            target="_blank"
            rel="noopener noreferrer"
            class="folio-pr-row"
          >
            <div class="folio-pr-top">
              <strong>{{ pr.repo }} · {{ pr.prLabel }}</strong>
              <span class="folio-pr-status">{{ pr.status }}</span>
            </div>
            <p class="folio-pr-desc">{{ pr.summary }}</p>
          </a>
        </div>
      </section>

      <!-- Milestones & Journey -->
      <section class="text-left mb-14 gs-reveal" aria-label="历程与里程碑">
        <h2 class="folio-section-title font-display text-2xl md:text-3xl mb-8 text-center">
          历程与航迹
        </h2>
        <div class="folio-timeline">
          <div
            v-for="mile in milestones"
            :key="mile.period"
            class="folio-milestone"
          >
            <span class="folio-milestone-dot" aria-hidden="true" />
            <span class="folio-milestone-period">{{ mile.period }}</span>
            <h3 class="folio-milestone-title">{{ mile.title }}</h3>
            <p class="folio-milestone-desc">{{ mile.desc }}</p>
          </div>
        </div>
      </section>

      <!-- Contact & Communication -->
      <section class="folio-contact gs-reveal" aria-label="联络与交流">
        <h2 class="folio-motto font-accent text-2xl mb-3 italic">
          交流与交谈
        </h2>
        <p class="folio-contact-copy">
          欢迎就开源项目、系统架构或技术开发相关的话题进行交流。
        </p>
        <p class="folio-contact-links">
          <a
            href="https://github.com/Azusa010"
            target="_blank"
            rel="noopener noreferrer"
          >
            Github ↗
          </a>
          <a :href="`mailto:${GITHUB_PROFILE.email}`">
            {{ GITHUB_PROFILE.email }} ↗
          </a>
          <button type="button" @click="terminal.open()">
            CLI Terminal &gt;_
          </button>
        </p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.about-page {
  color: var(--garden-ink, #182318);
  padding: 1.5rem 1rem 3rem;
}

.conservatory-folio {
  padding: clamp(2rem, 5vw, 4rem) clamp(1.5rem, 5vw, 3.75rem);
  text-align: center;
  border-radius: 8px;
  border: 1px solid #cbbba0;
  border-top: 6px solid #2b3c2a;
  background: linear-gradient(175deg, rgba(248, 243, 234, 0.95), rgba(238, 229, 213, 0.94));
  box-shadow:
    0 30px 76px rgba(8, 14, 10, 0.45),
    inset 0 0 0 1px rgba(255, 255, 255, 0.6);
}

.folio-kicker {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: #6b5f4a;
  margin-bottom: 0.85rem;
}

.folio-title {
  color: #162017;
}

.folio-motto {
  color: #5b4836;
}

.folio-badge {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 0.32rem 0.85rem;
  border-radius: 2px;
  border: 1px solid rgba(45, 62, 44, 0.25);
  background: rgba(45, 62, 44, 0.06);
  color: #344433;
}

.folio-badge--primary {
  background: #233223;
  border-color: #233223;
  color: #f4efe6;
}

.folio-body {
  color: #2c382b;
  text-align: justify;
  text-align-last: center;
}

.folio-strong {
  color: #141f15;
  font-weight: 600;
}

.folio-rule {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  margin: 3rem auto;
  color: #8c785c;
  font-size: 0.85rem;
}

.folio-rule::before,
.folio-rule::after {
  content: '';
  width: 5.5rem;
  height: 1px;
  background: rgba(56, 70, 54, 0.22);
}

.folio-section-title {
  color: #162017;
}

.folio-skill-row {
  border-bottom: 1px solid rgba(56, 70, 54, 0.14);
  padding-bottom: 1.15rem;
}

.folio-skill-cat {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #7c4d3e;
  margin-bottom: 0.4rem;
}

.folio-skill-items {
  font-family: var(--font-sans);
  font-size: 0.96rem;
  color: #263325;
  line-height: 1.75;
}

.folio-pr-row {
  display: block;
  padding: 0.85rem 1rem;
  border-radius: 6px;
  border: 1px solid rgba(56, 70, 54, 0.18);
  background: rgba(255, 255, 255, 0.42);
  text-decoration: none;
  color: inherit;
  transition: border-color 180ms ease, background-color 180ms ease;
}

.folio-pr-row:hover {
  border-color: #2b5838;
  background: rgba(255, 255, 255, 0.72);
}

.folio-pr-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  color: #162017;
  font-size: 0.94rem;
}

.folio-pr-status {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  background: rgba(22, 163, 74, 0.14);
  color: #166534;
}

.folio-pr-desc {
  margin: 0.32rem 0 0;
  font-size: 0.88rem;
  color: #425041;
}

.folio-timeline {
  border-left: 1px solid rgba(56, 70, 54, 0.25);
  padding-left: 1.65rem;
  margin-left: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 1.75rem;
}

.folio-milestone {
  position: relative;
}

.folio-milestone-dot {
  position: absolute;
  left: -2.02rem;
  top: 0.4rem;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: #9e4b42;
  border: 2px solid #f4eee2;
}

.folio-milestone-period {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.14em;
  color: #6f5f47;
  margin-bottom: 0.25rem;
}

.folio-milestone-title {
  margin: 0 0 0.35rem;
  font-size: 1.08rem;
  font-weight: 600;
  color: #182318;
}

.folio-milestone-desc {
  margin: 0;
  font-size: 0.92rem;
  line-height: 1.7;
  color: #425041;
}

.folio-contact {
  padding-top: 2.25rem;
  border-top: 1px solid rgba(56, 70, 54, 0.18);
}

.folio-contact-copy {
  color: #465445;
  font-size: 0.94rem;
  max-width: 28rem;
  margin: 0 auto 1.5rem;
}

.folio-contact-links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 1.4rem;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.folio-contact-links a,
.folio-contact-links button {
  border: 1px solid rgba(45, 62, 44, 0.28);
  background: rgba(255, 255, 255, 0.45);
  color: #182318;
  padding: 0.45rem 0.95rem;
  border-radius: 2px;
  text-decoration: none;
  cursor: pointer;
  transition: border-color 180ms ease, background-color 180ms ease;
}

.folio-contact-links a:hover,
.folio-contact-links button:hover {
  border-color: #9e4b42;
  background: #182318;
  color: #f4efe6;
}

.font-display {
  font-family: var(--font-display, 'Cormorant Garamond', serif);
}

.font-accent {
  font-family: var(--font-accent, 'EB Garamond', serif);
  font-style: italic;
}

.letter-body {
  font-family: var(--font-sans, 'Geist', sans-serif);
}

.melancholy-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(3, 7, 13, 0.4) 0%, rgba(3, 7, 13, 0.95) 100%), rgba(15, 30, 50, 0.4);
  mix-blend-mode: multiply;
  pointer-events: none;
}

.melancholy-img {
  filter: grayscale(35%) contrast(110%) brightness(85%) sepia(15%) hue-rotate(185deg);
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* Tactile 3D Flippable Archival Studio Postcard */
.postcard-stage {
  display: flex;
  justify-content: center;
}

.postcard-item {
  position: relative;
  width: min(560px, 100%);
  aspect-ratio: 16 / 10;
  cursor: pointer;
  transition: transform 220ms ease;
  outline: none;
}

.postcard-clip {
  position: absolute;
  top: -12px;
  left: 2.2rem;
  z-index: 6;
  width: 16px;
  height: 36px;
  border: 2.5px solid #c6b79c;
  border-radius: 999px;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.38);
  pointer-events: none;
}

.postcard-inner {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transition: transform 680ms cubic-bezier(0.22, 1, 0.36, 1);
}

.postcard-inner.is-flipped {
  transform: rotateY(180deg);
}

.postcard-face {
  position: absolute;
  inset: 0;
  border-radius: 8px;
  overflow: hidden;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  box-shadow: 0 26px 60px rgba(3, 8, 14, 0.55);
}

.postcard-front {
  border: 7px solid #f4eee2;
  background: #142018;
}

.postcard-photo {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.postcard-front-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(14, 22, 18, 0.14) 0%, rgba(12, 18, 14, 0.72) 100%);
}

.postcard-postmark {
  position: absolute;
  top: 1rem;
  right: 1rem;
  width: 68px;
  height: 68px;
  border-radius: 999px;
  border: 1.5px dashed rgba(244, 238, 226, 0.75);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-size: 0.52rem;
  letter-spacing: 0.08em;
  color: rgba(244, 238, 226, 0.9);
  transform: rotate(12deg);
}

.postcard-postmark strong {
  font-size: 0.78rem;
}

.postcard-caption {
  position: absolute;
  left: 1.25rem;
  right: 1.25rem;
  bottom: 1rem;
  text-align: left;
  color: #f6efe2;
}

.postcard-eyebrow {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.66rem;
  letter-spacing: 0.14em;
  color: #e9d2a2;
  margin-bottom: 0.25rem;
}

.postcard-quote {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(1.1rem, 2.4vw, 1.45rem);
}

.postcard-back {
  transform: rotateY(180deg);
  background: linear-gradient(155deg, #f8f2e6, #ece2cf);
  border: 1px solid #cbbba0;
  color: #1f2a1f;
  display: grid;
  grid-template-columns: 1.25fr 1px 0.95fr;
  gap: 1.25rem;
  padding: 1.35rem 1.5rem;
  text-align: left;
}

.postcard-back-left {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.postcard-back-kicker {
  font-family: var(--font-mono);
  font-size: 0.64rem;
  letter-spacing: 0.12em;
  color: #6b5f4a;
}

.postcard-handwriting {
  margin: 0.65rem 0;
  font-family: var(--font-display);
  font-size: 1rem;
  line-height: 1.65;
  color: #243124;
}

.postcard-sign {
  margin: 0;
  font-family: var(--font-accent);
  font-style: italic;
  font-size: 1rem;
  color: #3a4a39;
}

.postcard-back-divider {
  background: rgba(65, 55, 42, 0.25);
}

.postcard-back-right {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: flex-end;
}

.postcard-stamp {
  width: 64px;
  height: 76px;
  border: 1.5px dashed #8c6a4a;
  background: rgba(164, 94, 85, 0.1);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-family: var(--font-mono);
  font-size: 0.56rem;
  letter-spacing: 0.08em;
  color: #7c3f38;
}

.postcard-address {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  font-family: var(--font-mono);
  font-size: 0.64rem;
  letter-spacing: 0.08em;
  color: #4b5849;
}

.postcard-address span {
  padding-bottom: 0.25rem;
  border-bottom: 1px solid rgba(65, 55, 42, 0.22);
}

@media (max-width: 540px) {
  .postcard-item {
    aspect-ratio: 4 / 3;
  }

  .postcard-back {
    grid-template-columns: 1fr;
    gap: 0.75rem;
    padding: 1rem;
  }

  .postcard-back-divider,
  .postcard-stamp {
    display: none;
  }
}
</style>
