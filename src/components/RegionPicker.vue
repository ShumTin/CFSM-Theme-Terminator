<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { t } from '../utils/language.js'
import { regions } from '../utils/regions.js'
import { regionGroups, regionLabel, regionOptions } from '../utils/regionOptions'
import Flag from './Flag.vue'

const props = defineProps({ anchor: HTMLElement, cards: Array, selected: Set })
const emit = defineEmits(['apply', 'close'])
const dialog = ref()
const choices = ref()
const chips = ref()
const query = ref('')
const mobile = window.matchMedia('(max-width: 760px)')
const options = computed(() => regionOptions(props.cards, regions))
const allGroups = computed(() => regionGroups(options.value, ''))
const groups = computed(() => query.value.trim() ? regionGroups(options.value, query.value) : allGroups.value)
// 按未搜索时的最大分组预留空间，切换洲或输入关键词时保持弹层高度稳定。
const rows = computed(() => {
  const largest = Math.max(0, ...allGroups.value.map(group => group.options.length))
  return Math.min(6, Math.max(1, allGroups.value.length, Math.ceil(largest / 2)))
})
const continent = ref(options.value.get(props.selected.values().next().value)?.continent)
const active = computed(() => groups.value.find(group => group.key === continent.value) || groups.value[0])
const selectedRegions = computed(() => [...props.selected].map(code => options.value.get(code) || { code, name: regionLabel(code), count: 0 }))
const count = computed(() => props.selected.size ? selectedRegions.value.reduce((sum, item) => sum + item.count, 0) : props.cards.length)
const searchHint = computed(() => t('搜索地区名称或代码', 'Search by name or code'))
const action = computed(() => {
  if (count.value === 1) return t('查看 1 个节点', 'View 1 server')
  return t('查看 {n} 个节点', 'View {n} servers').replace('{n}', count.value)
})

function toggle(code) {
  if (props.selected.delete(code)) return
  props.selected.add(code)
  nextTick(() => { if (chips.value) chips.value.scrollLeft = chips.value.scrollWidth })
}
function position() {
  const box = dialog.value
  const rect = props.anchor.getBoundingClientRect()
  const below = innerHeight - rect.bottom
  const above = below < box.offsetHeight + 19 && rect.top > below
  const space = (above ? rect.top : below) - 19
  box.style.maxHeight = Math.min(innerHeight - 20, Math.max(230, space)) + 'px'
  const top = above ? rect.top - box.offsetHeight - 9 : rect.bottom + 9
  box.style.top = Math.max(10, Math.min(top, innerHeight - box.offsetHeight - 10)) + 'px'
  box.style.left = Math.max(10, Math.min(rect.left, document.documentElement.clientWidth - box.offsetWidth - 10)) + 'px'
}
function fitKeyboard() {
  const viewport = window.visualViewport
  if (!viewport) return
  const bottom = Math.max(0, innerHeight - viewport.height - viewport.offsetTop)
  dialog.value.style.bottom = bottom + 'px'
  dialog.value.style.maxHeight = viewport.height - 12 + 'px'
}
function dismiss() { emit('close') }
watch([query, () => active.value?.key], () => {
  if (choices.value) choices.value.scrollTop = 0
}, { flush: 'post' })
onMounted(() => {
  if (mobile.matches) {
    dialog.value.showModal()
    fitKeyboard()
    window.visualViewport?.addEventListener('resize', fitKeyboard)
    window.visualViewport?.addEventListener('scroll', fitKeyboard)
  } else {
    dialog.value.show()
    position()
  }
  mobile.addEventListener('change', dismiss)
})
onBeforeUnmount(() => {
  window.visualViewport?.removeEventListener('resize', fitKeyboard)
  window.visualViewport?.removeEventListener('scroll', fitKeyboard)
  mobile.removeEventListener('change', dismiss)
  dialog.value.close()
})
</script>

<template>
  <dialog id="regionPicker" ref="dialog" aria-labelledby="regionTitle" @cancel.prevent="dismiss" @click.self="dismiss">
    <div class="regionContent" :style="{ '--regionRows': rows }">
      <div class="regionHead">
        <h3 id="regionTitle">{{ t('国家/地区', 'Country/region') }}</h3>
        <label class="regionSearch">
          <Icon name="Search" />
          <input v-model="query" type="search" :aria-label="searchHint" :placeholder="searchHint" autocomplete="off" maxlength="64">
        </label>
        <button class="regionClose" :aria-label="t('关闭', 'Close')" :autofocus="mobile.matches" @click="dismiss"><Icon name="X" /></button>
      </div>
      <div v-if="active" class="regionBody">
        <div class="regionContinents" role="group" :aria-label="t('洲', 'Continent')">
          <button v-for="group in groups" :key="group.key" :aria-pressed="active.key === group.key" @click="continent = group.key">
            <span :title="group.name">{{ group.name }}</span><small>{{ group.count }}</small>
          </button>
        </div>
        <div ref="choices" class="regionChoices" role="group" :aria-label="active.name">
          <button v-for="item in active.options" :key="item.code" :aria-pressed="selected.has(item.code)" @click="toggle(item.code)">
            <Flag :row="item.row" /><span :title="item.name">{{ item.name }}</span><small>{{ item.count }}</small>
            <Icon v-if="selected.has(item.code)" name="Check" />
          </button>
        </div>
      </div>
      <p v-else class="regionEmpty" role="status">{{ t('没有匹配的地区', 'No matching regions') }}</p>
      <div class="regionFoot">
        <div ref="chips" class="regionChips">
          <button v-for="item in selectedRegions" :key="item.code" :aria-label="t('移除 {name}', 'Remove {name}').replace('{name}', item.name)"
                  @click="selected.delete(item.code)">
            <Flag v-if="item.row" :row="item.row" /><span :title="item.name">{{ item.name }}</span><Icon name="X" />
          </button>
        </div>
        <button class="regionClear" :disabled="!selected.size" @click="selected.clear()">{{ t('清空', 'Clear') }}</button>
        <button class="regionApply" aria-live="polite" @click="emit('apply')">{{ action }}</button>
      </div>
    </div>
  </dialog>
</template>
