import { describe, expect, it } from 'vitest'
import { highlight } from './highlight'

// 去掉标签、还原转义:高亮只能改变包裹,不能吞掉或改写任何字符
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(
      /&(amp|lt|gt|quot|#39);/g,
      (entity) =>
        ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" })[entity]!,
    )

describe('highlight', () => {
  it('never loses or alters a character, and always escapes HTML', () => {
    const code = `<script>alert("x")</script>\nif (a < b && c > d) { return "&" } // <ok>`
    expect(text(highlight(code, 'js'))).toBe(code)
    expect(highlight(code, 'js')).not.toContain('<script')
    expect(highlight(code, 'js')).toContain('&lt;script&gt;')
  })

  it('wraps keywords, strings, numbers and function calls', () => {
    const html = highlight('const n = 42\nsay("hi")', 'ts')
    expect(html).toContain('<span class="tok-kw">const</span>')
    expect(html).toContain('<span class="tok-num">42</span>')
    expect(html).toContain('<span class="tok-fn">say</span>')
    expect(html).toContain('<span class="tok-str">&quot;hi&quot;</span>')
  })

  it('does not treat URL slashes, "#var" or CSS hex colors as comments', () => {
    expect(highlight('fetch("https://a.b/c") # x', 'js')).toContain('https://a.b/c')
    expect(highlight('echo "${#arr}"', 'sh')).not.toContain('tok-cmt')
    expect(highlight('color: #f8fafc;', 'css')).toContain('<span class="tok-num">#f8fafc</span>')
  })

  it('emits one .cl span per line, even across multi-line comments', () => {
    const html = highlight('/* a\nb */\nx = 1', 'js')
    expect(html.match(/<span class="cl">/g)).toHaveLength(3)
    expect(text(html)).toBe('/* a\nb */\nx = 1')
  })

  it('falls back to a plain pass-through for unknown languages', () => {
    const html = highlight('GET /api', 'not-a-lang!!')
    expect(text(html)).toBe('GET /api')
  })
})
