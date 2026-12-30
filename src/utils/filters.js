import { t } from './language.js'

export function sortNames() {
  return {
    '': t('默认排序', 'Default'), city: t('节点名称', 'Name'), health: t('状态', 'Status'),
    cpu: 'CPU', mem: t('内存', 'RAM'), disk: t('硬盘', 'Disk'), speed: t('网速', 'Speed'),
    rx: t('下行', 'Download'), tx: t('上行', 'Upload'), ping: t('延迟', 'Latency'),
    traffic: t('本期流量', 'Period traffic'), expiry: t('到期', 'Expiry')
  }
}
export function includesStatus(card, status) {
  if (status === 'expiring') return card.expiry != null && card.expiry <= 7
  if (status === 'traffic') return card.usage?.ratio >= 80
  return !status || card.health === status
}
export function matchesRegion(card, codes) {
  return !codes.size || codes.has(card.code)
}
export function matchesScope(card, filter) {
  if (filter.group && card.group !== filter.group) return false
  if (!includesStatus(card, filter.status)) return false
  const query = filter.query.trim()
  if (!query) return true
  const name = card.city.toLowerCase()
  return query.toLowerCase().split(/\s+/).every(word => name.includes(word))
}
export function matchesCard(card, filter) {
  return matchesRegion(card, filter.codes) && matchesScope(card, filter)
}
function rank(card, key) {
  if (key === 'traffic') return card.usage?.ratio ?? null
  if (key === 'health') return card.health === 'down' ? 1 : 0
  if (key === 'ping') return card.delay === false ? null : card.delay ?? Infinity
  return card[key]
}
const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
export function compareCards(a, b, order) {
  const { key, direction } = order
  if (!key) return 0
  if (key === 'city') return direction * names.compare(a.city, b.city)
  const x = rank(a, key)
  const y = rank(b, key)
  if (x === y) {
    if (key === 'traffic') return direction * ((a.usage?.used ?? 0) - (b.usage?.used ?? 0))
    return 0
  }
  if (x == null || y == null) return Number(x == null) - Number(y == null)
  return direction * (x - y)
}
