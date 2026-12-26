<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { createGardenWebGL, type GardenWebGLController } from '@/lib/gardenWebGL'
import { animationScheduler, type AnimationTaskHandle } from '@/lib/animationScheduler'
import { useWorldStore } from '@/stores/world'

const props = defineProps<{
  progress: number
  pointerX: number
  pointerY: number
  reducedMotion: boolean
  screenshotMode: boolean
}>()

const world = useWorldStore()
const canvasRef = ref<HTMLCanvasElement | null>(null)

let ctrl: GardenWebGLController | null = null
let renderTask: AnimationTaskHandle | null = null
let cleanup: (() => void) | null = null

let mouseNormX = 0.5
let mouseNormY = 0.5
let prevMouseX = 0.5
let prevMouseY = 0.5
let mouseVelX = 0
let mouseVelY = 0
let shiftHeld = false

onMounted(() => {
  if (props.screenshotMode || props.reducedMotion) return
  const canvas = canvasRef.value
  if (!canvas) return

  ctrl = createGardenWebGL(canvas)
  if (!ctrl) {
    world.setWebglActive(false)
    return
  }
  world.setWebglActive(true)

  const onResize = () => ctrl?.resize()

  const onPointerMove = (e: PointerEvent) => {
    const ww = Math.max(1, window.innerWidth)
    const wh = Math.max(1, window.innerHeight)
    const nx = e.clientX / ww
    const ny = e.clientY / wh
    mouseVelX = Math.max(-1, Math.min(1, (nx - prevMouseX) * 18))
    mouseVelY = Math.max(-1, Math.min(1, (ny - prevMouseY) * 18))
    prevMouseX = nx
    prevMouseY = ny
    mouseNormX = nx
    mouseNormY = ny
  }

  const onPondRipple = (e: Event) => {
    const detail = (e as CustomEvent<{ x?: number; y?: number; strength?: number }>).detail
    if (!detail || typeof detail.x !== 'number' || typeof detail.y !== 'number') return
    ctrl?.addRipple(detail.x, detail.y, detail.strength ?? 1)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Shift') {
      shiftHeld = true
    } else if (e.key === 'Escape' && world.xrayLensActive) {
      world.setXrayLens(false)
    }
  }

  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === 'Shift') {
      shiftHeld = false
    }
  }

  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('saki:pond-ripple', onPondRipple)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)

  const renderFrame = () => {
    ctrl?.update({
      progress: props.progress,
      pointerX: props.pointerX,
      pointerY: props.pointerY,
      mouseNormX,
      mouseNormY,
      mouseVelX,
      mouseVelY,
      wind: world.wind,
      isNight: world.effectiveTime === 'night',
      inspectMode: false,
      lensActive: world.xrayLensActive || shiftHeld,
    })
    mouseVelX *= 0.85
    mouseVelY *= 0.85
  }
  renderTask = animationScheduler.register(renderFrame, { immediate: true })

  cleanup = () => {
    window.removeEventListener('resize', onResize)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('saki:pond-ripple', onPondRipple)
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    renderTask?.dispose()
    renderTask = null
  }
})

onBeforeUnmount(() => {
  cleanup?.()
  ctrl?.dispose()
  ctrl = null
  world.setWebglActive(false)
})
</script>

<template>
  <canvas
    v-if="!screenshotMode && !reducedMotion"
    ref="canvasRef"
    class="garden-webgl-stage"
    aria-hidden="true"
  />
</template>

<style scoped>
.garden-webgl-stage {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 21;
  pointer-events: none;
}
</style>
