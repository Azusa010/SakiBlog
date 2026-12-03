import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import AdminPostEditView from './AdminPostEditView.vue'
import { ApiError, type CategoryBrief, type TagBrief } from '@/api/posts'
import { getEditorDraftKey, readEditorDraft, type EditorDraft } from '@/lib/editorDraft'
import { createMemoryStorage } from '@/testUtils/memoryStorage'
import {
  createAdminPost,
  fetchAdminCategories,
  fetchAdminPost,
  fetchAdminTags,
  publishAdminPost,
  updateAdminPost,
  uploadAdminMedia,
  type AdminMedia,
  type AdminPostDetail,
  type AdminPostPayload,
} from '@/api/admin'

vi.mock('@/lib/editorDraft', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/editorDraft')>()
  return {
    ...actual,
    readEditorDraft: vi.fn<(key: string) => EditorDraft | null>(actual.readEditorDraft),
  }
})

vi.mock('@/api/admin', () => ({
  createAdminPost: vi.fn<(payload: AdminPostPayload) => Promise<AdminPostDetail>>(),
  fetchAdminCategories: vi.fn<() => Promise<CategoryBrief[]>>(),
  fetchAdminPost: vi.fn<(id: number | string) => Promise<AdminPostDetail>>(),
  fetchAdminTags: vi.fn<() => Promise<TagBrief[]>>(),
  publishAdminPost: vi.fn<(id: number) => Promise<AdminPostDetail>>(),
  updateAdminPost:
    vi.fn<(id: number | string, payload: AdminPostPayload) => Promise<AdminPostDetail>>(),
  uploadAdminMedia: vi.fn<(file: File) => Promise<AdminMedia>>(),
}))

// 编辑器实例共享给用例断言:需要能记录 executeEdits 的入参
const { editorMock } = vi.hoisted(() => ({
  editorMock: {
    getValue: () => '',
    setValue: vi.fn<(value: string) => void>(),
    onDidChangeModelContent: vi.fn<(listener: () => void) => void>(),
    dispose: vi.fn<() => void>(),
    getSelection: vi.fn<
      () => {
        startLineNumber: number
        startColumn: number
        endLineNumber: number
        endColumn: number
      } | null
    >(() => ({ startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 })),
    executeEdits: vi.fn<(source: string, edits: unknown[]) => boolean>(() => true),
    focus: vi.fn<() => void>(),
    trigger: vi.fn<(source: string, command: string, payload: unknown) => void>(),
  },
}))

vi.mock('@/lib/monaco', () => ({
  monaco: {
    editor: {
      create: vi.fn<(container: HTMLElement, options: Record<string, unknown>) => unknown>(
        () => editorMock,
      ),
    },
    languages: {
      registerCompletionItemProvider: vi.fn<(language: string, provider: unknown) => void>(),
    },
  },
}))

const savedPost = {
  id: 7,
  title: '服务端标题',
  summary: '服务端摘要',
  content: '服务端正文',
  status: 'draft' as const,
  version: 2,
  created_at: '2026-01-01',
  updated_at: '2026-01-01',
  published_at: null,
  category: null,
  tags: [],
}

async function mountEditor(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/admin/posts', component: { template: '<div>List</div>' } },
      { path: '/admin/posts/new', component: AdminPostEditView },
      { path: '/admin/posts/:id/edit', component: AdminPostEditView },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(
    { render: () => h(RouterView) },
    { global: { plugins: [router, createPinia()], stubs: { AdminNavBar: true } } },
  )
  await flushPromises()
  return { wrapper, router }
}

