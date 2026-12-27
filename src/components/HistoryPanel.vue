<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useMonitor } from '../composables/useMonitor.js'
import { useTheme } from '../composables/useTheme.js'
import { namedLanes } from '../composables/useServerCardData.js'
import { hoursOptions } from '../utils/api.js'
import { lanes } from '../utils/metrics.js'
import { delayLabel, localTime, lossLabel } from '../utils/format.js'
import { t } from '../utils/language.js'
import { lossBands, pingSeries, resources, softenSeries } from '../utils/charts.js'
import MetricPlot from './MetricPlot.vue'

const props = defineProps({ row: { type: Object, required: true }, probe: String })
const { options, color } = useTheme()
const { hours, points, selectHours, source, historyError, historyLoading } = useMonitor()
const type = ref(props.probe ? 'ping' : 'resource')
const join = ref(false)
const loss = ref(true)
const soften = ref(false)
const controls = ref()
const lossGrid = ref()
const hidden = ref(new Set())
const range = computed(() => hoursOptions.filter(hour => hour <= 24 || source.value.http.loggedIn()))
const charts = computed(() => resources(props.row, points.value, options.speed_unit, color.value))
const lines = computed(() => pingSeries(points.value, namedLanes(props.row), color.value))
const selected = computed(() => lines.value.filter(line => !hidden.value.has(line.id)))
const lossRows = computed(() => lossBands(selected.value))
const pingPlot = computed(() => ({
  key: 'ping', title: 'Ping', area: false, format: delayLabel, fitYAxis: loss.value ? alignLossAxis : undefined,
  lines: soften.value ? softenSeries(selected.value) : selected.value
}))

