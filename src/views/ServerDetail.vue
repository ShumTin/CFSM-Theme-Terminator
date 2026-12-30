<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMonitor } from '../composables/useMonitor.js'
import { useTheme } from '../composables/useTheme.js'
import { rowLocation } from '../composables/useLocations.js'
import { lanes } from '../utils/metrics.js'
import { language, t } from '../utils/language.js'
import { regionLabel } from '../utils/regionOptions'
import ServerFacts from '../components/ServerFacts.vue'
import HistoryPanel from '../components/HistoryPanel.vue'

const router = useRouter()
const route = useRoute()
const { detail } = useMonitor()
const { locations } = useTheme()
const { canEdit } = locations
const place = computed(() => {
  const point = rowLocation(detail.value, locations.overrideFor(detail.value))
  if (!point) return ''
  const city = language.value.startsWith('zh') && point.zh || point.city
  return city || regionLabel(point.code)
})
const panel = ref()
const probe = computed(() => {
  const id = route.query.probe
  return typeof id === 'string' && (id === 'all' || lanes.includes(id)) ? id : ''
})
function back() {
  if (history.state?.fromDashboard && history.state?.back === '/') router.back()
  else router.push({ name: 'home' })
}
</script>

<template>
  <section id="nodePage" class="wrap" aria-labelledby="detailName">
    <div class="detailHeader">
      <button id="detailBack" @click="back"><Icon name="ArrowLeft" />{{ t('全部节点', 'All servers') }}</button>
      <button v-if="canEdit && locations.publicNode(detail)" id="editLocation" aria-haspopup="dialog" @click="locations.open(detail)">
        <Icon name="MapPin" /><span v-if="place">{{ place }}</span>{{ t('修改位置', 'Edit location') }}
      </button>
    </div>
    <template v-if="detail">
      <ServerFacts :row="detail" @probe="panel.focusProbe($event)" />
      <HistoryPanel :key="detail.key" ref="panel" :row="detail" :probe="probe" />
    </template>
  </section>
</template>