describe('AdminPostEditView writing workflow', () => {
  beforeEach(() => {
    const storage = createMemoryStorage()
    vi.stubGlobal('localStorage', storage)
    Object.defineProperty(window, 'localStorage', { value: storage, configurable: true })
    localStorage.clear()
    vi.clearAllMocks()
    vi.mocked(fetchAdminCategories).mockResolvedValue([])
    vi.mocked(fetchAdminTags).mockResolvedValue([])
    vi.mocked(fetchAdminPost).mockResolvedValue(savedPost)
    vi.mocked(createAdminPost).mockResolvedValue(savedPost)
    vi.mocked(updateAdminPost).mockResolvedValue({ ...savedPost, title: '已更新', version: 3 })
    vi.mocked(publishAdminPost).mockResolvedValue({ ...savedPost, status: 'published', version: 4 })
    vi.mocked(readEditorDraft).mockReturnValue(null)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('restores or discards a local draft without overwriting the server', async () => {
    vi.mocked(readEditorDraft).mockReturnValue({
      title: '本机标题',
      summary: '本机摘要',
      content: '本机正文',
      category_id: null,
      tag_ids: [],
      version: 0,
      saved_at: '2026-12-03T08:00:00.000Z',
    })
    const { wrapper } = await mountEditor('/admin/posts/new')
    expect(readEditorDraft).toHaveBeenCalledWith(getEditorDraftKey('new'))
    expect(wrapper.text()).toContain('发现')
    expect((wrapper.find('input[name="title"]').element as HTMLInputElement).value).toBe('')

    await wrapper.findAll('.draft-banner button')[0]!.trigger('click')
    expect((wrapper.find('input[name="title"]').element as HTMLInputElement).value).toBe('本机标题')
    expect(wrapper.text()).toContain('已恢复本机草稿')
    expect(createAdminPost).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('saves a new post through the API and updates the route', async () => {
    const { wrapper, router } = await mountEditor('/admin/posts/new')
    await wrapper.find('input[name="title"]').setValue('新文章')
    await wrapper.find('textarea[name="summary"]').setValue('新摘要')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(createAdminPost).toHaveBeenCalledWith(
      expect.objectContaining({ title: '新文章', summary: '新摘要' }),
    )
    expect(router.currentRoute.value.path).toBe('/admin/posts/7/edit')
    expect(wrapper.text()).toContain('已保存为草稿')
    wrapper.unmount()
  })

  it('keeps unsaved content and a local recovery copy after a version conflict', async () => {
    vi.mocked(updateAdminPost).mockRejectedValue(new ApiError(409, 'version conflict'))
    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    await wrapper.find('input[name="title"]').setValue('不能丢失的标题')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('这篇文章已在其他窗口更新')
    expect((wrapper.find('input[name="title"]').element as HTMLInputElement).value).toBe(
      '不能丢失的标题',
    )
    expect(wrapper.text()).toContain('已保存到本机')
    wrapper.unmount()
  })

  it('supports the save shortcut and actually toggles preview visibility', async () => {
    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    await wrapper.find('input[name="title"]').setValue('快捷键保存')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }))
    await flushPromises()
    expect(updateAdminPost).toHaveBeenCalled()

    const preview = wrapper.find('.preview-pane')
    expect(preview.isVisible()).toBe(true)
    const previewToggle = wrapper
      .findAll('.toolbar button')
      .find((button) => button.text().includes('收起预览'))!
    await previewToggle.trigger('click')
    await wrapper.vm.$nextTick()
    expect(previewToggle.attributes('aria-expanded')).toBe('false')
    expect((preview.element as HTMLElement).style.display).toBe('none')
    wrapper.unmount()
  })

  it('publishes only after the content is saved', async () => {
    const { wrapper } = await mountEditor('/admin/posts/new')
    await wrapper.find('input[name="title"]').setValue('待发布')
    const publishButton = wrapper
      .findAll('.toolbar button')
      .find((button) => button.text().includes('发布'))!
    await publishButton.trigger('click')
    await flushPromises()

    expect(createAdminPost).toHaveBeenCalled()
    expect(publishAdminPost).toHaveBeenCalledWith(7)
    expect(vi.mocked(createAdminPost).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(publishAdminPost).mock.invocationCallOrder[0]!,
    )
    expect(wrapper.text()).toContain('文章已发布')
    wrapper.unmount()
  })
})

/**
 * 写作流程的边界情况:断网、浏览器存储不可用、重复提交、发布失败。
 * 这些场景都不会在正常路径里出现,却恰恰是作者最容易丢稿的时刻。
 */
describe('AdminPostEditView failure boundaries', () => {
  beforeEach(() => {
    const storage = createMemoryStorage()
    vi.stubGlobal('localStorage', storage)
    Object.defineProperty(window, 'localStorage', { value: storage, configurable: true })
    localStorage.clear()
    vi.clearAllMocks()
    vi.mocked(fetchAdminCategories).mockResolvedValue([])
    vi.mocked(fetchAdminTags).mockResolvedValue([])
    vi.mocked(fetchAdminPost).mockResolvedValue(savedPost)
    vi.mocked(createAdminPost).mockResolvedValue(savedPost)
    vi.mocked(updateAdminPost).mockResolvedValue({ ...savedPost, title: '已更新', version: 3 })
    vi.mocked(publishAdminPost).mockResolvedValue({ ...savedPost, status: 'published', version: 4 })
    vi.mocked(readEditorDraft).mockReturnValue(null)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('keeps the text and falls back to a local draft when the network drops', async () => {
    vi.mocked(updateAdminPost).mockRejectedValue(new Error('网络错误,无法连接服务器'))
    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    await wrapper.find('input[name="title"]').setValue('断网也要留下的标题')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('网络错误')
    expect((wrapper.find('input[name="title"]').element as HTMLInputElement).value).toBe(
      '断网也要留下的标题',
    )
    expect(wrapper.text()).toContain('已保存到本机')
    const local = localStorage.getItem(getEditorDraftKey('7'))
    expect(local).toBeTruthy()
    expect(JSON.parse(local!).title).toBe('断网也要留下的标题')
    wrapper.unmount()
  })

  it('tells the author to copy the text when the browser refuses to store a draft', async () => {
    vi.mocked(updateAdminPost).mockRejectedValue(new Error('网络错误,无法连接服务器'))
    const brokenStorage = {
      length: 0,
      clear: () => undefined,
      key: () => null,
      getItem: () => {
        throw new Error('storage disabled')
      },
      setItem: () => {
        throw new Error('storage disabled')
      },
      removeItem: () => {
        throw new Error('storage disabled')
      },
    } as unknown as Storage
    vi.stubGlobal('localStorage', brokenStorage)
    Object.defineProperty(window, 'localStorage', { value: brokenStorage, configurable: true })

    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    await wrapper.find('input[name="title"]').setValue('存不下来的标题')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('浏览器也无法保存本机草稿')
    expect(wrapper.text()).toContain('请先复制正文')
    expect((wrapper.find('input[name="title"]').element as HTMLInputElement).value).toBe(
      '存不下来的标题',
    )
    wrapper.unmount()
  })

  it('ignores a second submit while the first save is still in flight', async () => {
    let release: (value: typeof savedPost) => void = () => {}
    vi.mocked(updateAdminPost).mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve
        }),
    )
    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    await wrapper.find('input[name="title"]').setValue('只该保存一次')

    await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(updateAdminPost).toHaveBeenCalledTimes(1)

    release({ ...savedPost, version: 3 })
    await flushPromises()
    expect(updateAdminPost).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('已保存到服务器')
    wrapper.unmount()
  })

  it('reports a failed publish without losing the saved content', async () => {
    vi.mocked(publishAdminPost).mockRejectedValue(new ApiError(500, '发布失败,稍后重试'))
    const { wrapper } = await mountEditor('/admin/posts/new')
    await wrapper.find('input[name="title"]').setValue('发布没成功的稿子')

    const publishButton = wrapper
      .findAll('.toolbar button')
      .find((button) => button.text().includes('发布'))!
    await publishButton.trigger('click')
    await flushPromises()

    expect(createAdminPost).toHaveBeenCalledTimes(1)
    expect(publishAdminPost).toHaveBeenCalledWith(7)
    expect(wrapper.text()).toContain('发布失败,稍后重试')
    expect(wrapper.text()).not.toContain('文章已发布')
    const local = localStorage.getItem(getEditorDraftKey('new'))
    expect(local).toBeTruthy()
    expect(JSON.parse(local!).title).toBe('发布没成功的稿子')
    wrapper.unmount()
  })
})

