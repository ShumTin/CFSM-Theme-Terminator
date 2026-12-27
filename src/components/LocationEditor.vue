<script setup>
import { computed, h, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMonitor } from '../composables/useMonitor.js'
import { useTheme } from '../composables/useTheme.js'
import { rowLocation } from '../composables/useLocations.js'
import { regionName } from '../utils/format.js'
import { language, t } from '../utils/language.js'
import { InvalidLocations, manualPoint, savePoint, searchCities } from '../utils/locations'
import { compareRegionPriority, regionLabel } from '../utils/regionOptions'
import { regions, coordinates } from '../utils/regions.js'
import { mapFrame } from '../utils/worldMap'
import day from '../assets/map-day.webp'
import night from '../assets/map-night.webp'

const { color, locations } = useTheme()
const { editing, canEdit, choices, overrideFor } = locations
const { sources, loadPrimaryRows } = useMonitor()
const dialog = ref()
const results = ref()
const validationMessage = ref()
const key = ref(editing.value)
const changes = ref(new Map())
const row = computed(() => choices.value.find(item => item.key === key.value))
const original = computed(() => row.value && overrideFor(row.value))
const override = computed(() => changes.value.has(key.value) ? changes.value.get(key.value) : original.value)
const position = computed(() => row.value && rowLocation(row.value, override.value))
const code = ref('')
const query = ref('')
const latitude = ref('')
const longitude = ref('')
const typing = ref(false)
const saving = ref(false)
const saved = ref(false)
const error = ref('')
const listError = ref(false)
const regionPlaceholder = computed(() => t('请选择地区', 'Select a region'))
const countries = computed(() => {
  const collator = new Intl.Collator(language.value)
  return Object.keys(regions).map(code => {
    const name = regionLabel(code)
    return { code, name: name === code ? regionName(code) : name }
  }).sort((a, b) => compareRegionPriority(a.code, b.code) || collator.compare(a.name, b.name))
    .map(item => ({ value: item.code, label: item.code + ' · ' + item.name }))
})
const nodes = computed(() => {
  const names = new Set()
  const repeated = new Set()
  for (const item of choices.value) {
    if (names.has(item.name)) repeated.add(item.name)
    names.add(item.name)
  }
  return choices.value.map(item => {
    const suffix = repeated.has(item.name) ? ' · ' + (sources.length > 1 ? item.key : item.id) : ''
    const marker = changes.value.has(item.key) ? '• ' : ''
    return { value: item.key, label: marker + item.name + suffix }
  })
})
const cities = computed(() => searchCities(code.value, query.value))
const entered = computed(() => manualPoint(code.value, latitude.value, longitude.value))
const invalid = computed(() => typing.value && !entered.value)
const pending = computed(() => changes.value.size + Number(typing.value && !changes.value.has(key.value)))
const regionPreview = computed(() => !typing.value && code.value && code.value !== position.value?.code)
const canSave = computed(() => canEdit.value && pending.value > 0 && !invalid.value && !regionPreview.value && !saving.value)
const preview = computed(() => {
  if (typing.value) return entered.value
  if (regionPreview.value) return coordinates(code.value)
  return position.value
})
const mode = computed(() => {
  if (preview.value?.isRegionCenter) return t('地区中心', 'Region center')
  return typing.value || override.value ? t('手动指定', 'Manual') : t('自动识别', 'Automatic')
})
const frame = computed(() => {
  const point = preview.value
  return mapFrame(600, 176, 600, point ? { ...point, points: [point], progress: 1 } : undefined)
})

