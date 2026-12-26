<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMonitor } from '../composables/useMonitor.js'
import { lanes } from '../utils/metrics.js'
import { t } from '../utils/language.js'
import ServerFacts from '../components/ServerFacts.vue'
import HistoryPanel from '../components/HistoryPanel.vue'

const router = useRouter()
const route = useRoute()
const { detail } = useMonitor()
const panel = ref()
const probe = computed(() => route.query.probe === 'all' || lanes.includes(route.query.probe) ? route.query.probe : '')
function back() {
  if (history.state?.fromDashboard && history.state?.back === '/') router.back()
  else router.push({ name: 'home' })
}
</script>

<template>
  <section id="nodePage" class="wrap" aria-labelledby="detailName">
    <div class="detailHeader">
      <button id="detailBack" @click="back"><Icon name="ArrowLeft" />{{ t('全部节点', 'All servers') }}</button>
    </div>
    <template v-if="detail">
      <ServerFacts :row="detail" @probe="panel.focusProbe($event)" />
      <HistoryPanel :key="detail.key" ref="panel" :row="detail" :probe="probe" />
    </template>
  </section>
</template>
