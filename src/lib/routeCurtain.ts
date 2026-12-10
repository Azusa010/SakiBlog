import { PROJECTS_DATA } from '@/data/projects'

export interface RoomCurtainMeta {
  code: string
  title: string
  subtitle: string
  order: number
}

export interface RouteCurtainRunOptions {
  fromPath: string
  toPath: string
  meta: RoomCurtainMeta
  dir: 1 | -1
  navigate: () => Promise<void>
}

export type RouteCurtainDriver = (opts: RouteCurtainRunOptions) => Promise<void>

export type WedgeVertices = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
]

let activeDriver: RouteCurtainDriver | null = null

/**
 * 根据目标路由解析温室空间房间铭牌与空间排序权重（用于判断前进/后退斜切方向）。
 */
export function getRouteCurtainMeta(rawPath: string): RoomCurtainMeta {
  const path = rawPath.split('?')[0]?.split('#')[0] || '/'
  if (path === '/') {
    return { code: 'ROOM I', title: 'GARDEN GATE', subtitle: '植物园大门', order: 0 }
  }
  if (path === '/about') {
    return { code: 'ROOM II', title: 'GLASSHOUSE', subtitle: '玻璃温室 · ABOUT ME', order: 1 }
  }
  if (path === '/projects') {
    return {
      code: 'ROOM III',
      title: 'HERBARIUM STUDIO',
      subtitle: '标本工作室 · WORKS',
      order: 2,
    }
  }
  const projectMatch = path.match(/^\/projects\/([^/]+)$/)
  if (projectMatch) {
    const slug = decodeURIComponent(projectMatch[1] ?? '')
    const matched = PROJECTS_DATA.find((item) => item.id === slug)
    const displayName = (matched?.title || slug || 'SPECIMEN').toUpperCase()
    return {
      code: 'ROOM III · SPECIMEN',
      title: displayName,
      subtitle: '标本工坊详情',
      order: 2.5,
    }
  }
  if (path === '/posts') {
    return {
      code: 'ROOM IV',
      title: 'WATER COURTYARD',
      subtitle: '苔藓水庭院 · NOTES',
      order: 3,
    }
  }
  if (/^\/posts\/[^/]+$/.test(path)) {
    return {
      code: 'ROOM IV · DISPATCH',
      title: 'FIELD NOTE',
      subtitle: '庭院工程手记',
      order: 3.5,
    }
  }
  if (path.startsWith('/categories') || path.startsWith('/tags')) {
    return {
      code: 'ROOM III · ARCHIVE',
      title: 'BOTANICAL ARCHIVE',
      subtitle: '档案抽屉柜',
      order: 4,
    }
  }
  if (path === '/search') {
    return {
      code: 'ROOM III · INDEX',
      title: 'INDEX DESK',
      subtitle: '目录检索台',
      order: 5,
    }
  }
  return { code: 'ROOM V', title: 'SUNSET TERRACE', subtitle: '黄昏露台', order: 6 }
}

/**
 * 后台管理端、同路由跳转与视觉截图模式不启用全屏转场幕布。
 */
export function shouldUseRouteCurtain(fromPath: string, toPath: string): boolean {
  const cleanFrom = fromPath.split('?')[0]?.split('#')[0] || '/'
  const cleanTo = toPath.split('?')[0]?.split('#')[0] || '/'
  if (cleanFrom === cleanTo) return false
  if (cleanFrom.startsWith('/admin') || cleanTo.startsWith('/admin')) return false
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    if (params.has('screenshot')) return false
  }
  return true
}

/**
 * 生成 6 顶点斜切多边形 `clip-path`（纵向外扩 -2%..102% 避免亚像素边缘缝隙）。
 */
export function computeWedgePolygon(v: WedgeVertices): string {
  const [x1, x2, x3, x4, x5, x6, x7, x8] = v
  return `polygon(${x1.toFixed(2)}% -2%, ${x2.toFixed(2)}% 33%, ${x3.toFixed(2)}% 66%, ${x4.toFixed(2)}% 102%, ${x5.toFixed(2)}% 102%, ${x6.toFixed(2)}% 66%, ${x7.toFixed(2)}% 33%, ${x8.toFixed(2)}% -2%)`
}

export function registerRouteCurtain(driver: RouteCurtainDriver): () => void {
  activeDriver = driver
  return () => {
    if (activeDriver === driver) {
      activeDriver = null
    }
  }
}

export function hasRouteCurtain(): boolean {
  return activeDriver !== null
}

export async function runRouteCurtain(
  fromPath: string,
  toPath: string,
  navigate: () => Promise<void>,
): Promise<void> {
  if (!activeDriver || !shouldUseRouteCurtain(fromPath, toPath)) {
    await navigate()
    return
  }
  const fromMeta = getRouteCurtainMeta(fromPath)
  const toMeta = getRouteCurtainMeta(toPath)
  const dir: 1 | -1 = toMeta.order >= fromMeta.order ? 1 : -1
  await activeDriver({
    fromPath,
    toPath,
    meta: toMeta,
    dir,
    navigate,
  })
}
