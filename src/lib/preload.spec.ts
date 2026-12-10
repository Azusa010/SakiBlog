/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  CRITICAL_FONTS,
  HERO_COVER_IMAGE,
  HERO_SIZES,
  HERO_SRCSET,
  preloadCriticalFonts,
  preloadHeroImage,
} from './preload'

const links = () => [...document.head.querySelectorAll('link[rel="preload"]')]

describe('preload', () => {
  beforeEach(() => links().forEach((el) => el.remove()))

  it('预取的字体文件都在 fonts.css 里(重新抓取字体后哈希会变,需同步)', () => {
    const css: string = readFileSync(
      resolve(import.meta.dirname, '../../public/fonts/fonts.css'),
      'utf8',
    )
    for (const href of CRITICAL_FONTS) expect(css).toContain(href.slice('/fonts/'.length))
  })

  it('预取首屏图时与 <img> 用同一套路径,否则缓存对不上', () => {
    preloadHeroImage()
    const link = links()[0]!
    expect(link.getAttribute('as')).toBe('image')
    expect(link.getAttribute('href')).toBe(HERO_COVER_IMAGE)
    expect(link.getAttribute('imagesrcset')).toBe(HERO_SRCSET)
    expect(link.getAttribute('imagesizes')).toBe(HERO_SIZES)
  })

  it('字体预取带 crossorigin,与 @font-face 的匿名 CORS 请求一致才能命中', () => {
    preloadCriticalFonts()
    const fontLinks = links()
    expect(fontLinks).toHaveLength(CRITICAL_FONTS.length)
    for (const link of fontLinks) {
      expect(link.getAttribute('as')).toBe('font')
      expect(link.getAttribute('crossorigin')).toBe('anonymous')
    }
  })
})
