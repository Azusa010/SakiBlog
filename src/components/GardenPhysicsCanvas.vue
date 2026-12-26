<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useWorldStore, type WaterLantern } from '@/stores/world'
import { animationScheduler, type AnimationTaskHandle } from '@/lib/animationScheduler'
import { soundscape } from '@/lib/soundscape'

const props = defineProps<{
  progress: number
  pointerX: number
  pointerY: number
  reducedMotion: boolean
  screenshotMode: boolean
}>()

const world = useWorldStore()
const canvasRef = ref<HTMLCanvasElement | null>(null)

const isCourtyard = computed(() => props.progress >= 0.64 && props.progress < 0.83)
const showLanternComposer = ref(false)
const lanternDraft = ref('')
const pendingPoint = ref<{ x: number; y: number } | null>(null)
const hoveredLantern = ref<WaterLantern | null>(null)

interface DustMote {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  alpha: number
  phase: number
  isPetal: boolean
  rot: number
  vrot: number
}

interface WaterRipple {
  x: number
  y: number
  radius: number
  maxRadius: number
  alpha: number
  speed: number
}

let physicsTask: AnimationTaskHandle | null = null
let lanternGlowSprite: HTMLCanvasElement | null = null
let canvasCleared = true
let cw = 0
let ch = 0
let dpr = 1
let lastClientX = -999
let lastClientY = -999
let pointerVx = 0
let pointerVy = 0
let lastTrailRippleAt = 0

let motes: DustMote[] = []
const ripples: WaterRipple[] = []

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const smoothstep = (t: number) => {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

function initMotes(w: number, h: number) {
  motes = Array.from({ length: 54 }, (_, i) => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vx: (Math.random() - 0.35) * 0.35,
    vy: (Math.random() - 0.5) * 0.28,
    r: i % 5 === 0 ? 2.6 + Math.random() * 2.2 : 0.9 + Math.random() * 1.9,
    alpha: 0.18 + Math.random() * 0.45,
    phase: Math.random() * Math.PI * 2,
    isPetal: i % 5 === 0,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.03,
  }))
}

function spawnRipple(x: number, y: number, strength = 1) {
  ripples.push({
    x,
    y,
    radius: 4,
    maxRadius: (58 + Math.random() * 48) * strength,
    alpha: 0.55 * strength,
    speed: 1.05 + Math.random() * 0.45,
  })
  if (ripples.length > 26) {
    ripples.shift()
  }
}

function resize() {
  const canvas = canvasRef.value
  if (!canvas || typeof window === 'undefined') return
  cw = window.innerWidth
  ch = window.innerHeight
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.max(1, Math.floor(cw * dpr))
  canvas.height = Math.max(1, Math.floor(ch * dpr))
  if (motes.length === 0) initMotes(cw, ch)
}

function godRayWeights(p: number): { s2Weight: number; s5Weight: number; weight: number } {
  const s2Weight =
    p >= 0.19 && p <= 0.43 ? Math.sin(clamp((p - 0.19) / 0.24, 0, 1) * Math.PI) : 0
  const s5Weight = p >= 0.85 ? smoothstep((p - 0.85) / 0.08) : 0
  return { s2Weight, s5Weight, weight: Math.max(s2Weight, s5Weight) }
}

function needsPhysicsLoop(): boolean {
  if (props.reducedMotion || props.screenshotMode) return false
  if (!world.webglActive) return true
  return godRayWeights(props.progress).weight > 0.01 || isCourtyard.value
}

function createLanternGlowSprite(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const offscreen = document.createElement('canvas')
  offscreen.width = 128
  offscreen.height = 44
  const sctx = offscreen.getContext('2d')
  if (!sctx) return null
  sctx.scale(2, 2)
  const refGrad = sctx.createRadialGradient(32, 9, 1, 32, 11, 32)
  refGrad.addColorStop(0, 'rgba(255, 216, 138, 0.45)')
  refGrad.addColorStop(0.55, 'rgba(244, 178, 92, 0.16)')
  refGrad.addColorStop(1, 'rgba(244, 178, 92, 0)')
  sctx.fillStyle = refGrad
  sctx.beginPath()
  sctx.ellipse(32, 11, 32, 11, 0, 0, Math.PI * 2)
  sctx.fill()
  return offscreen
}

