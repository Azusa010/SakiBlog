import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import ProjectDetailView from './ProjectDetailView.vue'

describe('ProjectDetailView', () => {
  let router: ReturnType<typeof createRouter>

  beforeEach(() => {
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/projects', component: { template: '<div>Works</div>' } },
        { path: '/projects/:id', component: ProjectDetailView },
        { path: '/posts', component: { template: '<div>Notes</div>' } },
      ],
    })
  })

  it('renders project facts and real actions', async () => {
    await router.push('/projects/sakiblog')
    await router.isReady()
    const wrapper = mount(ProjectDetailView, { global: { plugins: [router] } })

    expect(wrapper.find('h1').text()).toBe('SakiBlog')
    expect(wrapper.text()).toContain('Vue 3 + FastAPI 全栈架构')
    expect(wrapper.find('a[href="https://github.com/Azusa010/SakiBlog"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/projects"]').exists()).toBe(true)
    expect(wrapper.find('video').attributes('autoplay')).toBeDefined()
  })

  it('shows a useful not-found state and a way back', async () => {
    await router.push('/projects/missing')
    await router.isReady()
    const wrapper = mount(ProjectDetailView, { global: { plugins: [router] } })

    expect(wrapper.text()).toContain('没有找到这个作品')
    expect(wrapper.find('a[href="/projects"]').exists()).toBe(true)
    expect(wrapper.find('video').exists()).toBe(false)
  })

  it('links to adjacent projects and only renders available neighbors', async () => {
    await router.push('/projects/sakiblog')
    await router.isReady()
    const first = mount(ProjectDetailView, { global: { plugins: [router] } })
    expect(first.text()).toContain('Personal Agent')
    expect(first.text()).not.toContain('上一个作品')

    await router.push('/projects/personal-agent')
    await first.vm.$nextTick()
    expect(first.text()).toContain('SakiBlog')
    expect(first.text()).toContain('SakiFlow')
  })
})
