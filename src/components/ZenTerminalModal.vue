<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  fetchCategories,
  fetchPost,
  fetchPosts,
  fetchSearch,
  fetchTags,
  type PostSummary,
} from '@/api/posts'
import { useTerminalStore } from '@/stores/terminal'
import { useAudioStore } from '@/stores/audio'
import { useScenicStore } from '@/stores/scenic'
import { useWorldStore } from '@/stores/world'
import { soundscape } from '@/lib/soundscape'
import { currentTheme, saveTheme, type Theme } from '@/theme'
import { PROJECTS_DATA } from '@/data/projects'
import { extractTerms, mergeSearchHits } from '@/lib/ask'

interface TerminalItem {
  id: number
  title: string
  subtitle?: string
  path: string
}

interface OutputBlock {
  id: number
  promptDir?: string
  command?: string
  type: 'banner' | 'system' | 'output' | 'error' | 'success' | 'table'
  tag?: string
  tagType?: 'system' | 'info' | 'motto' | 'author' | 'error' | 'success'
  text?: string
  lines?: string[]
  items?: TerminalItem[]
}

const terminal = useTerminalStore()
const audioStore = useAudioStore()
const scenic = useScenicStore()
const world = useWorldStore()
const router = useRouter()

const inputQuery = ref('')
const inputEl = ref<HTMLInputElement | null>(null)
const logContainerEl = ref<HTMLElement | null>(null)
const displayMode = ref<'paper' | 'crt'>('paper')
const isExpanded = ref(false)

function toggleDisplayMode() {
  displayMode.value = displayMode.value === 'paper' ? 'crt' : 'paper'
  soundscape.playPageTurn()
}

function toggleExpanded() {
  isExpanded.value = !isExpanded.value
  soundscape.playShutterSlide()
}

function toggleRainSwitch() {
  soundscape.playKeyClick()
  world.setRain()
}

function toggleNightSwitch() {
  soundscape.playKeyClick()
  world.setTimeMode(world.effectiveTime === 'night' ? 'day' : 'night')
}

function toggleSoundSwitch() {
  const next = soundscape.toggle()
  world.setSoundscapeEnabled(next)
  if (next) soundscape.playChime()
}

function toggleZeroGSwitch() {
  soundscape.playKeyClick()
  world.setGravity(world.isZeroGravity ? 1 : 0)
}

function toggleInspectSwitch() {
  soundscape.playKeyClick()
  world.setInspect()
}

let nextBlockId = 1
const blocks = ref<OutputBlock[]>([])
const history = ref<string[]>([])
const historyIndex = ref<number>(-1)
const isBusy = ref(false)

const COMMANDS = [
  'help',
  'projects',
  'portfolio',
  'ls',
  'posts',
  'cat',
  'grep',
  'find',
  'tags',
  'categories',
  'goto',
  'cd',
  'skills',
  'contact',
  'theme',
  'whoami',
  'ask',
  'clear',
  'music',
  'scene',
  'rain',
  'night',
  'dawn',
  'day',
  'golden',
  'time',
  'wind',
  'gravity',
  'inspect',
  'xray',
  'aboutme',
  'hr',
  'recruiter',
  'sound',
  'lantern',
  'style',
  'reset',
  'exit',
]

/*
 * ask:自然语言提问。站内已经写明的事直接给答案(转成对应命令执行),
 * 其余问题抽出关键词去检索全站笔记。
 */
const KNOWN_ANSWERS: { test: RegExp; command?: string; reply?: string[] }[] = [
  { test: /你是谁|who are you|作者|名片|关于你|about you/i, command: 'cat about.md' },
  { test: /联系|邮箱|微信|找到你|contact|e-?mail/i, command: 'contact' },
  { test: /技术栈|技能|会用|擅长|stack|skill/i, command: 'skills' },
  { test: /作品|项目|做过|portfolio|project/i, command: 'projects' },
  { test: /音乐|歌|bgm|music/i, command: 'music' },
  { test: /主题|深色|浅色|暗色|亮色|夜间|theme|dark|light/i, reply: ['theme light / theme dark 切换到指定主题;', 'theme 或 theme toggle 在两者之间切换。'] },
  { test: /命令|指令|怎么用|能做什么|help|command/i, command: 'help' },
]

function addBlock(block: Omit<OutputBlock, 'id'>) {
  blocks.value.push({ ...block, id: nextBlockId++ })
  scrollToBottom()
}

function scrollToBottom() {
  void nextTick(() => {
    if (logContainerEl.value) {
      logContainerEl.value.scrollTop = logContainerEl.value.scrollHeight
    }
  })
}

function resetBanner() {
  blocks.value = [
    {
      id: nextBlockId++,
      type: 'banner',
    },
  ]
}

resetBanner()

async function answer(question: string) {
  if (!question) {
    addBlock({ type: 'error', tag: '[ask]', tagType: 'error', text: '用法: ask <问题> (例: ask 如何学习 agent)' })
    return
  }

  const known = KNOWN_ANSWERS.find((item) => item.test.test(question))
  if (known?.command) {
    addBlock({ type: 'success', tag: '[ask]', tagType: 'success', text: '这个我知道——' })
    await handleCommand(known.command, false)
    return
  }
  if (known?.reply) {
    addBlock({ type: 'output', tag: '[ask]', tagType: 'info', lines: known.reply })
    return
  }

  const terms = extractTerms(question)
  if (terms.length === 0) {
    addBlock({ type: 'error', tag: '[ask]', tagType: 'error', text: '没听清想问什么。试试: ask 如何学习 agent' })
    return
  }
  isBusy.value = true
  try {
    const posts = mergeSearchHits(await Promise.all(terms.map((term) => fetchSearch(term))))
    if (posts.length === 0) {
      addBlock({
        type: 'output',
        tag: '[ask]',
        tagType: 'info',
        lines: [`笔记里暂时没有和「${terms.slice(0, 3).join(' / ')}」相关的内容。`, '换个说法再问,或输入 ls 看看现有的卷轴。'],
      })
    } else {
      addBlock({
        type: 'table',
        tag: '[ask]',
        tagType: 'success',
        text: `围绕「${question}」,我在笔记里找到 ${posts.length} 篇相关的:`,
        items: posts.slice(0, 5).map((p: PostSummary) => ({
          id: p.id,
          title: p.title,
          subtitle: `${p.category?.name ?? '随笔'} · ${p.published_at.slice(0, 10)}`,
          path: `/posts/${p.id}`,
        })),
      })
    }
  } catch {
    addBlock({ type: 'error', tag: '[ask]', tagType: 'error', text: '检索失败,请稍后重试。' })
  } finally {
    isBusy.value = false
  }
}

