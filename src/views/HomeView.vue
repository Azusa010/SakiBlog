<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'
import { useBootStore } from '@/stores/boot'
import { HERO_SIZES, HERO_SRCSET } from '@/lib/preload'
import HomeBridge from '@/components/HomeBridge.vue'
import { vSplit } from '@/directives/split'

gsap.registerPlugin(ScrollTrigger)

const boot = useBootStore()
const homeEl = ref<HTMLElement | null>(null)
const wrapEl = ref<HTMLElement | null>(null)
const trackEl = ref<HTMLElement | null>(null)
const kineticEl = ref<HTMLElement | null>(null)
const videoEls = ref<HTMLVideoElement[]>([])

const galleryImages = {
  space: '/images/semr62rBJO0.webp',
  time: '/images/cSvCNWb6Aic.webp',
  void: '/images/1lLqsynNaZY.webp',
  texture: '/images/hwLAI5lRhdM.webp',
  silence: '/images/Hzc7XsBk8xY.webp',
}

let ctx: gsap.Context | null = null

// Define the mood videos explicitly for the serenity vibe, decoupled from projects
const moodVideos = [
  { id: 1, title: 'Breathe.', video: '/videos/mixkit-gigantic-field-of-sunflowers-on-a-sunny-day-4881-hd-ready.mp4', poster: '/videos/mixkit-gigantic-field-of-sunflowers-on-a-sunny-day-4881-hd-ready-poster.webp' },
  { id: 2, title: 'Observe.', video: '/videos/12160567-hd_1280_720_25fps.mp4', poster: '/videos/12160567-hd_1280_720_25fps-poster.webp' },
  { id: 3, title: 'Reflect.', video: '/videos/5437124-hd_1280_720_24fps.mp4', poster: '/videos/5437124-hd_1280_720_24fps-poster.webp' },
  { id: 4, title: 'Disconnect.', video: '/videos/7276307-hd_1280_720_18fps.mp4', poster: '/videos/7276307-hd_1280_720_18fps-poster.webp' }
]

// 3D 隧道里依次迎面飞来的三张卡片
const tunnelCards = [
  { image: galleryImages.space, kicker: 'Space', word: 'Depth.', w: 'w-[80vw] md:w-[50vw]', h: 'h-[60vh]' },
  { image: galleryImages.time, kicker: 'Time', word: 'Motion.', w: 'w-[70vw] md:w-[45vw]', h: 'h-[55vh]' },
  { image: galleryImages.void, kicker: 'Void', word: 'Silence.', w: 'w-[60vw] md:w-[40vw]', h: 'h-[50vh]' },
]

// 视频等面板滚到居中才取流(preload="none",此前由海报占位),离开即暂停。
// 四段共约 9MB,不再在首屏和首图、字体、脚本抢带宽。
function playVideo(video: HTMLVideoElement) {
  if (!video.getAttribute('src')) video.src = video.dataset.src ?? ''
  video.play().catch(() => {})
}

