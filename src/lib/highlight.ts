/**
 * 极简代码高亮(零依赖):按 字符串 → 注释 → 数字 → 关键字 → 装饰器/属性 → 标签/函数名 的优先级切词。
 * 只认博客代码块里最常见的几类 token,不追求语法完备。
 * 每段文本先转义再包 <span>,未识别的原样输出——永远不会漏出未转义的 HTML。
 */
type Lang = 'py' | 'js' | 'sh' | 'sql' | 'css' | 'html' | 'hash' | 'text'

const KEYWORDS: Partial<Record<Lang, string>> = {
  py: 'def class return if elif else for while import from as with try except finally raise lambda pass yield async await None True False in is not and or assert del print self',
  js: 'const let var function class return if else for while new this super import export from default async await try catch finally throw typeof instanceof in of null undefined true false yield static extends switch case break continue delete void console',
  sh: 'if then else elif fi for while do done case esac function in echo exit return local export source cd npm npx git curl sudo',
  sql: 'select from where insert into values update set delete create table drop alter index primary key join left right inner on group by order limit and or not null default unique',
  css: 'display position top right bottom left width height margin padding color background border radius flex grid font transition transform opacity overflow content justify align items gap inset',
}

const ALIASES: Record<string, Lang> = {
  python: 'py',
  python3: 'py',
  py: 'py',
  javascript: 'js',
  typescript: 'js',
  node: 'js',
  js: 'js',
  ts: 'js',
  jsx: 'js',
  tsx: 'js',
  mjs: 'js',
  cjs: 'js',
  vue: 'js',
  json: 'js',
  bash: 'sh',
  shell: 'sh',
  zsh: 'sh',
  console: 'sh',
  powershell: 'sh',
  ps1: 'sh',
  sh: 'sh',
  mysql: 'sql',
  postgres: 'sql',
  postgresql: 'sql',
  sqlite: 'sql',
  sql: 'sql',
  scss: 'css',
  less: 'css',
  css: 'css',
  xml: 'html',
  svg: 'html',
  html: 'html',
  yaml: 'hash',
  yml: 'hash',
  toml: 'hash',
  ini: 'hash',
}

const cache = new Map<Lang, RegExp>()

function regexFor(lang: Lang): RegExp {
  const cached = cache.get(lang)
  if (cached) return cached

  const alternatives: string[] = []
  const group = (name: string, source: string) => alternatives.push(`(?<${name}>${source})`)
  const quote = String.raw`"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'`
  const blockComment = String.raw`/\*[\s\S]*?\*/`

  if (lang === 'py') group('cmt', String.raw`"""[\s\S]*?"""|'''[\s\S]*?'''`)
  if (lang === 'html') group('cmt', String.raw`<!--[\s\S]*?-->`)
  else if (lang !== 'sh' && lang !== 'hash') group('cmt', blockComment)
  if (lang === 'sql') group('cmt', String.raw`--[^\n]*`)
  // 行注释:URL 里的 "//"(前面是冒号)和 "${#var}"、"$#" 里的 "#" 不算
  if (lang === 'js' || lang === 'css' || lang === 'text') group('cmt', String.raw`(?<!:)//[^\n]*`)
  if (lang === 'py' || lang === 'sh' || lang === 'hash')
    group('cmt', String.raw`(?<![\w&\${])#[^\n]*`)

  group('str', lang === 'js' ? `${quote}|(?:\`(?:\\\\.|[^\`\\\\])*\`)` : quote)
  if (lang === 'css') group('num', String.raw`#[0-9a-fA-F]{3,8}\b`)
  group('num', String.raw`\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b`)
  const keywords = KEYWORDS[lang]
  if (keywords) group('kw', `\\b(?:${keywords.replaceAll(' ', '|')})\\b`)
  if (lang === 'py') group('dec', String.raw`@[\w.]+`)
  if (lang === 'html') {
    group('kw', String.raw`</?[a-zA-Z][\w-]*|/?>`)
    group('dec', String.raw`[\w-]+(?=\s*=)`)
  } else {
    group('fn', String.raw`\b[A-Za-z_]\w*(?=\s*\()`)
  }

  const regex = new RegExp(alternatives.join('|'), 'g')
  cache.set(lang, regex)
  return regex
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ENTITIES[char]!)
}

/**
 * 把一段源码高亮成 HTML:每行包成 <span class="cl">,行号由 CSS 计数器生成。
 * 多行注释/字符串会被拆到各自的行里,行号不会错位。
 */
export function highlight(code: string, langHint = ''): string {
  const lang: Lang = ALIASES[langHint.toLowerCase()] ?? 'text'
  const regex = regexFor(lang)
  const lines: string[][] = [[]]
  const emit = (text: string, token?: string) => {
    text.split('\n').forEach((part, index) => {
      if (index > 0) lines.push([])
      if (part) {
        lines
          .at(-1)!
          .push(token ? `<span class="tok-${token}">${escapeHtml(part)}</span>` : escapeHtml(part))
      }
    })
  }

  let cursor = 0
  for (const match of code.matchAll(regex)) {
    const index = match.index!
    emit(code.slice(cursor, index))
    const kind = Object.keys(match.groups!).find((key) => match.groups![key] !== undefined)
    emit(match[0]!, kind)
    cursor = index + match[0]!.length
  }
  emit(code.slice(cursor))
  return lines.map((fragments) => `<span class="cl">${fragments.join('')}</span>`).join('\n')
}
