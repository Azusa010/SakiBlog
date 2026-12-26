import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import BotanicalGrowthCanvas from './BotanicalGrowthCanvas.vue'
import WorldAtmosphereLayer from './WorldAtmosphereLayer.vue'
import GardenPhysicsCanvas from './GardenPhysicsCanvas.vue'
import GardenRoomBackdrop from './GardenRoomBackdrop.vue'
import { useWorldStore } from '@/stores/world'
import { animationScheduler } from '@/lib/animationScheduler'

function createMockCanvasContext() {
  const gradient = { addColorStop: vi.fn<() => void>() }
  return {
    save: vi.fn<() => void>(),
    restore: vi.fn<() => void>(),
    translate: vi.fn<() => void>(),
    rotate: vi.fn<() => void>(),
    scale: vi.fn<() => void>(),
    setTransform: vi.fn<() => void>(),
    clearRect: vi.fn<() => void>(),
    beginPath: vi.fn<() => void>(),
    closePath: vi.fn<() => void>(),
    moveTo: vi.fn<() => void>(),
    lineTo: vi.fn<() => void>(),
    bezierCurveTo: vi.fn<() => void>(),
    arc: vi.fn<() => void>(),
    ellipse: vi.fn<() => void>(),
    fill: vi.fn<() => void>(),
    stroke: vi.fn<() => void>(),
    drawImage: vi.fn<() => void>(),
    createRadialGradient: vi.fn<() => typeof gradient>(() => gradient),
    createLinearGradient: vi.fn<() => typeof gradient>(() => gradient),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
  } as unknown as CanvasRenderingContext2D
}

function setDocumentHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('Canvas sprite caching, visibility pause, DOM batching, and physics gating', () => {
  let rafCallbacks: Map<number, FrameRequestCallback>
  let nextRafId: number
  let mockCtx: CanvasRenderingContext2D

  function flushFrame(now = 16) {
    const entries = Array.from(rafCallbacks.entries())
    rafCallbacks.clear()
    for (const [, cb] of entries) {
      cb(now)
    }
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    rafCallbacks = new Map()
    nextRafId = 1
    mockCtx = createMockCanvasContext()

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (type: string) => (type === '2d' ? mockCtx : null) as RenderingContext | null,
    )

    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn<(cb: FrameRequestCallback) => number>((cb: FrameRequestCallback) => {
        const id = nextRafId++
        rafCallbacks.set(id, cb)
        return id
      }),
    )
    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn<(id: number) => void>((id: number) => {
        rafCallbacks.delete(id)
      }),
    )
    vi.stubGlobal(
      'matchMedia',
      vi.fn<(query: string) => MediaQueryList>((query: string) => ({
        matches: query.includes('pointer: fine'),
        media: query,
        onchange: null,
        addListener: vi.fn<() => void>(),
        removeListener: vi.fn<() => void>(),
        addEventListener: vi.fn<() => void>(),
        removeEventListener: vi.fn<() => void>(),
        dispatchEvent: vi.fn<() => boolean>(() => false),
      })),
    )
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    })
  })

  afterEach(() => {
    setDocumentHidden(false)
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('BotanicalGrowthCanvas pre-bakes petal sprites and allocates zero per-frame radial gradients', async () => {
    const wrapper = mount(BotanicalGrowthCanvas, {
      props: {
        progress: 0.1,
        pointerX: 0,
        pointerY: 0,
        reducedMotion: false,
        screenshotMode: false,
      },
    })

    // Sprite initialization baked all palette pairs
    expect(mockCtx.createRadialGradient).toHaveBeenCalled()
    vi.mocked(mockCtx.createRadialGradient).mockClear()
    vi.mocked(mockCtx.drawImage).mockClear()

    // Per-frame rendering across multiple scenes must invoke zero createRadialGradient() calls
    for (const p of [0.1, 0.3, 0.5, 0.72, 0.95]) {
      await wrapper.setProps({ progress: p })
      flushFrame(100 + p * 100)
    }

    expect(mockCtx.createRadialGradient).toHaveBeenCalledTimes(0)
    expect(mockCtx.drawImage).toHaveBeenCalled()

    // Hidden tab pauses BotanicalGrowthCanvas frames
    vi.mocked(mockCtx.drawImage).mockClear()
    setDocumentHidden(true)
    expect(rafCallbacks.size).toBe(0)
    flushFrame(300)
    expect(mockCtx.drawImage).toHaveBeenCalledTimes(0)

    wrapper.unmount()
  })

  it('WorldAtmosphereLayer pre-bakes droplet/firefly sprites, pauses on hidden tab while updating title, and batches zero-G DOM reads before writes', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div />' } }],
    })
    await router.push('/')
    await router.isReady()

    const world = useWorldStore()
    world.setRain(true)
    world.setTimeMode('night')

    const wrapper = mount(WorldAtmosphereLayer, {
      global: { plugins: [router] },
    })

    // Sprites pre-baked during mount
    expect(mockCtx.createRadialGradient).toHaveBeenCalled()
    vi.mocked(mockCtx.createRadialGradient).mockClear()
    vi.mocked(mockCtx.drawImage).mockClear()

    // Per-frame rain + night firefly rendering allocates zero radial gradients
    flushFrame(16)
    flushFrame(32)
    flushFrame(48)
    expect(mockCtx.createRadialGradient).toHaveBeenCalledTimes(0)
    expect(mockCtx.drawImage).toHaveBeenCalled()

    // Visibility change pauses rAF loop AND updates document.title
    setDocumentHidden(true)
    expect(rafCallbacks.size).toBe(0)
    await wrapper.vm.$nextTick()
    expect(document.title).toContain('温室里正下着细雨')

    // Return to foreground resumes loop
    setDocumentHidden(false)
    expect(rafCallbacks.size).toBe(1)

    // Zero-gravity mode: verify all getBoundingClientRect() reads occur before any style.transform writes
    const main = document.createElement('main')
    const events: string[] = []
    for (let i = 0; i < 4; i++) {
      const card = document.createElement('article')
      vi.spyOn(card, 'getBoundingClientRect').mockImplementation(() => {
        events.push(`read-${i}`)
        return {
          left: i * 100,
          top: 100,
          right: i * 100 + 80,
          bottom: 180,
          width: 80,
          height: 80,
          x: i * 100,
          y: 100,
          toJSON: () => ({}),
        } as DOMRect
      })
      let transformVal = ''
      Object.defineProperty(card.style, 'transform', {
        configurable: true,
        get: () => transformVal,
        set: (v: string) => {
          transformVal = v
          if (v) events.push(`write-${i}`)
        },
      })
      main.appendChild(card)
    }
    document.body.appendChild(main)

    world.setGravity(0)
    await wrapper.vm.$nextTick()
    events.length = 0
    flushFrame(64)

    const readIndices = events.map((e, idx) => (e.startsWith('read-') ? idx : -1)).filter((i) => i >= 0)
    const writeIndices = events.map((e, idx) => (e.startsWith('write-') ? idx : -1)).filter((i) => i >= 0)
    expect(readIndices).toHaveLength(4)
    expect(writeIndices).toHaveLength(4)
    expect(Math.max(...readIndices)).toBeLessThan(Math.min(...writeIndices))

    world.setGravity(1)
    wrapper.unmount()
  })

  it('GardenPhysicsCanvas gates its loop when WebGL is active outside god-ray/courtyard ranges and uses pre-baked lantern sprites', async () => {
    const world = useWorldStore()
    world.setWebglActive(true)

    const wrapper = mount(GardenPhysicsCanvas, {
      props: {
        progress: 0.05, // outside god rays [0.19..0.43], [0.85..1] and courtyard [0.64..0.83)
        pointerX: 0,
        pointerY: 0,
        reducedMotion: false,
        screenshotMode: false,
      },
    })

    // Loop must be asleep when WebGL is active and neither god rays nor courtyard need drawing
    expect(animationScheduler.getActiveTaskCount()).toBe(0)
    expect(rafCallbacks.size).toBe(0)

    vi.mocked(mockCtx.createRadialGradient).mockClear()
    vi.mocked(mockCtx.drawImage).mockClear()

    // Entering courtyard wakes the physics loop and draws lantern glow sprites without per-frame createRadialGradient
    await wrapper.setProps({ progress: 0.72 })
    expect(animationScheduler.getActiveTaskCount()).toBe(1)
    expect(rafCallbacks.size).toBe(1)

    flushFrame(16)
    flushFrame(32)
    expect(mockCtx.createRadialGradient).toHaveBeenCalledTimes(0)
    expect(mockCtx.drawImage).toHaveBeenCalled()

    // Leaving courtyard into inactive range clears canvas once and puts loop to sleep
    vi.mocked(mockCtx.clearRect).mockClear()
    await wrapper.setProps({ progress: 0.5 })
    expect(animationScheduler.getActiveTaskCount()).toBe(0)
    expect(rafCallbacks.size).toBe(0)
    expect(mockCtx.clearRect).toHaveBeenCalledTimes(1)

    // Further progress changes within inactive range do not re-clear or wake
    await wrapper.setProps({ progress: 0.55 })
    expect(mockCtx.clearRect).toHaveBeenCalledTimes(1)
    expect(rafCallbacks.size).toBe(0)

    // Disabling WebGL wakes fallback dust/petals loop
    world.setWebglActive(false)
    await wrapper.vm.$nextTick()
    expect(animationScheduler.getActiveTaskCount()).toBe(1)
    expect(rafCallbacks.size).toBe(1)

    wrapper.unmount()
  })

  it('GardenRoomBackdrop settles and stops scheduling frames when pointer rests', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/posts', component: { template: '<div />' } }],
    })
    await router.push('/posts')
    await router.isReady()

    const wrapper = mount(GardenRoomBackdrop, {
      global: { plugins: [router] },
    })

    // Starts asleep when pointer hasn't moved
    expect(animationScheduler.getActiveTaskCount()).toBe(0)
    expect(rafCallbacks.size).toBe(0)

    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 600, clientY: 300 }))
    expect(animationScheduler.getActiveTaskCount()).toBe(1)

    let frames = 0
    while (rafCallbacks.size > 0 && frames < 200) {
      frames += 1
      flushFrame(frames * 16)
    }

    expect(rafCallbacks.size).toBe(0)
    expect(animationScheduler.getActiveTaskCount()).toBe(0)

    wrapper.unmount()
  })
})
