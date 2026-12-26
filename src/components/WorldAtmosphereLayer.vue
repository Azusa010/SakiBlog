<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useWorldStore } from '@/stores/world'
import { animationScheduler, type AnimationTaskHandle } from '@/lib/animationScheduler'
import { soundscape } from '@/lib/soundscape'

const world = useWorldStore()
const route = useRoute()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const pointerPos = ref({ x: 0, y: 0 })

const isScreenshotMode = computed(
  () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('screenshot'),
)
const isReducedMotion = computed(
  () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
)

// ---- Rain, Glass Droplets & Night Fireflies Canvas ----
interface RainDrop {
  x: number
  y: number
  len: number
  speed: number
  alpha: number
}

interface GlassDrop {
  x: number
  y: number
  r: number
  vy: number
  wobble: number
  alpha: number
}

interface Firefly {
  x: number
  y: number
  vx: number
  vy: number
  phase: number
  r: number
}

let canvasTask: AnimationTaskHandle | null = null
let glassDropSprite: HTMLCanvasElement | null = null
let fireflySprite: HTMLCanvasElement | null = null
let rainDrops: RainDrop[] = []
let glassDrops: GlassDrop[] = []
let fireflies: Firefly[] = []
let cw = 0
let ch = 0
let dpr = 1

const DROP_SPRITE_DIM = 64
const DROP_SPRITE_R = 24
const FIREFLY_SPRITE_DIM = 64
const FIREFLY_SPRITE_R = 30

function createGlassDropSprite(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const offscreen = document.createElement('canvas')
  offscreen.width = DROP_SPRITE_DIM
  offscreen.height = DROP_SPRITE_DIM
  const sctx = offscreen.getContext('2d')
  if (!sctx) return null

  const c = DROP_SPRITE_DIM / 2
  const r = DROP_SPRITE_R
  const grad = sctx.createRadialGradient(c - r * 0.35, c - r * 0.35, r * 0.1, c, c, r)
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
  grad.addColorStop(0.65, 'rgba(186, 220, 245, 0.44)')
  grad.addColorStop(1, 'rgba(186, 220, 245, 0)')
  sctx.fillStyle = grad
  sctx.beginPath()
  sctx.ellipse(c, c, r * 0.85, r * 1.15, 0, 0, Math.PI * 2)
  sctx.fill()
  return offscreen
}

function createFireflySprite(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const offscreen = document.createElement('canvas')
  offscreen.width = FIREFLY_SPRITE_DIM
  offscreen.height = FIREFLY_SPRITE_DIM
  const sctx = offscreen.getContext('2d')
  if (!sctx) return null

  const c = FIREFLY_SPRITE_DIM / 2
  const r = FIREFLY_SPRITE_R
  const grad = sctx.createRadialGradient(c, c, 1.5, c, c, r)
  grad.addColorStop(0, 'rgba(255, 236, 168, 0.85)')
  grad.addColorStop(0.4, 'rgba(244, 206, 112, 0.32)')
  grad.addColorStop(1, 'rgba(244, 206, 112, 0)')
  sctx.fillStyle = grad
  sctx.beginPath()
  sctx.arc(c, c, r, 0, Math.PI * 2)
  sctx.fill()
  return offscreen
}

function initAtmosphereSprites() {
  if (!glassDropSprite) glassDropSprite = createGlassDropSprite()
  if (!fireflySprite) fireflySprite = createFireflySprite()
}

function initParticles(w: number, h: number) {
  rainDrops = Array.from({ length: 110 }, () => ({
    x: Math.random() * (w + 200) - 100,
    y: Math.random() * h,
    len: 14 + Math.random() * 24,
    speed: 11 + Math.random() * 10,
    alpha: 0.14 + Math.random() * 0.28,
  }))
  glassDrops = Array.from({ length: 24 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: 2 + Math.random() * 3.5,
    vy: 0.25 + Math.random() * 0.85,
    wobble: Math.random() * Math.PI * 2,
    alpha: 0.2 + Math.random() * 0.3,
  }))
  fireflies = Array.from({ length: 28 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vx: (Math.random() - 0.5) * 0.45,
    vy: (Math.random() - 0.5) * 0.35,
    phase: Math.random() * Math.PI * 2,
    r: 1.5 + Math.random() * 2.2,
  }))
}