onMounted(() => {
  boot.markAssetsReady()
  boot.finish()

  ctx = gsap.context(() => {
    // Hero Entrance Animations
    gsap.fromTo(
      '.gs-hero-img-wrap',
      { opacity: 0, scale: 0.98 },
      { opacity: 1, scale: 1, duration: 2, ease: 'power2.inOut' },
    )
    gsap.fromTo(
      '.gs-hero-el',
      { y: 30, opacity: 0 },
      { y: 0, opacity: 1, duration: 1.5, stagger: 0.15, ease: 'power2.out', delay: 0.3 },
    )

    // Hero 退场:文案上移并淡出,照片在相框里慢一拍下移(视差)。
    // .hero-img-move 比相框上下各多出 6%,位移 5% 不会露边。
    const heroExit = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true }
    gsap.to('.hero-copy', { yPercent: -16, opacity: 0.15, ease: 'none', scrollTrigger: heroExit })
    gsap.to('.hero-img-move', { yPercent: 5, ease: 'none', scrollTrigger: heroExit })

    // Horizontal Pan with GSAP ScrollTrigger
    if (wrapEl.value && trackEl.value) {
      const distance = trackEl.value.scrollWidth - window.innerWidth

      const panTween = gsap.to(trackEl.value, {
        x: -distance,
        ease: 'none',
        scrollTrigger: {
          trigger: wrapEl.value,
          start: 'top top',
          end: () => `+=${distance}`,
          pin: true,
          scrub: 1,
          invalidateOnRefresh: true,
        },
      })

      // Setup ScrollTrigger for each video inside the horizontal pan
      const panels = gsap.utils.toArray<HTMLElement>('.pan-panel')
      panels.forEach((panel, i: number) => {
        const video = videoEls.value[i]
        const textOverlay = panel.querySelector('.mood-text')

        if (video && textOverlay) {
          const arrive = () => {
            playVideo(video)
            gsap.to(video, { opacity: 1, filter: 'grayscale(0%)', duration: 1, ease: 'power2.out' })
            gsap.to(textOverlay, { opacity: 1, y: 0, duration: 1, delay: 0.2, ease: 'power2.out' })
          }
          const leave = (dy: number) => {
            video.pause()
            gsap.to(video, { opacity: 0.3, filter: 'grayscale(40%)', duration: 1, ease: 'power2.out' })
            gsap.to(textOverlay, { opacity: 0, y: dy, duration: 1, ease: 'power2.out' })
          }
          ScrollTrigger.create({
            trigger: panel,
            containerAnimation: panTween,
            start: 'left center',
            end: 'right center',
            onEnter: arrive,
            onEnterBack: arrive,
            onLeave: () => leave(-20),
            onLeaveBack: () => leave(20),
          })
        }
      })
    }

    // Kinetic Typography ScrollTrigger
    if (kineticEl.value) {
      const kineticRange = {
        trigger: kineticEl.value,
        start: 'top bottom',
        end: 'bottom top',
        scrub: 1,
      }
      gsap.to('.kinetic-right', { xPercent: -15, ease: 'none', scrollTrigger: kineticRange })
      gsap.to('.kinetic-left', { xPercent: 15, ease: 'none', scrollTrigger: kineticRange })
    }

    // 3D Perspective Scroll
    // 首张卡片一开始就在位;每张卡片在下一张从深处飞来时先一步向镜头飞出并淡去,
    // 任何滚动位置都有一张卡片在画面里(原先入场、离场各有一段全黑)。
    const pCards = gsap.utils.toArray<HTMLElement>('.perspective-card')
    if (pCards.length) {
      const pTl = gsap.timeline({
        scrollTrigger: {
          trigger: '#perspective-section',
          start: 'top top',
          end: '+=220%',
          scrub: 1,
          pin: true
        }
      })

      pCards.forEach((card, i: number) => {
        if (i > 0) {
          pTl.fromTo(card, { z: -2600, opacity: 0 }, { z: 0, opacity: 1, duration: 1, ease: 'power1.in' }, i * 1.1)
        }
        if (i < pCards.length - 1) {
          pTl.to(card, { z: 900, opacity: 0, duration: 1, ease: 'power1.out' }, i * 1.1 + 0.55)
        }
      })
    }

    // Parallax Stack
    const plxEls = gsap.utils.toArray<HTMLElement>('.plx-el')
    if (plxEls.length) {
      plxEls.forEach((el) => {
        const speed = parseFloat(el.getAttribute('data-speed') || '0')
        gsap.to(el, {
          y: () => -(window.innerHeight * speed),
          ease: 'none',
          scrollTrigger: {
            trigger: '#parallax-section',
            start: 'top bottom',
            end: 'bottom top',
            scrub: true
          }
        })
      })
    }
  }, homeEl.value ?? undefined)
})

onBeforeUnmount(() => {
  ctx?.revert()
})
</script>