async function handleCommand(raw: string, remember = true) {
  const trimmed = raw.trim()
  if (!trimmed) return

  // ask 代为执行的命令不进历史:按 ↑ 翻到的应该是访客自己敲过的指令
  if (remember) history.value.push(trimmed)
  historyIndex.value = -1

  const [cmd, ...args] = trimmed.split(/\s+/)
  const command = (cmd ?? '').toLowerCase()
  const argStr = args.join(' ')

  addBlock({
    type: 'system',
    promptDir: '~/peaceful-mind',
    command: trimmed,
  })

  switch (command) {
    case 'help':
    case '?':
      addBlock({
        type: 'output',
        tag: '[help]',
        tagType: 'system',
        lines: [
          'AVAILABLE COMMANDS: (常用指令集)',
          '  projects / p        列出精选作品集矩阵 (点击直达/体验)',
          '  ls / posts          列出最近发布的文章卷轴 (点击即阅)',
          '  cat <id|about.md>   在终端快速预览指定文章或个人名片 (例: cat 1, cat about.md)',
          '  grep / find <词>    穿透检索全站文章 (例: grep fastapi)',
          '  tags                展示全站思考标签云与篇数',
          '  categories          展示全域分类目录与篇数',
          '  goto / cd <页面>    快速穿梭路由 (home, projects, posts, categories, tags, about)',
          '  skills              展示个人全栈技术栈与能力图谱',
          '  contact             获取开发者公开联络通道',
          '  theme [light|dark]  切换或查看当前界面主题 (light, dark, toggle)',
          '  music [subcmd]      终端音乐播放器 (play, pause, next, prev, vol <0-100>)',
          '  scene [0-3]         切换背景全景 (不带参数切到下一张; 手机上没有铭牌,用这条)',
          '  whoami              打印当前终端访客权限与身份',
          '  ask <问题>          自然语言提问:站内写明的直接回答,其余去笔记里找 (例: ask 如何学习 agent)',
          '  clear               清空屏幕并重置回初始视窗',
          '  exit / quit         退出终端控制台 (快捷键: ESC)',
          '',
          'WORLD PHYSICS: (改写花园物理世界)',
          '  rain [on|off]       开启/停止全屏雨滴与玻璃水珠',
          '  night / dawn / day / golden  实时改写昼夜天色与萤火虫 (time auto 恢复现实时间)',
          '  wind <0-10>         调节风力(影响雨丝、花瓣、纸鸢与风声)',
          '  gravity <0|1>       0 = 开启失重漂浮物理, 1 = 恢复重力',
          '  xray                切换光学透视镜 (或在首页按住 Shift 检视建筑轮廓)',
          '  aboutme / hr        打开 ABOUT ME 个人档案（同步 GitHub 真实经历与开源贡献）',
          '  sound [on|off]      开启/关闭 5 幕程序化空间声场与拟音',
          '  lantern <寄语>      向水庭院放一盏发光纸灯留言',
          '  style [paper|crt]   切换控制台介质: 米黄电报纸带 (paper) ⇄ 琥珀磷光屏 (crt)',
          '  reset               恢复全部天色与物理参数至默认状态',
        ],
      })
      break

    case 'music': {
      const sub = args[0]?.toLowerCase()
      if (sub === 'play') {
        audioStore.play()
        addBlock({ type: 'output', tag: '[music]', tagType: 'success', text: `▶️ 正在播放: ${audioStore.currentTrack.title}` })
      } else if (sub === 'pause') {
        audioStore.pause()
        addBlock({ type: 'output', tag: '[music]', tagType: 'info', text: `⏸️ 已暂停: ${audioStore.currentTrack.title}` })
      } else if (sub === 'next') {
        audioStore.next()
        addBlock({ type: 'output', tag: '[music]', tagType: 'success', text: `⏭️ 切歌: ${audioStore.currentTrack.title}` })
      } else if (sub === 'prev') {
        audioStore.prev()
        addBlock({ type: 'output', tag: '[music]', tagType: 'success', text: `⏮️ 切歌: ${audioStore.currentTrack.title}` })
      } else if (sub === 'vol' || sub === 'v') {
        const val = parseInt(args[1] || '')
        if (!isNaN(val) && val >= 0 && val <= 100) {
          audioStore.setVolume(val / 100)
          addBlock({ type: 'output', tag: '[music]', tagType: 'info', text: `🔊 音量已设置为: ${val}%` })
        } else {
          addBlock({ type: 'output', tag: '[music]', tagType: 'info', text: `🔊 当前音量: ${Math.round(audioStore.volume * 100)}%` })
        }
      } else {
        addBlock({
          type: 'output',
          tag: '[music]',
          tagType: 'info',
          lines: [
            `🎵 当前状态: ${audioStore.isPlaying ? '播放中 ▶️' : '已暂停 ⏸️'}`,
            `🎵 当前曲目: ${audioStore.currentTrack.title}`,
            `🔊 当前音量: ${Math.round(audioStore.volume * 100)}%`,
            '',
            '支持的子命令: play, pause, next, prev, vol <0-100>'
          ]
        })
      }
      break
    }

    case 'scene': {
      const index = parseInt(args[0] ?? '')
      if (!isNaN(index)) scenic.setScene(index)
      else scenic.nextScene()
      addBlock({
        type: 'output',
        tag: '[scene]',
        tagType: 'success',
        text: `🏔️ 当前全景: ${scenic.currentScenic.title} — ${scenic.currentScenic.artistLine}`,
      })
      break
    }

    case 'projects':
    case 'portfolio':
    case 'p':
      addBlock({
        type: 'table',
        tag: '[portfolio]',
        tagType: 'info',
        text: `精选作品集 (共 ${PROJECTS_DATA.length} 件作品，点击跳转体验):`,
        items: PROJECTS_DATA.map((p, idx) => ({
          id: idx + 1,
          title: `${p.title} · ${p.subtitle}`,
          subtitle: `${p.category.toUpperCase()} · ${p.statusLabel} (${p.year})`,
          path: p.demoUrl && p.demoUrl.startsWith('/') ? p.demoUrl : '/projects',
        })),
      })
      break

    case 'skills':
      addBlock({
        type: 'output',
        tag: '[skills]',
        tagType: 'system',
        lines: [
          'CORE TECHNICAL MATRIX (基于 GitHub @Azusa010):',
          '  [LANGUAGES]  Python, TypeScript, JavaScript, Rust, Vue 3, Electron',
          '  [AI & DATA]  Local-first Agent Runtime, RAG, Memory & Eval (GAIA / tau-bench)',
          '  [BACKEND]    Rust (Tokio / Axum), Python (FastAPI / SQLAlchemy), MySQL',
          '  [QUALITY]    pnpm verify Monorepo · Vitest · Pytest · ESLint · Ruff',
        ],
      })
      break

    case 'contact':
      addBlock({
        type: 'output',
        tag: '[contact]',
        tagType: 'info',
        lines: [
          'CONNECT CHANNELS (联络渠道):',
          '  GitHub:    https://github.com/Azusa010',
          '  Email:     m3171470760@gmail.com',
          '  Blog:      https://saki-blog.vercel.app/',
          '  Status:    开放 AI Agent / 开发者工具方向的实习与合作机会',
        ],
      })
      break

    case 'clear':
    case 'cls':
      resetBanner()
      break

    case 'exit':
    case 'quit':
    case 'q':
      terminal.close()
      break

    case 'whoami':
      addBlock({
        type: 'output',
        tag: '[whoami]',
        tagType: 'info',
        lines: [
          'guest@zen-terminal',
          'HOST: SakiBlog Cyber Pastoral Workspace',
          'PRIVILEGES: Interactive Read · Client Grep · Route Hop',
        ],
      })
      break

    case 'ls':
    case 'posts':
      isBusy.value = true
      try {
        const data = await fetchPosts(1, 10)
        if (data.items.length === 0) {
          addBlock({ type: 'output', tag: '[info]', tagType: 'info', text: '暂无公开文章。' })
        } else {
          addBlock({
            type: 'table',
            tag: '[articles]',
            tagType: 'info',
            text: `已加载 ${data.items.length} 篇最新卷轴 (点击标题或执行 cat <ID> 阅览):`,
            items: data.items.map((p: PostSummary) => ({
              id: p.id,
              title: p.title,
              subtitle: `${p.category?.name ?? '随笔'} · ${p.published_at.slice(0, 10)}`,
              path: `/posts/${p.id}`,
            })),
          })
        }
      } catch {
        addBlock({
          type: 'error',
          tag: '[error]',
          tagType: 'error',
          text: '无法拉取文章列表，请检查网络或后端状态。',
        })
      } finally {
        isBusy.value = false
      }
      break

    case 'cat':
      if (!argStr) {
        addBlock({
          type: 'error',
          tag: '[error]',
          tagType: 'error',
          text: '用法: cat <文章ID | about.md | welcome>',
        })
        break
      }
      if (argStr === 'about' || argStr === 'about.md' || argStr === 'bio') {
        addBlock({
          type: 'output',
          tag: '[identity]',
          tagType: 'system',
          lines: [
            '==================================================',
            'PROFILE: Azusa010 (在校学生 · AI Agent & Fullstack Developer)',
            'FOCUS:   saki-bot (本地 Agent 运行时) · GeminiLink (Rust 桥接器)',
            'STACK:   Python · TypeScript · Rust · Vue 3 · Electron · FastAPI',
            'EMAIL:   m3171470760@gmail.com · GitHub: github.com/Azusa010',
            '==================================================',
          ],
        })
      } else if (argStr === 'welcome' || argStr === 'welcome.txt') {
        addBlock({
          type: 'output',
          tag: '[welcome]',
          tagType: 'motto',
          lines: [
            'In words, meet a bigger world.',
            ' - SakiBlog 禅意终端 v2.0',
          ],
        })
      } else {
        const id = Number(argStr)
        if (Number.isNaN(id) || id <= 0) {
          addBlock({
            type: 'error',
            tag: '[error]',
            tagType: 'error',
            text: `未知文件或文章 ID: ${argStr}`,
          })
          break
        }
        isBusy.value = true
        try {
          const detail = await fetchPost(id)
          addBlock({
            type: 'output',
            tag: `[article #${detail.id}]`,
            tagType: 'system',
            lines: [
              detail.title,
              `分类: ${detail.category?.name ?? '未分类'} · 发布于: ${detail.published_at.slice(0, 10)} · 预计阅读: ${detail.reading_minutes ?? 3} 分钟`,
              '--------------------------------------------------',
              detail.summary || '（此文章暂无摘要）',
              '--------------------------------------------------',
            ],
            items: [
              {
                id: detail.id,
                title: `打开完整正文: ${detail.title}`,
                path: `/posts/${detail.id}`,
              },
            ],
          })
        } catch {
          addBlock({
            type: 'error',
            tag: '[error]',
            tagType: 'error',
            text: `未找到 ID 为 ${id} 的文章。`,
          })
        } finally {
          isBusy.value = false
        }
      }
      break

    case 'grep':
    case 'find':
    case 'search':
      if (!argStr) {
        addBlock({
          type: 'error',
          tag: '[error]',
          tagType: 'error',
          text: '用法: grep <搜索关键词>',
        })
        break
      }
      isBusy.value = true
      try {
        const res = await fetchSearch(argStr)
        if (res.items.length === 0) {
          addBlock({
            type: 'output',
            tag: '[grep]',
            tagType: 'info',
            text: `未匹配到包含「${argStr}」的文章。`,
          })
        } else {
          addBlock({
            type: 'table',
            tag: '[grep]',
            tagType: 'info',
            text: `关键词「${argStr}」匹配到 ${res.total} 篇文章:`,
            items: res.items.map((p) => ({
              id: p.id,
              title: p.title,
              subtitle: `${p.category?.name ?? '全域'} · ${p.published_at.slice(0, 10)}`,
              path: `/posts/${p.id}`,
            })),
          })
        }
      } catch {
        addBlock({
          type: 'error',
          tag: '[error]',
          tagType: 'error',
          text: '检索请求失败，请稍后重试。',
        })
      } finally {
        isBusy.value = false
      }
      break

    case 'tags':
      isBusy.value = true
      try {
        const list = await fetchTags()
        if (list.length === 0) {
          addBlock({ type: 'output', tag: '[info]', tagType: 'info', text: '目前暂无标签。' })
        } else {
          addBlock({
            type: 'output',
            tag: '[tags]',
            tagType: 'info',
            lines: [
              '思考标签云 (TAGS):',
              ...list.map((t) => `  #${t.name.padEnd(16, ' ')} (${t.article_count} 篇)`),
            ],
            items: list.map((t) => ({
              id: t.id,
              title: `#${t.name} (${t.article_count} 篇)`,
              path: `/tags/${t.id}`,
            })),
          })
        }
      } catch {
        addBlock({
          type: 'error',
          tag: '[error]',
          tagType: 'error',
          text: '获取标签失败。',
        })
      } finally {
        isBusy.value = false
      }
      break

    case 'categories':
    case 'cats':
      isBusy.value = true
      try {
        const list = await fetchCategories()
        if (list.length === 0) {
          addBlock({ type: 'output', tag: '[info]', tagType: 'info', text: '目前暂无分类。' })
        } else {
          addBlock({
            type: 'output',
            tag: '[categories]',
            tagType: 'info',
            lines: [
              '全域分类目录 (CATEGORIES):',
              ...list.map((c) => `  [0${c.id}] ${c.name.padEnd(14, ' ')} (${c.article_count} 篇)`),
            ],
            items: list.map((c) => ({
              id: c.id,
              title: `${c.name} (${c.article_count} 篇)`,
              path: `/categories/${c.id}`,
            })),
          })
        }
      } catch {
        addBlock({
          type: 'error',
          tag: '[error]',
          tagType: 'error',
          text: '获取分类失败。',
        })
      } finally {
        isBusy.value = false
      }
      break

    case 'goto':
    case 'cd': {
      const target = argStr.toLowerCase()
      const routeMap: Record<string, string> = {
        '~': '/',
        'home': '/',
        '/': '/',
        'projects': '/projects',
        'portfolio': '/projects',
        'posts': '/posts',
        'articles': '/posts',
        'categories': '/categories',
        'tags': '/tags',
        'about': '/about',
        'search': '/search',
        'admin': '/admin/posts',
      }
      const dest = routeMap[target]
      if (dest) {
        addBlock({
          type: 'success',
          tag: '[goto]',
          tagType: 'success',
          text: `正在穿梭至: ${dest}`,
        })
        await router.push(dest)
        terminal.close()
      } else {
        addBlock({
          type: 'error',
          tag: '[error]',
          tagType: 'error',
          text: `未知目标页面: ${argStr}。可用: home, posts, categories, tags, about, admin`,
        })
      }
      break
    }

    case 'theme': {
      const mode = argStr.toLowerCase()
      const current = currentTheme()
      let nextTheme: Theme = current
      if (mode === 'light') nextTheme = 'light'
      else if (mode === 'dark') nextTheme = 'dark'
      else if (mode === 'toggle' || !mode) nextTheme = current === 'dark' ? 'light' : 'dark'
      else {
        addBlock({
          type: 'error',
          tag: '[error]',
          tagType: 'error',
          text: '用法: theme [light | dark | toggle]',
        })
        break
      }
      saveTheme(nextTheme)
      addBlock({
        type: 'success',
        tag: '[theme]',
        tagType: 'success',
        text: `主题已切换至: ${nextTheme === 'dark' ? '暮霭苍穹 (Dark)' : '暖纸象牙白 (Light)'}`,
      })
      break
    }

    case 'ask':
    case '问':
      await answer(argStr)
      break

    case 'rain': {
      const sub = args[0]?.toLowerCase()
      const next = sub === 'on' ? true : sub === 'off' ? false : !world.isRaining
      world.setRain(next)
      addBlock({
        type: 'success',
        tag: '[weather]',
        tagType: 'success',
        text: next ? '🌧️ 温室玻璃开始落雨——风声与细雨已入场。' : '🌤️ 雨停了，玻璃上的水痕慢慢散去。',
      })
      break
    }

    case 'night':
    case 'dawn':
    case 'day':
    case 'golden': {
      world.setTimeMode(command)
      const labels: Record<string, string> = {
        dawn: '🌅 晨雾微曦 (Dawn) 已降临。',
        day: '☀️ 日光天幕 (Day) 已恢复。',
        golden: '🌇 黄昏琥珀光 (Golden Hour) 洒满花园。',
        night: '🌙 夜幕低垂 (Night)——萤火虫已在林间点亮。',
      }
      addBlock({
        type: 'success',
        tag: '[sky]',
        tagType: 'success',
        text: labels[command] ?? `天色已切换为 ${command}`,
      })
      break
    }

    case 'time': {
      const mode = args[0]?.toLowerCase()
      if (mode === 'auto' || mode === 'dawn' || mode === 'day' || mode === 'golden' || mode === 'night') {
        world.setTimeMode(mode)
        addBlock({
          type: 'success',
          tag: '[time]',
          tagType: 'success',
          text: `时钟模式已设为: ${mode} (当前天色: ${world.effectiveTime})`,
        })
      } else {
        addBlock({
          type: 'output',
          tag: '[time]',
          tagType: 'info',
          text: `当前模式: ${world.timeMode} · 生效天色: ${world.effectiveTime}。用法: time <auto|dawn|day|golden|night>`,
        })
      }
      break
    }

    case 'wind': {
      const val = Number(args[0])
      if (!Number.isFinite(val)) {
        addBlock({
          type: 'output',
          tag: '[wind]',
          tagType: 'info',
          text: `当前风速: ${world.wind} / 10。用法: wind <0-10> (例: wind 8)`,
        })
      } else {
        world.setWind(val)
        addBlock({
          type: 'success',
          tag: '[wind]',
          tagType: 'success',
          text: `🍃 风力已调至 ${world.wind} / 10 —— 花瓣、雨丝与纸鸢正随之起舞。`,
        })
      }
      break
    }

    case 'gravity': {
      const rawG = args[0]
      const g = rawG === undefined ? (world.isZeroGravity ? 1 : 0) : Number(rawG)
      if (!Number.isFinite(g)) {
        addBlock({
          type: 'error',
          tag: '[gravity]',
          tagType: 'error',
          text: '用法: gravity <0 | 1>',
        })
      } else {
        world.setGravity(g)
        addBlock({
          type: 'success',
          tag: '[gravity]',
          tagType: 'success',
          text:
            world.gravity === 0
              ? '🪐 失重模式已启动 (0G)——关闭终端，用鼠标轻轻拨动漂浮的页面吧。'
              : '🌍 地球重力已恢复 (1G)。',
        })
      }
      break
    }

    case 'inspect': {
      const sub = args[0]?.toLowerCase()
      const next = sub === 'on' ? true : sub === 'off' ? false : !world.inspectMode
      world.setInspect(next)
      addBlock({
        type: 'success',
        tag: '[inspect]',
        tagType: 'success',
        text: next ? '📐 建筑透视状态已切换。' : '📐 建筑透视状态已关闭。',
      })
      break
    }

    case 'xray': {
      const sub = args[0]?.toLowerCase()
      const next = sub === 'on' ? true : sub === 'off' ? false : !world.xrayLensActive
      world.setXrayLens(next)
      addBlock({
        type: 'success',
        tag: '[lens]',
        tagType: 'success',
        text: next ? '🔍 光学透视镜已锁定开启（移动鼠标即可透视建筑轮廓）。' : '🔍 光学透视镜已关闭。',
      })
      break
    }

    case 'aboutme':
    case 'hr':
    case 'recruiter': {
      world.openRecruiter()
      terminal.close()
      break
    }

    case 'sound': {
      const sub = args[0]?.toLowerCase()
      const next =
        sub === 'on'
          ? soundscape.enable()
          : sub === 'off'
            ? (soundscape.disable(), false)
            : soundscape.toggle()
      world.setSoundscapeEnabled(next)
      if (next) soundscape.playChime()
      addBlock({
        type: 'success',
        tag: '[sound]',
        tagType: 'success',
        text: next ? '🎧 5 幕程序化空间声场已开启。' : '🔇 空间声场已静音。',
      })
      break
    }

    case 'lantern': {
      if (!argStr) {
        addBlock({
          type: 'output',
          tag: '[lantern]',
          tagType: 'info',
          text: `当前水庭院共漂浮着 ${world.lanterns.length} 盏水灯。用法: lantern <一句留言>`,
        })
      } else {
        const added = world.addLantern(argStr, undefined, undefined, '终端旅人')
        if (added) {
          soundscape.playChime()
          addBlock({
            type: 'success',
            tag: '[lantern]',
            tagType: 'success',
            text: `🏮 水灯已放入水庭院：「${added.message}」(回到首页 Scene 4 即可看见它发光漂浮)`,
          })
        }
      }
      break
    }

    case 'style': {
      const sub = args[0]?.toLowerCase()
      if (sub === 'paper' || sub === 'tape') {
        displayMode.value = 'paper'
      } else if (sub === 'crt' || sub === 'amber' || sub === 'phosphor') {
        displayMode.value = 'crt'
      } else {
        displayMode.value = displayMode.value === 'paper' ? 'crt' : 'paper'
      }
      soundscape.playPageTurn()
      addBlock({
        type: 'success',
        tag: '[style]',
        tagType: 'success',
        text:
          displayMode.value === 'paper'
            ? '📜 已切换为「米黄穿孔电报纸带 (Paper Tape)」介质。'
            : '📟 已切换为「深苔琥珀磷光屏 (Amber CRT)」介质。',
      })
      break
    }

    case 'reset': {
      world.resetWorld()
      addBlock({
        type: 'success',
        tag: '[world]',
        tagType: 'success',
        text: '✨ 已恢复全部物理规则、天气与天色至默认状态。',
      })
      break
    }

    default:
      addBlock({
        type: 'error',
        tag: '[error]',
        tagType: 'error',
        text: `command not found: "${cmd}". 输入 "help" 或点击快捷胶囊。`,
      })
  }

  scrollToBottom()
}

