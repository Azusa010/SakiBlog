<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  computeWedgePolygon,
  registerRouteCurtain,
  type RoomCurtainMeta,
  type RouteCurtainRunOptions,
} from '@/lib/routeCurtain'

const VERTEX_STAGGERS = [0, 32, 14, 52] as const
const ENTER_DUR = 400
const LAYER_LAG = 68
const ENTER_TOTAL = LAYER_LAG + VERTEX_STAGGERS[3] + ENTER_DUR // 520ms
const PEEL_START = 20
const PEEL_DUR = 440
const EXIT_TOTAL = PEEL_START + LAYER_LAG + VERTEX_STAGGERS[3] + PEEL_DUR // 580ms
const HOLD_MIN_MS = 130

const isActive = ref(false)
const currentMeta = ref<RoomCurtainMeta>({
  code: 'ROOM I',
  title: 'GARDEN GATE',
  subtitle: '植物园大门',
  order: 0,
})

const backLayerRef = ref<HTMLElement | null>(null)
const frontLayerRef = ref<HTMLElement | null>(null)
const fadeLayerRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const crestWrapRef = ref<HTMLElement | null>(null)
const codeRef = ref<HTMLElement | null>(null)
const titleRef = ref<HTMLElement | null>(null)
const subtitleRef = ref<HTMLElement | null>(null)
const ruleRef = ref<HTMLElement | null>(null)

let activeRunId = 0
let rafId = 0
let resolvePendingSpan: ((completed: boolean) => void) | null = null
let unregisterCurtain: (() => void) | null = null

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t
}

