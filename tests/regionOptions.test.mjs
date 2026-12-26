import assert from 'node:assert/strict'
import { test } from 'node:test'
import countries from 'world-countries'
import { matchesCard, matchesScope } from '../src/utils/filters.js'
import { country } from '../src/utils/format.js'
import { language } from '../src/utils/language.js'
import { regionGroups, regionOptions } from '../src/utils/regionOptions.ts'

const regions = Object.fromEntries(countries.map(item => [item.cca2, item]))
const cards = ['JP', 'HK', 'US', 'HK', 'UK', 'GB', 'BR', 'UN', 'XX', '', 'DE'].map((region, index) => ({
  code: country(region), row: { region, origin: '' },
  group: index < 5 ? '主力' : '备用', health: index === 3 ? 'down' : 'ok',
  search: index === 1 ? 'edge linux tokyo' : 'edge linux'
}))

test('洲和地区分别按节点数汇总，别名合并，未识别的节点可单独筛选', () => {
  language.value = 'zh'
  const options = regionOptions(cards, regions)
  const groups = regionGroups(options, '')
  assert.deepEqual(groups.map(group => [group.name, group.count]), [
    ['亚洲', 3], ['欧洲', 3], ['美洲', 2], ['其他', 3]
  ])
  assert.deepEqual(groups[0].options.map(item => [item.name, item.count]), [['香港', 2], ['日本', 1]])
  assert.equal(options.get('GB').count, 2)
  assert.equal(options.get('').name, '未知地区')
  const unknown = cards.filter(card => matchesCard(card, { codes: new Set(['']), query: '' }))
  assert.deepEqual(unknown.map(card => card.row.region), ['XX', ''])
})

test('地区检索跨洲匹配名称、别名和代码，精确代码优先于名称中的相同字母', () => {
  language.value = 'zh'
  const all = countries.map(row => ({ code: row.cca2, row }))
  const options = regionOptions(all, regions)
  const find = query => regionGroups(options, query).flatMap(group => group.options.map(item => item.code))
  assert.deepEqual(find(' 日本 '), ['JP'])
  assert.deepEqual(find('hK'), ['HK'])
  assert.deepEqual(find('Hong Kong'), ['HK'])
  assert.deepEqual(find('uk'), ['GB'])
  assert.deepEqual(find('US'), ['US'])
  assert.deepEqual(find('印度尼西亚'), ['ID'])
  assert.deepEqual(find('无匹配地区'), [])
  assert.equal(new Set(find('')).size, countries.length)
  language.value = 'en'
  const english = regionGroups(regionOptions(cards, regions), 'germany')
  assert.equal(english[0].name, 'Europe')
  assert.equal(english[0].options[0].code, 'DE')
})

test('多地区取并集，分组、状态、关键词与地区取交集，弹层预估和实际结果一致', () => {
  const filter = { codes: new Set(['HK', 'US']), group: '主力', status: 'ok', query: ' LINUX  edge ' }
  const scope = cards.filter(card => matchesScope(card, filter))
  const options = regionOptions(scope, regions)
  assert.equal(options.has('JP'), true)
  assert.equal(options.get('HK').count, 1)
  assert.deepEqual(cards.filter(card => matchesCard(card, filter)), [cards[1], cards[2]])
  const next = new Set(['JP', 'HK', 'GB'])
  const preview = [...next].reduce((count, code) => count + options.get(code).count, 0)
  assert.equal(preview, cards.filter(card => matchesCard(card, { ...filter, codes: next })).length)
  filter.query = 'tokyo'
  assert.deepEqual(cards.filter(card => matchesCard(card, filter)), [cards[1]])
  filter.codes.clear()
  assert.deepEqual(cards.filter(card => matchesCard(card, filter)), [cards[1]])
  assert.equal(cards.filter(card => matchesCard(card, { codes: new Set(), query: '' })).length, cards.length)
})
