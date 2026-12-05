import type { PostSummary, SearchResult } from '@/api/posts'

/** 口语词与标点:问话里去掉它们,剩下的才是拿去检索的词 */
const FILLER =
  /如何|怎么|怎样|什么|哪些|哪里|为什么|为何|是否|可以|能否|有没有|关于|请问|告诉我|一下|推荐|介绍|怎么样|哪个|[的了吗呢啊呀吧么和与在是我你他它把被将都也还更最]|[,，。.?？!！、;；:：'"“”()（）]/g

/**
 * 从一句问话里抽出检索词。后端检索是"子串匹配标题/摘要/分类/标签",
 * 整句问话基本不会命中,所以:英文与数字词原样保留;中文去掉口语词后,
 * 整段保留,再补上两字片段("大模型工具调用" → 大模 / 模型 / …),由命中次数决定排序。
 */
export function extractTerms(question: string): string[] {
  // 主检索词(英文词、整段中文)必留;两字片段只用来提高召回,排在后面
  const primary = new Set<string>()
  const fragments = new Set<string>()
  for (const word of question.match(/[A-Za-z0-9][A-Za-z0-9#+.-]+/g) ?? []) {
    primary.add(word.toLowerCase())
  }
  const cjk =
    question
      .replace(/[A-Za-z0-9#+.-]+/g, ' ')
      .replace(FILLER, ' ')
      .match(/[\u4e00-\u9fff]+/g) ?? []
  for (const run of cjk) {
    if (run.length >= 2) primary.add(run)
    if (run.length >= 4) {
      for (let i = 0; i + 2 <= run.length; i++) fragments.add(run.slice(i, i + 2))
    }
  }
  // 短词更可能落在标题和标签上,排在前面;每次提问最多发 8 个检索请求
  return [...[...primary].sort((a, b) => a.length - b.length), ...fragments].slice(0, 8)
}

/** 多个检索词的结果合并:被越多词命中的文章越靠前,其次按发布时间 */
export function mergeSearchHits(results: SearchResult[]): PostSummary[] {
  const scored = new Map<number, { post: PostSummary; hits: number }>()
  for (const result of results) {
    for (const post of result.items) {
      const entry = scored.get(post.id)
      if (entry) entry.hits += 1
      else scored.set(post.id, { post, hits: 1 })
    }
  }
  return [...scored.values()]
    .sort((a, b) => b.hits - a.hits || b.post.published_at.localeCompare(a.post.published_at))
    .map((entry) => entry.post)
}
