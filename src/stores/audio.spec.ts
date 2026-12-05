/// <reference types="node" />
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAudioStore } from './audio'

describe('audio store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('播放列表里的每个文件都真实存在于 public/(曾有 3 首指向不存在的文件,线上切到就静默失败)', () => {
    const store = useAudioStore()
    expect(store.playlist.length).toBeGreaterThan(0)
    const missing = store.playlist.filter(
      (track) => !existsSync(resolve(import.meta.dirname, '../../public', track.file)),
    )
    expect(missing.map((track) => track.title)).toEqual([])
  })

  it('没有 Web Audio 的环境也能播放、暂停、切歌,不抛错', async () => {
    const store = useAudioStore()
    const play = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    const pause = vi.fn<() => void>()
    store.bindAudio({ play, pause } as unknown as HTMLAudioElement)

    store.setVolume(2)
    expect(store.volume).toBe(1)

    await store.play()
    expect(play).toHaveBeenCalledTimes(1)
    expect(store.getAnalyser()).toBeNull()

    store.pause()
    expect(pause).toHaveBeenCalledTimes(1)

    store.next()
    expect(store.currentTrackIndex).toBe(1)
    store.prev()
    expect(store.currentTrackIndex).toBe(0)
  })
})
