import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import CursorFx from './CursorFx.vue'
import { animationScheduler } from '@/lib/animationScheduler'

describe('CursorFx (magnetic bounds caching & demand-driven idle sleep)', () => {
  let rafCallbacks: Map<number, FrameRequestCallback>
  let nextRafId: number

  function flushFrame(now = 16) {
    const entries = Array.from(rafCallbacks.entries())
    rafCallbacks.clear()
    for (const [, cb] of entries) {
      cb(now)
    }
  }

  beforeEach(() => {
    rafCallbacks = new Map()
    nextRafId = 1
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
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('caches magnetic target bounds on pointerover, reads zero layout inside render(), and refreshes on scroll/resize', () => {
    const btn = document.createElement('button')
    btn.textContent = 'Magnetic'
    document.body.appendChild(btn)

    let rectLeft = 100
    let rectTop = 100
    const getRectSpy = vi.spyOn(btn, 'getBoundingClientRect').mockImplementation(
      () =>
        ({
          left: rectLeft,
          top: rectTop,
          right: rectLeft + 80,
          bottom: rectTop + 36,
          width: 80,
          height: 36,
          x: rectLeft,
          y: rectTop,
          toJSON: () => ({}),
        }) as DOMRect,
    )

    const wrapper = mount(CursorFx, { attachTo: document.body })
    try {
      // Move pointer to button center and hover it
      document.dispatchEvent(new MouseEvent('pointermove', { clientX: 140, clientY: 118, bubbles: true }))
      btn.dispatchEvent(new MouseEvent('pointerover', { clientX: 140, clientY: 118, bubbles: true }))

      // One initial read during pointerover to measure & cache compact target bounds
      expect(getRectSpy).toHaveBeenCalledTimes(1)
      getRectSpy.mockClear()

      // Steady-state animation frames must NOT call getBoundingClientRect()
      for (let i = 0; i < 15; i++) {
        document.dispatchEvent(
          new MouseEvent('pointermove', { clientX: 140 + (i % 3), clientY: 118, bubbles: true }),
        )
        flushFrame(16 * (i + 1))
      }
      expect(getRectSpy).toHaveBeenCalledTimes(0)

      // Scroll refreshes cached bounds (button moves slightly, still within magnetic 36px margin)
      rectTop = 110
      window.dispatchEvent(new Event('scroll'))
      expect(getRectSpy).toHaveBeenCalledTimes(1)
      getRectSpy.mockClear()

      // Resize refreshes cached bounds
      rectLeft = 112
      window.dispatchEvent(new Event('resize'))
      expect(getRectSpy).toHaveBeenCalledTimes(1)
      getRectSpy.mockClear()

      // Subsequent frames still do not call getBoundingClientRect()
      flushFrame(300)
      expect(getRectSpy).toHaveBeenCalledTimes(0)
    } finally {
      wrapper.unmount()
    }
  })

  it('settles and stops scheduling animation frames within 1 second of resting, waking on pointer events', () => {
    const wrapper = mount(CursorFx, { attachTo: document.body })

    // Initially asleep before pointer enters
    expect(animationScheduler.getActiveTaskCount()).toBe(0)
    expect(rafCallbacks.size).toBe(0)

    // First pointer move places cursor and wakes loop
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 200, clientY: 200, bubbles: true }))
    expect(rafCallbacks.size).toBe(1)

    // Second move far away starts spring catch-up
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 500, clientY: 400, bubbles: true }))
    let frames = 0
    while (rafCallbacks.size > 0 && frames < 60) {
      frames += 1
      flushFrame(frames * 16)
    }

    // Must settle well within 60 frames (1 second at 60fps)
    expect(frames).toBeLessThan(60)
    expect(rafCallbacks.size).toBe(0)
    expect(animationScheduler.getActiveTaskCount()).toBe(0)

    // Wakes on pointerdown/pointerup and settles cleanly
    document.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
    expect(rafCallbacks.size).toBe(1)
    flushFrame(1000)
    expect(rafCallbacks.size).toBe(0)

    document.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
    expect(rafCallbacks.size).toBe(1)
    flushFrame(1016)
    expect(rafCallbacks.size).toBe(0)

    wrapper.unmount()
  })
})
