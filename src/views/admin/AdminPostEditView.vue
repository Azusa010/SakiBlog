<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeMount,
  onBeforeUnmount,
  reactive,
  ref,
  shallowRef,
  watch,
} from 'vue'
import { onBeforeRouteLeave } from 'vue-router'

import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  createAdminPost,
  fetchAdminCategories,
  fetchAdminPost,
  fetchAdminTags,
  publishAdminPost,
  updateAdminPost,
  uploadAdminMedia,
} from '@/api/admin'
import { ApiError, type CategoryBrief, type TagBrief } from '@/api/posts'
import AdminNavBar from '@/components/AdminNavBar.vue'
import { renderMarkdown } from '@/markdown'
import { monaco } from '@/lib/monaco'
import {
  buildImageMarkdown,
  filesFromDataTransfer,
  formatBytes,
  imageAltText,
  MAX_IMAGE_BYTES,
} from '@/lib/imageUpload'
import {
  clearEditorDraft,
  getEditorDraftKey,
  getWritingStats,
  readEditorDraft,
  writeEditorDraft,
  type EditorDraft,
} from '@/lib/editorDraft'

import type * as MonacoNS from 'monaco-editor/editor/editor.api'
import editorWorker from 'monaco-editor/editor/editor.worker?worker'

self.MonacoEnvironment = {
  getWorker() {
    return new editorWorker()
  },
}

/**
 * 文章新建/编辑页(FR-ADMIN-ARTICLE-002/003/004/005/010):
 * Monaco Editor Markdown 编辑与实时预览;编辑时携带版本号,后端检测并发冲突返回 409。
 */
const route = useRoute()
const router = useRouter()

const postId = computed(() => (route.params.id ? String(route.params.id) : null))
const isEdit = computed(() => postId.value !== null)

const form = reactive({
  title: '',
  summary: '',
  content: '',
  category_id: null as number | null,
  tag_ids: [] as number[],
  version: 0,
})

const categories = ref<CategoryBrief[]>([])
const tags = ref<TagBrief[]>([])
const status = ref<'loading' | 'ready' | 'error' | 'not-found'>('loading')
const saving = ref(false)
const message = ref('')
const errorMessage = ref('')
const showPreview = ref(true)
const uploading = ref(false)
const localDraft = ref<EditorDraft | null>(null)
const dirty = ref(false)
const saveState = ref<'idle' | 'unsaved' | 'local' | 'saving' | 'server' | 'error'>('idle')
const postStatus = ref<'draft' | 'published' | 'withdrawn'>('draft')
const loadedId = ref<string | null>(null)
let applyingDraft = false
let saveTimer: ReturnType<typeof setTimeout> | null = null

const draftKey = computed(() => getEditorDraftKey(postId.value))
const writingStats = computed(() => getWritingStats(form.content))
const statusLabel = computed(
  () => ({ draft: '草稿', published: '已发布', withdrawn: '已撤回' })[postStatus.value],
)
const saveLabel = computed(
  () =>
    ({
      idle: '已载入',
      unsaved: '有未保存的更改',
      local: '已保存到本机',
      saving: '正在保存…',
      server: '已保存到服务器',
      error: '保存失败',
    })[saveState.value],
)

const monacoContainer = ref<HTMLElement | null>(null)
const editorInstance = shallowRef<MonacoNS.editor.IStandaloneCodeEditor | null>(null)

async function load() {
  const id = String(postId.value ?? 'new')
  if (loadedId.value === id) return
  applyingDraft = true
  status.value = 'loading'
  errorMessage.value = ''
  try {
    const [categoryList, tagList] = await Promise.all([fetchAdminCategories(), fetchAdminTags()])
    categories.value = categoryList
    tags.value = tagList

    if (postId.value) {
      const post = await fetchAdminPost(postId.value)
      form.title = post.title
      form.summary = post.summary
      form.content = post.content
      form.category_id = post.category?.id ?? null
      form.tag_ids = post.tags.map((tag) => tag.id)
      form.version = post.version
      postStatus.value = post.status
    } else {
      form.title = ''
      form.summary = ''
      form.content = ''
      form.category_id = null
      form.tag_ids = []
      form.version = 0
    }
    applyingDraft = true
    localDraft.value = readEditorDraft(draftKey.value)
    dirty.value = false
    saveState.value = 'idle'
    loadedId.value = id
    applyingDraft = false
    status.value = 'ready'

    await nextTick()
    if (!editorInstance.value && monacoContainer.value) {
      initEditor()
    } else if (editorInstance.value) {
      if (editorInstance.value.getValue() !== form.content) {
        editorInstance.value.setValue(form.content)
      }
    }
  } catch (error) {
    applyingDraft = false
    status.value = error instanceof ApiError && error.status === 404 ? 'not-found' : 'error'
  }
}

