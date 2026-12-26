<script setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useTheme } from '../composables/useTheme.js'
import { Planet, initial } from '../utils/earth'
import { placeMarkers } from '../utils/labels'
import { coordinates } from '../utils/regions.js'
import { serverLink } from '../router/index.js'
import { delayLabel, uptime } from '../utils/format.js'
import { t } from '../utils/language.js'
import { reveal } from '../utils/motion'
import preview from '../assets/earth-preview.webp'
import Flag from './Flag.vue'

const props = defineProps({ cards: { type: Array, required: true }, filtered: { type: Set, required: true }, ready: Boolean })
const router = useRouter()
const { color, options, setOption } = useTheme()
const stage = ref()
const pins = ref()
const picker = ref()
const selection = ref([])
const failed = ref(false)
const markers = computed(() => props.cards.flatMap(card => {
  const point = coordinates(card.code)
  if (!point) return []
  const description = card.row.online ? card.delay === false ? '' : delayLabel(card.delay) : t('离线', 'Offline')
  return [{ ...point, key: card.key, name: card.city, description, offline: !card.row.online, matches: props.filtered.has(card.key) }]
}))
const selected = computed(() => selection.value.map(key => props.cards.find(card => card.key === key)).filter(Boolean))
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
const elements = new Map()
const boundMarkers = computed(() => markers.value.flatMap(marker => {
  const pin = elements.get(marker.key)
  return pin ? [{ ...marker, pin }] : []
}))
let planet, resize, intersection, drag
let visible = false
let active = true
let hovering = false
let pausedAfterDrag = false
let disposed = false
let previewDone = false
let textures
let focus = ''
let frame = 0, previous = 0, resume = 0, queued = 0
let due = 0, settle = 0
let rate = 30, sampleStart = 0, samples = 0, stable = 0
let layout

function setPin(key, el) {
  if (el) elements.set(key, el)
  else elements.delete(key)
}

function position() {
  if (disposed || !active || !stage.value || !(stage.value.dataset.ready || planet.mode === 'map')) return
  layout = placeMarkers(planet, stage.value, boundMarkers.value, options.labels, focus, layout)
  // 自转时下一帧会检查待显示的标签，静止时才需要单独唤醒。
  clearTimeout(settle)
  if (!frame && layout.pending.size) {
    const next = Math.min(...layout.pending.values())
    settle = window.setTimeout(position, Math.ceil(next - performance.now()))
  }
}

// 用目标时刻消除不同刷新率下的取整误差，长时间停顿后不补画积压帧。
function nextFrame(now, due, rate) {
  const interval = 1000 / rate
  return Math.max(due + interval, now + interval / 2)
}

function adjustRate(now) {
  if (!planet.accelerated) {
    sampleStart = 0
    return
  }
  // 首屏下载和 WebGL 恢复时的等待不计入自转性能。
  if (!sampleStart) {
    sampleStart = now
    samples = 0
    return
  }
  const elapsed = now - sampleStart
  samples++
  if (elapsed < 2000) return
  const fps = samples * 1000 / elapsed
  // 连续跟不上时先降帧，稳定一段时间后再尝试提速。
  if (fps < rate * 0.8) {
    rate = rate === 30 ? 20 : 15
    stable = 0
  } else if (rate < 30 && fps >= rate * 0.95) {
    if (++stable >= 5) {
      rate = rate === 15 ? 20 : 30
      stable = 0
    }
  } else stable = 0
  samples = 0
  sampleStart = now
}

function step(now) {
  if (now + 1 >= due) {
    planet.rotate(Math.min(now - previous, 120) / 1000)
    previous = now
    position()
    adjustRate(performance.now())
    due = nextFrame(now, due, planet.accelerated ? rate : 15)
  }
  frame = requestAnimationFrame(step)
}

function sync() {
  const enabled = active && !disposed && visible && !document.hidden && options.auto_rotate &&
    planet.mode === 'globe' && stage.value.dataset.ready && !picker.value?.open
  const rotating = enabled && !drag && !hovering && !pausedAfterDrag && !resume && !pins.value?.querySelector(':focus-visible')
  pins.value?.classList.toggle('moving', Boolean(rotating || drag))
  if (!rotating) {
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
      if (layout?.pending.size && visible && !document.hidden) position()
    }
    return
  }
  if (!frame) {
    previous = performance.now()
    sampleStart = 0
    due = previous + 1000 / (planet.accelerated ? rate : 15)
    frame = requestAnimationFrame(step)
  }
}

