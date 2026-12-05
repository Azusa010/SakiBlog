import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { fetchPosts, type PostList, type PostSummary } from '@/api/posts'
import HomeBridge from './HomeBridge.vue'

vi.mock('@/api/posts', () => ({
  fetchPosts: vi.fn<() => Promise<PostList>>(),
}))

const post = (id: number, title: string): PostSummary => ({
  id,
  title,
  summary: '',
  cover_image: null,
  reading_minutes: 1,
  published_at: '2026-03-01T10:00:00',
  category: { id: 1, name: '技术' },
  tags: [],
})

async function mountBridge(): Promise<ReturnType<typeof mount>> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/posts', component: { template: '<div />' } },
      { path: '/posts/:id', component: { template: '<div />' } },
      { path: '/projects', component: { template: '<div />' } },
      { path: '/projects/:id', component: { template: '<div />' } },
    ],
  })
  router.push('/')
  await router.isReady()
  return mount(HomeBridge, {
    global: {
      plugins: [router],
      directives: { reveal: () => {}, split: () => {} },
    },
  })
}

describe('HomeBridge', () => {
  it('lists the latest notes next to selected works, with shared-element names for the title flight', async () => {
    vi.mocked(fetchPosts).mockResolvedValue({
      items: [post(1, '第一篇'), post(2, '第二篇')],
      total: 2,
      page: 1,
      page_size: 4,
    })
    const wrapper = await mountBridge()
    await flushPromises()

    expect(fetchPosts).toHaveBeenCalledWith(1, 4)
    expect(wrapper.text()).toContain('To be continued')

    const rows = wrapper.findAll('a.row')
    // 2 篇笔记 + 4 件作品
    expect(rows).toHaveLength(6)
    expect(rows[0]!.attributes('href')).toBe('/posts/1')
    expect(rows[0]!.find('.row-title').attributes('style')).toContain('post-title-1')
    expect(rows[0]!.text()).toContain('2026-03-01')
    expect(rows[2]!.find('.row-title').attributes('style')).toContain('project-title-sakiblog')
    expect(rows[5]!.attributes('href')).toBe('/projects/saki-vault')
  })

  it('ends gracefully when there are no notes yet', async () => {
    vi.mocked(fetchPosts).mockResolvedValue({ items: [], total: 0, page: 1, page_size: 4 })
    const wrapper = await mountBridge()
    await flushPromises()

    expect(wrapper.text()).toContain('第一篇笔记还在装订')
    expect(wrapper.findAll('a.row')).toHaveLength(4)
    expect(wrapper.find('a[href="/posts"]').exists()).toBe(true)
  })

  it('still shows the works when the notes API fails', async () => {
    vi.mocked(fetchPosts).mockRejectedValue(new Error('boom'))
    const wrapper = await mountBridge()
    await flushPromises()

    expect(wrapper.text()).toContain('笔记暂时取不到')
    expect(wrapper.findAll('a.row')).toHaveLength(4)
  })
})