watch(postId, load, { immediate: true })

const previewHtml = computed(() => renderMarkdown(form.content))

function toggleTag(id: number, checked: boolean) {
  form.tag_ids = checked
    ? [...form.tag_ids, id]
    : form.tag_ids.filter((existing) => existing !== id)
}

function snapshot() {
  return {
    title: form.title,
    summary: form.summary,
    content: form.content,
    category_id: form.category_id,
    tag_ids: [...form.tag_ids],
    version: form.version,
  }
}

function persistLocalDraft() {
  if (!dirty.value || saving.value) return
  const saved = writeEditorDraft(draftKey.value, snapshot())
  saveState.value = saved ? 'local' : 'error'
  if (!saved) errorMessage.value = '浏览器无法保存本地草稿，请及时保存到服务器。'
}

watch(
  () => [form.title, form.summary, form.content, form.category_id, form.tag_ids],
  () => {
    if (applyingDraft || status.value !== 'ready') return
    dirty.value = true
    saveState.value = 'unsaved'
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(persistLocalDraft, 800)
  },
  { deep: true, flush: 'sync' },
)

function restoreLocalDraft() {
  if (!localDraft.value) return
  applyingDraft = true
  Object.assign(form, {
    title: localDraft.value.title,
    summary: localDraft.value.summary,
    content: localDraft.value.content,
    category_id: localDraft.value.category_id,
    tag_ids: [...localDraft.value.tag_ids],
    version: localDraft.value.version,
  })
  applyingDraft = false
  localDraft.value = null
  dirty.value = true
  saveState.value = 'local'
  message.value = '已恢复本机草稿，请检查后保存到服务器。'
}

function discardLocalDraft() {
  clearEditorDraft(draftKey.value)
  localDraft.value = null
  dirty.value = false
  saveState.value = 'idle'
}

async function save(publishAfter = false): Promise<number | null> {
  if (saving.value) return null
  saving.value = true
  saveState.value = 'saving'
  message.value = ''
  errorMessage.value = ''
  if (saveTimer) clearTimeout(saveTimer)
  try {
    let saved
    if (postId.value) {
      saved = await updateAdminPost(postId.value, { ...snapshot(), version: form.version })
    } else {
      saved = await createAdminPost({ ...snapshot(), version: 0 })
    }
    loadedId.value = String(saved.id)
    form.version = saved.version
    postStatus.value = saved.status
    dirty.value = false
    clearEditorDraft(getEditorDraftKey(saved.id))
    localDraft.value = null

    if (publishAfter && saved.status !== 'published') {
      saved = await publishAdminPost(saved.id)
      postStatus.value = saved.status
      form.version = saved.version
    }

    saveState.value = 'server'
    message.value = publishAfter
      ? '文章已发布'
      : postId.value
        ? '已保存到服务器'
        : '已保存为草稿，完善后可发布'
    if (!postId.value) await router.replace(`/admin/posts/${saved.id}/edit`)
    return saved.id
  } catch (e) {
    saveState.value = 'error'
    if (e instanceof ApiError && e.status === 409) {
      errorMessage.value =
        '这篇文章已在其他窗口更新。你的内容仍保留在本机，请重新载入最新版本后再合并。'
    } else {
      errorMessage.value = e instanceof Error ? e.message : '保存失败，请重试'
    }
    const localSaved = writeEditorDraft(draftKey.value, snapshot())
    saveState.value = localSaved ? 'local' : 'error'
    if (!localSaved) errorMessage.value += ' 浏览器也无法保存本机草稿，请先复制正文。'
    return null
  } finally {
    saving.value = false
  }
}

async function saveAndPublish() {
  await save(true)
}

function handleShortcut(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    void save()
  }
}

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (!dirty.value) return
  event.preventDefault()
  event.returnValue = ''
}

