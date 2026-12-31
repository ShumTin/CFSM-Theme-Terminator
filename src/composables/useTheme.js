import { computed, inject, reactive, shallowReactive, toRefs, watch, watchEffect } from 'vue'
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
  try { return readOptions(JSON.parse(readLocal(key)), false) }
  catch { return {} }
}

// 只移除已保存且未被再次修改的字段，快捷操作不能确认面板里的重置。
function remainingChanges(job, saved) {
  if (job.patch === saved) return null
  if (!job.patch || job.reset) return job.patch
  const entries = Object.entries(job.patch).filter(([key, value]) => saved[key] !== value)
  return entries.length ? Object.fromEntries(entries) : null
}

function configuredBackground() {
  const address = document.querySelector('meta[name="backgroundImage"]')?.getAttribute('content')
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
  /** @type {{ prefersDark?: boolean, canHover?: boolean }} */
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
  const savedOptions = computed(() => readOptions(siteOptions(site.value.config)))
  const isAdmin = computed(() => !!site.value.config && site.value.http.loggedIn())
  const title = computed(() => site.value.config?.site_title || injected || 'Terminator')
  const slogan = computed(() => savedOptions.value.slogan?.trim())
  const color = computed(() => {
    if (!site.value.config) return document.documentElement.dataset.theme
    if (options.theme !== 'auto') return options.theme
    const preferred = site.value.config?.preferred_theme
    if (preferred === 'dark' || preferred === 'light') return preferred
    return device.prefersDark ? 'dark' : 'light'
  })
  const storage = origin => 'terminator.preferences:' + origin
  const drafts = monitor.sources.map(() => shallowReactive({ patch: null, status: '', reset: false }))
  const draft = computed(() => drafts[site.value.index])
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
    document.documentElement.dataset.font = options.font_style
    if (site.value.config) {
      document.documentElement.dataset.theme = color.value
      document.documentElement.style.colorScheme = color.value
      if (!draft.value.patch) writeLocal('terminator.color:' + site.value.origin, color.value)
    }
    document.title = title.value
  })

  // 按站点分开保存。后台设置来自首份配置，访客只能覆盖自己浏览器的偏好。
  watch(() => site.value.config, config => {
    if (!config) return
    const local = site.value.http.loggedIn() || draft.value.reset ? {} : localOptions(storage(site.value.origin))
    Object.assign(preferences, defaults, savedOptions.value, local, draft.value.patch)
  }, { immediate: true })

  async function persist(patch) {
    const target = site.value
    const job = draft.value
    const admin = target.http.loggedIn()
    const resetLocal = job.reset && job.patch === patch
    if (job.patch === patch) job.status = 'saving'
    try {
      if (admin) {
        await write(target, raw => themeOptions(raw, patch))
      } else {
        const key = storage(target.origin)
        const next = resetLocal ? patch : { ...localOptions(key), ...patch }
        if (!writeLocal(key, Object.keys(next).length ? JSON.stringify(next) : null)) throw new Error('localStorage')
      }
      job.patch = remainingChanges(job, patch)
      if (job.patch) {
        // 还有草稿时上方的 watchEffect 不会更新首屏颜色。
        if (patch.theme && patch.theme !== 'auto') writeLocal('terminator.color:' + target.origin, patch.theme)
        return
      }
      job.reset = false
      job.status = admin ? 'server' : 'local'
    } catch {
      if (job.patch === patch || Object.entries(patch).some(([key, value]) => job.patch?.[key] === value)) {
        job.status = 'error'
      }
    }
  }

  function save() {
    const job = draft.value
    if (job.patch && job.status !== 'saving') return persist(job.patch)
  }

  function change(patch) {
    const job = draft.value
    Object.assign(preferences, patch)
    job.patch = job.patch ? { ...job.patch, ...patch } : patch
    job.status = 'dirty'
  }

  function updateOption(key, value, apply) {
    const target = site.value
    if (!target.config || (key === 'slogan' && !isAdmin.value)) return
    const patch = readOptions({ [key]: value })
    if (key === 'theme') transitionTheme(() => { if (site.value === target) apply(patch) })
    else apply(patch)
  }

  function previewOption(key, value) {
    updateOption(key, value, change)
  }

  function setOption(key, value) {
    updateOption(key, value, patch => {
      change(patch)
      void persist(patch)
    })
  }

  function reset() {
    const target = site.value
    if (target.http.loggedIn()) return change(defaults)
    Object.assign(preferences, defaults, savedOptions.value)
    Object.assign(draft.value, { reset: true, patch: {}, status: 'dirty' })
  }
  function destroy() {
    system.removeEventListener('change', adapt)
    hover.removeEventListener('change', adapt)
    stopBackground()
  }
  return { title, slogan, color, isAdmin, options, showHomePing, locations, setOption, previewOption, reset, save, draft, destroy }
}
