import { createRouter, createWebHashHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'
import ServerDetail from '../views/ServerDetail.vue'
import { validId } from '../utils/config.js'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { name: 'home', path: '/', component: Dashboard },
    { name: 'server', path: '/server/:id', component: ServerDetail },
    { name: 'missing', path: '/:pathMatch(.*)*', component: { render: () => null } }
  ],
  scrollBehavior(to, _from, saved) {
    if (saved) return saved
    if (to.name === 'server' && to.query.probe) return false
    return { top: 0 }
  }
})

export function routeTarget(route, count) {
  if (route.name === 'home') return { page: 'home' }
  const source = Number(route.query.site ?? 0)
  if (route.name !== 'server' || !validId(route.params.id) || !Number.isInteger(source) || source < 0 || source >= count) return null
  return { page: 'server', id: route.params.id, source }
}

/**
 * @param {Pick<import('../utils/types').ServerRow, 'id' | 'source'>} row
 * @param {string} [probe]
 */
export function serverLink(row, probe) {
  /** @type {import('vue-router').LocationQueryRaw} */
  const query = {}
  if (row.source) query.site = row.source
  if (probe) query.probe = probe
  return { name: 'server', params: { id: row.id }, query, state: { fromDashboard: true } }
}
