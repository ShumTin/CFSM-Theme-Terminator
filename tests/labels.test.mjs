import assert from 'node:assert/strict'
import { test } from 'node:test'
import { placeMarkers } from '../src/utils/labels.ts'
import { defaults, labelMode, readOptions, themeOptions } from '../src/utils/preferences.js'

globalThis.innerWidth = 1280
globalThis.document = { querySelectorAll: () => [] }
const canvas = { clientWidth: 640, clientHeight: 320, getBoundingClientRect: () => ({ x: 0, y: 0 }) }
const globe = { mode: 'globe', locate: p => ({ x: p.x, y: p.y, depth: 1 }) }

function marker(key, x, y) {
  const classes = new Set()
  const pin = {
    hidden: false, dataset: {},
    classList: { toggle: (name, value) => value ? classes.add(name) : classes.delete(name) },
    style: { setProperty(name, value) { this[name] = value } },
    querySelector: () => ({ getBoundingClientRect: () => ({ width: 100, height: 30 }) })
  }
  return { key, x, y, matches: true, offline: false, pin, classes }
}

test('支持悬停时默认隐藏标签，触屏默认自动避让，已选模式优先', () => {
  const mouse = { canHover: true }
  const touch = { canHover: false }
  assert.equal(labelMode(defaults, mouse), 'off')
  assert.equal(labelMode(defaults, touch), 'auto')
  for (const labels of ['off', 'auto', 'all']) {
    const saved = { ...defaults, ...readOptions({ labels }) }
    assert.equal(labelMode(saved, mouse), labels)
    assert.equal(labelMode(saved, touch), labels)
  }
})

test('调整其他设置不会固定设备的标签模式，重置后重新跟随设备', () => {
  const raw = { other: { color: 'blue' }, terminator: { custom: 'keep' } }
  const updated = themeOptions(raw, { ...defaults, layout: 'list' })
  assert.equal(Object.hasOwn(updated.terminator, 'labels'), false)
  assert.equal(updated.terminator.layout, 'list')
  const selected = themeOptions(updated, { labels: 'off' })
  assert.equal(themeOptions(selected, { theme: 'dark' }).terminator.labels, 'off')
  const reset = themeOptions(selected, defaults)
  assert.equal(Object.hasOwn(reset.terminator, 'labels'), false)
  assert.equal(reset.terminator.custom, 'keep')
  assert.deepEqual(reset.other, raw.other)
  assert.equal(selected.terminator.labels, 'off')
})

test('电脑默认只显示圆点，触屏默认显示独立节点的标签，手动常显也能显示', () => {
  const node = marker('a', 280, 160)
  placeMarkers(globe, canvas, [node], labelMode(defaults, { canHover: true }), '')
  assert.equal(node.pin.hidden, false)
  assert.ok(node.classes.has('quiet'))
  for (const labels of [labelMode(defaults, { canHover: false }), 'all']) {
    placeMarkers(globe, canvas, [node], labels, '')
    assert.ok(!node.classes.has('quiet'))
  }
})

test('遮挡移开后仍保持原方位，圆点跟随每次投影移动', () => {
  const a = marker('a', 280, 160)
  const blocker = marker('b', 360, 138)
  const first = placeMarkers(globe, canvas, [a, blocker], 'auto', '')
  const offset = a.pin.style['--x']
  assert.ok(parseFloat(offset) < 0)
  a.x += 0.5
  placeMarkers(globe, canvas, [a], 'auto', '', first)
  assert.equal(a.pin.style.translate, '280.5px 160px')
  assert.equal(a.pin.style['--x'], offset)
  assert.ok(!a.classes.has('quiet'))
})

test('原位置被占用时保留圆点，新位置稳定后才重新显示标签', t => {
  let now = 1000
  t.mock.method(performance, 'now', () => now)
  const a = marker('a', 280, 160)
  const markers = [a, marker('b', 360, 138)]
  const first = placeMarkers(globe, canvas, [a], 'auto', '')
  const before = a.pin.style['--x']
  const changed = placeMarkers(globe, canvas, markers, 'auto', '', first)
  assert.ok(a.classes.has('quiet'))
  assert.equal(a.pin.hidden, false)
  now += 500
  placeMarkers(globe, canvas, markers, 'auto', '', changed)
  assert.ok(!a.classes.has('quiet'))
  assert.notEqual(a.pin.style['--x'], before)
})

test('聚合边界的微小波动不拆组，手动定位优先于离线节点', () => {
  const a = marker('a', 280, 160)
  const b = marker('b', 293, 160)
  b.offline = true
  const first = placeMarkers(globe, canvas, [a, b], 'auto', '')
  assert.deepEqual(first.groups.get('b'), ['b', 'a'])
  b.x += 2
  const near = placeMarkers(globe, canvas, [a, b], 'auto', '', first)
  assert.deepEqual(near.groups.get('b'), ['b', 'a'])
  b.x += 10
  const far = placeMarkers(globe, canvas, [a, b], 'auto', '', near)
  assert.equal(far.groups.size, 2)
  b.x = a.x
  const focused = placeMarkers(globe, canvas, [a, b], 'off', 'a', far)
  assert.deepEqual(focused.groups.get('a'), ['a', 'b'])
  assert.ok(a.classes.has('highlight') && !a.classes.has('quiet'))
})

test('密集节点平移时，可见标签不重叠、不突然换边，所有节点都可通过圆点访问', t => {
  let now = 0
  t.mock.method(performance, 'now', () => now)
  const nodes = Array.from({ length: 48 }, (_, i) => marker(String(i), 75 + i % 8 * 55, 50 + Math.floor(i / 8) * 42))
  const previous = new Map()
  let layout
  for (let frame = 0; frame < 60; frame++) {
    now += 33
    for (const p of nodes) p.x += 0.8
    layout = placeMarkers(globe, canvas, nodes, 'auto', '', layout)
    assert.equal(new Set([...layout.groups.values()].flat()).size, nodes.length)
    const visible = []
    for (const p of nodes) {
      if (p.pin.hidden || p.classes.has('quiet')) {
        previous.delete(p.key)
        continue
      }
      const x = p.x + parseFloat(p.pin.style['--x'])
      const y = p.y + parseFloat(p.pin.style['--y'])
      const last = previous.get(p.key)
      if (last) assert.ok(Math.hypot(x - last.x, y - last.y) < 8)
      for (const other of visible) assert.ok(Math.abs(x - other.x) >= 100 || Math.abs(y - other.y) >= 30)
      previous.set(p.key, { x, y })
      visible.push({ x, y })
    }
    assert.ok(visible.length > 1)
  }
})
