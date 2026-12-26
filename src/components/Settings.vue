<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useTheme } from '../composables/useTheme.js'
import { useMonitor } from '../composables/useMonitor.js'
import { unfoldSettings } from '../utils/motion'
import { t } from '../utils/language.js'
import OptionRow from './OptionRow.vue'
import ProbePicker from './ProbePicker.vue'

const { options, saved, flush, reset } = useTheme()
const { source } = useMonitor()
const dialog = ref()
const opened = ref(false)
const summary = computed(() => ({
  show_count: t('在线节点', 'Online'), show_peak: t('最高占用', 'Peak usage'),
  show_month: t('本月流量', 'Period traffic'), show_total: t('累计流量', 'All traffic'),
  show_spend: t('月均支出', 'Monthly cost'), show_value: t('剩余价值', 'Remaining value'),
  show_expiry: t('最近到期', 'Next expiry')
}))

function position() {
  if (!dialog.value?.open) return
  const gear = document.getElementById('prefs').getBoundingClientRect()
  const top = Math.max(8, Math.min(gear.bottom + window.scrollY + 8, innerHeight - 240))
  const right = Math.max(10, Math.min(innerWidth - gear.right, innerWidth - dialog.value.offsetWidth - 10))
  dialog.value.style.setProperty('--panelTop', top + 'px')
  dialog.value.style.setProperty('--panelRight', right + 'px')
}

function close() {
  if (!opened.value) return
  dialog.value.close()
  opened.value = false
  flush()
}
async function toggle() {
  if (opened.value) return close()
  opened.value = true
  await nextTick()
  dialog.value.show()
  position()
  unfoldSettings(dialog.value)
}
function away(event) {
  if (!opened.value || event.target.closest('#panel,#prefs')) return
  close()
}
function escape(event) {
  if (event.key === 'Escape' && opened.value) close()
}
onMounted(() => {
  document.addEventListener('click', away, true)
  document.addEventListener('keydown', escape)
  window.addEventListener('resize', position)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', away, true)
  document.removeEventListener('keydown', escape)
  window.removeEventListener('resize', position)
})
defineExpose({ toggle, close })
</script>

<template>
  <dialog id="panel" ref="dialog" aria-labelledby="prefTitle">
    <template v-if="opened">
      <button class="close iconbutton" :aria-label="t('关闭', 'Close')" @click="close"><Icon name="X" /></button>
      <div id="inside">
        <div id="settingsRoot">
          <div class="prefTop">
            <h2 id="prefTitle">{{ t('显示设置', 'Preferences') }}</h2>
            <button id="resetPrefs" @click="reset">{{ t('重置', 'Reset') }}</button>
          </div>
          <div class="prefScroll">
            <section>
              <OptionRow field="theme" :label="t('颜色模式', 'Theme')" :items="{ auto: t('跟随站点', 'Site'), dark: t('深色', 'Dark'), light: t('浅色', 'Light') }" />
              <OptionRow field="show_summary" :label="t('显示页首总览', 'Overview')" />
              <OptionRow field="show_globe" :label="t('显示地球与地图', 'Globe and map')" />
              <OptionRow field="show_groups" :label="t('显示节点分组', 'Server groups')" />
              <OptionRow field="show_toolbar" :label="t('显示搜索与排序', 'Search and sort')" />
              <OptionRow field="show_price" :label="t('显示节点价格与剩余', 'Pricing and remaining value')" />
              <OptionRow field="show_visitor" :label="t('显示访客卡片', 'Show visitor card')" />
              <details v-if="options.show_summary" id="statsOptions">
                <summary>{{ t('总览项目', 'Overview items') }}<span id="statsCount">{{ Object.keys(summary).filter(key => options[key]).length }} / {{ Object.keys(summary).length }}</span></summary>
                <div><OptionRow v-for="(label, key) in summary" :key="key" :field="key" :label="label" /></div>
              </details>
              <OptionRow v-if="options.show_summary && options.show_peak" field="hero_peak" :label="t('总览最高', 'Peak metric')" :items="{ cpu: 'CPU', mem: t('内存', 'RAM'), net: t('带宽', 'Traffic') }" />
              <OptionRow v-if="options.show_price" field="primary_currency" :label="t('优先货币', 'Currency')" :items="{ CNY: 'CNY', USD: 'USD' }" />
              <OptionRow field="speed_unit" :label="t('网速单位', 'Speed')" :items="{ Mbps: 'Mbps', bytes: 'MB/s' }" />
            </section>
            <section>
              <h3>{{ t('三网延迟', 'Latency') }}</h3>
              <OptionRow field="show_ping" :label="t('显示三网延迟', 'Show latency')" />
              <template v-if="options.show_ping">
                <OptionRow field="ping_style" :label="t('延迟样式', 'Style')" :items="{ blocks: t('色块', 'Bars'), chart: t('曲线', 'Line'), compact: t('数值', 'Values') }" />
                <OptionRow field="ping_layout" :label="t('延迟排列', 'Columns')" :items="{ auto: t('自动', 'Auto'), rows: t('单列', 'One'), grid: t('双列', 'Two') }" />
                <ProbePicker />
                <OptionRow field="empty_ping_mode" :label="t('无三网卡片', 'No data')" :items="{ auto: t('自动', 'Auto'), compact: t('紧凑', 'Slim'), info: t('补位', 'Info'), placeholder: t('占位', 'Blank') }" />
              </template>
            </section>
            <section v-if="options.show_globe">
              <h3>{{ t('节点分布', 'Location') }}</h3>
              <OptionRow field="projection" :label="t('视图', 'View')" :items="{ globe: t('地球', 'Globe'), map: t('地图', 'Map') }" />
              <OptionRow field="labels" :label="t('节点标签', 'Labels')" :items="{ auto: t('自动避让', 'Auto'), all: t('常显', 'Always'), off: t('悬停', 'Hover') }" />
              <OptionRow field="auto_rotate" :label="t('地球自动旋转', 'Auto-rotate globe')" />
            </section>
            <p v-if="saved === 'failed'" class="saveError" role="alert">{{ t('偏好保存失败', 'Preferences could not be saved') }}</p>
            <p v-else-if="source.http.loggedIn()" class="saveStatus" role="status">{{ saved === 'pending' ? t('正在同步', 'Saving') : t('更改将同步至本站', 'Changes sync to this site') }}</p>
          </div>
        </div>
      </div>
    </template>
  </dialog>
</template>
