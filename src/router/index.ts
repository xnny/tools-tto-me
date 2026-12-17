import { createRouter, createWebHistory } from 'vue-router'

const SITE_NAME = 'TTO Tools'

// `meta.tool` names the entry in src/tools.ts that a page belongs to, so the
// header can highlight it whichever of the tool's pages is open.
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'Home',
      component: () => import('@/views/HomeView.vue'),
    },
    {
      path: '/calendar',
      name: 'Calendar',
      component: () => import('@/views/CalendarView.vue'),
      meta: { title: '日历', tool: 'Calendar' },
    },
    {
      path: '/timezone/:zone(utc|utc[+-]\\d{1,2})?',
      name: 'TimezoneConverter',
      component: () => import('@/views/TimezoneConverter.vue'),
      meta: { title: '时间戳转换', tool: 'TimezoneConverter' },
    },
    {
      path: '/todo/add',
      name: 'Todo',
      component: () => import('@/views/TodoView.vue'),
      meta: { title: '待办事项', tool: 'Todo' },
    },
    {
      path: '/todo/list',
      name: 'TodoList',
      component: () => import('@/views/TodoListView.vue'),
      meta: { title: '我的待办', tool: 'Todo' },
    },
    {
      path: '/2af',
      name: 'TwoFactor',
      component: () => import('@/views/TwoFactorView.vue'),
      meta: { title: '两步验证', tool: 'TwoFactor' },
    },
    {
      path: '/qrcode',
      name: 'QrCode',
      component: () => import('@/views/QrCodeView.vue'),
      meta: { title: '二维码', tool: 'QrCode' },
    },
    {
      path: '/guide',
      name: 'Guide',
      component: () => import('@/views/GuideView.vue'),
      meta: { title: '使用说明' },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'NotFound',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { title: '页面未找到' },
    },
  ],
})

// A bare /timezone (the header link, a typed URL) opens the time zone used last;
// an explicit /timezone/utc still means UTC. Global rather than `beforeEnter`,
// which would not run when going from /timezone/utc+8 to /timezone.
router.beforeEach(async (to) => {
  if (to.name !== 'TimezoneConverter' || to.params.zone) {
    return
  }
  const { formatTimezoneLabel, getLastUsedTimezone } = await import('@/utils/timezoneHistory')
  // Without browser storage the page still works, in UTC.
  const offset = await getLastUsedTimezone().catch(() => undefined)
  if (offset === undefined || offset === 0) {
    return
  }
  return {
    name: 'TimezoneConverter',
    params: { zone: formatTimezoneLabel(offset).toLowerCase() },
    query: to.query,
    hash: to.hash,
  }
})

router.afterEach((to) => {
  const title = to.meta.title as string | undefined
  document.title = title ? `${title} · ${SITE_NAME}` : SITE_NAME
})

export default router
