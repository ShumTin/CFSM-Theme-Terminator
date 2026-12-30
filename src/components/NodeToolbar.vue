<script setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import { useTheme } from '../composables/useTheme.js'
import { useOutsideClick } from '../composables/useOutsideClick'
import { t } from '../utils/language.js'
import { includesStatus, matchesRegion, matchesScope, sortNames } from '../utils/filters.js'
import { regionLabel } from '../utils/regionOptions'
import RegionPicker from './RegionPicker.vue'

const props = defineProps({
  cards: /** @type {import('../composables/useServerCardData.js').ServerCardsProp} */ (Array),
  filter: Object, order: Object, count: Number, clearable: Boolean
})
const emit = defineEmits(['sort', 'clear', 'quick'])
const { options, setOption } = useTheme()
const menu = ref('')
const toolbar = ref()
const input = ref()
const regionButton = ref()
let openedAt = 0
const sort = computed(sortNames)
const statuses = computed(() => ({
  ok: t('在线', 'Online'), down: t('离线', 'Offline'),
  traffic: t('流量预警', 'Traffic alert'), expiring: t('即将到期', 'Expiring soon')
}))
const groups = computed(() => {
  const result = new Map()
  for (const card of props.cards) result.set(card.group, (result.get(card.group) || 0) + 1)
  return [...result.entries()]
})
const regionCards = computed(() => props.cards.filter(card => matchesScope(card, props.filter)))
const regionText = computed(() => {
  if (menu.value === 'region' || !props.filter.codes.size) return t('地区', 'Region')
  return regionLabel(props.filter.codes.values().next().value)
})
const badges = computed(() => {
  const scope = props.cards.filter(row => (!props.filter.group || row.group === props.filter.group) && matchesRegion(row, props.filter.codes))
  const showOnline = !options.show_summary || !options.show_count
  return ['ok', 'down', 'traffic', 'expiring'].map(key => ({
    key, count: scope.filter(row => includesStatus(row, key)).length,
    style: { ok: 'ok', down: 'down', traffic: 'down', expiring: 'expiry' }[key]
  })).filter(item => item.key === props.filter.status || (item.count && (item.key !== 'ok' || showOnline)))
})

function close() { menu.value = '' }
function toggleRegions() {
  if (menu.value === 'region') return close()
  openedAt = window.scrollY
  menu.value = 'region'
}
function closeRegions() {
  close()
  nextTick(() => regionButton.value?.focus({ preventScroll: true }))
}
function clearQuery() {
  props.filter.query = ''
  input.value?.focus()
}
async function showSort() {
  if (menu.value === 'sort') return close()
  openedAt = window.scrollY
  menu.value = 'sort'
  await nextTick()
  const button = document.getElementById('cardSort')
  const box = document.getElementById('sortMenu')
  const bounds = button.getBoundingClientRect()
  const above = innerHeight - bounds.bottom < Math.min(300, box.scrollHeight) && bounds.top > innerHeight - bounds.bottom
  box.style.maxHeight = Math.max(90, (above ? bounds.top : innerHeight - bounds.bottom) - 18) + 'px'
  box.style.left = Math.min(innerWidth - box.offsetWidth - 10, Math.max(10, bounds.right - box.offsetWidth)) + 'px'
  box.style.top = (above ? bounds.top - box.offsetHeight - 5 : bounds.bottom + 5) + 'px'
  const selected = box.querySelector('[aria-checked=true]')
  if (selected instanceof HTMLButtonElement) selected.focus({ preventScroll: true })
}
function outside(event) {
  if (menu.value === 'region') return !event.target.closest('#regionButton,#regionPicker')
  if (menu.value === 'sort') return !event.target.closest('#cardSort,#sortMenu')
  return false
}
function focusChanged(event) {
  if (outside(event)) close()
}
function viewportChanged(event) {
  if (!menu.value) return
  // 点击前的滚动事件可能在弹层打开后才送达，位置没变时无需关闭。
  if (event.type === 'scroll' && window.scrollY === openedAt) return
  if (menu.value === 'region' && window.matchMedia('(max-width: 760px)').matches) return
  close()
}
function shortcut(event) {
  if (!toolbar.value?.offsetWidth || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
  if (menu.value === 'region') {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeRegions()
    }
    return
  }
  if (event.key === '/' && options.show_toolbar && !event.target.closest('input,textarea,[contenteditable]')) {
    event.preventDefault()
    input.value.focus()
  }
  if (event.key === 'Escape') {
    if (menu.value) document.getElementById('cardSort')?.focus()
    close()
    if (event.target === input.value) clearQuery()
  }
  if (menu.value && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault()
    const buttons = [...document.querySelectorAll('#sortMenu button')]
    const step = event.key === 'ArrowDown' ? 1 : -1
    const next = buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length]
    if (next instanceof HTMLButtonElement) next.focus()
  }
}
function stop() {
  close()
  window.removeEventListener('scroll', viewportChanged)
  window.removeEventListener('resize', viewportChanged)
  document.removeEventListener('focusin', focusChanged)
  document.removeEventListener('keydown', shortcut)
}
function start() {
  window.addEventListener('scroll', viewportChanged)
  window.addEventListener('resize', viewportChanged)
  document.addEventListener('focusin', focusChanged)
  document.addEventListener('keydown', shortcut)
}
useOutsideClick(menu, outside, close)
// 工具栏在节点数据返回后才挂载，可能晚于首页首次激活。
onMounted(start)
onActivated(start)
onDeactivated(stop)
onBeforeUnmount(stop)
</script>

