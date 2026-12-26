<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { fetchPosts, type PostSummary } from '@/api/posts'
import { CATEGORY_LABELS, PROJECTS_DATA } from '@/data/projects'
import BotanicalGrowthCanvas from '@/components/BotanicalGrowthCanvas.vue'
import GardenPhysicsCanvas from '@/components/GardenPhysicsCanvas.vue'
import GardenWebGLStage from '@/components/GardenWebGLStage.vue'
import {
  FIRST_SCREEN_LAYERS,
  LAYERS,
  LAYER_GROUPS,
  SCENE_ACTIVATION_PROGRESS,
  WARM_ORDER,
  layerSizes,
  layerSrc,
  layerSrcset,
  type LayerName,
} from '@/lib/layers'
import { soundscape } from '@/lib/soundscape'
import { animationScheduler, type AnimationTaskHandle } from '@/lib/animationScheduler'
import { useBootStore } from '@/stores/boot'
import { useTerminalStore } from '@/stores/terminal'
import { useWorldStore } from '@/stores/world'

const boot = useBootStore()
const terminal = useTerminalStore()
const world = useWorldStore()
const router = useRouter()

const indexDialogRef = ref<HTMLDialogElement | null>(null)
const worksDialogRef = ref<HTMLDialogElement | null>(null)
const notesDialogRef = ref<HTMLDialogElement | null>(null)

const posts = ref<PostSummary[]>([])
const notesStatus = ref<'loading' | 'ready' | 'error'>('loading')
const featuredWorks = PROJECTS_DATA.slice(0, 4)
const activeSpecimenIndex = ref(0)
const specimenFlipping = ref(false)
const activeSpecimen = computed(() => featuredWorks[activeSpecimenIndex.value] ?? featuredWorks[0]!)
const focusPullBlur = ref(0)

// 视差图层名。真正的路径、srcset 与 sizes 都在 src/lib/layers.ts 里,与首屏预取共用。
const layers = LAYERS

// 首屏只让 s1 三层出 src;其余层等首屏解码完再逐张放行,
// 否则 19 张 4K 图会在首屏一起抢带宽,把 LCP 拖到几百毫秒之后。
const releasedLayers = ref<ReadonlySet<string>>(new Set(FIRST_SCREEN_LAYERS))

/**
 * 没放行的层连 srcset 也不能给:浏览器只要看到 srcset 就会去取图,
 * 光留 src 空着挡不住首屏之后那 16 张 4K 图。
 */
function layerAttrs(name: LayerName) {
  if (!releasedLayers.value.has(name)) return {}
  return { sizes: layerSizes(name), srcset: layerSrcset(name), src: layerSrc(name) }
}

// Verified opaque centerlines from `layer_pipeline.mjs inspect-alpha`
// t2-wipe-pillar solid X band (>85%): 39.32% .. 60.94% -> center 50.13%
// t3-wipe-ledge  solid Y band (>85%): 36.39% .. 73.66% -> center 55.03%
const T2_PILLAR_CENTER = 50.13
const T3_LEDGE_CENTER = 55.03

const CHAPTERS = [
  { id: 'cover', label: 'Garden Gate', p: 0.0 },
  { id: 'glasshouse', label: 'Glasshouse', p: 0.3 },
  { id: 'herbarium', label: 'Herbarium Studio', p: 0.52 },
  { id: 'courtyard', label: 'Water Courtyard', p: 0.74 },
  { id: 'terrace', label: 'Sunset Terrace', p: 0.95 },
] as const

const progress = ref(0)
const pointer = ref({ x: 0, y: 0 })
const loaderHidden = ref(false)
const isScreenshotMode = ref(false)
const isReducedMotion = ref(false)
const hasFixedP = ref(false)

const s1SceneRef = ref<HTMLImageElement | null>(null)
const s1MidRef = ref<HTMLImageElement | null>(null)
const s1NearRef = ref<HTMLImageElement | null>(null)
const stageRef = ref<HTMLElement | null>(null)

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const norm = (v: number, a: number, b: number) => clamp((v - a) / (b - a), 0, 1)
const smoothstep = (t: number) => {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

const p = computed(() => progress.value)
const px = computed(() => (isReducedMotion.value || isScreenshotMode.value ? 0 : pointer.value.x))
const py = computed(() => (isReducedMotion.value || isScreenshotMode.value ? 0 : pointer.value.y))

const showHeader = computed(() => p.value >= 0.03)
const headerTone = computed<'light' | 'dark'>(() => {
  // Light scenes & bright open sky at end of S1 zoom: dark ink from 0.175..0.415 and 0.635..0.825
  if ((p.value >= 0.175 && p.value < 0.415) || (p.value >= 0.635 && p.value < 0.825)) {
    return 'dark'
  }
  return 'light'
})

// ---- Scene 1: Opening Cover (0.00..0.16 rest, 0.16..0.22 zoom forward through archway) ----
const t1 = computed(() => norm(p.value, 0.16, 0.22))
const s1Active = computed(() => p.value < 0.22)
const s1Rest = computed(() => norm(p.value, 0.0, 0.16))

const s1SceneStyle = computed(() => {
  if (!s1Active.value) return { visibility: 'hidden' as const }
  const scale = 1.0 + s1Rest.value * 0.035 + smoothstep(t1.value) * 0.18
  const tx = -px.value * 0.45
  const ty = -py.value * 0.35 - s1Rest.value * 1.2
  return {
    visibility: 'visible' as const,
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)})`,
    willChange: 'transform',
  }
})

const coverTitleStyle = computed(() => {
  if (!s1Active.value) return { visibility: 'hidden' as const, opacity: 0 }
  const fade = 1 - smoothstep(norm(p.value, 0.04, 0.17))
  const ty = -s1Rest.value * 4.5 - t1.value * 8 - py.value * 0.8
  const tx = -px.value * 0.85
  const scale = 1 + t1.value * 0.08
  return {
    visibility: fade > 0.01 ? ('visible' as const) : ('hidden' as const),
    opacity: fade,
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)})`,
  }
})

const s1MidStyle = computed(() => {
  if (!s1Active.value || t1.value > 0.72) {
    return { visibility: 'hidden' as const, filter: 'none' }
  }
  const exit = smoothstep(norm(t1.value, 0.0, 0.7))
  // Grounded bottom-right balustrade: tuck outward (+x, +y), never pull cut edge inward
  const tx = clamp(s1Rest.value * 4 + exit * 24 + px.value * 1.1, 0, 32)
  const ty = clamp(s1Rest.value * 2 + exit * 22 + py.value * 0.9, 0, 30)
  const bloom = isReducedMotion.value ? 1 : smoothstep(norm(p.value, 0.0, 0.14))
  const scale = 0.86 + bloom * 0.18
  const rot = (1 - bloom) * 2.8
  const op = 1 - smoothstep(norm(t1.value, 0.45, 0.72))
  return {
    visibility: 'visible' as const,
    opacity: op,
    transformOrigin: 'bottom right',
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
    filter: 'none',
    willChange: 'transform, opacity',
  }
})

const s1NearStyle = computed(() => {
  if (!s1Active.value) return { visibility: 'hidden' as const, filter: 'none' }
  const zoom = smoothstep(t1.value)
  const scale = 1.0 + s1Rest.value * 0.04 + zoom * 1.4
  const tx = px.value * 1.9
  const ty = py.value * 1.35 - s1Rest.value * 1.5
  const blurPx = t1.value > 0.06 && !isReducedMotion.value ? (zoom * 8).toFixed(2) : '0'
  const op = 1 - smoothstep(norm(t1.value, 0.78, 1.0))
  return {
    visibility: 'visible' as const,
    opacity: op,
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)})`,
    filter: blurPx === '0' ? 'none' : `blur(${blurPx}px)`,
    willChange: 'transform, opacity',
  }
})

// ---- Scene 2: Inside the Glasshouse (0.22..0.38 rest, 0.38..0.44 pillar wipe out) ----
const t2 = computed(() => norm(p.value, 0.38, 0.44))
const s2Active = computed(() => p.value >= SCENE_ACTIVATION_PROGRESS.s2 && p.value < 0.44)
const s2Rest = computed(() => norm(p.value, 0.22, 0.38))

const s2StageOpacity = computed(() => {
  if (!s2Active.value) return 0
  if (p.value < 0.22) return smoothstep(norm(t1.value, 0.62, 0.96))
  return 1
})

const s2SceneStyle = computed(() => {
  if (!s2Active.value) return { visibility: 'hidden' as const }
  const enterZoom = p.value < 0.22 ? lerp(1.1, 1.0, smoothstep(norm(t1.value, 0.46, 1.0))) : 1.0
  const scale = enterZoom + s2Rest.value * 0.03
  const tx = -s2Rest.value * 1.4 - px.value * 0.45
  const ty = -py.value * 0.35
  return {
    visibility: 'visible' as const,
    opacity: s2StageOpacity.value,
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)})`,
    willChange: 'transform, opacity',
  }
})

