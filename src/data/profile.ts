/**
 * Real personal profile synced from https://github.com/Azusa010
 * (Azusa010/Azusa010/README.zh.md & public repositories).
 */

export interface ProfileFeaturedProject {
  id: string
  name: string
  subtitle: string
  summary: string
  repoUrl: string
  docsUrl?: string
  stack: string[]
  bullets: string[]
}

export interface ProfileContribution {
  repo: string
  prLabel: string
  url: string
  summary: string
  status: 'Merged'
}

export interface ProfileMoreProject {
  name: string
  repoUrl: string
  liveUrl?: string
  localPath?: string
  summary: string
  stack: string[]
}

export const GITHUB_PROFILE = {
  handle: 'Azusa010',
  roleBadge: '在校学生 · AI Agent & Fullstack Developer',
  tagline:
    '专注 AI Agent 系统与开发者工具开发：做本地优先的 Agent 运行时——记忆、工具链、安全沙箱与真实场景评测。',
  availability: '开放 AI Agent / 开发者工具方向的实习与合作机会',
  email: 'm3171470760@gmail.com',
  githubUrl: 'https://github.com/Azusa010',
  blogUrl: 'https://saki-blog.vercel.app/',
  currently: [
    {
      label: '在做',
      value: 'saki-bot（本地 Agent 运行时）与 GeminiLink（Gemini Task Mode 的 Rust 桥接器）',
    },
    {
      label: '在学',
      value: 'Agent 评测、RAG 与长期记忆',
    },
    {
      label: '寻求',
      value: 'AI Agent / 开发者工具方向的实习与合作机会',
    },
  ],
  featuredProjects: [
    {
      id: 'saki-bot',
      name: 'saki-bot',
      subtitle: '本地优先个人 AI Agent',
      summary:
        '基于 Electron、TypeScript 与 Python 构建的桌面端本地 Agent 运行时系统，通过严格的分层契约与纵深防御体系，让本地 Agent 在受控沙箱内安全调用系统能力。',
      repoUrl: 'https://github.com/Azusa010/saki-bot',
      docsUrl: 'https://github.com/Azusa010/saki-bot/blob/master/docs/DEMO.md',
      stack: ['Electron', 'TypeScript', 'Python', 'RAG', 'Vitest / Pytest'],
      bullets: [
        'Agent 能力：提示词编排、状态栏环境注入与上下文压缩；工作/长期记忆分层（Simple Notes / Advanced JSON Cards，情景/语义/程序记忆）及向量知识库多路召回。',
        '工具体系：网络搜索、代码解释器、持久化 CLI、grep/glob、old string -> new string 文件编辑（含编辑后 Linter 检查）与无副作用工具并行调用。',
        '八层安全流水线：Scope ➔ Retriever ➔ Context ➔ Alignment ➔ Binder + Path-Guard ➔ Sidecar ➔ Permission (反 TOCTOU) ➔ Idempotency。',
        '真实场景评估与工程化：涵盖日常办公、GAIA 多步推理、τ-bench 人机协作共 38 组核心评测集在真实硬件运行验证；Monorepo 统一执行 pnpm verify（TS/ESLint/Ruff/Vitest/Pytest）。',
      ],
    },
    {
      id: 'GeminiLink',
      name: 'GeminiLink',
      subtitle: '面向 Gemini Task Mode 的 Rust 本地桥接器',
      summary:
        '基于 Rust + Tokio + Axum 构建的高性能本地文件与受控命令桥接器，专为与 Antigravity 双持开发设计。',
      repoUrl: 'https://github.com/Azusa010/GeminiLink',
      docsUrl: 'https://github.com/Azusa010/GeminiLink/blob/main/README_EN.md',
      stack: ['Rust', 'Tokio', 'Axum', 'Cloudflare Tunnel', 'SHA-256'],
      bullets: [
        '单二进制与零服务器穿透：内置本地控制台（/_ui），支持 Cloudflare Quick/Named Tunnel 与 SSH 隧道。',
        '防冲突双持机制：SHA-256 乐观锁（/write 与 /patch 返回 409 Conflict 检测）、原子写入落盘及 Git Worktree 隔离脚本。',
        '纵深安全防护：常量时间 Bearer Token 校验、目录与事件总线权限隔离、规范化路径守卫（path_guard.rs）、白名单命令执行与全链路 JSONL 审计日志。',
      ],
    },
  ] as ProfileFeaturedProject[],
  openSourceContributions: [
    {
      repo: 'langgenius/dify',
      prLabel: '#44158',
      url: 'https://github.com/langgenius/dify/pull/44158',
      summary: '重构 Tencent Trace 单元测试，移除冗余类型转换',
      status: 'Merged',
    },
    {
      repo: 'Arize-ai/phoenix',
      prLabel: '#17001',
      url: 'https://github.com/Arize-ai/phoenix/pull/17001',
      summary: '重构 evals 模块（wrapper.py ➔ llm.py）并提供向后兼容层',
      status: 'Merged',
    },
    {
      repo: 'Abel-ai-lab/Andrey',
      prLabel: '#1271 & #1264',
      url: 'https://github.com/Abel-ai-lab/Andrey/pull/1271',
      summary: '补充测量文档示例与指标异常场景的单元测试',
      status: 'Merged',
    },
  ] as ProfileContribution[],
  moreProjects: [
    {
      name: 'SakiFlow',
      repoUrl: 'https://github.com/Azusa010/SakiFlow',
      liveUrl: 'https://saki-flow.vercel.app',
      localPath: '/projects/saki-flow',
      summary: '基于 Vue 3 + TypeScript + Pinia + Monaco Editor 构建的 AI 工作流平台前端。',
      stack: ['Vue 3', 'TypeScript', 'Pinia', 'Monaco Editor'],
    },
    {
      name: 'SakiVault',
      repoUrl: 'https://github.com/Azusa010/SakiVault',
      liveUrl: 'https://saki-vault.vercel.app',
      localPath: '/projects/saki-vault',
      summary: '基于 Vue 3 + TypeScript + Electron 构建的动漫桌面媒体中心，对接 Bangumi 开放 API。',
      stack: ['Vue 3', 'TypeScript', 'Electron', 'Bangumi API'],
    },
    {
      name: 'SakiBlog',
      repoUrl: 'https://github.com/Azusa010/SakiBlog',
      liveUrl: 'https://saki-blog.vercel.app/',
      localPath: '/projects/sakiblog',
      summary: '基于 Vue 3 + FastAPI 构建的前后端分离个人技术博客。',
      stack: ['Vue 3', 'TypeScript', 'FastAPI', 'MySQL'],
    },
  ] as ProfileMoreProject[],
  coreLanguages: ['Python', 'TypeScript', 'JavaScript', 'Rust', 'Vue', 'Electron'],
  ecosystemTools: ['Tokio / Axum', 'FastAPI', 'Pinia', 'Monaco Editor', 'RAG', 'Vitest / Pytest / Ruff'],
} as const