function clearPhysicsCanvasOnce() {
  if (canvasCleared) return
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
  }
  canvasCleared = true
}

function drawGodRays(ctx: CanvasRenderingContext2D, t: number) {
  // Glasshouse warm ivory sunbeams (S2) & Sunset Terrace amber rays (S5)
  const { s2Weight, s5Weight, weight } = godRayWeights(props.progress)
  if (weight <= 0.01) return

  const isSunset = s5Weight >= s2Weight
  const color = isSunset ? '255, 198, 128' : '255, 248, 224'

  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const rayCount = 4
  for (let i = 0; i < rayCount; i++) {
    const baseX = cw * (0.18 + i * 0.22) - props.pointerX * (18 + i * 7)
    const sway = Math.sin(t * 0.35 + i * 1.4) * 26
    const topX = baseX + sway
    const rayWidth = cw * (0.09 + (i % 2) * 0.045)
    const slant = cw * 0.22
    const alpha = (0.065 + 0.03 * Math.sin(t * 0.55 + i)) * weight

    const grad = ctx.createLinearGradient(topX, 0, topX + slant * 0.6, ch * 0.92)
    grad.addColorStop(0, `rgba(${color}, ${(alpha * 1.45).toFixed(4)})`)
    grad.addColorStop(0.55, `rgba(${color}, ${(alpha * 0.55).toFixed(4)})`)
    grad.addColorStop(1, `rgba(${color}, 0)`)

    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(topX - rayWidth * 0.4, -20)
    ctx.lineTo(topX + rayWidth * 0.6, -20)
    ctx.lineTo(topX + slant + rayWidth * 1.35, ch + 20)
    ctx.lineTo(topX + slant - rayWidth * 0.6, ch + 20)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

function drawDustAndPetals(ctx: CanvasRenderingContext2D, t: number) {
  const p = props.progress
  const windPush = (world.wind - 1.5) * 0.16
  const warmScene = p >= 0.84 || (p >= 0.19 && p < 0.43)

  for (const m of motes) {
    // Pointer fluid wake disturbance
    if (lastClientX > -500) {
      const dx = m.x - lastClientX
      const dy = m.y - lastClientY
      const dist = Math.hypot(dx, dy)
      if (dist > 1 && dist < 130) {
        const influence = (1 - dist / 130) * 0.32
        m.vx += pointerVx * influence * 0.09 + (dx / dist) * influence * 0.45
        m.vy += pointerVy * influence * 0.09 + (dy / dist) * influence * 0.45
      }
    }

    m.vx = m.vx * 0.96 + (windPush + Math.sin(t * 0.6 + m.phase) * 0.08) * 0.08
    m.vy = m.vy * 0.96 + ((m.isPetal ? 0.28 : -0.05) + Math.cos(t * 0.5 + m.phase) * 0.07) * 0.08
    m.x += m.vx + windPush * 0.35
    m.y += m.vy
    m.rot += m.vrot

    if (m.x > cw + 24) m.x = -24
    if (m.x < -24) m.x = cw + 24
    if (m.y > ch + 24) m.y = -24
    if (m.y < -24) m.y = ch + 24

    const twinkle = 0.55 + 0.45 * Math.sin(t * 1.4 + m.phase)
    const alpha = m.alpha * twinkle

    if (m.isPetal) {
      ctx.save()
      ctx.translate(m.x, m.y)
      ctx.rotate(m.rot)
      ctx.fillStyle = warmScene
        ? `rgba(248, 212, 186, ${(alpha * 0.72).toFixed(3)})`
        : `rgba(242, 232, 218, ${(alpha * 0.62).toFixed(3)})`
      ctx.beginPath()
      ctx.ellipse(0, 0, m.r * 1.45, m.r * 0.72, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    } else {
      ctx.fillStyle = warmScene
        ? `rgba(255, 240, 200, ${(alpha * 0.85).toFixed(3)})`
        : `rgba(232, 242, 234, ${(alpha * 0.6).toFixed(3)})`
      ctx.beginPath()
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function drawCourtyardWater(ctx: CanvasRenderingContext2D, t: number) {
  if (!isCourtyard.value) return

  // Occasional ambient natural pond drop
  if (Math.random() < 0.016) {
    spawnRipple(cw * (0.26 + Math.random() * 0.5), ch * (0.64 + Math.random() * 0.26), 0.78)
  }

  // Perspective-foreshortened elliptical ripples (fallback when WebGL fluid shader is inactive)
  if (!world.webglActive) {
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]!
      r.radius += r.speed
      const life = 1 - r.radius / r.maxRadius
      if (life <= 0) {
        ripples.splice(i, 1)
        continue
      }
      const ry = r.radius * 0.34 // perspective foreshortening on horizontal pond plane

      // Outer specular refraction crest
      ctx.strokeStyle = `rgba(235, 247, 244, ${(r.alpha * life * 0.85).toFixed(3)})`
      ctx.lineWidth = 1.35
      ctx.beginPath()
      ctx.ellipse(r.x, r.y, r.radius, ry, 0, 0, Math.PI * 2)
      ctx.stroke()

      // Secondary echo ring
      if (r.radius > 12) {
        ctx.strokeStyle = `rgba(176, 214, 206, ${(r.alpha * life * 0.42).toFixed(3)})`
        ctx.lineWidth = 0.85
        ctx.beginPath()
        ctx.ellipse(r.x, r.y, r.radius * 0.66, ry * 0.66, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  }

  // Water reflection shimmer underneath each floating lantern
  if (lanternGlowSprite && world.lanterns.length > 0) {
    ctx.save()
    for (const l of world.lanterns) {
      const lx = l.x * cw + Math.sin(t * 0.55 + l.seed) * 6
      const ly = l.y * ch + Math.cos(t * 0.75 + l.seed) * 2.5
      const pulse = 0.75 + 0.25 * Math.sin(t * 2.4 + l.seed)

      ctx.globalAlpha = pulse
      ctx.drawImage(lanternGlowSprite, lx - 32, ly - 1, 64, 22)
    }
    ctx.restore()
  }
}

function handlePondPointerMove(e: PointerEvent) {
  if (props.reducedMotion || props.screenshotMode) return
  if (lastClientX > -500) {
    pointerVx = clamp(e.clientX - lastClientX, -35, 35)
    pointerVy = clamp(e.clientY - lastClientY, -35, 35)
  }
  lastClientX = e.clientX
  lastClientY = e.clientY

  if (isCourtyard.value && e.clientX > cw * 0.48 && e.clientY > ch * 0.56) {
    const now = performance.now()
    if (now - lastTrailRippleAt > 140) {
      lastTrailRippleAt = now
      spawnRipple(e.clientX, e.clientY, 0.75)
      window.dispatchEvent(
        new CustomEvent('saki:pond-ripple', {
          detail: { x: e.clientX / Math.max(1, cw), y: e.clientY / Math.max(1, ch), strength: 0.72 },
        }),
      )
    }
  }
}

function handlePondClick(e: MouseEvent) {
  if (!isCourtyard.value || props.screenshotMode) return
  spawnRipple(e.clientX, e.clientY, 1.35)
  window.dispatchEvent(
    new CustomEvent('saki:pond-ripple', {
      detail: { x: e.clientX / Math.max(1, cw), y: e.clientY / Math.max(1, ch), strength: 1.45 },
    }),
  )
  soundscape.playWaterDrop((e.clientX / Math.max(1, cw) - 0.5) * 0.6)
  pendingPoint.value = {
    x: clamp(e.clientX / Math.max(1, cw), 0.52, 0.92),
    y: clamp(e.clientY / Math.max(1, ch), 0.60, 0.88),
  }
  showLanternComposer.value = true
}

function submitLantern() {
  const msg = lanternDraft.value.trim()
  if (!msg) return
  const pt = pendingPoint.value
  const added = world.addLantern(msg, pt?.x, pt?.y)
  if (added) {
    spawnRipple(added.x * cw, added.y * ch, 1.55)
    soundscape.playChime()
    hoveredLantern.value = added
  }
  lanternDraft.value = ''
  showLanternComposer.value = false
}

let cleanup: (() => void) | null = null

function syncPhysicsLoop() {
  if (!physicsTask) return
  if (needsPhysicsLoop()) {
    physicsTask.start()
  } else {
    physicsTask.pause()
    clearPhysicsCanvasOnce()
  }
}

watch(
  () => [props.progress, world.webglActive, props.reducedMotion, props.screenshotMode],
  () => {
    syncPhysicsLoop()
  },
)

onMounted(() => {
  resize()
  if (props.reducedMotion || props.screenshotMode) return

  lanternGlowSprite = createLanternGlowSprite()

  const onResize = () => resize()
  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('pointermove', handlePondPointerMove, { passive: true })

  const loop = (now: number) => {
    if (!needsPhysicsLoop()) {
      clearPhysicsCanvasOnce()
      return false
    }
    const canvas = canvasRef.value
    const ctx = canvas?.getContext('2d')
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, cw, ch)
      const t = now * 0.001
      drawGodRays(ctx, t)
      if (!world.webglActive) {
        drawDustAndPetals(ctx, t)
      }
      drawCourtyardWater(ctx, t)
      canvasCleared = false
    }
    pointerVx *= 0.85
    pointerVy *= 0.85
    return true
  }

  physicsTask = animationScheduler.register(loop, { immediate: false })
  syncPhysicsLoop()

  cleanup = () => {
    window.removeEventListener('resize', onResize)
    window.removeEventListener('pointermove', handlePondPointerMove)
    physicsTask?.dispose()
    physicsTask = null
    lanternGlowSprite = null
  }
})

onBeforeUnmount(() => {
  cleanup?.()
  lanternGlowSprite = null
})
</script>

<template>
  <div v-if="!screenshotMode" class="garden-physics-layer">
    <canvas ref="canvasRef" class="garden-physics-canvas" aria-hidden="true" />

    <!-- Scene 4 Pond Interactive Surface & Floating Water Lanterns -->
    <div v-if="isCourtyard" class="courtyard-pond-zone">
      <div
        class="pond-click-catcher"
        role="button"
        tabindex="0"
        aria-label="轻点水池泛起涟漪或放一盏水灯"
        title="点击水面泛起涟漪，或放一盏水灯留言"
        @click="handlePondClick"
        @keydown.enter="showLanternComposer = true"
      />

      <!-- Floating Glowing Water Lanterns -->
      <button
        v-for="lantern in world.lanterns"
        :key="lantern.id"
        type="button"
        class="water-lantern"
        :style="{
          left: `${(lantern.x * 100).toFixed(2)}%`,
          top: `${(lantern.y * 100).toFixed(2)}%`,
          animationDelay: `${(-lantern.seed).toFixed(2)}s`,
        }"
        :aria-label="`水灯留言：${lantern.message}`"
        @mouseenter="hoveredLantern = lantern"
        @focus="hoveredLantern = lantern"
        @mouseleave="hoveredLantern = null"
        @blur="hoveredLantern = null"
        @click.stop="hoveredLantern = lantern; soundscape.playWaterDrop(0.15)"
      >
        <span class="lantern-core" />
      </button>

      <!-- Active Lantern Poetic Whisper Tooltip -->
      <Transition name="lantern-fade">
        <div
          v-if="hoveredLantern"
          class="lantern-whisper"
          :style="{
            left: `${clamp(hoveredLantern.x * 100, 18, 82).toFixed(1)}%`,
            top: `${Math.max(52, hoveredLantern.y * 100 - 9).toFixed(1)}%`,
          }"
        >
          <p class="lantern-whisper-text">「{{ hoveredLantern.message }}」</p>
          <span class="lantern-whisper-author">— {{ hoveredLantern.author }}</span>
        </div>
      </Transition>

      <!-- Whisper-quiet Inline Lantern Composer -->
      <Transition name="lantern-fade">
        <form
          v-if="showLanternComposer"
          class="lantern-composer"
          @submit.prevent="submitLantern"
          @click.stop
        >
          <label class="lantern-composer-label" for="pond-lantern-input">在水庭院放一盏纸灯</label>
          <div class="lantern-composer-row">
            <input
              id="pond-lantern-input"
              v-model="lanternDraft"
              type="text"
              maxlength="64"
              placeholder="写一句留给下一位访客的话…"
              class="lantern-composer-input"
            />
            <button type="submit" class="lantern-composer-submit">放入水中</button>
            <button
              type="button"
              class="lantern-composer-cancel"
              aria-label="关闭"
              @click="showLanternComposer = false"
            >
              ×
            </button>
          </div>
        </form>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.garden-physics-layer {
  position: absolute;
  inset: 0;
  z-index: 22;
  pointer-events: none;
}

.garden-physics-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.courtyard-pond-zone {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.pond-click-catcher {
  position: absolute;
  left: 48%;
  right: 2%;
  top: 56%;
  bottom: 6%;
  pointer-events: auto;
  cursor: pointer;
}

.water-lantern {
  position: absolute;
  width: 24px;
  height: 24px;
  transform: translate(-50%, -50%);
  border: none;
  background: transparent;
  padding: 0;
  pointer-events: auto;
  cursor: pointer;
  display: grid;
  place-items: center;
  animation: lantern-bob 5.5s ease-in-out infinite alternate;
}

.lantern-core {
  width: 11px;
  height: 11px;
  border-radius: 999px;
  background: radial-gradient(circle, #fff8d6 0%, #f5c36c 55%, rgba(244, 168, 72, 0.1) 100%);
  box-shadow:
    0 0 12px 3px rgba(255, 214, 128, 0.72),
    0 0 26px 8px rgba(244, 178, 86, 0.35);
  transition: transform 220ms ease;
}

.water-lantern:hover .lantern-core {
  transform: scale(1.38);
}

@keyframes lantern-bob {
  from { transform: translate(-50%, -50%) translateY(0px); }
  to { transform: translate(-50%, -50%) translateY(-4px); }
}

.lantern-whisper {
  position: absolute;
  transform: translate(-50%, -100%);
  max-width: 17.5rem;
  padding: 0.55rem 0.85rem;
  border-radius: 6px;
  background: rgba(20, 29, 22, 0.86);
  border: 1px solid rgba(246, 226, 176, 0.35);
  color: #f6efe2;
  backdrop-filter: blur(8px);
  pointer-events: none;
  box-shadow: 0 10px 28px rgba(10, 16, 12, 0.35);
}

.lantern-whisper-text {
  margin: 0;
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-size: 0.92rem;
  line-height: 1.45;
}

.lantern-whisper-author {
  display: block;
  margin-top: 0.25rem;
  font-family: var(--font-mono, monospace);
  font-size: 0.68rem;
  letter-spacing: 0.08em;
  color: #e7c98f;
  text-align: right;
}

.lantern-composer {
  position: absolute;
  left: 50%;
  bottom: clamp(4.6rem, 9vh, 5.75rem);
  transform: translateX(-50%);
  width: min(28rem, 90vw);
  padding: 0.7rem 0.9rem;
  border-radius: 8px;
  background: rgba(24, 34, 24, 0.9);
  border: 1px solid rgba(244, 220, 172, 0.42);
  color: #f6efe2;
  backdrop-filter: blur(12px);
  pointer-events: auto;
  box-shadow: 0 18px 42px rgba(8, 14, 10, 0.45);
}

.lantern-composer-label {
  display: block;
  margin-bottom: 0.4rem;
  font-family: var(--font-mono, monospace);
  font-size: 0.7rem;
  letter-spacing: 0.12em;
  color: #e8cfa0;
}

.lantern-composer-row {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.lantern-composer-input {
  flex: 1;
  min-width: 0;
  border: 1px solid rgba(244, 239, 230, 0.25);
  background: rgba(255, 255, 255, 0.08);
  color: #faf6ee;
  border-radius: 4px;
  padding: 0.42rem 0.65rem;
  font-size: 0.85rem;
  outline: none;
}

.lantern-composer-input:focus {
  border-color: #f2ca7e;
}

.lantern-composer-submit {
  border: 1px solid #f2ca7e;
  background: #f2ca7e;
  color: #182318;
  border-radius: 4px;
  padding: 0.42rem 0.75rem;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.lantern-composer-cancel {
  border: 1px solid rgba(244, 239, 230, 0.3);
  background: transparent;
  color: #f4efe6;
  border-radius: 4px;
  width: 2rem;
  height: 2rem;
  cursor: pointer;
}

.lantern-fade-enter-active,
.lantern-fade-leave-active {
  transition: opacity 220ms ease, transform 220ms ease;
}

.lantern-fade-enter-from,
.lantern-fade-leave-to {
  opacity: 0;
  transform: translate(-50%, 6px);
}
</style>