const s2MidStyle = computed(() => {
  if (!s2Active.value || p.value < 0.19) return { visibility: 'hidden' as const }
  // Bottom-left potting bench anchored left, bottom (+4% base tuck clears S2 button on 1366x768)
  const enter = p.value < 0.22 ? 1 - smoothstep(norm(t1.value, 0.55, 1.0)) : 0
  const tx = clamp(-s2Rest.value * 2.5 - enter * 14 + px.value * 1.1, -24, 0)
  const ty = clamp(4 + s2Rest.value * 1.6 + enter * 14 + py.value * 0.8, 4, 24)
  const bloom = isReducedMotion.value ? 1 : smoothstep(norm(p.value, 0.21, 0.34))
  const scale = 0.85 + bloom * 0.19
  const rot = -(1 - bloom) * 2.8
  return {
    visibility: 'visible' as const,
    opacity: s2StageOpacity.value,
    transformOrigin: 'bottom left',
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
    willChange: 'transform',
  }
})

const s2NearStyle = computed(() => {
  if (!s2Active.value || p.value < 0.195 || t2.value > 0.38) {
    return { visibility: 'hidden' as const }
  }
  // Far-right climbing roses anchored right, bottom: scale >= 1.0 keeps outer edges flush
  const enter = p.value < 0.22 ? 1 - smoothstep(norm(t1.value, 0.6, 1.0)) : 0
  const tx = clamp(s2Rest.value * 4.5 + enter * 18 + px.value * 1.9, 0, 28)
  const ty = -s2Rest.value * 1.2 + py.value * 1.0
  const bloom = isReducedMotion.value ? 1 : smoothstep(norm(p.value, 0.22, 0.36))
  const scale = 1.0 + bloom * 0.08
  const rot = (1 - bloom) * 1.6
  return {
    visibility: 'visible' as const,
    opacity: s2StageOpacity.value,
    transformOrigin: 'right bottom',
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
    willChange: 'transform',
  }
})

const s2CopyStyle = computed(() => {
  if (!s2Active.value) return { visibility: 'hidden' as const, opacity: 0 }
  const fadeIn = smoothstep(norm(p.value, 0.2, 0.25))
  const fadeOut = 1 - smoothstep(norm(p.value, 0.36, 0.405))
  const op = fadeIn * fadeOut
  const ty = (1 - fadeIn) * 14 - smoothstep(norm(p.value, 0.36, 0.41)) * 12
  return {
    visibility: op > 0.01 ? ('visible' as const) : ('hidden' as const),
    opacity: op,
    transform: `translate3d(0, ${ty.toFixed(1)}px, 0)`,
  }
})

// ---- Transition 2 -> 3: Vertical Limestone & Iron Pier Wipe (0.38..0.44) ----
const t2PillarCenterPct = computed(() => T2_PILLAR_CENTER + (68 - 136 * t2.value))
const t2WipeStyle = computed(() => {
  if (p.value < 0.38 || p.value > 0.44) return { visibility: 'hidden' as const }
  const tx = 68 - 136 * t2.value
  return {
    visibility: 'visible' as const,
    transform: `translate3d(${tx.toFixed(3)}%, 0, 0)`,
    willChange: 'transform',
  }
})

// ---- Scene 3: Herbarium Studio (0.44..0.60 rest, 0.60..0.66 horizontal ledge tilt) ----
const t3 = computed(() => norm(p.value, 0.6, 0.66))
const s3Active = computed(() => p.value >= SCENE_ACTIVATION_PROGRESS.s3 && p.value < 0.66)
const s3Rest = computed(() => norm(p.value, 0.44, 0.6))

const s3ClipStyle = computed(() => {
  if (!s3Active.value) return { visibility: 'hidden' as const }
  if (p.value < 0.44) {
    const leftEdge = clamp(t2PillarCenterPct.value, 0, 100)
    return {
      visibility: 'visible' as const,
      clipPath: `inset(0 0 0 ${leftEdge.toFixed(3)}%)`,
    }
  }
  return {
    visibility: 'visible' as const,
    clipPath: 'none',
  }
})

const s3SceneStyle = computed(() => {
  if (!s3Active.value) return { visibility: 'hidden' as const }
  const scale = 1.0 + s3Rest.value * 0.03
  const tx = -s3Rest.value * 1.2 - px.value * 0.45
  const ty = -s3Rest.value * 0.8 - py.value * 0.35
  return {
    visibility: 'visible' as const,
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)})`,
    willChange: 'transform',
  }
})

const s3MidStyle = computed(() => {
  if (!s3Active.value || t3.value > 0.85) return { visibility: 'hidden' as const }
  // Grounded oak studio table anchored bottom-left
  const tx = clamp(-s3Rest.value * 2.5 + px.value * 1.0, -18, 0)
  const ty = clamp(s3Rest.value * 1.8 + py.value * 0.8, 0, 18)
  const bloom = isReducedMotion.value ? 1 : smoothstep(norm(p.value, 0.43, 0.56))
  const scale = 0.86 + bloom * 0.18
  const rot = -(1 - bloom) * 2.4
  return {
    visibility: 'visible' as const,
    transformOrigin: 'bottom left',
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
    willChange: 'transform',
  }
})

const s3NearStyle = computed(() => {
  // Activate after pillar passes top-left opening; cull once T3 ledge clears upper band
  if (!s3Active.value || (p.value < 0.44 && t2.value < 0.48) || t3.value > 0.56) {
    return { visibility: 'hidden' as const }
  }
  // Top-left hanging floral garland anchored to top-left corner
  const tx = -s3Rest.value * 2.2 + px.value * 1.8
  const ty = clamp(-s3Rest.value * 2.0 + py.value * 1.0, -14, 0)
  const bloom = isReducedMotion.value ? 1 : smoothstep(norm(p.value, 0.44, 0.57))
  const scale = 0.86 + bloom * 0.18
  const rot = (1 - bloom) * 2.6
  return {
    visibility: 'visible' as const,
    transformOrigin: 'top left',
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
    willChange: 'transform',
  }
})

const s3CopyStyle = computed(() => {
  if (!s3Active.value) return { visibility: 'hidden' as const, opacity: 0 }
  const fadeIn = smoothstep(norm(p.value, 0.415, 0.465))
  const fadeOut = 1 - smoothstep(norm(p.value, 0.585, 0.625))
  const op = fadeIn * fadeOut
  const ty = (1 - fadeIn) * 14 - smoothstep(norm(p.value, 0.585, 0.625)) * 12
  return {
    visibility: op > 0.01 ? ('visible' as const) : ('hidden' as const),
    opacity: op,
    transform: `translate3d(0, ${ty.toFixed(1)}px, 0)`,
  }
})

// ---- Transition 3 -> 4: Horizontal Limestone Parapet Tilt (0.60..0.66) ----
const t3LedgeCenterPct = computed(() => T3_LEDGE_CENTER + (68 - 136 * t3.value))
const t3WipeStyle = computed(() => {
  if (p.value < 0.6 || p.value > 0.66) return { visibility: 'hidden' as const }
  const ty = 68 - 136 * t3.value
  return {
    visibility: 'visible' as const,
    transform: `translate3d(0, ${ty.toFixed(3)}%, 0)`,
    willChange: 'transform',
  }
})

// ---- Scene 4: Moss & Water Courtyard (0.66..0.82 rest, 0.82..0.88 parting doors) ----
const t4 = computed(() => norm(p.value, 0.82, 0.88))
const s4Active = computed(() => p.value >= SCENE_ACTIVATION_PROGRESS.s4 && p.value < 0.85)
const s4Rest = computed(() => norm(p.value, 0.66, 0.82))

const s4ClipStyle = computed(() => {
  if (!s4Active.value) return { visibility: 'hidden' as const }
  if (p.value < 0.66) {
    const topEdge = clamp(t3LedgeCenterPct.value, 0, 100)
    return {
      visibility: 'visible' as const,
      clipPath: `inset(${topEdge.toFixed(3)}% 0 0 0)`,
    }
  }
  return {
    visibility: 'visible' as const,
    clipPath: 'none',
  }
})

const s4SceneStyle = computed(() => {
  if (!s4Active.value) return { visibility: 'hidden' as const }
  const scale = 1.0 + s4Rest.value * 0.03
  const tx = -s4Rest.value * 1.3 - px.value * 0.45
  const ty = -py.value * 0.35
  return {
    visibility: 'visible' as const,
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)})`,
    willChange: 'transform',
  }
})

const s4MidStyle = computed(() => {
  if (!s4Active.value) return { visibility: 'hidden' as const }
  // Grounded bottom-right stone floral urn (+1.5% base Y tuck keeps urn plinth flush off bottom edge)
  const tx = clamp(s4Rest.value * 2.4 + px.value * 1.1, 0, 18)
  const ty = clamp(1.5 + s4Rest.value * 1.8 + py.value * 0.8, 1.5, 18)
  const bloom = isReducedMotion.value ? 1 : smoothstep(norm(p.value, 0.65, 0.78))
  const scale = 0.85 + bloom * 0.19
  const rot = (1 - bloom) * 2.5
  return {
    visibility: 'visible' as const,
    transformOrigin: 'bottom right',
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
    willChange: 'transform',
  }
})

const s4NearStyle = computed(() => {
  if (!s4Active.value || (p.value < 0.66 && t3.value < 0.5)) {
    return { visibility: 'hidden' as const }
  }
  // Top-right cascading wisteria & roses anchored to top-right corner
  const tx = clamp(s4Rest.value * 3.2 + px.value * 1.8, 0, 20)
  const ty = clamp(-s4Rest.value * 1.8 + py.value * 1.1, -16, 0)
  const bloom = isReducedMotion.value ? 1 : smoothstep(norm(p.value, 0.66, 0.79))
  const scale = 0.85 + bloom * 0.19
  const rot = -(1 - bloom) * 2.6
  return {
    visibility: 'visible' as const,
    transformOrigin: 'top right',
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
    willChange: 'transform',
  }
})

