<script setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, shallowReactive, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useTheme } from '../composables/useTheme.js'
import { backdropClick } from '../composables/useOutsideClick'
import { Planet, initial } from '../utils/earth'
import { afterPageIdle } from '../utils/idle'
import { markerPoints, placeMarkers } from '../utils/labels'
import { hubLinks, nearestLinks } from '../utils/mapLinks'
import { regionLabel } from '../utils/regionOptions'
import { regionCenter, serversByRegion } from '../utils/regionView'
import { serverLink } from '../router/index.js'
import { delayLabel, uptime } from '../utils/format.js'
import { t } from '../utils/language.js'
import preview from '../assets/earth-preview.webp'
import Flag from './Flag.vue'

const props = defineProps({
  cards: { type: /** @type {import('../composables/useServerCardData.js').ServerCardsProp} */ (Array), required: true },
  filtered: { type: /** @type {import('vue').PropType<Set<string>>} */ (Set), required: true }
})
const router = useRouter()
const { color, options, setOption } = useTheme()
const projection = ref(options.projection)
const unfolding = ref(false)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const space = ref()
const stage = ref()
const pins = ref()
const links = shallowRef([])
const hub = shallowRef()
const picker = ref()
const backdrop = backdropClick(() => picker.value.close())
const back = ref()
const region = shallowRef()
const zooming = ref(false)
const revealAt = 0.72
const failed = ref(false)
const regions = computed(() => serversByRegion(props.cards))
const neighbours = shallowReactive(new Map())
const selected = computed(() => region.value ? members(region.value.codes) : [])
const regionName = computed(() => region.value && areaName(region.value.codes))

function members(codes) {
  return codes.flatMap(code => regions.value.get(code) || [])
}
function areaName(codes) {
  return codes.map(regionLabel).join(' · ')
}

function warning(card) {
  return card.cpu >= 80 || card.mem >= 80 || card.disk >= 80
}
function serverMarker(card) {
  const description = card.row.online ? card.delay === false ? '' : delayLabel(card.delay) : t('离线', 'Offline')
  return { key: card.key, count: 1, name: card.city, description, offline: !card.row.online,
    warning: warning(card), matches: props.filtered.has(card.key) }
}
const markers = computed(() => {
  if (region.value) return selected.value.map(card => ({ ...card.location, ...serverMarker(card) }))
  const points = []
  for (const [code, cards] of regions.value) {
    const point = regionCenter(cards.map(card => card.location))
    const codes = neighbours.get(code)
    if (cards.length === 1 && !codes) {
      points.push({ ...point, ...serverMarker(cards[0]), key: code })
      continue
    }
    const group = codes ? members(codes) : cards
    const online = group.filter(card => card.row.online).length
    points.push({ ...point, key: code, count: cards.length, name: codes ? areaName(codes) : regionLabel(code),
      description: online + '/' + group.length + ' ' + t('在线', 'Online'), offline: cards.some(card => !card.row.online),
      warning: cards.some(warning), matches: cards.some(card => props.filtered.has(card.key)) })
  }
  return points
})
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
const elements = shallowReactive(new Map())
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
let previewRequest
let textures
let cancelIdle
let focus = ''
let frame = 0, previous = 0, resume = 0, queued = 0, zoomFrame = 0
let turnFrame = 0, turnTime = 0
let due = 0, settle = 0
let rate = 30, sampleStart = 0, samples = 0, stable = 0
let layout

function setPin(key, el) {
  if (el) elements.set(key, el)
  else elements.delete(key)
}

// 只在相邻地区合并或拆开时更新标签，避免地球自转时逐帧触发组件渲染。
function syncNeighbours(groups) {
  for (const [code, codes] of groups) {
    const old = neighbours.get(code)
    if (codes.length === 1) {
      if (old) neighbours.delete(code)
    } else if (!old || old.length !== codes.length || old.some((key, i) => key !== codes[i])) {
      neighbours.set(code, codes)
    }
  }
}

