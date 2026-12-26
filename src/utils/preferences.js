import { isRecord } from './config.js'
import { lanes, noProbes } from './metrics.js'

export const defaults = Object.freeze({
  show_summary: true, show_globe: true, show_groups: true, show_toolbar: true,
  show_price: true, show_count: true, show_peak: true, show_month: true,
  show_total: true, show_spend: true, show_value: true, show_expiry: true,
  show_ping: true, show_visitor: true, auto_rotate: true,
  theme: 'auto', hero_peak: 'mem', primary_currency: 'CNY', speed_unit: 'Mbps',
  empty_ping_mode: 'auto', projection: 'globe', labels: null, layout: 'cards',
  ping_layout: 'auto', ping_style: 'blocks', ping_probes: ''
})

const available = {
  theme: ['auto', 'dark', 'light'], hero_peak: ['cpu', 'mem', 'net'],
  primary_currency: ['CNY', 'USD'], speed_unit: ['Mbps', 'bytes'],
  empty_ping_mode: ['auto', 'compact', 'info', 'placeholder'],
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

export function readOptions(input) {
  const options = {}
  if (!isRecord(input)) return options
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = input[key]
    if (typeof fallback === 'boolean' && typeof value === 'boolean') options[key] = value
    if (available[key]?.includes(value)) options[key] = value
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
  const previous = isRecord(original.terminator) ? original.terminator : {}
  const terminator = { ...previous, ...readOptions(changed) }
  // 重置时移除站点指定的模式，让每台设备重新使用自己的默认值。
  if (changed?.labels === null) delete terminator.labels
  return { ...original, terminator }
}
