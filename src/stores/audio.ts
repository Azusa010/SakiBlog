import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'

// 只列 public/ 里真实存在、会随站点部署的曲目。
// 曾有 3 首指向不存在的文件(Late October / Lost in the Humming Air / The Pearl):
// 前两个从未入库,The Pearl 有 269MB 超出仓库体积红线被 .gitignore 排除,线上切到就会静默失败。
const playlist = [
  { title: "A Stream with Bright Fish", file: "A Stream with Bright Fish.mp3" },
  { title: "The Silver Ball", file: "The Silver Ball.mp3" },
  { title: "Against the Sky", file: "Against the Sky.mp3" },
  { title: "Dark Eyed Sister", file: "Dark Eyed Sister.mp3" },
  { title: "Their Memories", file: "Their Memories.mp3" },
  { title: "Foreshadowed", file: "Foreshadowed.mp3" },
  { title: "An Echo of Night", file: "An Echo of Night.mp3" },
  { title: "Still Return", file: "Still Return.mp3" },
]

export const useAudioStore = defineStore('audio', () => {
  const audioEl = ref<HTMLAudioElement | null>(null)
  const currentTrackIndex = ref(0)
  const isPlaying = ref(false)
  const volume = ref(0.6) // 60% default

  const currentTrack = computed(() => playlist[currentTrackIndex.value]!)

  function bindAudio(el: HTMLAudioElement) {
    audioEl.value = el
    audioEl.value.volume = volume.value
    audioEl.value.onended = () => switchTrack(currentTrackIndex.value + 1)
    audioEl.value.onplay = () => (isPlaying.value = true)
    audioEl.value.onpause = () => (isPlaying.value = false)

    // 不在加载时试播:浏览器一定会拦,却会先把整首曲目(约 4MB)拉完,和首屏资源抢带宽。
    // 行为不变——首次点击/按键(浏览器认可的用户手势)时才取流播放。
    const unlockAudio = () => {
      if (audioEl.value && !isPlaying.value) {
        // 播放成功才摘掉监听:被浏览器拦下时,下一次手势继续尝试
        void play().then(() => {
          document.removeEventListener('click', unlockAudio)
          document.removeEventListener('keydown', unlockAudio)
        })
      }
    }

    document.addEventListener('click', unlockAudio)
    document.addEventListener('keydown', unlockAudio)
  }

  // ---------- 频谱:吉祥物的均衡器与全站音乐律动共用同一个 AnalyserNode ----------
  let audioCtx: AudioContext | null = null
  let analyser: AnalyserNode | null = null
  /** 低频强度 0..1(快起慢落)。逐帧写入,只给非响应式的读取方(canvas 绘制)用。 */
  const beat = ref(0)
  let rafId = 0

  /** 必须在用户手势内调用:创建 AudioContext 并把音频元素接进去。 */
  function getAnalyser(): AnalyserNode | null {
    if (analyser || !audioEl.value) return analyser
    if (typeof AudioContext !== 'function') return null
    audioCtx = new AudioContext()
    analyser = audioCtx.createAnalyser()
    analyser.fftSize = 64
    audioCtx.createMediaElementSource(audioEl.value).connect(analyser)
    analyser.connect(audioCtx.destination)
    return analyser
  }

  // 播放时逐帧把 --beat / --level 写到 <html>:页面上的 .vibe-* 样式随之呼吸。
  // 只在播放中运行;暂停即停,页面静止时没有任何开销。
  watch(isPlaying, (playing) => {
    const root = document.documentElement
    cancelAnimationFrame(rafId)
    if (!playing) {
      root.classList.remove('audio-on')
      root.style.removeProperty('--beat')
      root.style.removeProperty('--level')
      return
    }
    const node = getAnalyser()
    if (!node) return
    root.classList.add('audio-on')
    const data = new Uint8Array(node.frequencyBinCount)
    const tick = () => {
      node.getByteFrequencyData(data)
      // fftSize 64 时每个 bin 约 690Hz:第 0、1 个 bin 就是鼓点与低音
      const bass = ((data[0] ?? 0) * 2 + (data[1] ?? 0)) / (3 * 255)
      let all = 0
      for (const value of data) all += value ?? 0
      const nextBeat = Math.max(bass, beat.value * 0.88)
      beat.value = nextBeat
      root.style.setProperty('--beat', nextBeat.toFixed(3))
      root.style.setProperty('--level', (all / (data.length * 255)).toFixed(3))
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
  })

  function play(): Promise<void> {
    const node = getAnalyser()
    if (node && audioCtx?.state === 'suspended') void audioCtx.resume()
    const pending = audioEl.value?.play()
    return pending ? pending.catch(() => {}) : Promise.resolve()
  }

  function pause() {
    audioEl.value?.pause()
  }

  function toggle() {
    if (isPlaying.value) pause()
    else play()
  }

  function switchTrack(index: number) {
    currentTrackIndex.value = (index + playlist.length) % playlist.length
    if (audioEl.value) {
      audioEl.value.src = '/' + currentTrack.value.file
      play()
    }
  }

  function setVolume(v: number) {
    volume.value = Math.max(0, Math.min(1, v))
    if (audioEl.value) {
      audioEl.value.volume = volume.value
    }
  }

  return {
    audioEl,
    playlist,
    currentTrackIndex,
    currentTrack,
    isPlaying,
    volume,
    beat,
    bindAudio,
    getAnalyser,
    play,
    pause,
    toggle,
    next: () => switchTrack(currentTrackIndex.value + 1),
    prev: () => switchTrack(currentTrackIndex.value - 1),
    setVolume,
  }
})
