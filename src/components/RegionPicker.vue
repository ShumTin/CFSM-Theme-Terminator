<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { backdropClick } from '../composables/useOutsideClick'
import { t } from '../utils/language.js'
import { regions } from '../utils/regions.js'
import { matchingRegions, regionGroups, regionLabel, regionOptions } from '../utils/regionOptions'
import Flag from './Flag.vue'

const props = defineProps({
  anchor: HTMLElement,
  cards: /** @type {import('../composables/useServerCardData.js').ServerCardsProp} */ (Array),
  selected: /** @type {import('vue').PropType<Set<string>>} */ (Set),
  count: Number
})
const emit = defineEmits(['close'])
const dialog = ref()
const backdrop = backdropClick(dismiss)
const choices = ref()
const chips = ref()
const visibleChips = ref(0)
const freeRows = ref(2)
const reviewButton = ref()
const review = ref()
const reviewList = ref()
const reviewBackdrop = backdropClick(closeReview)
const reviewQuery = ref('')
const query = ref('')
const mobile = window.matchMedia('(max-width: 760px)')
const page = document.getElementById('app')
const minHeight = page.style.minHeight
const options = computed(() => regionOptions(props.cards, regions))
const allGroups = computed(() => regionGroups(options.value, ''))
const groups = computed(() => query.value.trim() ? regionGroups(options.value, query.value) : allGroups.value)
// 按未搜索时的最大分组预留空间，切换洲或输入关键词时保持弹层高度稳定。
const rows = computed(() => {
  const largest = Math.max(0, ...allGroups.value.map(group => group.options.length))
  return Math.min(6, Math.max(allGroups.value.length, 1 + Math.ceil(largest / 2)))
})
const continent = ref(options.value.get(props.selected.values().next().value)?.continent)
const active = computed(() => groups.value.find(group => group.key === continent.value) || groups.value[0])
// 搜索只缩小展示范围，全选始终作用于当前洲的全部可选地区。
const continentOptions = computed(() => allGroups.value.find(group => group.key === active.value?.key)?.options ?? [])
const selectedInContinent = computed(() => continentOptions.value.filter(item => props.selected.has(item.code)).length)
const allSelected = computed(() => selectedInContinent.value === continentOptions.value.length)
const selectedRegions = computed(() => [...props.selected].map(code => options.value.get(code) || {
  code, name: regionLabel(code), count: 0, row: undefined
}))
const reviewed = computed(() => matchingRegions(selectedRegions.value, reviewQuery.value))
const searchHint = computed(() => t('搜索地区名称或代码', 'Search by name or code'))
const reviewHint = computed(() => t('搜索已选地区', 'Search selected regions'))
const viewSelected = computed(() => t('查看已选', 'View selected'))
const resize = new ResizeObserver(fitChips)

function toggle(code) {
  if (props.selected.delete(code)) return
  props.selected.add(code)
}
function toggleContinent() {
  const clear = allSelected.value
  for (const { code } of continentOptions.value) {
    if (clear) props.selected.delete(code)
    else props.selected.add(code)
  }
}
function fitChips() {
  const box = chips.value
  if (!box?.clientWidth) return
  if (!props.selected.size) {
    visibleChips.value = 0
    freeRows.value = 2
    return
  }
  // 先按实际文字宽度排满两行，只有溢出时才给末尾的数量按钮留位。
  box.classList.add('measuring')
  const items = [...box.children]
  const more = items.pop()
  const bounds = box.getBoundingClientRect()
  // 未占用的标签行留给候选列表，向上展开时连续点选不会移动选项。
  freeRows.value = items.at(-1).getBoundingClientRect().top === bounds.top ? 1 : 0
  let limit = items.findIndex(item => item.getBoundingClientRect().bottom > bounds.bottom)
  if (limit < 0) limit = items.length
  else if (limit > 0) {
    const last = items[limit - 1].getBoundingClientRect()
    const gap = parseFloat(getComputedStyle(box).columnGap)
    if (last.right + gap + more.offsetWidth > bounds.right) limit--
  }
  box.classList.remove('measuring')
  visibleChips.value = limit
}
function openReview() {
  review.value.showModal()
  // 按打开时的列表高度固定弹窗，搜索和逐项移除时保持操作位置。
  review.value.style.height = review.value.offsetHeight + 'px'
  reviewList.value.scrollTop = 0
}
function closeReview() {
  review.value.close()
  review.value.style.height = ''
  reviewQuery.value = ''
  if (!props.selected.size) dialog.value.querySelector('.regionClose').focus({ preventScroll: true })
  else if (!dialog.value.contains(document.activeElement)) reviewButton.value.focus({ preventScroll: true })
}
async function removeReviewed(code, index) {
  props.selected.delete(code)
  if (!props.selected.size) return closeReview()
  await nextTick()
  const items = reviewList.value.children
  const next = items[index] || items[index - 1] || review.value.querySelector('.regionClose')
  next.focus({ preventScroll: true })
}
function position() {
  const box = dialog.value
  const rect = props.anchor.getBoundingClientRect()
  const below = innerHeight - rect.bottom
  const above = below < box.offsetHeight + 19 && rect.top > below
  const space = (above ? rect.top : below) - 19
  box.style.maxHeight = Math.min(innerHeight - 20, Math.max(264, space)) + 'px'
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
  dialog.value.classList.toggle('shortViewport', viewport.height < 320)
  review.value.style.top = viewport.offsetTop + 'px'
  review.value.style.bottom = bottom + 'px'
  review.value.style.maxHeight = Math.min(480, viewport.height - 24) + 'px'
}
function dismiss() { emit('close') }
watch(selectedRegions, fitChips, { flush: 'post' })
watch(reviewQuery, () => { reviewList.value.scrollTop = 0 }, { flush: 'post' })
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
    // 列表缩短时保留当前视口，避免浏览器自动回滚触发工具栏关闭弹层。
    if (window.scrollY > 0) page.style.minHeight = Math.ceil(window.scrollY + innerHeight) + 'px'
    dialog.value.show()
    position()
  }
  resize.observe(chips.value)
  mobile.addEventListener('change', dismiss)
})
onBeforeUnmount(() => {
  resize.disconnect()
  page.style.minHeight = minHeight
  window.visualViewport?.removeEventListener('resize', fitKeyboard)
  window.visualViewport?.removeEventListener('scroll', fitKeyboard)
  mobile.removeEventListener('change', dismiss)
  review.value.close()
  dialog.value.close()
})
</script>

