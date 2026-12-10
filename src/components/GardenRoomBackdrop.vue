<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'

interface RoomSpec {
  id: string
  roomNo: string
  name: string
  cnName: string
  scene: string
  mid: string
  near: string
  tone: 'light' | 'dark'
  scrim: string
}

const ROOMS: Record<string, RoomSpec> = {
  gate: {
    id: 'gate',
    roomNo: 'ROOM I',
    name: 'Beyond the Gate',
    cnName: '铁门迷雾',
    scene: '/layers/s1-scene-3840.webp',
    mid: '/layers/s1-mid-3840.webp',
    near: '/layers/s1-near-3840.webp',
    tone: 'dark',
    scrim: 'linear-gradient(180deg, rgba(18, 26, 19, 0.56) 0%, rgba(16, 23, 17, 0.72) 100%)',
  },
  glasshouse: {
    id: 'glasshouse',
    roomNo: 'ROOM II',
    name: 'Glasshouse',
    cnName: '玻璃温室',
    scene: '/layers/s2-scene-3840.webp',
    mid: '/layers/s2-mid-3840.webp',
    near: '/layers/s2-near-3840.webp',
    tone: 'light',
    scrim: 'linear-gradient(180deg, rgba(22, 31, 22, 0.48) 0%, rgba(18, 26, 19, 0.68) 100%)',
  },
  herbarium: {
    id: 'herbarium',
    roomNo: 'ROOM III',
    name: 'Herbarium Studio',
    cnName: '标本工作室',
    scene: '/layers/s3-scene-3840.webp',
    mid: '/layers/s3-mid-3840.webp',
    near: '/layers/s3-near-3840.webp',
    tone: 'dark',
    scrim: 'linear-gradient(180deg, rgba(16, 24, 17, 0.54) 0%, rgba(14, 21, 15, 0.74) 100%)',
  },
  courtyard: {
    id: 'courtyard',
    roomNo: 'ROOM IV',
    name: 'Water Courtyard',
    cnName: '苔藓水庭院',
    scene: '/layers/s4-scene-3840.webp',
    mid: '/layers/s4-mid-3840.webp',
    near: '/layers/s4-near-3840.webp',
    tone: 'light',
    scrim: 'linear-gradient(180deg, rgba(18, 28, 20, 0.50) 0%, rgba(15, 23, 17, 0.70) 100%)',
  },
  terrace: {
    id: 'terrace',
    roomNo: 'ROOM V',
    name: 'Sunset Terrace',
    cnName: '黄昏露台',
    scene: '/layers/s5-scene-3840.webp',
    mid: '/layers/s5-mid-3840.webp',
    near: '/layers/s5-near-3840.webp',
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

const pointer = ref({ x: 0, y: 0 })
let target = { x: 0, y: 0 }
let rafId: number | null = null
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
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: fine)').matches

  if (reduced || !fine) return

  const onMove = (e: PointerEvent) => {
    target = {
      x: clamp((e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2, -1, 1),
      y: clamp((e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2, -1, 1),
    }
  }
  window.addEventListener('pointermove', onMove, { passive: true })

  const tick = () => {
    pointer.value = {
      x: pointer.value.x + (target.x - pointer.value.x) * 0.06,
      y: pointer.value.y + (target.y - pointer.value.y) * 0.06,
    }
    rafId = requestAnimationFrame(tick)
  }
  rafId = requestAnimationFrame(tick)

  cleanup = () => {
    window.removeEventListener('pointermove', onMove)
    if (rafId !== null) cancelAnimationFrame(rafId)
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
        <img
          :src="activeRoom.scene"
          alt=""
          class="room-plate room-plate--scene"
          :style="sceneStyle"
          decoding="async"
        />
        <img
          :src="activeRoom.mid"
          alt=""
          class="room-plate room-plate--mid"
          :style="midStyle"
          decoding="async"
        />
        <img
          :src="activeRoom.near"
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
