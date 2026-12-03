import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearEditorDraft,
  getEditorDraftKey,
  getWritingStats,
  readEditorDraft,
  writeEditorDraft,
} from './editorDraft'
import { createMemoryStorage } from '@/testUtils/memoryStorage'

const key = getEditorDraftKey(7)
const draft = {
  title: '标题',
  summary: '摘要',
  content: '正文',
  category_id: 2,
  tag_ids: [1, 3],
  version: 4,
}

describe('editor drafts', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
    localStorage.clear()
  })

  afterEach(() => vi.unstubAllGlobals())

  it('separates new and existing posts', () => {
    expect(getEditorDraftKey(null)).toBe('sakiblog:editor-draft:new')
    expect(getEditorDraftKey(7)).toBe('sakiblog:editor-draft:7')
  })

  it('round-trips a local draft and clears it after server save', () => {
    expect(writeEditorDraft(key, draft)).toBe(true)
    expect(readEditorDraft(key)).toMatchObject(draft)
    clearEditorDraft(key)
    expect(readEditorDraft(key)).toBeNull()
  })

  it('ignores malformed storage data', () => {
    localStorage.setItem(key, '{broken')
    expect(readEditorDraft(key)).toBeNull()
    localStorage.setItem(key, JSON.stringify({ title: 12 }))
    expect(readEditorDraft(key)).toBeNull()
  })

  it('counts CJK and Latin reading time without counting whitespace', () => {
    expect(getWritingStats('')).toEqual({ characters: 0, readingMinutes: 1 })
    expect(getWritingStats('中 文\nabc def').characters).toBe(8)
    expect(getWritingStats('中'.repeat(401)).readingMinutes).toBe(2)
    expect(getWritingStats('word '.repeat(221)).readingMinutes).toBe(2)
  })
})
