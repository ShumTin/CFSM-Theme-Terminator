import type { Lane, Measurement } from './types'

export interface ProbeLine {
  id: Lane
  name: string
  ping: Measurement
  loss: Measurement
  points: { ts: number; ping: Measurement; loss: Measurement }[]
}

interface Tick { index: number; ts: number; x: number }
interface Dot { x: number; y: number }

function trace(values: Measurement[], ticks: Tick[], bottom: number, span: number) {
  const y = values.map(value => typeof value === 'number' ? 46 - (value - bottom) / span * 40 : null)
  const dots: Dot[] = []
  const path: string[] = []
  y.forEach((height, i) => {
    if (height === null) return
    const x = ticks[i].x
    if (y[i - 1] == null && y[i + 1] == null) dots.push({ x, y: height })
    else path.push((y[i - 1] == null ? 'M' : 'L') + x.toFixed(1) + ',' + height.toFixed(1))
  })
  return { y, dots, path: path.join(' ') }
}

export function probeChart(lines: ProbeLine[]) {
  // windows 已把每条线路按相同的时间戳排好序，只有丢包记录的时刻不占用延迟刻度。
  const ticks: Tick[] = []
  lines[0]?.points.forEach(({ ts }, index) => {
    if (lines.some(line => line.points[index].ping !== false)) ticks.push({ index, ts, x: 0 })
  })
  const start = ticks[0]?.ts ?? 0
  const duration = (ticks.at(-1)?.ts ?? start) - start
  for (const tick of ticks) tick.x = 2 + (tick.ts - start) / Math.max(duration, 1) * 236

  const rows = lines.map(line => ticks.map(tick => line.points[tick.index].ping))
  const numbers = rows.flat().filter(value => typeof value === 'number')
  const min = numbers.length ? Math.min(...numbers) : 0
  const max = numbers.length ? Math.max(...numbers) : 0
  const pad = max - min < 2 ? 2 : (max - min) * 0.1
  const bottom = Math.max(0, min - pad)
  const tracks = rows.map(values => trace(values, ticks, bottom, max + pad - bottom))
  const timeouts = ticks.filter((_, i) => rows.some(values => values[i] === null))
  const range = numbers.length ? [...new Set([Math.round(min), Math.round(max)])].join('–') + ' ms' : ''
  return { ticks, duration, tracks, timeouts, range }
}
