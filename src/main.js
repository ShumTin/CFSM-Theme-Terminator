import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router/index.js'
import { createMonitor, monitorKey } from './composables/useMonitor.js'
import { createTheme, themeKey } from './composables/useTheme.js'
import { selectSegment } from './utils/motion'
import Icon from './components/Icon.vue'
import './styles/base.css'
import './styles/small.css'
import './styles/list.css'
import './styles/regions.css'
import './styles/detail.css'
import './styles/overview.css'
import './styles/settings.css'
import './styles/light.css'
import './styles/motion.css'
import './styles/theme.css'
import './styles/locations.css'

function syncPill(element, binding) {
  selectSegment(element, button => button.dataset.value === String(binding.value))
}

async function bootstrap() {
  const app = createApp(App)
  const monitor = createMonitor()
  app.provide(monitorKey, monitor)
  app.provide(themeKey, createTheme(monitor))
  app.component('Icon', Icon)
  app.directive('segment', { mounted: syncPill, updated: syncPill })
  app.use(router)
  await router.isReady()
  app.mount('#app')
}

bootstrap().catch(error => {
  const alert = document.getElementById('bootError')
  alert.hidden = false
  console.error(error)
})
