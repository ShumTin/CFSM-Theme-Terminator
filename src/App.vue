<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMonitor } from './composables/useMonitor.js'
import { useTheme } from './composables/useTheme.js'
import { challenge } from './composables/useChallenge.js'
import { routeTarget, serverLink } from './router/index.js'
import { adminPath } from './utils/config.js'
import { bindHints } from './utils/hints'
import { t } from './utils/language.js'
import { localTime } from './utils/format.js'
import { revealRoute } from './utils/motion'
import logo from './assets/sun.svg'
import Challenge from './components/Challenge.vue'
import Settings from './components/Settings.vue'
import SiteNotice from './components/SiteNotice.vue'
import VisitorCard from './components/VisitorCard.vue'
import Flag from './components/Flag.vue'

const route = useRoute()
const router = useRouter()
const monitor = useMonitor()
const theme = useTheme()
const { source, sources, events, active } = monitor
const { title, color, options, setOption } = theme
const settings = ref()
const incidents = ref(false)
const resources = ref(false)
const target = computed(() => routeTarget(route, sources.length))
const sites = computed(monitor.forPage)

function showEvents() {
  incidents.value = !incidents.value
  window.scrollTo(0, 0)
  nextTick(revealRoute)
}

function home() {
  incidents.value = false
  if (route.name === 'home') window.scrollTo({ top: 0, behavior: 'smooth' })
  else router.push({ name: 'home' })
}

function openEvent(row) {
  incidents.value = false
  router.push(serverLink(row))
}

function resourceError(event) {
  if (event.target?.tagName === 'IMG' || event.type === 'vite:preloadError') resources.value = true
}

watch(target, value => {
  settings.value?.close()
  incidents.value = false
  monitor.navigate(value)
}, { immediate: true })

watch([incidents, active], () => {
  document.body.dataset.tab = incidents.value ? 'incidents' : active.value?.page === 'server' ? 'detail' : 'overview'
}, { immediate: true })

window.addEventListener('error', resourceError, true)
window.addEventListener('vite:preloadError', resourceError)
onMounted(() => {
  const hints = bindHints()
  watch([monitor.rows, monitor.detail, route], () => nextTick(hints.refresh))
})
onBeforeUnmount(() => {
  monitor.destroy()
  theme.destroy()
  window.removeEventListener('error', resourceError, true)
  window.removeEventListener('vite:preloadError', resourceError)
})
</script>

<template>
  <header>
    <div class="wrap head">
      <button id="home" class="logo" :aria-label="t('首页', 'Home')" @click="home">
        <img :src="logo" alt="" width="20" height="18"><span>{{ title }}</span>
      </button>
      <div class="headright">
        <a id="adminEntry" class="iconbutton" :href="source.origin + adminPath"
           :title="t('进入后台', 'Admin')" :aria-label="t('进入后台', 'Admin')"><Icon name="LogIn" /></a>
        <button id="eventLog" class="iconbutton" :aria-expanded="incidents" aria-controls="records"
                :aria-label="t('事件记录', 'Events')" :title="t('事件记录', 'Events')" @click="showEvents"><Icon name="ListClock" /></button>
        <button id="themeToggle" class="iconbutton" :aria-label="t('切换主题', 'Toggle theme')" :disabled="!source.config"
                :title="t('切换主题', 'Toggle theme')" @click="setOption('theme', color === 'dark' ? 'light' : 'dark')">
          <Icon name="Sun" /><Icon name="Moon" />
        </button>
        <button id="prefs" class="iconbutton" :title="t('显示设置', 'Preferences')" :aria-label="t('显示设置', 'Preferences')"
                :disabled="!source.config" aria-haspopup="dialog" aria-controls="panel" @click="settings.toggle()">
          <Icon name="Settings2" />
        </button>
      </div>
    </div>
  </header>
  <main>
    <div v-if="resources" class="wrap notice" role="alert">{{ t('部分资源加载失败，请检查静态资源地址', 'Some assets failed to load. Check static asset paths.') }}</div>
    <div v-if="!target" class="wrap emptyState" role="alert">
      {{ t('页面不存在', 'Page not found') }}
      <button class="textAction" @click="home">{{ t('回到概览', 'Overview') }}</button>
    </div>
    <SiteNotice v-for="site in sites" :key="site.index" :site="site" />
    <div v-show="!incidents">
      <RouterView v-slot="{ Component }">
        <KeepAlive include="Dashboard">
          <component :is="Component" v-if="target" />
        </KeepAlive>
      </RouterView>
    </div>
    <section v-if="incidents" id="records" class="wrap">
      <div class="bar">
        <h2>{{ t('事件记录', 'Events') }} <span>{{ t('本次会话', 'This session') }}</span></h2>
        <button id="back" @click="showEvents"><Icon name="ArrowLeft" />{{ t('返回', 'Back') }}</button>
      </div>
      <div id="events">
        <p v-if="!events.length" class="emptyState">{{ t('暂无上下线事件', 'No status changes yet') }}</p>
        <button v-for="event in events" :key="event.row.key + ':' + event.time" class="record" @click="openEvent(event.row)">
          <span class="rowname"><Flag :row="event.row" />{{ event.row.name }}</span>
          <span class="tag" :class="event.row.online ? 'ok' : 'down'"><i class="dot"></i>{{ event.row.online ? t('上线', 'Online') : t('离线', 'Offline') }}</span>
          <time>{{ localTime(event.time) }}</time>
          <span class="jump">{{ t('查看节点', 'View server') }}<Icon name="ChevronRight" /></span>
        </button>
      </div>
    </section>
  </main>
  <footer class="wrap">
    <a href="https://github.com/huilang-me/CF-Server-Monitor/" :title="source.config?.version" target="_blank" rel="noopener noreferrer">Powered by CF Server Monitor</a>
  </footer>
  <VisitorCard v-if="target?.page === 'home' && !incidents && source.rows && options.show_visitor" />
  <Settings ref="settings" />
  <Challenge v-if="challenge" :key="challenge.key + challenge.host" :item="challenge" />
  <div id="cardTip" role="tooltip" hidden></div>
</template>
