<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useTheme } from '../composables/useTheme.js'
import { useMonitor } from '../composables/useMonitor.js'
import { useExchangeRates } from '../composables/useExchangeRates'
import { serverLink } from '../router/index.js'
import { t } from '../utils/language.js'
import { expireText, percent, speed, volume } from '../utils/format.js'
import { sumField, sumMoney } from '../utils/usage.js'
import { moneySummary, needsConversion } from '../utils/exchange'
import Flag from './Flag.vue'
import VisitorCard from './VisitorCard.vue'

const props = defineProps({ cards: { type: Array, required: true }, status: String })
defineEmits(['quick'])
const router = useRouter()
const { options } = useTheme()
const { stats, sources, today } = useMonitor()
const peak = computed(() => {
  const key = options.hero_peak === 'net' ? 'speed' : options.hero_peak
  const card = props.cards.filter(row => row.row.online && row[key] != null)
    .reduce((max, row) => !max || row[key] > max[key] ? row : max, null)
  if (!card) return null
  const name = { cpu: t('CPU 最高', 'Top CPU'), mem: t('内存最高', 'Top RAM'), speed: t('带宽最高', 'Top speed') }[key]
  return { name, card, value: key === 'speed' ? speed(card[key], options.speed_unit) : percent(card[key]) }
})
const traffic = computed(() => {
  const rows = props.cards.filter(card => card.usage).map(card => card.row)
  const rx = sumField(rows, 'net_rx_monthly')
  const tx = sumField(rows, 'net_tx_monthly')
  const allRx = sumField(rows, 'net_rx')
  const allTx = sumField(rows, 'net_tx')
  const month = options.show_month && (rx != null || tx != null)
  const total = options.show_total && (allRx != null || allTx != null)
  const label = rows.every(row => Number(row.reset_day ?? 1) === 1) ? t('本月流量', 'This month') : t('本期流量', 'Period traffic')
  const sum = month ? [rx, tx] : [allRx, allTx]
  return {
    month, total, label: month ? label : t('累计流量', 'All traffic'),
    sum: sum.includes(null) ? '' : volume(sum[0] + sum[1]),
    current: [volume(rx), volume(tx)], lifetime: [volume(allRx), volume(allTx)]
  }
})
const charges = computed(() => {
  if (!options.show_summary || !options.show_price) return []
  const items = []
  if (options.show_spend) items.push({ id: 'spendStat', icon: 'Wallet', title: t('月均支出', 'Monthly cost'), key: 'monthly' })
  if (options.show_value) items.push({ id: 'valueStat', icon: 'Coins', title: t('剩余价值', 'Remaining value'), key: 'value' })
  return items.map(item => ({ ...item, amounts: sumMoney(props.cards, item.key) }))
    .filter(item => item.amounts.size)
})
const needsRates = computed(() => !!(sources[0].config || sources[0].error) &&
  charges.value.some(item => needsConversion(item.amounts)))
const { rates, loading, stale } = useExchangeRates(needsRates, today)
const rateStatus = computed(() => loading.value ? t('换算中…', 'Converting…') : t('汇率不可用', 'Rates unavailable'))
const billingStats = computed(() => charges.value.map(item => ({
  ...item, ...moneySummary(item.amounts, options.primary_currency, rates.value)
})))
const expiry = computed(() => options.show_expiry && props.cards.filter(row => row.expiry != null && row.expiry >= 0 && row.expiry <= 36500)
  .reduce((first, row) => first && first.expiry <= row.expiry ? first : row, null))
const statusVisible = computed(() => options.show_count || (options.show_peak && peak.value))
// 首页沿用主站偏好，副站先返回时不能按默认开关发起访客查询。
const visitorVisible = computed(() => options.show_visitor && !!sources[0].rows)
const visible = computed(() => options.show_summary && sources.some(site => site.rows) &&
  (visitorVisible.value || statusVisible.value || traffic.value.month || traffic.value.total || charges.value.length || expiry.value))
