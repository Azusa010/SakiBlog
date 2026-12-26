<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { animationScheduler, type AnimationTaskHandle } from '@/lib/animationScheduler'

const props = defineProps<{
  progress: number
  pointerX: number
  pointerY: number
  reducedMotion: boolean
  screenshotMode: boolean
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
let growthTask: AnimationTaskHandle | null = null
let width = 0
let height = 0
let dpr = 1
const startTime = performance.now()

const PETAL_SPRITE_DIM = 64
const PETAL_BASE_SIZE = 24
const petalSprites = new Map<string, HTMLCanvasElement>()

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const smoothstep = (t: number) => {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

interface HerbariumTendrilSpec {
  id: string
  // Scroll window during which this scene's botanical etching grows in & rests
  minP: number
  peakStart: number
  fadeStart: number
  maxP: number
  darkBg: boolean
  p0: [number, number]
  c1: [number, number]
  c2: [number, number]
  p1: [number, number]
  swayPhase: number
  leaves: Array<{ t: number; side: 1 | -1; len: number; angle: number }>
  buds: Array<{ t: number; radius: number }>
  curlAtEnd?: number
}

// Strictly confined to outer desktop gutters (x <= 0.16 or x >= 0.84) on each scene's floral side.
// Hidden on transitions and narrow viewports so typography and architectural wipes remain clear.
const TENDRILS: HerbariumTendrilSpec[] = [
  // Scene 1: Wrought-iron gate outer corners (0.00..0.155)
  {
    id: 's1-l',
    minP: -0.05,
    peakStart: 0.04,
    fadeStart: 0.12,
    maxP: 0.16,
    darkBg: false,
    p0: [0.02, 1.02],
    c1: [0.06, 0.82],
    c2: [0.11, 0.68],
    p1: [0.14, 0.56],
    swayPhase: 0.4,
    leaves: [
      { t: 0.34, side: 1, len: 18, angle: -0.45 },
      { t: 0.58, side: -1, len: 16, angle: 0.48 },
      { t: 0.80, side: 1, len: 14, angle: -0.38 },
    ],
    buds: [
      { t: 0.68, radius: 5.5 },
      { t: 0.99, radius: 7 },
    ],
    curlAtEnd: 1,
  },
  {
    id: 's1-r',
    minP: -0.05,
    peakStart: 0.04,
    fadeStart: 0.12,
    maxP: 0.16,
    darkBg: false,
    p0: [0.98, 1.02],
    c1: [0.93, 0.80],
    c2: [0.89, 0.68],
    p1: [0.86, 0.55],
    swayPhase: 2.1,
    leaves: [
      { t: 0.36, side: -1, len: 18, angle: 0.44 },
      { t: 0.62, side: 1, len: 15, angle: -0.46 },
    ],
    buds: [
      { t: 0.72, radius: 5 },
      { t: 0.99, radius: 6.8 },
    ],
    curlAtEnd: -1,
  },
  // Scene 2: Right climbing roses border (0.225..0.375)
  {
    id: 's2-r',
    minP: 0.225,
    peakStart: 0.27,
    fadeStart: 0.34,
    maxP: 0.378,
    darkBg: false,
    p0: [0.99, 0.94],
    c1: [0.91, 0.78],
    c2: [0.87, 0.62],
    p1: [0.85, 0.46],
    swayPhase: 1.5,
    leaves: [
      { t: 0.32, side: -1, len: 17, angle: 0.42 },
      { t: 0.55, side: 1, len: 15, angle: -0.5 },
      { t: 0.78, side: -1, len: 14, angle: 0.35 },
    ],
    buds: [
      { t: 0.64, radius: 5.5 },
      { t: 0.99, radius: 7.2 },
    ],
    curlAtEnd: -1,
  },
  // Scene 3: Left studio floral frame (0.445..0.595)
  {
    id: 's3-l-top',
    minP: 0.445,
    peakStart: 0.49,
    fadeStart: 0.56,
    maxP: 0.595,
    darkBg: true,
    p0: [0.08, -0.02],
    c1: [0.11, 0.14],
    c2: [0.13, 0.26],
    p1: [0.15, 0.37],
    swayPhase: 3.1,
    leaves: [
      { t: 0.40, side: 1, len: 16, angle: -0.42 },
      { t: 0.72, side: -1, len: 15, angle: 0.46 },
    ],
    buds: [{ t: 0.99, radius: 6.2 }],
    curlAtEnd: 1,
  },
  {
    id: 's3-l-bot',
    minP: 0.445,
    peakStart: 0.49,
    fadeStart: 0.56,
    maxP: 0.595,
    darkBg: true,
    p0: [0.02, 1.02],
    c1: [0.07, 0.88],
    c2: [0.12, 0.76],
    p1: [0.16, 0.64],
    swayPhase: 4.2,
    leaves: [
      { t: 0.35, side: 1, len: 17, angle: -0.4 },
      { t: 0.65, side: -1, len: 15, angle: 0.45 },
    ],
    buds: [
      { t: 0.58, radius: 5.4 },
      { t: 0.99, radius: 6.5 },
    ],
  },
  // Scene 4: Right wisteria & hydrangea border (0.665..0.815)
  {
    id: 's4-wisteria-r',
    minP: 0.665,
    peakStart: 0.71,
    fadeStart: 0.78,
    maxP: 0.815,
    darkBg: false,
    p0: [0.90, -0.02],
    c1: [0.87, 0.14],
    c2: [0.85, 0.28],
    p1: [0.84, 0.40],
    swayPhase: 5.0,
    leaves: [
      { t: 0.36, side: -1, len: 15, angle: 0.4 },
      { t: 0.68, side: 1, len: 14, angle: -0.45 },
    ],
    buds: [
      { t: 0.75, radius: 4.6 },
      { t: 0.99, radius: 5.8 },
    ],
    curlAtEnd: -1,
  },
  {
    id: 's4-urn-r',
    minP: 0.665,
    peakStart: 0.71,
    fadeStart: 0.78,
    maxP: 0.815,
    darkBg: false,
    p0: [0.98, 1.02],
    c1: [0.92, 0.88],
    c2: [0.88, 0.76],
    p1: [0.85, 0.66],
    swayPhase: 0.9,
    leaves: [
      { t: 0.42, side: -1, len: 16, angle: 0.44 },
      { t: 0.72, side: 1, len: 14, angle: -0.42 },
    ],
    buds: [{ t: 0.99, radius: 6.4 }],
  },
  // Scene 5: Twin outer wrought-iron pillar accents (0.885..1.00)
  {
    id: 's5-l',
    minP: 0.885,
    peakStart: 0.93,
    fadeStart: 1.05,
    maxP: 1.08,
    darkBg: true,
    p0: [0.04, 1.02],
    c1: [0.09, 0.80],
    c2: [0.13, 0.62],
    p1: [0.15, 0.46],
    swayPhase: 2.7,
    leaves: [
      { t: 0.35, side: 1, len: 17, angle: -0.45 },
      { t: 0.66, side: -1, len: 15, angle: 0.45 },
    ],
    buds: [
      { t: 0.64, radius: 5.5 },
      { t: 0.99, radius: 7 },
    ],
    curlAtEnd: 1,
  },
  {
    id: 's5-r',
    minP: 0.885,
    peakStart: 0.93,
    fadeStart: 1.05,
    maxP: 1.08,
    darkBg: true,
    p0: [0.96, 1.02],
    c1: [0.91, 0.80],
    c2: [0.87, 0.62],
    p1: [0.85, 0.46],
    swayPhase: 3.9,
    leaves: [
      { t: 0.35, side: -1, len: 17, angle: 0.45 },
      { t: 0.66, side: 1, len: 15, angle: -0.45 },
    ],
    buds: [
      { t: 0.64, radius: 5.5 },
      { t: 0.99, radius: 7 },
    ],
    curlAtEnd: -1,
  },
]

interface DriftingPetal {
  x0: number
  y0: number
  size: number
  speedX: number
  speedY: number
  scrollDriftY: number
  phase: number
  hueIdx: number
  opacity: number
}

interface PollenMote {
  x0: number
  y0: number
  r: number
  speedY: number
  phase: number
  opacity: number
}

function createPetals(): DriftingPetal[] {
  const arr: DriftingPetal[] = []
  for (let i = 0; i < 22; i++) {
    const s1 = Math.sin(i * 12.9898) * 43758.5453
    const s2 = Math.sin(i * 78.233) * 19341.123
    const s3 = Math.sin(i * 41.17) * 8913.456
    const f1 = s1 - Math.floor(s1)
    const f2 = s2 - Math.floor(s2)
    const f3 = s3 - Math.floor(s3)
    arr.push({
      x0: f1,
      y0: f2,
      size: 4.5 + f3 * 4.5,
      speedX: (f2 - 0.5) * 0.015,
      speedY: 0.011 + f1 * 0.012,
      scrollDriftY: 0.75 + f3 * 1.15,
      phase: f1 * Math.PI * 2,
      hueIdx: i % 5,
      opacity: 0.46 + f2 * 0.28,
    })
  }
  return arr
}

function createPollenMotes(): PollenMote[] {
  const arr: PollenMote[] = []
  for (let i = 0; i < 24; i++) {
    const s1 = Math.sin((i + 17) * 19.31) * 31991.7
    const s2 = Math.sin((i + 31) * 53.17) * 24113.3
    const f1 = s1 - Math.floor(s1)
    const f2 = s2 - Math.floor(s2)
    arr.push({
      x0: f1,
      y0: f2,
      r: 1.1 + ((i * 7) % 10) * 0.16,
      speedY: 0.006 + f1 * 0.008,
      phase: f2 * Math.PI * 2,
      opacity: 0.25 + f1 * 0.35,
    })
  }
  return arr
}

const PETALS = createPetals()
const POLLEN_MOTES = createPollenMotes()

const SCENE_PETAL_PALETTES: ReadonlyArray<ReadonlyArray<[string, string]>> = [
  [
    ['#f7b2bf', '#cf4f6d'],
    ['#ffd4bc', '#df7650'],
    ['#f48aa4', '#b83558'],
    ['#fce4c8', '#de9b61'],
    ['#d7b9eb', '#8856b5'],
  ],
  [
    ['#f8b3c3', '#d95778'],
    ['#ffd0b2', '#e47a4d'],
    ['#ffe79c', '#d89b2b'],
    ['#f28da7', '#b93f60'],
    ['#fde1dc', '#d47c83'],
  ],
  [
    ['#f26f72', '#a81e2c'],
    ['#f7a387', '#cb553c'],
    ['#ffd96f', '#d48d1d'],
    ['#e68fa3', '#a33554'],
    ['#f6c9a5', '#c86f44'],
  ],
  [
    ['#d7b8f0', '#7e4ea8'],
    ['#fbe0e7', '#d8829a'],
    ['#f7b8cc', '#c84f79'],
    ['#c4aee8', '#684ea4'],
    ['#ffe3b8', '#d7964e'],
  ],
  [
    ['#f77685', '#a61c34'],
    ['#ffd479', '#d27c1b'],
    ['#e4a6d8', '#8f3f89'],
    ['#c8b5ef', '#6947a2'],
    ['#ffbfa5', '#d95c4a'],
  ],
]

function evalCubic(
  p0: [number, number],
  c1: [number, number],
  c2: [number, number],
  p1: [number, number],
  t: number,
): [number, number] {
  const mt = 1 - t
  const x =
    mt * mt * mt * p0[0] +
    3 * mt * mt * t * c1[0] +
    3 * mt * t * t * c2[0] +
    t * t * t * p1[0]
  const y =
    mt * mt * mt * p0[1] +
    3 * mt * mt * t * c1[1] +
    3 * mt * t * t * c2[1] +
    t * t * t * p1[1]
  return [x, y]
}

function evalCubicTangent(
  p0: [number, number],
  c1: [number, number],
  c2: [number, number],
  p1: [number, number],
  t: number,
): [number, number] {
  const mt = 1 - t
  const dx =
    3 * mt * mt * (c1[0] - p0[0]) +
    6 * mt * t * (c2[0] - c1[0]) +
    3 * t * t * (p1[0] - c2[0])
  const dy =
    3 * mt * mt * (c1[1] - p0[1]) +
    6 * mt * t * (c2[1] - c1[1]) +
    3 * t * t * (p1[1] - c2[1])
  return [dx, dy]
}

function drawHerbariumLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  bloom: number,
  strokeColor: string,
  fillColor: string,
) {
  const s = smoothstep(bloom)
  if (s <= 0.04) return
  const L = length * s
  const W = L * 0.36
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(L * 0.28, -W, L * 0.72, -W * 0.85, L, 0)
  ctx.bezierCurveTo(L * 0.72, W * 0.85, L * 0.28, W, 0, 0)
  ctx.closePath()
  ctx.fillStyle = fillColor
  ctx.fill()
  ctx.lineWidth = 0.9
  ctx.strokeStyle = strokeColor
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(L * 0.84, 0)
  ctx.lineWidth = 0.7
  ctx.stroke()
  ctx.restore()
}

function drawHerbariumBud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  radius: number,
  bloom: number,
  strokeColor: string,
  accentFill: string,
) {
  const s = smoothstep(bloom)
  if (s <= 0.05) return
  const r = radius * (0.45 + 0.55 * s)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)

  // Three delicate botanical line-art overlapping petals forming an upright bud / half-open blossom
  for (let i = -1; i <= 1; i++) {
    ctx.save()
    ctx.rotate(i * (0.24 + s * 0.22))
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(r * 0.7, -r * 0.55, r * 1.45, -r * 0.3, r * 1.55, 0)
    ctx.bezierCurveTo(r * 1.45, r * 0.3, r * 0.7, r * 0.55, 0, 0)
    ctx.fillStyle = accentFill
    ctx.fill()
    ctx.lineWidth = 0.95
    ctx.strokeStyle = strokeColor
    ctx.stroke()
    ctx.restore()
  }

  // Tiny stamen filament
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(r * 1.15, 0)
  ctx.lineWidth = 0.75
  ctx.strokeStyle = strokeColor
  ctx.stroke()
  ctx.restore()
}

