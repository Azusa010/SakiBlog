import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

export type TimeOfDay = 'dawn' | 'day' | 'golden' | 'night'
export type TimeMode = 'auto' | TimeOfDay
export type WeatherMode = 'clear' | 'rain'

export interface WaterLantern {
  id: string
  /** Normalized 0..1 coordinates inside the Water Courtyard pond area */
  x: number
  y: number
  message: string
  author: string
  createdAt: number
  seed: number
}

const LANTERN_STORAGE_KEY = 'sakiblog:water-lanterns:v1'

const SEED_LANTERNS: WaterLantern[] = [
  {
    id: 'seed-1',
    x: 0.64,
    y: 0.72,
    message: '愿写下的每一行代码，都像苔藓一样安静生长。',
    author: 'Saki',
    createdAt: 1764547200000,
    seed: 1.13,
  },
  {
    id: 'seed-2',
    x: 0.76,
    y: 0.78,
    message: '路过这座温室，雨声很温柔。',
    author: '过客 · 04',
    createdAt: 1764892800000,
    seed: 2.71,
  },
  {
    id: 'seed-3',
    x: 0.84,
    y: 0.82,
    message: 'Keep shipping calm software.',
    author: '旅人',
    createdAt: 1765152000000,
    seed: 4.09,
  },
]

function detectTimeOfDay(date = new Date()): TimeOfDay {
  const hour = date.getHours()
  if (hour >= 5 && hour < 8) return 'dawn'
  if (hour >= 8 && hour < 17) return 'day'
  if (hour >= 17 && hour < 20) return 'golden'
  return 'night'
}

function loadStoredLanterns(): WaterLantern[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [...SEED_LANTERNS]
    const raw = window.localStorage.getItem(LANTERN_STORAGE_KEY)
    if (!raw) return [...SEED_LANTERNS]
    const parsed = JSON.parse(raw) as WaterLantern[]
    if (!Array.isArray(parsed) || parsed.length === 0) return [...SEED_LANTERNS]
    return parsed.slice(0, 24)
  } catch {
    return [...SEED_LANTERNS]
  }
}

function saveStoredLanterns(items: WaterLantern[]) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LANTERN_STORAGE_KEY, JSON.stringify(items.slice(-24)))
    }
  } catch {
    // ignore quota / SSR / test env restrictions
  }
}

export const useWorldStore = defineStore('world', () => {
  const timeMode = ref<TimeMode>('auto')
  const weather = ref<WeatherMode>('clear')
  const wind = ref<number>(2) // 0..10
  const gravity = ref<number>(1) // 1 = earth, 0 = zero-g float
  const inspectMode = ref<boolean>(false)
  const xrayLensActive = ref<boolean>(false)
  const recruiterOpen = ref<boolean>(false)
  const webglActive = ref<boolean>(false)
  const soundscapeEnabled = ref<boolean>(false)
  const filmGrain = ref<boolean>(true)
  const scrollVelocity = ref<number>(0)

  const currentChapterId = ref<string>('cover')
  const currentChapterLabel = ref<string>('Garden Gate')
  const gardenProgress = ref<number>(0)

  const lanterns = ref<WaterLantern[]>(loadStoredLanterns())

  const effectiveTime = computed<TimeOfDay>(() =>
    timeMode.value === 'auto' ? detectTimeOfDay() : timeMode.value,
  )

  const isRaining = computed(() => weather.value === 'rain')
  const isZeroGravity = computed(() => gravity.value === 0)

  function syncDocumentDataset() {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    root.dataset.worldTime = effectiveTime.value
    root.dataset.worldWeather = weather.value
    root.dataset.worldInspect = inspectMode.value ? 'on' : 'off'
    root.dataset.worldXrayLens = xrayLensActive.value ? 'on' : 'off'
    root.dataset.worldGravity = gravity.value === 0 ? 'zero' : 'normal'
  }

  function setTimeMode(mode: TimeMode) {
    timeMode.value = mode
    syncDocumentDataset()
  }

  function setRain(enabled?: boolean) {
    weather.value = enabled === undefined ? (weather.value === 'rain' ? 'clear' : 'rain') : enabled ? 'rain' : 'clear'
    syncDocumentDataset()
  }

  function setWind(strength: number) {
    const clamped = Math.max(0, Math.min(10, Number.isFinite(strength) ? strength : 2))
    wind.value = Math.round(clamped * 10) / 10
  }

  function setGravity(value: number) {
    gravity.value = value <= 0 ? 0 : 1
    syncDocumentDataset()
  }

  function setInspect(enabled?: boolean) {
    inspectMode.value = enabled === undefined ? !inspectMode.value : enabled
    syncDocumentDataset()
  }

  function setXrayLens(enabled?: boolean) {
    xrayLensActive.value = enabled === undefined ? !xrayLensActive.value : enabled
    syncDocumentDataset()
  }

  function openRecruiter() {
    recruiterOpen.value = true
  }

  function closeRecruiter() {
    recruiterOpen.value = false
  }

  function toggleRecruiter() {
    recruiterOpen.value = !recruiterOpen.value
  }

  function setWebglActive(active: boolean) {
    webglActive.value = active
  }

  function setSoundscapeEnabled(enabled: boolean) {
    soundscapeEnabled.value = enabled
  }

  function setChapter(id: string, label: string, progress: number) {
    currentChapterId.value = id
    currentChapterLabel.value = label
    gardenProgress.value = progress
  }

  function setScrollVelocity(v: number) {
    scrollVelocity.value = Math.max(0, Math.min(1, v))
  }

  function addLantern(message: string, x?: number, y?: number, author = '访客') {
    const cleaned = message.trim().slice(0, 64)
    if (!cleaned) return null
    const lantern: WaterLantern = {
      id: `lantern-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      x: typeof x === 'number' ? Math.max(0.50, Math.min(0.92, x)) : 0.58 + Math.random() * 0.28,
      y: typeof y === 'number' ? Math.max(0.60, Math.min(0.88, y)) : 0.66 + Math.random() * 0.18,
      message: cleaned,
      author: author.trim().slice(0, 16) || '访客',
      createdAt: Date.now(),
      seed: Math.random() * Math.PI * 2,
    }
    lanterns.value = [...lanterns.value.slice(-23), lantern]
    saveStoredLanterns(lanterns.value)
    return lantern
  }

  function resetWorld() {
    timeMode.value = 'auto'
    weather.value = 'clear'
    wind.value = 2
    gravity.value = 1
    inspectMode.value = false
    xrayLensActive.value = false
    filmGrain.value = true
    syncDocumentDataset()
  }

  return {
    timeMode,
    effectiveTime,
    weather,
    isRaining,
    wind,
    gravity,
    isZeroGravity,
    inspectMode,
    xrayLensActive,
    recruiterOpen,
    webglActive,
    soundscapeEnabled,
    filmGrain,
    scrollVelocity,
    currentChapterId,
    currentChapterLabel,
    gardenProgress,
    lanterns,
    syncDocumentDataset,
    setTimeMode,
    setRain,
    setWind,
    setGravity,
    setInspect,
    setXrayLens,
    openRecruiter,
    closeRecruiter,
    toggleRecruiter,
    setWebglActive,
    setSoundscapeEnabled,
    setChapter,
    setScrollVelocity,
    addLantern,
    resetWorld,
  }
})
