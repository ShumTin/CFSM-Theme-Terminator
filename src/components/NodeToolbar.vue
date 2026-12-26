<script setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import { useTheme } from '../composables/useTheme.js'
import { t } from '../utils/language.js'
import { regionName } from '../utils/format.js'
import { includesStatus, sortNames } from '../utils/filters.js'

const props = defineProps({ cards: Array, filter: Object, order: Object, count: Number, clearable: Boolean })
const emit = defineEmits(['sort', 'clear', 'quick'])
const { options, setOption } = useTheme()
const menu = ref('')
const toolbar = ref()
const input = ref()
const sort = computed(sortNames)
const statuses = computed(() => ({
  '': t('全部状态', 'All statuses'), ok: t('在线', 'Online'), down: t('离线', 'Offline'),
  traffic: t('流量预警', 'Traffic alert'), expiring: t('即将到期', 'Expiring soon')
}))
const groups = computed(() => {
  const result = new Map()
  for (const card of props.cards) result.set(card.group, (result.get(card.group) || 0) + 1)
  return [...result.entries()]
})
const regions = computed(() => Array.from(new Set(props.cards.map(row => row.code).filter(Boolean))).sort())
const badges = computed(() => {
  const scope = props.cards.filter(row => (!props.filter.group || row.group === props.filter.group) && (!props.filter.code || row.code === props.filter.code))
  return ['ok', 'down', 'traffic', 'expiring'].map(key => ({
    key, count: scope.filter(row => includesStatus(row, key)).length,
    style: { ok: 'ok', down: 'down', traffic: 'down', expiring: 'expiry' }[key]
  })).filter(item => item.key === props.filter.status || (item.count && item.key !== 'ok'))
})

function close() { menu.value = '' }
function clearQuery() {
  props.filter.query = ''
  input.value?.focus()
}
async function show(name) {
  if (menu.value === name) return close()
  menu.value = name
  await nextTick()
  const button = document.getElementById(name === 'sort' ? 'cardSort' : 'filterButton')
  const box = document.getElementById(name + 'Menu')
  const bounds = button.getBoundingClientRect()
  const above = innerHeight - bounds.bottom < Math.min(300, box.scrollHeight) && bounds.top > innerHeight - bounds.bottom
  box.style.maxHeight = Math.max(90, (above ? bounds.top : innerHeight - bounds.bottom) - 18) + 'px'
  box.style.left = Math.min(innerWidth - box.offsetWidth - 10, Math.max(10, bounds.right - box.offsetWidth)) + 'px'
  box.style.top = (above ? bounds.top - box.offsetHeight - 5 : bounds.bottom + 5) + 'px'
  box.querySelector('[aria-checked=true]')?.focus({ preventScroll: true })
}
function outside(event) {
  if (!event.target.closest('.menuTrigger,.choiceMenu')) close()
}
function shortcut(event) {
  if (!toolbar.value?.offsetWidth || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
  if (event.key === '/' && options.show_toolbar && !event.target.closest('input,textarea,[contenteditable]')) {
    event.preventDefault()
    input.value.focus()
  }
  if (event.key === 'Escape') {
    if (menu.value) document.getElementById(menu.value === 'sort' ? 'cardSort' : 'filterButton')?.focus()
    close()
    if (event.target === input.value) clearQuery()
  }
  if (menu.value && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault()
    const buttons = [...document.querySelectorAll('#' + menu.value + 'Menu button')]
    const step = event.key === 'ArrowDown' ? 1 : -1
    buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length]?.focus()
  }
}
function stop() {
  close()
  window.removeEventListener('scroll', close)
  window.removeEventListener('resize', close)
  document.removeEventListener('click', outside, true)
  document.removeEventListener('keydown', shortcut)
}
function start() {
  window.addEventListener('scroll', close)
  window.addEventListener('resize', close)
  document.addEventListener('click', outside, true)
  document.addEventListener('keydown', shortcut)
}
// 工具栏在节点数据返回后才挂载，可能晚于首页首次激活。
onMounted(start)
onActivated(start)
onDeactivated(stop)
onBeforeUnmount(stop)
</script>

<template>
  <div id="nodeToolbar" ref="toolbar" class="bar" :class="{ noSearch: !options.show_toolbar }">
    <h2 id="nodeTitle">{{ t('节点', 'Servers') }} <span id="resultCount">{{ count }}</span></h2>
    <div id="groups" v-segment="filter.group" class="segments" :hidden="!options.show_groups" role="group" :aria-label="t('节点分组', 'Server groups')">
      <button data-value="" @click="filter.group = ''">{{ t('全部', 'All') }}<span>{{ cards.length }}</span></button>
      <button v-for="[name, size] in groups" :key="name" :data-value="name" @click="filter.group = name">{{ name }}<span>{{ size }}</span></button>
    </div>
    <div class="badges">
      <button v-if="filter.code" id="regionTag" @click="filter.code = ''">{{ regionName(filter.code) }}<Icon name="X" /></button>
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
      <button id="filterButton" class="menuTrigger" :aria-label="t('筛选地区和状态', 'Filter region and status')" aria-haspopup="menu" aria-controls="filterMenu"
              :aria-expanded="menu === 'filter'" @click="show('filter')"><Icon name="Funnel" /></button>
      <div id="filterMenu" class="choiceMenu" role="menu" :hidden="menu !== 'filter'">
        <div class="menuHeading">{{ t('地区', 'Region') }}</div>
        <div id="region" role="group">
          <button v-for="code in ['', ...regions]" :key="code" role="menuitemradio" :aria-checked="filter.code === code" @click="filter.code = code; close()">
            {{ code ? regionName(code) : t('全部地区', 'All regions') }}<Icon name="Check" />
          </button>
        </div>
        <div class="menuHeading">{{ t('状态', 'Status') }}</div>
        <div id="filter" role="group">
          <button v-for="(name, key) in statuses" :key="key" role="menuitemradio" :aria-checked="filter.status === key" @click="filter.status = key; close()">{{ name }}<Icon name="Check" /></button>
        </div>
      </div>
      <div id="sortBox">
        <button id="cardSort" class="menuTrigger" aria-haspopup="menu" aria-controls="sortMenu" :aria-expanded="menu === 'sort'" @click="show('sort')"><span>{{ sort[order.key] }}</span><Icon name="ChevronsUpDown" /></button>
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
