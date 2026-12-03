export interface EditorDraft {
  title: string
  summary: string
  content: string
  category_id: number | null
  tag_ids: number[]
  version: number
  saved_at: string
}

export interface WritingStats {
  characters: number
  readingMinutes: number
}

export function getEditorDraftKey(postId: number | string | null): string {
  return `sakiblog:editor-draft:${postId ?? 'new'}`
}

export function readEditorDraft(key: string): EditorDraft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const draft = JSON.parse(raw) as Partial<EditorDraft>
    if (
      typeof draft.title !== 'string' ||
      typeof draft.summary !== 'string' ||
      typeof draft.content !== 'string' ||
      !Array.isArray(draft.tag_ids) ||
      typeof draft.saved_at !== 'string'
    ) return null
    return {
      title: draft.title,
      summary: draft.summary,
      content: draft.content,
      category_id: typeof draft.category_id === 'number' ? draft.category_id : null,
      tag_ids: draft.tag_ids.filter((id): id is number => typeof id === 'number'),
      version: typeof draft.version === 'number' ? draft.version : 0,
      saved_at: draft.saved_at,
    }
  } catch {
    return null
  }
}

export function writeEditorDraft(key: string, draft: Omit<EditorDraft, 'saved_at'>): boolean {
  try {
    localStorage.setItem(key, JSON.stringify({ ...draft, saved_at: new Date().toISOString() }))
    return true
  } catch {
    return false
  }
}

export function clearEditorDraft(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // Storage can be unavailable in privacy modes; server saving must still work.
  }
}

export function getWritingStats(text: string): WritingStats {
  const characters = Array.from(text.replace(/\s/g, '')).length
  const cjk = (text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) ?? []).length
  const words = (text.match(/[A-Za-z0-9_'-]+/g) ?? []).length
  return { characters, readingMinutes: Math.max(1, Math.ceil(cjk / 400 + words / 220)) }
}
