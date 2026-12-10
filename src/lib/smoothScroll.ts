import Lenis from 'lenis'

/**
 * 惯性平滑滚动(Awwwards 手感基建,约 4KB)。
 * lenis 以 rAF 驱动原生滚动位置,因此 CSS scroll-timeline /
 * IntersectionObserver / position: fixed 均不受影响。
 * prefers-reduced-motion 时不启用,保持原生滚动。
 */
let lenis: Lenis | null = null

export function initSmoothScroll(): void {
  if (lenis) return
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    if (params.has('screenshot') || params.has('p') || params.has('reducedMotion')) {
      return
    }
  }
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }
  lenis = new Lenis({
    autoRaf: true,
    lerp: 0.085,
    wheelMultiplier: 0.95,
    smoothWheel: true,
  })
}

export function scrollToTop(): void {
  if (lenis) {
    lenis.scrollTo(0, { duration: 1.2 })
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

export function scrollToTopImmediate(): void {
  if (lenis) {
    lenis.scrollTo(0, { immediate: true, force: true })
  }
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    try {
      window.scrollTo(0, 0)
    } catch {
      /* JSDOM 等测试环境未实现 scrollTo 时忽略 */
    }
  }
}

export function scrollToElement(el: HTMLElement): void {
  if (lenis) {
    lenis.scrollTo(el, { offset: -80, duration: 1.1 })
  } else {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}