onBeforeMount(() => {
  window.addEventListener('keydown', handleShortcut)
  window.addEventListener('beforeunload', handleBeforeUnload)
})

onBeforeRouteLeave(() => {
  if (!dirty.value) return true
  return window.confirm('还有未保存到服务器的更改，确定离开吗？本机草稿会保留在当前浏览器。')
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleShortcut)
  window.removeEventListener('beforeunload', handleBeforeUnload)
  if (saveTimer) clearTimeout(saveTimer)
  if (dirty.value) persistLocalDraft()
})

// 注册 Markdown 语法片段提示 (Snippets)
monaco.languages.registerCompletionItemProvider('markdown', {
  provideCompletionItems: (model, position) => {
    const word = model.getWordUntilPosition(position)
    const range = {
      startLineNumber: position.lineNumber,
      endLineNumber: position.lineNumber,
      startColumn: word.startColumn,
      endColumn: word.endColumn,
    }
    const suggestions: MonacoNS.languages.CompletionItem[] = [
      {
        label: 'h2',
        kind: monaco.languages.CompletionItemKind.Snippet,
        insertText: '## ',
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        documentation: 'Heading 2',
        range,
      },
      {
        label: 'h3',
        kind: monaco.languages.CompletionItemKind.Snippet,
        insertText: '### ',
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        documentation: 'Heading 3',
        range,
      },
      {
        label: 'bold',
        kind: monaco.languages.CompletionItemKind.Snippet,
        insertText: '****',
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        documentation: 'Bold Text',
        range,
      },
      {
        label: 'italic',
        kind: monaco.languages.CompletionItemKind.Snippet,
        insertText: '**',
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        documentation: 'Italic Text',
        range,
      },
      {
        label: 'link',
        kind: monaco.languages.CompletionItemKind.Snippet,
        insertText: '[]()',
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        documentation: 'Hyperlink',
        range,
      },
      {
        label: 'image',
        kind: monaco.languages.CompletionItemKind.Snippet,
        insertText: '![]()',
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        documentation: 'Image',
        range,
      },
      {
        label: 'codeblock',
        kind: monaco.languages.CompletionItemKind.Snippet,
        insertText: '`${1:language}\n\n`',
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        documentation: 'Code Block',
        range,
      },
      {
        label: 'quote',
        kind: monaco.languages.CompletionItemKind.Snippet,
        insertText: '> ',
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        documentation: 'Blockquote',
        range,
      },
    ]
    return { suggestions }
  },
})

// ---------- 内嵌图片:粘贴 / 拖拽直接上传 ----------
let editorContainer: HTMLElement | null = null

/** 在光标处插入图片语法。 */
function insertImageAtCursor(url: string, alt: string) {
  const editor = editorInstance.value
  if (!editor) return
  const selection = editor.getSelection()
  const text = buildImageMarkdown(url, alt)
  if (selection) {
    editor.executeEdits('image-upload', [{ range: selection, text, forceMoveMarkers: true }])
  } else {
    editor.trigger('keyboard', 'type', { text })
  }
  editor.focus()
}

/** 逐张上传并插入;任一张失败即中断,已插入的保留在正文里。 */
async function uploadAndInsertImages(files: File[]) {
  if (files.length === 0) return
  uploading.value = true
  message.value = ''
  errorMessage.value = ''
  try {
    for (const file of files) {
      if (file.size > MAX_IMAGE_BYTES) {
        errorMessage.value = `图片 ${formatBytes(file.size)} 超过 ${formatBytes(MAX_IMAGE_BYTES)} 上限`
        return
      }
      const media = await uploadAdminMedia(file)
      insertImageAtCursor(media.url, imageAltText(file))
    }
    message.value = files.length > 1 ? `已插入 ${files.length} 张图片` : '图片已插入'
  } catch (e) {
    errorMessage.value = e instanceof Error ? e.message : '图片上传失败,请重试'
  } finally {
    uploading.value = false
  }
}

function onEditorPaste(event: ClipboardEvent) {
  const files = filesFromDataTransfer(event.clipboardData)
  if (files.length === 0) return
  // 拦掉默认粘贴,避免 Monaco 把剪贴板里的图片当文本处理
  event.preventDefault()
  event.stopPropagation()
  void uploadAndInsertImages(files)
}

