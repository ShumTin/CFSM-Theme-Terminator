import test from 'node:test'
import assert from 'node:assert/strict'
import {
  chosenLanes, collectUpdates, diskIO, gpus, joinHistory, laneNames, lanes, liveWindow,
  mergeSamples, normalizeHistory, normalizeRow, online, probe, samplesOf, windows
} from '../src/utils/metrics.js'
import { resources, lossBands, pingSeries, softenSeries } from '../src/utils/charts.js'
import { capacity, delayLabel, expireDays, localTime, meter, nextReset, ratio, speed, volume } from '../src/utils/format.js'
import { billing, limitBytes, sumMoney, traffic } from '../src/utils/usage.js'
import { defaults, readOptions, themeOptions } from '../src/utils/preferences.js'
import { matchesCard, compareCards } from '../src/utils/filters.js'
import { language, languageFor } from '../src/utils/language.js'

const now = Date.parse('2026-09-25T10:00:00Z')
const names = laneNames({ custom_ct_name: '北京电信', custom_bd_name: 'BGP 线路', node_2_name: 'Tokyo' }, ['CT', 'CU', 'CM', 'BGP'])
language.value = 'zh'

test('稀疏样本按时间和字段合并，不丢失报告级指标，不覆盖静态元数据', () => {
  const base = normalizeRow({ last_updated: now, name: 'Alpha', cpu: 2, ping_cm: 38, swap_used: 22, disk_total: 256 })
  const points = samplesOf({ samples: [
    { ts: now + 3, payload: { cpu: 0, name: 'other', ram_used: 0 } },
    { ts: now + 1, data: { cpu: 34, ping_ct: null, swap_used: 0, disk: { read_bps: 36 }, gpu_info: [{ id: 0, name: 'GPU', info: 0 }] } },
    { ts: now - 100, data: { disk_total: 11, ping_cm: 25 } },
    { ts: now + 2, metrics: { loss_ct: 0, ping_cu: false, processes: 11 } }
  ] })
  const merged = mergeSamples(base, points)
  assert.equal(merged.name, 'Alpha')
  assert.equal(merged.last_updated, now + 3)
  assert.equal(merged.cpu, 0)
  assert.equal(merged.swap_used, 0)
  assert.equal(merged.ram_used, 0)
  assert.equal(merged.ping_ct, null)
  assert.equal(merged.ping_cu, false)
  assert.equal(merged.loss_ct, 0)
  assert.equal(merged.ping_cm, 38)
  assert.equal(merged.processes, 11)
  assert.equal(merged.disk_total, 256)
  assert.equal(merged.disk.read_bps, 36)
  assert.equal(merged.gpu_info[0].info, 0)
  assert.equal(base.cpu, 2)
  assert.deepEqual([...collectUpdates([{ serverId: 'other', samples: [{ ts: now, data: { cpu: 12 } }] }], new Set(['a']))], [])
})

test('主页三网只接受严格开启的窗口，区分超时、零值和未采样', () => {
  const row = {
    ping: [{ ts: now + 1, ct: null, cu: 0, cm: false }, { ts: now, ct: 55, cu: false, cm: false }],
    loss: [{ ts: now + 1, cu: 0, ct: 100, node_1: 0 }]
  }
  for (const setting of [false, 'true', 1, undefined]) assert.deepEqual(windows(row, { show_three_net_details: setting }), [])
  const sys = { show_three_net_details: true }
  assert.deepEqual(windows({ ping_ct: 38, loss_ct: 0, loss: [], ping: [] }, sys), [])
  const lines = windows(row, sys)
  assert.deepEqual(lines.map(line => line.id), ['ct', 'cu', 'node_1'])
  assert.deepEqual(lines[0].points.map(p => p.ping), [55, null])
  assert.equal(lines[1].points[1].ping, 0)
  assert.equal(lines[1].points[1].loss, 0)
  assert.equal(lines[2].points[1].ping, false)
  assert.equal(probe(undefined), false)
  assert.equal(probe(false), false)
  assert.equal(probe('0'), 0)
  assert.equal(delayLabel(null), '超时')
  assert.equal(delayLabel(0), '0 ms')
})

test('自动显示前四条，自选和全部支持第七、八条并保留顺序', () => {
  const available = lanes.map(id => ({ id }))
  assert.equal(chosenLanes(available, '').length, 4)
  assert.equal(chosenLanes(available, '*').length, 8)
  assert.equal(chosenLanes(available, lanes.join(',')).length, 8)
  assert.deepEqual(chosenLanes(available, 'node_4,ct,node_4,invalid').map(line => line.id), ['node_4', 'ct'])
  assert.equal(chosenLanes(available, 'cu,cm,*')[0].id, 'cu')
  assert.equal(names.ct, '北京电信')
  assert.equal(names.bd, 'BGP 线路')
  assert.equal(names.node_2, 'Tokyo')
  assert.equal(names.node_3, 'Node 3')
})

test('历史数据只采信嵌套的磁盘 I/O，GPU 同时兼容 JSON 和记忆中的数组', () => {
  const sample = { timestamp: now, gpu_info: '[{"id":"g1","name":"GPU","info":0}]', disk_read_bps: 71, disk: { read_bps: 0, util: 0 } }
  const history = normalizeHistory([sample])
  assert.deepEqual(history[0].gpu_info, [{ id: 'g1', name: 'GPU', info: 0 }])
  assert.deepEqual(gpus('invalid'), [])
  assert.deepEqual(gpus({ id: 1 }), [])
  assert.equal(diskIO({ util: 0, read_bps: 0 }), undefined)
  assert.equal(history[0].disk, undefined)
  const row = { sys: {}, disk_read_bps: 123 }
  const specs = resources(row, history, 'bytes', 'light')
  assert.ok(!specs.some(spec => spec.key === 'io'))
  assert.equal(specs.find(spec => spec.key === 'gpu-g1').lines[0].values[0].y, 0)
  const io = resources(row, normalizeHistory([{ ...sample, disk: { read_bps: 0, write_bps: 733 } }]), 'bytes', 'dark').find(spec => spec.key === 'io')
  assert.deepEqual(io.lines.map(l => l.values[0].y), [0, 733])
  assert.ok(specs.every(spec => spec.area))
})

