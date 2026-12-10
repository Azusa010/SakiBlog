/**
 * Procedural Spatial Soundscape & Foley Engine (Web Audio API)
 *
 * 零外部音频文件依赖：通过程序化粉红/布朗噪声滤波、延迟反馈与包络合成，
 * 实现 5 幕植物园空间交叉淡入声场（晨风、温室细雨、木屋钟摆、水池滴声、黄昏晚风）
 * 与物理交互拟音（木百叶滑动、纸张翻页、水滴涟漪、机械键音、风铃微音）。
 */

export interface SoundscapeParams {
  progress: number
  wind: number
  isRaining: boolean
  isHome: boolean
}

class GardenSoundscapeEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private analyser: AnalyserNode | null = null
  private breezeGain: GainNode | null = null
  private breezeFilter: BiquadFilterNode | null = null
  private rainGain: GainNode | null = null
  private roomGain: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private activeSources: AudioBufferSourceNode[] = []
  private schedulerId: number | null = null
  private enabled = false
  private currentBreezeHz = 340
  private params: SoundscapeParams = {
    progress: 0,
    wind: 2,
    isRaining: false,
    isHome: true,
  }
  private lastTickAt = 0

  isSupported(): boolean {
    return typeof window !== 'undefined' && typeof window.AudioContext === 'function'
  }

  isEnabled(): boolean {
    return this.enabled
  }

  private ensureContext(): AudioContext | null {
    if (!this.isSupported()) return null
    if (!this.ctx) {
      this.ctx = new window.AudioContext()
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = 0.0001
      if (typeof this.ctx.createAnalyser === 'function') {
        try {
          this.analyser = this.ctx.createAnalyser()
          this.analyser.fftSize = 64
          this.analyser.smoothingTimeConstant = 0.82
          this.masterGain.connect(this.analyser)
          this.analyser.connect(this.ctx.destination)
        } catch {
          this.analyser = null
          this.masterGain.connect(this.ctx.destination)
        }
      } else {
        this.masterGain.connect(this.ctx.destination)
      }
      this.noiseBuffer = this.createPinkNoiseBuffer(this.ctx, 3)
      this.buildAmbientGraph()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const out = buffer.getChannelData(0)
    let b0 = 0
    let b1 = 0
    let b2 = 0
    let b3 = 0
    let b4 = 0
    let b5 = 0
    let b6 = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.96900 * b2 + white * 0.1538520
      b3 = 0.86650 * b3 + white * 0.3104856
      b4 = 0.55000 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.0168980
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045
      b6 = white * 0.115926
    }
    return buffer
  }

  private buildAmbientGraph() {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return

    // 1. Breeze bus (outdoor morning mist + terrace wind)
    const breezeSrc = this.ctx.createBufferSource()
    breezeSrc.buffer = this.noiseBuffer
    breezeSrc.loop = true

    const breezeFilter = this.ctx.createBiquadFilter()
    breezeFilter.type = 'bandpass'
    breezeFilter.frequency.value = 340
    breezeFilter.Q.value = 1.4

    const breezeGain = this.ctx.createGain()
    breezeGain.gain.value = 0.001

    breezeSrc.connect(breezeFilter)
    breezeFilter.connect(breezeGain)
    breezeGain.connect(this.masterGain)
    breezeSrc.start()

    // 2. Rain / glasshouse canopy shimmer bus
    const rainSrc = this.ctx.createBufferSource()
    rainSrc.buffer = this.noiseBuffer
    rainSrc.loop = true
    rainSrc.playbackRate.value = 1.35

    const rainFilter = this.ctx.createBiquadFilter()
    rainFilter.type = 'bandpass'
    rainFilter.frequency.value = 1850
    rainFilter.Q.value = 0.65

    const rainGain = this.ctx.createGain()
    rainGain.gain.value = 0.001

    rainSrc.connect(rainFilter)
    rainFilter.connect(rainGain)
    rainGain.connect(this.masterGain)
    rainSrc.start()

    // 3. Herbarium wooden room tone bus
    const roomSrc = this.ctx.createBufferSource()
    roomSrc.buffer = this.noiseBuffer
    roomSrc.loop = true
    roomSrc.playbackRate.value = 0.7

    const roomFilter = this.ctx.createBiquadFilter()
    roomFilter.type = 'lowpass'
    roomFilter.frequency.value = 210

    const roomGain = this.ctx.createGain()
    roomGain.gain.value = 0.001

    roomSrc.connect(roomFilter)
    roomFilter.connect(roomGain)
    roomGain.connect(this.masterGain)
    roomSrc.start()

    this.breezeFilter = breezeFilter
    this.breezeGain = breezeGain
    this.rainGain = rainGain
    this.roomGain = roomGain
    this.activeSources.push(breezeSrc, rainSrc, roomSrc)
  }

  enable(): boolean {
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return false
    this.enabled = true
    const now = ctx.currentTime
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setTargetAtTime(0.65, now, 0.35)
    this.applySceneMix()
    this.startScheduler()
    return true
  }

  disable() {
    this.enabled = false
    this.stopScheduler()
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.2)
    }
  }

  toggle(): boolean {
    if (this.enabled) {
      this.disable()
      return false
    }
    return this.enable()
  }

  updateParams(next: Partial<SoundscapeParams>) {
    this.params = { ...this.params, ...next }
    if (this.enabled) {
      this.applySceneMix()
    }
  }

  private applySceneMix() {
    if (!this.ctx || !this.breezeGain || !this.breezeFilter || !this.rainGain || !this.roomGain) return
    const now = this.ctx.currentTime
    const { progress: p, wind, isRaining, isHome } = this.params

    const windFactor = 0.35 + (wind / 10) * 1.45

    // Compute per-scene weights when on Home; calm general studio bed on inner pages
    let breezeLevel = 0.14 * windFactor
    let rainLevel = isRaining ? 0.26 : 0.015
    let roomLevel = 0.16

    if (isHome) {
      const s1 = p < 0.22 ? 1 - Math.max(0, (p - 0.16) / 0.06) : 0
      const s2 = p >= 0.18 && p < 0.44 ? Math.sin(Math.min(1, (p - 0.18) / 0.26) * Math.PI) : 0
      const s3 = p >= 0.40 && p < 0.66 ? Math.sin(Math.min(1, (p - 0.40) / 0.26) * Math.PI) : 0
      const s4 = p >= 0.62 && p < 0.86 ? Math.sin(Math.min(1, (p - 0.62) / 0.24) * Math.PI) : 0
      const s5 = p >= 0.84 ? Math.min(1, (p - 0.84) / 0.10) : 0

      breezeLevel = (s1 * 0.26 + s4 * 0.12 + s5 * 0.30 + 0.04) * windFactor
      rainLevel = Math.min(0.42, (isRaining ? 0.28 : 0) + s2 * 0.16 + s4 * 0.06)
      roomLevel = s2 * 0.14 + s3 * 0.28 + s4 * 0.08 + 0.04
    }

    const breezeFreq = 260 + wind * 48 + Math.sin(now * 0.35) * 40
    this.currentBreezeHz = Math.round(breezeFreq)
    this.breezeFilter.frequency.setTargetAtTime(breezeFreq, now, 0.3)
    this.breezeGain.gain.setTargetAtTime(Math.min(0.55, breezeLevel), now, 0.35)
    this.rainGain.gain.setTargetAtTime(Math.min(0.45, rainLevel), now, 0.35)
    this.roomGain.gain.setTargetAtTime(Math.min(0.4, roomLevel), now, 0.35)
  }

  private startScheduler() {
    if (this.schedulerId !== null || typeof window === 'undefined') return
    this.schedulerId = window.setInterval(() => {
      if (!this.enabled || !this.ctx) return
      this.applySceneMix()
      const { progress: p, isHome, isRaining } = this.params
      const nowMs = Date.now()

      if (isHome) {
        // Scene 1: soft morning bird chirp
        if (p < 0.2 && Math.random() < 0.26) {
          this.playSoftBirdChirp()
        }
        // Scene 3: delicate wooden studio clock tick every ~1.2s
        if (p >= 0.42 && p < 0.64 && nowMs - this.lastTickAt > 1100) {
          this.lastTickAt = nowMs
          this.playClockTick()
        }
        // Scene 4: stone courtyard water droplet
        if (p >= 0.64 && p < 0.85 && Math.random() < 0.42) {
          this.playWaterDrop(Math.random() * 0.4 - 0.2)
        }
      }

      // Global raindrop pings when raining
      if (isRaining && Math.random() < 0.35) {
        this.playWaterDrop(0.5 + Math.random() * 0.4)
      }
    }, 950)
  }

  private stopScheduler() {
    if (this.schedulerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.schedulerId)
      this.schedulerId = null
    }
  }

  private playSoftBirdChirp() {
    if (!this.ctx || !this.masterGain || !this.enabled) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    const base = 2400 + Math.random() * 700
    osc.frequency.setValueAtTime(base, now)
    osc.frequency.exponentialRampToValueAtTime(base * 1.24, now + 0.08)
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.17)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.018, now + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19)

    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.2)
  }

  private playClockTick() {
    if (!this.ctx || !this.masterGain || !this.enabled) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(780, now)
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.025)

    gain.gain.setValueAtTime(0.016, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03)

    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.035)
  }

  /** Liquid water droplet ripple sound */
  playWaterDrop(pitchOffset = 0) {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const base = 520 * Math.pow(2, pitchOffset * 0.5)
    osc.type = 'sine'
    osc.frequency.setValueAtTime(base, now)
    osc.frequency.exponentialRampToValueAtTime(base * 2.15, now + 0.11)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.055, now + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)

    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.24)
  }

  /** Paper brush sound for specimen book & field note page turns */
  playPageTurn() {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    src.playbackRate.value = 1.6

    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(2200, now)
    filter.frequency.exponentialRampToValueAtTime(900, now + 0.16)
    filter.Q.value = 1.2

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.18, now + 0.04)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18)

    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.masterGain)
    src.start(now)
    src.stop(now + 0.2)
  }

  /** Low wooden track friction for parting garden shutters */
  playShutterSlide() {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    src.playbackRate.value = 0.55

    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(240, now)
    filter.frequency.linearRampToValueAtTime(420, now + 0.28)
    filter.Q.value = 2.4

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.22, now + 0.08)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36)

    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.masterGain)
    src.start(now)
    src.stop(now + 0.38)
  }

  /** Crisp damped mechanical key click for Zen Terminal */
  playKeyClick() {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(1100 + Math.random() * 250, now)
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.018)

    gain.gain.setValueAtTime(0.03, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022)

    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.025)
  }

  /** Warm pentatonic glass chime for hotspots & lantern releases */
  playChime() {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const notes = [523.25, 587.33, 659.25, 783.99, 880]
    const freq = notes[Math.floor(Math.random() * notes.length)] ?? 659.25
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, now)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.05, now + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75)

    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.8)
  }

  /** Real-time FFT spectrum bins (0..255) for X-Ray audio DSP telemetry */
  getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.enabled || !this.analyser) return false
    try {
      this.analyser.getByteFrequencyData(target)
      return true
    } catch {
      return false
    }
  }

  /** Live DSP telemetry snapshot for engineering HUD */
  getDspTelemetry() {
    return {
      enabled: this.enabled,
      breezeHz: this.currentBreezeHz,
      wind: this.params.wind,
      isRaining: this.params.isRaining,
      isHome: this.params.isHome,
    }
  }

  dispose() {
    this.stopScheduler()
    for (const src of this.activeSources) {
      try {
        src.stop()
      } catch {
        // already stopped
      }
    }
    this.activeSources = []
    if (this.ctx) {
      void this.ctx.close().catch(() => {})
      this.ctx = null
    }
    this.enabled = false
  }
}

export const soundscape = new GardenSoundscapeEngine()
