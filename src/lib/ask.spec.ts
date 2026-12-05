import { describe, expect, it } from 'vitest'
import type { PostSummary, SearchResult } from '@/api/posts'
import { extractTerms, mergeSearchHits } from './ask'

const post = (id: number, published_at = '2026-03-01T10:00:00'): PostSummary => ({
  id,
  title: `文章 ${id}`,
  summary: '',
  cover_image: null,
  reading_minutes: 1,
  published_at,
  category: null,
  tags: [],
})

describe('ask (terminal)', () => {
  it('drops filler words and punctuation, keeps latin words and CJK fragments', () => {
    expect(extractTerms('如何学习 Agent？')).toEqual(['学习', 'agent'])
    expect(extractTerms('的了吗？')).toEqual([])
    expect(extractTerms('推荐一些关于 vue 和 fastapi 的文章，可以吗')).toEqual(
      expect.arrayContaining(['vue', 'fastapi']),
    )
  })

  it('always keeps the main terms and caps the number of search terms', () => {
    const terms = extractTerms('怎么看待大模型工具调用与检索增强生成架构设计')
    expect(terms).toHaveLength(8)
    expect(terms.slice(0, 2)).toEqual(['看待大模型工具调用', '检索增强生成架构设计'])
    expect(terms).toContain('模型')
  })

  it('ranks posts hit by more terms first, then newer first', () => {
    const a = post(1)
    const b = post(2, '2026-04-01T10:00:00')
    const c = post(3, '2026-05-01T10:00:00')
    const hit = (items: PostSummary[]): SearchResult => ({ query: 'x', total: items.length, items })
    // a 被 3 个词命中、b 被 2 个: a 在前
    expect(mergeSearchHits([hit([a, b]), hit([a]), hit([a]), hit([b])])).toEqual([a, b])
    // 命中数相同:新的在前
    expect(mergeSearchHits([hit([a, b]), hit([a]), hit([b])])).toEqual([b, a])
    expect(mergeSearchHits([hit([b, c])])).toEqual([c, b])
    expect(mergeSearchHits([])).toEqual([])
  })
})