const s4CopyStyle = computed(() => {
  if (!s4Active.value) return { visibility: 'hidden' as const, opacity: 0 }
  const fadeIn = smoothstep(norm(p.value, 0.635, 0.685))
  const fadeOut = 1 - smoothstep(norm(p.value, 0.8, 0.835))
  const op = fadeIn * fadeOut
  const ty = (1 - fadeIn) * 14 - smoothstep(norm(p.value, 0.8, 0.835)) * 12
  return {
    visibility: op > 0.01 ? ('visible' as const) : ('hidden' as const),
    opacity: op,
    transform: `translate3d(0, ${ty.toFixed(1)}px, 0)`,
  }
})

// ---- Transition 4 -> 5: Symmetrical Parting Wood Garden Shutters (0.82..0.88) ----
const t4DoorOffsetPct = computed(() => {
  const t = t4.value
  if (t <= 0 || t >= 1) return 54
  if (t < 0.46) {
    const c = smoothstep(t / 0.46)
    return lerp(54, -0.8, c)
  }
  if (t <= 0.54) {
    return -0.8
  }
  const o = smoothstep((t - 0.54) / 0.46)
  return lerp(-0.8, 54, o)
})

const t4LeftDoorStyle = computed(() => {
  if (p.value < 0.82 || p.value > 0.88) return { visibility: 'hidden' as const }
  const tx = -t4DoorOffsetPct.value
  return {
    visibility: 'visible' as const,
    transform: `translate3d(${tx.toFixed(3)}%, 0, 0)`,
    willChange: 'transform',
  }
})

const t4RightDoorStyle = computed(() => {
  if (p.value < 0.82 || p.value > 0.88) return { visibility: 'hidden' as const }
  const tx = t4DoorOffsetPct.value
  return {
    visibility: 'visible' as const,
    transform: `translate3d(${tx.toFixed(3)}%, 0, 0)`,
    willChange: 'transform',
  }
})

// ---- Scene 5: Finale Golden-Hour Terrace (0.85..1.00) ----
const s5Active = computed(() => p.value >= SCENE_ACTIVATION_PROGRESS.s5)
const s5Rest = computed(() => norm(p.value, 0.88, 1.0))

const s5SceneStyle = computed(() => {
  if (!s5Active.value) return { visibility: 'hidden' as const }
  const scale = 1.0 + s5Rest.value * 0.03
  const tx = -px.value * 0.45
  const ty = -s5Rest.value * 1.2 - py.value * 0.35
  return {
    visibility: 'visible' as const,
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)})`,
    willChange: 'transform',
  }
})

const s5MidStyle = computed(() => {
  if (!s5Active.value) return { visibility: 'hidden' as const }
  const ty = clamp(s5Rest.value * 1.6 + py.value * 0.8, 0, 14)
  const tx = -px.value * 0.9
  const bloom = isReducedMotion.value ? 1 : smoothstep(norm(p.value, 0.87, 0.98))
  // Full-width bottom wall: keep scale >= 1.0 so side edges stay flush
  const scale = 1.0 + bloom * 0.08
  return {
    visibility: 'visible' as const,
    transformOrigin: 'bottom center',
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)})`,
    willChange: 'transform',
  }
})