function resizeCanvas() {
  const canvas = canvasRef.value
  if (!canvas || typeof window === 'undefined') return
  cw = window.innerWidth
  ch = window.innerHeight
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.max(1, Math.floor(cw * dpr))
  canvas.height = Math.max(1, Math.floor(ch * dpr))
  if (rainDrops.length === 0) initParticles(cw, ch)
}

function needsCanvasLoop(): boolean {
  if (isScreenshotMode.value || isReducedMotion.value) return false
  return world.isRaining || world.effectiveTime === 'night'
}

function tickAtmosphereCanvas(now: number): boolean {
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!ctx || !needsCanvasLoop()) {
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, cw, ch)
    }
    return false
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cw, ch)

  const windBias = (world.wind - 2) * 0.85

  // 1. Rain streaks & glass condensation drops
  if (world.isRaining) {
    ctx.lineCap = 'round'
    for (const drop of rainDrops) {
      const dx = windBias * 1.6
      drop.x += dx
      drop.y += drop.speed
      if (drop.y > ch + 30) {
        drop.y = -30
        drop.x = Math.random() * (cw + 240) - 120
      }
      if (drop.x > cw + 140) drop.x = -100
      if (drop.x < -140) drop.x = cw + 100

      ctx.strokeStyle = `rgba(196, 224, 245, ${drop.alpha.toFixed(3)})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(drop.x, drop.y)
      ctx.lineTo(drop.x + dx * 0.9, drop.y + drop.len)
      ctx.stroke()
    }

    // Slow glass-pane rain droplets with specular highlight
    for (const gd of glassDrops) {
      gd.wobble += 0.02
      gd.y += gd.vy + (Math.sin(gd.wobble) > 0.75 ? 0.8 : 0)
      gd.x += Math.sin(gd.wobble * 1.7) * 0.18 + windBias * 0.04
      if (gd.y > ch + 20) {
        gd.y = -15
        gd.x = Math.random() * cw
      }
      // Subtle trail
      ctx.strokeStyle = `rgba(220, 236, 250, ${(gd.alpha * 0.25).toFixed(3)})`
      ctx.lineWidth = gd.r * 0.55
      ctx.beginPath()
      ctx.moveTo(gd.x, gd.y - gd.r * 6)
      ctx.lineTo(gd.x, gd.y)
      ctx.stroke()

      // Refracted droplet bulb (pre-baked offscreen sprite)
      if (glassDropSprite) {
        const halfDraw = (gd.r / DROP_SPRITE_R) * (DROP_SPRITE_DIM / 2)
        ctx.save()
        ctx.globalAlpha = Math.min(1, gd.alpha * 1.25)
        ctx.drawImage(glassDropSprite, gd.x - halfDraw, gd.y - halfDraw, halfDraw * 2, halfDraw * 2)
        ctx.restore()
      }
    }
  }

  // 2. Night fireflies
  if (world.effectiveTime === 'night') {
    const t = now * 0.001
    if (fireflySprite) {
      ctx.save()
      for (const f of fireflies) {
        f.x += f.vx + windBias * 0.14 + Math.sin(t * 0.7 + f.phase) * 0.25
        f.y += f.vy + Math.cos(t * 0.6 + f.phase) * 0.22

        // Gentle avoidance from pointer
        const dx = f.x - pointerPos.value.x
        const dy = f.y - pointerPos.value.y
        const dist = Math.hypot(dx, dy)
        if (dist > 1 && dist < 110) {
          f.x += (dx / dist) * 0.9
          f.y += (dy / dist) * 0.9
        }

        if (f.x < -20) f.x = cw + 20
        if (f.x > cw + 20) f.x = -20
        if (f.y < -20) f.y = ch + 20
        if (f.y > ch + 20) f.y = -20

        const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 2.1 + f.phase))
        const radius = f.r * 5.5
        const halfDraw = (radius / FIREFLY_SPRITE_R) * (FIREFLY_SPRITE_DIM / 2)
        ctx.globalAlpha = pulse
        ctx.drawImage(fireflySprite, f.x - halfDraw, f.y - halfDraw, halfDraw * 2, halfDraw * 2)
      }
      ctx.restore()
    }
  }

  return true
}

function startCanvasLoop() {
  if (!needsCanvasLoop()) return
  initAtmosphereSprites()
  canvasTask?.start()
}

function stopCanvasLoop() {
  canvasTask?.pause()
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
  }
}

// ---- Zero-Gravity Float Engine (gravity 0) ----
interface FloatingBody {
  el: HTMLElement
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vrot: number
  origTransform: string
  origTransition: string
}

let floatingBodies: FloatingBody[] = []
let gravityTask: AnimationTaskHandle | null = null

function stepZeroGravity(): boolean {
  if (!world.isZeroGravity || floatingBodies.length === 0) {
    stopZeroGravity()
    return false
  }

  // Pass 1: Batch all DOM layout reads before any style writes
  const rects = floatingBodies.map((b) => b.el.getBoundingClientRect())

  // Pass 2: Physics update and DOM transform writes
  for (let i = 0; i < floatingBodies.length; i++) {
    const b = floatingBodies[i]!
    const rect = rects[i]!
    b.x += b.vx + (world.wind - 2) * 0.04
    b.y += b.vy
    b.rot += b.vrot

    // Soft bounding tether so elements stay reachable inside the room
    if (b.x > 75 || b.x < -75) b.vx *= -0.92
    if (b.y > 55 || b.y < -65) b.vy *= -0.92
    if (b.rot > 10 || b.rot < -10) b.vrot *= -0.9

    // Pointer repulsion nudge
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const dx = cx - pointerPos.value.x
    const dy = cy - pointerPos.value.y
    const dist = Math.hypot(dx, dy)
    if (dist > 1 && dist < 160) {
      b.vx += (dx / dist) * 0.08
      b.vy += (dy / dist) * 0.08
    }

    b.vx *= 0.996
    b.vy *= 0.996
    b.el.style.transform = `${b.origTransform} translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) rotate(${b.rot.toFixed(2)}deg)`
  }
  return true
}

function startZeroGravity() {
  if (typeof document === 'undefined' || isReducedMotion.value) return
  stopZeroGravity()
  const selectors = [
    'main article',
    'main .port-item',
    'main .post-card',
    'main .beat-copy',
    'main .about-card',
    'main .postcard-item',
    'main header',
  ]
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selectors.join(', '))).slice(0, 18)
  floatingBodies = nodes.map((el) => ({
    el,
    x: 0,
    y: 0,
    vx: (Math.random() - 0.5) * 1.1,
    vy: -0.4 - Math.random() * 0.7,
    rot: 0,
    vrot: (Math.random() - 0.5) * 0.14,
    origTransform: el.style.transform,
    origTransition: el.style.transition,
  }))
  for (const b of floatingBodies) {
    b.el.style.transition = 'none'
  }

  if (floatingBodies.length > 0) {
    gravityTask?.start()
  }
}

function stopZeroGravity() {
  gravityTask?.pause()
  for (const b of floatingBodies) {
    b.el.style.transition = 'transform 600ms cubic-bezier(0.16, 1, 0.3, 1)'
    b.el.style.transform = b.origTransform
    window.setTimeout(() => {
      b.el.style.transition = b.origTransition
    }, 620)
  }
  floatingBodies = []
}

// ---- Dynamic Browser Tab Title & SVG Favicon ----
let faviconEl: HTMLLinkElement | null = null
const isPageHidden = ref(false)

function updateBrowserPresence() {
  if (typeof document === 'undefined' || isScreenshotMode.value) return

  const weatherPrefix = world.isRaining ? '🌧 ' : world.effectiveTime === 'night' ? '🌙 ' : ''

  if (isPageHidden.value) {
    document.title = world.isRaining
      ? '温室里正下着细雨… · Saki'
      : world.effectiveTime === 'night'
        ? '花园灯火未熄，等你回来 · Saki'
        : '风拂过植物园长廊… · Saki'
  } else if (route.path === '/') {
    document.title = `${weatherPrefix}${world.currentChapterLabel} · Saki Garden`
  } else if (route.path.startsWith('/projects')) {
    document.title = `${weatherPrefix}Herbarium Bench · Works · Saki`
  } else if (route.path.startsWith('/posts')) {
    document.title = `${weatherPrefix}Field Notes · Saki`
  } else if (route.path === '/about') {
    document.title = `${weatherPrefix}Studio Postcard · About Saki`
  } else {
    document.title = `${weatherPrefix}SakiBlog`
  }

  // Dynamic inline SVG favicon reflecting time-of-day & rain
  const bg =
    world.effectiveTime === 'night'
      ? '#0d1624'
      : world.effectiveTime === 'golden'
        ? '#3b2416'
        : world.effectiveTime === 'dawn'
          ? '#262b3b'
          : '#182419'
  const dot = world.isRaining ? '#93c5fd' : world.effectiveTime === 'night' ? '#fde68a' : '#d8ccb8'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${bg}"/><circle cx="16" cy="16" r="6" fill="${dot}" opacity="0.92"/><circle cx="16" cy="16" r="10.5" fill="none" stroke="${dot}" stroke-width="1.2" opacity="0.45"/></svg>`
  const href = `data:image/svg+xml,${encodeURIComponent(svg)}`

  if (!faviconEl) {
    faviconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!faviconEl) {
      faviconEl = document.createElement('link')
      faviconEl.rel = 'icon'
      document.head.appendChild(faviconEl)
    }
  }
  faviconEl.href = href
}

