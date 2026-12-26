import { computed, inject, reactive, ref, watch, watchEffect } from 'vue'
import { isRecord, readLocal, writeLocal } from '../utils/config.js'
import { defaults, readOptions, themeOptions } from '../utils/preferences.js'
import { language, languageFor } from '../utils/language.js'
import { transitionTheme } from '../utils/motion'

export const themeKey = Symbol('theme')
export const useTheme = () => inject(themeKey)

function localOptions(key) {
  try { return readOptions(JSON.parse(readLocal(key))) }
  catch { return {} }
}

function syncBackground() {
  const body = document.body
  const present = getComputedStyle(body).backgroundImage !== 'none' ||
    getComputedStyle(body, '::after').backgroundImage !== 'none'
  body.classList.toggle('customBackground', present)
  return present
}

function background() {
  // Worker 注入的外观优先，静态托管才使用构建时配置的背景。
  if (syncBackground()) return
  const address = document.querySelector('meta[name="backgroundImage"]')?.content
  if (!address) return
  const url = new URL(address, location.href)
  if (url.protocol !== 'https:' && url.origin !== location.origin) throw new Error('背景图地址无效')
  const image = new Image()
  image.onload = () => {
    document.body.style.backgroundImage = 'url(' + JSON.stringify(url.href) + ')'
    syncBackground()
  }
  image.onerror = () => { document.getElementById('bootError').hidden = false }
  image.src = url.href
}

export function createTheme(monitor) {
  const system = matchMedia('(prefers-color-scheme: dark)')
  // 与 CF 探针注入手机壁纸的断点一致，横竖屏切换时也要同步。
  const mobile = matchMedia('(max-width: 767px)')
  const prefersDark = ref(system.matches)
  const injected = document.title
  const options = reactive({ ...defaults })
  const saved = ref('')
  const site = computed(() => monitor.source.value)
  const title = computed(() => site.value.config?.site_title || injected || 'Terminator')
  const color = computed(() => {
    if (!site.value.config) return document.documentElement.dataset.theme
    if (options.theme !== 'auto') return options.theme
    const preferred = site.value.config?.preferred_theme
    if (preferred === 'dark' || preferred === 'light') return preferred
    return prefersDark.value ? 'dark' : 'light'
  })
  const storage = origin => 'terminator.preferences:' + origin
  const pending = new Map()
  function adapt(event) { prefersDark.value = event.matches }
  system.addEventListener('change', adapt)
  mobile.addEventListener('change', syncBackground)
  background()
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
    const raw = config.theme_options
    const remote = readOptions(isRecord(raw?.terminator) ? raw.terminator : raw)
    const local = site.value.http.loggedIn() ? {} : localOptions(storage(site.value.origin))
    const current = pending.get(site.value)?.latest
    Object.assign(options, defaults, remote, local, current)
    saved.value = ''
  }, { immediate: true })

  async function sync(target) {
    const job = pending.get(target)
    if (!job?.latest || job.saving) return
    clearTimeout(job.timer)
    const value = job.latest
    const body = themeOptions(target.config.theme_options, value)
    job.saving = true
    try {
      await target.api.save(body)
      target.config.theme_options = body
      if (target === site.value) saved.value = 'synced'
    } catch {
      if (target === site.value) saved.value = 'failed'
    } finally {
      job.saving = false
      if (job.latest === value) pending.delete(target)
      else void sync(target)
    }
  }

  function change(patch) {
    const target = site.value
    if (!target?.config) return
    Object.assign(options, readOptions(patch))
    if (!target.http.loggedIn()) {
      const key = storage(target.origin)
      const overrides = { ...localOptions(key), ...readOptions(patch) }
      saved.value = writeLocal(key, JSON.stringify(overrides)) ? 'local' : 'failed'
      return
    }
    saved.value = 'pending'
    const job = pending.get(target) || {}
    clearTimeout(job.timer)
    job.latest = { ...options }
    job.timer = setTimeout(() => sync(target), 350)
    pending.set(target, job)
  }

  function setOption(key, value) {
    if (key === 'theme') transitionTheme(() => change({ theme: value }))
    else change({ [key]: value })
  }

  function flush() {
    for (const target of pending.keys()) void sync(target)
  }

  function reset() {
    const target = site.value
    if (target.http.loggedIn()) return change(defaults)
    const raw = target.config?.theme_options
    const remote = readOptions(isRecord(raw?.terminator) ? raw.terminator : raw)
    Object.assign(options, defaults, remote)
    saved.value = writeLocal(storage(target.origin), null) ? 'local' : 'failed'
  }
  function destroy() {
    flush()
    system.removeEventListener('change', adapt)
    mobile.removeEventListener('change', syncBackground)
    window.removeEventListener('pagehide', flush)
  }
  window.addEventListener('pagehide', flush)
  return { title, saved, color, options, setOption, reset, flush, destroy }
}