function power3InOut(t: number): number {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

function power3Out(t: number): number {
  const x = 1 - clamp01(t)
  return 1 - x * x * x
}

function power2In(t: number): number {
  const x = clamp01(t)
  return x * x
}

function power2Out(t: number): number {
  const x = 1 - clamp01(t)
  return 1 - x * x
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function cancelActiveRaf(): void {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  if (resolvePendingSpan) {
    const settle = resolvePendingSpan
    resolvePendingSpan = null
    settle(false)
  }
}

function clearCanvas(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
}

function syncCanvasSize(): { w: number; h: number; ctx: CanvasRenderingContext2D } | null {
  const canvas = canvasRef.value
  if (!canvas) return null
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = Math.max(1, window.innerWidth)
  const h = Math.max(1, window.innerHeight)
  const targetW = Math.round(w * dpr)
  const targetH = Math.round(h * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return { w, h, ctx }
}

function drawIronworkGrid(alphaBase: number, vel: number): void {
  const info = syncCanvasSize()
  if (!info) return
  const { w, h, ctx } = info
  ctx.clearRect(0, 0, w, h)
  if (alphaBase <= 0.01) return

  const cols = 7
  const rows = 5
  ctx.save()
  ctx.lineWidth = 1

  for (let i = 1; i < cols; i++) {
    const xBase = (w / cols) * i
    const bend = vel * 90 * Math.sin((i / cols) * Math.PI)
    ctx.strokeStyle = `rgba(213, 178, 120, ${(0.22 * alphaBase).toFixed(3)})`
    ctx.beginPath()
    ctx.moveTo(xBase + vel * 22, 0)
    ctx.bezierCurveTo(xBase - bend, h * 0.34, xBase - bend, h * 0.66, xBase + vel * 22, h)
    ctx.stroke()
  }

  for (let j = 1; j < rows; j++) {
    const yBase = (h / rows) * j
    ctx.strokeStyle = `rgba(246, 240, 228, ${(0.09 * alphaBase).toFixed(3)})`
    ctx.beginPath()
    ctx.moveTo(0, yBase - vel * 14)
    ctx.quadraticCurveTo(w * 0.5, yBase + vel * 34, w, yBase - vel * 14)
    ctx.stroke()
  }

  ctx.restore()
}

function setStampStyle(progress: number, exitProgress = 0): void {
  const crest = crestWrapRef.value
  const code = codeRef.value
  const title = titleRef.value
  const sub = subtitleRef.value
  const rule = ruleRef.value
  if (!crest || !code || !title || !sub || !rule) return

  if (exitProgress > 0) {
    const e = power2In(exitProgress)
    const op = Math.max(0, 1 - e)
    const yPct = (-110 * e).toFixed(1)
    crest.style.opacity = op.toFixed(3)
    crest.style.transform = `scale(${(1 - 0.05 * e).toFixed(3)})`
    code.style.opacity = op.toFixed(3)
    code.style.transform = `translate3d(0, ${yPct}%, 0)`
    title.style.opacity = op.toFixed(3)
    title.style.transform = `translate3d(0, ${yPct}%, 0)`
    sub.style.opacity = op.toFixed(3)
    sub.style.transform = `translate3d(0, ${yPct}%, 0)`
    rule.style.opacity = op.toFixed(3)
    rule.style.transform = `scaleX(${op.toFixed(3)})`
    return
  }

  const p = power3Out(progress)
  const op = p.toFixed(3)
  const yPct = ((1 - p) * 110).toFixed(1)
  crest.style.opacity = op
  crest.style.transform = `scale(${(0.92 + 0.08 * p).toFixed(3)})`
  code.style.opacity = op
  code.style.transform = `translate3d(0, ${yPct}%, 0)`
  title.style.opacity = op
  title.style.transform = `translate3d(0, ${yPct}%, 0)`
  sub.style.opacity = (p * 0.86).toFixed(3)
  sub.style.transform = `translate3d(0, ${yPct}%, 0)`
  rule.style.opacity = op
  rule.style.transform = `scaleX(${op})`
}

function resetLayers(): void {
  cancelActiveRaf()
  clearCanvas()
  isActive.value = false

  const layers = [backLayerRef.value, frontLayerRef.value, fadeLayerRef.value]
  for (const el of layers) {
    if (!el) continue
    el.style.visibility = 'hidden'
    el.style.opacity = '0'
    el.style.clipPath = 'none'
  }
  setStampStyle(0, 0)
}

function animateSpan(
  durationMs: number,
  runId: number,
  onFrame: (elapsedMs: number) => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    resolvePendingSpan = resolve
    const finish = (completed: boolean) => {
      if (resolvePendingSpan === resolve) {
        resolvePendingSpan = null
      }
      resolve(completed)
    }
    const start = performance.now()
    const step = (now: number) => {
      if (runId !== activeRunId) {
        rafId = 0
        finish(false)
        return
      }
      const elapsed = now - start
      onFrame(Math.min(elapsed, durationMs))
      if (elapsed >= durationMs) {
        rafId = 0
        finish(true)
        return
      }
      rafId = requestAnimationFrame(step)
    }
    rafId = requestAnimationFrame(step)
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

async function runCurtain({ meta, dir, navigate }: RouteCurtainRunOptions): Promise<void> {
  const myRun = ++activeRunId
  cancelActiveRaf()

  const back = backLayerRef.value
  const front = frontLayerRef.value
  const fade = fadeLayerRef.value
  if (!back || !front || !fade) {
    await navigate()
    return
  }

  currentMeta.value = meta
  isActive.value = true

  try {
    // Accessibility fallback: Reduced Motion uses crisp opacity crossfade only
    if (prefersReducedMotion()) {
      back.style.visibility = 'hidden'
      front.style.visibility = 'hidden'
      fade.style.visibility = 'visible'
      fade.style.opacity = '0'

      const okIn = await animateSpan(120, myRun, (t) => {
        fade.style.opacity = (0.92 * power2Out(t / 120)).toFixed(3)
      })
      if (!okIn || myRun !== activeRunId) return

      await navigate()
      if (myRun !== activeRunId) return

      await animateSpan(150, myRun, (t) => {
        fade.style.opacity = (0.92 * (1 - power2Out(t / 150))).toFixed(3)
      })
      return
    }

    fade.style.visibility = 'hidden'
    fade.style.opacity = '0'
    back.style.visibility = 'visible'
    front.style.visibility = 'visible'
    back.style.opacity = '1'
    front.style.opacity = '1'

    const startEdge = dir > 0 ? 104 : -4
    const endEdge = dir > 0 ? -4 : 104
    const leadIdx = dir > 0 ? [0, 1, 2, 3] : [7, 6, 5, 4]
    const trailIdx = dir > 0 ? [7, 6, 5, 4] : [0, 1, 2, 3]

    const backVerts: [number, number, number, number, number, number, number, number] = [
      startEdge,
      startEdge,
      startEdge,
      startEdge,
      startEdge,
      startEdge,
      startEdge,
      startEdge,
    ]
    const frontVerts: [number, number, number, number, number, number, number, number] = [
      startEdge,
      startEdge,
      startEdge,
      startEdge,
      startEdge,
      startEdge,
      startEdge,
      startEdge,
    ]

    back.style.clipPath = computeWedgePolygon(backVerts)
    front.style.clipPath = computeWedgePolygon(frontVerts)
    setStampStyle(0, 0)
    drawIronworkGrid(0, 0)

    // Phase 1: Enter sweep (backLayer brass bevel leads, frontLayer moss seals at 520ms)
    const entered = await animateSpan(ENTER_TOTAL, myRun, (t) => {
      for (let i = 0; i < 4; i++) {
        const stagger = VERTEX_STAGGERS[i]!
        const idx = leadIdx[i]!
        const bT = power3InOut((t - stagger) / ENTER_DUR)
        const fT = power3InOut((t - LAYER_LAG - stagger) / ENTER_DUR)
        backVerts[idx] = startEdge + (endEdge - startEdge) * bT
        frontVerts[idx] = startEdge + (endEdge - startEdge) * fT
      }
      back.style.clipPath = computeWedgePolygon(backVerts)
      front.style.clipPath = computeWedgePolygon(frontVerts)

      const gridAlpha = power2Out((t - 60) / 240)
      const gridVel = Math.sin(clamp01((t - 60) / 440) * Math.PI) * dir
      drawIronworkGrid(gridAlpha, gridVel)

      const stampP = clamp01((t - 340) / 180)
      setStampStyle(stampP, 0)
    })

    if (!entered || myRun !== activeRunId) return

    // Lock airtight seal over entire viewport before swapping DOM route
    for (let i = 0; i < 4; i++) {
      const idx = leadIdx[i]!
      backVerts[idx] = endEdge
      frontVerts[idx] = endEdge
    }
    back.style.clipPath = computeWedgePolygon(backVerts)
    front.style.clipPath = computeWedgePolygon(frontVerts)
    drawIronworkGrid(0.92, 0)
    setStampStyle(1, 0)

    // Phase 2: Airtight route swap & lazy chunk load while curtain covers 100% of screen
    await Promise.all([navigate(), sleep(HOLD_MIN_MS)])
    if (myRun !== activeRunId) return

    // Phase 3: Exit peel (frontLayer peels first, brass backLayer trails +68ms behind)
    await animateSpan(EXIT_TOTAL, myRun, (t) => {
      const stampExit = clamp01(t / 150)
      setStampStyle(1, stampExit)

      for (let i = 0; i < 4; i++) {
        const stagger = VERTEX_STAGGERS[i]!
        const idx = trailIdx[i]!
        const fT = power3InOut((t - PEEL_START - stagger) / PEEL_DUR)
        const bT = power3InOut((t - PEEL_START - LAYER_LAG - stagger) / PEEL_DUR)
        frontVerts[idx] = startEdge + (endEdge - startEdge) * fT
        backVerts[idx] = startEdge + (endEdge - startEdge) * bT
      }
      front.style.clipPath = computeWedgePolygon(frontVerts)
      back.style.clipPath = computeWedgePolygon(backVerts)

      const exitGridFade = 1 - power2In((t - 20) / 420)
      const exitVel = -0.85 * Math.sin(clamp01((t - 20) / 460) * Math.PI) * dir
      drawIronworkGrid(0.92 * exitGridFade, exitVel)
    })
  } finally {
    if (myRun === activeRunId) {
      resetLayers()
    }
  }
}

onMounted(() => {
  // Pre-warm the tiny conservatory crest once idle so first route cut shows zero pop-in
  const crest = new Image()
  crest.src = '/images/conservatory-crest.webp'

  unregisterCurtain = registerRouteCurtain(runCurtain)
})

onBeforeUnmount(() => {
  activeRunId++
  cancelActiveRaf()
  unregisterCurtain?.()
  unregisterCurtain = null
})
</script>

<template>
  <div class="route-curtain-stage" :class="{ 'is-active': isActive }" aria-hidden="true">
    <div ref="backLayerRef" class="curtain-layer curtain-back"></div>

    <div ref="frontLayerRef" class="curtain-layer curtain-front">
      <canvas ref="canvasRef" class="curtain-canvas"></canvas>

      <div class="curtain-center">
        <div ref="crestWrapRef" class="curtain-crest-wrap">
          <img class="curtain-crest" src="/images/conservatory-crest.webp" alt="" />
        </div>
        <div class="curtain-mask-line">
          <span ref="codeRef" class="curtain-code">{{ currentMeta.code }}</span>
        </div>
        <div class="curtain-mask-line">
          <span ref="titleRef" class="curtain-title">{{ currentMeta.title }}</span>
        </div>
        <div class="curtain-mask-line">
          <span ref="subtitleRef" class="curtain-subtitle">{{ currentMeta.subtitle }}</span>
        </div>
        <div ref="ruleRef" class="curtain-rule"></div>
      </div>
    </div>

    <div ref="fadeLayerRef" class="curtain-layer curtain-fade"></div>
  </div>
</template>

<style scoped>
.route-curtain-stage {
  position: fixed;
  inset: 0;
  z-index: 220;
  pointer-events: none;
  visibility: hidden;
  overflow: hidden;
}

.route-curtain-stage.is-active {
  visibility: visible;
}

.curtain-layer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  opacity: 0;
  visibility: hidden;
  will-change: clip-path, opacity;
}

.curtain-back {
  background: linear-gradient(135deg, #c6a265 0%, #9a7841 55%, #6f5429 100%);
}

.curtain-front {
  background: linear-gradient(135deg, #101912 0%, #1a2a1e 55%, #0d140f 100%);
}

.curtain-fade {
  background: #0f1711;
}

.curtain-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
}

.curtain-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 2rem;
  pointer-events: none;
}

.curtain-crest-wrap {
  width: 64px;
  height: 64px;
  border-radius: 9999px;
  padding: 4px;
  border: 1px solid rgba(213, 178, 120, 0.48);
  background: rgba(10, 14, 11, 0.62);
  margin-bottom: 0.95rem;
  opacity: 0;
}

.curtain-crest {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 9999px;
  display: block;
}

.curtain-mask-line {
  overflow: hidden;
  padding: 0.1rem 0.45rem;
}

.curtain-code {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.76rem;
  letter-spacing: 0.34em;
  text-indent: 0.34em;
  text-transform: uppercase;
  color: var(--garden-brass, #d5b278);
  opacity: 0;
}

.curtain-title {
  display: block;
  font-family: var(--font-display);
  font-size: clamp(2.25rem, 5.6vw, 4.4rem);
  font-weight: 500;
  letter-spacing: 0.14em;
  text-indent: 0.14em;
  line-height: 1.08;
  color: var(--garden-paper, #f6f0e4);
  opacity: 0;
}

.curtain-subtitle {
  display: block;
  margin-top: 0.2rem;
  font-family: var(--font-sans);
  font-size: 0.82rem;
  letter-spacing: 0.22em;
  text-indent: 0.22em;
  color: rgba(246, 240, 228, 0.72);
  opacity: 0;
}

.curtain-rule {
  width: min(14rem, 46vw);
  height: 1px;
  margin-top: 0.9rem;
  background: linear-gradient(90deg, transparent, var(--garden-brass, #d5b278), transparent);
  opacity: 0;
}
</style>
