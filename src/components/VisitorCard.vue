<script setup>
import { computed, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import { backdropClick } from '../composables/useOutsideClick'
import { regionName } from '../utils/format.js'
import { browserName, systemName, visitorNetwork } from '../utils/visitor'

const trigger = ref()
const details = ref()
const backdrop = backdropClick(close)
const expanded = ref(false)
const network = ref()
const browser = browserName(navigator.userAgent)
const system = systemName(navigator.userAgent, navigator.maxTouchPoints)
const device = ['Android', 'iOS', 'iPadOS'].includes(system) ? 'Smartphone' : 'Monitor'
const narrow = matchMedia('(max-width: 760px)')
const region = computed(() => network.value?.region ? regionName(network.value.region, 'en') : '')
const place = computed(() => network.value?.city || region.value)
const locationName = computed(() => [...new Set([network.value?.city, region.value].filter(Boolean))].join(', '))
const visitDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Shanghai', dateStyle: 'long'
}).format(performance.timeOrigin)

// 首页会被缓存，只有欢迎栏实际进入视口时才需要访客信息。
const observer = new IntersectionObserver(async entries => {
  if (!entries.at(-1)?.isIntersecting) return
  observer.disconnect()
  network.value = await visitorNetwork()
})

function close() {
  details.value?.close()
  expanded.value = false
  document.removeEventListener('pointerdown', dismiss, true)
  document.removeEventListener('focusin', dismiss)
  window.removeEventListener('resize', close)
  narrow.removeEventListener('change', close)
}

function dismiss(event) {
  if (!trigger.value.contains(event.target) && !details.value.contains(event.target)) close()
}

function showPopover() {
  const panel = details.value
  const rect = trigger.value.getBoundingClientRect()
  // 先定位再打开，避免浏览器聚焦关闭按钮时滚动到页面末尾。
  const top = Math.min(rect.bottom + 8, innerHeight / 2)
  panel.style.setProperty('--visitor-left', rect.left + 'px')
  panel.style.setProperty('--visitor-width', rect.width + 'px')
  panel.style.setProperty('--visitor-top', top + window.scrollY + 'px')
  panel.style.setProperty('--visitor-height', innerHeight - top - 8 + 'px')
  panel.show()
  document.addEventListener('pointerdown', dismiss, true)
  document.addEventListener('focusin', dismiss)
  window.addEventListener('resize', close)
}

function toggle() {
  if (details.value.open) return close()
  if (narrow.matches) {
    details.value.showModal()
    narrow.addEventListener('change', close)
  } else showPopover()
  expanded.value = true
}

onMounted(() => observer.observe(trigger.value))
onDeactivated(close)
onBeforeUnmount(() => {
  observer.disconnect()
  close()
})
</script>

<template>
  <aside id="visitorCard" class="statBlock" lang="en" aria-label="Visitor info">
    <button ref="trigger" class="visitorSummary" aria-haspopup="dialog" aria-controls="visitorInfo"
            :aria-expanded="expanded" @click="toggle" @keydown.esc="close">
      <i class="visitorAvatar"><Icon name="UserRound" /></i>
      <span class="visitorText">
        <strong>Welcome<template v-if="place">, friend from <b>{{ place }}</b></template>!</strong>
        <span class="visitorMeta">
          <span><Icon :name="device" />{{ system }}</span>
          <span><Icon name="Globe" />{{ browser }}</span>
          <span v-if="network?.organization"><Icon name="Shield" /><span>{{ network.organization }}</span></span>
        </span>
      </span>
      <Icon name="ChevronRight" />
    </button>
    <Teleport to="body">
      <dialog id="visitorInfo" ref="details" lang="en" aria-labelledby="visitorTitle"
              @cancel.prevent="close" v-on="backdrop" @keydown.stop @keydown.esc.prevent="close">
        <div class="visitorBody">
          <div class="visitorHead">
            <div>
              <h3 id="visitorTitle">Visitor details</h3>
              <small v-if="locationName">{{ locationName }}</small>
            </div>
            <button class="iconbutton" aria-label="Close visitor details" @click="close"><Icon name="X" /></button>
          </div>
          <dl>
            <div><dt><Icon :name="device" />System</dt><dd>{{ system }}</dd></div>
            <div><dt><Icon name="Globe" />Browser</dt><dd>{{ browser }}</dd></div>
            <div v-if="network?.ip" class="visitorIp">
              <dt><Icon name="MapPin" />IP address</dt>
              <dd><template v-for="(part, i) in network.ip.split(':')" :key="i"><template v-if="i">:<wbr></template>{{ part }}</template></dd>
            </div>
            <div v-if="network?.organization" class="visitorOrg"><dt><Icon name="Shield" />Network</dt><dd>{{ network.organization }}</dd></div>
            <div><dt><Icon name="Clock" />Date</dt><dd>{{ visitDate }}</dd></div>
          </dl>
        </div>
      </dialog>
    </Teleport>
  </aside>
</template>
