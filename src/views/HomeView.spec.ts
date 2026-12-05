import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import HomeView from './HomeView.vue'

// 首页的收尾索引自己请求文章接口,单独在 HomeBridge.spec.ts 里测;这里用桩替掉,不发真实请求
const HomeBridge = { template: '<div class="home-bridge-stub" />' }

describe('HomeView (Editorial Layout & Blue Melancholy)', () => {
  let router: ReturnType<typeof createRouter>

  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn<
        (query: string) => {
          matches: boolean
          media: string
          onchange: null
          addListener: () => void
          removeListener: () => void
          addEventListener: () => void
          removeEventListener: () => void
          dispatchEvent: () => void
        }
      >((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn<() => void>(),
        removeListener: vi.fn<() => void>(),
        addEventListener: vi.fn<() => void>(),
        removeEventListener: vi.fn<() => void>(),
        dispatchEvent: vi.fn<() => void>(),
      })),
    )
    setActivePinia(createPinia())
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: HomeView },
        { path: '/posts', component: { template: '<div>Posts</div>' } },
        { path: '/projects', component: { template: '<div>Projects</div>' } },
        { path: '/about', component: { template: '<div>About</div>' } },
      ],
    })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('renders editorial typography, volume label, and explore notes link', async () => {
    const wrapper = mount(HomeView, {
      global: {
        plugins: [router],
        stubs: {
          HomeBridge,
        },
      },
    })

    await flushPromises()

    // Editorial Volume & Heading
    expect(wrapper.text()).toContain('Volume IV — Serenity')
    // 大标题被 SplitText 切成行与词(词之间不留空白节点),原文完整保留在 aria-label 上
    const heroTitle = wrapper.find('h1')
    expect(heroTitle.attributes('aria-label')).toBe('Into the Blue.')
    expect(heroTitle.text()).toBe('Into theBlue.')

    // Editorial Description
    expect(wrapper.text()).toContain('Quiet observations on design')

    // Explore Notes CTA
    const exploreLink = wrapper.find('a')
    expect(exploreLink.exists()).toBe(true)
    expect(exploreLink.text()).toContain('Explore Notes')

    // Right Column Image Wrapper & Overlay
    expect(wrapper.find('.gs-hero-img-wrap').exists()).toBe(true)
    expect(wrapper.find('.melancholy-overlay').exists()).toBe(true)
  })

  it('renders mood videos and gallery imagery', async () => {
    const wrapper = mount(HomeView, {
      global: {
        plugins: [router],
        stubs: {
          HomeBridge,
        },
      },
    })
    await flushPromises()

    expect(wrapper.findAll('.pan-panel video')).toHaveLength(4)
    expect(wrapper.findAll('.perspective-card img')).toHaveLength(3)
    expect(wrapper.findAll('.plx-el img')).toHaveLength(5)
    expect(wrapper.find('.perspective-card img').attributes('src')).toBe('/images/semr62rBJO0.webp')

    // 视频滚到面板居中才取流:挂载后不带 src,只留 data-src,由懒加载的海报垫在下面
    const video = wrapper.find('.pan-panel video')
    expect(video.attributes('src')).toBeUndefined()
    expect(video.attributes('data-src')).toContain('/videos/')
    expect(video.attributes('preload')).toBe('none')
    expect(wrapper.find('.pan-panel img').attributes('loading')).toBe('lazy')

    // 3D 隧道:perspective 只作用于直接子元素,卡片要有景深,内层必须 preserve-3d(且不能再裁切,裁切交给外层)
    const tunnel = wrapper.find('#perspective-section')
    expect(tunnel.classes()).toContain('overflow-clip')
    expect(tunnel.find('div').classes()).toContain('[transform-style:preserve-3d]')
  })

  it('contains gs-hero-el stagger animation classes and image wrapper', async () => {
    const wrapper = mount(HomeView, {
      global: {
        plugins: [router],
        stubs: {
          HomeBridge,
        },
      },
    })
    await flushPromises()

    // 眉题、简介、入口三处走 gs-hero-el 错峰入场;大标题改由 v-split 逐行揭幕
    const animatedEls = wrapper.findAll('.gs-hero-el')
    expect(animatedEls.length).toBeGreaterThanOrEqual(3)

    const imgWrap = wrapper.find('.gs-hero-img-wrap')
    expect(imgWrap.exists()).toBe(true)
  })
})
