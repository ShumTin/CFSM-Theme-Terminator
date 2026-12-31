import { isRecord } from './config.js'
import { lanes, noProbes } from './metrics.js'

/** @import { DisplayOptions, StoredTheme } from './types' */

/** @type {Readonly<DisplayOptions>} */
export const defaults = Object.freeze({
  show_summary: true, show_globe: true, show_groups: true, show_toolbar: true,
  show_price: true, show_count: true, show_peak: true, show_month: true,
  show_total: true, show_spend: true, show_value: true, show_expiry: true,
  show_ping: true, show_visitor: true, auto_rotate: true,
  theme: 'auto', font_style: 'theme', slogan: '',
  hero_peak: 'mem', primary_currency: 'CNY', speed_unit: 'Mbps',
  projection: 'globe', labels: null, layout: 'cards',
  ping_layout: 'auto', ping_style: 'blocks', ping_probes: ''
})

const available = {
  theme: ['auto', 'dark', 'light'], font_style: ['theme', 'system'], hero_peak: ['cpu', 'mem', 'net'],
  primary_currency: ['CNY', 'USD'], speed_unit: ['Mbps', 'bytes'],
  projection: ['globe', 'map'], labels: ['auto', 'all', 'off'],
  layout: ['cards', 'list'], ping_layout: ['auto', 'grid', 'rows'], ping_style: ['blocks', 'chart', 'compact']
}

export function labelMode(preferences, device) {
  return preferences.labels ?? (device.canHover ? 'off' : 'auto')
}

export function probeLayout(layout, count) {
  if (layout !== 'auto') return layout
  return count <= 3 ? 'rows' : 'grid'
}

export function readOptions(input, allowAdmin = true) {
  /** @type {Partial<DisplayOptions>} */
  const options = {}
  if (!isRecord(input)) return options
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = input[key]
    if (typeof fallback === 'boolean' && typeof value === 'boolean') options[key] = value
    if (available[key]?.includes(value)) options[key] = value
  }
  if (allowAdmin && typeof input.slogan === 'string') {
    options.slogan = input.slogan.replace(/[\r\n]+/g, ' ').slice(0, 120)
  }
  const probes = input.ping_probes
  if (probes === noProbes) options.ping_probes = noProbes
  else if (typeof probes === 'string' && probes.length < 160) {
    const valid = probes.split(',').filter(id => lanes.includes(id) || id === '*')
    options.ping_probes = [...new Set(valid)].join(',')
  }
  return options
}

export function themeOptions(raw, changed) {
  const original = isRecord(raw) ? raw : {}
  const previous = isRecord(original.terminator) ? original.terminator : readOptions(original)
  // 旧配置直接把显示偏好和地图设置放在根层，首次写入时一起迁入主题。
  if (!isRecord(original.terminator)) {
    for (const key of ['custom_coordinates', 'hub_location']) {
      if (Object.hasOwn(original, key)) previous[key] = original[key]
    }
  }
  /** @type {StoredTheme} */
  const terminator = { ...previous, ...readOptions(changed) }
  if (typeof terminator.slogan === 'string') terminator.slogan = terminator.slogan.trim()
  // 重置时移除站点指定的模式，让每台设备重新使用自己的默认值。
  if (changed?.labels === null) delete terminator.labels
  return { ...original, terminator }
}

export function siteOptions(config) {
  const raw = config?.theme_options
  return isRecord(raw?.terminator) ? raw.terminator : raw
}

// 接口整份替换配置，跨标签页串行读改写。没有 Web Locks 时沿用页内队列。
export function createThemeWriter() {
  const pending = new WeakMap()
  return function write(target, merge) {
    async function save() {
      const accepted = await target.api.save(merge)
      if (!isRecord(accepted?.terminator)) throw new Error('主题设置响应无效')
      target.config.theme_options = accepted
    }
    if (navigator.locks) return navigator.locks.request('terminator:' + target.origin, save)
    const task = (pending.get(target) ?? Promise.resolve()).then(save)
    pending.set(target, task.catch(() => {}))
    return task
  }
}