function onEditorDrop(event: DragEvent) {
  const files = filesFromDataTransfer(event.dataTransfer)
  if (files.length === 0) return
  // 拦掉 Monaco 的 dropIntoEditor,否则本地文件名会被当路径插进正文
  event.preventDefault()
  event.stopPropagation()
  void uploadAndInsertImages(files)
}

function initEditor() {
  if (monacoContainer.value) {
    editorContainer = monacoContainer.value
    editorInstance.value = monaco.editor.create(monacoContainer.value, {
      value: form.content,
      language: 'markdown',
      theme: 'vs-dark',
      wordWrap: 'on',
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 14,
      fontFamily: 'var(--font-mono, monospace)',
      lineHeight: 1.6,
      padding: { top: 16, bottom: 16 },
      ariaLabel: '正文',
      scrollBeyondLastLine: false,
      quickSuggestions: { other: true, comments: true, strings: true },
      suggestOnTriggerCharacters: true,
      snippetSuggestions: 'inline',
    })

    editorInstance.value.onDidChangeModelContent(() => {
      const val = editorInstance.value?.getValue() || ''
      if (form.content !== val) {
        form.content = val
      }
    })

    // 捕获阶段监听:先于 Monaco 的默认处理拿到剪贴板/拖拽里的图片
    editorContainer.addEventListener('paste', onEditorPaste, true)
    editorContainer.addEventListener('drop', onEditorDrop, true)
  }
}

watch(
  () => form.content,
  (newVal) => {
    if (editorInstance.value && editorInstance.value.getValue() !== newVal) {
      editorInstance.value.setValue(newVal)
    }
  },
)

onBeforeUnmount(() => {
  if (editorContainer) {
    editorContainer.removeEventListener('paste', onEditorPaste, true)
    editorContainer.removeEventListener('drop', onEditorDrop, true)
    editorContainer = null
  }
  if (editorInstance.value) {
    editorInstance.value.dispose()
  }
})
</script>

<template>
  <section>
    <AdminNavBar />

    <p v-if="status === 'loading'">加载中…</p>

    <div v-else-if="status === 'not-found'" class="state-box">
      <p>文章不存在。</p>
      <p><RouterLink to="/admin/posts">返回文章管理</RouterLink></p>
    </div>

    <div v-else-if="status === 'error'" class="state-box">
      <p>加载失败,请稍后重试。</p>
      <button type="button" @click="load">重试</button>
    </div>

    <template v-else>
      <div class="head">
        <div>
          <h1>{{ isEdit ? '编辑文章' : '新建文章' }}</h1>
          <p class="editor-meta">
            <span class="status-badge">{{ statusLabel }}</span>
            {{ writingStats.characters }} 字 · 预计阅读 {{ writingStats.readingMinutes }} 分钟
            <span aria-live="polite"> · {{ saveLabel }}</span>
          </p>
        </div>
        <RouterLink to="/admin/posts">返回列表</RouterLink>
      </div>

      <div v-if="localDraft" class="draft-banner" role="status">
        <p>发现 {{ new Date(localDraft.saved_at).toLocaleString() }} 保存的本机草稿，是否恢复？</p>
        <div>
          <button type="button" @click="restoreLocalDraft">恢复草稿</button>
          <button type="button" @click="discardLocalDraft">丢弃</button>
        </div>
      </div>

      <form class="editor" @submit.prevent="save()">
        <label>
          标题
          <input v-model="form.title" type="text" name="title" required maxlength="200" />
        </label>
        <label>
          摘要
          <textarea
            v-model="form.summary"
            name="summary"
            rows="2"
            required
            maxlength="500"
          ></textarea>
        </label>

        <div class="row">
          <label>
            分类
            <select v-model="form.category_id" name="category">
              <option :value="null">无分类</option>
              <option v-for="category in categories" :key="category.id" :value="category.id">
                {{ category.name }}
              </option>
            </select>
          </label>
        </div>

        <fieldset>
          <legend>标签</legend>
          <label v-for="tag in tags" :key="tag.id" class="checkbox">
            <input
              type="checkbox"
              :checked="form.tag_ids.includes(tag.id)"
              @change="toggleTag(tag.id, ($event.target as HTMLInputElement).checked)"
            />
            {{ tag.name }}
          </label>
          <p v-if="tags.length === 0" class="hint">还没有标签,可先到「标签」页创建。</p>
        </fieldset>

        <div class="editor-pane-container">
          <div class="editor-pane" ref="monacoContainer"></div>
          <article v-show="showPreview" class="preview-pane markdown-body" aria-label="预览">
            <div v-html="previewHtml"></div>
          </article>
        </div>

        <div class="toolbar">
          <button type="button" :aria-expanded="showPreview" @click="showPreview = !showPreview">
            {{ showPreview ? '收起预览' : '预览' }}
          </button>
          <button type="submit" :disabled="saving">
            {{ saving ? '保存中…' : postStatus === 'published' ? '保存更改' : '保存草稿' }}
          </button>
          <button type="button" :disabled="saving" @click="saveAndPublish">
            {{ postStatus === 'published' ? '更新已发布文章' : '保存并发布' }}
          </button>
          <span class="shortcut-hint">Ctrl / ⌘ + S 保存</span>
          <span class="shortcut-hint">正文可直接粘贴 / 拖拽图片</span>
          <span v-if="uploading" class="shortcut-hint" role="status">图片上传中…</span>
          <span v-if="message" class="ok" role="status">{{ message }}</span>
          <span v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</span>
        </div>
      </form>
    </template>
  </section>