// 浏览器只在选项切换时复制内容，直接复用列表标签才能同步待保存标记。
function SelectValue({ options, value, placeholder }) {
  if (!('HTMLSelectedContentElement' in window)) return
  const label = options.find(item => item.value === value)?.label ?? placeholder
  return h('button', { type: 'button' }, label)
}
function cityName(point) {
  return language.value.startsWith('zh') && point.zh || point.city
}
function currentCity(city) {
  const point = preview.value
  return city.code === point?.code && city.lat === point.lat && city.lon === point.lon
}
function showPosition() {
  saved.value = false
  const point = position.value
  code.value = regions[point?.code] ? point.code : ''
  latitude.value = String(point?.lat ?? '')
  longitude.value = String(point?.lon ?? '')
  typing.value = false
  error.value = ''
}
function stage(point) {
  changes.value.set(key.value, savePoint(point))
  showPosition()
}
function chooseFirst(event) {
  if (event.isComposing) return
  event.preventDefault()
  if (cities.value.length) stage(cities.value[0])
}
function useCoordinates() {
  if (typing.value && entered.value) stage(entered.value)
}
function selectNode(event) {
  if (invalid.value) {
    event.target.value = key.value
    validationMessage.value?.scrollIntoView({ block: 'nearest' })
    return
  }
  // 切换节点时保留已输入的有效经纬度，整批位置只在点击保存时提交。
  useCoordinates()
  key.value = event.target.value
  query.value = ''
  showPosition()
}
function changeRegion() {
  saved.value = false
  query.value = ''
  error.value = ''
  if (code.value === position.value?.code) return showPosition()
  latitude.value = longitude.value = ''
  typing.value = false
}
function restore() {
  if (original.value == null) changes.value.delete(key.value)
  else changes.value.set(key.value, null)
  query.value = ''
  showPosition()
}
function dismiss() {
  if (!saving.value) locations.close()
}
function fitKeyboard() {
  const viewport = window.visualViewport
  if (!viewport) return
  const box = dialog.value
  box.style.top = viewport.offsetTop + 'px'
  box.style.bottom = Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + 'px'
  box.style.setProperty('--availableHeight', viewport.height + 'px')
  if (box.contains(document.activeElement) && document.activeElement.matches('input')) {
    document.activeElement.scrollIntoView({ block: 'nearest' })
  }
}
async function save() {
  if (!canSave.value) return
  useCoordinates()
  error.value = ''
  saving.value = true
  try {
    await locations.save(changes.value)
    changes.value.clear()
    showPosition()
    saved.value = true
  } catch (cause) {
    error.value = cause instanceof InvalidLocations
      ? t('原有位置配置无效，未覆盖原数据', 'Invalid location settings. Original data was preserved.')
      : t('位置保存失败，请重试', 'Could not save locations. Try again.')
  } finally {
    saving.value = false
  }
}

watch([code, query, key], () => {
  if (results.value) results.value.scrollTop = 0
}, { flush: 'post' })
watch(error, message => {
  if (message) validationMessage.value?.scrollIntoView({ block: 'nearest' })
}, { flush: 'post' })
watch([canEdit, row], () => {
  if (!canEdit.value || !row.value) locations.close()
})
onMounted(() => {
  showPosition()
  dialog.value.showModal()
  fitKeyboard()
  window.visualViewport?.addEventListener('resize', fitKeyboard)
  window.visualViewport?.addEventListener('scroll', fitKeyboard)
  // 直达详情时先显示当前节点，按需补齐主站的公开节点列表。
  if (!sources[0].rows) loadPrimaryRows().catch(() => { listError.value = true })
})
onBeforeUnmount(() => {
  window.visualViewport?.removeEventListener('resize', fitKeyboard)
  window.visualViewport?.removeEventListener('scroll', fitKeyboard)
  dialog.value?.close()
})
</script>