watch(
  () => [world.isRaining, world.effectiveTime, isScreenshotMode.value],
  () => {
    world.syncDocumentDataset()
    updateBrowserPresence()
    if (needsCanvasLoop()) startCanvasLoop()
    else stopCanvasLoop()
  },
)

watch(
  () => [world.wind, world.isRaining, world.gardenProgress, route.path],
  () => {
    soundscape.updateParams({
      progress: world.gardenProgress,
      wind: world.wind,
      isRaining: world.isRaining,
      isHome: route.path === '/',
    })
  },
)

watch(
  () => [route.path, world.currentChapterLabel, isPageHidden.value],
  () => {
    updateBrowserPresence()
  },
)

watch(
  () => world.isZeroGravity,
  (zero) => {
    if (zero) startZeroGravity()
    else stopZeroGravity()
  },
)

watch(
  () => route.path,
  () => {
    if (world.isZeroGravity) {
      window.setTimeout(() => {
        if (world.isZeroGravity) startZeroGravity()
      }, 360)
    }
  },
)

let cleanupEvents: (() => void) | null = null

onMounted(() => {
  world.syncDocumentDataset()
  resizeCanvas()
  initAtmosphereSprites()
  isPageHidden.value = animationScheduler.isHidden()
  updateBrowserPresence()

  canvasTask = animationScheduler.register(tickAtmosphereCanvas, { immediate: false })
  gravityTask = animationScheduler.register(stepZeroGravity, { immediate: false })

  if (needsCanvasLoop()) startCanvasLoop()
  if (world.isZeroGravity) startZeroGravity()

  const onResize = () => resizeCanvas()
  const onPointerMove = (e: PointerEvent) => {
    pointerPos.value = { x: e.clientX, y: e.clientY }
  }
  const stopVisibility = animationScheduler.onVisibilityChange((hidden) => {
    isPageHidden.value = hidden
  })

  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('pointermove', onPointerMove, { passive: true })

  cleanupEvents = () => {
    window.removeEventListener('resize', onResize)
    window.removeEventListener('pointermove', onPointerMove)
    stopVisibility()
  }
})

