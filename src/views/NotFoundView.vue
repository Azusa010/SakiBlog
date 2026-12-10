<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'

/**
 * 404 = 铁门外的晨雾迷径 (ROOM I · Beyond the Garden Gate):
 * 文案保留 e2e 断言所依赖的「页面不存在」「返回首页」。
 */
const route = useRoute()
</script>

<template>
  <section class="nf">
    <div class="nf-fog nf-fog-a" aria-hidden="true"></div>
    <div class="nf-fog nf-fog-b" aria-hidden="true"></div>

    <div class="nf-plaque">
      <span class="nf-kicker">ROOM I · BEYOND THE GARDEN GATE · 迷雾小径</span>

      <svg class="nf-plane" viewBox="0 0 220 120" aria-hidden="true">
        <path
          d="M8 96 C 70 78 130 48 178 26"
          fill="none"
          stroke="currentColor"
          stroke-opacity="0.35"
          stroke-width="1.2"
          stroke-dasharray="3 8"
        />
        <path d="M182 24 L214 12 L196 40 L188 30 Z" fill="currentColor" />
      </svg>

      <h1 class="nf-title">页面不存在</h1>
      <p class="nf-telemetry">SIGNAL LOST /// 坐标 {{ route.fullPath }} 在花园围墙之外</p>
      <p class="nf-desc">纸鸢飞进了铁门外的晨雾里，这里没有对应的房间。推开铁门回到植物园吧。</p>
      <RouterLink class="nf-home" to="/">返回首页 · 推开铁门</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.nf {
  position: relative;
  min-height: 68vh;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 2rem 1rem;
  overflow: clip;
}

.nf-plaque {
  position: relative;
  z-index: 2;
  max-width: 34rem;
  padding: clamp(2rem, 5vw, 3.25rem);
  border-radius: 10px;
  border: 1px solid rgba(213, 178, 120, 0.36);
  background: rgba(18, 27, 19, 0.82);
  backdrop-filter: blur(16px);
  color: #f6f0e4;
  box-shadow: 0 28px 72px rgba(6, 12, 8, 0.5);
}

.nf-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.7rem;
  letter-spacing: 0.16em;
  color: #d5b278;
  margin-bottom: 0.75rem;
}

.nf-plane {
  width: clamp(130px, 16vw, 190px);
  color: #f4efe6;
  opacity: 0.88;
  transform: rotate(10deg);
  margin: 0 auto -0.5rem;
}

.nf-title {
  margin: 0.5rem 0 0.75rem;
  font-family: var(--font-display);
  font-size: clamp(2.2rem, 5vw, 3.4rem);
  font-weight: 500;
  color: #f8f3e8;
}

.nf-telemetry {
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.12em;
  color: #d5b278;
  margin-bottom: 0.75rem;
}

.nf-desc {
  color: rgba(244, 239, 230, 0.78);
  font-size: 0.94rem;
  line-height: 1.7;
  margin-bottom: 1.75rem;
}

.nf-home {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.65rem 1.5rem;
  border-radius: 2px;
  border: 1px solid #f4efe6;
  background: #f4efe6;
  color: #182318;
  font-family: var(--font-mono);
  font-size: 0.8rem;
  letter-spacing: 0.1em;
  text-decoration: none;
  transition: transform 180ms ease, background-color 180ms ease, color 180ms ease;
}

.nf-home:hover {
  transform: translateY(-2px);
  background: #d5b278;
  border-color: #d5b278;
}

.nf-fog {
  position: absolute;
  left: -10%;
  right: -10%;
  height: 50%;
  bottom: 4%;
  pointer-events: none;
  filter: blur(18px);
}

.nf-fog-a {
  background: radial-gradient(60% 80% at 30% 60%, rgba(244, 239, 230, 0.14), transparent 70%);
}

.nf-fog-b {
  background: radial-gradient(70% 90% at 74% 45%, rgba(213, 178, 120, 0.12), transparent 72%);
}

@media (prefers-reduced-motion: no-preference) {
  .nf-fog-a {
    animation: fog-drift 13s ease-in-out infinite alternate;
  }

  .nf-fog-b {
    animation: fog-drift 17s ease-in-out 2s infinite alternate-reverse;
  }
}

@keyframes fog-drift {
  from { transform: translateX(-3%); }
  to { transform: translateX(3%); }
}
</style>
