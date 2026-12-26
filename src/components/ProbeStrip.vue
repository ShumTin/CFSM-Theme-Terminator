<script setup>
import { computed } from 'vue'
import { useTheme } from '../composables/useTheme.js'
import { delayLabel, delayTone, localTime, lossLabel } from '../utils/format.js'
import { t } from '../utils/language.js'

const props = defineProps({ line: { type: Object, required: true } })
defineEmits(['select'])
const { options } = useTheme()
const points = computed(() => props.line.points.slice(-32))
const midpoint = computed(() => {
  const values = points.value.map(p => p.ping).filter(n => typeof n === 'number').sort((a, b) => a - b)
  return values[Math.floor(values.length / 2)]
})
function tone(point) {
  if (point.ping === false && point.loss !== false) return point.loss === null ? 'timeout' : point.loss > 0 ? 'high' : 'low'
  const base = midpoint.value
  const value = point.ping
  if (typeof value !== 'number' || !base || value <= base) return delayTone(value)
  if (value < 100 && value >= base * 1.8 && value - base >= 30) return 'mid peak'
  return delayTone(value) + (value - base >= 15 ? ' raised' : '')
}
function tooltip(point) {
  const text = point.ts ? [localTime(point.ts)] : []
  if (point.ping !== false) text.push(delayLabel(point.ping))
  if (point.loss !== false) text.push(t('丢包', 'Loss') + ' ' + lossLabel(point.loss))
  return text.join(' · ')
}
</script>

<template>
  <button class="probe" :data-route="line.id" :aria-label="line.name + ' ' + tooltip(line)" @click="$emit('select')">
    <span class="probeHead"><span>{{ line.name }}</span>
      <strong :class="tone(line)">{{ line.ping === false ? lossLabel(line.loss) : delayLabel(line.ping) }}</strong>
    </span>
    <span v-if="options.ping_style === 'blocks'" class="trace strip" aria-hidden="true">
      <i v-for="point in points" :key="point.ts" :class="tone(point)" :data-tip="tooltip(point)"><b></b></i>
    </span>
  </button>
</template>
