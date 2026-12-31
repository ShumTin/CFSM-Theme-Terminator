<script setup>
import { computed, onMounted, ref } from 'vue'
import { useTheme } from '../composables/useTheme.js'
import { useMonitor } from '../composables/useMonitor.js'
import { unfoldSettings } from '../utils/motion'
import { t } from '../utils/language.js'
import OptionRow from './OptionRow.vue'
import ProbePicker from './ProbePicker.vue'

const emit = defineEmits(['close'])
const { isAdmin, options, draft, save, reset, previewOption, locations } = useTheme()
const { canEdit, choices } = locations
const { detail } = useMonitor()
const root = ref()
const message = computed(() => ({
  dirty: t('尚未保存', 'Unsaved changes'),
  server: t('已保存在后端', 'Saved on the server'),
  local: t('已保存在本地', 'Saved locally'),
  error: t('保存失败，请重试', 'Save failed. Try again.')
})[draft.value.status])
const summary = computed(() => ({
  show_count: t('在线节点', 'Online'), show_peak: t('最高占用', 'Peak usage'),
  show_month: t('本月流量', 'Period traffic'), show_total: t('累计流量', 'All traffic'),
  show_spend: t('月均支出', 'Monthly cost'), show_value: t('剩余价值', 'Remaining value'),
  show_expiry: t('最近到期', 'Next expiry')
}))

/** @param {Event} event */
function editSlogan(event) {
  const input = event.currentTarget
  if (input instanceof HTMLInputElement) previewOption('slogan', input.value)
}
function editLocations() {
  emit('close')
  document.getElementById('prefs')?.focus({ preventScroll: true })
  locations.open(locations.publicNode(detail.value) ? detail.value : choices.value[0])
}
onMounted(() => unfoldSettings(root.value))
</script>

<template>
  <div id="settingsRoot" ref="root">
    <div class="prefTop">
      <h2 id="panelTitle">{{ t('显示设置', 'Preferences') }}</h2>
      <button id="resetPrefs" @click="reset">{{ t('重置', 'Reset') }}</button>
    </div>
    <div class="prefScroll">
      <section>
        <OptionRow field="theme" :label="t('颜色模式', 'Theme')" :items="{ auto: t('跟随站点', 'Site'), dark: t('深色', 'Dark'), light: t('浅色', 'Light') }" />
        <OptionRow field="font_style" :label="t('字体风格', 'Font style')" :items="{ theme: t('主题字体', 'Theme font'), system: t('系统字体', 'System font') }" />
        <div v-if="isAdmin" class="prefSlogan">
          <label for="sloganInput">{{ t('顶部标语', 'Slogan') }}</label>
          <div class="sloganField">
            <input id="sloganInput" type="text" maxlength="120" autocomplete="off"
                   :value="options.slogan" :placeholder="t('留空则隐藏顶部标语', 'Leave blank to hide')" @input="editSlogan">
            <button v-if="options.slogan" type="button" class="clearSlogan"
                    :aria-label="t('清空标语', 'Clear slogan')" @click="previewOption('slogan', '')">
              <Icon name="X" />
            </button>
          </div>
        </div>
        <OptionRow field="show_summary" :label="t('显示页首总览', 'Overview')" />
        <OptionRow field="show_globe" :label="t('显示地球与地图', 'Globe and map')" />
        <button v-if="canEdit && choices.length" id="manageLocations" aria-haspopup="dialog" @click="editLocations">
          <Icon name="MapPin" />{{ t('管理节点位置', 'Manage server locations') }}<Icon name="ChevronRight" />
        </button>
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
        </template>
      </section>
      <section v-if="options.show_globe">
        <h3>{{ t('节点分布', 'Location') }}</h3>
        <OptionRow field="projection" :label="t('视图', 'View')" :items="{ globe: t('地球', 'Globe'), map: t('地图', 'Map') }" />
        <OptionRow field="labels" :label="t('节点标签', 'Labels')" :items="{ auto: t('自动避让', 'Auto'), all: t('常显', 'Always'), off: t('悬停', 'Hover') }" />
        <OptionRow field="auto_rotate" :label="t('地球自动旋转', 'Auto-rotate globe')" />
      </section>
    </div>
    <div class="prefFoot" :data-status="draft.status">
      <span role="status"><Icon v-if="draft.status === 'server' || draft.status === 'local'" name="Check" />{{ message }}</span>
      <button id="savePrefs" :disabled="!draft.patch || draft.status === 'saving'" @click="save">
        {{ draft.status === 'saving' ? t('正在保存', 'Saving') : draft.status === 'error' ? t('重试', 'Retry') : t('保存', 'Save') }}
      </button>
    </div>
  </div>
</template>
