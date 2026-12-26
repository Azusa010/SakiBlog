<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { animationScheduler, type AnimationTaskHandle } from '@/lib/animationScheduler'

/**
 * 禅意高精流体磁吸浮标 (Zen Dual-Core Magnetic Cursor):
 * 1. 焦点准心与外环双核物理磁吸 (Dual-Core Magnetic Snapping):
 *    - 外环 (.cursor-ring) 磁吸自适应形变包裹交互组件边框；
 *    - 中心高亮点 (.cursor-dot) 同步受磁力吸入组件重心核心区，并伴随弹性张力；
 * 2. 释放平滑回弹 (Elastic Snap-Back):
 *    - 离开磁吸范围时，准心点与外环如被释放的弹簧般无缝回弹至鼠标指针，无卡顿无跳变；
 * 3. 矢量级像素保真 (Pixel-Perfect Vector Sizing):
 *    - 彻底杜绝 GPU transform: scale 导致的边缘毛糙发虚；
 * 4. 自由态零延迟追踪 (Zero-Lag in Free Space):
 *    - 在非磁吸空旷区域，准心点保持 1:1 绝对零延迟跟手精度。
 */

const layerEl = ref<HTMLElement | null>(null)
const dotEl = ref<HTMLElement | null>(null)
const ringEl = ref<HTMLElement | null>(null)

const supportsPopover =
  typeof HTMLElement !== 'undefined' &&
  typeof (HTMLElement.prototype as HTMLElement & { showPopover?: unknown }).showPopover === 'function'

const active = ref(false)
let cleanupFns: (() => void)[] = []
let cursorTask: AnimationTaskHandle | null = null

function promoteCursorToTopLayer() {
  if (!supportsPopover) return false
  const el = layerEl.value as (HTMLElement & {
    showPopover?: () => void
    hidePopover?: () => void
  }) | null
  if (!el || typeof el.showPopover !== 'function') return false
  try {
    if (el.matches(':popover-open')) {
      el.hidePopover?.()
    }
    el.showPopover()
    return true
  } catch {
    return false
  }
}

const INTERACTIVE_SELECTOR = [
  'a',
  'button',
  'label',
  'summary',
  'select',
  '[role="button"]',
  '[role="tab"]',
  '[role="link"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[data-cursor]',
  '[tabindex="0"]',
  '.project-stream-row',
  '.project-stream-item',
  '.post-stream-row',
  '.stream-row',
  '.capsule',
  '.inline-cmd',
  '.filter-pill',
  '.telemetry-btn',
  '.traffic-dot',
  '.dot',
  '.light',
  '.terminal-restore-pill',
  '.post-card',
  '.category-card',
  '.tag-chip',
  '.contact-item',
  '.toc-link',
  '.back-to-top',
  '.back-top',
  '.stream-all-link',
  '.stream-retry-btn',
  '.manifesto-cli-btn',
  '.item-link',
  '.nav-link',
  '.search-btn',
  '.theme-toggle-btn',
  '.alpine-plaque-card',
  '.museum-plaque-card',
  '.channel-stream-row.interactive',
].join(', ')

function finePointer(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches
}

function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