onBeforeUnmount(() => {
  cleanupEvents?.()
  stopCanvasLoop()
  stopZeroGravity()
  canvasTask?.dispose()
  canvasTask = null
  gravityTask?.dispose()
  gravityTask = null
  glassDropSprite = null
  fireflySprite = null
})
</script>

<template>
  <div v-if="!isScreenshotMode" class="world-atmosphere-root" aria-hidden="true">
    <!-- 1. Living Time-of-Day Color Grading Veil -->
    <div class="world-time-veil" :data-time="world.effectiveTime" />

    <!-- 2. Rain, Glass Droplets & Night Fireflies -->
    <canvas ref="canvasRef" class="world-weather-canvas" />

    <!-- 3. Subtle 35mm Film Grain -->
    <div v-if="world.filmGrain && !isReducedMotion" class="world-film-grain" />

    <!-- 4. Floating Escape Pill when Zero-G is active (X-Ray telemetry is rendered by StudioXRayHud) -->
    <div
      v-if="world.isZeroGravity"
      class="world-override-pill"
    >
      <span>ZERO-G ACTIVE</span>
      <button type="button" class="world-override-btn" @click="world.resetWorld()">
        恢复正常物理
      </button>
    </div>
  </div>
</template>

<style scoped>
.world-atmosphere-root {
  position: fixed;
  inset: 0;
  z-index: 60;
  pointer-events: none;
  overflow: hidden;
}