function position() {
  if (disposed || !active || !stage.value || !(stage.value.dataset.ready || planet.mode === 'map')) return
  if (unfolding.value && planet.unfold > .14 && planet.unfold < .76) {
    // 中途只移动圆点。接近地图时提前排好标签和连线，让它们跟随陆地一起落位。
    const { clientWidth: w, clientHeight: h } = stage.value
    const points = markerPoints(planet, boundMarkers.value, w, h)
    for (const { pin, x, y, depth } of points) {
      const opacity = Math.min(depth, Math.min(x, w - x, y, h - y) / 16)
      pin.hidden = opacity <= 0
      pin.style.opacity = opacity > 0 && opacity < 1 ? String(opacity) : ''
      pin.style.translate = x + 'px ' + y + 'px'
    }
    return
  }
  if (planet.region && planet.region.progress <= revealAt) return
  layout = placeMarkers(planet, stage.value, boundMarkers.value, region.value ? 'auto' : options.labels, focus, layout)
  if (!region.value) syncNeighbours(layout.groups)
  if (planet.mode === 'map') {
    hub.value = !region.value && options.mapHub && planet.locate(options.mapHub)
    links.value = hub.value ? hubLinks(hub.value, layout.locations) : nearestLinks(layout.locations)
  }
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
  const showing = active && !disposed && visible && !document.hidden && !picker.value?.open && !unfolding.value
  pins.value?.classList.toggle('flowing', showing && planet.mode === 'map')
  const enabled = showing && !region.value && options.auto_rotate && planet.mode === 'globe' && stage.value.dataset.ready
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
  const point = card.location
  if (!point) return
  if (unfolding.value) finishProjection()
  if (region.value && (zooming.value || !region.value.codes.includes(point.code))) clearRegion()
  if (!region.value && regions.value.get(point.code)?.length > 1) expandRegion([point.code])
  focus = region.value ? card.key : point.code
  if (planet.mode === 'globe' && !region.value) planet.focus(point)
  planet.paint()
  rest()
  stage.value.scrollIntoView({ block: 'center', behavior: 'smooth' })
}
function startDrag(event) {
  if (drag || unfolding.value || region.value || planet.mode === 'map' || event.button !== 0 || !event.isPrimary) return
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
  if (event.pointerType === 'touch' && document.querySelector('.headPanel') && Math.abs(dy) > Math.abs(dx)) return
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
function animateRegion(target, finish) {
  cancelAnimationFrame(zoomFrame)
  const start = performance.now()
  const from = planet.region.progress
  const duration = reduced.matches ? 0 : 480 * Math.abs(target - from)
  zooming.value = true
  function tick(now) {
    const t = duration ? clamp((now - start) / duration, 0, 1) : 1
    planet.region.progress = from + (target - from) * t * t * (3 - 2 * t)
    // 圆点拉开后再显示标签，避免过渡中短暂出现错误的分组数量。
    pins.value.style.opacity = String(clamp((planet.region.progress - revealAt) / (1 - revealAt), 0, 1))
    planet.paint()
    if (t < 1) zoomFrame = requestAnimationFrame(tick)
    else {
      zoomFrame = 0
      zooming.value = false
      finish?.()
    }
  }
  tick(start)
}
function clearRegion() {
  cancelAnimationFrame(zoomFrame)
  zoomFrame = 0
  zooming.value = false
  pins.value.style.removeProperty('opacity')
  planet.region = undefined
  region.value = undefined
  layout = undefined
  focus = ''
  picker.value?.close()
}
function overview() {
  if (!region.value || picker.value?.open) return
  if (unfolding.value) finishProjection()
  const code = region.value.codes[0]
  animateRegion(0, () => {
    clearRegion()
    rest()
    nextTick(() => elements.get(code)?.focus({ preventScroll: true }))
  })
}
function escapeRegion(event) {
  if (event.key !== 'Escape' || !region.value || !active || !visible || event.defaultPrevented) return
  if (event.target !== document.body && !event.target.closest('#space')) return
  if (!document.querySelector('dialog[open],#sortMenu:not([hidden])')) overview()
}
function choose(marker) {
  if (zooming.value || unfolding.value) return
  const keys = layout?.groups.get(marker.key) || [marker.key]
  if (region.value) {
    if (keys.length > 1) return showPicker()
    const card = selected.value.find(item => item.key === marker.key)
    if (card) open(card.row)
    return
  }
  const cards = regions.value.get(marker.key)
  if (!cards?.length) return
  if (keys.length === 1 && cards.length === 1) return open(cards[0].row)
  expandRegion(keys)
}
function expandRegion(codes) {
  clearTimeout(resume)
  resume = 0
  focus = ''
  region.value = { codes }
  const points = selected.value.map(card => card.location)
  planet.region = { ...regionCenter(points), points, progress: 0 }
  sync()
  nextTick(() => {
    if (!region.value || disposed) return
    back.value?.focus({ preventScroll: true })
    animateRegion(1)
  })
}
function showPicker() {
  picker.value.showModal()
  sync()
}
function open(row) {
  picker.value.close()
  router.push(serverLink(row))
}

function canPrepare() {
  return active && !disposed && visible && !document.hidden && !unfolding.value && planet.mode === options.projection
}
async function loadGlobe() {
  if (!stage.value.dataset.ready) await (previewRequest ??= loadPreview())
  if (!canPrepare()) return
  if (planet.mode === 'map' && stage.value.dataset.ready === 'preview') {
    // 高清图片还在路上时，用户也能从已经预热的首帧开始切换。
    await planet.prepareUnfold().catch(() => false)
    if (!canPrepare()) return
  }
  try {
    await (textures ??= planet.load())
    if (disposed) return
    if (planet.theme === 'dark') await planet.refineNight()
    failed.value = false
    sync()
  } catch {
    if (disposed) return
    if (stage.value.dataset.ready !== 'yes') textures = undefined
    if (planet.mode === 'globe') failed.value = true
  }
}
function cancelPreload() {
  cancelIdle?.()
  cancelIdle = undefined
}
// 先保证所选视图可用。预加载与点击共用请求，首屏地图不会因为地球贴图到达而换画布。
async function prepareViews() {
  cancelPreload()
  if (!canPrepare()) return
  const { mode, theme } = planet
  const current = () => canPrepare() && planet.mode === mode && planet.theme === theme
  if (mode === 'map') await planet.loadMap()
  else await loadGlobe()
  if (!current() || cancelIdle) return
  cancelIdle = afterPageIdle(async () => {
    cancelIdle = undefined
    if (!current()) return
    if (mode === 'map') await loadGlobe()
    if (current() && stage.value.dataset.ready) await planet.prepareUnfold().catch(() => false)
  })
}
function refresh() {
  if (unfolding.value && (!visible || document.hidden)) finishProjection()
  sync()
  void prepareViews()
}
async function loadPreview() {
  const img = new Image()
  img.fetchPriority = options.projection === 'globe' ? 'high' : 'low'
  img.src = preview
  try {
    await img.decode()
    if (disposed) return
    planet.preview(img)
  } catch {
    previewRequest = undefined
    if (options.projection === 'globe') failed.value = true
  }
  sync()
}
watch([markers, () => options.labels, () => options.mapHub, () => options.font_style], position, { flush: 'post' })
watch(selected, cards => {
  if (!region.value) return
  if (!cards.length) {
    clearRegion()
    planet.paint()
    sync()
    return
  }
  // 指标推送只更新标签，成员坐标变化时才重新取景。
  const previous = planet.region.points
  if (cards.length === previous.length && cards.every(({ location }, i) =>
    location.lat === previous[i].lat && location.lon === previous[i].lon)) return
  const points = cards.map(card => card.location)
  planet.region = { ...regionCenter(points), points, progress: planet.region.progress }
  planet.paint()
})
watch(() => options.auto_rotate, sync)
function finishProjection() {
  cancelAnimationFrame(turnFrame)
  turnFrame = 0
  unfolding.value = false
  planet.finishUnfold()
  space.value.style.removeProperty('--unfold')
  projection.value = planet.mode = options.projection
  layout = undefined
  nextTick(() => {
    if (disposed || !active) return
    planet.paint()
    refresh()
  })
}
function turn(now) {
  const duration = 840
  const direction = options.projection === 'map' ? 1 : -1
  const step = clamp(now - turnTime, 0, 48) / duration
  if (!step) {
    turnFrame = requestAnimationFrame(turn)
    return
  }
  turnTime = now
  const progress = planet.unfold + direction * step
  if (reduced.matches || (direction > 0 ? progress >= 1 : progress <= 0)) return finishProjection()
  planet.unfold = progress
  projection.value = planet.mode = progress >= .5 ? 'map' : 'globe'
  space.value.style.setProperty('--unfold', String(progress))
  planet.paint()
  turnFrame = requestAnimationFrame(turn)
}
// 首次切换先等另一面的贴图就绪。连续点击只改变时间轴方向，不重建画面。
watch([() => options.projection, zooming], async ([mode, moving], _, onCleanup) => {
  if (moving || unfolding.value || mode === projection.value) return
  cancelPreload()
  pausedAfterDrag = false
  endDrag()
  if (!visible || !active || document.hidden || reduced.matches || !stage.value.firstChild) return finishProjection()
  let cancelled = false
  onCleanup(() => { cancelled = true })
  if (!stage.value.dataset.ready) await (previewRequest ??= loadPreview())
  if (cancelled || disposed) return
  const ready = stage.value.dataset.ready && await planet.prepareUnfold().catch(() => false)
  if (cancelled || disposed) return
  if (!ready || !active || !visible || document.hidden || reduced.matches) return finishProjection()
  planet.unfold = mode === 'map' ? 0 : 1
  unfolding.value = true
  sync()
  turnTime = performance.now()
  turnFrame = requestAnimationFrame(turn)
}, { flush: 'post' })
watch(color, value => {
  if (unfolding.value) finishProjection()
  planet.theme = value
  planet.paint()
  void prepareViews()
})
onMounted(() => {
  planet = new Planet(stage.value, position)
  planet.theme = color.value
  planet.mode = options.projection
  resize = new ResizeObserver(() => { if (active && !unfolding.value) planet.paint() })
  resize.observe(stage.value)
  intersection = new IntersectionObserver(entries => {
    // 快速滚出再返回时，同一批通知可能同时包含离开和进入视口。
    visible = entries.at(-1)?.isIntersecting
    refresh()
  })
  intersection.observe(stage.value)
  // 等宽字体加载后延迟读数可能变宽，静止的地图也需重新避让。
  document.fonts.addEventListener('loadingdone', position)
  document.addEventListener('keydown', escapeRegion)
  document.addEventListener('visibilitychange', refresh)
  if (planet.mode === 'map') planet.paint()
  else void (previewRequest ??= loadPreview())
})
onDeactivated(() => {
  active = false
  cancelPreload()
  if (unfolding.value) finishProjection()
  hovering = false
  pausedAfterDrag = false
  clearTimeout(settle)
  endDrag()
  sync()
})
onActivated(() => { active = true; planet.paint(); refresh() })
onBeforeUnmount(() => {
  disposed = true
  cancelPreload()
  cancelAnimationFrame(turnFrame)
  cancelAnimationFrame(zoomFrame)
  sync()
  endDrag()
  clearTimeout(resume)
  clearTimeout(settle)
  planet.dispose()
  resize.disconnect()
  intersection.disconnect()
  document.fonts.removeEventListener('loadingdone', position)
  document.removeEventListener('keydown', escapeRegion)
  document.removeEventListener('visibilitychange', refresh)
})
defineExpose({ locate })
</script>

<template>
  <div id="space" ref="space" :class="{ flat: projection === 'map', expanded: region, unfolding }">
    <div id="earth" ref="stage" role="img" :aria-label="t('节点分布', 'Location')" @pointerdown="startDrag" @pointermove="move" @lostpointercapture="release" @pointerleave="leave"></div>
    <div v-if="region" class="regionNav">
      <button ref="back" class="regionBack" @click="overview"><Icon name="ArrowLeft" />{{ t('返回', 'Back') }}</button>
      <button class="regionList" aria-haspopup="dialog" :aria-label="regionName + ' ' + t('查看 {n} 个节点', 'View {n} servers').replace('{n}', selected.length)" @click="showPicker">
        <span>{{ regionName }}</span><b>{{ selected.length }}</b><Icon name="List" />
      </button>
    </div>
    <div id="pins" ref="pins" :inert="zooming || unfolding" @pointerenter="enter" @pointerleave="leave" @focusin="sync" @focusout="nextTick(sync)">
      <svg v-if="projection === 'map' && links.length" class="mapLinks" aria-hidden="true" width="100%" height="100%" fill="none" stroke-linecap="round">
        <g v-for="(link, index) in links" :key="link.key" :class="link.state">
          <path class="mapGlow" :d="link.path" />
          <path class="mapRoute" :d="link.path" />
          <path v-if="link.state !== 'down'" class="mapPulse" :d="link.path" pathLength="100" :style="{ animationDelay: index * -1.13 + 's' }" />
        </g>
        <rect v-if="hub" class="mapHub" :x="hub.x - 4" :y="hub.y - 4" width="8" height="8" rx="1" />
      </svg>
      <button v-for="marker in markers" :key="marker.key" :ref="el => setPin(marker.key, el)"
              class="pin" :class="marker.offline ? 'down' : 'ok'" :aria-label="marker.name + ' ' + marker.description" @click="choose(marker)">
        <span class="leader"></span><i class="dot"></i>
        <span class="pinlabel"><span>{{ marker.name }}</span><b v-if="marker.description">{{ marker.description }}</b></span>
      </button>
    </div>
    <div v-segment="options.projection" class="modes" role="group" :aria-label="t('节点分布', 'Location')">
      <button data-value="globe" :aria-label="t('地球', 'Globe')" @click="setOption('projection', 'globe')"><Icon name="Globe" /></button>
      <button data-value="map" :aria-label="t('地图', 'Map')" @click="setOption('projection', 'map')"><Icon name="Map" /></button>
    </div>
    <div v-if="!region" id="tools" :inert="unfolding">
      <button id="reset" :aria-label="t('恢复初始视角', 'Reset view')" @click="reset"><Icon name="LocateFixed" /></button>
      <button id="in" :aria-label="t('放大', 'Zoom in')" @click="zoom(0.2)"><Icon name="Plus" /></button>
      <button id="out" :aria-label="t('缩小', 'Zoom out')" @click="zoom(-0.2)"><Icon name="Minus" /></button>
    </div>
    <span v-if="failed && options.projection === 'globe'" class="textureError" role="alert">{{ t('地球贴图加载失败', 'Globe texture failed to load') }}</span>
    <dialog ref="picker" class="challenge clusterPicker" aria-labelledby="clusterTitle" @close="rest()" v-on="backdrop">
      <div>
        <button class="close iconbutton" :aria-label="t('关闭', 'Close')" @click="picker.close()"><Icon name="X" /></button>
        <h3 id="clusterTitle">{{ t('选择节点', 'Choose server') }} · {{ selected.length }}</h3>
        <button v-for="card in selected" :key="card.key" class="clusterItem" @click="open(card.row)">
          <Flag :row="card.row" /><span :title="card.city">{{ card.city }}</span>
          <span class="tag" :class="card.health"><i class="dot"></i>{{ uptime(card.row) }}</span>
        </button>
      </div>
    </dialog>
  </div>
</template>
