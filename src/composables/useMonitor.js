import { computed, inject, shallowReactive, shallowRef } from 'vue'
import { readBases, validId } from '../utils/config.js'
import { createApi } from '../utils/api.js'
import { createHttp, ApiError } from '../utils/http.js'
import { connectStream, createBuffer, subscriptions } from '../utils/liveSocket.js'
import { collectUpdates, liveWindow, joinHistory, mergeSamples, normalizeHistory, normalizeRow, offlineAfter, online, windows } from '../utils/metrics.js'
import { askChallenge } from './useChallenge.js'

export const monitorKey = Symbol('monitor')
export const useMonitor = () => inject(monitorKey)

function createSource(origin, index) {
  const http = createHttp(origin, index, askChallenge)
  return shallowReactive({
    index, origin, http, api: createApi(http), config: null, sys: {}, rows: null, stats: null,
    loading: false, error: null, connection: '', paused: false, prompt: false, listRequest: null
  })
}

function errorText(error) {
  return error instanceof ApiError ? error.message : 'requestFailed'
}

function makeRow(raw, site, now) {
  const id = String(raw.id)
  return {
    ...raw, id, source: site.index, origin: site.origin, key: site.index + ':' + id,
    name: String(raw.name || id), server_group: String(raw.server_group || 'Default'),
    online: online(raw.last_updated, now), sys: site.sys, config: site.config
  }
}

function patchRow(row, samples, now) {
  const next = samples?.length ? mergeSamples(row, samples) : row
  const status = online(next.last_updated, now)
  return next.online === status ? next : { ...next, online: status }
}

