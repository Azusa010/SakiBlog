import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import HomeView from './HomeView.vue'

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
          FullscreenScenicStage: true,
          ParticleMountain: true,
        },
      },
    })

    await flushPromises()

    // Editorial Volume & Heading
    expect(wrapper.text()).toContain('Volume IV — Serenity')
    expect(wrapper.text()).toContain('Into the')
    expect(wrapper.text()).toContain('Blue.')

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
          FullscreenScenicStage: true,
          ParticleMountain: true,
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
  })

  it('contains gs-hero-el stagger animation classes and image wrapper', async () => {
    const wrapper = mount(HomeView, {
      global: {
        plugins: [router],
        stubs: {
          FullscreenScenicStage: true,
          ParticleMountain: true,
        },
      },
    })
    await flushPromises()

    const animatedEls = wrapper.findAll('.gs-hero-el')
    expect(animatedEls.length).toBeGreaterThanOrEqual(4)

    const imgWrap = wrapper.find('.gs-hero-img-wrap')
    expect(imgWrap.exists()).toBe(true)
  })
})
