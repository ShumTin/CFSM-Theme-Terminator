import { computed } from 'vue'
import { billing, traffic } from '../utils/usage.js'
import { chosenLanes, laneNames, lanes, number, probe } from '../utils/metrics.js'
import { cardSystem, country, expireDays, ratio } from '../utils/format.js'
import { t, language } from '../utils/language.js'
import { rowLocation } from './useLocations.js'
import { useMonitor } from './useMonitor.js'
import { useTheme } from './useTheme.js'

/** @typedef {ReturnType<typeof makeCard>} ServerCardData */
/** @typedef {import('vue').PropType<ServerCardData[]>} ServerCardsProp */

export function namedLanes(row) {
  return laneNames(row.config, [t('电信', 'CT'), t('联通', 'CU'), t('移动', 'CM'), 'BGP'])
}

export function liveProbes(row) {
  const names = namedLanes(row)
  return lanes.map(id => ({
    id, name: names[id], ping: probe(row['ping_' + id]), loss: probe(row['loss_' + id])
  })).filter(line => line.ping !== false || line.loss !== false)
}

/** @param {import('../utils/types').ServerRow} row */
function makeCard(row, selection, override) {
  const names = namedLanes(row)
  /** @type {import('../utils/types').ProbeLine[]} */
  const lines = chosenLanes(row.windows || [], selection).map(line => {
    const point = line.points.at(-1)
    const ping = Object.hasOwn(row, 'ping_' + line.id) ? probe(row['ping_' + line.id]) : point.ping
    const loss = Object.hasOwn(row, 'loss_' + line.id) ? probe(row['loss_' + line.id]) : point.loss
    return { ...line, name: names[line.id], ping, loss }
  })
  const replies = lines.map(line => line.ping).filter(value => typeof value === 'number')
  const timeout = lines.some(line => line.ping === null)
  const delay = replies.length ? replies.reduce((sum, value) => sum + value, 0) / replies.length : timeout ? null : false
  const code = country(row.region)
  const location = rowLocation(row, override)
  const group = row.server_group
  const system = cardSystem(row)
  const rx = number(row.net_in_speed)
  const tx = number(row.net_out_speed)
  return {
    row, lines, code, location, group, system, delay, rx, tx,
    key: row.key, city: row.name, health: row.online ? 'ok' : 'down', speed: rx != null && tx != null ? rx + tx : null,
    cpu: number(row.cpu), mem: ratio(row.ram_used, row.ram_total), disk: ratio(row.disk_used, row.disk_total),
    usage: traffic(row), expiry: expireDays(row), bill: billing(row)
  }
}

export function useServerCardData() {
  const { rows, today } = useMonitor()
  const { options, locations } = useTheme()
  const cache = new WeakMap()
  return computed(() => {
    const signature = [options.ping_probes, language.value, today.value].join('|')
    return rows.value.map(row => {
      const override = locations.overrideFor(row)
      const old = cache.get(row)
      if (old?.signature === signature && old.override === override) return old.card
      const card = makeCard(row, options.ping_probes, override)
      cache.set(row, { signature, override, card })
      return card
    })
  })
}
