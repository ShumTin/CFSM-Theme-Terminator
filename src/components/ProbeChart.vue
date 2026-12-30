<script setup>
import { computed, ref } from 'vue'
import { useTheme } from '../composables/useTheme.js'
import { clockTime, delayLabel, delayTone, localTime, lossLabel } from '../utils/format.js'
import { t } from '../utils/language.js'
import { probeChart } from '../utils/probeChart'

const props = defineProps({
  lines: { type: /** @type {import('vue').PropType<import('../utils/types').ProbeLine[]>} */ (Array), required: true },
  hours: Number
})
defineEmits(['select'])
const { color } = useTheme()
const colors = computed(() => color.value === 'light'
  ? ['#4f7ea6', '#c8623f', '#a8841a', '#6b8f5e', '#8a74b0', '#3d8c87', '#b25a7e', '#7a7064']
  : ['#8fb6d8', '#e08b6e', '#e2bd6a', '#9fc48e', '#b7a5e0', '#7cc7c0', '#e091b2', '#b3a99c'])
const plot = computed(() => probeChart(props.lines))
const cursor = ref(-1)
const active = computed(() => plot.value.ticks[cursor.value])
const stamp = computed(() => {
  if (!active.value) return t('近 {n} 小时', 'Last {n} h').replace('{n}', props.hours || 2)
  const ts = active.value.ts
  return plot.value.duration < 900000 ? localTime(ts).slice(6) : clockTime(ts)
})
const readings = computed(() => props.lines.map(line => {
  const ping = active.value ? line.points[active.value.index].ping : line.ping
  const loss = active.value ? false : line.loss
  const value = typeof ping === 'number' ? Math.round(ping) + 'ms' : delayLabel(ping)
  return { id: line.id, name: line.name, value, tone: delayTone(ping), loss }
}))

function point(event) {
  const box = event.currentTarget.getBoundingClientRect()
  const x = (event.clientX - box.left) / box.width * 240
  const ticks = plot.value.ticks
  cursor.value = ticks.reduce((best, tick, i) => Math.abs(tick.x - x) < Math.abs(ticks[best].x - x) ? i : best, 0)
}
function step(delta) {
  const last = plot.value.ticks.length - 1
  cursor.value = active.value ? Math.max(0, Math.min(last, cursor.value + delta)) : delta < 0 ? last : 0
}
</script>

<template>
  <button v-for="(line, i) in readings" :key="line.id" class="probe curveLegend" :data-route="line.id"
          :style="{ '--curve': colors[i] }" @click="$emit('select', line.id)">
    <span class="probeHead">
      <span>{{ line.name }}</span><i></i>
      <span class="curveReading">
        <strong :class="line.tone">{{ line.value }}</strong>
        <small v-if="line.loss === null" class="high">{{ t('丢包', 'Loss') }}</small>
        <small v-else-if="typeof line.loss === 'number' && line.loss >= 1" :class="{ high: line.loss >= 10, mid: line.loss >= 3 && line.loss < 10 }">
          {{ lossLabel(Math.round(line.loss)) }}
        </small>
      </span>
    </span>
  </button>
  <button v-if="plot.ticks.length >= 2" class="probeChart" @click="$emit('select', 'all')"
          @pointermove="point" @pointerleave="cursor = -1" @pointercancel="cursor = -1" @blur="cursor = -1"
          @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)" @keydown.esc="cursor = -1">
    <svg viewBox="0 0 240 52" preserveAspectRatio="none" fill="none" role="img" :aria-label="t('网络延迟', 'Latency')">
      <path class="curveGuides" d="M2 6H238 M2 46H238" stroke-dasharray="2 3" />
      <g v-for="(track, i) in plot.tracks" :key="lines[i].id" :color="colors[i]">
        <path v-if="track.path" :d="track.path" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
        <circle v-for="dot in track.dots" :key="dot.x" :cx="dot.x" :cy="dot.y" r="2.5" fill="currentColor" />
      </g>
      <path v-for="tick in plot.timeouts" :key="tick.ts" :d="'M' + tick.x + ' 43v5'" stroke="var(--down)" stroke-linecap="round" stroke-width="2" />
      <g v-if="active" class="curveCursor">
        <path :d="'M' + active.x + ' 4v44'" stroke="var(--ink)" opacity=".35" />
        <template v-for="(track, i) in plot.tracks" :key="lines[i].id">
          <circle v-if="track.y[cursor] != null" :cx="active.x" :cy="track.y[cursor]" r="3" :fill="colors[i]" stroke="var(--paper, #101927)" stroke-width="1.5" />
        </template>
      </g>
    </svg>
    <span><span>{{ stamp }}</span><span>{{ plot.range || t('超时', 'Timeout') }}</span></span>
  </button>
  <span v-else class="curveEmpty">{{ t('采样不足', 'Not enough samples') }}</span>
</template>
