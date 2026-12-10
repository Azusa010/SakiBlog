<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useWorldStore } from '@/stores/world'
import { useTerminalStore } from '@/stores/terminal'

const world = useWorldStore()
const terminal = useTerminalStore()
const route = useRoute()

const isHome = computed(() => route.path === '/')
const isAdminRoute = computed(() => route.path.startsWith('/admin'))
const isScreenshotMode = computed(
  () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('screenshot'),
)
</script>

<template>
  <div v-if="!isScreenshotMode && !isAdminRoute" class="studio-hud-root">
    <!-- Home Bottom Brass-Moss Control Dock -->
    <nav
      v-if="isHome"
      class="studio-dock"
      aria-label="工坊快捷控制台"
    >
      <button
        type="button"
        class="dock-btn dock-btn--primary"
        @click="world.openRecruiter()"
      >
        <span class="dock-dot" aria-hidden="true" />
        <span>ABOUT ME</span>
      </button>

      <button
        type="button"
        class="dock-btn dock-btn--desktop"
        :class="{ 'is-active': world.xrayLensActive }"
        :aria-pressed="world.xrayLensActive"
        title="切换实时光学透视镜 (或按住 Shift)"
        @click="world.setXrayLens()"
      >
        <span>{{ world.xrayLensActive ? '透视镜 ON' : '透视镜 [Shift]' }}</span>
      </button>

      <button
        type="button"
        class="dock-btn dock-btn--cli"
        title="打开极客终端 (Ctrl+K)"
        @click="terminal.open()"
      >
        <span>CLI &gt;_</span>
      </button>
    </nav>
  </div>
</template>

<style scoped>
.studio-hud-root {
  position: fixed;
  inset: 0;
  z-index: 75;
  pointer-events: none;
}

.studio-dock {
  position: fixed;
  left: 50%;
  bottom: clamp(1rem, 2.8vh, 1.75rem);
  transform: translateX(-50%);
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.36rem;
  border-radius: 999px;
  background: rgba(16, 24, 18, 0.82);
  border: 1px solid rgba(213, 178, 120, 0.36);
  box-shadow: 0 18px 44px rgba(4, 10, 8, 0.46);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

.dock-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.95rem;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: #efe8da;
  font-family: var(--font-mono, monospace);
  font-size: 0.72rem;
  letter-spacing: 0.06em;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease, transform 180ms ease;
}

.dock-btn:hover {
  background: rgba(244, 239, 230, 0.12);
  transform: translateY(-1px);
}

.dock-btn--primary {
  background: #d5b278;
  color: #162017;
  font-weight: 600;
}

.dock-btn--primary:hover {
  background: #e3c48e;
}

.dock-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #162017;
  box-shadow: 0 0 0 2px rgba(22, 32, 23, 0.25);
}

.dock-btn.is-active {
  background: rgba(56, 189, 248, 0.18);
  border-color: rgba(103, 232, 249, 0.65);
  color: #a5f3fc;
}

.dock-btn--cli {
  border-color: rgba(213, 178, 120, 0.26);
  color: #d5b278;
}

@media (max-width: 767px) {
  .dock-btn--desktop {
    display: none;
  }

  .studio-dock {
    max-width: calc(100vw - 1.5rem);
    overflow-x: auto;
  }
}
</style>
