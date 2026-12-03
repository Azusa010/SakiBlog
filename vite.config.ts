import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import vueDevTools from 'vite-plugin-vue-devtools'

// 开发期后端地址;默认 8000,需要时用 API_PROXY_TARGET 指向别的实例
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), vue(), vueJsx(), vueDevTools()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // 管理端会话走签名 Cookie:开发期把 /api 代理到后端,保证 Cookie 同源
    // (localhost:5173 与 127.0.0.1:8000 跨站,SameSite 会拦掉 Cookie)
    proxy: {
      '/api': apiTarget,
      // 上传后的图片由后端静态提供,同样走代理,否则开发期图片 404
      '/media': apiTarget,
    },
  },
  build: {
    // 500KB 的默认阈值在本项目不成立:Monaco 编辑器内核压缩后约 3.8MB(gzip 约 1MB),
    // 而它是 /admin/posts/:id/edit 路由的懒加载分片,公共站点首屏不会下载。
    // 已经做过的拆分(见 src/lib/monaco.ts 与 src/components/mountainScene.ts):
    // - 去掉 80+ 种语言语法包与 toggleHighContrast 高对比主题
    // - three 改为具名导入,摇掉未使用的模块(736KB -> 519KB)
    // - gsap 与 ScrollTrigger 已各自独立成片(112KB,远低于阈值)
    // 剩下的体积是库本身固有成本,阈值调到 4MB 只为让"意外变大"重新可见。
    chunkSizeWarningLimit: 4096,
  },
})