onMounted(() => {
  if (!finePointer() || reducedMotion()) return
  document.documentElement.classList.add('cursor-fx')
  active.value = true

  // 将自定义光标提升至浏览器 Top Layer，确保在原生 <dialog>.showModal() 之上也永不丢失；
  // 若浏览器不支持 Popover API，则自动为 <dialog open> 恢复系统原生指针兜底。
  void nextTick(() => {
    const promoted = promoteCursorToTopLayer()
    if (!promoted) {
      document.documentElement.classList.add('cursor-fx-dialog-fallback')
    }
  })

  // 每当任意 <dialog> 打开进入 Top Layer，立即将光标层重新置顶于其上方
  let dialogObserver: MutationObserver | null = null
  if (typeof MutationObserver === 'function') {
    dialogObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (
          m.type === 'attributes' &&
          m.attributeName === 'open' &&
          m.target instanceof HTMLDialogElement &&
          m.target.open
        ) {
          promoteCursorToTopLayer()
          break
        }
      }
    })
    dialogObserver.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
    })
  }

  let visible = false
  let mouseX = -100
  let mouseY = -100
  let ringX = -100
  let ringY = -100
  let dotX = -100
  let dotY = -100
  let isPressed = false
  let inTextInput = false
  let magneticEl: HTMLElement | null = null
  let cachedMagneticRect: DOMRect | null = null

  const SETTLE_EPSILON = 0.15
  const BASE_SIZE = 32
  let currentTargetW = BASE_SIZE
  let currentTargetH = BASE_SIZE
  let currentTargetRadius = '50%'

  const checkTextInput = (target: HTMLElement | null): boolean => {
    return Boolean(
      target?.closest(
        'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]'
      )
    )
  }

  const updateInteractiveState = (target: HTMLElement | null) => {
    inTextInput = checkTextInput(target)

    if (inTextInput) {
      magneticEl = null
      cachedMagneticRect = null
      if (dotEl.value) {
        dotEl.value.style.opacity = '0'
        dotEl.value.classList.remove('is-magnetic')
      }
      if (ringEl.value) ringEl.value.style.opacity = '0'
      cursorTask?.pause()
      return
    }

    if (visible) {
      if (dotEl.value) dotEl.value.style.opacity = '1'
      if (ringEl.value) ringEl.value.style.opacity = '1'
    }

    const interactive = target?.closest(INTERACTIVE_SELECTOR) as HTMLElement | null

    if (interactive && interactive.isConnected) {
      const rect = interactive.getBoundingClientRect()
      // 判断是否为紧凑型可吸附目标（按钮、胶囊、药丸、图标、标签）
      const isCompact = rect.width > 0 && rect.height > 0 && rect.width <= 360 && rect.height <= 86

      if (isCompact) {
        magneticEl = interactive
        cachedMagneticRect = rect
        const comp = window.getComputedStyle(interactive)
        currentTargetW = Math.round(rect.width + 12)
        currentTargetH = Math.round(rect.height + 8)
        currentTargetRadius = comp.borderRadius || '9999px'

        if (ringEl.value) {
          ringEl.value.style.width = `${currentTargetW}px`
          ringEl.value.style.height = `${currentTargetH}px`
          ringEl.value.style.borderRadius = currentTargetRadius
          ringEl.value.classList.add('is-magnetic')
          ringEl.value.classList.remove('is-large')
        }
        if (dotEl.value) {
          dotEl.value.classList.add('is-magnetic')
        }
      } else {
        // 大面积交互容器（如全宽列表项、作品行）
        magneticEl = null
        cachedMagneticRect = null
        currentTargetW = 54
        currentTargetH = 54
        currentTargetRadius = '50%'

        if (ringEl.value) {
          ringEl.value.style.width = `${currentTargetW}px`
          ringEl.value.style.height = `${currentTargetH}px`
          ringEl.value.style.borderRadius = '50%'
          ringEl.value.classList.remove('is-magnetic')
          ringEl.value.classList.add('is-large')
        }
        if (dotEl.value) {
          dotEl.value.classList.remove('is-magnetic')
        }
      }
    } else {
      magneticEl = null
      cachedMagneticRect = null
      currentTargetW = BASE_SIZE
      currentTargetH = BASE_SIZE
      currentTargetRadius = '50%'

      if (ringEl.value) {
        ringEl.value.style.width = `${BASE_SIZE}px`
        ringEl.value.style.height = `${BASE_SIZE}px`
        ringEl.value.style.borderRadius = '50%'
        ringEl.value.classList.remove('is-magnetic', 'is-large')
      }
      if (dotEl.value) {
        dotEl.value.classList.remove('is-magnetic')
      }
    }
  }

  const onMove = (event: PointerEvent) => {
    mouseX = event.clientX
    mouseY = event.clientY

    if (!visible) {
      visible = true
      ringX = mouseX
      ringY = mouseY
      dotX = mouseX
      dotY = mouseY
      if (dotEl.value) dotEl.value.style.opacity = '1'
      if (ringEl.value) ringEl.value.style.opacity = '1'
    }

    // 在非吸附自由空间且无弹簧过渡时，准心点保持绝对零延迟同步
    if (!magneticEl && !inTextInput) {
      const dist = Math.hypot(mouseX - dotX, mouseY - dotY)
      if (dist < 1.5) {
        dotX = mouseX
        dotY = mouseY
      }
    }

    cursorTask?.wake()
  }

  const onOver = (event: PointerEvent) => {
    updateInteractiveState(event.target as HTMLElement | null)
    if (visible && !inTextInput) {
      cursorTask?.wake()
    }
  }

  const onLeave = () => {
    visible = false
    magneticEl = null
    cachedMagneticRect = null
    if (dotEl.value) {
      dotEl.value.style.opacity = '0'
      dotEl.value.classList.remove('is-magnetic')
    }
    if (ringEl.value) ringEl.value.style.opacity = '0'
    cursorTask?.pause()
  }

  const onDown = () => {
    if (inTextInput) return
    isPressed = true
    cursorTask?.wake()
  }

  const onUp = () => {
    isPressed = false
    if (visible && !inTextInput) {
      cursorTask?.wake()
    }
  }

  const onBoundsRefresh = () => {
    if (!magneticEl) return
    if (!magneticEl.isConnected) {
      magneticEl = null
      cachedMagneticRect = null
      if (visible && !inTextInput) {
        cursorTask?.wake()
      }
      return
    }
    cachedMagneticRect = magneticEl.getBoundingClientRect()
    if (visible && !inTextInput) {
      cursorTask?.wake()
    }
  }

  // RAF 双核动力学物理循环
  const render = () => {
    if (!active.value || !visible || inTextInput) return false

    let targetRingX = mouseX
    let targetRingY = mouseY
    let targetDotX = mouseX
    let targetDotY = mouseY

    if (magneticEl) {
      if (!magneticEl.isConnected || !cachedMagneticRect) {
        magneticEl = null
        cachedMagneticRect = null
      } else {
        const rect = cachedMagneticRect
        // 若指针已经飞出元素边缘超过 36px，释放磁吸回退到自由模式
        const isOutside =
          mouseX < rect.left - 36 ||
          mouseX > rect.right + 36 ||
          mouseY < rect.top - 36 ||
          mouseY > rect.bottom + 36

        if (isOutside) {
          magneticEl = null
          cachedMagneticRect = null
          if (dotEl.value) dotEl.value.classList.remove('is-magnetic')
          updateInteractiveState(document.elementFromPoint(mouseX, mouseY) as HTMLElement | null)
        } else {
          const centerX = rect.left + rect.width / 2
          const centerY = rect.top + rect.height / 2

          // 外环磁吸：吸向几何中心，保留 24% 鼠标弹性偏移
          targetRingX = centerX + (mouseX - centerX) * 0.24
          targetRingY = centerY + (mouseY - centerY) * 0.24

          // 准心高亮点磁吸：更深地沉入组件几何重心，保留 18% 鼠标弹性张力
          targetDotX = centerX + (mouseX - centerX) * 0.18
          targetDotY = centerY + (mouseY - centerY) * 0.18
        }
      }
    }

    // 外环阻尼运动 (0.24 兼顾跟手与惯性)
    ringX += (targetRingX - ringX) * 0.24
    ringY += (targetRingY - ringY) * 0.24

    // 中心高亮点物理动力学
    if (magneticEl) {
      // 磁吸时点被强力吸引进入重心 (阻尼系数 0.38)
      dotX += (targetDotX - dotX) * 0.38
      dotY += (targetDotY - dotY) * 0.38
    } else {
      // 释放磁吸后迅速弹回硬件鼠标位置，距离极近时无缝吻合
      const dist = Math.hypot(mouseX - dotX, mouseY - dotY)
      if (dist < 0.6) {
        dotX = mouseX
        dotY = mouseY
      } else {
        dotX += (mouseX - dotX) * 0.48
        dotY += (mouseY - dotY) * 0.48
      }
    }

    const ringSettled =
      Math.abs(targetRingX - ringX) <= SETTLE_EPSILON &&
      Math.abs(targetRingY - ringY) <= SETTLE_EPSILON
    const dotSettled =
      Math.abs(targetDotX - dotX) <= SETTLE_EPSILON &&
      Math.abs(targetDotY - dotY) <= SETTLE_EPSILON

    if (ringSettled) {
      ringX = targetRingX
      ringY = targetRingY
    }
    if (dotSettled) {
      dotX = targetDotX
      dotY = targetDotY
    }

    // 渲染外环
    if (ringEl.value && visible && !inTextInput) {
      const rx = ringX.toFixed(2)
      const ry = ringY.toFixed(2)
      const ringScale = isPressed ? 'scale(0.94)' : 'scale(1)'
      ringEl.value.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%) ${ringScale}`
    }

    // 渲染准心高亮点
    if (dotEl.value && visible && !inTextInput) {
      const dx = dotX.toFixed(2)
      const dy = dotY.toFixed(2)
      const dotScale = isPressed ? 'scale(0.78)' : 'scale(1)'
      dotEl.value.style.transform = `translate3d(${dx}px, ${dy}px, 0) translate(-50%, -50%) ${dotScale}`
    }

    return !(ringSettled && dotSettled)
  }

  cursorTask = animationScheduler.register(render, { immediate: false })

  document.addEventListener('pointermove', onMove, { passive: true })
  document.addEventListener('pointerover', onOver, { passive: true })
  document.addEventListener('pointerdown', onDown, { passive: true })
  document.addEventListener('pointerup', onUp, { passive: true })
  document.documentElement.addEventListener('pointerleave', onLeave)
  window.addEventListener('scroll', onBoundsRefresh, { passive: true, capture: true })
  window.addEventListener('resize', onBoundsRefresh, { passive: true })

  cleanupFns = [
    () => {
      cursorTask?.dispose()
      cursorTask = null
    },
    () => dialogObserver?.disconnect(),
    () => document.removeEventListener('pointermove', onMove),
    () => document.removeEventListener('pointerover', onOver),
    () => document.removeEventListener('pointerdown', onDown),
    () => document.removeEventListener('pointerup', onUp),
    () => document.documentElement.removeEventListener('pointerleave', onLeave),
    () => window.removeEventListener('scroll', onBoundsRefresh, true),
    () => window.removeEventListener('resize', onBoundsRefresh),
    () => document.documentElement.classList.remove('cursor-fx', 'cursor-fx-dialog-fallback'),
  ]
})

onBeforeUnmount(() => {
  cleanupFns.forEach((fn) => fn())
  cleanupFns = []
  cursorTask?.dispose()
  cursorTask = null
})
</script>

<template>
  <div
    v-if="active"
    ref="layerEl"
    :popover="supportsPopover ? 'manual' : undefined"
    class="cursor-layer"
    aria-hidden="true"
  >
    <div ref="dotEl" class="cursor-dot"></div>
    <div ref="ringEl" class="cursor-ring"></div>
  </div>
</template>

<style scoped>
.cursor-layer {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  overflow: visible;
  z-index: 9999;
  pointer-events: none;
}

.cursor-layer::backdrop {
  display: none;
}

/* 双重明暗描边：无论落在深绿暗景还是浅米黄棉纸标本簿上都清晰可见 */
.cursor-dot {
  position: fixed;
  top: 0;
  left: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #182318;
  border: 1.5px solid #f6f0e4;
  opacity: 0;
  will-change: transform, width, height, box-shadow;
  pointer-events: none;
  box-shadow:
    0 0 0 1px rgba(24, 35, 24, 0.4),
    0 0 10px rgba(213, 178, 120, 0.72);
  box-sizing: border-box;
  transition:
    opacity var(--dur-fast) ease,
    width 200ms cubic-bezier(0.16, 1, 0.3, 1),
    height 200ms cubic-bezier(0.16, 1, 0.3, 1),
    background-color 200ms ease,
    box-shadow 200ms ease;
}

/* 准心点磁吸吸附状态：暖铜微光锁定核心 */
.cursor-dot.is-magnetic {
  width: 8px;
  height: 8px;
  background: #9e4b42;
  border-color: #faf5ea;
  box-shadow:
    0 0 10px rgba(213, 178, 120, 0.9),
    0 0 18px rgba(158, 75, 66, 0.55);
}

.cursor-ring {
  position: fixed;
  top: 0;
  left: 0;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1.5px solid rgba(205, 166, 102, 0.85);
  background: radial-gradient(circle, rgba(213, 178, 120, 0.14) 0%, transparent 70%);
  box-shadow: 0 0 0 1px rgba(24, 35, 24, 0.24);
  opacity: 0;
  will-change: transform, width, height, border-radius;
  pointer-events: none;
  box-sizing: border-box;
  /* Emil Kowalski 弹簧缓动过渡曲线: 消除卡顿, 真实矢量宽高形变 */
  transition:
    opacity var(--dur-fast) ease,
    width 260ms cubic-bezier(0.16, 1, 0.3, 1),
    height 260ms cubic-bezier(0.16, 1, 0.3, 1),
    border-radius 260ms cubic-bezier(0.16, 1, 0.3, 1),
    border-color 220ms ease,
    background-color 220ms ease,
    box-shadow 220ms ease;
}

/* 磁吸状态 (紧凑型按钮、胶囊、药丸、图标吸附包裹) */
.cursor-ring.is-magnetic {
  border-color: rgba(158, 75, 66, 0.82);
  background: rgba(213, 178, 120, 0.14);
  box-shadow:
    0 0 18px rgba(213, 178, 120, 0.32),
    inset 0 0 8px rgba(255, 248, 232, 0.18);
  backdrop-filter: blur(1.5px);
  -webkit-backdrop-filter: blur(1.5px);
}

/* 大尺寸条目悬浮 (如精选作品流、文章行) */
.cursor-ring.is-large {
  border-color: rgba(213, 178, 120, 0.92);
  background: radial-gradient(circle, rgba(213, 178, 120, 0.18) 0%, transparent 75%);
  box-shadow: 0 0 24px rgba(213, 178, 120, 0.28);
}
</style>
