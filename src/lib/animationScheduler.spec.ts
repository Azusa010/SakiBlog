import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAnimationScheduler } from './animationScheduler'

function setDocumentHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('animationScheduler', () => {
  let rafCallbacks: Map<number, FrameRequestCallback>
  let nextRafId: number
  let rafSpy: ReturnType<typeof vi.fn<(cb: FrameRequestCallback) => number>>
  let cancelRafSpy: ReturnType<typeof vi.fn<(id: number) => void>>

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
    rafSpy = vi.fn<(cb: FrameRequestCallback) => number>((cb: FrameRequestCallback) => {
      const id = nextRafId++
      rafCallbacks.set(id, cb)
      return id
    })
    cancelRafSpy = vi.fn<(id: number) => void>((id: number) => {
      rafCallbacks.delete(id)
    })
    vi.stubGlobal('requestAnimationFrame', rafSpy)
    vi.stubGlobal('cancelAnimationFrame', cancelRafSpy)
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    })
  })

  afterEach(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    })
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('registers a single document visibilitychange listener and cleans it up when all tasks dispose', () => {
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    const scheduler = createAnimationScheduler()

    const t1 = scheduler.register(() => true)
    const t2 = scheduler.register(() => true)
    const t3 = scheduler.register(() => true, { immediate: false })

    const visAdds = addSpy.mock.calls.filter(([ev]) => ev === 'visibilitychange')
    expect(visAdds).toHaveLength(1)

    t1.dispose()
    t2.dispose()
    expect(removeSpy.mock.calls.filter(([ev]) => ev === 'visibilitychange')).toHaveLength(0)

    t3.dispose()
    expect(removeSpy.mock.calls.filter(([ev]) => ev === 'visibilitychange')).toHaveLength(1)
    expect(scheduler.getRegisteredTaskCount()).toBe(0)
    expect(scheduler.getActiveTaskCount()).toBe(0)
  })

  it('pauses all registered callbacks when tab is hidden and resumes only active ones when visible', () => {
    const scheduler = createAnimationScheduler()
    const activeCb = vi.fn<() => boolean>(() => true)
    const pausedCb = vi.fn<() => boolean>(() => true)

    const activeTask = scheduler.register(activeCb, { immediate: true })
    const pausedTask = scheduler.register(pausedCb, { immediate: false })

    expect(rafCallbacks.size).toBe(1)
    flushFrame(16)
    expect(activeCb).toHaveBeenCalledTimes(1)
    expect(pausedCb).toHaveBeenCalledTimes(0)

    // Hide tab -> cancels pending rAF and executes zero callbacks
    setDocumentHidden(true)
    expect(rafCallbacks.size).toBe(0)
    expect(cancelRafSpy).toHaveBeenCalled()

    // Even attempting to wake while hidden must not schedule rAF
    activeTask.wake()
    expect(rafCallbacks.size).toBe(0)

    // Return to foreground -> resumes activeTask only, not pausedTask
    setDocumentHidden(false)
    expect(rafCallbacks.size).toBe(1)
    flushFrame(32)
    expect(activeCb).toHaveBeenCalledTimes(2)
    expect(pausedCb).toHaveBeenCalledTimes(0)

    activeTask.dispose()
    pausedTask.dispose()
  })

  it('supports demand-driven idle sleep when callback returns false and wakes on trigger', () => {
    const scheduler = createAnimationScheduler()
    let remaining = 3
    const cb = vi.fn<() => boolean>(() => {
      remaining -= 1
      return remaining > 0
    })

    const task = scheduler.register(cb, { immediate: false })
    expect(rafCallbacks.size).toBe(0)
    expect(task.isActive()).toBe(false)

    // Wake and run until settled
    task.wake()
    expect(task.isActive()).toBe(true)
    expect(rafCallbacks.size).toBe(1)

    flushFrame(16)
    flushFrame(32)
    flushFrame(48)
    expect(cb).toHaveBeenCalledTimes(3)
    expect(task.isActive()).toBe(false)
    expect(rafCallbacks.size).toBe(0)

    // Subsequent frame flushes do nothing
    flushFrame(64)
    expect(cb).toHaveBeenCalledTimes(3)

    // Wake again on new trigger
    remaining = 1
    task.wake()
    expect(rafCallbacks.size).toBe(1)
    flushFrame(80)
    expect(cb).toHaveBeenCalledTimes(4)
    expect(task.isActive()).toBe(false)
    expect(rafCallbacks.size).toBe(0)

    task.dispose()
  })
})
