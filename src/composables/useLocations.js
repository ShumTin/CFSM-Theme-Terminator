import { computed, ref } from 'vue'
import { isRecord } from '../utils/config.js'
import { country } from '../utils/format.js'
import { coordinateOverrides, locationOverride, serverLocation, updateLocations } from '../utils/locations'
import { siteOptions, themeOptions } from '../utils/preferences.js'
import { coordinates } from '../utils/regions.js'

export function rowLocation(row, override) {
  const code = country(row.region)
  return serverLocation(row, code, override) ?? coordinates(code)
}

function storedPositions(config) {
  return siteOptions(config)?.custom_coordinates ?? config?.theme_options?.timefall?.custom_coordinates
}

function publicNode(row) {
  return row && row.is_hidden !== true && String(row.is_hidden) !== '1' && (!row.source || row.config?.is_public === true)
}

export function createLocations(monitor, write) {
  const primary = monitor.sources[0]
  const editing = ref('')
  const canEdit = computed(() => !!primary.config && primary.http.loggedIn())
  const overrides = computed(() => monitor.sources.map(site => coordinateOverrides(storedPositions(site.config))))
  const overrideFor = row => locationOverride(row, overrides.value)
  const choices = computed(() => {
    const items = new Map(monitor.rows.value.map(row => [row.key, row]))
    const detail = monitor.detail.value
    if (detail) items.set(detail.key, detail)
    return [...items.values()].filter(publicNode)
  })

  function open(row) {
    if (!canEdit.value) return
    const node = row ?? choices.value[0]
    if (publicNode(node)) editing.value = node.key
  }

  function close() {
    editing.value = ''
  }

  /** @param {import('../utils/locations').LocationChanges} changes */
  async function save(changes) {
    if (!changes.size) return
    if (!canEdit.value) throw new Error('无权修改节点位置')
    await write(primary, raw => {
      const next = themeOptions(raw)
      const positions = storedPositions({ theme_options: raw })
      next.terminator.custom_coordinates = updateLocations(positions, overrides.value, choices.value, changes)
      return next
    })
    for (const [key, change] of changes) {
      const row = choices.value.find(item => item.key === key)
      if (!row) throw new Error('节点已不可用')
      const saved = overrideFor(row)
      if (change ? !isRecord(saved) || saved.lat !== change.lat || saved.lng !== change.lng || saved.cc !== change.cc : saved != null) {
        throw new Error('位置未保存')
      }
    }
  }

  return { editing, canEdit, choices, overrideFor, open, close, save, publicNode }
}