function alignLossAxis(axis) {
  const strip = lossGrid.value?.querySelector('.lossStrip')
  if (strip) axis.width = Math.max(axis.width, strip.offsetLeft)
}
function rangeLabel(value) {
  if (value === 0.167) return t('实时', 'Live')
  if (value === 0.5) return t('30 分钟', '30 min')
  return value >= 24 ? (value / 24) + t(' 天', 'd') : value + t(' 小时', 'h')
}
function lossTone(value) {
  if (value === false) return 'absent'
  if (value === null || value >= 50) return 'loss'
  return value > 0 ? 'warn' : 'clean'
}
function lossHint(label, band) {
  const time = band.count === 1 ? localTime(band.ts) : localTime(band.ts) + ' – ' + localTime(band.end)
  let value = band.loss === false ? t('暂无采样', 'No samples') : lossLabel(band.loss)
  if (typeof band.loss === 'number') {
    const metric = band.count === 1 ? t('丢包', 'Loss') : t('最高丢包', 'Max loss')
    value = metric + ' ' + value
  }
  return label + ' · ' + value + '\n' + time
}
function toggle(id) {
  if (hidden.value.has(id)) hidden.value.delete(id)
  else hidden.value.add(id)
}
function toggleAll() {
  hidden.value = selected.value.length ? new Set(lines.value.map(line => line.id)) : new Set()
}
function focusProbe(id) {
  type.value = 'ping'
  hidden.value = new Set(id === 'all' ? [] : lanes.filter(key => key !== id))
  nextTick(() => controls.value?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
}
watch(() => props.probe, id => { if (id) focusProbe(id) })
onMounted(() => { if (props.probe) focusProbe(props.probe) })
defineExpose({ focusProbe })
</script>

<template>
  <div id="chartControls" ref="controls">
    <div id="chartType" v-segment="type" class="segments" role="group" :aria-label="t('图表类型', 'Chart type')">
      <button data-value="resource" data-chart="resource" @click="type = 'resource'">{{ t('资源', 'Resources') }}</button>
      <button data-value="ping" data-chart="ping" @click="type = 'ping'">Ping</button>
    </div>
    <div id="chartRanges" v-segment="hours" class="segments" role="group" :aria-label="t('图表时段', 'Time range')">
      <button v-for="value in range" :key="value" :data-value="value" @click="selectHours(value)">{{ rangeLabel(value) }}</button>
    </div>
  </div>
  <section id="historyPanel" class="detailPanel" aria-labelledby="chartsHeading">
    <div class="chartsBar">
      <h2 id="chartsHeading">{{ type === 'resource' ? t('系统资源', 'System resources') : t('网络延迟', 'Latency') }}</h2>
      <div class="plotMeta">
        <span v-if="points.length">{{ t('覆盖', 'Range') }} <b id="plotRange">{{ localTime(points[0].timestamp).slice(0, -3) }} – {{ localTime(points.at(-1).timestamp).slice(0, -3) }}</b></span>
        <span>{{ t('采样', 'Samples') }} <b id="plotCount">{{ points.length }}</b></span>
      </div>
      <div class="plotActions">
        <template v-if="type === 'ping'">
          <button id="showLoss" role="switch" :aria-checked="loss" @click="loss = !loss">{{ t('丢包条', 'Loss') }}<i></i></button>
          <button id="cutPeak" role="switch" :aria-checked="soften" @click="soften = !soften">{{ t('削峰', 'Smooth peaks') }}<i></i></button>
        </template>
        <button id="joinGaps" role="switch" :aria-checked="join" @click="join = !join">{{ t('断点连线', 'Join gaps') }}<i></i></button>
        <button v-if="type === 'ping' && lines.length" id="toggleProbes" @click="toggleAll">{{ selected.length ? t('隐藏全部', 'Hide all') : t('显示全部', 'Show all') }}</button>
      </div>
    </div>
    <div v-if="historyError" class="notice" role="alert">
      {{ t('历史数据加载失败', 'Could not load history') }}
      <button class="textAction" @click="selectHours(hours)">{{ t('重试', 'Retry') }}</button>
    </div>
    <template v-if="!points.length">
      <div v-if="historyLoading" class="emptyState"><i class="loader"></i></div>
      <div v-else-if="!historyError" class="emptyState">{{ t('此时段暂无采样', 'No samples in this range') }}</div>
    </template>
    <div v-else-if="type === 'resource'" class="resourceGrid">
      <article v-for="spec in charts" :key="spec.key" class="resourceCard" :data-resource="spec.key" :style="{ '--series': spec.lines[0].color }">
        <div class="resourceHead"><h4><Icon :name="spec.icon" />{{ spec.title }}</h4><strong>{{ spec.value }}</strong></div>
        <div class="metricLegend">
          <template v-if="spec.lines.length > 1"><span v-for="line in spec.lines" :key="line.label"><i :style="{ '--series': line.color }"></i>{{ line.label }}</span></template>
          <small :title="spec.note">{{ spec.note }}</small>
        </div>
        <MetricPlot :spec="spec" :join="join" />
      </article>
    </div>
    <div v-else-if="lines.length" class="pingContent">
      <div class="pingTasks">
        <button v-for="line in lines" :key="line.id" class="pingTask" :data-probe="line.id" :aria-pressed="!hidden.has(line.id)"
                :style="{ '--series': line.color }" @click="toggle(line.id)">
          <i></i><span>{{ line.label }}</span><b v-if="line.latest !== undefined">{{ delayLabel(line.latest) }}</b>
          <small v-if="line.loss !== undefined" :class="{ hasLoss: line.loss === null || line.loss > 0 }">{{ t('丢包', 'Loss') }} {{ lossLabel(line.loss) }}</small>
        </button>
      </div>
      <div v-if="loss && lossRows.length" ref="lossGrid" class="lossRows">
        <template v-for="row in lossRows" :key="row.id">
          <span class="lossLabel" :style="{ '--series': row.color }" :data-tip="row.label">{{ row.label }}</span>
          <div class="lossStrip" role="group" :aria-label="row.label + ' · ' + t('丢包', 'Loss')">
            <i v-for="band in row.bands" :key="band.ts" :style="{ flex: band.count }" :class="lossTone(band.loss)"
               :data-tip="lossHint(row.label, band)"></i>
          </div>
        </template>
      </div>
      <MetricPlot v-if="selected.length" :spec="pingPlot" :join="join" />
    </div>
    <div v-else class="emptyState">{{ t('此时段暂无延迟采样', 'No latency samples in this range') }}</div>
  </section>
</template>