/**
 * 内嵌图片:粘贴 / 拖拽直接上传并插入 Markdown。
 */
describe('AdminPostEditView inline images', () => {
  const uploaded: AdminMedia = {
    filename: 'shot.png',
    url: '/media/202601/shot.png',
    size: 12,
    content_type: 'image/png',
  }

  function dispatchWith(target: Element, type: string, payload: Record<string, unknown>): Event {
    const event = new Event(type, { bubbles: true, cancelable: true })
    for (const [key, value] of Object.entries(payload)) {
      Object.defineProperty(event, key, { value })
    }
    target.dispatchEvent(event)
    return event
  }

  function imageFile(name = 'shot.png', size = 3): File {
    return new File([new Uint8Array(size)], name, { type: 'image/png' })
  }

  beforeEach(() => {
    const storage = createMemoryStorage()
    vi.stubGlobal('localStorage', storage)
    Object.defineProperty(window, 'localStorage', { value: storage, configurable: true })
    localStorage.clear()
    vi.clearAllMocks()
    vi.mocked(fetchAdminCategories).mockResolvedValue([])
    vi.mocked(fetchAdminTags).mockResolvedValue([])
    vi.mocked(fetchAdminPost).mockResolvedValue(savedPost)
    vi.mocked(readEditorDraft).mockReturnValue(null)
    vi.mocked(uploadAdminMedia).mockResolvedValue(uploaded)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('uploads a pasted image and inserts its markdown at the cursor', async () => {
    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    const pane = wrapper.find('.editor-pane').element
    const file = imageFile()

    const event = dispatchWith(pane, 'paste', { clipboardData: { files: [file] } })
    await flushPromises()

    expect(event.defaultPrevented).toBe(true)
    expect(uploadAdminMedia).toHaveBeenCalledWith(file)
    expect(editorMock.executeEdits).toHaveBeenCalledTimes(1)
    const edits = editorMock.executeEdits.mock.calls[0]![1] as { text: string }[]
    expect(edits[0]!.text).toBe('![shot](/media/202601/shot.png)')
    expect(wrapper.text()).toContain('图片已插入')
    wrapper.unmount()
  })

  it('uploads a dropped image', async () => {
    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    const pane = wrapper.find('.editor-pane').element
    const file = imageFile('dropped.png')

    const event = dispatchWith(pane, 'drop', { dataTransfer: { files: [file] } })
    await flushPromises()

    expect(event.defaultPrevented).toBe(true)
    expect(uploadAdminMedia).toHaveBeenCalledWith(file)
    const edits = editorMock.executeEdits.mock.calls[0]![1] as { text: string }[]
    expect(edits[0]!.text).toBe('![dropped](/media/202601/shot.png)')
    wrapper.unmount()
  })

  it('leaves the clipboard alone when it carries no image', async () => {
    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    const pane = wrapper.find('.editor-pane').element

    const event = dispatchWith(pane, 'paste', { clipboardData: { files: [] } })
    await flushPromises()

    expect(event.defaultPrevented).toBe(false)
    expect(uploadAdminMedia).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('refuses an image larger than the limit before uploading it', async () => {
    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    const pane = wrapper.find('.editor-pane').element
    const big = imageFile('big.png', 5 * 1024 * 1024 + 1)

    dispatchWith(pane, 'paste', { clipboardData: { files: [big] } })
    await flushPromises()

    expect(uploadAdminMedia).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('超过')
    wrapper.unmount()
  })

  it('reports an upload failure instead of inserting a broken image', async () => {
    vi.mocked(uploadAdminMedia).mockRejectedValue(
      new ApiError(415, '只支持 PNG / JPEG / GIF / WebP 图片'),
    )
    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    const pane = wrapper.find('.editor-pane').element

    dispatchWith(pane, 'paste', { clipboardData: { files: [imageFile()] } })
    await flushPromises()

    expect(wrapper.text()).toContain('只支持 PNG / JPEG / GIF / WebP 图片')
    expect(editorMock.executeEdits).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