.world-time-veil {
  position: absolute;
  inset: 0;
  transition: background 900ms ease, opacity 900ms ease;
  mix-blend-mode: multiply;
  opacity: 0;
}

.world-time-veil[data-time='dawn'] {
  background: linear-gradient(180deg, rgba(168, 178, 224, 0.22) 0%, rgba(235, 198, 176, 0.16) 100%);
  opacity: 0.75;
}

.world-time-veil[data-time='day'] {
  opacity: 0;
}

.world-time-veil[data-time='golden'] {
  background: radial-gradient(circle at 78% 18%, rgba(255, 194, 114, 0.24), rgba(140, 78, 38, 0.18) 70%);
  opacity: 0.85;
}

.world-time-veil[data-time='night'] {
  background: linear-gradient(180deg, rgba(14, 24, 48, 0.48) 0%, rgba(10, 18, 32, 0.36) 100%);
  opacity: 1;
}

.world-weather-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* Subtle 35mm organic grain via inline SVG turbulence */
.world-film-grain {
  position: absolute;
  inset: -40%;
  width: 180%;
  height: 180%;
  opacity: 0.032;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E");
  mix-blend-mode: overlay;
  animation: grain-shift 7s steps(8) infinite;
}

@keyframes grain-shift {
  0%, 100% { transform: translate(0, 0); }
  20% { transform: translate(-2%, 1%); }
  40% { transform: translate(1%, -2%); }
  60% { transform: translate(-1%, 2%); }
  80% { transform: translate(2%, -1%); }
}

/* Architectural Blueprint Mode */
.world-blueprint-hud {
  position: absolute;
  inset: 0;
}

.blueprint-grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(to right, rgba(96, 165, 250, 0.14) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(96, 165, 250, 0.14) 1px, transparent 1px),
    linear-gradient(to right, rgba(96, 165, 250, 0.05) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(96, 165, 250, 0.05) 1px, transparent 1px);
  background-size: 96px 96px, 96px 96px, 24px 24px, 24px 24px;
}

.blueprint-crosshair-x {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 1px;
  background: rgba(125, 211, 252, 0.42);
}

.blueprint-crosshair-y {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 1px;
  background: rgba(125, 211, 252, 0.42);
}

.blueprint-telemetry {
  position: absolute;
  left: 1rem;
  bottom: 1rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem 1.1rem;
  padding: 0.45rem 0.85rem;
  background: rgba(6, 16, 30, 0.84);
  border: 1px solid rgba(125, 211, 252, 0.45);
  color: #bae6fd;
  font-family: var(--font-mono, monospace);
  font-size: 0.7rem;
  letter-spacing: 0.08em;
}

.world-override-pill {
  position: fixed;
  right: 1.25rem;
  bottom: 1.25rem;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.4rem 0.75rem;
  border-radius: 999px;
  background: rgba(12, 20, 18, 0.86);
  border: 1px solid rgba(196, 224, 245, 0.35);
  color: #e2e8f0;
  font-family: var(--font-mono, monospace);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  backdrop-filter: blur(10px);
}

.world-override-btn {
  border: 1px solid rgba(196, 224, 245, 0.45);
  background: rgba(147, 197, 253, 0.16);
  color: #f8fafc;
  border-radius: 999px;
  padding: 0.2rem 0.65rem;
  font-size: 0.72rem;
  cursor: pointer;
}

.world-override-btn:hover {
  background: rgba(147, 197, 253, 0.3);
}
</style>
