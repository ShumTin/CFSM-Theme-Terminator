import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { WebSocketServer } from 'ws'
import { lanes } from '../src/utils/metrics.js'

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html;charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' }

function sample(time) {
  return {
    timestamp: time, last_updated: time, cpu: 13, cpu_cores: 4, ram_total: 1024, ram_used: 512,
    load_avg: '0.01 0.05 0.15', disk_total: 102400, disk_used: 20480, tcp_conn: 100, udp_conn: 4, processes: 30,
    net_in_speed: 1024, net_out_speed: 512, net_rx: 2 ** 35, net_tx: 2 ** 34, net_rx_monthly: 1048576, net_tx_monthly: 2048,
    ping_ct: null, ping_cu: 0, ping_cm: false, loss_ct: 100, loss_cu: 0, loss_cm: false,
    gpu_info: '[{"id":"0","name":"GPU","info":0}]', disk_read_bps: 1024
  }
}
export function record(id, name, region) {
  const now = Date.now() - 3000
  const ping = Array.from({ length: 20 }, (_, i) => ({
    ts: now - (19 - i) * 10000, ...Object.fromEntries(lanes.map((key, j) => [key, j * 10 + i]))
  }))
  ping.at(-1).ct = null
  ping.at(-1).cu = 0
  const loss = ping.map(point => ({ ts: point.ts, cu: 0, ct: point.ct === null ? 100 : 0 }))
  return {
    id, name, region, ping, loss, server_group: 'Default', is_hidden: '0', ip_v4: '1', ip_v6: '0', auto_renewal: '0',
    boot_time: String(now - 7 * 86400000), os: 'Debian GNU/Linux', arch: 'amd64', reset_day: 1, price: '0', ...sample(now)
  }
}

export async function fixture(rows) {
  const config = {
    is_public: true, turnstile_enabled: false, default_language: 'zh', preferred_theme: 'dark',
    site_title: 'Terminator Lab', version: 'test', frontend_ws_timeout_minutes: 0,
    custom_ct_name: 'CT-Test', node_1_name: 'Custom', theme_options: { terminator: { ping_probes: '*' } }
  }
  const sys = { show_three_net_details: true, show_price: true, show_tf: true, show_expire: true }
  const sockets = []
  const log = []
  const api = { urls: '', config, sys, log, sockets, rows }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, api.origin)
    const path = url.pathname
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Turnstile-Token, X-Turnstile-Verified')
    if (req.method === 'OPTIONS') return res.writeHead(204).end()
    function send(value) {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(value))
    }
    if (path.startsWith('/api/')) log.push({ path, id: url.searchParams.get('id'), hours: url.searchParams.get('hours') })
    if (path === '/api/config') return send(config)
    if (path === '/api/servers') {
      const total = rows.length
      const online = rows.filter(row => Date.now() - row.last_updated < 300000).length
      return send({ servers: rows, stats: { total, online, offline: total - online }, sysConfig: sys })
    }
    if (path === '/api/server') {
      const row = rows.find(row => row.id === url.searchParams.get('id'))
      if (!row) return res.writeHead(404).end()
      const { ping, loss, ...node } = row
      return send({ ...node, sysConfig: {} })
    }
    if (path === '/api/history/all') {
      const now = Date.now()
      return send([sample(now - 30000), sample(now - 20000), sample(now - 10000)])
    }
    if (path.startsWith('/flags/') || path.startsWith('/os-icons/')) {
      res.setHeader('Content-Type', 'image/svg+xml')
      return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="12"/>')
    }
    const file = path === '/' ? '/index.html' : path
    if (file !== '/index.html' && !/^\/assets\/[a-zA-Z0-9_.-]+$/.test(file)) return res.writeHead(404).end()
    try {
      const bytes = await readFile('dist' + file)
      res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream')
      if (file === '/index.html') return res.end(bytes.toString().replace(/name="apiBase" content="[^"]*"/, 'name="apiBase" content="' + api.urls + '"'))
      res.end(bytes)
    } catch { res.writeHead(404).end() }
  })
  const ws = new WebSocketServer({ server, path: '/api/ws' })
  ws.on('connection', (socket, request) => {
    const address = new URL(request.url, api.origin)
    const record = { scope: address.searchParams.get('subscribe'), token: address.searchParams.has('token'), socket }
    log.push({ path: '/api/ws', scope: record.scope })
    sockets.push(record)
    socket.on('message', message => { record.subscribe = JSON.parse(message) })
    socket.on('close', () => { record.closed = true })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  api.origin = 'http://127.0.0.1:' + server.address().port
  api.push = updates => sockets.at(-1).socket.send(JSON.stringify({ type: 'batchUpdate', updates }))
  api.count = path => log.filter(entry => entry.path === path).length
  api.close = async () => {
    for (const socket of ws.clients) socket.terminate()
    ws.close()
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
  }
  return api
}
