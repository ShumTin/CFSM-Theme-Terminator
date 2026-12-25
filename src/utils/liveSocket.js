import { validId } from './config.js'

const maxRetries = 6
export const retryDelay = attempt => Math.min(30000, 1000 * 2 ** attempt)

export function subscriptions(page, ids) {
  const valid = [...new Set(ids.map(String).filter(validId))]
  if (page === 'server') return valid.length === 1 ? [{ scope: valid[0], ids: valid }] : []
  const groups = []
  for (let offset = 0; offset < valid.length; offset += 500) {
    groups.push({ scope: 'all', ids: valid.slice(offset, offset + 500) })
  }
  return groups
}

// 每个后端独立管理连接。主动关闭后移除回调，杜绝旧连接引发的新重试。
export function connectStream({ http, targets, minutes, onUpdates, onState, onTimeout }) {
  const channels = targets.map(target => ({ ...target, socket: null, retries: 0, timer: 0, since: 0, failed: false }))
  const lifetime = Number(minutes) > 0 ? Math.min(1440, Number(minutes)) * 60000 : 0
  let stopped = false
  let limitTimer

  function close() {
    stopped = true
    clearTimeout(limitTimer)
    for (const channel of channels) {
      clearTimeout(channel.timer)
      const ws = channel.socket
      if (!ws) continue
      ws.onclose = ws.onopen = ws.onmessage = ws.onerror = null
      ws.close(1000)
      channel.socket = null
    }
  }

  function expire() {
    close()
    onTimeout()
  }

  function reconnect(channel) {
    if (stopped) return
    if (channel.since && Date.now() - channel.since > 60000) channel.retries = 0
    channel.since = 0
    if (channel.retries >= maxRetries) {
      channel.failed = true
      onState('disconnected')
      return
    }
    onState('reconnecting')
    channel.timer = setTimeout(() => open(channel), retryDelay(channel.retries++))
  }

  function open(channel) {
    if (stopped || document.hidden) return
    let ws
    try { ws = new WebSocket(http.socketAddress(channel.scope)) }
    catch { return reconnect(channel) }
    channel.socket = ws
    ws.onopen = () => {
      channel.since = Date.now()
      if (lifetime && !limitTimer) limitTimer = setTimeout(expire, lifetime)
      if (channel.scope === 'all') ws.send(JSON.stringify({ type: 'subscribe', scope: 'all', ids: channel.ids }))
      if (channels.every(item => item.socket?.readyState === 1)) onState('connected')
    }
    ws.onmessage = event => {
      let message
      try { message = JSON.parse(event.data) } catch { return }
      if (message?.type === 'ping') ws.send(JSON.stringify({ type: 'pong' }))
      if (message?.type === 'batchUpdate' && Array.isArray(message.updates)) onUpdates(message.updates)
    }
    ws.onclose = event => {
      channel.socket = null
      if (stopped) return
      if (event.code === 1008) {
        channel.failed = true
        onState('disconnected')
      } else reconnect(channel)
    }
  }
  if (channels.length) onState('connecting')
  for (const channel of channels) open(channel)
  return close
}

// 全站共用一个提交时钟，跨源同时推送也只触发一次响应式提交。
export function createBuffer(commit) {
  const pending = new Map()
  let timer
  let last = 0
  function flush() {
    timer = undefined
    last = performance.now()
    const batch = new Map(pending)
    pending.clear()
    commit(batch)
  }
  function schedule() {
    if (timer !== undefined) return
    timer = setTimeout(flush, Math.max(0, Math.ceil(last + 1000 - performance.now())))
  }
  function push(source, updates) {
    if (!pending.has(source)) pending.set(source, [])
    pending.get(source).push(...updates)
    schedule()
  }
  function cancel() {
    clearTimeout(timer)
    timer = undefined
    pending.clear()
  }
  return { push, schedule, cancel }
}