export function createMonitor() {
  const sources = readBases().map(createSource)
  const active = shallowRef(null)
  const detail = shallowRef(null)
  const points = shallowRef([])
  const hours = shallowRef(0.167)
  const historyError = shallowRef('')
  const historyLoading = shallowRef(false)
  const events = shallowRef([])
  const source = computed(() => sources[active.value?.source ?? 0])
  const rows = computed(() => sources.flatMap(site => site.rows || []))
  const stats = computed(() => sources.reduce((sum, site) => ({
    online: sum.online + Number(site.stats?.online ?? 0),
    offline: sum.offline + Number(site.stats?.offline ?? 0),
    total: sum.total + Number(site.stats?.total ?? 0)
  }), { online: 0, offline: 0, total: 0 }))
  const buffer = createBuffer(commit)
  const connections = new Map()
  let visible = !document.hidden
  let generation = 0
  let expiry
  let request
  let recent = []

  function forPage() {
    if (!active.value) return []
    return active.value.page === 'home' ? sources : [source.value]
  }

  function logChange(old, row, now) {
    if (!old || old.online === row.online) return
    const time = row.online ? row.last_updated : row.last_updated + offlineAfter
    events.value = [{ row, time: time || now }, ...events.value].slice(0, 100)
  }

  // 初次直接采用后端聚合数，后续只对观测到的上下线变化做增减。
  function applyList(site, grouped, now) {
    if (!site.rows) return
    let difference = 0
    let changed = false
    const updated = site.rows.map(old => {
      // 详情页只订阅一个节点，不能用这一条连接推断其它节点的上下线事件。
      if (active.value.page === 'server' && old.id !== active.value.id) return old
      const row = patchRow(old, grouped.get(old.id), now)
      if (old !== row) changed = true
      if (old.online !== row.online) {
        difference += row.online ? 1 : -1
        logChange(old, row, now)
      }
      return row
    })
    if (changed) site.rows = updated
    if (difference) {
      const count = Math.max(0, Math.min(site.stats.total, Number(site.stats.online) + difference))
      site.stats = { ...site.stats, online: count, offline: site.stats.total - count }
    }
  }

  // 离线时间由最后一次采样推算，只在最近的状态边界唤醒，不轮询接口。
  function scheduleExpiry() {
    clearTimeout(expiry)
    if (!visible || !active.value) return
    let first = Infinity
    const items = active.value.page === 'home' ? rows.value : [detail.value]
    for (const row of items) {
      if (row?.online && !sources[row.source].paused) first = Math.min(first, row.last_updated + offlineAfter)
    }
    if (Number.isFinite(first)) expiry = setTimeout(buffer.schedule, Math.min(2147483647, Math.max(1, first - Date.now())))
  }

  function updateDetail(site, samples, now) {
    if (!detail.value) return
    const before = detail.value
    detail.value = patchRow(before, samples, now)
    if (!site.rows?.some(row => row.id === before.id)) logChange(before, detail.value, now)
    else applyList(site, new Map([[before.id, samples]]), now)
    if (!samples?.length) return
    recent = liveWindow(recent, samples)
    if (hours.value === 0.167) points.value = liveWindow(points.value, recent)
  }

  function commit(batch) {
    if (!visible || !active.value) return
    const now = Date.now()
    for (const site of forPage()) {
      if (site.paused) continue
      const dashboard = active.value.page === 'home'
      const ids = dashboard ? (site.rows || []).map(r => r.id) : [active.value.id]
      const grouped = collectUpdates(batch.get(site.index), new Set(ids))
      if (dashboard) applyList(site, grouped, now)
      else updateDetail(site, grouped.get(active.value.id), now)
    }
    scheduleExpiry()
  }

  function stop(site) {
    connections.get(site.index)?.()
    connections.delete(site.index)
    site.connection = ''
  }

  function subscribe(site) {
    stop(site)
    if (!visible || !active.value || site.paused || site.error) return
    const { page, id } = active.value
    const ids = page === 'home' ? site.rows.map(row => row.id) : [id]
    const targets = subscriptions(page, ids)
    const close = connectStream({
      http: site.http, targets, minutes: site.config.frontend_ws_timeout_minutes,
      onState: status => { site.connection = status },
      onUpdates: updates => buffer.push(site.index, updates),
      onTimeout: () => {
        site.paused = true
        site.prompt = true
        site.connection = ''
        scheduleExpiry()
      }
    })
    connections.set(site.index, close)
  }

  async function dashboard(site) {
    // 缓存首次结果，挂载、筛选、返回首页不再读库。仅可见性恢复会失效。
    if (site.listRequest) return site.listRequest
    const task = site.api.list().then(data => {
      if (site.listRequest === task) acceptSnapshot(site, data)
    })
    site.listRequest = task
    return task
  }

  function acceptSnapshot(site, data) {
    const now = Date.now()
    const ids = new Set()
    const records = data.servers.filter(row => {
      const id = String(row?.id ?? '')
      if (!validId(id) || ids.has(id) || (row.is_hidden === '1' && !site.http.loggedIn())) return false
      ids.add(id)
      return true
    })
    const grouped = collectUpdates(data.latestReportUpdates, ids)
    site.sys = data.sysConfig || {}
    site.stats = data.stats
    const previous = new Map((site.rows || []).map(row => [row.id, row]))
    site.rows = records.map(raw => {
      const merged = mergeSamples(normalizeRow(raw), grouped.get(String(raw.id)) || [])
      const row = { ...makeRow(merged, site, now), windows: windows(raw, site.sys) }
      logChange(previous.get(row.id), row, now)
      return row
    })
  }

  async function readHistory(value) {
    const site = source.value
    const id = active.value.id
    request?.abort()
    const token = new AbortController()
    request = token
    historyLoading.value = true
    historyError.value = ''
    hours.value = value
    points.value = value === 0.167 ? recent : []
    try {
      const data = await site.api.history(id, value, token.signal)
      if (token.signal.aborted) return
      const entries = normalizeHistory(data)
      points.value = value === 0.167 ? liveWindow(entries, recent) : joinHistory(entries)
    } catch (error) {
      if (!token.signal.aborted) historyError.value = errorText(error)
    } finally {
      if (request === token) historyLoading.value = false
    }
  }

  async function server(site, epoch) {
    const id = active.value.id
    const data = await site.api.server(id)
    if (epoch !== generation) return
    const replay = collectUpdates(data.latestReportUpdates, new Set([id])).get(id) || []
    recent = liveWindow(recent, replay)
    const raw = mergeSamples(normalizeRow(data), replay)
    const row = makeRow(raw, site, Date.now())
    row.sys = { ...site.sys, ...data.sysConfig }
    detail.value = row
    if (hours.value === 0.167) points.value = liveWindow(points.value, recent)
  }

  async function start(site, epoch) {
    if (!visible) return
    site.loading = true
    site.error = null
    try {
      site.config = shallowReactive(await site.api.config())
      if (epoch !== generation || !visible) return
      if (active.value.page === 'home') {
        await dashboard(site)
        if (epoch === generation && !site.paused) applyList(site, new Map(), Date.now())
      } else {
        const first = !detail.value
        await server(site, epoch)
        if (first && epoch === generation && visible) void readHistory(0.167)
      }
      if (epoch !== generation || !visible) return
      subscribe(site)
      scheduleExpiry()
    } catch (error) {
      if (epoch === generation) site.error = errorText(error)
    } finally {
      if (epoch === generation) site.loading = false
    }
  }

  function suspend() {
    generation++
    buffer.cancel()
    clearTimeout(expiry)
    for (const site of sources) {
      stop(site)
      site.loading = false
    }
  }

  function navigate(target) {
    const current = active.value
    if (current && current.page === target?.page && current.source === target.source && current.id === target.id) return
    suspend()
    request?.abort()
    active.value = target
    detail.value = null
    historyError.value = ''
    recent = []
    hours.value = 0.167
    points.value = []
    for (const site of forPage()) void start(site, generation)
    // 直达其他站点的详情时，已登录主站的管理员也需要读取站点级的位置覆盖。
    const primary = sources[0]
    if (target?.page === 'server' && target.source && !primary.config && primary.http.loggedIn()) {
      primary.api.config().then(config => { primary.config = shallowReactive(config) }).catch(() => {})
    }
  }

  function visibility() {
    if (visible === !document.hidden) return
    visible = !document.hidden
    if (!visible) return suspend()
    for (const site of forPage()) {
      if (site.paused) continue
      if (active.value.page === 'home') {
        site.listRequest = null
      }
      void start(site, generation)
    }
  }

  function resume(site) {
    site.paused = false
    site.prompt = false
    if (!visible || !forPage().includes(site)) return
    if (active.value.page === 'home' ? site.rows : detail.value) subscribe(site)
    else void start(site, generation)
    scheduleExpiry()
  }

  function retryVerification(site) {
    if (site.error !== 'verificationFailed' || !visible || !forPage().includes(site)) return
    if (active.value.page === 'home') site.listRequest = null
    void start(site, generation)
  }

  function selectHours(value) {
    if (active.value?.page === 'server' && value !== hours.value) return readHistory(value)
  }

  document.addEventListener('visibilitychange', visibility)
  function destroy() {
    suspend()
    request?.abort()
    document.removeEventListener('visibilitychange', visibility)
  }

  return { sources, active, source, detail, points, hours, events, historyError, historyLoading,
    rows, stats, navigate, selectHours, resume, retryVerification, destroy, forPage,
    loadPrimaryRows: () => dashboard(sources[0]) }
}
