<script setup>
import { computed } from 'vue'
import { useTheme } from '../composables/useTheme.js'
import { useMonitor } from '../composables/useMonitor.js'
import { liveProbes } from '../composables/useServerCardData.js'
import { t } from '../utils/language.js'
import { probeLayout } from '../utils/preferences.js'
import { billing, cycleLabel, money, traffic } from '../utils/usage.js'
import { capacity, dayCount, delayLabel, delayTone, expireDays, expireText, loadText, localTime, lossLabel, megabytes, osIcon, percent, speed, uptime, volume } from '../utils/format.js'
import Flag from './Flag.vue'
import AssetIcon from './AssetIcon.vue'

const props = defineProps({ row: { type: Object, required: true } })
defineEmits(['probe'])
const { options } = useTheme()
const { dayTime } = useMonitor()
const join = (...fields) => fields.filter(value => value !== '' && value != null).join(' · ')
const probes = computed(() => liveProbes(props.row))
const usage = computed(() => traffic(props.row, dayTime.value))
const days = computed(() => expireDays(props.row, dayTime.value))
const bill = computed(() => options.show_price ? billing(props.row, dayTime.value) : null)
const addresses = computed(() => [props.row.ip_v4 === '1' ? 'IPv4' : '', props.row.ip_v6 === '1' ? 'IPv6' : ''].filter(Boolean))
const tags = computed(() => {
  const row = props.row
  const agent = row.agent_version ? 'Agent ' + row.agent_version : ''
  return [...new Set([agent, row.server_group, ...addresses.value, ...String(row.tags || '').split(',').map(value => value.trim())].filter(Boolean))]
})
const calculation = computed(() => ({
  dl: t('下行', 'Download'), ul: t('上行', 'Upload'), max: t('单向最大', 'Larger direction')
})[props.row.traffic_calc_type] || t('双向', 'Both directions'))
const machine = computed(() => {
  const row = props.row
  const disk = row.disk
  const facts = [
    [t('系统', 'System'), join(row.os, row.kernel_version)],
    ['CPU', [row.cpu_info, row.cpu_cores].filter(Boolean).join(' × ')],
    [t('内存 / 硬盘', 'RAM / Disk'), megabytes(row.ram_total) + ' / ' + megabytes(row.disk_total)],
    [t('架构', 'Architecture'), join(row.arch, row.processes != null ? row.processes + t(' 进程', ' processes') : '')],
    [t('负载', 'Load'), loadText(row.load_avg)],
    [t('Swap / 连接', 'Swap / Connections'), join(Number(row.swap_total) ? capacity(row.swap_used, row.swap_total) : '',
      row.tcp_conn != null ? 'TCP ' + row.tcp_conn : '', row.udp_conn != null ? 'UDP ' + row.udp_conn : '')]
  ]
  if (disk) facts.push([t('磁盘 I/O', 'Disk I/O'), join(
    disk.read_bps != null ? t('读 ', 'Read ') + speed(disk.read_bps, 'bytes') : '',
    disk.write_bps != null ? t('写 ', 'Write ') + speed(disk.write_bps, 'bytes') : '',
    disk.util != null ? 'Util ' + percent(disk.util) : '',
    disk.await_ms > 0 ? t('等待', 'Wait') + ' ' + disk.await_ms + '\u00a0ms' : ''
  )])
  for (const gpu of row.gpu_info || []) facts.push(['GPU ' + gpu.id, join(gpu.name, percent(gpu.info))])
  facts.push([t('网络可达', 'Reachability'), row.online ? addresses.value.join(' · ') : t('离线', 'Offline')])
  if (row.last_updated) facts.push([t('最后上报', 'Last seen'), localTime(row.last_updated)])
  return facts
})
</script>

