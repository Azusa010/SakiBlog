import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  computeWedgePolygon,
  getRouteCurtainMeta,
  hasRouteCurtain,
  registerRouteCurtain,
  runRouteCurtain,
  shouldUseRouteCurtain,
  type RouteCurtainRunOptions,
} from './routeCurtain'

describe('routeCurtain', () => {
  let cleanup: (() => void) | null = null

  afterEach(() => {
    cleanup?.()
    cleanup = null
  })

  it('resolves room metadata across core garden rooms and specimens', () => {
    expect(getRouteCurtainMeta('/')).toMatchObject({ code: 'ROOM I', title: 'GARDEN GATE' })
    expect(getRouteCurtainMeta('/about')).toMatchObject({ code: 'ROOM II', title: 'GLASSHOUSE' })
    expect(getRouteCurtainMeta('/projects')).toMatchObject({
      code: 'ROOM III',
      title: 'HERBARIUM STUDIO',
    })
    expect(getRouteCurtainMeta('/projects/sakiblog')).toMatchObject({
      code: 'ROOM III · SPECIMEN',
      title: 'SAKIBLOG',
    })
    expect(getRouteCurtainMeta('/posts')).toMatchObject({
      code: 'ROOM IV',
      title: 'WATER COURTYARD',
    })
    expect(getRouteCurtainMeta('/categories')).toMatchObject({
      code: 'ROOM III · ARCHIVE',
      title: 'BOTANICAL ARCHIVE',
    })
    expect(getRouteCurtainMeta('/search')).toMatchObject({
      code: 'ROOM III · INDEX',
      title: 'INDEX DESK',
    })
    expect(getRouteCurtainMeta('/unknown-terrace')).toMatchObject({
      code: 'ROOM V',
      title: 'SUNSET TERRACE',
    })
  })

  it('skips admin routes, identical paths, and screenshot mode', () => {
    expect(shouldUseRouteCurtain('/', '/about')).toBe(true)
    expect(shouldUseRouteCurtain('/posts', '/posts')).toBe(false)
    expect(shouldUseRouteCurtain('/posts?page=1', '/posts?page=2')).toBe(false)
    expect(shouldUseRouteCurtain('/', '/admin/posts')).toBe(false)
    expect(shouldUseRouteCurtain('/admin/login', '/')).toBe(false)

    const origUrl = window.location.href
    window.history.replaceState({}, '', '/?screenshot=1')
    expect(shouldUseRouteCurtain('/', '/about')).toBe(false)
    window.history.replaceState({}, '', origUrl)
  })

  it('formats 6-vertex wedge polygons with vertical overscan', () => {
    const poly = computeWedgePolygon([-4, -2.5, -1, -4, 104, 102, 103.5, 104])
    expect(poly).toBe(
      'polygon(-4.00% -2%, -2.50% 33%, -1.00% 66%, -4.00% 102%, 104.00% 102%, 102.00% 66%, 103.50% 33%, 104.00% -2%)',
    )
  })

  it('invokes registered driver with directional polarity and falls back cleanly when unregistered', async () => {
    expect(hasRouteCurtain()).toBe(false)

    const directNav = vi.fn<() => Promise<void>>(async () => {})
    await runRouteCurtain('/', '/about', directNav)
    expect(directNav).toHaveBeenCalledTimes(1)

    const captured: RouteCurtainRunOptions[] = []
    cleanup = registerRouteCurtain(async (opts) => {
      captured.push(opts)
      await opts.navigate()
    })
    expect(hasRouteCurtain()).toBe(true)

    const forwardNav = vi.fn<() => Promise<void>>(async () => {})
    await runRouteCurtain('/', '/projects', forwardNav)
    expect(forwardNav).toHaveBeenCalledTimes(1)
    expect(captured[0]?.dir).toBe(1)
    expect(captured[0]?.meta.title).toBe('HERBARIUM STUDIO')

    const backwardNav = vi.fn<() => Promise<void>>(async () => {})
    await runRouteCurtain('/posts', '/about', backwardNav)
    expect(backwardNav).toHaveBeenCalledTimes(1)
    expect(captured[1]?.dir).toBe(-1)
    expect(captured[1]?.meta.title).toBe('GLASSHOUSE')

    cleanup()
    cleanup = null
    expect(hasRouteCurtain()).toBe(false)
  })
})
