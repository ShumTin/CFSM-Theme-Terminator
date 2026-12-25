import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createApi, hoursOptions } from '../src/utils/api.js'
import { createHttp } from '../src/utils/http.js'
import { readBases, validId } from '../src/utils/config.js'
import { connectStream, retryDelay, subscriptions } from '../src/utils/liveSocket.js'

const origin = 'http://localhost:4555'
const dashboard = { servers: [], stats: { total: 0, online: 0, offline: 0 } }
function client(context, handler) {
  const storage = new Map()
  const redirects = []
  const requests = []
  const original = { fetch: globalThis.fetch, location: globalThis.location, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage') }
  globalThis.location = { origin, replace: url => redirects.push(url) }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => storage.set(key, value),
    getItem: key => storage.get(key) || null,
    removeItem: key => storage.delete(key)
  } })
  globalThis.fetch = async (url, init) => {
    const path = new URL(url).pathname
    requests.push({ path, ...init })
    return handler(path, init)
  }
  context.after(() => {
    if (original.localStorage) Object.defineProperty(globalThis, 'localStorage', original.localStorage)
    else delete globalThis.localStorage
    globalThis.location = original.location
    globalThis.fetch = original.fetch
  })
  return { requests, redirects, storage }
}

test('多站地址仅接收源，去重且不接受凭证、路径、明文远程地址或注入参数', () => {
  assert.deepEqual(readBases(origin + ', ' + origin + '/,https://example.invalid'), [origin, 'https://example.invalid'])
  for (const value of ['https://a@example.invalid', 'https://example.invalid/path', 'http://example.invalid', 'https://example.invalid?q=1']) {
    assert.throws(() => readBases(value))
  }
  for (const id of ['', 'all', 'foo&hours=0', '<script>', 'x'.repeat(65)]) assert.equal(validId(id), false)
})

test('配置 Promise 共用；Turnstile 关闭时即使存在旧票据也绝不附带验证头', async context => {
  const { requests, storage } = client(context, path => Response.json(path === '/api/config' ? { is_public: true, turnstile_enabled: false } : dashboard))
  storage.set('turnstile_verified', randomUUID())
  const http = createHttp(origin, 0, () => assert.fail('不应请求验证'))
  const api = createApi(http)
  await Promise.all([api.config(), api.config(), api.list()])
  assert.deepEqual(requests.map(item => item.path), ['/api/config', '/api/servers'])
  for (const { headers } of requests) {
    assert.equal(Object.hasOwn(headers, 'Authorization'), false)
    assert.ok(!Object.keys(headers).some(key => key.toLowerCase().includes('turnstile')))
  }
  assert.equal(new URL(http.socketAddress('all')).search, '?subscribe=all')
  await assert.rejects(api.save({}), /loginRequired/)
  await assert.rejects(api.history('a', 48), /loginRequired/)
  assert.equal(requests.length, 2)
})

test('首次验证只兑换一次，并发请求与下一次页面载入复用票据', async context => {
  const proof = randomUUID()
  const ticket = randomUUID()
  const { requests, storage } = client(context, (path, init) => {
    if (path === '/api/config') {
      if (init.headers['X-Turnstile-Token'] === proof) return Response.json({ turnstile_verified: ticket })
      return Response.json({ is_public: true, turnstile_enabled: true, turnstile_site_key: 'example' })
    }
    assert.ok(init.headers['X-Turnstile-Verified'] === ticket)
    assert.equal('X-Turnstile-Token' in init.headers, false)
    return Response.json(path === '/api/server' ? { id: 'a' } : [])
  })
  let count = 0
  const challenge = async () => { count++; return proof }
  const api = createApi(createHttp(origin, 0, challenge))
  await Promise.all([api.server('a'), api.history('a', 0.167)])
  assert.equal(count, 1)
  assert.ok(storage.get('turnstile_verified') === ticket)
  const next = createApi(createHttp(origin, 0, challenge))
  await next.server('a')
  assert.equal(requests.filter(r => r.path === '/api/config').length, 3)
  assert.equal(count, 1)
})

test('过期票据导致多个 403 时只重验一次，重复失败有界退出', async context => {
  const ticket = randomUUID()
  const { storage, requests } = client(context, (path, init) => {
    if (path === '/api/config') {
      if (init.headers['X-Turnstile-Token']) return Response.json({ turnstile_verified: ticket })
      return Response.json({ is_public: true, turnstile_enabled: true, turnstile_site_key: 'example' })
    }
    return new Response(null, { status: 403 })
  })
  storage.set('turnstile_verified', randomUUID())
  let proofs = 0
  const api = createApi(createHttp(origin, 0, async () => { proofs++; return randomUUID() }))
  const results = await Promise.allSettled([api.server('a'), api.history('a', 1)])
  assert.ok(results.every(result => result.reason?.status === 403))
  assert.equal(proofs, 1)
  assert.equal(requests.length, 6)
  assert.equal(storage.has('turnstile_verified'), false)
})

