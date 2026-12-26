<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { coverSizes, layerSrc, layerSrcset, type LayerName } from '@/lib/layers'
import { animationScheduler, type AnimationTaskHandle } from '@/lib/animationScheduler'

interface RoomSpec {
  id: string
  roomNo: string
  name: string
  cnName: string
  scene: LayerName
  mid: LayerName
  near: LayerName
  tone: 'light' | 'dark'
  scrim: string
}

const ROOMS: Record<string, RoomSpec> = {
  gate: {
    id: 'gate',
    roomNo: 'ROOM I',
    name: 'Beyond the Gate',
    cnName: '铁门迷雾',
    scene: 's1-scene',
    mid: 's1-mid',
    near: 's1-near',
    tone: 'dark',
    scrim: 'linear-gradient(180deg, rgba(18, 26, 19, 0.56) 0%, rgba(16, 23, 17, 0.72) 100%)',
  },
  glasshouse: {
    id: 'glasshouse',
    roomNo: 'ROOM II',
    name: 'Glasshouse',
    cnName: '玻璃温室',
    scene: 's2-scene',
    mid: 's2-mid',
    near: 's2-near',
    tone: 'light',
    scrim: 'linear-gradient(180deg, rgba(22, 31, 22, 0.48) 0%, rgba(18, 26, 19, 0.68) 100%)',
  },
  herbarium: {
    id: 'herbarium',
    roomNo: 'ROOM III',
    name: 'Herbarium Studio',
    cnName: '标本工作室',
    scene: 's3-scene',
    mid: 's3-mid',
    near: 's3-near',
    tone: 'dark',
    scrim: 'linear-gradient(180deg, rgba(16, 24, 17, 0.54) 0%, rgba(14, 21, 15, 0.74) 100%)',
  },
  courtyard: {
    id: 'courtyard',
    roomNo: 'ROOM IV',
    name: 'Water Courtyard',
    cnName: '苔藓水庭院',
    scene: 's4-scene',
    mid: 's4-mid',
    near: 's4-near',
    tone: 'light',
    scrim: 'linear-gradient(180deg, rgba(18, 28, 20, 0.50) 0%, rgba(15, 23, 17, 0.70) 100%)',
  },
  terrace: {
    id: 'terrace',
    roomNo: 'ROOM V',
    name: 'Sunset Terrace',
    cnName: '黄昏露台',
    scene: 's5-scene',
    mid: 's5-mid',
    near: 's5-near',
    tone: 'dark',
    scrim: 'linear-gradient(180deg, rgba(18, 24, 18, 0.52) 0%, rgba(14, 20, 15, 0.76) 100%)',
  },
}

const route = useRoute()

const activeRoom = computed<RoomSpec>(() => {
  const path = route.path
  if (route.name === 'not-found') return ROOMS.gate!
  if (path === '/about') return ROOMS.glasshouse!
  if (path.startsWith('/posts')) return ROOMS.courtyard!
  if (path.startsWith('/projects')) return ROOMS.herbarium!
  if (path.startsWith('/categories') || path.startsWith('/tags') || path.startsWith('/search')) {
    return ROOMS.herbarium!
  }
  return ROOMS.terrace!
})

const POINTER_EPSILON = 0.001
const pointer = ref({ x: 0, y: 0 })
let target = { x: 0, y: 0 }
let pointerTask: AnimationTaskHandle | null = null
let cleanup: (() => void) | null = null

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

const sceneStyle = computed(() => ({
  transform: `translate3d(${(-pointer.value.x * 0.55).toFixed(2)}%, ${(-pointer.value.y * 0.4).toFixed(2)}%, 0) scale(1.06)`,
}))

const midStyle = computed(() => ({
  transform: `translate3d(${(pointer.value.x * 0.95).toFixed(2)}%, ${(pointer.value.y * 0.7).toFixed(2)}%, 0) scale(1.04)`,
}))

const nearStyle = computed(() => ({
  transform: `translate3d(${(pointer.value.x * 1.6).toFixed(2)}%, ${(pointer.value.y * 1.1).toFixed(2)}%, 0) scale(1.04)`,
}))

onMounted(() => {
  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const fine =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches

  if (reduced || !fine) return

  const tick = () => {
    const dx = target.x - pointer.value.x
    const dy = target.y - pointer.value.y
    if (Math.abs(dx) <= POINTER_EPSILON && Math.abs(dy) <= POINTER_EPSILON) {
      if (pointer.value.x !== target.x || pointer.value.y !== target.y) {
        pointer.value = { x: target.x, y: target.y }
      }
      return false
    }
    pointer.value = {
      x: pointer.value.x + dx * 0.06,
      y: pointer.value.y + dy * 0.06,
    }
    return true
  }

  pointerTask = animationScheduler.register(tick, { immediate: false })

  const onMove = (e: PointerEvent) => {
    target = {
      x: clamp((e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2, -1, 1),
      y: clamp((e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2, -1, 1),
    }
    pointerTask?.wake()
  }
  window.addEventListener('pointermove', onMove, { passive: true })

  cleanup = () => {
    window.removeEventListener('pointermove', onMove)
    pointerTask?.dispose()
    pointerTask = null
  }
})

onBeforeUnmount(() => {
  cleanup?.()
})
</script>

<template>
  <div class="garden-room-backdrop" aria-hidden="true">
    <Transition name="room-fade" mode="out-in">
      <div :key="activeRoom.id" class="room-stage-plates">
        <!-- 背景层带模糊,按 100vw 由浏览器挑档即可;内页不再一律下 3 张 4K 图 -->
        <img
          :src="layerSrc(activeRoom.scene)"
          :srcset="layerSrcset(activeRoom.scene)"
          :sizes="coverSizes()"
          alt=""
          class="room-plate room-plate--scene"
          :style="sceneStyle"
          decoding="async"
        />
        <img
          :src="layerSrc(activeRoom.mid)"
          :srcset="layerSrcset(activeRoom.mid)"
          :sizes="coverSizes()"
          alt=""
          class="room-plate room-plate--mid"
          :style="midStyle"
          decoding="async"
        />
        <img
          :src="layerSrc(activeRoom.near)"
          :srcset="layerSrcset(activeRoom.near)"
          :sizes="coverSizes()"
          alt=""
          class="room-plate room-plate--near"
          :style="nearStyle"
          decoding="async"
        />
        <div class="room-scrim" :style="{ background: activeRoom.scrim }" />
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.garden-room-backdrop {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  background: #161f16;
  pointer-events: none;
}

.room-stage-plates {
  position: absolute;
  inset: 0;
}

.room-plate {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  user-select: none;
  will-change: transform;
}

.room-plate--scene {
  filter: blur(2.5px) saturate(0.92);
}

.room-plate--mid {
  opacity: 0.72;
  filter: blur(1.5px);
}

.room-plate--near {
  opacity: 0.56;
  filter: blur(3.5px);
}

.room-scrim {
  position: absolute;
  inset: 0;
  backdrop-filter: blur(2px);
}

.room-fade-enter-active,
.room-fade-leave-active {
  transition: opacity 540ms cubic-bezier(0.16, 1, 0.3, 1);
}

.room-fade-enter-from,
.room-fade-leave-to {
  opacity: 0;
}
</style>