<template>
  <dialog id="regionPicker" ref="dialog" aria-labelledby="regionTitle" @cancel.prevent="dismiss" v-on="backdrop">
    <div class="regionContent" :style="{ '--regionRows': rows, '--freeRows': freeRows }">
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
          <label class="regionAll">
            <input type="checkbox" :checked="allSelected" :indeterminate="selectedInContinent > 0 && !allSelected" @change="toggleContinent">
            <span>{{ t('全选{continent}', 'Select all in {continent}').replace('{continent}', active.name) }}</span>
            <small>{{ selectedInContinent }}/{{ continentOptions.length }}</small>
          </label>
          <button v-for="item in active.options" :key="item.code" :aria-pressed="selected.has(item.code)" @click="toggle(item.code)">
            <Flag :row="item.row" /><span :title="item.name">{{ item.name }}</span><small>{{ item.count }}</small>
            <Icon v-if="selected.has(item.code)" name="Check" />
          </button>
        </div>
      </div>
      <p v-else class="regionEmpty" role="status">{{ t('没有匹配的地区', 'No matching regions') }}</p>
      <div class="regionFoot">
        <button ref="reviewButton" class="regionReview" aria-haspopup="dialog" aria-controls="regionSelection"
                :disabled="!selected.size" @click="openReview">
          <span>{{ viewSelected }}</span><b>{{ selected.size }}</b><Icon name="ChevronRight" />
        </button>
        <button class="regionClear" :disabled="!selected.size" @click="selected.clear()">{{ t('清空', 'Clear') }}</button>
        <span class="regionCount" role="status">{{ t('节点', 'Servers') }} <b>{{ count }}</b></span>
      </div>
      <div ref="chips" class="regionChips">
        <button v-for="(item, index) in selectedRegions" :key="item.code" :hidden="index >= visibleChips"
                :aria-label="t('移除 {name}', 'Remove {name}').replace('{name}', item.name)" @click="selected.delete(item.code)">
          <Flag v-if="item.row" :row="item.row" /><span :title="item.name">{{ item.name }}</span><Icon name="X" />
        </button>
        <button class="regionMore" :hidden="!visibleChips || selected.size <= visibleChips" aria-haspopup="dialog" aria-controls="regionSelection"
                :aria-label="viewSelected" @click="openReview">+{{ selected.size - visibleChips }}</button>
      </div>
    </div>
    <dialog id="regionSelection" ref="review" aria-labelledby="regionSelectionTitle" @cancel.prevent="closeReview"
            @keydown.esc.stop.prevent="closeReview" v-on="reviewBackdrop">
      <div class="regionHead">
        <h3 id="regionSelectionTitle">{{ t('已选地区', 'Selected regions') }} <b>{{ selected.size }}</b></h3>
        <button class="regionClose" autofocus :aria-label="t('关闭', 'Close')" @click="closeReview"><Icon name="X" /></button>
      </div>
      <label class="regionSearch">
        <Icon name="Search" />
        <input v-model="reviewQuery" type="search" :aria-label="reviewHint" :placeholder="reviewHint" autocomplete="off" maxlength="64">
      </label>
      <div ref="reviewList" class="regionSelectedList">
        <button v-for="(item, index) in reviewed" :key="item.code" :aria-label="t('移除 {name}', 'Remove {name}').replace('{name}', item.name)"
                @click="removeReviewed(item.code, index)">
          <Flag v-if="item.row" :row="item.row" /><span>{{ item.name }}</span><small>{{ item.count }}</small><Icon name="X" />
        </button>
      </div>
      <p v-if="!reviewed.length" role="status">{{ t('没有匹配的地区', 'No matching regions') }}</p>
    </dialog>
  </dialog>
</template>
