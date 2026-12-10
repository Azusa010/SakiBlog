/**
 * 启动期预取。SPA 要等入口脚本执行完才开始渲染,首屏资源因此比静态站晚一大截才发起请求;
 * 这里在应用挂载前(入口脚本已下载完,不会和它抢带宽)把首屏要用到的东西提前拉进缓存。
 */

import { LAYERS, layerSizes, layerSrc, layerSrcset } from './layers'

// 首页首屏大图。放在 public/layers/ 下用稳定路径,让 <img> 与预取引用同一候选。
// 三档由浏览器按 stage-canvas 的实际宽和 DPR 选:1366/1440 级桌面通常拿 1920,
// 1920 级桌面和高 DPR 设备会拿 3840,portrait 手机按 16:9 stage 宽度选择。
// 首屏不再默认抢所有 3840 图,其余图层在首屏完成后逐张放行。
export const HERO_COVER_IMAGE = layerSrc(LAYERS.s1Scene)
export const HERO_SRCSET = layerSrcset(LAYERS.s1Scene)
export const HERO_SIZES = layerSizes(LAYERS.s1Scene)

// 首屏用到的四个字体文件(latin 子集),必须与 public/fonts/fonts.css 一致,由 preload.spec.ts 把关。
export const CRITICAL_FONTS = [
  '/fonts/2fed1d-co3bmX5slCNuHLi8bLeY9MK7whWMhyjYqXtK.woff2', // Cormorant Garamond · 标题
  '/fonts/143e88-SlGUmQSNjdsmc35JDF1K5GR1SDk.woff2', // EB Garamond
  '/fonts/75a73b-SlGFmQSNjdsmc35JDF1K5GRwUjcdlttVFm-rI7e8QL99U6g.woff2', // EB Garamond Italic
  '/fonts/e09adc-gyByhwUxId8gMEwcGFU.woff2', // Geist · 正文
] as const

function preload(attrs: Record<string, string>): void {
  const link = document.createElement('link')
  link.rel = 'preload'
  for (const [name, value] of Object.entries(attrs)) link.setAttribute(name, value)
  document.head.append(link)
}

/**
 * LCP 图比静态站晚一个脚本执行周期才发请求;用相同的资源地址预取,把这段等待从关键路径上去掉。
 */
export function preloadHeroImage(): void {
  preload({
    as: 'image',
    fetchpriority: 'high',
    href: HERO_COVER_IMAGE,
    imagesrcset: HERO_SRCSET,
    imagesizes: HERO_SIZES,
  })
}

/**
 * font-display: swap 下文字先以后备字体画出、字体到达后再重画;慢网上要等好几秒,
 * 最大内容绘制的时间点会被拖到字体到达那一刻。字体请求只在布局用到时才发出(即挂载之后),
 * 这里提前到挂载前。
 */
export function preloadCriticalFonts(): void {
  for (const href of CRITICAL_FONTS)
    preload({ as: 'font', type: 'font/woff2', crossorigin: 'anonymous', href })
}