test('同域 WS 不携带令牌，跨域按源隔离，后台只提交主题对象', async context => {
  const { requests, storage } = client(context, path => Response.json(path === '/api/config' ? { is_public: false, authorization: true } : { success: true }))
  const login = randomUUID()
  storage.set('jwt_token', login)
  const main = createHttp(origin, 0)
  const cross = createHttp('https://example.invalid', 0)
  const other = createHttp('https://second.invalid', 1)
  assert.ok(!new URL(main.socketAddress('abc')).searchParams.has('token'))
  assert.ok(new URL(cross.socketAddress('abc')).searchParams.get('token') === login)
  assert.ok(!new URL(other.socketAddress('abc')).searchParams.has('token'))
  const api = createApi(main)
  await api.config()
  for (const value of ['{}', [], null]) await assert.rejects(api.save(value), TypeError)
  const payload = { terminator: { auto_rotate: false } }
  await api.save(payload)
  assert.equal(requests.length, 2)
  const last = requests.at(-1)
  assert.equal(last.method, 'POST')
  assert.equal(last.path, '/api/theme_options')
  assert.ok(last.headers.Authorization === 'Bearer ' + login)
  assert.deepEqual(JSON.parse(last.body), { theme_options: payload })
})

test('401 会清除过期登录，只跳转内置管理页一次', async context => {
  const { redirects, storage } = client(context, path => path === '/api/config'
    ? Response.json({ is_public: false, authorization: true }) : new Response(null, { status: 401 }))
  storage.set('jwt_token', randomUUID())
  const api = createApi(createHttp(origin, 0))
  const result = await Promise.allSettled([api.server('a'), api.history('a', 1)])
  assert.ok(result.every(value => value.reason?.status === 401))
  assert.equal(storage.has('jwt_token'), false)
  assert.deepEqual(redirects, [origin + '/admin#/admin'])
})

test('仅支持九种历史跨度和合规 ID，不合规时不出网', async () => {
  const calls = []
  const api = createApi({ loggedIn: () => true, request: path => { calls.push(path); return [] } })
  for (const value of [0, 0.16, 0.25, 72, 200, NaN, '1']) await assert.rejects(api.history('a', value), RangeError)
  await assert.rejects(api.history('all', 1), /invalidServer/)
  assert.equal(calls.length, 0)
  for (const value of hoursOptions) await api.history('a', value)
  assert.deepEqual(calls.map(path => Number(new URL(path, origin).searchParams.get('hours'))), [0.167, 0.5, 1, 6, 12, 24, 48, 96, 168])
})

test('只给首页分片订阅，详情始终只有一个目的 ID', () => {
  const ids = Array.from({ length: 1001 }, (_, i) => 'server-' + i)
  const groups = subscriptions('home', [...ids, 'all', ids[1]])
  assert.deepEqual(groups.map(group => group.ids.length), [500, 500, 1])
  assert.deepEqual(groups.flatMap(group => group.ids), ids)
  assert.deepEqual(subscriptions('server', [ids[0]]), [{ scope: ids[0], ids: [ids[0]] }])
  assert.deepEqual(subscriptions('server', ids), [])
  assert.deepEqual(subscriptions('home', []), [])
})

function sockets(context) {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 100 })
  const original = globalThis.WebSocket
  const connections = []
  const states = []
  const updates = []
  globalThis.document = { hidden: false }
  globalThis.WebSocket = class {
    constructor(scope) {
      this.scope = scope
      connections.push(this)
    }
    send(message) { this.last = JSON.parse(message) }
    close() { this.closed = true }
  }
  context.after(() => { globalThis.WebSocket = original; delete globalThis.document })
  const config = {
    http: { socketAddress: scope => scope }, targets: subscriptions('home', ['first']),
    onState: state => states.push(state), onUpdates: batch => updates.push(batch), onTimeout: () => states.push('paused')
  }
  return { connections, config, states, updates }
}

test('断线按指数退避且有上限，达到次数后只能人工恢复', context => {
  const { connections, config, states } = sockets(context)
  const close = connectStream({ ...config, minutes: 0 })
  assert.deepEqual(Array.from({ length: 7 }, (_, i) => retryDelay(i)), [1000, 2000, 4000, 8000, 16000, 30000, 30000])
  for (let i = 0; i < 6; i++) {
    connections[i].onclose({ code: 1006 })
    context.mock.timers.tick(retryDelay(i) - 1)
    assert.equal(connections.length, i + 1)
    context.mock.timers.tick(1)
    assert.equal(connections.length, i + 2)
  }
  connections.at(-1).onclose({ code: 1006 })
  context.mock.timers.tick(900000)
  assert.equal(connections.length, 7)
  assert.equal(states.at(-1), 'disconnected')
  close()
})

test('连接到时主动断开，不自动续订；异常消息不影响有效批次', context => {
  const { connections, config, states, updates } = sockets(context)
  const close = connectStream({ ...config, minutes: 1 })
  const ws = connections[0]
  ws.readyState = 1
  ws.onopen()
  assert.deepEqual(ws.last, { type: 'subscribe', scope: 'all', ids: ['first'] })
  ws.onmessage({ data: 'invalid' })
  ws.onmessage({ data: JSON.stringify({ type: 'batchUpdate', updates: [{ serverId: 'a' }] }) })
  assert.equal(updates.length, 1)
  context.mock.timers.tick(59999)
  assert.equal(ws.closed, undefined)
  context.mock.timers.tick(1)
  assert.equal(ws.closed, true)
  assert.equal(states.at(-1), 'paused')
  context.mock.timers.tick(900000)
  assert.equal(connections.length, 1)
  close()
})