<template>
  <div id="home" ref="homeEl" class="editorial-home">
    <!-- 标题字号按栏宽算:两行文案("Into the" / "Blue.")在任何宽度下都不会折成三行 -->
    <section class="hero relative min-h-[100dvh] w-full pt-32 px-8 md:px-16 flex items-center">
      <div class="max-w-[1400px] w-full mx-auto grid grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-12 xl:gap-24 items-center">
        <!-- Left Column (Editorial Typography) -->
        <div class="hero-copy relative z-10 flex flex-col justify-center order-2 md:order-1">
          <p class="font-accent text-blue-400/70 mb-8 text-lg md:text-xl tracking-wide gs-hero-el">Volume IV — Serenity</p>
          <!-- "the" 与 <br> 之间留一个空格:SplitText 用 textContent 生成 aria-label,不留会被读成 "theBlue" -->
          <h1 v-split:now class="font-display tracking-tight text-[19vw] md:text-[10vw] xl:text-[min(11vw,9.5rem)] leading-[0.9] mb-8 text-slate-200">
            Into the <br /><span class="text-blue-200/80 italic font-accent">Blue.</span>
          </h1>
          <p class="text-slate-400 text-xl md:text-2xl leading-relaxed mb-12 max-w-md gs-hero-el">
            Quiet observations on design, the architecture of the web, and the weight of empty space.
          </p>
          <div class="pt-8 border-t border-white/5 gs-hero-el">
            <RouterLink
              to="/posts"
              class="cursor-pointer text-xs uppercase tracking-[0.2em] text-slate-500 hover:text-blue-300 transition-colors duration-500 flex items-center gap-4 group"
            >
              <span class="w-8 h-px bg-current transition-all group-hover:w-12"></span> Explore Notes
            </RouterLink>
          </div>
        </div>

        <!-- Right Column (Static Photograph from Demo) -->
        <div class="gs-hero-img-wrap h-[65vh] md:h-[85vh] w-full relative order-1 md:order-2 overflow-hidden rounded-sm">
          <div class="hero-img-move absolute inset-0">
            <img
              :srcset="HERO_SRCSET"
              :sizes="HERO_SIZES"
              class="melancholy-img hero-img-pan w-full h-full object-cover"
              alt="Peaceful dark forest lake"
              fetchpriority="high"
            />
          </div>
          <div class="melancholy-overlay" aria-hidden="true"></div>
        </div>
      </div>
    </section>

    <!-- HORIZONTAL PAN SECTION -->
    <section ref="wrapEl" class="relative overflow-hidden w-full bg-(--color-bg)">
      <div ref="trackEl" class="flex h-[100dvh] items-center pl-[10vw] md:pl-[15vw]">
        
        <div 
          v-for="item in moodVideos" 
          :key="item.id"
          class="pan-panel w-[85vw] md:w-[70vw] h-[75vh] mr-[10vw] md:mr-[15vw] flex-shrink-0 relative rounded-sm overflow-hidden bg-black"
        >
          <!-- 海报用懒加载 <img> 垫在视频下面:poster 属性会被立即全量下载,占不到懒加载的便宜 -->
          <img
            :src="item.poster"
            alt=""
            loading="lazy"
            decoding="async"
            class="absolute inset-0 w-full h-full object-cover"
            aria-hidden="true"
          />
          <video 
            ref="videoEls"
            :data-src="item.video" 
            loop muted playsinline preload="none"
            class="absolute inset-0 w-full h-full object-cover opacity-30 grayscale-[40%] transition-opacity duration-700"
          ></video>
          
          <!-- Minimal overlay with center text -->
          <div class="relative z-10 w-full h-full flex items-center justify-center bg-black/10 pointer-events-none">
            <!-- 画面上的字固定为亮色:视频在两种主题下都是暗的,不能跟着 text-white 翻转 -->
            <h3 class="mood-text vibe-glow text-6xl md:text-8xl font-display text-[#f8fafc] tracking-wide opacity-0 translate-y-8 drop-shadow-2xl">
              {{ item.title }}
            </h3>
          </div>
        </div>

      </div>
    </section>

    <!-- KINETIC TYPOGRAPHY SECTION -->
    <section ref="kineticEl" class="h-[80vh] flex flex-col justify-center overflow-hidden relative bg-(--color-bg) py-20 border-t border-white/5">
      <div class="flex flex-col gap-6 md:gap-10 w-[200vw] -ml-[50vw]">
        <div class="kinetic-right kinetic-outline text-[12vw] md:text-[8vw] font-display font-bold uppercase whitespace-nowrap leading-none text-slate-200/30 tracking-tighter">
          ARCHITECTURE OF THE WEB • ARCHITECTURE OF THE WEB • ARCHITECTURE OF THE WEB • ARCHITECTURE OF THE WEB
        </div>
        <div class="kinetic-left text-[14vw] md:text-[9vw] font-display font-bold uppercase whitespace-nowrap leading-none text-slate-200 tracking-tighter">
          THE WEIGHT OF EMPTY SPACE • THE WEIGHT OF EMPTY SPACE • THE WEIGHT OF EMPTY SPACE
        </div>
        <div class="kinetic-right kinetic-outline text-[12vw] md:text-[8vw] font-display font-bold uppercase whitespace-nowrap leading-none text-slate-200/30 tracking-tighter">
          QUIET OBSERVATIONS • QUIET OBSERVATIONS • QUIET OBSERVATIONS • QUIET OBSERVATIONS
        </div>
      </div>
    </section>

    <!-- 3D PERSPECTIVE SECTION -->
    <!--
      perspective 只作用于直接子元素,而卡片是孙元素:原先内层没有 preserve-3d,
      translateZ 根本没有透视效果,所谓"隧道"只是一叠平面交叉淡入淡出。
      现在内层开启 preserve-3d(因此不能有 overflow/filter/opacity,裁切交给外层 overflow-clip)。
    -->
    <section id="perspective-section" class="h-[150vh] perspective-[1500px] bg-(--color-bg) overflow-clip">
      <div class="sticky top-0 h-[100vh] flex items-center justify-center [transform-style:preserve-3d]">
        <div
          v-for="card in tunnelCards"
          :key="card.kicker"
          class="perspective-card absolute rounded-xl overflow-hidden border border-white/10 bg-[#05080f]"
          :class="[card.w, card.h]"
        >
          <img loading="lazy" decoding="async" :src="card.image" class="absolute inset-0 w-full h-full object-cover opacity-60 grayscale-[40%]" />
          <!-- 卡片是暗房里的照片:固定深色底 + 压暗渐变,保证两种主题下亮色文字都读得清 -->
          <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/40" aria-hidden="true"></div>
          <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span class="font-mono text-xs uppercase tracking-[0.3em] text-slate-400 mb-4">{{ card.kicker }}</span>
            <h3 class="font-display text-6xl md:text-7xl text-[#f8fafc]">{{ card.word }}</h3>
          </div>
        </div>
      </div>
    </section>

    <!-- PARALLAX STACK SECTION -->
    <section id="parallax-section" class="h-[150vh] relative overflow-hidden bg-(--color-bg) flex items-center justify-center border-t border-white/5">
      
      <div class="plx-el absolute left-[5%] md:left-[10%] top-[5%] w-[40vw] md:w-[20vw] h-[30vh] rounded-lg overflow-hidden border border-white/5" data-speed="0.15">
        <img loading="lazy" decoding="async" :src="galleryImages.void" class="w-full h-full object-cover grayscale-[50%] opacity-70" />
      </div>
      
      <div class="plx-el absolute right-[5%] md:right-[15%] top-[40%] w-[50vw] md:w-[35vw] h-[40vh] rounded-lg overflow-hidden border border-white/5" data-speed="-0.25">
        <img loading="lazy" decoding="async" :src="galleryImages.time" class="w-full h-full object-cover grayscale-[30%] opacity-80" />
      </div>

      <div class="plx-el absolute left-[25%] top-[60%] w-[35vw] md:w-[15vw] h-[35vw] md:h-[15vw] rounded-full overflow-hidden border border-white/10" data-speed="-0.1">
        <img loading="lazy" decoding="async" :src="galleryImages.texture" class="w-full h-full object-cover grayscale-[60%] opacity-60" />
      </div>

      <div class="plx-el absolute right-[10%] md:right-[20%] top-[10%] w-[25vw] md:w-[15vw] h-[20vh] rounded-lg overflow-hidden border border-white/5" data-speed="0.3">
        <img loading="lazy" decoding="async" :src="galleryImages.space" class="w-full h-full object-cover grayscale-[40%] opacity-50" />
      </div>

      <div class="plx-el absolute left-[15%] top-[80%] w-[30vw] md:w-[25vw] h-[25vh] rounded-lg overflow-hidden border border-white/5" data-speed="-0.15">
        <img loading="lazy" decoding="async" :src="galleryImages.silence" class="w-full h-full object-cover grayscale-[50%] opacity-60" />
      </div>

      <!-- 标题在最上层(原先被一张 z-10 的浮图压住),底下垫一团页面底色保证浮图经过时仍读得清 -->
      <div class="plx-title relative z-20 px-6 pointer-events-none">
        <h2 v-split class="font-display text-7xl md:text-9xl leading-[0.95] text-slate-200">
          Layers of <br /><span class="italic font-accent">Serenity</span>
        </h2>
      </div>
    </section>

    <HomeBridge />
  </div>