<template>
  <div id="nodeIdentity">
    <div class="identityTop">
      <h1 id="detailName" tabindex="-1"><Flag :row="row" />{{ row.name }}</h1>
      <div class="nodeLabels" :class="row.online ? 'ok' : 'down'">
        <span class="tag"><i class="dot"></i>{{ uptime(row) }}</span><span v-for="tag in tags" :key="tag">{{ tag }}</span>
      </div>
    </div>
    <div class="nodeSubtitle"><AssetIcon :src="osIcon(row)" fallback="Monitor" width="15" height="15" />{{ join(row.os, row.arch) }}</div>
  </div>
  <div id="nodeFacts" class="detailPanel" :data-layout="probeLayout(options.ping_layout, probes.length)">
    <section class="machineInfo">
      <h3><Icon name="Server" />{{ t('机器', 'Machine') }}</h3>
      <dl><div v-for="[name, value] in machine" :key="name" class="fact"><dt>{{ name }}</dt><dd>{{ value || '—' }}</dd></div></dl>
    </section>
    <div class="infoRight">
      <section class="networkInfo">
        <h3><Icon name="ArrowDownUp" />{{ t('流量', 'Traffic') }}</h3>
        <dl>
          <template v-if="usage">
            <div class="fact"><dt>{{ t('本期流量', 'Period traffic') }}</dt>
              <dd>{{ volume(usage.used) }} / {{ usage.limit ? volume(usage.limit) : t('不限', 'Unlimited') }} · {{ calculation }}</dd>
            </div>
            <div v-if="usage.reset" class="fact"><dt>{{ t('流量重置', 'Reset') }}</dt>
              <dd>{{ usage.reset.date }} · {{ dayCount(usage.reset.days) }}{{ t('后重置', ' until reset') }}</dd>
            </div>
          </template>
          <div class="fact"><dt>{{ t('实时速率', 'Live speed') }}</dt>
            <dd><span><i class="rx"><Icon name="ArrowDown" /></i>{{ speed(row.net_in_speed, options.speed_unit) }}</span>
              <i class="separator">·</i><span><i class="tx"><Icon name="ArrowUp" /></i>{{ speed(row.net_out_speed, options.speed_unit) }}</span></dd>
          </div>
          <div v-if="usage" class="fact"><dt>{{ t('累计流量', 'All traffic') }}</dt>
            <dd><span><i class="rx"><Icon name="ArrowDown" /></i>{{ volume(row.net_rx) }}</span>
              <i class="separator">·</i><span><i class="tx"><Icon name="ArrowUp" /></i>{{ volume(row.net_tx) }}</span></dd>
          </div>
          <div v-if="probes.length && options.show_ping" class="fact instant">
            <dt>{{ t('延迟', 'Latency') }}</dt><dd>
              <button v-for="probe in probes" :key="probe.id" :data-line="probe.id" @click="$emit('probe', probe.id)">
                <span>{{ probe.name }}</span>
                <em v-if="probe.ping !== false" :class="delayTone(probe.ping)">{{ delayLabel(probe.ping) }}</em>
                <small v-if="probe.loss !== false">{{ lossLabel(probe.loss) }}</small>
              </button>
            </dd>
          </div>
        </dl>
      </section>
      <section v-if="bill || row.sys.show_expire !== false" class="billingInfo">
        <h3><Icon name="Wallet" />{{ bill ? t('费用', 'Billing') : t('到期', 'Expiry') }}</h3>
        <dl>
          <div v-if="bill" class="fact"><dt>{{ t('续费', 'Renewal') }}</dt>
            <dd>{{ bill.free ? t('免费', 'Free') : money(bill.price, bill.currency) + ' / ' + cycleLabel(row.billing_cycle || 'month') }}{{ row.auto_renewal === '1' ? ' · ' + t('自动续费', 'Auto-renew') : '' }}</dd>
          </div>
          <div v-if="row.sys.show_expire !== false" class="fact">
            <dt>{{ t('有效期', 'Validity') }}</dt><dd><span :class="{ nearExpiry: days != null && days <= 7 }">{{ join(days != null ? row.expire_date : '', expireText(days)) }}</span></dd>
          </div>
          <div v-if="bill && !bill.free && bill.value != null" class="fact"><dt>{{ t('剩余价值', 'Remaining value') }}</dt><dd>{{ money(bill.value, bill.currency) }}</dd></div>
        </dl>
      </section>
    </div>
  </div>
</template>
