import { PROJECTS_DATA, type ProjectItem } from '@/data/projects'

// 本地 WebP:原先热链 freenaturestock / unsplash 下载页,后者对非浏览器请求返回验证页,图经常挂
const FALLBACK_IMAGES = [
  '/images/projects/p1.webp',
  '/images/projects/p2.webp',
  '/images/projects/p3.webp',
  '/images/projects/p4.webp',
  '/images/projects/p5.webp',
]

export function getProjectImage(project: ProjectItem, index = PROJECTS_DATA.indexOf(project)): string {
  return project.coverImage || FALLBACK_IMAGES[Math.max(0, index) % FALLBACK_IMAGES.length]!
}

/**
 * 滚动驱动用的视频变体(<名字>-scrub.mp4):960 宽、每 12 帧一个关键帧,
 * 每次 seek 最多解码 12 帧,滚轮才能当播放头用。原片整段只有 1–3 个关键帧,逐帧定位会卡。
 */
export function getScrubVideo(videoUrl: string): string {
  return videoUrl.replace(/\.mp4$/, '-scrub.mp4')
}

export function getProject(id: string): ProjectItem | undefined {
  return PROJECTS_DATA.find((project) => project.id === id)
}

export function getProjectNeighbors(project: ProjectItem): {
  previous: ProjectItem | null
  next: ProjectItem | null
} {
  const index = PROJECTS_DATA.indexOf(project)
  return {
    previous: index > 0 ? PROJECTS_DATA[index - 1]! : null,
    next: index >= 0 && index < PROJECTS_DATA.length - 1 ? PROJECTS_DATA[index + 1]! : null,
  }
}