const s5NearStyle = computed(() => {
  if (!s5Active.value) return { visibility: 'hidden' as const }
  // Full-height symmetrical iron pillars: keep scale >= 1.0 so outer edges stay flush
  const scale = 1.0 + (isReducedMotion.value ? 0 : s5Rest.value * 0.07)
  const tx = px.value * 1.6
  const ty = py.value * 1.0
  return {
    visibility: 'visible' as const,
    transformOrigin: 'center center',
    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale.toFixed(4)})`,
    willChange: 'transform',
  }
})

const s5CopyStyle = computed(() => {
  if (!s5Active.value) return { visibility: 'hidden' as const, opacity: 0 }
  const fadeIn = smoothstep(norm(p.value, 0.865, 0.905))
  const ty = (1 - fadeIn) * 14
  return {
    visibility: fadeIn > 0.01 ? ('visible' as const) : ('hidden' as const),
    opacity: fadeIn,
    transform: `translate3d(0, ${ty.toFixed(1)}px, 0)`,
  }
})

// ---- Navigation & Dialog Actions ----
function scrollToP(targetP: number) {
  const clamped = clamp(targetP, 0, 1)
  if (hasFixedP.value) {
    progress.value = clamped
    return
  }
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
  window.scrollTo({
    top: Math.round(clamped * maxScroll),
    behavior: isReducedMotion.value ? 'auto' : 'smooth',
  })
}

function openDialog(dlg: HTMLDialogElement | null) {
  if (dlg && !dlg.open) {
    soundscape.playPageTurn()
    dlg.showModal()
  }
}

function closeDialog(dlg: HTMLDialogElement | null) {
  if (dlg?.open) dlg.close()
}

function onDialogBackdropClick(e: MouseEvent, dlg: HTMLDialogElement | null) {
  if (e.target === dlg) closeDialog(dlg)
}

function turnSpecimenPage(delta: number) {
  const len = featuredWorks.length
  if (len === 0) return
  specimenFlipping.value = true
  soundscape.playPageTurn()
  activeSpecimenIndex.value = (activeSpecimenIndex.value + delta + len) % len
  window.setTimeout(() => {
    specimenFlipping.value = false
  }, 240)
}

function toggleSoundscape() {
  const active = soundscape.toggle()
  world.setSoundscapeEnabled(active)
  if (active) {
    soundscape.updateParams({
      progress: p.value,
      wind: world.wind,
      isRaining: world.isRaining,
      isHome: true,
    })
    soundscape.playChime()
  }
}

function openAboutHotspot() {
  soundscape.playChime()
  void router.push('/about')
}

function openWorksHotspot() {
  soundscape.playChime()
  openDialog(worksDialogRef.value)
}

function openNotesHotspot() {
  soundscape.playChime()
  openNotesDialog()
}

const currentChapter = computed(() => {
  const val = p.value
  let matched: (typeof CHAPTERS)[number] = CHAPTERS[0]
  for (const ch of CHAPTERS) {
    if (val >= ch.p - 0.08) matched = ch
  }
  return matched
})

let lastShutterSoundAt = 0
watch(
  p,
  (nextP, prevP) => {
    const ch = currentChapter.value
    world.setChapter(ch.id, ch.label, nextP)
    // Play woody garden shutter slide when crossing Scene 4 -> Scene 5 parting doors
    if (
      typeof prevP === 'number' &&
      ((prevP < 0.835 && nextP >= 0.835) || (prevP > 0.855 && nextP <= 0.855))
    ) {
      const now = Date.now()
      if (now - lastShutterSoundAt > 900) {
        lastShutterSoundAt = now
        soundscape.playShutterSlide()
      }
    }
  },
  { immediate: true },
)

const s2HotspotVisible = computed(
  () => !isScreenshotMode.value && p.value >= 0.23 && p.value < 0.37,
)
const s3HotspotVisible = computed(
  () => !isScreenshotMode.value && p.value >= 0.45 && p.value < 0.59,
)
const s4HotspotVisible = computed(
  () => !isScreenshotMode.value && p.value >= 0.67 && p.value < 0.81,
)
const s5HotspotVisible = computed(() => !isScreenshotMode.value && p.value >= 0.89)

const notesLoaded = ref(false)

function openNotesDialog() {
  openDialog(notesDialogRef.value)
  if (notesLoaded.value) return
  notesLoaded.value = true
  notesStatus.value = 'loading'
  fetchPosts(1, 5)
    .then((res) => {
      posts.value = res.items
      notesStatus.value = 'ready'
    })
    .catch(() => {
      notesStatus.value = 'error'
    })
}

function openTerminalFromIndex() {
  closeDialog(indexDialogRef.value)
  terminal.open()
}

function openTerminalFromFinale() {
  terminal.open()
}

// ---- Scroll, Pointer & QA Readiness ----
const POINTER_EPSILON = 0.001
let pointerTask: AnimationTaskHandle | null = null
let targetPointer = { x: 0, y: 0 }
let cleanupListeners: (() => void) | null = null

let lastScrollY = 0
let lastScrollTime = 0

function updateFromScroll() {
  if (hasFixedP.value) return
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
  const y = window.scrollY
  progress.value = clamp(y / maxScroll, 0, 1)
  releasePassedGroups(progress.value)

  if (!isReducedMotion.value && !isScreenshotMode.value) {
    const now = performance.now()
    const dt = Math.max(16, now - lastScrollTime)
    const velocity = Math.abs(y - lastScrollY) / dt
    lastScrollY = y
    lastScrollTime = now
    const targetBlur = clamp(velocity * 0.75, 0, 2.2)
    if (targetBlur > focusPullBlur.value) {
      focusPullBlur.value = targetBlur
      pointerTask?.wake()
    }
    world.setScrollVelocity(clamp(velocity / 3.2, 0, 1))
  }
}

function waitForImageReady(img: HTMLImageElement | null): Promise<void> {
  if (!img) return Promise.resolve()
  // 还没放行的图层没有 src,不能挂 load 监听等一个永远不会来的事件
  if (!img.getAttribute('src') && !img.getAttribute('srcset')) return Promise.resolve()
  if (img.complete) return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      img.removeEventListener('load', done)
      img.removeEventListener('error', done)
      resolve()
    }
    img.addEventListener('load', done, { once: true })
    img.addEventListener('error', done, { once: true })
  })
}

function releaseLayers(names: readonly LayerName[]) {
  if (names.every((name) => releasedLayers.value.has(name))) return
  const next = new Set(releasedLayers.value)
  for (const name of names) next.add(name)
  releasedLayers.value = next
}

/** 滚动进度越过某章节就整组放行:后台预热跟不上时,至少用户要看的那一幕不是空白。 */
function releasePassedGroups(progress: number) {
  for (const group of LAYER_GROUPS) {
    if (progress >= group.releaseAt) releaseLayers(group.layers)
  }
}

/**
 * 首屏之后逐张放行,一次只让浏览器下一个场景的资源——19 张一起发会把带宽从首屏抢走。
 * 每张解码完再放下一张;滚得快时由 releasePassedGroups 兜底。
 */
let warmCancelled = false

async function warmOffscreenLayers() {
  for (const name of WARM_ORDER) {
    // 离开首页后不再继续拉图,省下的带宽留给目标页
    if (warmCancelled) return
    releaseLayers([name])
    await nextTick()
    const img = stageRef.value?.querySelector<HTMLImageElement>(`img[data-layer="${name}"]`)
    await waitForImageReady(img ?? null)
  }
}

async function markScreenshotReady() {
  const stage = stageRef.value
  if (stage) {
    const visibleImgs = Array.from(stage.querySelectorAll('img')).filter((img) => {
      const style = window.getComputedStyle(img)
      return style.visibility !== 'hidden' && style.display !== 'none'
    })
    await Promise.all(visibleImgs.map((img) => waitForImageReady(img)))
  }
  await document.fonts.ready.catch(() => {})
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )
  document.body.id = 'screenshot-ready'
}

onMounted(async () => {
  const params = new URLSearchParams(window.location.search)
  isScreenshotMode.value = params.has('screenshot')
  isReducedMotion.value =
    params.has('reducedMotion') ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)

  if (params.has('p')) {
    const parsed = Number(params.get('p'))
    if (Number.isFinite(parsed)) {
      hasFixedP.value = true
      progress.value = clamp(parsed, 0, 1)
    }
  }

  if (isScreenshotMode.value) {
    loaderHidden.value = true
  }

  // 带 ?p= 直达或恢复到中途的滚动位置时,当前所在场景就是"首屏",不能等到下一次滚动才放行
  if (!hasFixedP.value) updateFromScroll()
  releasePassedGroups(progress.value)

  // Listen to scroll and fine pointer parallax
  const onScroll = () => updateFromScroll()
  window.addEventListener('scroll', onScroll, { passive: true })

  const supportsFinePointer =
    typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches

  const tickPointer = () => {
    if (isReducedMotion.value || isScreenshotMode.value) return false

    const dx = targetPointer.x - pointer.value.x
    const dy = targetPointer.y - pointer.value.y
    let pointerSettled = false
    if (Math.abs(dx) <= POINTER_EPSILON && Math.abs(dy) <= POINTER_EPSILON) {
      if (pointer.value.x !== targetPointer.x || pointer.value.y !== targetPointer.y) {
        pointer.value = { x: targetPointer.x, y: targetPointer.y }
      }
      pointerSettled = true
    } else {
      pointer.value = {
        x: pointer.value.x + dx * 0.08,
        y: pointer.value.y + dy * 0.08,
      }
    }

    if (focusPullBlur.value > 0.02) {
      focusPullBlur.value *= 0.86
    } else if (focusPullBlur.value !== 0) {
      focusPullBlur.value = 0
      world.setScrollVelocity(0)
    }

    return !(pointerSettled && focusPullBlur.value === 0)
  }

  if (!isReducedMotion.value && !isScreenshotMode.value) {
    pointerTask = animationScheduler.register(tickPointer, { immediate: false })
    if (focusPullBlur.value > 0) {
      pointerTask.wake()
    }
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!supportsFinePointer || isReducedMotion.value || isScreenshotMode.value) return
    targetPointer = {
      x: clamp((e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2, -1, 1),
      y: clamp((e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2, -1, 1),
    }
    pointerTask?.wake()
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true })

  cleanupListeners = () => {
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('pointermove', onPointerMove)
    pointerTask?.dispose()
    pointerTask = null
  }

  // Beat-0 gate: wait strictly for Beat-0 images (with 4s safety cap)
  await Promise.race([
    Promise.all([
      waitForImageReady(s1SceneRef.value),
      waitForImageReady(s1MidRef.value),
      waitForImageReady(s1NearRef.value),
    ]),
    new Promise<void>((resolve) => window.setTimeout(resolve, 4000)),
  ])

  loaderHidden.value = true
  boot.markAssetsReady()
  boot.finish()

  if (isScreenshotMode.value) {
    // 截图要一次性放出所有图层:快照里任何一帧都不能是空白
    releaseLayers(WARM_ORDER)
    await nextTick()
    await markScreenshotReady()
  } else if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => void warmOffscreenLayers(), { timeout: 1200 })
  } else {
    window.setTimeout(() => void warmOffscreenLayers(), 350)
  }
})

onBeforeUnmount(() => {
  warmCancelled = true
  cleanupListeners?.()
  if (document.body.id === 'screenshot-ready') {
    document.body.removeAttribute('id')
  }
})
</script>

<template>
  <div id="home" class="garden-home" :class="{ 'is-screenshot': isScreenshotMode }">
    <!-- Boot loader gated on Beat 0 only; hidden immediately in ?screenshot=1 -->
    <div
      id="stage-loader"
      class="stage-loader"
      :class="{ 'is-hidden': loaderHidden }"
      :style="isScreenshotMode ? { display: 'none' } : undefined"
      aria-hidden="true"
    >
      <span class="loader-mark">SAKI GARDEN</span>
    </div>

    <!-- Scroll height spacer driving pure reversible p in [0..1] -->
    <div class="garden-scroll-track" aria-hidden="true"></div>

    <!-- Fixed 16:9 4K Multi-Plane Stage -->
    <div
      ref="stageRef"
      class="garden-stage"
      :style="
        focusPullBlur > 0.05 ? { '--focus-blur': `${focusPullBlur.toFixed(2)}px` } : undefined
      "
    >
      <div class="stage-canvas">
        <!-- SCENE 1: OPENING COVER -->
        <div class="scene-group scene-s1" :style="{ visibility: s1Active ? 'visible' : 'hidden' }">
          <img
            ref="s1SceneRef"
            v-bind="layerAttrs(layers.s1Scene)"
            :data-layer="layers.s1Scene"
            alt="Morning mist over a walled English garden and distant Victorian glasshouse"
            class="layer-plate z-scene"
            fetchpriority="high"
            :style="s1SceneStyle"
          />

          <!-- Z-sandwiched monumental cover title between z-scene and z-mid/z-near -->
          <div class="cover-title-layer" :style="coverTitleStyle">
            <h1 class="cover-title">SAKI</h1>
            <p class="cover-role">AI AGENT SYSTEMS · DEVELOPER TOOLING · FULLSTACK</p>
          </div>

          <img
            ref="s1MidRef"
            v-bind="layerAttrs(layers.s1Mid)"
            :data-layer="layers.s1Mid"
            alt=""
            aria-hidden="true"
            class="layer-plate z-mid"
            :style="s1MidStyle"
          />

          <img
            ref="s1NearRef"
            v-bind="layerAttrs(layers.s1Near)"
            :data-layer="layers.s1Near"
            alt=""
            aria-hidden="true"
            class="layer-plate z-near"
            :style="s1NearStyle"
          />
        </div>

        <!-- SCENE 2: INSIDE THE GLASSHOUSE -->
        <div class="scene-group scene-s2" :style="{ visibility: s2Active ? 'visible' : 'hidden' }">
          <img
            v-bind="layerAttrs(layers.s2Scene)"
            :data-layer="layers.s2Scene"
            alt="Sunlit Victorian glasshouse interior with iron plant tables and ferns"
            class="layer-plate z-scene"
            :style="s2SceneStyle"
          />
          <img
            v-bind="layerAttrs(layers.s2Mid)"
            :data-layer="layers.s2Mid"
            alt=""
            aria-hidden="true"
            class="layer-plate z-mid"
            :style="s2MidStyle"
          />
          <img
            v-bind="layerAttrs(layers.s2Near)"
            :data-layer="layers.s2Near"
            alt=""
            aria-hidden="true"
            class="layer-plate z-near"
            :style="s2NearStyle"
          />
        </div>

        <!-- SCENE 3: THE HERBARIUM STUDIO (clipped behind T2 pillar wipe) -->
        <div class="scene-group scene-s3" :style="s3ClipStyle">
          <img
            v-bind="layerAttrs(layers.s3Scene)"
            :data-layer="layers.s3Scene"
            alt="Stone-walled botanical studio with arched window onto a sunlit courtyard"
            class="layer-plate z-scene"
            :style="s3SceneStyle"
          />
          <img
            v-bind="layerAttrs(layers.s3Mid)"
            :data-layer="layers.s3Mid"
            alt=""
            aria-hidden="true"
            class="layer-plate z-mid"
            :style="s3MidStyle"
          />
          <img
            v-bind="layerAttrs(layers.s3Near)"
            :data-layer="layers.s3Near"
            alt=""
            aria-hidden="true"
            class="layer-plate z-near"
            :style="s3NearStyle"
          />
        </div>

        <!-- TRANSITION 2->3: SOLID LIMESTONE & CAST-IRON PIER -->
        <img
          v-bind="layerAttrs(layers.t2Pillar)"
          :data-layer="layers.t2Pillar"
          alt=""
          aria-hidden="true"
          class="layer-plate z-wipe"
          :style="t2WipeStyle"
        />

        <!-- SCENE 4: THE MOSS & WATER COURTYARD (clipped behind T3 horizontal ledge) -->
        <div class="scene-group scene-s4" :style="s4ClipStyle">
          <img
            v-bind="layerAttrs(layers.s4Scene)"
            :data-layer="layers.s4Scene"
            alt="Sunken limestone courtyard reflecting pool with stepping stones and ferns"
            class="layer-plate z-scene"
            :style="s4SceneStyle"
          />
          <img
            v-bind="layerAttrs(layers.s4Mid)"
            :data-layer="layers.s4Mid"
            alt=""
            aria-hidden="true"
            class="layer-plate z-mid"
            :style="s4MidStyle"
          />
          <img
            v-bind="layerAttrs(layers.s4Near)"
            :data-layer="layers.s4Near"
            alt=""
            aria-hidden="true"
            class="layer-plate z-near"
            :style="s4NearStyle"
          />
        </div>

        <!-- TRANSITION 3->4: HORIZONTAL MOSSY LIMESTONE PARAPET -->
        <img
          v-bind="layerAttrs(layers.t3Ledge)"
          :data-layer="layers.t3Ledge"
          alt=""
          aria-hidden="true"
          class="layer-plate z-wipe"
          :style="t3WipeStyle"
        />

        <!-- SCENE 5: FINALE GOLDEN-HOUR TERRACE -->
        <div class="scene-group scene-s5" :style="{ visibility: s5Active ? 'visible' : 'hidden' }">
          <img
            v-bind="layerAttrs(layers.s5Scene)"
            :data-layer="layers.s5Scene"
            alt="Terraced hillside botanical garden in amber twilight beneath deep forest canopy"
            class="layer-plate z-scene"
            :style="s5SceneStyle"
          />
          <img
            v-bind="layerAttrs(layers.s5Mid)"
            :data-layer="layers.s5Mid"
            alt=""
            aria-hidden="true"
            class="layer-plate z-mid"
            :style="s5MidStyle"
          />
          <img
            v-bind="layerAttrs(layers.s5Near)"
            :data-layer="layers.s5Near"
            alt=""
            aria-hidden="true"
            class="layer-plate z-near"
            :style="s5NearStyle"
          />
        </div>

        <!-- TRANSITION 4->5: SYMMETRICAL PARTING WOOD GARDEN SHUTTERS -->
        <img
          v-bind="layerAttrs(layers.t4Left)"
          :data-layer="layers.t4Left"
          alt=""
          aria-hidden="true"
          class="layer-plate z-wipe-doors"
          :style="t4LeftDoorStyle"
        />
        <img
          v-bind="layerAttrs(layers.t4Right)"
          :data-layer="layers.t4Right"
          alt=""
          aria-hidden="true"
          class="layer-plate z-wipe-doors"
          :style="t4RightDoorStyle"
        />
      </div>

      <!-- Native WebGL2 GLSL Optical Stage (Sobel X-Ray, Shift Lens, Pond Fluid Refraction & 1,200 GPU Particles) -->
      <GardenWebGLStage
        :progress="p"
        :pointer-x="px"
        :pointer-y="py"
        :reduced-motion="isReducedMotion"
        :screenshot-mode="isScreenshotMode"
      />

      <!-- Scroll-Driven Procedural Botanical Growth & Petal Drift -->
      <BotanicalGrowthCanvas
        :progress="p"
        :pointer-x="px"
        :pointer-y="py"
        :reduced-motion="isReducedMotion"
        :screenshot-mode="isScreenshotMode"
      />

      <!-- Living Optical & Fluid Layer: God Rays, Swirl Dust, Pond Ripples & Floating Lanterns -->
      <GardenPhysicsCanvas
        :progress="p"
        :pointer-x="px"
        :pointer-y="py"
        :reduced-motion="isReducedMotion"
        :screenshot-mode="isScreenshotMode"
      />

      <!-- Viewport-bounded Editorial UI Overlay -->
      <div class="stage-ui">
        <!-- Minimal bar-free corner header: hidden & inert at p = 0 -->
        <header
          class="corner-header"
          :class="{ 'is-visible': showHeader }"
          :data-tone="headerTone"
          :inert="!showHeader || undefined"
        >
          <button type="button" class="corner-brand" @click="scrollToP(0)">Saki</button>

          <div class="corner-actions">
            <button
              type="button"
              class="corner-btn corner-btn--sound"
              :class="{ 'is-active': world.soundscapeEnabled }"
              :aria-pressed="world.soundscapeEnabled"
              :title="world.soundscapeEnabled ? '关闭空间声场' : '开启 5 幕空间声场'"
              @click="toggleSoundscape"
            >
              <span class="sound-bars" aria-hidden="true"> <i /><i /><i /> </span>
              <span>{{ world.soundscapeEnabled ? '声景开' : '声景' }}</span>
            </button>
            <button type="button" class="corner-btn" @click="openDialog(indexDialogRef)">
              Index
            </button>
            <RouterLink to="/posts" class="corner-btn corner-btn--solid"> Notes </RouterLink>
          </div>
        </header>

        <!-- Diegetic Scene Hotspots embedded directly on architectural & studio objects -->
        <button
          v-if="s2HotspotVisible"
          type="button"
          class="diegetic-pin diegetic-pin--s2"
          aria-label="触摸温室工作台铜牌 · 前往关于"
          @click="openAboutHotspot"
        >
          <span class="pin-pulse" aria-hidden="true" />
          <span class="pin-tag">温室铭牌 · About</span>
        </button>

        <button
          v-if="s3HotspotVisible"
          type="button"
          class="diegetic-pin diegetic-pin--s3"
          aria-label="翻开橡木工作台上的压花标本簿"
          @click="openWorksHotspot"
        >
          <span class="pin-pulse" aria-hidden="true" />
          <span class="pin-tag">翻开桌上的标本簿 · Works</span>
        </button>

        <button
          v-if="s4HotspotVisible"
          type="button"
          class="diegetic-pin diegetic-pin--s4"
          aria-label="翻阅水庭院石台手记"
          @click="openNotesHotspot"
        >
          <span class="pin-pulse" aria-hidden="true" />
          <span class="pin-tag">石台手记 · Notes</span>
        </button>

        <button
          v-if="s5HotspotVisible"
          type="button"
          class="diegetic-pin diegetic-pin--s5"
          aria-label="轻叩黄昏露台对讲终端"
          @click="openTerminalFromFinale"
        >
          <span class="pin-pulse" aria-hidden="true" />
          <span class="pin-tag">花园控制台 · CLI &gt;_</span>
        </button>

        <!-- Scene 2 Copy Pocket (Left Frosted Glass & Limewash Wall) -->
        <section
          class="beat-copy beat-copy--s2"
          :style="s2CopyStyle"
          aria-label="Digital Conservatory"
        >
          <h2 class="beat-heading beat-heading--dark">Software grown like a walled garden</h2>
          <p class="beat-body beat-body--dark">
            Local-first AI Agent runtimes, Rust developer bridges, and Vue 3 + FastAPI full-stack
            tools built with clear contracts and real-world evaluation.
          </p>
          <div class="beat-actions">
            <RouterLink to="/about" class="action-btn action-btn--dark">
              Read the Archive
            </RouterLink>
          </div>
        </section>

        <!-- Scene 3 Copy Pocket (Right Deep Olive Plaster Wall) -->
        <section class="beat-copy beat-copy--s3" :style="s3CopyStyle" aria-label="Herbarium Studio">
          <h2 class="beat-heading beat-heading--light">Pressed specimens from the bench</h2>
          <p class="beat-body beat-body--light">
            From saki-bot's sandboxed local agent runtime and GeminiLink's Rust bridge to SakiFlow
            and SakiVault, every tool here is built for real daily workflows.
          </p>
          <div class="beat-actions">
            <button
              type="button"
              class="action-btn action-btn--light"
              @click="openDialog(worksDialogRef)"
            >
              Selected Works
            </button>
            <RouterLink to="/projects" class="action-btn action-btn--light-outline">
              All Projects
            </RouterLink>
          </div>
        </section>

        <!-- Scene 4 Copy Pocket (Left Sunlit Limestone Wall) -->
        <section
          class="beat-copy beat-copy--s4"
          :style="s4CopyStyle"
          aria-label="Moss and Water Courtyard"
        >
          <h2 class="beat-heading beat-heading--dark">Field notes written by hand</h2>
          <p class="beat-body beat-body--dark">
            Long-form essays on FastAPI services, SQL indexing, shader light, and the craft of
            shipping calm software without visual noise.
          </p>
          <div class="beat-actions">
            <button type="button" class="action-btn action-btn--dark" @click="openNotesDialog">
              Latest Notes
            </button>
            <RouterLink to="/posts" class="action-btn action-btn--dark-outline">
              Open Journal
            </RouterLink>
          </div>
        </section>

        <!-- Scene 5 Finale (Centered Dusk Canopy Pocket) -->
        <section
          class="beat-copy beat-copy--s5"
          :style="s5CopyStyle"
          aria-label="Garden Terrace Finale"
        >
          <h2 class="beat-heading beat-heading--light beat-heading--finale">
            Step through the terrace gate
          </h2>
          <p class="beat-body beat-body--light beat-body--finale">
            Browse the journal, inspect the full engineering portfolio, or summon the command line
            to explore every corner of the studio.
          </p>
          <div class="beat-actions beat-actions--center">
            <RouterLink to="/posts" class="action-btn action-btn--light"> Read Notes </RouterLink>
            <RouterLink to="/projects" class="action-btn action-btn--light-outline">
              Browse Works
            </RouterLink>
            <button
              type="button"
              class="action-btn action-btn--light-outline"
              @click="openTerminalFromFinale"
            >
              Terminal
            </button>
          </div>
        </section>

        <!-- Whisper-thin Botanical Scroll Stem Indicator (hidden on cover and mobile) -->
        <div
          class="garden-stem"
          :class="{ 'is-visible': showHeader }"
          :data-tone="headerTone"
          aria-hidden="true"
        >
          <div class="garden-stem-track">
            <div class="garden-stem-fill" :style="{ '--stem-progress': p }" aria-hidden="true" />
          </div>
          <span
            v-for="chapter in CHAPTERS"
            :key="chapter.id"
            class="garden-stem-dot"
            :class="{ 'is-bloomed': p >= chapter.p - 0.04 }"
            :style="{ top: `${(chapter.p * 100).toFixed(2)}%` }"
          />
        </div>
      </div>
    </div>

    <!-- Native <dialog> Sheets -->
    <dialog
      ref="indexDialogRef"
      class="garden-dialog"
      aria-labelledby="dlg-index-title"
      @click="onDialogBackdropClick($event, indexDialogRef)"
    >
      <div class="dialog-panel">
        <div class="dialog-head">
          <h3 id="dlg-index-title" class="dialog-title">Garden Index</h3>
          <button
            type="button"
            class="dialog-close"
            aria-label="Close Index"
            @click="closeDialog(indexDialogRef)"
          >
            Close
          </button>
        </div>

        <div class="dialog-section">
          <p class="dialog-label">Chapters</p>
          <div class="dialog-chips">
            <button
              v-for="ch in CHAPTERS"
              :key="ch.id"
              type="button"
              class="dialog-chip"
              @click="scrollToP(ch.p); closeDialog(indexDialogRef)"
            >
              {{ ch.label }}
            </button>
          </div>
        </div>

        <div class="dialog-section">
          <p class="dialog-label">Studio Routes</p>
          <nav class="dialog-links">
            <RouterLink to="/posts" class="dialog-row" @click="closeDialog(indexDialogRef)">
              <span>Journal &amp; Field Notes</span>
              <span>/posts</span>
            </RouterLink>
            <RouterLink to="/projects" class="dialog-row" @click="closeDialog(indexDialogRef)">
              <span>Selected Engineering Works</span>
              <span>/projects</span>
            </RouterLink>
            <RouterLink to="/about" class="dialog-row" @click="closeDialog(indexDialogRef)">
              <span>About Saki</span>
              <span>/about</span>
            </RouterLink>
            <button type="button" class="dialog-row" @click="openTerminalFromIndex">
              <span>Zen Command Line (Ctrl+K)</span>
              <span>cli</span>
            </button>
          </nav>
        </div>
      </div>
    </dialog>

    <dialog
      ref="worksDialogRef"
      class="garden-dialog garden-dialog--folio"
      aria-labelledby="dlg-works-title"
      @click="onDialogBackdropClick($event, worksDialogRef)"
    >
      <div class="dialog-panel folio-book" :class="{ 'is-flipping': specimenFlipping }">
        <div class="folio-spine" aria-hidden="true" />

        <div class="dialog-head folio-head">
          <div>
            <span class="folio-eyebrow"
              >HERBARIUM SPECIMEN FOLIO · PLATE 0{{ activeSpecimenIndex + 1 }} / 0{{
                featuredWorks.length
              }}</span
            >
            <h3 id="dlg-works-title" class="dialog-title">Selected Works</h3>
          </div>
          <button
            type="button"
            class="dialog-close"
            aria-label="Close Selected Works"
            @click="closeDialog(worksDialogRef)"
          >
            合上标本簿
          </button>
        </div>

        <div class="folio-spread">
          <!-- Left Page: Pressed Specimen Plate & Metadata -->
          <div class="folio-page folio-page--left">
            <div class="specimen-stamp">
              {{ activeSpecimen.year }} · {{ activeSpecimen.statusLabel }}
            </div>
            <h4 class="specimen-title">{{ activeSpecimen.title }}</h4>
            <p class="specimen-sub">{{ activeSpecimen.subtitle }}</p>
            <p class="specimen-desc">{{ activeSpecimen.description }}</p>
            <p v-if="activeSpecimen.metrics" class="specimen-metrics">
              {{ activeSpecimen.metrics }}
            </p>
            <div class="specimen-tags">
              <span
                v-for="tech in activeSpecimen.tags.slice(0, 4)"
                :key="tech"
                class="specimen-tag"
              >
                {{ tech }}
              </span>
            </div>
            <div class="specimen-cta">
              <RouterLink
                :to="`/projects/${activeSpecimen.id}`"
                class="action-btn action-btn--dark"
                @click="closeDialog(worksDialogRef)"
              >
                展开此标本详情 →
              </RouterLink>
            </div>
          </div>

          <!-- Right Page: Bound Index of All Specimens -->
          <div class="folio-page folio-page--right">
            <p class="dialog-label">标本索引 · Specimen Index</p>
            <ul class="dialog-list">
              <li v-for="(work, idx) in featuredWorks" :key="work.id">
                <button
                  type="button"
                  class="dialog-row folio-index-row"
                  :class="{ 'is-current': idx === activeSpecimenIndex }"
                  @click="activeSpecimenIndex = idx; soundscape.playPageTurn()"
                >
                  <div>
                    <div class="dialog-item-title">0{{ idx + 1 }}. {{ work.title }}</div>
                    <div class="dialog-item-meta">
                      {{ CATEGORY_LABELS[work.category].split(' · ')[0] }} · {{ work.year }}
                    </div>
                  </div>
                  <span class="dialog-item-sub">{{ work.subtitle }}</span>
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div class="dialog-foot folio-foot">
          <div class="folio-pager">
            <button type="button" class="dialog-chip" @click="turnSpecimenPage(-1)">
              ← 上一页
            </button>
            <button type="button" class="dialog-chip" @click="turnSpecimenPage(1)">下一页 →</button>
          </div>
          <RouterLink
            to="/projects"
            class="action-btn action-btn--dark-outline"
            @click="closeDialog(worksDialogRef)"
          >
            前往完整工作台
          </RouterLink>
        </div>
      </div>
    </dialog>

    <dialog
      ref="notesDialogRef"
      class="garden-dialog garden-dialog--journal"
      aria-labelledby="dlg-notes-title"
      @click="onDialogBackdropClick($event, notesDialogRef)"
    >
      <div class="dialog-panel journal-folio">
        <div class="dialog-head">
          <div>
            <span class="folio-eyebrow">COURTYARD FIELD JOURNAL · 手记摘录</span>
            <h3 id="dlg-notes-title" class="dialog-title">Latest Notes</h3>
          </div>
          <button
            type="button"
            class="dialog-close"
            aria-label="Close Latest Notes"
            @click="closeDialog(notesDialogRef)"
          >
            合上手记
          </button>
        </div>

        <ul v-if="posts.length > 0" class="dialog-list">
          <li v-for="post in posts" :key="post.id">
            <RouterLink
              :to="`/posts/${post.id}`"
              class="dialog-row"
              @click="closeDialog(notesDialogRef)"
            >
              <div>
                <div class="dialog-item-title">{{ post.title }}</div>
                <div class="dialog-item-meta">{{ post.published_at.slice(0, 10) }}</div>
              </div>
              <span class="dialog-item-sub">翻阅 →</span>
            </RouterLink>
          </li>
        </ul>
        <p v-else class="dialog-empty">
          <template v-if="notesStatus === 'loading'"
            >Loading recent entries from the garden...</template
          >
          <template v-else-if="notesStatus === 'error'"
            >Journal entries could not be reached right now.</template
          >
          <template v-else>First notes are being bound into the archive.</template>
        </p>

        <div class="dialog-foot">
          <RouterLink
            to="/posts"
            class="action-btn action-btn--dark"
            @click="closeDialog(notesDialogRef)"
          >
            翻阅全部卷轴
          </RouterLink>
        </div>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.garden-home {
  position: relative;
  width: 100%;
  background: #182017;
  color: #f4efe6;
}

.garden-scroll-track {
  height: 760vh;
  width: 100%;
  pointer-events: none;
}

.stage-loader {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  background: #182017;
  color: #f4efe6;
  transition:
    opacity 420ms ease,
    visibility 420ms ease;
}

.stage-loader.is-hidden {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

.loader-mark {
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-size: 1.5rem;
  letter-spacing: 0.35em;
}

.garden-stage {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #182017;
}

/* Shared 16:9 cover container sized in layout pixels so child layers rasterize cleanly at native HiDPI resolution */
.stage-canvas {
  position: absolute;
  left: 50%;
  top: 50%;
  width: calc(max(100vw, calc(100dvh * 16 / 9)) * 1.05);
  height: calc(max(100dvh, calc(100vw * 9 / 16)) * 1.05);
  transform: translate(-50%, -50%);
  transform-origin: center center;
}

.scene-group {
  position: absolute;
  inset: 0;
  isolation: isolate;
}

.scene-s1 {
  z-index: 1;
}
.scene-s2 {
  z-index: 2;
}
.scene-s3 {
  z-index: 3;
}
.scene-s4 {
  z-index: 4;
}
.scene-s5 {
  z-index: 5;
}

.layer-plate {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  user-select: none;
  pointer-events: none;
}

.z-scene {
  z-index: 1;
}

.cover-title-layer {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: center;
  gap: clamp(0.45rem, 1.1dvh, 0.85rem);
  padding-top: clamp(3.2rem, 11.5%, 7.5rem);
  pointer-events: none;
}

.cover-title {
  margin: 0;
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-weight: 500;
  font-size: clamp(4.4rem, min(15vw, 24dvh), 14rem);
  line-height: 0.9;
  letter-spacing: 0.14em;
  color: #162017;
  text-shadow: none;
}

.cover-role {
  margin: 0;
  font-family: var(--font-mono, monospace);
  font-size: clamp(0.65rem, min(1vw, 1.45dvh), 0.85rem);
  font-weight: 500;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: #233223;
  text-align: center;
  padding-inline: 1rem;
}

.z-mid {
  z-index: 3;
}

.z-near {
  z-index: 4;
  filter: blur(var(--focus-blur, 0px));
}

.z-wipe {
  z-index: 15;
}

.z-wipe-doors {
  z-index: 18;
}

/* Viewport-bounded UI overlay */
.stage-ui {
  position: absolute;
  inset: 0;
  z-index: 30;
  pointer-events: none;
}

/* Bar-free corner header hidden at p = 0 */
.corner-header {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  padding: clamp(1.25rem, 3.2dvh, 2.25rem) clamp(1.5rem, 4.5vw, 3.75rem);
  display: flex;
  justify-content: space-between;
  align-items: center;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity 320ms ease,
    visibility 320ms ease;
}

.corner-header.is-visible {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}

.corner-brand {
  position: relative;
  border: none;
  background: transparent;
  padding: 0.35rem 0.65rem;
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-size: 1.55rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  cursor: pointer;
  z-index: 1;
}

.corner-brand::before {
  content: '';
  position: absolute;
  inset: -45% -65%;
  z-index: -1;
  border-radius: 999px;
  pointer-events: none;
}

.corner-header[data-tone='dark'] .corner-brand {
  color: #162017;
}

.corner-header[data-tone='dark'] .corner-brand::before {
  background: radial-gradient(closest-side, rgba(235, 227, 212, 0.56) 25%, transparent 100%);
}

.corner-header[data-tone='light'] .corner-brand {
  color: #f4efe6;
}

.corner-header[data-tone='light'] .corner-brand::before {
  background: radial-gradient(closest-side, rgba(20, 29, 20, 0.62) 25%, transparent 100%);
}

.corner-actions {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.corner-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem 1.05rem;
  border-radius: 2px;
  font-family: var(--font-sans, 'Geist', sans-serif);
  font-size: 0.85rem;
  font-weight: 500;
  letter-spacing: 0.04em;
  cursor: pointer;
  text-decoration: none;
  border: 1px solid #2b382a;
  background: #f4efe6;
  color: #162017;
  transition:
    transform 180ms cubic-bezier(0.16, 1, 0.3, 1),
    border-color 180ms ease,
    background-color 180ms ease;
}

.corner-btn--solid {
  background: #1d291d;
  color: #f4efe6;
  border-color: #1d291d;
}

.corner-btn:hover {
  transform: translateY(-1px);
  border-color: #b46c62;
}

/* Chapter Copy Pockets */
.beat-copy {
  position: absolute;
  max-width: min(31rem, 40vw);
  pointer-events: auto;
}

.beat-copy--s2 {
  left: clamp(2rem, 6vw, 6.25rem);
  top: clamp(4.75rem, 15dvh, 8.75rem);
}

.beat-copy--s3 {
  right: clamp(2rem, 6vw, 6.25rem);
  top: clamp(5rem, 16dvh, 9.25rem);
}

.beat-copy--s4 {
  left: clamp(2rem, 6vw, 6.25rem);
  top: clamp(4.75rem, 15dvh, 8.75rem);
}

.beat-copy--s5 {
  left: 0;
  right: 0;
  margin-inline: auto;
  top: clamp(4.5rem, 13dvh, 8rem);
  width: min(38rem, 86vw);
  max-width: min(38rem, 86vw);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.beat-heading {
  margin: 0 0 clamp(0.75rem, 1.8dvh, 1.25rem);
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-weight: 500;
  font-size: clamp(1.9rem, min(3.4vw, 5.4dvh), 3.4rem);
  line-height: 1.06;
  letter-spacing: -0.01em;
  text-shadow: none;
}

.beat-heading--finale {
  font-size: clamp(2.15rem, min(4.2vw, 6.2dvh), 4rem);
}

.beat-heading--dark {
  color: #162017;
}

.beat-heading--light {
  color: #f4efe6;
}

.beat-body {
  margin: 0 0 clamp(1.1rem, 2.5dvh, 1.85rem);
  font-family: var(--font-sans, 'Geist', sans-serif);
  font-size: clamp(0.95rem, min(1.12vw, 2.05dvh), 1.125rem);
  line-height: 1.6;
  text-shadow: none;
}

.beat-body--finale {
  max-width: 32rem;
}

.beat-body--dark {
  color: #212e21;
}

.beat-body--light {
  color: #e9e2d5;
}

.beat-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.beat-actions--center {
  justify-content: center;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.65rem 1.35rem;
  border-radius: 2px;
  font-family: var(--font-sans, 'Geist', sans-serif);
  font-size: 0.875rem;
  font-weight: 500;
  letter-spacing: 0.03em;
  text-decoration: none;
  cursor: pointer;
  border: 1px solid transparent;
  transition:
    transform 180ms cubic-bezier(0.16, 1, 0.3, 1),
    border-color 180ms ease,
    background-color 180ms ease;
}

.action-btn:hover {
  transform: translateY(-1px);
}

.action-btn--dark {
  background: #182318;
  color: #f4efe6;
  border-color: #182318;
}

.action-btn--dark:hover {
  background: #233022;
  border-color: #a45e55;
}

.action-btn--dark-outline {
  background: rgba(244, 239, 230, 0.86);
  color: #182318;
  border-color: #2b382a;
}

.action-btn--dark-outline:hover {
  border-color: #9e564e;
}

.action-btn--light {
  background: #f4efe6;
  color: #182318;
  border-color: #f4efe6;
}

.action-btn--light:hover {
  background: #faf6ee;
  border-color: #c28076;
}

.action-btn--light-outline {
  background: rgba(24, 34, 24, 0.82);
  color: #f4efe6;
  border-color: rgba(244, 239, 230, 0.55);
}

.action-btn--light-outline:hover {
  border-color: #e6b8ae;
}

/* Native <dialog> Modals */
.garden-dialog {
  margin: auto;
  padding: 0;
  border: 1px solid #cbbba0;
  border-radius: 16px;
  background: #f6f1e7;
  color: #182318;
  width: min(36rem, 92vw);
  max-height: 84dvh;
  box-shadow: 0 28px 70px rgba(15, 22, 15, 0.42);
}

.garden-dialog::backdrop {
  background: rgba(18, 26, 18, 0.68);
  backdrop-filter: blur(6px);
}

.dialog-panel {
  padding: 1.75rem;
  display: flex;
  flex-direction: column;
  gap: 1.35rem;
}

.dialog-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #dfd5c3;
  padding-bottom: 0.85rem;
}

.dialog-title {
  margin: 0;
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-size: 1.85rem;
  font-weight: 600;
  color: #182318;
}

.dialog-close {
  border: 1px solid #bcae95;
  background: transparent;
  color: #182318;
  padding: 0.35rem 0.85rem;
  border-radius: 999px;
  font-size: 0.82rem;
  cursor: pointer;
}

.dialog-section {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.dialog-label {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #536051;
}

.dialog-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.dialog-chip {
  border: 1px solid #c3b59b;
  background: #ede5d6;
  color: #182318;
  padding: 0.45rem 0.9rem;
  border-radius: 999px;
  font-size: 0.85rem;
  cursor: pointer;
}

.dialog-links,
.dialog-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
}

.dialog-row {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.8rem 0.25rem;
  border: none;
  border-bottom: 1px solid #e2d9c8;
  background: transparent;
  color: #182318;
  text-decoration: none;
  text-align: left;
  font-size: 0.96rem;
  cursor: pointer;
}

.dialog-row:hover {
  color: #3f5c3e;
}

.dialog-item-title {
  font-weight: 600;
  color: #182318;
}

.dialog-item-meta {
  font-size: 0.8rem;
  color: #536051;
}

.dialog-item-sub {
  font-size: 0.82rem;
  color: #465444;
  white-space: nowrap;
}

.dialog-empty {
  margin: 0;
  color: #465444;
  font-size: 0.95rem;
}

.dialog-foot {
  display: flex;
  justify-content: flex-end;
  padding-top: 0.25rem;
}

/* Whisper-thin Botanical Scroll Stem */
.garden-stem {
  position: absolute;
  right: 1.25rem;
  top: 50%;
  height: min(14rem, 34dvh);
  width: 12px;
  transform: translateY(-50%);
  pointer-events: none;
  opacity: 0;
  transition: opacity 320ms ease;
}

.garden-stem.is-visible {
  opacity: 1;
}

.garden-stem-track {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  width: 1px;
  transform: translateX(-50%);
  background: rgba(244, 239, 230, 0.26);
}

.garden-stem[data-tone='dark'] .garden-stem-track {
  background: rgba(22, 32, 23, 0.22);
}

.garden-stem-fill {
  width: 100%;
  height: 100%;
  transform-origin: top center;
  transform: scaleY(var(--stem-progress, 0));
  background: #e2857a;
  transition: transform 80ms linear;
  will-change: transform;
}

.garden-stem[data-tone='dark'] .garden-stem-fill {
  background: #b8534a;
}

.garden-stem-dot {
  position: absolute;
  left: 50%;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  transform: translate(-50%, -50%) scale(0.75);
  border: 1px solid rgba(244, 239, 230, 0.55);
  background: transparent;
  transition:
    transform 240ms cubic-bezier(0.16, 1, 0.3, 1),
    background-color 240ms ease,
    border-color 240ms ease;
}

.garden-stem[data-tone='dark'] .garden-stem-dot {
  border-color: rgba(22, 32, 23, 0.42);
}

.garden-stem-dot.is-bloomed {
  transform: translate(-50%, -50%) scale(1.2);
  background: #e2857a;
  border-color: #e2857a;
}

.garden-stem[data-tone='dark'] .garden-stem-dot.is-bloomed {
  background: #b8534a;
  border-color: #b8534a;
}

/* Mobile Portrait Adjustments */
@media (max-width: 767px) {
  .garden-stem {
    display: none;
  }
  .cover-title-layer {
    padding-top: clamp(5rem, 18dvh, 8.5rem);
  }

  .beat-copy--s2,
  .beat-copy--s3,
  .beat-copy--s4 {
    left: 1.5rem;
    right: 1.5rem;
    top: 5.5rem;
    max-width: none;
    padding: 1.15rem 1.2rem;
    border-radius: 14px;
  }

  .beat-copy--s2,
  .beat-copy--s4 {
    background: rgba(244, 239, 230, 0.88);
  }

  .beat-copy--s3 {
    background: rgba(24, 34, 24, 0.86);
  }

  .beat-copy--s5 {
    top: 5.5rem;
    width: calc(100vw - 3rem);
    max-width: none;
  }
}

.garden-home.is-screenshot * {
  transition-duration: 0ms !important;
  animation-duration: 0ms !important;
}

/* Soundscape Toggle Waveform Button */
.corner-btn--sound {
  gap: 0.45rem;
}

.corner-btn--sound.is-active {
  background: #233425;
  color: #f4efe6;
  border-color: #d9a566;
}

.sound-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 11px;
}

.sound-bars i {
  display: block;
  width: 2px;
  height: 4px;
  border-radius: 1px;
  background: currentColor;
  transform-origin: bottom center;
  transition: transform 200ms ease;
}

.corner-btn--sound.is-active .sound-bars i:nth-child(1) {
  animation: sound-bar 0.9s ease-in-out infinite alternate;
}

.corner-btn--sound.is-active .sound-bars i:nth-child(2) {
  animation: sound-bar 0.65s ease-in-out 0.2s infinite alternate;
}

.corner-btn--sound.is-active .sound-bars i:nth-child(3) {
  animation: sound-bar 1.1s ease-in-out 0.35s infinite alternate;
}

@keyframes sound-bar {
  from {
    transform: scaleY(0.3);
  }
  to {
    transform: scaleY(2.75);
  }
}

/* Diegetic Scene Hotspots (World-embedded brass markers) */
.diegetic-pin {
  position: absolute;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  border: none;
  background: transparent;
  padding: 0.3rem;
  cursor: pointer;
  transform: translate(-50%, -50%);
  z-index: 32;
}

.pin-pulse {
  position: relative;
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: #f5d89e;
  border: 2px solid rgba(24, 34, 24, 0.85);
  box-shadow: 0 0 12px rgba(245, 216, 158, 0.85);
}

.pin-pulse::after {
  content: '';
  position: absolute;
  inset: -6px;
  border-radius: 999px;
  border: 1px solid rgba(245, 216, 158, 0.72);
  animation: pin-ripple 2.4s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

@keyframes pin-ripple {
  0% {
    transform: scale(0.65);
    opacity: 0.9;
  }
  100% {
    transform: scale(1.9);
    opacity: 0;
  }
}

.pin-tag {
  padding: 0.28rem 0.65rem;
  border-radius: 999px;
  background: rgba(20, 29, 21, 0.82);
  border: 1px solid rgba(245, 216, 158, 0.42);
  color: #f6efe2;
  font-family: var(--font-mono, monospace);
  font-size: 0.7rem;
  letter-spacing: 0.06em;
  white-space: nowrap;
  opacity: 0.78;
  transform: translateX(-2px);
  backdrop-filter: blur(8px);
  transition:
    opacity 220ms ease,
    transform 220ms ease,
    border-color 220ms ease;
}

.diegetic-pin:hover .pin-tag,
.diegetic-pin:focus-visible .pin-tag {
  opacity: 1;
  transform: translateX(2px);
  border-color: #f5d89e;
}

.diegetic-pin--s2 {
  left: 22%;
  top: 76%;
}

.diegetic-pin--s3 {
  left: 26%;
  top: 73%;
}

.diegetic-pin--s4 {
  left: 74%;
  top: 74%;
}

.diegetic-pin--s5 {
  left: 50%;
  top: 78%;
}

/* Tactile Open Herbarium Specimen Book & Field Journal Folio */
.garden-dialog--folio {
  width: min(56rem, 94vw);
  border-radius: 10px;
  border: 1px solid #bca989;
  background: linear-gradient(
    90deg,
    #f3ecde 0%,
    #f8f3e8 47%,
    #dfd3be 50%,
    #f7f1e5 53%,
    #f2eadb 100%
  );
  box-shadow:
    0 32px 84px rgba(10, 16, 10, 0.58),
    inset 0 0 0 6px rgba(188, 169, 137, 0.22);
}

.garden-dialog--journal {
  border-radius: 8px;
  background: #f7f2e7;
  border-left: 8px solid #354634;
}

.folio-book {
  position: relative;
  gap: 1.15rem;
}

.folio-spine {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 2px;
  background: linear-gradient(
    180deg,
    transparent,
    rgba(84, 68, 46, 0.28) 12%,
    rgba(84, 68, 46, 0.28) 88%,
    transparent
  );
  pointer-events: none;
}

.folio-eyebrow {
  display: block;
  font-family: var(--font-mono, monospace);
  font-size: 0.68rem;
  letter-spacing: 0.14em;
  color: #6b5f4c;
  margin-bottom: 0.2rem;
}

.folio-spread {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2.2rem;
  transition:
    opacity 200ms ease,
    transform 220ms ease;
}

.folio-book.is-flipping .folio-spread {
  opacity: 0.55;
  transform: perspective(900px) rotateY(-4deg);
}

.folio-page {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.specimen-stamp {
  align-self: flex-start;
  padding: 0.2rem 0.55rem;
  border: 1px dashed #8a785c;
  font-family: var(--font-mono, monospace);
  font-size: 0.7rem;
  letter-spacing: 0.1em;
  color: #5c4e38;
}

.specimen-title {
  margin: 0;
  font-family: var(--font-display, 'Cormorant Garamond', serif);
  font-size: 2rem;
  line-height: 1.05;
  color: #182318;
}

.specimen-sub {
  margin: 0;
  font-family: var(--font-accent, 'EB Garamond', serif);
  font-style: italic;
  font-size: 1.05rem;
  color: #4f5f4d;
}

.specimen-desc {
  margin: 0;
  font-size: 0.92rem;
  line-height: 1.65;
  color: #2c382b;
}

.specimen-metrics {
  margin: 0;
  padding: 0.48rem 0.7rem;
  border: 1px solid rgba(43, 74, 51, 0.22);
  background: rgba(35, 50, 35, 0.08);
  font-family: var(--font-mono, monospace);
  font-size: 0.74rem;
  line-height: 1.45;
  color: #1e2e1e;
}

.specimen-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.specimen-tag {
  padding: 0.18rem 0.55rem;
  border-radius: 2px;
  background: rgba(45, 62, 44, 0.08);
  border: 1px solid rgba(45, 62, 44, 0.2);
  font-family: var(--font-mono, monospace);
  font-size: 0.72rem;
  color: #2b382a;
}

.specimen-cta {
  margin-top: auto;
  padding-top: 0.5rem;
}

.folio-index-row.is-current {
  background: rgba(45, 62, 44, 0.08);
  padding-inline: 0.55rem;
  border-radius: 4px;
}

.folio-foot {
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.folio-pager {
  display: flex;
  gap: 0.5rem;
}

@media (max-width: 767px) {
  .diegetic-pin {
    display: none;
  }

  .folio-spine {
    display: none;
  }

  .folio-spread {
    grid-template-columns: 1fr;
    gap: 1.25rem;
  }

  .garden-dialog--folio {
    background: #f6f1e7;
  }
}
</style>
