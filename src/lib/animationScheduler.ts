import { getCurrentInstance, onBeforeUnmount } from 'vue'

export type AnimationFrameCallback = (now: number) => boolean | void

export interface AnimationTaskOptions {
  /**
   * Whether the task should start active immediately upon registration.
   * Defaults to `true`. Pass `false` for demand-driven tasks that wake on events.
   */
  immediate?: boolean
}

export interface AnimationTaskHandle {
  start: () => void
  wake: () => void
  pause: () => void
  stop: () => void
  isActive: () => boolean
  dispose: () => void
}

export interface AnimationScheduler {
  register: (callback: AnimationFrameCallback, options?: AnimationTaskOptions) => AnimationTaskHandle
  onVisibilityChange: (listener: (hidden: boolean) => void) => () => void
  isHidden: () => boolean
  getActiveTaskCount: () => number
  getRegisteredTaskCount: () => number
}

interface InternalTask {
  callback: AnimationFrameCallback
  active: boolean
  disposed: boolean
}

export function createAnimationScheduler(): AnimationScheduler {
  const allTasks = new Set<InternalTask>()
  const activeTasks = new Set<InternalTask>()
  const visibilityListeners = new Set<(hidden: boolean) => void>()

  let rafId: number | null = null
  let visibilityAttached = false

  function isHidden(): boolean {
    return typeof document !== 'undefined' && Boolean(document.hidden)
  }

  function cancelMasterLoop() {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId)
    }
    rafId = null
  }

  function scheduleMasterLoop() {
    if (rafId !== null) return
    if (activeTasks.size === 0 || isHidden()) return
    if (typeof requestAnimationFrame !== 'function') return
    rafId = requestAnimationFrame(step)
  }

  function step(now: number) {
    rafId = null
    if (isHidden() || activeTasks.size === 0) return

    const snapshot = Array.from(activeTasks)
    for (const task of snapshot) {
      if (task.disposed || !task.active) continue
      const keepRunning = task.callback(now)
      if (keepRunning === false) {
        task.active = false
        activeTasks.delete(task)
      }
    }

    if (activeTasks.size > 0 && !isHidden()) {
      scheduleMasterLoop()
    }
  }

  function handleVisibilityChange() {
    const hidden = isHidden()
    if (hidden) {
      cancelMasterLoop()
    } else if (activeTasks.size > 0) {
      scheduleMasterLoop()
    }

    for (const listener of Array.from(visibilityListeners)) {
      listener(hidden)
    }
  }

  function syncVisibilityListener() {
    if (typeof document === 'undefined') return
    const needsListener = allTasks.size > 0 || visibilityListeners.size > 0
    if (needsListener && !visibilityAttached) {
      document.addEventListener('visibilitychange', handleVisibilityChange)
      visibilityAttached = true
    } else if (!needsListener && visibilityAttached) {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      visibilityAttached = false
    }
  }

  function register(
    callback: AnimationFrameCallback,
    options?: AnimationTaskOptions,
  ): AnimationTaskHandle {
    const immediate = options?.immediate ?? true
    const task: InternalTask = {
      callback,
      active: false,
      disposed: false,
    }

    allTasks.add(task)
    syncVisibilityListener()

    const start = () => {
      if (task.disposed) return
      if (!task.active) {
        task.active = true
        activeTasks.add(task)
      }
      scheduleMasterLoop()
    }

    const pause = () => {
      if (!task.active) return
      task.active = false
      activeTasks.delete(task)
      if (activeTasks.size === 0) {
        cancelMasterLoop()
      }
    }

    const dispose = () => {
      if (task.disposed) return
      task.disposed = true
      task.active = false
      activeTasks.delete(task)
      allTasks.delete(task)
      if (activeTasks.size === 0) {
        cancelMasterLoop()
      }
      syncVisibilityListener()
    }

    if (immediate) {
      start()
    }

    return {
      start,
      wake: start,
      pause,
      stop: pause,
      isActive: () => task.active && !task.disposed,
      dispose,
    }
  }

  function onVisibilityChange(listener: (hidden: boolean) => void): () => void {
    visibilityListeners.add(listener)
    syncVisibilityListener()
    return () => {
      visibilityListeners.delete(listener)
      syncVisibilityListener()
    }
  }

  return {
    register,
    onVisibilityChange,
    isHidden,
    getActiveTaskCount: () => activeTasks.size,
    getRegisteredTaskCount: () => allTasks.size,
  }
}

export const animationScheduler = createAnimationScheduler()

export function useAnimationFrame(
  callback: AnimationFrameCallback,
  options?: AnimationTaskOptions,
): AnimationTaskHandle {
  const handle = animationScheduler.register(callback, options)
  if (getCurrentInstance()) {
    onBeforeUnmount(() => {
      handle.dispose()
    })
  }
  return handle
}
