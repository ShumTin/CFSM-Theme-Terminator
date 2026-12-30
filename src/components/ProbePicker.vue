<script setup>
import { computed, nextTick, ref } from 'vue'
import { useMonitor } from '../composables/useMonitor.js'
import { useTheme } from '../composables/useTheme.js'
import { t } from '../utils/language.js'
import { chosenLanes, laneNames, lanes, noProbes } from '../utils/metrics.js'
import { probeLayout } from '../utils/preferences.js'
import { bindDrag, moveRoute, rowPosition, settleRows, sortableRows } from '../utils/drag'

const { source, rows } = useMonitor()
const { options, previewOption } = useTheme()
const list = ref()
const modes = computed(() => ({ auto: t('自动', 'Auto'), all: t('全部', 'All'), pick: t('自选', 'Pick') }))
const mode = computed(() => !options.ping_probes ? 'auto' : options.ping_probes.includes('*') ? 'all' : 'pick')
const available = computed(() => {
  const known = new Set(rows.value.flatMap(row => (row.windows || []).map(line => line.id)))
  const names = laneNames(source.value.config || {}, ['CT', 'CU', 'CM', 'BGP'])
  return lanes.filter(key => known.has(key)).map(id => ({ id, name: names[id] }))
})
const selected = computed(() => chosenLanes(available.value, options.ping_probes))
const ordered = computed(() => [...selected.value, ...available.value.filter(item => !selected.value.includes(item))])
const layout = computed(() => probeLayout(options.ping_layout, ordered.value.length))

function apply(value) { previewOption('ping_probes', value) }
function pick(selection) {
  if (!selection.length) return noProbes
  const result = selection.map(line => line.id)
  let anchor
  for (const key of options.ping_probes.split(',')) {
    if (result.includes(key)) anchor = key
    else if (lanes.includes(key) && !available.value.some(item => item.id === key)) {
      result.splice(anchor ? result.indexOf(anchor) + 1 : 0, 0, key)
      anchor = key
    }
  }
  return result.join(',')
}

function selectMode(value) {
  if (value === mode.value) return
  if (value === 'auto') apply('')
  if (value === 'all') apply('*')
  if (value === 'pick') apply(pick(selected.value.length ? selected.value : available.value.slice(0, 4)))
}

function toggle(item) {
  const selection = selected.value
  apply(pick(selection.includes(item) ? selection.filter(other => other !== item) : [...selection, item]))
}

function move(from, to) {
  if (to < 0 || to >= selected.value.length || from === to) return
  const before = new Map(sortableRows(list.value).map(row => [row.dataset.keyId, rowPosition(row)]))
  const value = pick(moveRoute(selected.value, from, to))
  apply(mode.value === 'all' ? value + ',*' : value)
  nextTick(() => { if (list.value) settleRows(list.value, before) })
}

function arrow(event, index) {
  const step = layout.value === 'grid' ? 2 : 1
  const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -step, ArrowDown: step }[event.key]
  if (delta) {
    event.preventDefault()
    move(index, index + delta)
  }
}

function drag(handle, binding) {
  const index = binding.value
  bindDrag(handle.closest('#routeOptions'), handle, index, to => move(index, to))
}
const vGrip = { mounted: drag, updated: (el, binding) => { if (binding.value !== binding.oldValue) drag(el, binding) } }
</script>

<template>
  <template v-if="available.length">
    <div class="routeHeading">
      <h3>{{ t('显示线路', 'Probes') }}</h3>
      <div v-segment="mode" class="routeModes" role="group" :aria-label="t('显示线路', 'Probes')">
        <button v-for="(name, key) in modes" :key="key" :data-value="key" @click="selectMode(key)">{{ name }}</button>
      </div>
    </div>
    <div id="routeOptions" ref="list" :data-layout="layout">
      <div v-for="(line, index) in ordered" :key="line.id" class="routeOption" :data-key-id="line.id">
        <label><input type="checkbox" :value="line.id" :checked="selected.includes(line)" @change="toggle(line)"><span>{{ line.name }}</span></label>
        <button v-if="selected.includes(line)" v-grip="index" class="grip" :aria-label="t('移动', 'Move') + ' ' + line.name"
                aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown" @keydown="arrow($event, index)">
          <span>{{ index + 1 }}</span><Icon name="GripVertical" />
        </button>
      </div>
    </div>
  </template>
</template>
