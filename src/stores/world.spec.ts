import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useWorldStore } from './world'

describe('useWorldStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('toggles rain, time-of-day, wind, gravity, and inspect mode and resets cleanly', () => {
    const world = useWorldStore()

    expect(world.isRaining).toBe(false)
    world.setRain(true)
    expect(world.isRaining).toBe(true)

    world.setTimeMode('night')
    expect(world.effectiveTime).toBe('night')

    world.setWind(9.4)
    expect(world.wind).toBe(9.4)
    world.setWind(99)
    expect(world.wind).toBe(10)

    world.setGravity(0)
    expect(world.isZeroGravity).toBe(true)

    world.setInspect(true)
    expect(world.inspectMode).toBe(true)

    world.setXrayLens(true)
    expect(world.xrayLensActive).toBe(true)

    world.openRecruiter()
    expect(world.recruiterOpen).toBe(true)
    world.closeRecruiter()
    expect(world.recruiterOpen).toBe(false)

    world.setWebglActive(true)
    expect(world.webglActive).toBe(true)

    world.resetWorld()
    expect(world.isRaining).toBe(false)
    expect(world.timeMode).toBe('auto')
    expect(world.wind).toBe(2)
    expect(world.gravity).toBe(1)
    expect(world.inspectMode).toBe(false)
    expect(world.xrayLensActive).toBe(false)
  })

  it('adds floating water lanterns with clamped right-pond coordinates and trims blank messages', () => {
    const world = useWorldStore()
    const initialCount = world.lanterns.length

    expect(world.addLantern('   ')).toBeNull()
    expect(world.lanterns.length).toBe(initialCount)

    const added = world.addLantern('愿此刻风轻水暖', 0.99, 0.1, 'Saki')
    expect(added).not.toBeNull()
    expect(added!.x).toBeGreaterThanOrEqual(0.5)
    expect(added!.x).toBeLessThanOrEqual(0.92)
    expect(added!.y).toBeGreaterThanOrEqual(0.6)
    expect(world.lanterns.length).toBe(initialCount + 1)
  })
})
