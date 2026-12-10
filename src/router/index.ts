import { nextTick, ref } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { hasRouteCurtain, runRouteCurtain, shouldUseRouteCurtain } from '@/lib/routeCurtain'
import { scrollToTopImmediate } from '@/lib/smoothScroll'

/**
 * Route table for the public site.
 *
 * Paths mirror the navigation required by SRS FR-NAV-001:
 * home / posts / categories / tags / about.
 *
 * The last entry is a catch-all that renders the not-found view
 * (SRS FR-STATE-004).
 *
 * Every view is loaded lazily so the initial bundle only contains the app
 * shell. Measured on a throttled phone (4x CPU, 1.6 Mbps): bundling the home
 * view into the entry chunk delays first paint, because GSAP's parse/evaluate
 * then runs before anything can mount.
 */
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
    },
    {
      path: '/posts',
      name: 'posts',
      component: () => import('@/views/PostsView.vue'),
    },
    {
      path: '/posts/:id',
      name: 'post-detail',
      component: () => import('@/views/PostDetailView.vue'),
    },
    {
      path: '/categories',
      name: 'categories',
      component: () => import('@/views/CategoriesView.vue'),
    },
    {
      path: '/categories/:id',
      name: 'category-posts',
      component: () => import('@/views/CategoryArticlesView.vue'),
    },
    {
      path: '/tags',
      name: 'tags',
      component: () => import('@/views/TagsView.vue'),
    },
    {
      path: '/tags/:id',
      name: 'tag-posts',
      component: () => import('@/views/TagArticlesView.vue'),
    },
    {
      path: '/projects',
      name: 'projects',
      component: () => import('@/views/ProjectsView.vue'),
    },
    {
      path: '/projects/:id',
      name: 'project-detail',
      component: () => import('@/views/ProjectDetailView.vue'),
      props: true,
    },
    {
      path: '/about',
      name: 'about',
      component: () => import('@/views/AboutView.vue'),
    },
    {
      path: '/search',
      name: 'search',
      component: () => import('@/views/SearchView.vue'),
    },
    {
      path: '/admin/login',
      name: 'admin-login',
      component: () => import('@/views/admin/AdminLoginView.vue'),
    },
    {
      path: '/admin',
      redirect: { name: 'admin-posts' },
    },
    {
      path: '/admin/posts',
      name: 'admin-posts',
      component: () => import('@/views/admin/AdminPostsView.vue'),
      meta: { requiresAdmin: true },
    },
    {
      path: '/admin/posts/new',
      name: 'admin-post-new',
      component: () => import('@/views/admin/AdminPostEditView.vue'),
      meta: { requiresAdmin: true },
    },
    {
      path: '/admin/posts/:id/edit',
      name: 'admin-post-edit',
      component: () => import('@/views/admin/AdminPostEditView.vue'),
      meta: { requiresAdmin: true },
    },
    {
      path: '/admin/categories',
      name: 'admin-categories',
      component: () => import('@/views/admin/AdminTaxonomyView.vue'),
      props: { kind: 'category' as const },
      meta: { requiresAdmin: true },
    },
    {
      path: '/admin/tags',
      name: 'admin-tags',
      component: () => import('@/views/admin/AdminTaxonomyView.vue'),
      props: { kind: 'tag' as const },
      meta: { requiresAdmin: true },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
    },
  ],
  // 前进到新页面回到顶部;后退/前进时恢复浏览器记住的滚动位置(FR-LIST-006)
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition ?? { top: 0 }
  },
})

// 管理端路由守卫:未登录或会话失效时引导到登录页(FR-AUTH-003/005)
router.beforeEach(async (to) => {
  if (to.meta.requiresAdmin !== true) return true
  const auth = useAuthStore()
  if (!auth.checked) await auth.restore()
  if (auth.username === null) {
    return { name: 'admin-login', query: to.fullPath ? { redirect: to.fullPath } : {} }
  }
  return true
})

// ---------- 路由过渡编排(Monument 灵魂温室双层斜切幕布) ----------
// 公共房间路由切换走 Option A 折刃斜切幕布:
// 1. 黄铜底刃与深苔藓前景错峰 68ms 斜切封屏,Canvas 实时绘制弯折温室锻铁线
// 2. 彻底封屏后静默完成异步路由加载、挂载、滚顶与焦点转移
// 3. 错峰剥离退场,零闪屏/零穿帮;后台端、截图模式及单测环境走普通导航。

/**
 * 幕布路由导航进行中。App.vue 据此让 Vue <Transition> 立即放行,避免双重动画叠架。
 */
export const vtNavigating = ref(false)

const originalPush = router.push.bind(router)
let activeCurtainCount = 0

function routeProgrammaticFocus(): void {
  if (typeof document === 'undefined') return
  const target =
    (document.querySelector('main h1') as HTMLElement | null) ??
    (document.querySelector('main') as HTMLElement | null)
  if (!target || typeof target.focus !== 'function') return
  if (!target.hasAttribute('tabindex') && target.tagName !== 'A' && target.tagName !== 'BUTTON') {
    target.setAttribute('tabindex', '-1')
  }
  target.focus({ preventScroll: true })
}

router.push = async function pushWithTransition(to) {
  const target = router.resolve(to)
  const from = router.currentRoute.value

  if (target.path === from.path && target.query && JSON.stringify(target.query) === JSON.stringify(from.query)) {
    return originalPush(to)
  }

  if (!hasRouteCurtain() || !shouldUseRouteCurtain(from.path, target.path)) {
    return originalPush(to)
  }

  let pushResult: Awaited<ReturnType<typeof originalPush>>
  activeCurtainCount++
  vtNavigating.value = true
  document.documentElement.classList.add('vt-nav')

  try {
    await runRouteCurtain(from.path, target.path, async () => {
      pushResult = await originalPush(to)
      await nextTick()
      scrollToTopImmediate()
      routeProgrammaticFocus()
    })
  } finally {
    activeCurtainCount = Math.max(0, activeCurtainCount - 1)
    if (activeCurtainCount === 0) {
      vtNavigating.value = false
      document.documentElement.classList.remove('vt-nav')
    }
  }

  return pushResult
} as typeof router.push

export default router