</template>

<style scoped>
.editorial-home {
  position: relative;
  width: 100%;
  min-height: 100vh;
  background-color: var(--color-bg, #03070d);
  color: var(--color-text, #e2e8f0);
}

.font-display {
  font-family: var(--font-display, 'Cormorant Garamond', serif);
}

.font-accent {
  font-family: var(--font-accent, 'EB Garamond', serif);
  font-style: italic;
}

.melancholy-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(3, 7, 13, 0.2) 0%, rgba(3, 7, 13, 0.9) 100%), rgba(15, 30, 50, 0.35);
  mix-blend-mode: multiply;
  pointer-events: none;
  z-index: 10;
}

.melancholy-img {
  filter: grayscale(35%) contrast(110%) brightness(85%) sepia(15%) hue-rotate(185deg);
}

.hero-img-move {
  height: 112%;
  top: -6%;
}

.hero-img-pan {
  animation: slowPan 30s ease-in-out infinite alternate;
  transform-origin: 50% 50%;
}

@keyframes slowPan {
  0% { transform: scale(1.03) translate(0, 0); }
  100% { transform: scale(1.08) translate(-1.5%, -1%); }
}

/* 动态字墙的描边字:用文字自身的颜色描边(随主题翻转),填充透明 */
.kinetic-outline {
  -webkit-text-fill-color: transparent;
  -webkit-text-stroke: 1px currentColor;
}

.plx-title {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.plx-title::before {
  content: '';
  position: absolute;
  inset: -18% -22%;
  z-index: -1;
  border-radius: 50%;
  background: radial-gradient(closest-side, var(--color-bg) 45%, transparent 100%);
}
</style>
