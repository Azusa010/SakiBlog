/**
 * 首页视差图层的单一事实来源。
 *
 * 每张图在 public/layers/ 下有三个宽度档(1280 / 1920 / 3840,均为 16:9),
 * 由 <img srcset> 交给浏览器按视口宽和 DPR 挑,首屏只下载当前屏幕真正需要的那一档。
 * 档位由 scripts/optimize-layers.sh 从 3840 原图统一生成。
 */

export const LAYER_WIDTHS = [1280, 1920, 3840] as const

export type LayerWidth = (typeof LAYER_WIDTHS)[number]

export const LAYERS = {
  s1Scene: 's1-scene',
  s1Mid: 's1-mid',
  s1Near: 's1-near',
  s2Scene: 's2-scene',
  s2Mid: 's2-mid',
  s2Near: 's2-near',
  t2Pillar: 't2-wipe-pillar',
  s3Scene: 's3-scene',
  s3Mid: 's3-mid',
  s3Near: 's3-near',
  t3Ledge: 't3-wipe-ledge',
  s4Scene: 's4-scene',
  s4Mid: 's4-mid',
  s4Near: 's4-near',
  t4Left: 't4-door-left',
  t4Right: 't4-door-right',
  s5Scene: 's5-scene',
  s5Mid: 's5-mid',
  s5Near: 's5-near',
} as const

export type LayerName = (typeof LAYERS)[keyof typeof LAYERS]

export function layerSrc(name: LayerName, width: LayerWidth = 1920): string {
  return `/layers/${name}-${width}.webp`
}

export function layerSrcset(name: LayerName): string {
  return LAYER_WIDTHS.map((width) => `${layerSrc(name, width)} ${width}w`).join(', ')
}

/**
 * 不走 <img srcset> 的地方(WebGL 纹理)按同样的规则手动挑档:
 * 取第一个不小于实际所需像素宽的档位。与浏览器的挑法一致,才能命中 <img> 已经下好的那份缓存。
 */
export function pickLayerWidth(requiredPx: number): LayerWidth {
  return LAYER_WIDTHS.find((width) => width >= requiredPx) ?? LAYER_WIDTHS[LAYER_WIDTHS.length - 1]!
}

/**
 * stage-canvas 的实际宽度:横屏是 105vw,窄屏会按 16:9 高度撑到 105% 的宽度。
 * 用同一公式给所有图层,否则 portrait 手机会拿到 1280 图却把它放大到约 1575 CSS px。
 */
export const STAGE_SIZES = '(max-aspect-ratio: 16/9) calc(100dvh * 16 / 9 * 1.05), 105vw'

/** 内页 backdrop 是 object-fit: cover,但没有首页 stage 的 1.05 扩展。 */
export const COVER_SIZES = '(max-aspect-ratio: 16/9) calc(100dvh * 16 / 9), 100vw'

export function layerSizes(_name: LayerName): string {
  return STAGE_SIZES
}

export function coverSizes(): string {
  return COVER_SIZES
}

export function stageRequiredPixels(
  viewportWidth: number,
  viewportHeight: number,
  dpr: number,
): number {
  return Math.max(viewportWidth, viewportHeight * (16 / 9)) * 1.05 * Math.max(1, dpr)
}

/** scene activation thresholds live here so releaseAt cannot drift past them silently. */
export const SCENE_ACTIVATION_PROGRESS = {
  s2: 0.195,
  s3: 0.38,
  s4: 0.6,
  s5: 0.85,
} as const

/** 首屏三层:封面本身,以及压在前面、和它同一帧出现的前景。只有它们随首屏请求。 */
export const FIRST_SCREEN_LAYERS: readonly LayerName[] = [
  LAYERS.s1Scene,
  LAYERS.s1Mid,
  LAYERS.s1Near,
]

/**
 * 首屏之后按场景分组的放行计划。后台预热顺着它逐张走;
 * 用户滚得比预热快时,进度越过 releaseAt 就把整组直接放行,不让他看到空白。
 * 擦除层紧跟它要遮的那一幕,滚到转场时遮罩已经就位,不会先露一帧下一场景再被盖上。
 */
export const LAYER_GROUPS = [
  {
    releaseAt: 0.1,
    layers: [LAYERS.s2Scene, LAYERS.s2Mid, LAYERS.s2Near, LAYERS.t2Pillar],
  },
  {
    releaseAt: 0.3,
    layers: [LAYERS.s3Scene, LAYERS.s3Mid, LAYERS.s3Near, LAYERS.t3Ledge],
  },
  {
    releaseAt: 0.52,
    layers: [LAYERS.s4Scene, LAYERS.s4Mid, LAYERS.s4Near, LAYERS.t4Left, LAYERS.t4Right],
  },
  {
    releaseAt: 0.72,
    layers: [LAYERS.s5Scene, LAYERS.s5Mid, LAYERS.s5Near],
  },
] as const

/** 后台预热顺序:按场景逐张,而不是一组一组。 */
export const WARM_ORDER: readonly LayerName[] = LAYER_GROUPS.flatMap((group) => group.layers)