function submitCurrentInput() {
  const q = inputQuery.value
  inputQuery.value = ''
  void handleCommand(q)
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace') {
    soundscape.playKeyClick()
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (history.value.length === 0) return
    if (historyIndex.value === -1) {
      historyIndex.value = history.value.length - 1
    } else if (historyIndex.value > 0) {
      historyIndex.value -= 1
    }
    inputQuery.value = history.value[historyIndex.value] ?? ''
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (historyIndex.value !== -1) {
      if (historyIndex.value < history.value.length - 1) {
        historyIndex.value += 1
        inputQuery.value = history.value[historyIndex.value] ?? ''
      } else {
        historyIndex.value = -1
        inputQuery.value = ''
      }
    }
  } else if (e.key === 'Tab') {
    e.preventDefault()
    const prefix = inputQuery.value.trim().toLowerCase()
    if (!prefix) return
    const match = COMMANDS.find((c) => c.startsWith(prefix))
    if (match) {
      inputQuery.value = `${match} `
    }
  }
}

function navigateTo(path: string) {
  void router.push(path)
  terminal.close()
}

function checkAndRunPendingCommand() {
  const cmd = terminal.consumePendingCommand()
  if (cmd) {
    void handleCommand(cmd)
  }
}

// 聚焦与模态监听
watch(
  () => terminal.isOpen,
  (open) => {
    if (open) {
      void nextTick(() => {
        checkAndRunPendingCommand()
        inputEl.value?.focus()
        scrollToBottom()
      })
    }
  },
)

