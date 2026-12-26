import { isRecord } from './config.js'

export const lanes = Object.freeze(['ct', 'cu', 'cm', 'bd', 'node_1', 'node_2', 'node_3', 'node_4'])
// 空字符串沿用自动选择，自选全部取消时单独保存。
export const noProbes = 'none'
export const offlineAfter = 300000
const keys = [
  'cpu', 'ram_used', 'ram_total', 'swap_used', 'swap_total', 'net_in_speed', 'net_out_speed',
  'net_rx', 'net_tx', 'net_rx_monthly', 'net_tx_monthly', 'cpu_cores', 'cpu_info', 'boot_time',
  'load_avg', 'disk_total', 'disk_used', 'disk', 'gpu_info', 'arch', 'os', 'kernel_version',
  'agent_version', 'region', 'tcp_conn', 'udp_conn', 'processes', 'ip_v4', 'ip_v6',
  ...lanes.flatMap(key => ['ping_' + key, 'loss_' + key])
]
const ioKeys = ['read_bps', 'write_bps', 'read_iops', 'write_iops', 'await_ms', 'util']

export function number(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function millis(value) {
  const n = number(value)
  if (n == null || n <= 0) return 0
  return n < 1e11 ? n * 1000 : n
}

export function online(last, now = Date.now()) {
  const ts = millis(last)
  return ts > 0 && now - ts < offlineAfter
}

export function diskIO(value) {
  if (!isRecord(value)) return undefined
  const disk = {}
  for (const key of ioKeys) {
    const n = number(value[key])
    if (n != null && n >= 0) disk[key] = n
  }
  return Object.values(disk).some(v => v > 0) ? disk : undefined
}

export function gpus(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value) } catch { return [] }
  }
  if (!Array.isArray(value)) return []
  return value.filter(isRecord).map((item, index) => ({
    id: String(item.id ?? index), name: String(item.name || 'GPU ' + (index + 1)), info: number(item.info)
  }))
}

// null 只表示本轮超时，false 和未取样均不参与计算。
export function probe(value) {
  return value === null ? null : (number(value) ?? false)
}

export function selectMetrics(raw) {
  const data = {}
  for (const key of keys) if (Object.hasOwn(raw, key) && raw[key] !== undefined) data[key] = raw[key]
  if (raw.load_avg == null && raw.load != null) data.load_avg = raw.load
  if ('disk' in data) {
    const disk = diskIO(data.disk)
    if (disk) data.disk = disk
    else delete data.disk
  }
  if ('gpu_info' in data) data.gpu_info = gpus(data.gpu_info)
  return data
}

export function normalizeRow(raw) {
  const { disk, gpu_info, latestReportUpdates, ...fields } = raw
  return { ...fields, ...selectMetrics(raw), last_updated: millis(raw.last_updated ?? raw.timestamp) }
}

/** @param {import('./types').Samples} update 单个节点的批量采样 */
export function samplesOf(update) {
  if (!Array.isArray(update?.samples)) return []
  const result = []
  for (const sample of update.samples) {
    const data = sample?.data || sample?.payload || sample?.metrics
    if (!isRecord(data)) continue
    const ts = millis(sample.ts ?? sample.timestamp ?? data.sample_timestamp ?? data.last_updated ?? data.timestamp ?? update.reportTs)
    if (!ts) continue
    const metrics = selectMetrics(data)
    if (Object.keys(metrics).length) result.push({ ...metrics, timestamp: ts, last_updated: ts })
  }
  return result
}

// 按采样时序逐字段覆盖。较早的报告级数据不应被较新的稀疏数据抹掉。
export function mergeSamples(row, samples) {
  let next = row
  for (const sample of samples.slice().sort((a, b) => a.timestamp - b.timestamp)) {
    if (sample.timestamp < row.last_updated) continue
    if (next === row) next = { ...row }
    Object.assign(next, sample)
  }
  return next
}

export function collectUpdates(updates, allowed) {
  const grouped = new Map()
  if (!Array.isArray(updates)) return grouped
  for (const report of updates) {
    const id = String(report?.serverId ?? '')
    if (!allowed.has(id)) continue
    const points = samplesOf(report)
    if (!points.length) continue
    if (!grouped.has(id)) grouped.set(id, [])
    grouped.get(id).push(...points)
  }
  return grouped
}

export function normalizeHistory(raw) {
  if (!Array.isArray(raw)) return []
  return raw.filter(isRecord).map(row => ({
    ...selectMetrics(row), timestamp: millis(row.timestamp ?? row.ts)
  })).filter(row => row.timestamp > 0)
}

export function joinHistory(...groups) {
  const seen = new Map()
  for (const group of groups) {
    for (const row of group) seen.set(row.timestamp, { ...seen.get(row.timestamp), ...row })
  }
  return [...seen.values()].sort((a, b) => a.timestamp - b.timestamp)
}

export function liveWindow(...groups) {
  const rows = joinHistory(...groups)
  const start = (rows.at(-1)?.timestamp ?? 0) - 600000
  return rows.filter(row => row.timestamp >= start)
}

export function laneNames(config, defaults) {
  return Object.fromEntries(lanes.map((key, index) => {
    const name = config[index < 4 ? 'custom_' + key + '_name' : key + '_name']
    return [key, String(name || '').trim() || defaults[index] || 'Node ' + (index - 3)]
  }))
}

// 小图的时间点仅取列表中的两个原始数组，不拼接实时值或详情历史。
export function windows(row, sys) {
  if (sys?.show_three_net_details !== true) return []
  const values = new Map()
  for (const field of ['ping', 'loss']) {
    if (!Array.isArray(row[field])) continue
    for (const raw of row[field]) {
      const ts = millis(raw?.ts)
      if (!ts) continue
      if (!values.has(ts)) values.set(ts, { ts })
      values.get(ts)[field] = raw
    }
  }
  const times = [...values.values()].sort((a, b) => a.ts - b.ts)
  if (!times.length) return []
  return lanes.map(id => {
    const points = times.map(({ ts, ping, loss }) => ({
      ts, ping: probe(ping?.[id]), loss: probe(loss?.[id])
    }))
    return { id, points }
  }).filter(line => line.points.some(p => p.ping !== false || p.loss !== false))
}

export function chosenLanes(available, saved) {
  if (!saved) return available.slice(0, 4)
  if (saved === noProbes) return []
  const order = new Set(saved.split(','))
  const selected = [...order].map(key => available.find(line => line.id === key)).filter(Boolean)
  return order.has('*') ? selected.concat(available.filter(line => !order.has(line.id))) : selected
}
