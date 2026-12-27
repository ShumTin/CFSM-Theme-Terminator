import { computed, inject, reactive, toRefs, watch, watchEffect } from 'vue'
import { readLocal, writeLocal } from '../utils/config.js'
import { createThemeWriter, defaults, labelMode, readOptions, siteOptions, themeOptions } from '../utils/preferences.js'
import { language, languageFor } from '../utils/language.js'
import { noProbes } from '../utils/metrics.js'
import { hubLocation } from '../utils/mapLinks'
import { transitionTheme } from '../utils/motion'
import { createLocations } from './useLocations.js'

export const themeKey = Symbol('theme')
export const useTheme = () => inject(themeKey)

function localOptions(key) {
  try { return readOptions(JSON.parse(readLocal(key))) }
  catch { return {} }
}

function configuredBackground() {
  const address = document.querySelector('meta[name="backgroundImage"]')?.content
  if (!address) return
  try {
    const url = new URL(address, location.href)
    if (url.protocol === 'https:' || url.origin === location.origin) return url.href
  } catch {}
  console.warn('背景图地址无效，已使用默认背景')
}

function observeBackground() {
  const body = document.body
  const mobile = matchMedia('(max-width: 767px)')
  let pending

  async function sync() {
    // Worker 在桌面端设置 body 背景，手机端则使用固定的伪元素。
    const style = [getComputedStyle(body).backgroundImage, getComputedStyle(body, '::after').backgroundImage]
      .find(value => value && value !== 'none')
    body.classList.toggle('customBackground', !!style)
    const src = style ? /^url\("([^"]+)"\)$/.exec(style)?.[1] : configuredBackground()
    const image = src ? new Image() : null
    pending = image
    if (!image) return
    image.src = src
    const loaded = await image.decode().then(() => true, () => false)
    // 切换横竖屏后，旧壁纸的加载结果不能覆盖当前外观。
    if (pending !== image) return
    pending = null
    if (loaded && !style) body.style.backgroundImage = 'url(' + JSON.stringify(src) + ')'
    body.classList.toggle('customBackground', loaded)
  }

  // 让浏览器绘制背景和检查图片共用同一次加载，避免失效壁纸被重复请求。
  body.classList.remove('pendingBackground')
  sync()
  mobile.addEventListener('change', sync)
  return () => {
    mobile.removeEventListener('change', sync)
    pending = null
  }
}

export function createTheme(monitor) {
  const system = matchMedia('(prefers-color-scheme: dark)')
  const hover = matchMedia('(hover: hover)')
  const device = reactive({})
  const injected = document.title
  // 设备默认值只参与显示，管理员保存其他选项时不能把它同步给所有设备。
  const preferences = reactive({ ...defaults })
  const options = reactive({
    ...toRefs(preferences),
    // 中心坐标属于主站配置，不随访客偏好或管理员重置一起写回。
    mapHub: computed(() => hubLocation(siteOptions(monitor.sources[0].config)?.hub_location)),
    labels: computed(() => labelMode(preferences, device))
  })
  const showHomePing = computed(() => options.show_ping && options.ping_probes !== noProbes)
  const site = computed(() => monitor.source.value)
  const title = computed(() => site.value.config?.site_title || injected || 'Terminator')
  const color = computed(() => {
    if (!site.value.config) return document.documentElement.dataset.theme
    if (options.theme !== 'auto') return options.theme
    const preferred = site.value.config?.preferred_theme
    if (preferred === 'dark' || preferred === 'light') return preferred
    return device.prefersDark ? 'dark' : 'light'
  })
  const storage = origin => 'terminator.preferences:' + origin
  const pending = new Map()
  const write = createThemeWriter()
  const locations = createLocations(monitor, write)
  function adapt() {
    device.prefersDark = system.matches
    device.canHover = hover.matches
  }
  adapt()
  system.addEventListener('change', adapt)
  hover.addEventListener('change', adapt)
  const stopBackground = observeBackground()
  watchEffect(() => {
    language.value = languageFor(site.value.config?.default_language, navigator.language)
    document.documentElement.lang = language.value
    if (site.value.config) {
      document.documentElement.dataset.theme = color.value
      document.documentElement.style.colorScheme = color.value
      writeLocal('terminator.color:' + site.value.origin, color.value)
    }
    document.title = title.value
  })

  // 按站点分开保存。后台设置来自首份配置，访客只能覆盖自己浏览器的偏好。
  watch(() => site.value.config, config => {
    if (!config) return
    const remote = readOptions(siteOptions(config))
    const local = site.value.http.loggedIn() ? {} : localOptions(storage(site.value.origin))
    const current = pending.get(site.value)?.latest
    Object.assign(preferences, defaults, remote, local, current)
  }, { immediate: true })

  async function sync(target) {
    const job = pending.get(target)
    if (!job?.latest || job.saving) return
    clearTimeout(job.timer)
    const value = job.latest
    job.saving = true
    try {
      await write(target, raw => themeOptions(raw, value))
    } catch {
      // 同步失败时保留当前显示，后续修改仍可继续保存。
    } finally {
      job.saving = false
      if (job.latest === value) pending.delete(target)
      else void sync(target)
    }
  }

  function change(patch) {
    const target = site.value
    if (!target?.config) return
    Object.assign(preferences, patch)
    if (!target.http.loggedIn()) {
      const key = storage(target.origin)
      const overrides = { ...localOptions(key), ...patch }
      writeLocal(key, JSON.stringify(overrides))
      return
    }
    const job = pending.get(target) || {}
    clearTimeout(job.timer)
    job.latest = { ...preferences }
    job.timer = setTimeout(() => sync(target), 350)
    pending.set(target, job)
  }

  function setOption(key, value) {
    const patch = readOptions({ [key]: value })
    if (key === 'theme') transitionTheme(() => change(patch))
    else change(patch)
  }

  function flush() {
    for (const target of pending.keys()) void sync(target)
  }

  function reset() {
    const target = site.value
    if (target.http.loggedIn()) return change(defaults)
    const remote = readOptions(siteOptions(target.config))
    Object.assign(preferences, defaults, remote)
    writeLocal(storage(target.origin), null)
  }
  function destroy() {
    flush()
    system.removeEventListener('change', adapt)
    hover.removeEventListener('change', adapt)
    stopBackground()
    window.removeEventListener('pagehide', flush)
  }
  window.addEventListener('pagehide', flush)
  return { title, color, options, showHomePing, locations, setOption, reset, flush, destroy }
}
