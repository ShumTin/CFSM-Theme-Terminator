<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { regionName } from '../utils/format.js'
import { browserName, systemName, visitorNetwork } from '../utils/visitor'

const card = ref()
const network = ref()
const browser = browserName(navigator.userAgent)
const system = systemName(navigator.userAgent, navigator.maxTouchPoints)
const mobile = ['Android', 'iOS', 'iPadOS'].includes(system)
const region = computed(() => network.value?.region ? regionName(network.value.region, 'en') : '')
const greeting = computed(() => {
  const place = network.value?.city || region.value
  return place ? 'Welcome from ' + place + '!' : 'Welcome!'
})
const visitDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Shanghai', dateStyle: 'long'
}).format(performance.timeOrigin)
// 正文两侧有足够留白时才自动展开。
const wide = matchMedia('(min-width: 1880px)')
const expanded = ref(wide.matches)

function resize() {
  expanded.value = wide.matches
}
function dismiss(event) {
  if (!wide.matches && !card.value.contains(event.target)) expanded.value = false
}
watch(expanded, async open => {
  if (open) network.value = await visitorNetwork()
}, { immediate: true })
onMounted(() => {
  wide.addEventListener('change', resize)
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
})
onBeforeUnmount(() => {
  wide.removeEventListener('change', resize)
  document.removeEventListener('pointerdown', dismiss)
  document.removeEventListener('focusin', dismiss)
})
</script>

<template>
  <aside id="visitorCard" ref="card" lang="en" :class="{ expanded }" aria-label="Visitor info" @keydown.esc="expanded = false">
    <button :aria-label="expanded ? 'Close visitor card' : 'Visitor info'" :aria-expanded="expanded" @click="expanded = !expanded">
      <Icon :name="expanded ? 'X' : 'UserRound'" />
    </button>
    <div v-if="expanded" id="visitorInfo">
      <div class="visitorHead">
        <i><Icon name="UserRound" /></i>
        <div>
          <strong>Visitor</strong>
          <small v-if="region">{{ region }}</small>
        </div>
      </div>
      <p>{{ greeting }}</p>
      <ul>
        <li><Icon :name="mobile ? 'Smartphone' : 'Monitor'" />{{ system }}</li>
        <li><Icon name="Globe" />{{ browser === '—' ? browser : browser + ' Browser' }}</li>
        <li v-if="network?.ip" class="visitorIp">
          <Icon name="MapPin" />
          <span><template v-for="(part, i) in network.ip.split(':')" :key="i"><template v-if="i">:<wbr></template>{{ part }}</template></span>
        </li>
        <li v-if="network?.organization" class="visitorOrg"><Icon name="Shield" /><span>{{ network.organization }}</span></li>
        <li><Icon name="Clock" />{{ visitDate }}</li>
      </ul>
    </div>
  </aside>
</template>
