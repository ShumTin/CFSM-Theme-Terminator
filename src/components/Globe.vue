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
const canvas = ref()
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
let planet, resize, intersection, drag
let visible = false
let active = true
let hovering = false
let disposed = false
let previewDone = false
let textures
let focus = ''
let frame = 0, previous = 0, resume = 0, queued = 0
let groups = new Map()

function setPin(key, el) {
  if (el) elements.set(key, el)
  else elements.delete(key)
}

function position() {
  if (disposed || !active || !canvas.value || !(canvas.value.dataset.ready || planet.mode === 'map')) return
  const data = []
  for (const marker of markers.value) {
    const pin = elements.get(marker.key)
    if (!pin) continue
    pin.classList.toggle('ok', !marker.offline)
    pin.classList.toggle('down', marker.offline)
    data.push({ ...marker, pin })
  }
  groups = placeMarkers(planet, canvas.value, data, options.labels, focus)
}

function step(now) {
  const elapsed = now - previous
  if (elapsed >= 60) {
    planet.rotate(Math.min(elapsed, 120) / 1000)
    previous = now
  }
  frame = requestAnimationFrame(step)
}

function sync() {
  const enabled = active && !disposed && visible && !document.hidden && options.auto_rotate &&
    planet.mode === 'globe' && canvas.value.dataset.ready && !picker.value?.open
  if (!enabled || drag || hovering || resume || pins.value?.querySelector(':focus-visible')) {
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
      if (active && visible && !document.hidden && !drag && !disposed) planet.paint()
    }
    return
  }
  if (!frame) {
    previous = performance.now()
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
  canvas.value.scrollIntoView({ block: 'center', behavior: 'smooth' })
}
function startDrag(event) {
  if (planet.mode === 'map' || event.button !== 0 || !event.isPrimary) return
  canvas.value.setPointerCapture(event.pointerId)
  drag = { x: event.clientX, y: event.clientY, lon: planet.camera.lon, lat: planet.camera.lat, id: event.pointerId }
  sync()
}
function move(event) {
  if (!drag || drag.id !== event.pointerId) return
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (event.pointerType === 'touch' && document.querySelector('#panel[open]') && Math.abs(dy) > Math.abs(dx)) return
  const scale = 115 / (canvas.value.clientHeight * planet.camera.zoom)
  planet.camera.lon = (drag.lon - dx * scale) % 360
  planet.camera.lat = clamp(drag.lat + dy * scale, -85, 85)
  focus = ''
  if (!queued) queued = requestAnimationFrame(() => { queued = 0; planet.move() })
}
function release() {
  drag = null
  rest(800)
}
function enter(event) {
  if (event.pointerType !== 'touch') { hovering = true; sync() }
}
function leave() {
  hovering = false
  sync()
}
function choose(key) {
  selection.value = groups.get(key) || [key]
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
  planet.mode = mode
  planet.paint()
  refresh()
  reveal(canvas.value)
  reveal(pins.value)
}, { flush: 'post' })
watch(color, value => {
  planet.theme = value
  planet.paint()
  if (value === 'dark') void refine()
})
onMounted(() => {
  planet = new Planet(canvas.value, position)
  planet.theme = color.value
  planet.mode = options.projection
  resize = new ResizeObserver(() => { if (active) planet.paint() })
  resize.observe(canvas.value)
  intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh() })
  intersection.observe(canvas.value)
  document.addEventListener('visibilitychange', refresh)
  if (planet.mode === 'map') planet.paint()
  void loadPreview()
})
onDeactivated(() => { active = false; hovering = false; sync(); planet.stop() })
onActivated(() => { active = true; planet.paint(); refresh() })
onBeforeUnmount(() => {
  disposed = true
  sync()
  cancelAnimationFrame(queued)
  clearTimeout(resume)
  planet.stop()
  resize.disconnect()
  intersection.disconnect()
  document.removeEventListener('visibilitychange', refresh)
})
defineExpose({ locate })
</script>

<template>
  <div id="space" :class="{ flat: options.projection === 'map' }">
    <canvas id="earth" ref="canvas" :aria-label="t('节点分布', 'Location')" @pointerdown="startDrag" @pointermove="move" @lostpointercapture="release"></canvas>
    <div id="pins" ref="pins" @pointerenter="enter" @pointerleave="leave" @focusin="sync" @focusout="nextTick(sync)">
      <button v-for="marker in markers" :key="marker.key" :ref="el => setPin(marker.key, el)"
              class="pin" :aria-label="marker.name + ' ' + marker.description" @click="choose(marker.key)">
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