function rest(delay = 2500) {
  clearTimeout(resume)
  resume = window.setTimeout(() => { resume = 0; focus = ''; sync(); position() }, delay)
  sync()
}
function reset() {
  focus = ''
  planet.camera = { ...initial }
  planet.paint()
  rest()
}
function zoom(by) {
  planet.camera.zoom = clamp(planet.camera.zoom + by, 0.7, 1.7)
  planet.paint()
  rest()
}
function locate(card) {
  const point = coordinates(card.code)
  if (!point) return
  focus = card.key
  if (planet.mode === 'globe') planet.focus(point)
  planet.paint()
  rest()
  stage.value.scrollIntoView({ block: 'center', behavior: 'smooth' })
}
function startDrag(event) {
  if (drag || planet.mode === 'map' || event.button !== 0 || !event.isPrimary) return
  stage.value.setPointerCapture(event.pointerId)
  drag = {
    id: event.pointerId, type: event.pointerType, x: event.clientX, y: event.clientY,
    lon: planet.camera.lon, lat: planet.camera.lat, moved: false, due: 0
  }
  sync()
}
function move(event) {
  if (!drag || drag.id !== event.pointerId) return
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (event.pointerType === 'touch' && document.querySelector('#panel[open]') && Math.abs(dy) > Math.abs(dx)) return
  if (!dx && !dy && !drag.moved) return
  drag.moved = true
  const scale = 115 / (stage.value.clientHeight * planet.camera.zoom)
  planet.camera.lon = (drag.lon - dx * scale) % 360
  planet.camera.lat = clamp(drag.lat + dy * scale, -85, 85)
  focus = ''
  if (!queued) queued = requestAnimationFrame(drawDrag)
}
function drawDrag(now) {
  if (now + 1 < drag.due) {
    queued = requestAnimationFrame(drawDrag)
    return
  }
  queued = 0
  drag.due = nextFrame(now, drag.due || now, planet.accelerated && rate === 30 ? 60 : 30)
  planet.paint()
}
function endDrag() {
  cancelAnimationFrame(queued)
  queued = 0
  drag = null
}
function release(event) {
  if (drag?.id !== event.pointerId) return
  if (queued) planet.paint()
  const waitForLeave = drag.moved && drag.type !== 'touch'
  endDrag()
  if (!waitForLeave) return rest(800)
  clearTimeout(resume)
  resume = 0
  pausedAfterDrag = true
  sync()
}
function enter(event) {
  if (event.pointerType !== 'touch') { hovering = true; sync() }
}
function leave(event) {
  if (event.pointerType === 'touch') return
  hovering = false
  // 在球面与节点标签之间移动时，保留拖动后选定的视角。
  if (event.relatedTarget !== stage.value && !pins.value?.contains(event.relatedTarget)) pausedAfterDrag = false
  sync()
}
function choose(key) {
  selection.value = layout?.groups.get(key) || [key]
  if (selection.value.length === 1 && selected.value.length) return open(selected.value[0].row)
  picker.value.showModal()
  sync()
}
function open(row) {
  picker.value.close()
  router.push(serverLink(row))
}

