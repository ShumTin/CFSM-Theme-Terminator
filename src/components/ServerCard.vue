<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useTheme } from '../composables/useTheme.js'
import { serverLink } from '../router/index.js'
import { capacity, dayCount, expireText, isMeterHot, loadText, localTime, meter, osIcon, percent, speed, uptime, volume } from '../utils/format.js'
import { cycleLabel, money } from '../utils/usage.js'
import { coordinates } from '../utils/regions.js'
import { probeLayout } from '../utils/preferences.js'
import { t } from '../utils/language.js'
import ProbeChart from './ProbeChart.vue'
import ProbeStrip from './ProbeStrip.vue'
import Flag from './Flag.vue'
import AssetIcon from './AssetIcon.vue'

const props = defineProps({ card: { type: Object, required: true }, empty: String })
defineEmits(['locate'])
const { options, showHomePing } = useTheme()
const router = useRouter()
const row = computed(() => props.card.row)
const expiry = computed(() => {
  const { bill, expiry } = props.card
  const parts = []
  if (options.show_price && bill) parts.push(bill.free ? t('免费', 'Free') : money(bill.price, bill.currency) + '/' + cycleLabel(row.value.billing_cycle || 'month'))
  if (row.value.sys.show_expire !== false) parts.push(expireText(expiry))
  return parts.join(' · ')
})
const resources = computed(() => {
  const { cpu, mem, disk, usage } = props.card
  const node = row.value
  const result = [
    { name: 'CPU' + (node.cpu_cores ? ' ' + node.cpu_cores + t(' 核', 'C') : ''), value: cpu, note: t('负载', 'Load') + ' ' + loadText(node.load_avg) },
    { name: t('内存', 'RAM'), value: mem, note: capacity(node.ram_used, node.ram_total) },
    { name: t('硬盘', 'Disk'), value: disk, note: capacity(node.disk_used, node.disk_total) }
  ]
  if (usage) {
    const unlimited = t('不限', 'Unlimited')
    result.push({ name: t('流量', 'Traffic'), value: usage.ratio, reset: usage.reset, label: usage.limit ? percent(usage.ratio) : unlimited,
      note: volume(usage.used) + ' / ' + (usage.limit ? volume(usage.limit) : unlimited) })
  } else if (Number(node.swap_total) > 0) {
    result.push({ name: 'Swap', value: Number(node.swap_used) / node.swap_total * 100, note: capacity(node.swap_used, node.swap_total) })
  }
  return result
})
</script>

<template>
  <article class="nodeCard" :class="card.health" :data-id="row.id">
    <button class="openCard" @click="router.push(serverLink(row))">
      <span class="cardHead">
        <span class="cardName"><Flag :row="row" /><span :title="row.name">{{ row.name }}</span></span>
        <span class="cardStatus"><span class="tag"><i class="dot"></i>{{ uptime(row) }}</span></span>
      </span>
      <span class="cardMeta">
        <span><AssetIcon :src="osIcon(row)" fallback="Monitor" width="14" height="14" /><span>{{ card.system || '—' }}</span></span>
        <span :title="expiry">{{ expiry }}</span>
      </span>
      <span class="resources" :aria-hidden="!row.online">
        <span v-for="resource in resources" :key="resource.name" class="gauge" :class="{ hot: isMeterHot(resource.value) }">
          <span>{{ resource.name }} <span v-if="resource.reset" class="resetDays"><Icon name="RotateCcw" />{{ dayCount(resource.reset.days) }}</span></span>
          <strong>{{ resource.label || percent(resource.value) }}</strong>
          <i><b :style="{ width: meter(resource.value) }"></b></i><small>{{ resource.note }}</small>
        </span>
      </span>
      <span class="traffic" :aria-hidden="!row.online">
        <span><i class="rx"><Icon name="ArrowDown" /></i><span class="metric">{{ speed(card.rx, options.speed_unit) }}</span></span>
        <span><i class="tx"><Icon name="ArrowUp" /></i><span class="metric">{{ speed(card.tx, options.speed_unit) }}</span></span>
        <template v-if="card.usage">
          <span class="sum"><Icon name="ArrowDown" />{{ t('累计', 'Total') }} {{ volume(row.net_rx) }}</span>
          <span class="sum"><Icon name="ArrowUp" />{{ t('累计', 'Total') }} {{ volume(row.net_tx) }}</span>
        </template>
      </span>
      <span v-if="!row.online" class="offlineVeil"><span>
        <strong><i class="dot"></i>{{ t('离线', 'Offline') }}</strong>
        <small>{{ row.last_updated ? t('最后上报', 'Last seen') + ' ' + localTime(row.last_updated) : t('暂无上报', 'No reports') }}</small>
      </span></span>
    </button>
    <button v-if="options.show_globe && coordinates(card.code)" class="locateCard" :aria-label="t('定位节点', 'Locate server')" @click="$emit('locate', card)"><Icon name="LocateFixed" /></button>
    <div v-if="showHomePing && card.lines.length" class="probeGrid" role="group" :data-layout="probeLayout(options.ping_layout, card.lines.length)"
         :data-style="options.ping_style" :inert="!row.online">
      <ProbeChart v-if="options.ping_style === 'chart'" :lines="card.lines" :hours="row.sys.latency_window?.hours"
                  @select="router.push(serverLink(row, $event))" />
      <template v-else>
        <ProbeStrip v-for="line in card.lines" :key="line.id" :line="line" @select="router.push(serverLink(row, line.id))" />
      </template>
    </div>
    <div v-else-if="showHomePing && empty !== 'compact'" class="emptyProbes">
      <span v-if="empty === 'info'">{{ [row.cpu_info, row.kernel_version].filter(Boolean).join(' · ') || row.server_group }}</span>
      <span v-else>{{ t('暂无延迟采样', 'No latency samples') }}</span>
    </div>
  </article>
</template>