watch(
  () => terminal.pendingCommand,
  (cmd) => {
    if (cmd && terminal.isOpen) {
      checkAndRunPendingCommand()
    }
  },
)

function onGlobalKey(e: KeyboardEvent) {
  // Ctrl+K / Cmd+K
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
    e.preventDefault()
    terminal.toggle()
    return
  }

  // 反引号唤出 (当焦点不在任何 input/textarea 时)
  if (e.key === '`' && !terminal.isOpen) {
    const target = e.target as HTMLElement | null
    if (target?.tagName !== 'INPUT' && target?.tagName !== 'TEXTAREA') {
      e.preventDefault()
      terminal.open()
      return
    }
  }

  // ESC 退出
  if (e.key === 'Escape' && terminal.isOpen) {
    e.preventDefault()
    terminal.close()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKey)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKey)
})
</script>

<template>
  <Transition name="term-fade">
    <div
      v-if="terminal.isOpen"
      class="terminal-backdrop"
      role="dialog"
      aria-modal="false"
      aria-label="植物园黄铜电传控制台"
    >
      <div
        class="terminal-chassis"
        :class="{ 'is-expanded': isExpanded }"
        :data-surface="displayMode"
      >
        <!-- 黄铜仪表顶栏 (告别 macOS 红黄绿三点：铭牌 + 实体世界物理拨片 + 介质/高度切换) -->
        <header class="terminal-bar">
          <div class="instrument-brand">
            <span class="brass-rivet" aria-hidden="true" />
            <span class="instrument-plate">SAKI TELETYPE · NO. 04</span>
            <span class="instrument-telemetry">
              {{ world.effectiveTime.toUpperCase() }} · W{{ world.wind }} · {{ world.gravity }}G
            </span>
          </div>

          <!-- 实体物理世界拨片开关 (点按即实时改写上方花园) -->
          <div class="brass-switches" role="group" aria-label="物理世界拨片">
            <button
              type="button"
              class="brass-switch"
              :class="{ 'is-on': world.isRaining }"
              title="切换全屏细雨 (rain)"
              @click="toggleRainSwitch"
            >
              <span class="switch-led" aria-hidden="true" />雨
            </button>
            <button
              type="button"
              class="brass-switch"
              :class="{ 'is-on': world.effectiveTime === 'night' }"
              title="切换昼夜与萤火虫 (night/day)"
              @click="toggleNightSwitch"
            >
              <span class="switch-led" aria-hidden="true" />夜
            </button>
            <button
              type="button"
              class="brass-switch"
              :class="{ 'is-on': world.soundscapeEnabled }"
              title="切换空间声场 (sound)"
              @click="toggleSoundSwitch"
            >
              <span class="switch-led" aria-hidden="true" />声
            </button>
            <button
              type="button"
              class="brass-switch"
              :class="{ 'is-on': world.isZeroGravity }"
              title="切换失重漂浮物理 (gravity 0)"
              @click="toggleZeroGSwitch"
            >
              <span class="switch-led" aria-hidden="true" />0G
            </button>
            <button
              type="button"
              class="brass-switch"
              :class="{ 'is-on': world.inspectMode }"
              title="切换建筑蓝图网格 (inspect)"
              @click="toggleInspectSwitch"
            >
              <span class="switch-led" aria-hidden="true" />蓝图
            </button>
          </div>

          <div class="instrument-controls">
            <button
              type="button"
              class="bezel-btn"
              title="切换显示介质：米黄穿孔纸带 ⇄ 琥珀磷光屏 (style)"
              @click="toggleDisplayMode"
            >
              {{ displayMode === 'paper' ? '📟 琥珀屏' : '📜 纸带' }}
            </button>
            <button
              type="button"
              class="bezel-btn"
              :title="isExpanded ? '收回到贴底观测条' : '展开完整工作台'"
              @click="toggleExpanded"
            >
              {{ isExpanded ? '贴底 ⌄' : '展开 ⌃' }}
            </button>
            <button
              type="button"
              class="bezel-btn bezel-btn--close"
              title="收起控制台 (ESC)"
              aria-label="关闭终端"
              @click="terminal.close()"
            >
              收起 [ESC]
            </button>
          </div>
        </header>

        <!-- 电传纸带 / 琥珀磷光输出舱 -->
        <div ref="logContainerEl" class="terminal-body" @click="inputEl?.focus()">
          <div v-for="block in blocks" :key="block.id" class="output-block" :class="block.type">
            <!-- 经典开场横幅与快捷胶囊 -->
            <div v-if="block.type === 'banner'" class="zen-welcome-card">
              <div class="welcome-line">
                <span class="tag tag-system">[system]</span>
                <span class="text">Welcome to the Zen Terminal v1.0.0</span>
              </div>
              <div class="welcome-line">
                <span class="tag tag-info">[info]</span>
                <span class="text">
                  自然与代码在此交汇。输入
                  <button type="button" class="inline-cmd" @click="handleCommand('help')">help</button>
                  查看全部命令，或直接拨动上方黄铜开关改写花园天色与重力。
                </span>
              </div>
              <div class="welcome-line">
                <span class="tag tag-motto">[motto]</span>
                <span class="text">"Talk is cheap. Show me the code. - 但别忘了抬头看看风景。"</span>
              </div>
              <div class="welcome-line author-line">
                <span class="tag tag-author">[author]</span>
                <span class="text">
                  <strong>Saki</strong> · Full-Stack &amp; Creative Engineering
                  <span class="bio-inline">· In words, meet a bigger world.</span>
                </span>
              </div>

              <!-- 快捷命令胶囊 -->
              <div class="quick-capsules" aria-label="快捷指令胶囊">
                <button type="button" class="capsule" @click="handleCommand('projects')">projects</button>
                <button type="button" class="capsule" @click="handleCommand('ls')">ls</button>
                <button type="button" class="capsule" @click="handleCommand('cat about.md')">cat about.md</button>
                <button type="button" class="capsule" @click="handleCommand('clear')">clear</button>
              </div>
            </div>

            <!-- 用户命令输入回显行 -->
            <div v-else-if="block.type === 'system'" class="block-prompt-line">
              <span class="prompt-arrow" aria-hidden="true">➜</span>
              <span class="prompt-dir">{{ block.promptDir || '~/peaceful-mind' }}</span>
              <span class="prompt-cmd">{{ block.command }}</span>
            </div>

            <!-- 输出多行文本 -->
            <div v-else class="block-output-content">
              <div v-if="block.tag || block.text" class="output-header-line">
                <span v-if="block.tag" class="tag" :class="`tag-${block.tagType || 'info'}`">{{ block.tag }}</span>
                <span v-if="block.text" class="text" :class="{ 'text-error': block.type === 'error' }">{{ block.text }}</span>
              </div>

              <pre v-if="block.lines" class="block-pre">{{ block.lines.join('\n') }}</pre>

              <!-- 结构化列表卡片 -->
              <div v-if="block.items && block.items.length > 0" class="block-items">
                <button
                  v-for="item in block.items"
                  :key="item.path"
                  type="button"
                  class="item-link"
                  @click="navigateTo(item.path)"
                >
                  <span class="item-no">[{{ String(item.id).padStart(2, '0') }}]</span>
                  <span class="item-title">{{ item.title }}</span>
                  <span v-if="item.subtitle" class="item-sub">{{ item.subtitle }}</span>
                  <span class="item-arrow" aria-hidden="true">↵</span>
                </button>
              </div>
            </div>
          </div>

          <!-- 加载中指示器 -->
          <div v-if="isBusy" class="block-busy">
            <span class="spinner" aria-hidden="true"></span>
            <span>正在检索档案 . . .</span>
          </div>

          <!-- 交互命令输入狭缝 -->
          <form class="cli-input-row" @submit.prevent="submitCurrentInput">
            <label for="zen-cli-input" class="cli-lead">
              <span class="prompt-arrow" aria-hidden="true">➜</span>
              <span class="prompt-dir">~/garden</span>
            </label>
            <input
              id="zen-cli-input"
              ref="inputEl"
              v-model="inputQuery"
              type="text"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck="false"
              class="cli-field"
              placeholder="输入指令（试试 rain on / night / wind 8 / gravity 0 / style crt / help）..."
              @keydown="onKeyDown"
            />
          </form>
        </div>

        <!-- 底部铸铁与唱片旋钮条 -->
        <footer class="terminal-footer">
          <div class="footer-status-nav">
            <button type="button" class="cta-primary status-link" @click="navigateTo('/projects')">
              <span>标本室 · Works</span>
            </button>
            <span class="status-sep">·</span>
            <button type="button" class="cta-secondary status-link" @click="navigateTo('/posts')">
              水庭院 · Notes
            </button>
            <span class="status-sep">·</span>
            <button type="button" class="cta-secondary status-link" @click="navigateTo('/about')">
              温室 · About
            </button>
          </div>

          <div class="footer-telemetry">
            <!-- Mini Turntable Controls -->
            <div class="mini-music-player">
              <button type="button" class="turntable-btn" title="上一首" @click.stop="audioStore.prev()">⏮</button>
              <button
                type="button"
                class="turntable-btn"
                :title="audioStore.isPlaying ? '暂停' : '播放'"
                @click.stop="audioStore.toggle()"
              >
                {{ audioStore.isPlaying ? '⏸' : '▶' }}
              </button>
              <button type="button" class="turntable-btn" title="下一首" @click.stop="audioStore.next()">⏭</button>
              <span class="music-title" :title="audioStore.currentTrack?.title">
                {{ audioStore.currentTrack?.title || 'Ambient Tape' }}
              </span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                :value="audioStore.volume"
                class="vol-slider"
                title="音量调节"
                @input="e => audioStore.setVolume(parseFloat((e.target as HTMLInputElement).value))"
              />
            </div>

            <button
              type="button"
              class="telemetry-btn"
              title="还原天色与物理参数 (reset)"
              @click="handleCommand('reset')"
            >
              <span>↺ 重置物理</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/* 不压黑背景、不拦截上方风景点击：抬头就能实时看见花园落雨、点灯、失重 */
