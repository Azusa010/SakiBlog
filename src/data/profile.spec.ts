import { describe, expect, it } from 'vitest'
import { GITHUB_PROFILE } from './profile'

describe('GITHUB_PROFILE', () => {
  it('contains real Azusa010 GitHub identity, featured projects, and merged PRs', () => {
    expect(GITHUB_PROFILE.handle).toBe('Azusa010')
    expect(GITHUB_PROFILE.email).toBe('m3171470760@gmail.com')
    expect(GITHUB_PROFILE.githubUrl).toBe('https://github.com/Azusa010')
    expect(GITHUB_PROFILE.featuredProjects.map((p) => p.id)).toEqual(['saki-bot', 'GeminiLink'])
    expect(GITHUB_PROFILE.openSourceContributions).toHaveLength(3)
    expect(GITHUB_PROFILE.openSourceContributions.every((c) => c.status === 'Merged')).toBe(true)
    expect(GITHUB_PROFILE.coreLanguages).toEqual([
      'Python',
      'TypeScript',
      'JavaScript',
      'Rust',
      'Vue',
      'Electron',
    ])
  })

  it('omits unverified AI-embellished graphics buzzwords and placeholder emails', () => {
    const serialized = JSON.stringify(GITHUB_PROFILE)
    expect(serialized).not.toMatch(/WebGL|GLSL|Web Audio|DSP|contact@sakiblog\.dev/i)
  })
})
