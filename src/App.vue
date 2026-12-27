<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMonitor } from './composables/useMonitor.js'
import { useTheme } from './composables/useTheme.js'
import { challenge } from './composables/useChallenge.js'
import { useOutsideClick } from './composables/useOutsideClick'
import { routeTarget } from './router/index.js'
import { adminPath } from './utils/config.js'
import { bindHints } from './utils/hints'
import { t } from './utils/language.js'
import logo from './assets/sun.svg'
import Challenge from './components/Challenge.vue'
import Settings from './components/Settings.vue'
import LocationEditor from './components/LocationEditor.vue'
import SiteNotice from './components/SiteNotice.vue'
import AssetIcon from './components/AssetIcon.vue'

const route = useRoute()
const router = useRouter()
const monitor = useMonitor()
const theme = useTheme()
const { source, sources } = monitor
const { title, color, options, setOption } = theme
const slogan = computed(() => options.slogan?.trim())
const { editing } = theme.locations
const homeButton = ref()
const showBackToTop = ref(false)
const settingsOpen = ref(false)
const target = computed(() => routeTarget(route, sources.length))
const sites = computed(monitor.forPage)

const topObserver = new IntersectionObserver(entries => {
  showBackToTop.value = !entries.at(-1).isIntersecting
}, { rootMargin: '256px 0px 0px' })

function backToTop() {
  homeButton.value.focus({ preventScroll: true })
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' })
}

function escape(event) {
  if (event.key !== 'Escape' || !settingsOpen.value) return
  document.getElementById('prefs')?.focus({ preventScroll: true })
  settingsOpen.value = false
}

useOutsideClick(settingsOpen, event => !event.target.closest('#panel,#prefs'), () => { settingsOpen.value = false })

function home() {
  if (route.name === 'home') backToTop()
  else router.push({ name: 'home' })
}

watch(target, value => {
  settingsOpen.value = false
  theme.locations.close()
  document.body.dataset.tab = value?.page === 'server' ? 'detail' : 'overview'
  monitor.navigate(value)
}, { immediate: true })

onMounted(() => {
  document.addEventListener('keydown', escape)
  topObserver.observe(homeButton.value)
  const hints = bindHints()
  watch([monitor.rows, monitor.detail, route], () => nextTick(hints.refresh))
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', escape)
  topObserver.disconnect()
  monitor.destroy()
  theme.destroy()
})
</script>

<template>
  <header>
    <div class="wrap head">
      <button id="home" ref="homeButton" class="logo" :aria-label="t('首页', 'Home')" @click="home">
        <AssetIcon :src="logo" fallback="Sun" width="20" height="18" /><span>{{ title }}</span>
      </button>
      <div v-if="slogan" id="sloganBar" class="sloganBar">
        <p class="sloganText"><i class="sloganLine" aria-hidden="true"></i><span>{{ slogan }}</span><i class="sloganLine" aria-hidden="true"></i></p>
      </div>
      <div class="headright">
        <a id="adminEntry" class="iconbutton" :href="source.origin + adminPath"
           :title="t('进入后台', 'Admin')" :aria-label="t('进入后台', 'Admin')"><Icon name="LogIn" /></a>
        <button id="themeToggle" class="iconbutton" :aria-label="t('切换主题', 'Toggle theme')" :disabled="!source.config"
                :title="t('切换主题', 'Toggle theme')" @click="setOption('theme', color === 'dark' ? 'light' : 'dark')">
          <Icon name="Sun" /><Icon name="Moon" />
        </button>
        <button id="prefs" class="iconbutton" :title="t('显示设置', 'Preferences')" :aria-label="t('显示设置', 'Preferences')"
                :disabled="!source.config" :aria-expanded="settingsOpen" aria-haspopup="dialog" aria-controls="panel" @click="settingsOpen = !settingsOpen">
          <Icon name="Settings2" />
        </button>
      </div>
      <dialog v-if="settingsOpen" id="panel" open class="headPanel" aria-labelledby="panelTitle">
        <button class="close iconbutton" :aria-label="t('关闭', 'Close')" @click="settingsOpen = false"><Icon name="X" /></button>
        <Settings @close="settingsOpen = false" />
      </dialog>
    </div>
  </header>
  <main>
    <div v-if="!target" class="wrap emptyState" role="alert">
      {{ t('页面不存在', 'Page not found') }}
      <button class="textAction" @click="home">{{ t('回到概览', 'Overview') }}</button>
    </div>
    <SiteNotice v-for="site in sites" :key="site.index" :site="site" />
    <RouterView v-slot="{ Component }">
      <KeepAlive include="Dashboard">
        <component :is="Component" v-if="target" />
      </KeepAlive>
    </RouterView>
  </main>
  <footer class="wrap">
    <a href="https://github.com/huilang-me/CF-Server-Monitor/" :title="source.config?.version" target="_blank" rel="noopener noreferrer">Powered by CF Server Monitor</a>
  </footer>
  <button v-if="showBackToTop" id="backToTop" :aria-label="t('返回顶部', 'Back to top')"
          :title="t('返回顶部', 'Back to top')" @click="backToTop"><Icon name="ArrowUp" /></button>
  <LocationEditor v-if="editing" />
  <Challenge v-if="challenge" :key="challenge.key + challenge.host" :item="challenge" />
  <div id="cardTip" role="tooltip" hidden></div>
</template>
