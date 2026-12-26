<script setup>
import { computed, nextTick, reactive, ref, watch, watchEffect } from 'vue'
import { useMonitor } from '../composables/useMonitor.js'
import { useTheme } from '../composables/useTheme.js'
import { useServerCardData } from '../composables/useServerCardData.js'
import { matchesCard, compareCards } from '../utils/filters.js'
import { prepareOverview, reveal } from '../utils/motion'
import { t } from '../utils/language.js'
import Overview from '../components/Overview.vue'
import Globe from '../components/Globe.vue'
import NodeToolbar from '../components/NodeToolbar.vue'
import ServerCard from '../components/ServerCard.vue'
import ServerList from '../components/ServerList.vue'

const { options } = useTheme()
const { sources } = useMonitor()
const globe = ref()
const cards = useServerCardData()
const filter = reactive({ group: '', codes: new Set(), status: '', query: '' })
const order = reactive({ key: '', direction: 1 })
const results = computed(() => cards.value.filter(card => matchesCard(card, filter)).sort((a, b) => compareCards(a, b, order)))
const filtered = computed(() => new Set(results.value.map(card => card.key)))
const ready = computed(() => sources.some(site => site.rows))
const clearable = computed(() => !!(filter.group || filter.codes.size || filter.status || filter.query))
const empty = computed(() => {
  if (options.empty_ping_mode !== 'auto') return options.empty_ping_mode
  return results.value.some(card => card.lines.length) ? 'info' : 'compact'
})

function quick(status) { filter.status = filter.status === status ? '' : status }
function clear() { Object.assign(filter, { group: '', codes: new Set(), status: '', query: '' }) }
function sort(key) {
  if (order.key === key) order.direction *= -1
  else Object.assign(order, { key, direction: ['city', 'ping', 'expiry'].includes(key) ? 1 : -1 })
}
watch(() => [options.show_globe, options.show_summary, options.show_visitor, options.show_price, options.show_peak,
  options.show_count, options.show_expiry, options.show_total, options.show_month, options.show_value, options.show_spend],
() => {
  const animate = prepareOverview()
  if (animate) nextTick(animate)
})
watchEffect(() => { document.body.classList.toggle('noGlobe', !options.show_globe) })
watch(() => options.show_groups, enabled => { if (!enabled) filter.group = '' })
watch(() => options.show_toolbar, enabled => { if (!enabled) filter.query = '' })
watch(() => options.layout, async layout => {
  await nextTick()
  const panel = document.getElementById(layout === 'cards' ? 'cards' : 'tablePanel')
  if (panel) reveal(panel)
})
</script>

<template>
  <section id="hero" :hidden="!options.show_summary && !options.show_globe" :aria-label="t('网络概览', 'Overview')">
    <div id="overviewStage" class="wrap stage">
      <Overview :cards="cards" :status="filter.status" @quick="quick" />
      <Globe v-if="options.show_globe" ref="globe" :cards="cards" :filtered="filtered" :ready="ready" />
    </div>
  </section>
  <section v-if="ready" id="list" class="wrap" aria-labelledby="nodeTitle">
    <NodeToolbar :cards="cards" :count="results.length" :filter="filter" :order="order" :clearable="clearable"
                 @quick="quick" @clear="clear" @sort="sort" />
    <div v-if="!results.length" id="empty" class="gridbox">
      {{ clearable ? t('没有匹配的节点', 'No matching servers') : t('暂无可见节点', 'No visible servers') }}
      <button v-if="clearable" id="unfilter" @click="clear">{{ t('清除筛选', 'Clear filters') }}</button>
    </div>
    <div v-else-if="options.layout === 'cards'" id="cards">
      <ServerCard v-for="card in results" :key="card.key" :card="card" :empty="empty" @locate="globe?.locate($event)" />
    </div>
    <ServerList v-else :cards="results" :order="order" @sort="sort" />
  </section>
</template>