</script>

<template>
  <div id="overviewMain" class="summary" :hidden="!visible">
    <div id="overviewStats">
      <VisitorCard v-if="visible && visitorVisible" />
      <div v-if="statusVisible" id="statusStats" class="statBlock">
        <div v-if="options.show_count" id="onlineStat" class="states">
          <h1><button class="ok" data-health="ok" :aria-pressed="status === 'ok'" @click="$emit('quick', 'ok')">
            <i class="dot"></i><strong id="online">{{ stats.online }}</strong><span class="slash">/</span><span id="total">{{ stats.total }}</span>{{ t('台在线', 'online') }}
          </button></h1>
          <button v-if="stats.offline || status === 'down'" data-health="down" class="down" :aria-pressed="status === 'down'" @click="$emit('quick', 'down')">
            <i class="dot"></i>{{ t('离线', 'Offline') }} <strong>{{ stats.offline }}</strong>
          </button>
        </div>
        <button v-if="peak && options.show_peak" id="peakNode" class="summaryLink" :data-metric="options.hero_peak" @click="router.push(serverLink(peak.card.row))">
          <span class="statTitle"><Icon name="Gauge" />{{ peak.name }}</span>
          <span class="summaryNode"><Flag :row="peak.card.row" /><span>{{ peak.card.city }}</span></span>
          <strong id="peakValue">{{ peak.value }}</strong><Icon name="ChevronRight" />
        </button>
      </div>
      <div v-if="traffic.month || traffic.total" id="trafficStat" class="statBlock statItem">
        <div class="statTitle"><Icon name="ArrowDownUp" />{{ traffic.label }}<span v-if="traffic.sum" id="trafficSum">{{ t('合计', 'Total') }} {{ traffic.sum }}</span></div>
        <div v-if="traffic.month" id="monthAmounts" class="statVolumes">
          <span v-for="(amount, i) in traffic.current" :key="i"><i :class="i ? 'tx' : 'rx'"><Icon :name="i ? 'ArrowUp' : 'ArrowDown'" /></i>
            <b>{{ amount.split(' ')[0] }} <small>{{ amount.split(' ')[1] }}</small></b>
          </span>
        </div>
        <div v-if="traffic.total" id="lifetimeAmounts" class="statVolumes">
          <span v-for="(amount, i) in traffic.lifetime" :key="i"><i :class="i ? 'tx' : 'rx'"><Icon :name="i ? 'ArrowUp' : 'ArrowDown'" /></i>
            <span>{{ t('累计', 'Total') }}</span><b>{{ amount }}</b>
          </span>
        </div>
      </div>
      <div v-if="billingStats.length" id="billingStats" class="statBlock">
        <div v-for="item in billingStats" :id="item.id" :key="item.id" class="statItem"
             :data-tip="item.hint" :tabindex="item.hint ? 0 : undefined">
          <div class="statTitle"><Icon :name="item.icon" />{{ item.title }}</div>
          <div v-if="item.first" class="statValue">{{ item.first }}</div>
          <div v-else class="rateStatus">{{ rateStatus }}</div>
          <div v-if="item.first || item.second" class="statNote">
            {{ item.second || rateStatus }}
            <span v-if="item.hint && stale"> · {{ t('缓存汇率', 'Cached rates') }}</span>
          </div>
        </div>
      </div>
      <div v-if="expiry" id="expiryStat" class="statBlock statItem">
        <button id="expiryNode" class="summaryLink" @click="router.push(serverLink(expiry.row))">
          <span class="statTitle"><Icon name="CalendarClock" />{{ t('最近到期', 'Next expiry') }}</span>
          <span class="summaryNode"><Flag :row="expiry.row" /><span>{{ expiry.city }}</span></span>
          <span class="statNote" :class="{ soon: expiry.expiry <= 7 }">{{ expireText(expiry.expiry) }}</span><Icon name="ChevronRight" />
        </button>
      </div>
    </div>
  </div>
</template>
