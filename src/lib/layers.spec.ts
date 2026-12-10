/// <reference types="node" />
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  FIRST_SCREEN_LAYERS,
  LAYERS,
  LAYER_GROUPS,
  LAYER_WIDTHS,
  WARM_ORDER,
  coverSizes,
  SCENE_ACTIVATION_PROGRESS,
  layerSizes,
  layerSrc,
  layerSrcset,
  pickLayerWidth,
  stageRequiredPixels,
} from './layers'

describe('layers', () => {
  it('每一层都有三档文件落在 public/layers 下(缺档会让大屏回退到模糊的 1280)', () => {
    const dir = resolve(import.meta.dirname, '../../public/layers')
    for (const name of Object.values(LAYERS)) {
      for (const width of LAYER_WIDTHS) {
        expect(existsSync(resolve(dir, `${name}-${width}.webp`)), `${name}-${width}.webp`).toBe(
          true,
        )
      }
    }
  })

  it('首屏三层不参与后台预热,否则同一张图会被放行两次', () => {
    for (const name of FIRST_SCREEN_LAYERS) expect(WARM_ORDER).not.toContain(name)
    expect(new Set(WARM_ORDER).size).toBe(WARM_ORDER.length)
  })

  it('预热顺序覆盖除首屏之外的所有层', () => {
    const expected = Object.values(LAYERS).filter((name) => !FIRST_SCREEN_LAYERS.includes(name))
    expect([...WARM_ORDER].sort()).toEqual([...expected].sort())
  })

  it('放行阈值随场景单调递增', () => {
    const thresholds = LAYER_GROUPS.map((group) => group.releaseAt)
    for (let i = 1; i < thresholds.length; i++) {
      expect(thresholds[i]!).toBeGreaterThan(thresholds[i - 1]!)
    }
  })

  it('生成默认 1920 的 src 与三档 srcset', () => {
    expect(layerSrc(LAYERS.s1Scene)).toBe('/layers/s1-scene-1920.webp')
    expect(layerSrcset(LAYERS.s1Scene)).toBe(
      '/layers/s1-scene-1280.webp 1280w, /layers/s1-scene-1920.webp 1920w, /layers/s1-scene-3840.webp 3840w',
    )
  })

  it('所有图层使用 stage-canvas 的实际宽度提示,内页 cover 使用 object-fit 宽度提示', () => {
    expect(layerSizes(LAYERS.s1Near)).toBe(
      '(max-aspect-ratio: 16/9) calc(100dvh * 16 / 9 * 1.05), 105vw',
    )
    expect(layerSizes(LAYERS.s1Scene)).toBe(layerSizes(LAYERS.t2Pillar))
    expect(coverSizes()).toBe('(max-aspect-ratio: 16/9) calc(100dvh * 16 / 9), 100vw')
  })

  it('每个场景都在图层放行后才激活', () => {
    const releases = LAYER_GROUPS.map((group) => group.releaseAt)
    const activations = Object.values(SCENE_ACTIVATION_PROGRESS)
    expect(releases.every((release, index) => release < activations[index]!)).toBe(true)
  })

  it('stage 宽度公式覆盖 portrait 和 retina 的实际像素', () => {
    expect(stageRequiredPixels(390, 844, 3)).toBeCloseTo(4726.4)
    expect(stageRequiredPixels(1440, 900, 1)).toBeCloseTo(1680)
  })
})

describe('pickLayerWidth', () => {
  it('取第一个不小于所需像素的档位,和浏览器挑 srcset 的口径一致', () => {
    expect(pickLayerWidth(390 * 3 * 1.2)).toBe(1920) // 手机 3x
    expect(pickLayerWidth(1000)).toBe(1280)
    expect(pickLayerWidth(1440 * 1.2)).toBe(1920) // 常规桌面
    expect(pickLayerWidth(1440 * 2 * 1.2)).toBe(3840) // 视网膜桌面
  })

  it('超过最大档时封顶在 3840,不会返回不存在的文件', () => {
    expect(pickLayerWidth(10_000)).toBe(3840)
  })
})