<template>
  <div id="nodeToolbar" ref="toolbar" class="bar" :class="{ noSearch: !options.show_toolbar }">
    <h2 id="nodeTitle">{{ t('节点', 'Servers') }} <span id="resultCount">{{ count }}</span></h2>
    <div class="groupFilters">
      <div id="groups" v-segment="filter.group" class="segments" :hidden="!options.show_groups" role="group" :aria-label="t('节点分组', 'Server groups')">
        <button data-value="" @click="filter.group = ''">{{ t('全部', 'All') }}<span>{{ cards.length }}</span></button>
        <button v-for="[name, size] in groups" :key="name" :data-value="name" @click="filter.group = name">{{ name }}<span>{{ size }}</span></button>
      </div>
      <button id="regionButton" ref="regionButton" aria-haspopup="dialog" aria-controls="regionPicker"
              :class="{ filtered: filter.codes.size }" :aria-expanded="menu === 'region'" @click="toggleRegions">
        <Icon name="Globe" /><span>{{ regionText }}</span>
        <b v-if="menu === 'region' && filter.codes.size">{{ filter.codes.size }}</b>
        <b v-else-if="menu !== 'region' && filter.codes.size > 1">+{{ filter.codes.size - 1 }}</b>
        <Icon name="ChevronDown" />
      </button>
    </div>
    <RegionPicker v-if="menu === 'region'" :anchor="regionButton" :cards="regionCards" :selected="filter.codes"
                  :count="count" @close="closeRegions" />
    <div class="badges">
      <button v-for="item in badges" :key="item.key" :data-quick="item.key" :class="item.style" :aria-pressed="filter.status === item.key" @click="emit('quick', item.key)">
        <i class="dot"></i>{{ statuses[item.key] }} <span>{{ item.count }}</span>
      </button>
    </div>
    <div class="filters">
      <div class="search">
        <label for="search"><Icon name="Search" /></label>
        <input id="search" ref="input" v-model="filter.query" :placeholder="t('搜索', 'Search')" :aria-label="t('搜索节点', 'Search servers')" aria-keyshortcuts="/" type="search" enterkeyhint="search" autocomplete="off" maxlength="64">
        <kbd v-if="!filter.query" aria-hidden="true">/</kbd>
        <button v-else id="clearSearch" :aria-label="t('清除搜索', 'Clear search')" @click="clearQuery"><Icon name="X" /></button>
      </div>
      <div id="sortBox">
        <button id="cardSort" class="menuTrigger" aria-haspopup="menu" aria-controls="sortMenu" :aria-expanded="menu === 'sort'" @click="showSort"><span>{{ sort[order.key] }}</span><Icon name="ChevronsUpDown" /></button>
        <button id="reverseSort" :hidden="!order.key" :aria-label="t('反转排序', 'Reverse order')" @click="order.direction *= -1"><Icon :name="order.direction === 1 ? 'ArrowUp' : 'ArrowDown'" /></button>
      </div>
      <div id="sortMenu" class="choiceMenu" role="menu" :hidden="menu !== 'sort'">
        <button v-for="(name, key) in sort" :key="key" role="menuitemradio" :aria-checked="order.key === key" @click="emit('sort', key); close()">{{ name }}<Icon name="Check" /></button>
      </div>
      <div v-segment="options.layout" class="segments layouts" role="group" :aria-label="t('节点显示方式', 'Layout')">
        <button id="showCards" data-value="cards" aria-controls="cards" :aria-label="t('卡片', 'Cards')" @click="setOption('layout', 'cards')"><Icon name="LayoutGrid" /></button>
        <button id="showTable" data-value="list" aria-controls="tablePanel" :aria-label="t('列表', 'List')" @click="setOption('layout', 'list')"><Icon name="List" /></button>
      </div>
    </div>
    <button id="clear" :aria-label="t('清除筛选', 'Clear filters')" :hidden="!clearable" @click="emit('clear')"><Icon name="RotateCcw" /></button>
  </div>
</template>