.terminal-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal, 100);
  background: transparent;
  pointer-events: none;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 0 max(0.75rem, 2.5vw) 0.9rem;
}

/* 铸铁深苔绿 + 黄铜压边电传底盘 */
.terminal-chassis {
  pointer-events: auto;
  width: min(64rem, 96vw);
  height: min(23.5rem, 44vh);
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #1b271c 0%, #141e15 100%);
  border: 1.5px solid rgba(208, 173, 112, 0.55);
  border-radius: 10px 10px 6px 6px;
  box-shadow:
    0 -14px 48px rgba(6, 12, 8, 0.48),
    0 20px 56px rgba(4, 9, 6, 0.58),
    inset 0 1px 0 rgba(246, 224, 178, 0.25);
  overflow: hidden;
  font-family: var(--font-mono);
  transition: height 320ms cubic-bezier(0.16, 1, 0.3, 1);
}

.terminal-chassis.is-expanded {
  height: min(42rem, 78vh);
}

/* 黄铜仪表顶栏 */
.terminal-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.6rem 1rem;
  padding: 0.6rem 1rem;
  background: linear-gradient(180deg, #253426, #1a261b);
  border-bottom: 1px solid rgba(208, 173, 112, 0.36);
  user-select: none;
}

.instrument-brand {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.brass-rivet {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: radial-gradient(circle at 35% 35%, #f7e3b7, #9c7941);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
}

.instrument-plate {
  padding: 0.16rem 0.55rem;
  border: 1px solid rgba(213, 178, 120, 0.52);
  background: linear-gradient(180deg, rgba(213, 178, 120, 0.18), rgba(164, 129, 72, 0.08));
  color: #f3dba8;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.14em;
}

.instrument-telemetry {
  font-size: 0.66rem;
  letter-spacing: 0.1em;
  color: rgba(244, 239, 230, 0.62);
}

/* 实体黄铜世界拨片 */
.brass-switches {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-wrap: wrap;
}

.brass-switch {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  padding: 0.22rem 0.58rem;
  border-radius: 2px;
  border: 1px solid rgba(213, 178, 120, 0.3);
  background: rgba(12, 19, 13, 0.62);
  color: rgba(244, 239, 230, 0.76);
  font-family: inherit;
  font-size: 0.72rem;
  cursor: pointer;
  transition: border-color 160ms ease, background-color 160ms ease, color 160ms ease;
}

.brass-switch:hover {
  border-color: #d5b278;
  color: #fff8ea;
}

.brass-switch.is-on {
  background: rgba(213, 178, 120, 0.24);
  border-color: #f0cf8c;
  color: #fff6df;
}

.switch-led {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: rgba(244, 239, 230, 0.25);
  transition: background-color 180ms ease, box-shadow 180ms ease;
}

.brass-switch.is-on .switch-led {
  background: #f5c869;
  box-shadow: 0 0 8px rgba(245, 200, 105, 0.9);
}

.instrument-controls {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.bezel-btn {
  padding: 0.22rem 0.62rem;
  border-radius: 2px;
  border: 1px solid rgba(244, 239, 230, 0.22);
  background: rgba(244, 239, 230, 0.06);
  color: #ebe2d0;
  font-family: inherit;
  font-size: 0.7rem;
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: border-color 160ms ease, background-color 160ms ease, color 160ms ease;
}

.bezel-btn:hover {
  border-color: #d5b278;
  background: rgba(213, 178, 120, 0.16);
  color: #ffffff;
}

.bezel-btn--close {
  border-color: rgba(196, 106, 94, 0.45);
  color: #f4cbc5;
}

.bezel-btn--close:hover {
  background: rgba(158, 75, 66, 0.35);
  border-color: #e2857a;
}

/* ===== 介质 A：米黄穿孔电报纸带 (data-surface="paper") ===== */
.terminal-body {
  position: relative;
  flex: 1;
  overflow-y: auto;
  padding: 1rem 2.6rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.terminal-chassis[data-surface='paper'] .terminal-body {
  background:
    radial-gradient(circle at 14px 14px, rgba(24, 35, 24, 0.28) 3.2px, transparent 3.6px) left top / 28px 28px repeat-y,
    radial-gradient(circle at calc(100% - 14px) 14px, rgba(24, 35, 24, 0.28) 3.2px, transparent 3.6px) right top / 28px 28px repeat-y,
    linear-gradient(90deg, rgba(164, 146, 116, 0.16) 0, rgba(164, 146, 116, 0.16) 28px, transparent 28px, transparent calc(100% - 28px), rgba(164, 146, 116, 0.16) calc(100% - 28px)),
    linear-gradient(180deg, #f7f1e3 0%, #f1e8d6 100%);
  color: #1b261c;
  box-shadow: inset 0 8px 18px rgba(32, 24, 14, 0.14);
}

/* ===== 介质 B：深苔琥珀磷光屏 (data-surface="crt") ===== */
.terminal-chassis[data-surface='crt'] .terminal-body {
  background:
    repeating-linear-gradient(
      0deg,
      rgba(243, 201, 121, 0.03) 0px,
      rgba(243, 201, 121, 0.03) 1px,
      transparent 1px,
      transparent 3px
    ),
    radial-gradient(ellipse at 50% 35%, #162318 0%, #0d150f 100%);
  color: #f3cf87;
  text-shadow: 0 0 8px rgba(243, 201, 121, 0.26);
  box-shadow: inset 0 0 36px rgba(0, 0, 0, 0.6);
}

.output-block {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.zen-welcome-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-bottom: 8px;
}

.welcome-line {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 0.82rem;
  line-height: 1.7;
}

.welcome-line.author-line {
  padding-top: 4px;
  border-top: 1px dashed rgba(56, 70, 54, 0.22);
}

.terminal-chassis[data-surface='crt'] .welcome-line.author-line {
  border-top-color: rgba(243, 201, 121, 0.22);
}

.bio-inline {
  opacity: 0.72;
  margin-left: 4px;
}

.tag {
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  flex-shrink: 0;
}

.terminal-chassis[data-surface='paper'] .tag-system { color: #2b4b38; }
.terminal-chassis[data-surface='paper'] .tag-info { color: #5b6959; }
.terminal-chassis[data-surface='paper'] .tag-motto { color: #7c562c; }
.terminal-chassis[data-surface='paper'] .tag-author { color: #9e4b42; }
.terminal-chassis[data-surface='paper'] .tag-success { color: #2e5d40; }
.terminal-chassis[data-surface='paper'] .tag-error { color: #a8332a; }

.terminal-chassis[data-surface='crt'] .tag-system { color: #f6d893; }
.terminal-chassis[data-surface='crt'] .tag-info { color: #b8c9a8; }
.terminal-chassis[data-surface='crt'] .tag-motto { color: #f2be6b; }
.terminal-chassis[data-surface='crt'] .tag-author { color: #e29578; }
.terminal-chassis[data-surface='crt'] .tag-success { color: #9cd4a5; }
.terminal-chassis[data-surface='crt'] .tag-error { color: #f28482; }

.inline-cmd {
  background: transparent;
  border: none;
  padding: 0 2px;
  font-family: inherit;
  font-size: inherit;
  color: inherit;
  font-weight: 600;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.quick-capsules {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  flex-wrap: wrap;
}

.capsule {
  border-radius: 2px;
  padding: 3px 12px;
  font-family: inherit;
  font-size: 0.75rem;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease, border-color 160ms ease;
}

.terminal-chassis[data-surface='paper'] .capsule {
  background: rgba(45, 62, 44, 0.07);
  border: 1px solid rgba(45, 62, 44, 0.28);
  color: #1c291d;
}

.terminal-chassis[data-surface='paper'] .capsule:hover {
  background: #1c291d;
  border-color: #1c291d;
  color: #f6f0e4;
}

.terminal-chassis[data-surface='crt'] .capsule {
  background: rgba(243, 201, 121, 0.08);
  border: 1px solid rgba(243, 201, 121, 0.34);
  color: #f3cf87;
}

.terminal-chassis[data-surface='crt'] .capsule:hover {
  background: #f3cf87;
  color: #101912;
}

.block-prompt-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 0.82rem;
}

.prompt-arrow {
  font-weight: 700;
}

.terminal-chassis[data-surface='paper'] .prompt-arrow { color: #9e4b42; }
.terminal-chassis[data-surface='paper'] .prompt-dir { color: #647161; }
.terminal-chassis[data-surface='crt'] .prompt-arrow { color: #f5be5b; }
.terminal-chassis[data-surface='crt'] .prompt-dir { color: rgba(243, 207, 135, 0.62); }

.prompt-cmd {
  font-weight: 600;
}

.block-output-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.output-header-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 0.82rem;
  line-height: 1.65;
}

.text-error {
  color: #b43c32;
}

.terminal-chassis[data-surface='crt'] .text-error {
  color: #f28482;
}

.block-pre {
  margin: 0;
  padding: 8px 12px;
  border-radius: 3px;
  font-family: inherit;
  font-size: 0.78rem;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}

.terminal-chassis[data-surface='paper'] .block-pre {
  background: rgba(45, 62, 44, 0.06);
  border: 1px dashed rgba(45, 62, 44, 0.24);
  color: #203021;
}

.terminal-chassis[data-surface='crt'] .block-pre {
  background: rgba(0, 0, 0, 0.28);
  border: 1px solid rgba(243, 201, 121, 0.22);
  color: #f3cf87;
}

.block-items {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.item-link {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 6px 10px;
  border-radius: 2px;
  font-family: inherit;
  font-size: 0.8rem;
  text-align: left;
  cursor: pointer;
  transition: transform 160ms ease, background-color 160ms ease, border-color 160ms ease;
}

.terminal-chassis[data-surface='paper'] .item-link {
  background: rgba(255, 255, 255, 0.55);
  border: 1px solid rgba(56, 70, 54, 0.2);
  color: #182318;
}

.terminal-chassis[data-surface='paper'] .item-link:hover {
  background: #182318;
  border-color: #182318;
  color: #f6f0e4;
  transform: translateX(4px);
}

.terminal-chassis[data-surface='crt'] .item-link {
  background: rgba(243, 201, 121, 0.06);
  border: 1px solid rgba(243, 201, 121, 0.2);
  color: #f3cf87;
}

.terminal-chassis[data-surface='crt'] .item-link:hover {
  background: rgba(243, 201, 121, 0.18);
  border-color: #f3cf87;
  transform: translateX(4px);
}

.item-no {
  font-weight: 600;
  opacity: 0.78;
}

.item-title {
  flex: 1;
}

.item-sub {
  opacity: 0.65;
  font-size: 0.7rem;
}

.block-busy {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.76rem;
  opacity: 0.8;
}

.spinner {
  width: 10px;
  height: 10px;
  border: 1.5px solid currentColor;
  border-top-color: transparent;
  border-radius: 50%;
  animation: term-spin 0.6s linear infinite;
}

@keyframes term-spin {
  to { transform: rotate(360deg); }
}

/* 交互命令输入狭缝 */
.cli-input-row {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 3px;
  transition: border-color 160ms ease;
}

.terminal-chassis[data-surface='paper'] .cli-input-row {
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(56, 70, 54, 0.3);
}

.terminal-chassis[data-surface='paper'] .cli-input-row:focus-within {
  border-color: #9e4b42;
}

.terminal-chassis[data-surface='crt'] .cli-input-row {
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(243, 201, 121, 0.34);
}

.terminal-chassis[data-surface='crt'] .cli-input-row:focus-within {
  border-color: #f5d285;
}

.cli-lead {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  font-size: 0.82rem;
  white-space: nowrap;
}

.cli-field {
  flex: 1;
  min-width: 0;
  background: transparent;
  border: none;
  outline: none;
  color: inherit;
  font-family: inherit;
  font-size: 0.82rem;
  padding: 0;
}

.cli-field::placeholder {
  color: inherit;
  opacity: 0.45;
}

/* 底部铸铁与唱片旋钮条 */
.terminal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 1rem;
  background: linear-gradient(180deg, #1b271c, #141d15);
  border-top: 1px solid rgba(208, 173, 112, 0.3);
  flex-wrap: wrap;
  gap: 0.6rem;
  color: #e6dcc8;
}

.footer-status-nav {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.74rem;
}

.status-link {
  background: transparent;
  border: none;
  padding: 0;
  color: rgba(244, 239, 230, 0.76);
  font-family: inherit;
  font-size: inherit;
  cursor: pointer;
  transition: color 160ms ease;
}

.status-link:hover,
.cta-primary.status-link {
  color: #f3d79e;
}

.status-sep {
  color: rgba(244, 239, 230, 0.28);
}

.footer-telemetry {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.72rem;
}

.mini-music-player {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.16rem 0.55rem;
  border: 1px solid rgba(213, 178, 120, 0.24);
  background: rgba(10, 16, 11, 0.45);
  border-radius: 2px;
}

.turntable-btn {
  border: none;
  background: transparent;
  color: #e8cfa0;
  cursor: pointer;
  padding: 0 2px;
  font-size: 0.74rem;
}

.music-title {
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: rgba(244, 239, 230, 0.72);
  font-size: 0.68rem;
}

.vol-slider {
  width: 56px;
  accent-color: #d5b278;
  cursor: pointer;
}

.telemetry-btn {
  padding: 0.2rem 0.6rem;
  border-radius: 2px;
  background: rgba(244, 239, 230, 0.08);
  border: 1px solid rgba(213, 178, 120, 0.35);
  color: #f3dba8;
  font-family: inherit;
  font-size: 0.7rem;
  cursor: pointer;
}

.telemetry-btn:hover {
  background: #f3dba8;
  color: #182318;
}

/* 自底向上升起的仪器抽屉动效 */
.term-fade-enter-active,
.term-fade-leave-active {
  transition: opacity 240ms ease, transform 280ms cubic-bezier(0.16, 1, 0.3, 1);
}

.term-fade-enter-from,
.term-fade-leave-to {
  opacity: 0;
  transform: translateY(28px);
}

@media (max-width: 767px) {
  .terminal-body {
    padding: 0.85rem 1rem;
  }

  .terminal-chassis[data-surface='paper'] .terminal-body {
    background: linear-gradient(180deg, #f7f1e3 0%, #f1e8d6 100%);
  }

  .instrument-telemetry,
  .music-title,
  .vol-slider {
    display: none;
  }
}
</style>