<template>
  <dialog id="locationEditor" ref="dialog" aria-labelledby="locationTitle" aria-describedby="locationHint"
          @cancel.prevent="dismiss">
    <form class="locationBox" @submit.prevent="save">
      <div class="locationHead">
        <i><Icon name="MapPin" /></i>
        <div>
          <h2 id="locationTitle">{{ t('节点位置', 'Server location') }}</h2>
          <p id="locationHint">{{ t('仅显示公开节点，保存后访客可见', 'Only public servers are listed. Saved locations are public.') }}</p>
        </div>
        <button class="iconbutton" type="button" :aria-label="t('关闭', 'Close')" :disabled="saving" @click="dismiss"><Icon name="X" /></button>
      </div>
      <div class="locationBody" :inert="saving">
        <div class="locationSelects">
          <label>
            <span>{{ t('节点', 'Server') }}</span>
            <span class="locationField">
              <select id="locationNode" :value="key" @change="selectNode">
                <SelectValue :options="nodes" :value="key" />
                <option v-for="node in nodes" :key="node.value" :value="node.value">{{ node.label }}</option>
              </select>
              <Icon name="ChevronDown" />
            </span>
          </label>
          <label>
            <span>{{ t('国家/地区', 'Country/region') }}</span>
            <span class="locationField">
              <select id="locationCountry" v-model="code" @change="changeRegion">
                <SelectValue :options="countries" :value="code" :placeholder="regionPlaceholder" />
                <option disabled value="">{{ regionPlaceholder }}</option>
                <option v-for="item in countries" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
              <Icon name="ChevronDown" />
            </span>
          </label>
        </div>
        <p v-if="listError" role="alert">{{ t('未能加载其他节点', 'Could not load other servers') }}</p>
        <div class="locationMap">
          <svg viewBox="0 0 600 176" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <image :href="color === 'light' ? day : night" :x="frame.x" :y="frame.y" :width="frame.width" :height="frame.height" preserveAspectRatio="none" />
          </svg>
          <template v-if="preview">
            <i class="locationMark"></i>
            <div class="locationCaption">
              <strong>{{ cityName(preview) || regionLabel(preview.code) }}</strong>
              <span>{{ mode }}</span>
            </div>
          </template>
          <span v-else class="locationEmpty">{{ invalid ? t('请检查坐标', 'Check coordinates') : regionPlaceholder }}</span>
        </div>
        <div class="cityBox">
          <label class="citySearch">
            <Icon name="Search" />
            <input v-model="query" type="search" autocomplete="off" maxlength="64" :disabled="!code"
                   :aria-label="t('搜索城市', 'Search cities')" :placeholder="t('搜索城市或机房缩写', 'Search city or airport code')"
                   @keydown.enter="chooseFirst">
          </label>
          <div ref="results" class="cityResults">
            <button v-for="city in cities" :key="city.city + city.lat + ',' + city.lon" type="button" :aria-pressed="currentCity(city)" @click="stage(city)">
              <span>{{ cityName(city) }}<small v-if="cityName(city) !== city.city">{{ city.city }}</small></span>
              <b>{{ city.lat.toFixed(4) }}, {{ city.lon.toFixed(4) }}</b><Icon name="Check" />
            </button>
            <p v-if="!cities.length">{{ code ? t('未找到城市，可直接输入坐标', 'No matches. Enter coordinates below.') : regionPlaceholder }}</p>
          </div>
        </div>
        <div class="locationCoords" @keydown.enter.prevent="useCoordinates">
          <label>
            <span>{{ t('纬度', 'Latitude') }}</span>
            <input v-model="latitude" name="latitude" autocomplete="off" placeholder="−90 ~ 90" :aria-invalid="invalid" :disabled="!code" @input="typing = true">
          </label>
          <label>
            <span>{{ t('经度', 'Longitude') }}</span>
            <input v-model="longitude" name="longitude" autocomplete="off" placeholder="−180 ~ 180" :aria-invalid="invalid" :disabled="!code" @input="typing = true">
          </label>
          <button type="button" :disabled="!typing || !entered" @click="useCoordinates">{{ t('使用坐标', 'Use coordinates') }}</button>
        </div>
        <p v-if="invalid" ref="validationMessage" role="alert">{{ t('纬度范围为 −90 到 90，经度范围为 −180 到 180', 'Latitude must be −90 to 90 and longitude −180 to 180.') }}</p>
        <p v-else-if="error" ref="validationMessage" role="alert">{{ error }}</p>
        <p v-else class="locationGuide">{{ t('南纬、西经填负数。城市坐标仅供参考。', 'Use negative values for south and west. City coordinates are approximate.') }}</p>
      </div>
      <div class="locationFoot">
        <button type="button" class="autoPosition" :disabled="saving || (!typing && override == null && !regionPreview)" @click="restore">
          <Icon name="RotateCcw" />{{ t('恢复自动', 'Restore auto') }}
        </button>
        <span role="status" v-if="pending && !invalid">{{ t('{n} 台待保存', '{n} pending').replace('{n}', pending) }}</span>
        <button type="button" class="cancelLocation" :disabled="saving" @click="dismiss">{{ saved && !pending ? t('关闭', 'Close') : t('取消', 'Cancel') }}</button>
        <button type="submit" class="applyLocation" :disabled="!canSave" aria-live="polite">
          <template v-if="saved && !pending"><Icon name="Check" />{{ t('保存成功', 'Saved') }}</template>
          <template v-else>{{ saving ? t('正在保存', 'Saving') : t('保存并应用', 'Save and apply') }}</template>
        </button>
      </div>
    </form>
  </dialog>
</template>
