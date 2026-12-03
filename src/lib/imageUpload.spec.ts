import { describe, expect, it } from 'vitest'
import {
  buildImageMarkdown,
  filesFromDataTransfer,
  formatBytes,
  imageAltText,
  isSupportedImage,
  pickImageFiles,
  resolveMediaUrl,
} from './imageUpload'

describe('imageUpload helpers', () => {
  it('只放行后端支持的四种位图', () => {
    expect(isSupportedImage({ type: 'image/png', name: 'a.png' })).toBe(true)
    expect(isSupportedImage({ type: 'image/jpeg', name: 'a.jpg' })).toBe(true)
    expect(isSupportedImage({ type: 'image/gif', name: 'a.gif' })).toBe(true)
    expect(isSupportedImage({ type: 'image/webp', name: 'a.webp' })).toBe(true)
    expect(isSupportedImage({ type: 'image/svg+xml', name: 'a.svg' })).toBe(false)
    expect(isSupportedImage({ type: 'application/pdf', name: 'a.pdf' })).toBe(false)
  })

  it('MIME 为空时按扩展名兜底', () => {
    expect(isSupportedImage({ type: '', name: 'photo.PNG' })).toBe(true)
    expect(isSupportedImage({ type: '', name: 'notes.txt' })).toBe(false)
  })

  it('从文件列表里挑出图片', () => {
    const files = [
      new File(['x'], 'a.png', { type: 'image/png' }),
      new File(['x'], 'b.pdf', { type: 'application/pdf' }),
    ]
    expect(pickImageFiles(files)).toHaveLength(1)
    expect(pickImageFiles(null)).toEqual([])
    expect(pickImageFiles(undefined)).toEqual([])
  })

  it('用文件名生成 alt 与 Markdown 语法', () => {
    expect(imageAltText({ name: '我的 截图.png' })).toBe('我的 截图')
    expect(imageAltText({ name: '.png' })).toBe('图片')
    expect(buildImageMarkdown('/media/202601/a.png', '截图')).toBe('![截图](/media/202601/a.png)')
  })

  it('绝对地址原样返回,根相对路径按 API 根地址拼接', () => {
    expect(resolveMediaUrl('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png')
    expect(resolveMediaUrl('//cdn.example.com/a.png')).toBe('//cdn.example.com/a.png')
    expect(resolveMediaUrl('data:image/png;base64,AAA')).toBe('data:image/png;base64,AAA')
    // 测试环境没有 VITE_API_BASE_URL,根相对路径保持原样
    expect(resolveMediaUrl('/media/202601/a.png')).toBe('/media/202601/a.png')
  })

  it('体积可读化', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })

  it('files 为空时从 items 里兜底取图片', () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    const transfer = {
      files: [],
      items: [{ kind: 'file', getAsFile: () => file }],
    } as unknown as DataTransfer
    expect(filesFromDataTransfer(transfer)).toEqual([file])
    expect(filesFromDataTransfer(null)).toEqual([])
  })

  it('items 里不是图片时同样过滤掉', () => {
    const transfer = {
      files: [],
      items: [
        { kind: 'file', getAsFile: () => new File(['x'], 'a.pdf', { type: 'application/pdf' }) },
      ],
    } as unknown as DataTransfer
    expect(filesFromDataTransfer(transfer)).toEqual([])
  })
})
