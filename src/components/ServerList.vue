<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { serverLink } from '../router/index.js'
import { useTheme } from '../composables/useTheme.js'
import { sortNames } from '../utils/filters.js'
import { delayLabel, delayTone, expireText, isMeterHot, loadText, lossLabel, megabytes, meter, percent, speed, uptime, volume } from '../utils/format.js'
import { t } from '../utils/language.js'
import Flag from './Flag.vue'

defineProps({
  cards: /** @type {import('../composables/useServerCardData.js').ServerCardsProp} */ (Array),
  order: Object
})
defineEmits(['sort'])
const router = useRouter()
const { options, showHomePing } = useTheme()
const names = computed(sortNames)
const keys = ['city', 'health', 'cpu', 'mem', 'disk', 'speed', 'ping', 'traffic', 'expiry']
const columns = { cpu: 'rowCPU', mem: 'rowMemory', disk: 'rowDisk' }
function note(row, key) {
  if (key === 'cpu') return loadText(row.load_avg)
  return megabytes(key === 'mem' ? row.ram_total : row.disk_total)
}
function readings(lines) {
  return lines.map(line => [line.name, line.ping !== false ? delayLabel(line.ping) : '', line.loss !== false ? lossLabel(line.loss) : ''].filter(Boolean).join('  ')).join('\n')
}
</script>

<template>
  <div id="tablePanel" class="gridbox" :class="{ withoutPing: !showHomePing }">
    <table :aria-label="t('节点列表', 'Server list')">
      <thead><tr>
        <th v-for="key in keys" :key="key" :data-key="key" :aria-sort="order.key === key ? (order.direction > 0 ? 'ascending' : 'descending') : null">
          <button @click="$emit('sort', key)">{{ names[key] }}<Icon :name="order.direction > 0 ? 'ArrowUp' : 'ArrowDown'" /></button>
        </th>
      </tr></thead>
      <tbody id="rows">
        <tr v-for="card in cards" :key="card.key" :data-id="card.row.id" :data-health-state="card.health" @click="router.push(serverLink(card.row))">
          <td class="nodeIdentity">
            <button class="rowname"><Flag :row="card.row" /><span>{{ card.city }}</span></button>
            <small>{{ [card.row.os, card.row.arch].filter(Boolean).join(' · ') }}</small>
          </td>
          <td class="rowStatus" :class="card.health"><span class="tag"><i class="dot"></i>{{ uptime(card.row) }}</span></td>
          <td v-for="(cls, key) in columns" :key="key" :class="cls" :data-label="names[key]">
            <div class="rowMeter" :class="{ hot: isMeterHot(card[key]) }">
              <strong>{{ percent(card[key]) }}</strong><i><b :style="{ width: meter(card[key]) }"></b></i><small>{{ note(card.row, key) }}</small>
            </div>
          </td>
          <td class="rowSpeed" :data-label="names.speed">
            <div class="netRates"><span><i class="rx"><Icon name="ArrowDown" /></i>{{ speed(card.rx, options.speed_unit) }}</span>
              <span><i class="tx"><Icon name="ArrowUp" /></i>{{ speed(card.tx, options.speed_unit) }}</span></div>
          </td>
          <td class="rowLatency" :data-label="names.ping">
            <button v-if="card.lines.length && showHomePing" class="pingCell" :data-tip="readings(card.lines)" @click.stop="router.push(serverLink(card.row, card.lines[0].id))">
              <span class="readings">
                <template v-for="(line, index) in card.lines.slice(0, 4)" :key="line.id">
                  <i v-if="index">·</i><span :class="delayTone(line.ping)">{{ line.ping === false ? lossLabel(line.loss) : delayLabel(line.ping).replace(' ms', '') }}</span>
                </template>
                <small v-if="card.lines.some(line => typeof line.ping === 'number')">ms</small><span v-if="card.lines.length > 4" class="extraProbes">+{{ card.lines.length - 4 }}</span>
              </span>
              <span class="lineNames">{{ card.lines.slice(0, 4).map(line => line.name).join(' · ') }}</span>
            </button>
            <span v-else class="missing">—</span>
          </td>
          <td class="rowTraffic" :data-label="names.traffic">
            <div v-if="card.usage?.limit" class="rowMeter" :class="{ hot: isMeterHot(card.usage.ratio) }">
              <strong>{{ percent(card.usage.ratio) }}</strong><i><b :style="{ width: meter(card.usage.ratio) }"></b></i><small>{{ volume(card.usage.used) }} / {{ volume(card.usage.limit) }}</small>
            </div>
            <span v-else-if="card.usage" class="unlimited">{{ volume(card.usage.used) }} · {{ t('不限', 'Unlimited') }}</span>
            <span v-else>—</span>
          </td>
          <td class="rowExpiry" :class="{ nearExpiry: card.expiry != null && card.expiry <= 7 }">{{ card.row.sys.show_expire === false ? '—' : expireText(card.expiry) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