// 首帧独立显示，只有列表就绪且地球可见时才下载高清贴图。
async function refine() {
  if (!previewDone || !props.ready || !visible || !active || disposed || document.hidden || planet.mode !== 'globe') return
  try {
    await (textures ??= planet.load())
    if (disposed) return
    if (planet.theme === 'dark') await planet.refineNight()
    sync()
  } catch { failed.value = true }
}
function refresh() {
  sync()
  void refine()
}
async function loadPreview() {
  const img = new Image()
  img.fetchPriority = 'high'
  img.src = preview
  try {
    await img.decode()
    if (disposed) return
    planet.preview(img)
  } catch { failed.value = true }
  previewDone = true
  refresh()
}
watch(() => props.ready, refine, { flush: 'post' })
watch([markers, () => options.labels], position, { flush: 'post' })
watch(() => options.auto_rotate, sync)
watch(() => options.projection, mode => {
  pausedAfterDrag = false
  planet.mode = mode
  planet.paint()
  refresh()
  reveal(stage.value)
  reveal(pins.value)
}, { flush: 'post' })
watch(color, value => {
  planet.theme = value
  planet.paint()
  if (value === 'dark') void refine()
})
onMounted(() => {
  planet = new Planet(stage.value, position)
  planet.theme = color.value
  planet.mode = options.projection
  resize = new ResizeObserver(() => { if (active) planet.paint() })
  resize.observe(stage.value)
  intersection = new IntersectionObserver(entries => {
    // 快速滚出再返回时，同一批通知可能同时包含离开和进入视口。
    visible = entries.at(-1)?.isIntersecting
    refresh()
  })
  intersection.observe(stage.value)
  document.addEventListener('visibilitychange', refresh)
  if (planet.mode === 'map') planet.paint()
  void loadPreview()
})
onDeactivated(() => { active = false; hovering = false; pausedAfterDrag = false; clearTimeout(settle); endDrag(); sync() })
onActivated(() => { active = true; planet.paint(); refresh() })
onBeforeUnmount(() => {
  disposed = true
  sync()
  endDrag()
  clearTimeout(resume)
  clearTimeout(settle)
  planet.dispose()
  resize.disconnect()
  intersection.disconnect()
  document.removeEventListener('visibilitychange', refresh)
})
defineExpose({ locate })
</script>

<template>
  <div id="space" :class="{ flat: options.projection === 'map' }">
    <div id="earth" ref="stage" role="img" :aria-label="t('节点分布', 'Location')" @pointerdown="startDrag" @pointermove="move" @lostpointercapture="release" @pointerleave="leave"></div>
    <div id="pins" ref="pins" @pointerenter="enter" @pointerleave="leave" @focusin="sync" @focusout="nextTick(sync)">
      <button v-for="marker in markers" :key="marker.key" :ref="el => setPin(marker.key, el)"
              class="pin" :class="marker.offline ? 'down' : 'ok'" :aria-label="marker.name + ' ' + marker.description" @click="choose(marker.key)">
        <span class="leader"></span><i class="dot"></i>
        <span class="pinlabel"><span>{{ marker.name }}</span><b v-if="marker.description">{{ marker.description }}</b></span>
      </button>
    </div>
    <div v-segment="options.projection" class="modes" role="group" :aria-label="t('节点分布', 'Location')">
      <button data-mode="globe" data-value="globe" :aria-label="t('地球', 'Globe')" @click="setOption('projection', 'globe')"><Icon name="Globe" /></button>
      <button data-mode="map" data-value="map" :aria-label="t('地图', 'Map')" @click="setOption('projection', 'map')"><Icon name="Map" /></button>
    </div>
    <div id="tools">
      <button id="reset" :aria-label="t('恢复初始视角', 'Reset view')" @click="reset"><Icon name="LocateFixed" /></button>
      <button id="in" :aria-label="t('放大', 'Zoom in')" @click="zoom(0.2)"><Icon name="Plus" /></button>
      <button id="out" :aria-label="t('缩小', 'Zoom out')" @click="zoom(-0.2)"><Icon name="Minus" /></button>
    </div>
    <span v-if="failed" class="textureError" role="alert">{{ t('地球贴图加载失败', 'Globe texture failed to load') }}</span>
    <dialog ref="picker" class="challenge clusterPicker" @close="rest()" @click.self="picker.close()">
      <div>
        <button class="close iconbutton" :aria-label="t('关闭', 'Close')" @click="picker.close()"><Icon name="X" /></button>
        <h3>{{ t('选择节点', 'Choose server') }}</h3>
        <button v-for="card in selected" :key="card.key" class="clusterItem" @click="open(card.row)">
          <Flag :row="card.row" /><span>{{ card.city }}</span>
          <span class="tag" :class="card.health"><i class="dot"></i>{{ uptime(card.row) }}</span>
        </button>
      </div>
    </dialog>
  </div>
</template>
