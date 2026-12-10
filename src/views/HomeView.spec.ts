import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import HomeView from './HomeView.vue'

vi.mock('@/api/posts', () => ({
  fetchPosts: vi.fn(async () => ({
    items: [
      {
        id: 1,
        title: 'Building a Botanical WebGL Stage',
        summary: 'Layered depth notes',
        published_at: '2026-12-01T08:00:00Z',
        category: null,
        tags: [],
      },
    ],
    total: 1,
    page: 1,
    page_size: 5,
  })),
}))

describe('HomeView (Gardencore 4K Multi-Plane Parallax)', () => {
  let router: ReturnType<typeof createRouter>

  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    )
    setActivePinia(createPinia())
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: HomeView },
        { path: '/posts', component: { template: '<div>Posts</div>' } },
        { path: '/posts/:id', component: { template: '<div>PostDetail</div>' } },
        { path: '/projects', component: { template: '<div>Projects</div>' } },
        { path: '/projects/:id', component: { template: '<div>ProjectDetail</div>' } },
        { path: '/about', component: { template: '<div>About</div>' } },
      ],
    })
  })

  afterEach(() => {
    window.history.replaceState({}, '', '/')
    vi.unstubAllGlobals()
  })

  it('renders Z-sandwiched cover title SAKI with corner header hidden at p = 0', async () => {
    window.history.replaceState({}, '', '/?p=0&screenshot=1')
    const wrapper = mount(HomeView, {
      global: { plugins: [router] },
    })
    await flushPromises()

    const title = wrapper.find('h1.cover-title')
    expect(title.exists()).toBe(true)
    expect(title.text()).toBe('SAKI')

    const header = wrapper.find('.corner-header')
    expect(header.classes()).not.toContain('is-visible')
    expect(header.attributes('inert')).toBeDefined()

    // Beat 0 renders all three depth planes and the live floral growth canvas
    expect(wrapper.find('canvas.botanical-growth-canvas').exists()).toBe(true)
    expect(wrapper.find('img[src="/layers/s1-scene-3840.webp"]').exists()).toBe(true)
    expect(wrapper.find('img[src="/layers/s1-mid-3840.webp"]').exists()).toBe(true)
    expect(wrapper.find('img[src="/layers/s1-near-3840.webp"]').exists()).toBe(true)
  })

  it('reveals corner header and Glasshouse chapter at p = 0.30', async () => {
    window.history.replaceState({}, '', '/?p=0.30&screenshot=1')
    const wrapper = mount(HomeView, {
      global: { plugins: [router] },
    })
    await flushPromises()

    const header = wrapper.find('.corner-header')
    expect(header.classes()).toContain('is-visible')
    expect(wrapper.text()).toContain('Software grown like a walled garden')
  })

  it('renders Finale terrace copy and actions at p = 0.95', async () => {
    window.history.replaceState({}, '', '/?p=0.95&screenshot=1')
    const wrapper = mount(HomeView, {
      global: { plugins: [router] },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Step through the terrace gate')
    expect(wrapper.find('a[href="/posts"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/projects"]').exists()).toBe(true)
    expect(wrapper.findAll('dialog.garden-dialog')).toHaveLength(3)
  })
})
