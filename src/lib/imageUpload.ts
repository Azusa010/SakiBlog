/**
 * 编辑器内嵌图片的辅助逻辑(纯函数,便于单测)。
 *
 * 与后端 app/media.py 的约定保持一致:
 * - 只接受 PNG / JPEG / GIF / WebP,SVG 有脚本风险,前端先拦一道
 * - 单张不超过 MAX_IMAGE_BYTES,与后端 max_upload_bytes 对齐
 */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''

/** 只放行后端认识的四种位图;type 为空时按扩展名兜底判断。 */
export function isSupportedImage(file: { type: string; name: string }): boolean {
  if (IMAGE_MIME_TYPES.has(file.type)) return true
  return file.type === '' && /\.(png|jpe?g|gif|webp)$/i.test(file.name)
}

/** 从剪贴板或拖拽的 FileList 里挑出可用的图片。 */
export function pickImageFiles(files: FileList | File[] | null | undefined): File[] {
  if (!files) return []
  return Array.from(files).filter(isSupportedImage)
}

/**
 * 从 DataTransfer 里取图片:先看 files,再看 items。
 * 某些浏览器粘贴截图时只把图片放进 items,files 是空的。
 */
export function filesFromDataTransfer(transfer: DataTransfer | null | undefined): File[] {
  if (!transfer) return []
  const fromFiles = pickImageFiles(transfer.files)
  if (fromFiles.length > 0) return fromFiles
  const fromItems: File[] = []
  for (const item of Array.from(transfer.items ?? [])) {
    if (item.kind !== 'file') continue
    const file = item.getAsFile()
    if (file) fromItems.push(file)
  }
  return pickImageFiles(fromItems)
}

/** 用文件名(去扩展名)当 alt;没有名字时给个兜底。 */
export function imageAltText(file: { name: string }): string {
  const base = file.name.replace(/\.[^.]+$/, '').trim()
  return base || '图片'
}

/** 拼出插入正文的 Markdown 图片语法。 */
export function buildImageMarkdown(url: string, alt: string): string {
  return `![${alt}](${url})`
}

/** 后端返回根相对路径;前后端不同源时补上 API 根地址,图片才不会 404。 */
export function resolveMediaUrl(url: string): string {
  if (!url) return url
  if (/^(?:https?:)?\/\//i.test(url) || url.startsWith('data:')) return url
  return `${API_BASE}${url}`
}

/** 人类可读的体积,用于超限提示。 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