function createPetalSprite(lightColor: string, shadowColor: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const offscreen = document.createElement('canvas')
  offscreen.width = PETAL_SPRITE_DIM
  offscreen.height = PETAL_SPRITE_DIM
  const sctx = offscreen.getContext('2d')
  if (!sctx) return null

  const size = PETAL_BASE_SIZE
  const half = PETAL_SPRITE_DIM / 2
  sctx.translate(half, half)

  // Notched organic rose/peony petal silhouette with radial gradient highlight
  sctx.beginPath()
  sctx.moveTo(0, -size)
  sctx.bezierCurveTo(size * 0.92, -size * 0.7, size * 0.85, size * 0.72, 0, size)
  sctx.bezierCurveTo(-size * 0.85, size * 0.72, -size * 0.92, -size * 0.7, 0, -size)
  sctx.closePath()

  const grad = sctx.createRadialGradient(-size * 0.22, -size * 0.35, size * 0.1, 0, 0, size * 1.05)
  grad.addColorStop(0, lightColor)
  grad.addColorStop(1, shadowColor)
  sctx.fillStyle = grad
  sctx.fill()
  return offscreen
}

function initPetalSprites() {
  for (const scenePalette of SCENE_PETAL_PALETTES) {
    for (const [lightColor, shadowColor] of scenePalette) {
      const key = `${lightColor}|${shadowColor}`
      if (petalSprites.has(key)) continue
      const sprite = createPetalSprite(lightColor, shadowColor)
      if (sprite) petalSprites.set(key, sprite)
    }
  }
}

function drawDepthPetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  tilt: number,
  lightColor: string,
  shadowColor: string,
  opacity: number,
) {
  const sprite = petalSprites.get(`${lightColor}|${shadowColor}`)
  if (!sprite) return

  ctx.save()
  ctx.globalAlpha = opacity
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(1, Math.max(0.28, Math.abs(tilt)))

  const halfDraw = (size / PETAL_BASE_SIZE) * (PETAL_SPRITE_DIM / 2)
  ctx.drawImage(sprite, -halfDraw, -halfDraw, halfDraw * 2, halfDraw * 2)
  ctx.restore()
}

function drawFrame(now: number) {
  const canvas = canvasRef.value
  if (!canvas || width <= 0 || height <= 0) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)

  const p = clamp(props.progress, 0, 1)
  const staticMode = props.reducedMotion || props.screenshotMode
  const tSec = staticMode ? 0 : (now - startTime) * 0.001
  const breezeX = staticMode ? 0 : props.pointerX * 9
  const breezeY = staticMode ? 0 : props.pointerY * 5
  const isDesktop = width >= 768

  // 1. Subtle Herbarium Line-Art Tendrils on desktop outer gutters only (zero transition overlap)
  if (isDesktop) {
    for (const spec of TENDRILS) {
      if (p < spec.minP || p > spec.maxP) continue

      const fadeIn = smoothstep((p - spec.minP) / Math.max(0.01, spec.peakStart - spec.minP))
      const fadeOut =
        p > spec.fadeStart
          ? 1 - smoothstep((p - spec.fadeStart) / Math.max(0.01, spec.maxP - spec.fadeStart))
          : 1
      const visibility = props.reducedMotion ? fadeOut : fadeIn * fadeOut
      const growth = props.reducedMotion ? 1 : clamp(0.28 + fadeIn * 0.72, 0.25, 1)
      if (visibility <= 0.02) continue

      const sway = staticMode
        ? 0
        : Math.sin(tSec * 1.05 + spec.swayPhase) * 3.5 + breezeX * 0.45

      const p0: [number, number] = [spec.p0[0] * width, spec.p0[1] * height]
      const c1: [number, number] = [spec.c1[0] * width + sway * 0.35, spec.c1[1] * height]
      const c2: [number, number] = [
        spec.c2[0] * width + sway * 0.7,
        spec.c2[1] * height + breezeY * 0.35,
      ]
      const p1: [number, number] = [spec.p1[0] * width + sway, spec.p1[1] * height + breezeY * 0.55]

      const strokeMain = spec.darkBg ? 'rgba(232, 224, 200, 0.92)' : 'rgba(46, 68, 44, 0.88)'
      const fillSub = spec.darkBg ? 'rgba(220, 210, 180, 0.14)' : 'rgba(66, 94, 58, 0.11)'
      const fillBud = spec.darkBg ? 'rgba(242, 198, 178, 0.24)' : 'rgba(196, 98, 108, 0.18)'

      ctx.save()
      ctx.globalAlpha = visibility * 0.34

      ctx.beginPath()
      const steps = 24
      for (let i = 0; i <= steps; i++) {
        const u = (i / steps) * growth
        const [sx, sy] = evalCubic(p0, c1, c2, p1, u)
        if (i === 0) ctx.moveTo(sx, sy)
        else ctx.lineTo(sx, sy)
      }
      ctx.strokeStyle = strokeMain
      ctx.lineWidth = 1.25
      ctx.lineCap = 'round'
      ctx.stroke()

      // Calligraphic end spiral curl
      if (spec.curlAtEnd && growth > 0.78) {
        const [ex, ey] = evalCubic(p0, c1, c2, p1, growth)
        const [tx, ty] = evalCubicTangent(p0, c1, c2, p1, growth)
        const ang = Math.atan2(ty, tx)
        ctx.beginPath()
        for (let k = 0; k <= 14; k++) {
          const theta = ang + spec.curlAtEnd * (k / 14) * Math.PI * 1.45
          const rr = (1 - k / 17) * 9 * (growth - 0.75) * 4
          const cx = ex + Math.cos(theta) * rr * 0.45
          const cy = ey + Math.sin(theta) * rr * 0.45
          if (k === 0) ctx.moveTo(ex, ey)
          else ctx.lineTo(cx, cy)
        }
        ctx.lineWidth = 0.85
        ctx.stroke()
      }

      for (const leaf of spec.leaves) {
        if (growth < leaf.t) continue
        const [lx, ly] = evalCubic(p0, c1, c2, p1, leaf.t)
        const [dx, dy] = evalCubicTangent(p0, c1, c2, p1, leaf.t)
        const baseAng = Math.atan2(dy, dx)
        const localBloom = (growth - leaf.t) / Math.max(0.08, 1 - leaf.t)
        drawHerbariumLeaf(
          ctx,
          lx,
          ly,
          baseAng + leaf.side * (Math.PI * 0.34) + leaf.angle,
          leaf.len,
          localBloom,
          strokeMain,
          fillSub,
        )
      }

      for (const bud of spec.buds) {
        if (growth < bud.t * 0.9) continue
        const u = Math.min(growth, bud.t)
        const [bx, by] = evalCubic(p0, c1, c2, p1, u)
        const [dx, dy] = evalCubicTangent(p0, c1, c2, p1, u)
        const baseAng = Math.atan2(dy, dx)
        const localBloom = (growth - bud.t * 0.85) / 0.18
        drawHerbariumBud(ctx, bx, by, baseAng, bud.radius, localBloom, strokeMain, fillBud)
      }

      ctx.restore()
    }
  }

  // 2. Depth-shaded drifting floral petals & sunlit pollen motes across scroll & breeze
  const sceneIdx = clamp(Math.floor(p * 4.99), 0, SCENE_PETAL_PALETTES.length - 1)
  const palette = SCENE_PETAL_PALETTES[sceneIdx] ?? SCENE_PETAL_PALETTES[0]!

  for (const mote of POLLEN_MOTES) {
    const mx =
      ((mote.x0 + Math.sin(tSec * 0.45 + mote.phase) * 0.012 + (breezeX / width) * 0.4 + 1) % 1) *
      width
    const my =
      ((mote.y0 - tSec * mote.speedY - p * 0.6 + (breezeY / height) * 0.25 + 3) % 1) * height
    ctx.save()
    ctx.globalAlpha = props.reducedMotion ? mote.opacity * 0.55 : mote.opacity
    ctx.fillStyle = sceneIdx === 4 ? '#ffe2a6' : '#fff0c7'
    ctx.beginPath()
    ctx.arc(mx, my, mote.r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  for (const pt of PETALS) {
    const scrollOffset = p * pt.scrollDriftY
    const rawX = pt.x0 + tSec * pt.speedX + Math.sin(tSec * 0.85 + pt.phase) * 0.026
    const rawY = pt.y0 + tSec * pt.speedY + scrollOffset
    const x = (((rawX % 1) + 1) % 1) * width + breezeX * (0.45 + (pt.size / 9) * 0.65)
    const y = (((rawY % 1) + 1) % 1) * height + breezeY * 0.45
    const rot = pt.phase + tSec * 0.9 + p * 5.2
    const tilt = Math.cos(tSec * 1.45 + pt.phase)
    const pair = palette[pt.hueIdx % palette.length]!

    drawDepthPetal(ctx, x, y, pt.size, rot, tilt, pair[0], pair[1], pt.opacity)
  }
}

function tick(now: number) {
  if (props.reducedMotion || props.screenshotMode) {
    drawFrame(now)
    return false
  }
  drawFrame(now)
  return true
}

function startOrRedraw() {
  drawFrame(performance.now())
  if (!props.reducedMotion && !props.screenshotMode) {
    growthTask?.start()
  } else {
    growthTask?.pause()
  }
}

function handleResize() {
  const canvas = canvasRef.value
  if (!canvas) return
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  width = canvas.clientWidth || window.innerWidth
  height = canvas.clientHeight || window.innerHeight
  canvas.width = Math.max(1, Math.round(width * dpr))
  canvas.height = Math.max(1, Math.round(height * dpr))
  drawFrame(performance.now())
}

watch(
  () => [props.progress, props.pointerX, props.pointerY, props.reducedMotion, props.screenshotMode],
  () => {
    if (props.reducedMotion || props.screenshotMode) {
      drawFrame(performance.now())
    }
  },
)

watch(
  () => [props.reducedMotion, props.screenshotMode],
  () => {
    startOrRedraw()
  },
)

onMounted(() => {
  initPetalSprites()
  growthTask = animationScheduler.register(tick, { immediate: false })
  handleResize()
  window.addEventListener('resize', handleResize, { passive: true })
  startOrRedraw()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  growthTask?.dispose()
  growthTask = null
  petalSprites.clear()
})
</script>

<template>
  <canvas ref="canvasRef" class="botanical-growth-canvas" aria-hidden="true" />
</template>

<style scoped>
.botanical-growth-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 22;
  pointer-events: none;
}
</style>
