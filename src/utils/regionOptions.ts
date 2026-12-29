import { country, regionName } from './format.js'
import { language, t } from './language.js'
import type { Server } from './types'

interface RegionCard {
  code: string
  row: Pick<Server, 'region'> & { origin: string }
}

interface RegionOption extends RegionCard {
  name: string
  count: number
  continent: string
}

interface Continent {
  key: string
  name: string
  count: number
  options: RegionOption[]
}

// 部分浏览器会把大洲名称显示成数字代码，洲名使用站点译文。
const continents = new Map([
  ['Asia', '亚洲'], ['Europe', '欧洲'], ['Americas', '美洲'], ['Oceania', '大洋洲'],
  ['Africa', '非洲'], ['Antarctic', '南极洲'], ['Other', '其他']
])
// 部分浏览器请求简称时仍会返回全称，中文界面统一使用这些名称。
const labels: Record<string, Record<string, string>> = {
  zh: { CN: '中国', HK: '中国香港', MO: '中国澳门', TW: '中国台湾', ID: '印尼', SA: '沙特' },
  'zh-TW': { CN: '中國', HK: '中國香港', MO: '中國澳門', TW: '中國台灣' }
}
const names = new Map<string, Intl.DisplayNames>()
function shortName(code: string) {
  const locale = language.value
  if (!names.has(locale)) names.set(locale, new Intl.DisplayNames([locale], { type: 'region', style: 'short' }))
  return names.get(locale)!.of(code) || code
}

export function regionLabel(code: string) {
  if (!code) return t('未知地区', 'Unknown region')
  return labels[language.value]?.[code] ?? shortName(code)
}

export function compareRegionPriority(a: string, b: string) {
  return Number(b === 'CN') - Number(a === 'CN')
}

export function regionOptions(cards: RegionCard[], regions: Record<string, { region: string }>) {
  const options = new Map<string, RegionOption>()
  for (const { code, row } of cards) {
    const item = options.get(code)
    if (item) item.count++
    else {
      const key = regions[code]?.region
      options.set(code, { code, row, count: 1, name: regionLabel(code), continent: continents.has(key) ? key : 'Other' })
    }
  }
  return options
}

export function matchingRegions<T extends Pick<RegionOption, 'code' | 'name'>>(items: T[], query: string) {
  const term = query.trim().toLowerCase()
  if (!term) return items
  const code = country(term)
  const exact = code && items.find(item => item.code === code)
  if (exact) return [exact]
  return items.filter(item => [item.code, item.name, regionName(item.code), regionName(item.code, 'en')]
    .some(value => value.toLowerCase().includes(term)))
}

export function regionGroups(options: Map<string, RegionOption>, query: string) {
  const groups = new Map<string, Continent>()
  for (const item of matchingRegions([...options.values()], query)) {
    const key = item.continent
    let group = groups.get(key)
    if (!group) {
      const name = t(continents.get(key), key === 'Antarctic' ? 'Antarctica' : key)
      group = { key, name, count: 0, options: [] }
      groups.set(key, group)
    }
    group.options.push(item)
    group.count += item.count
  }
  const result: Continent[] = []
  for (const key of continents.keys()) {
    const group = groups.get(key)
    if (!group) continue
    group.options.sort((a, b) => compareRegionPriority(a.code, b.code) || b.count - a.count)
    result.push(group)
  }
  return result
}
