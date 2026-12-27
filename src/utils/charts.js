import { lanes, number, probe } from './metrics.js'
import { t } from './language.js'
import { capacity, decimal, delayLabel, loadValues, loadText, percent, ratio, speed, volume } from './format.js'

const colors = ['#61baff', '#ff9b67', '#40c9a6', '#ab8aff', '#e8b44f', '#ef81ab', '#53c6d5', '#81b759']
const dayColors = ['#2872cc', '#d36129', '#07896e', '#7451db', '#bd850b', '#d44479', '#21849c', '#597e22']
const palette = theme => theme === 'light' ? dayColors : colors

function line(points, label, color, read) {
  const values = []
  for (const point of points) {
    const value = number(read(point))
    if (value != null) values.push({ x: point.timestamp, y: value })
  }
  return { label, color, values }
}

export function resources(row, points, unit, theme) {
  const [blue, orange, green, violet, gold, rose, cyan] = palette(theme)
  const specs = []
  function add(key, title, icon, value, note, format, lines) {
    specs.push({ key, title, icon, value, note, format, lines, area: true })
  }
  const total = key => p => ratio(p[key + '_used'], p[key + '_total'] ?? row[key + '_total'])
  const memory = t('内存', 'RAM')
  const net = value => speed(value, unit)
  const bytes = value => speed(value, 'bytes')
  add('cpu', 'CPU', 'Cpu', percent(row.cpu), t('使用率', 'Usage'), percent, [
    line(points, 'CPU', blue, p => p.cpu)
  ])
  const ram = [line(points, memory, violet, total('ram'))]
  if (Number(row.swap_total) > 0 || points.some(p => Number(p.swap_total) > 0)) ram.push(line(points, 'Swap', blue, total('swap')))
  add('mem', memory, 'MemoryStick', capacity(row.ram_used, row.ram_total), ram.length > 1 ? 'Swap ' + percent(ratio(row.swap_used, row.swap_total)) : '', percent, ram)
  add('network', t('网络', 'Network'), 'Network', net(row.net_in_speed) + ' / ' + net(row.net_out_speed),
    row.sys.show_tf === false ? '' : '↓ ' + volume(row.net_rx) + '  ↑ ' + volume(row.net_tx), net, [
      line(points, t('下行', 'Download'), green, p => p.net_in_speed),
      line(points, t('上行', 'Upload'), orange, p => p.net_out_speed)
    ])
  add('load', t('负载', 'Load'), 'Gauge', loadText(row.load_avg), row.cpu_cores ? row.cpu_cores + t(' 核', 'C') : '',
    value => decimal(value, 2), [1, 5, 15].map((minutes, index) => line(points, minutes + t(' 分钟', ' min'),
      [rose, orange, blue][index], p => loadValues(p.load_avg)[index])))
  add('disk', t('硬盘', 'Disk'), 'HardDrive', capacity(row.disk_used, row.disk_total), t('已用空间', 'Used space'), percent, [
    line(points, t('硬盘', 'Disk'), orange, total('disk'))
  ])
  if (row.disk || points.some(p => p.disk)) {
    const io = row.disk || points.findLast(p => p.disk)?.disk
    const types = [
      ['read_bps', t('读取', 'Read'), blue, bytes], ['write_bps', t('写入', 'Write'), gold, bytes],
      ['read_iops', t('读 IOPS', 'Read IOPS'), cyan, decimal], ['write_iops', t('写 IOPS', 'Write IOPS'), gold, decimal],
      ['util', 'Util', green, percent], ['await_ms', t('等待', 'Wait'), violet, delayLabel]
    ]
    const group = types.slice(0, 2).some(([key]) => io[key] != null) ? types.slice(0, 2)
      : types.slice(2, 4).some(([key]) => io[key] != null) ? types.slice(2, 4)
        : [io.util != null ? types[4] : types[5]]
    add('io', t('磁盘 I/O', 'Disk I/O'), 'Database', group.map(([key, , , format]) => format(row.disk?.[key])).join(' / '), '',
      group[0][3], group.map(([key, label, color]) => line(points, label, color, p => p.disk?.[key])))
  }
  add('connections', t('连接数', 'Connections'), 'Waypoints', 'TCP ' + (row.tcp_conn ?? '—') + ' / UDP ' + (row.udp_conn ?? '—'), '', decimal, [
    line(points, 'TCP', green, p => p.tcp_conn), line(points, 'UDP', orange, p => p.udp_conn)
  ])
  add('processes', t('进程', 'Processes'), 'Layers', row.processes ?? '—', t('总数', 'Total'), decimal, [
    line(points, t('进程', 'Processes'), violet, p => p.processes)
  ])
  const devices = new Map()
  for (const p of [...points, row]) for (const gpu of p.gpu_info || []) devices.set(gpu.id, gpu)
  for (const gpu of devices.values()) {
    add('gpu-' + gpu.id, 'GPU ' + gpu.id, 'Cpu', percent(gpu.info), gpu.name, percent, [
      line(points, gpu.name, cyan, p => p.gpu_info?.find(item => item.id === gpu.id)?.info)
    ])
  }
  return specs
}

function soften(data) {
  return data.map((point, i) => {
    if (point.y == null) return point
    const nearby = data.slice(Math.max(0, i - 3), i + 4).map(p => p.y).filter(v => v != null).sort((a, b) => a - b)
    const median = nearby[Math.floor(nearby.length / 2)]
    return nearby.length >= 3 && point.y > median * 1.3 ? { ...point, y: median } : point
  })
}

export function pingSeries(points, names, theme) {
  const colors = palette(theme)
  return lanes.map((id, index) => {
    const values = []
    const losses = []
    for (const point of points) {
      const ping = probe(point['ping_' + id])
      const loss = probe(point['loss_' + id])
      if (ping !== false) values.push({ x: point.timestamp, y: ping, raw: ping })
      if (loss !== false) losses.push({ x: point.timestamp, y: loss })
    }
    return { id, label: names[id], color: colors[index], values, losses, latest: values.at(-1)?.y, loss: losses.at(-1)?.y }
  }).filter(entry => entry.values.length || entry.losses.length)
}

export function softenSeries(lines) {
  return lines.map(line => ({ ...line, values: soften(line.values) }))
}

/** @typedef {{ ts: number, end: number, count: number, loss: import('./types').Measurement }} LossBand */

/** @param {ReturnType<typeof pingSeries>} lines */
export function lossBands(lines) {
  // 各线路共用时间列，只有延迟采样的时刻也留出空位。
  const times = new Set()
  for (const { values, losses } of lines) {
    for (const point of values) times.add(point.x)
    for (const point of losses) times.add(point.x)
  }
  const ticks = [...times].sort((a, b) => a - b)
  const step = Math.max(1, Math.ceil(ticks.length / 100))
  const groups = []
  for (let i = 0; i < ticks.length; i += step) groups.push(ticks.slice(i, i + step))

  return lines.map(({ id, label, color, losses }) => {
    const samples = new Map(losses.map(({ x, y }) => [x, y]))
    /** @type {LossBand[]} */
    const bands = groups.map(group => {
      const values = group.map(ts => samples.get(ts)).filter(value => value !== undefined)
      const loss = values.includes(null) ? null : values.length ? Math.max(...values) : false
      return { ts: group[0], end: group.at(-1), count: group.length, loss }
    })
    return { id, label, color, bands }
  })
}
