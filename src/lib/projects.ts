import { PROJECTS_DATA, type ProjectItem } from '@/data/projects'

const FALLBACK_IMAGES = [
  'https://freenaturestock.com/photos/preview/freenaturestock-2281.jpg',
  'https://freenaturestock.com/photos/preview/freenaturestock-2279.jpg',
  'https://freenaturestock.com/photos/preview/freenaturestock-2198.jpg',
  'https://unsplash.com/photos/u27Rrbs9Dwc/download?w=1200',
  'https://unsplash.com/photos/3-esk8zPwPY/download?w=1200',
]

export function getProjectImage(project: ProjectItem, index = PROJECTS_DATA.indexOf(project)): string {
  return project.coverImage || FALLBACK_IMAGES[Math.max(0, index) % FALLBACK_IMAGES.length]!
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