</template>

<style scoped>
.head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.editor label {
  display: block;
  margin-bottom: var(--space-4);
  color: var(--color-text-muted);
}

.editor input[type='text'],
.editor textarea,
.editor select {
  display: block;
  width: 100%;
  margin-top: var(--space-1);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-bg);
  color: var(--color-text);
  font: inherit;
}

.editor .mono {
  font-family: var(--font-mono);
}

fieldset {
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  margin: 0 0 var(--space-4);
  color: var(--color-text-muted);
}

.checkbox {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  margin: var(--space-1) var(--space-3) var(--space-1) 0;
}

.hint {
  font-size: 0.875rem;
}

.editor-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  color: var(--color-text-muted);
  font-size: 0.8125rem;
}

.status-badge {
  padding: 0.1rem 0.45rem;
  border: 1px solid var(--color-border-glow);
  border-radius: var(--radius-xs);
  color: var(--color-accent);
}

.draft-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: var(--space-4);
  padding: var(--space-3);
  border: 1px solid var(--color-border-glow);
  border-radius: var(--radius-sm);
  background: var(--color-bg-secondary);
}

.draft-banner p {
  margin: 0;
}

.draft-banner div {
  display: flex;
  gap: var(--space-2);
}

.draft-banner button,
.toolbar button {
  min-height: 40px;
  padding: var(--space-2) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text);
  cursor: pointer;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.shortcut-hint {
  color: var(--color-text-dim);
  font-size: 0.75rem;
}

.toolbar button:hover:not(:disabled) {
  border-color: var(--color-accent);
}

.toolbar button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.ok {
  color: var(--color-accent);
  font-size: 0.875rem;
}

.error {
  color: var(--color-danger);
  font-size: 0.875rem;
}

.preview {
  margin-top: var(--space-6);
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-border);
}

.state-box {
  color: var(--color-text-muted);
}

.state-box button {
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  background: transparent;
  color: var(--color-text);
  cursor: pointer;
}

.editor-pane-container {
  display: flex;
  height: 60vh;
  min-height: 500px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  margin-bottom: var(--space-4);
  overflow: hidden;
  background: #1e1e1e;
}

.editor-pane {
  flex: 1 1 50%;
  min-height: 0;
  height: 100%;
  border-right: 1px solid var(--color-border);
}

.preview-pane {
  flex: 1 1 50%;
  min-height: 0;
  height: 100%;
  overflow-y: auto;
  padding: 16px 24px;
  background: var(--color-bg);
  color: var(--color-text);
}

/* 代码块工具条(语言标签 + 复制按钮)的复制逻辑在前台文章页,预览里不显示 */
.preview-pane :deep(.code-bar) {
  display: none;
}

@media (max-width: 900px) {
  .editor-pane-container {
    flex-direction: column;
    height: auto;
  }

  .editor-pane,
  .preview-pane {
    flex: none;
    height: 50vh;
    min-height: 320px;
  }

  .editor-pane {
    border-right: none;
    border-bottom: 1px solid var(--color-border);
  }
}
</style>
