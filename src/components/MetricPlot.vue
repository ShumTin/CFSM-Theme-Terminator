<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { Chart, LineController, LineElement, PointElement, LinearScale, Filler } from 'chart.js'
import { useTheme } from '../composables/useTheme.js'
import { localTime } from '../utils/format.js'
import { t } from '../utils/language.js'

Chart.register(LineController, LineElement, PointElement, LinearScale, Filler)

const props = defineProps({ spec: { type: Object, required: true }, join: Boolean })
const { color, options } = useTheme()
const canvas = ref()
const cursor = shallowRef(null)
const times = computed(() => [...new Set(props.spec.lines.flatMap(line => line.values.map(point => point.x)))].sort((a, b) => a - b))
let chart

function gradient(chart, tone) {
  const area = chart.chartArea
  if (!area) return 'transparent'
  const fill = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom)
  fill.addColorStop(0, tone + (props.spec.lines.length > 1 ? '30' : '4a'))
  fill.addColorStop(1, tone + '04')
  return fill
}

function series(line) {
  const points = line.values
  const segments = []
  const steps = []
  for (let i = 1; i < points.length; i++) steps.push(points[i].x - points[i - 1].x)
  const normal = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] || Infinity
  for (const point of points) {
    const previous = segments.at(-1)
    if (!props.join && previous && point.x - previous.x > normal * 3) segments.push({ x: previous.x + 1, y: null })
    segments.push(point)
  }
  return {
    label: line.label, data: segments, borderColor: line.color, borderWidth: 1.45,
    pointRadius: points.length < 3 ? 2 : 0, pointBackgroundColor: line.color,
    fill: props.spec.area ? 'origin' : false,
    backgroundColor: props.spec.area ? context => gradient(context.chart, line.color) : 'transparent',
    spanGaps: props.join, cubicInterpolationMode: 'monotone', clip: 3
  }
}

/** @returns {import('chart.js').ChartOptions<'line'>} */
function config() {
  const grid = color.value === 'light' ? '#849bbd32' : '#879bbb24'
  const ink = color.value === 'light' ? '#657995' : '#92a6c3'
  const font = { family: getComputedStyle(canvas.value).getPropertyValue('--mono').trim(), size: 10 }
  const start = times.value[0] ?? 0
  const end = times.value.at(-1) ?? 0
  const axis = { border: { display: false }, grid: { color: grid, drawTicks: false } }
  return {
    responsive: true, maintainAspectRatio: false, parsing: false, animation: false, events: [],
    layout: { padding: { right: 6, top: 3, bottom: 2 } },
    scales: {
      x: {
        ...axis, display: times.value.length > 0, type: 'linear', min: start === end ? start - 30000 : start, max: start === end ? end + 30000 : end,
        ticks: {
          color: ink, font, count: props.spec.area ? 3 : canvas.value.clientWidth > 680 ? 7 : 3,
          align: 'inner', maxRotation: 0, padding: 8,
          callback: value => end - start > 86400000 ? localTime(value).slice(0, 5) : localTime(value).slice(6, 11)
        }
      },
      y: {
        ...axis, display: times.value.length > 0, type: 'linear', beginAtZero: true, grace: '6%',
        afterFit: props.spec.fitYAxis,
        ticks: { color: ink, font, maxTicksLimit: props.spec.area ? 4 : 6, padding: 6, callback: value => props.spec.format(value) }
      }
    }
  }
}

function draw() {
  if (!canvas.value) return
  const datasets = props.spec.lines.map(series)
  if (chart) {
    chart.data.datasets = datasets
    chart.options = config()
    chart.update('none')
  } else {
    chart = new Chart(canvas.value, { type: 'line', data: { datasets }, options: config() })
  }
  if (cursor.value) show(cursor.value.time)
}
function hide() { cursor.value = null }
function show(time) {
  const values = []
  for (const line of props.spec.lines) {
    const sample = line.values.find(p => p.x === time)
    if (sample) values.push({ name: line.label, color: line.color, value: props.spec.format('raw' in sample ? sample.raw : sample.y) })
  }
  if (!values.length) return hide()
  const rect = canvas.value.getBoundingClientRect()
  const x = chart.scales.x.getPixelForValue(time)
  const left = rect.left + x
  cursor.value = {
    time, values, x, top: Math.max(8, Math.min(rect.top, innerHeight - 66 - 24 * values.length)),
    left: Math.max(8, left + 255 < innerWidth ? left + 12 : left - 246)
  }
}
function inspect(event) {
  const x = chart.scales.x.getValueForPixel(event.clientX - canvas.value.getBoundingClientRect().left)
  const nearest = times.value.reduce((best, time) => Math.abs(x - best) < Math.abs(x - time) ? best : time, Infinity)
  show(nearest)
}
function arrow(event) {
  if (event.key === 'Escape') hide()
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
  event.preventDefault()
  const index = times.value.indexOf(cursor.value?.time)
  const step = event.key === 'ArrowLeft' ? -1 : 1
  show(times.value[Math.min(times.value.length - 1, Math.max(0, index + step))])
}

watch([() => props.spec, () => props.join, color, () => options.font_style], draw, { flush: 'post' })
onMounted(() => {
  draw()
  window.addEventListener('scroll', hide, true)
})
onBeforeUnmount(() => {
  chart?.destroy()
  window.removeEventListener('scroll', hide, true)
})
</script>

<template>
  <div class="plotBox" :class="{ wide: !spec.area }">
    <canvas ref="canvas" tabindex="0" :aria-label="spec.title" @pointermove="inspect" @pointerdown="inspect" @pointerleave="hide" @blur="hide" @keydown="arrow"></canvas>
    <i v-if="cursor" class="plotGuide" :style="{ left: cursor.x + 'px' }"></i>
    <span v-if="!times.length" class="plotEmpty">{{ t('暂无采样', 'No samples') }}</span>
    <Teleport to="body">
      <div v-if="cursor" id="plotTip" role="tooltip" :style="{ top: cursor.top + 'px', left: cursor.left + 'px' }">
        <time>{{ localTime(cursor.time) }}</time>
        <div v-for="value in cursor.values" :key="value.name" :style="{ '--series': value.color }"><i></i>{{ value.name }}<b>{{ value.value }}</b></div>
      </div>
    </Teleport>
  </div>
</template>