test('历史曲线复用原时间戳，零丢包、单独超时和缺测线路互不混淆', () => {
  const history = normalizeHistory([
    { timestamp: now, ping_ct: null, ping_cu: false, ping_cm: 0, loss_cm: 0 },
    { timestamp: now + 1, ping_ct: null, loss_cm: null },
    { timestamp: now + 2, ping_ct: false, loss_cm: 5 }
  ])
  const series = pingSeries(history, names, 'dark')
  assert.deepEqual(series.map(line => line.id), ['ct', 'cm'])
  assert.equal(series[0].latest, null)
  assert.equal(series[0].values.length, 2)
  assert.equal(series[1].latest, 0)
  assert.equal(series[1].loss, 5)
  assert.deepEqual(lossBands(series).map(band => band.loss), [0, null, 5])
  assert.equal(softenSeries(series)[0].values[0].y, null)
})

test('实时十分钟窗口去重且保留历史同时间戳的稀疏字段', () => {
  const history = [{ timestamp: now - 600001, cpu: 1 }, { timestamp: now - 600000, cpu: 2 }, { timestamp: now, cpu: 3, loss_ct: 0 }]
  const updates = [{ timestamp: now, cpu: 4 }]
  assert.equal(joinHistory(history, updates).length, 3)
  assert.deepEqual(liveWindow(history, updates), [{ timestamp: now - 600000, cpu: 2 }, { timestamp: now, cpu: 4, loss_ct: 0 }])
})

test('在线严格小于五分钟，兼容秒和毫秒，时间显示为北京时间', () => {
  assert.ok(online(now - 299999, now))
  assert.ok(!online(now - 300000, now))
  assert.ok(online(now / 1000, now))
  assert.ok(!online(null, now))
  assert.equal(localTime(now), '09/25 18:00:00')
  assert.equal(expireDays({ expire_date: '2026-09-26' }, now), 1)
  assert.equal(expireDays({ expire_date: '2026-09-26', sys: { show_expire: false } }, now), null)
  assert.equal(nextReset(31, Date.parse('2024-02-25T00:00:00Z')).date, '2024-02-29')
})

test('容量、速度、计费流量及不同货币不跨单位混算', () => {
  assert.equal(volume(1024 ** 4), '1 TB')
  assert.equal(capacity(2048, 4096), '2 / 4 GB')
  assert.equal(speed(125000, 'Mbps'), '1 Mbps')
  assert.equal(speed(1024, 'bytes'), '1 KB/s')
  assert.equal(limitBytes('1TB'), limitBytes('1024'))
  assert.equal(meter(110), '100%')
  assert.equal(ratio(20, 0), null)
  const raw = { net_rx_monthly: 7, net_tx_monthly: 11, traffic_limit: 1 }
  const types = ['dl', 'ul', 'max', 'total']
  assert.deepEqual(types.map(traffic_calc_type => traffic({ ...raw, traffic_calc_type }).used), [7, 11, 11, 18])
  assert.equal(traffic({ ...raw, sys: { show_tf: false } }), null)
  assert.equal(billing({ price: '  ' }), null)
  assert.equal(billing({ price: 5, sys: { show_price: false } }), null)
  assert.ok(['0', '-1'].every(price => billing({ price }).free))
  const cards = [{ price: '30', currency: '¥' }, { price: '12', currency: 'USD', billing_cycle: 'quarter' }, { price: '11', currency: 'CNY' }].map(row => ({ bill: billing(row, now) }))
  assert.deepEqual(sumMoney(cards, 'monthly', 'USD'), ['US$4.00', '¥41.00'])
  assert.equal(billing({ price: 30, expire_date: '2026-09-30' }, now).value, 5)
})

test('主题只更新自身配置，拒绝无效枚举和非对象，保留未知字段', () => {
  assert.equal(defaults.auto_rotate, true)
  for (const data of [null, [], 'dark']) assert.deepEqual(readOptions(data), {})
  assert.deepEqual(readOptions({ labels: 'invalid', auto_rotate: 'false', site_title: 'x' }), {})
  const original = { other: { setting: 1 }, terminator: { future: 1, show_price: true } }
  assert.deepEqual(themeOptions(original, { show_price: false, ping_probes: 'ct,ct,wrong,*' }), {
    other: { setting: 1 }, terminator: { future: 1, show_price: false, ping_probes: 'ct,*' }
  })
  assert.equal(original.terminator.show_price, true)
  assert.equal(languageFor('zh', 'en-US'), 'zh')
  assert.equal(languageFor('auto', 'zh-Hant'), 'zh-TW')
})

test('过滤支持多条件，排序时无采样放在末尾，零毫秒仍然有效', () => {
  const card = { search: 'os ubuntu tokyo', health: 'down', code: 'JP', group: 'Lab', delay: 0 }
  assert.ok(matchesCard(card, { query: 'TOKYO ubuntu', status: 'down', group: 'Lab' }))
  assert.ok(!matchesCard(card, { query: 'debian', code: 'JP' }))
  assert.deepEqual([{ delay: false }, { delay: null }, card].sort((a, b) => compareCards(a, b, { key: 'ping', direction: 1 })).map(row => row.delay), [0, null, false])
})
