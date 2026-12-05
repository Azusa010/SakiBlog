import type { Directive } from 'vue'
import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'
import SplitText from 'gsap/SplitText'

type SplitElement = HTMLElement & { __splitRevert?: () => void }

/**
 * v-split:标题按行遮罩揭幕——词从行框下缘升起,行外看不见。
 * 默认滚到视口时播放一次;`v-split:now` 挂载后立即播放(首屏 hero)。
 * autoSplit 会在字体加载完成或宽度变化时重新切分,并沿用原动画进度,不会重播。
 * 只在视图里局部注册(不进 main.ts):GSAP 不能进入口包,否则推迟首绘。
 * 插件注册放在 mounted 里(可重复调用),模块顶层不留副作用。
 * 减少动效、没有 matchMedia 的环境(jsdom)不启用。
 */
export const vSplit: Directive<SplitElement> = {
  mounted(el, binding) {
    if (typeof matchMedia !== 'function') return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return

    gsap.registerPlugin(ScrollTrigger, SplitText)
    const now = binding.arg === 'now'
    const split = SplitText.create(el, {
      type: 'lines,words',
      mask: 'lines',
      autoSplit: true,
      onSplit: (self) =>
        gsap.from(self.words, {
          yPercent: 115,
          duration: 1.3,
          ease: 'power4.out',
          stagger: 0.05,
          delay: now ? 0.35 : 0,
          scrollTrigger: now ? undefined : { trigger: el, start: 'top 88%', once: true },
        }),
    })
    el.__splitRevert = () => split.revert()
  },
  unmounted(el) {
    el.__splitRevert?.()
    delete el.__splitRevert
  },
}
