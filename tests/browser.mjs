import assert from 'node:assert/strict'
import { setTimeout as pause } from 'node:timers/promises'
import { chromium, webkit } from 'playwright-core'
import { fixture, record } from './fixture.js'

const engine = process.env.WEBKIT_PATH ? webkit : chromium
const browser = await engine.launch(process.env.WEBKIT_PATH ? { executablePath: process.env.WEBKIT_PATH } : { channel: 'chrome' })
const errors = []
async function open(url, width = 1420) {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width, height: 950 }, colorScheme: 'light' })
  page.setDefaultTimeout(9000)
  page.on('crash', () => console.error('页面渲染进程异常退出'))
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  return page
}

async function until(condition) {
  for (let i = 0; i < 100; i++) {
    if (condition()) return
    await pause(50)
  }
  assert.fail('条件超时 ' + String(condition))
}

async function visibility(page, state) {
  await page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)
}

async function checkWidth(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (overflow <= 1) return
  const extra = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > window.innerWidth + 1)
    .map(el => el.id || el.className || el.tagName).slice(0, 8))
  const lang = await page.locator('html').getAttribute('lang')
  assert.fail(lang + ' 页面溢出 ' + overflow + 'px ' + extra.join(', '))
}

async function dashboard() {
  const first = record('a', '日本 · Tokyo', 'JP')
  const second = { ...record('b', '香港', 'HK'), last_updated: Date.now() - 390000, server_group: 'Local' }
  const empty = { ...record('empty', 'Osaka', 'JP'), ping: [], loss: [] }
  const server = await fixture([first, second, empty])
  try {
    const page = await open(server.origin + '/#/')
    const node = page.locator('[data-id="a"]')
    await node.waitFor()
    await until(() => server.sockets[0]?.subscribe)
    assert.deepEqual(server.sockets[0].subscribe, { type: 'subscribe', scope: 'all', ids: ['a', 'b', 'empty'] })
    assert.equal(await page.title(), server.config.site_title)
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
    assert.equal(await page.locator('#online').textContent(), '2')
    assert.equal(await node.locator('.probe').count(), 8)
    assert.equal(await page.locator('[data-id=empty] .strip').count(), 0)
    assert.equal(await node.locator('[data-route=ct] strong').textContent(), '超时')
    assert.equal(await node.locator('[data-route=cu] strong').textContent(), '0 ms')
    const block = node.locator('[data-route=cu] .strip i').last()
    await block.hover()
    await page.locator('#cardTip.sampleTip').waitFor()
    assert.ok((await page.locator('#cardTip').innerText()).includes('0%'))
    await page.mouse.move(0, 0)
    await page.locator('#onlineStat .down').click()
    assert.equal(await page.locator('.nodeCard').count(), 1)
    assert.equal(new URL(page.url()).hash, '#/')
    await page.locator('#onlineStat .down').click()
    await page.locator('[data-mode=map]').click()
    await page.locator('#space.flat').waitFor()
    assert.equal(await page.locator('#pins .pin.down:visible').count(), 1)
    await page.locator('#prefs').click()
    await page.locator('#panel[open]').waitFor()
    await page.locator('#routeOptions .grip').first().press('ArrowRight')
    assert.equal(await page.locator('#routeOptions input').first().getAttribute('value'), 'cu')
    const handle = page.locator('#routeOptions .grip').first()
    const destination = page.locator('#routeOptions .grip').nth(3)
    await handle.scrollIntoViewIfNeeded()
    const start = await handle.boundingBox()
    const end = await destination.boundingBox()
    await page.mouse.move(start.x + 4, start.y + 10)
    await page.mouse.down()
    await page.mouse.move(end.x + 4, end.y + 10, { steps: 8 })
    await page.mouse.up()
    assert.equal(await page.locator('#routeOptions input').nth(3).getAttribute('value'), 'cu')
    await page.locator('#groups button').nth(2).click()
    assert.equal(await page.locator('#panel[open]').count(), 0)
    assert.equal(await page.locator('.nodeCard').count(), 1)
    await page.locator('#groups button').first().click()
    await page.locator('#showTable').click()
    assert.equal(await page.locator('#rows tr').count(), 3)
    await page.locator('#showCards').click()
    await until(() => server.sockets.length === 1)
    assert.equal(server.count('/api/servers'), 1)
    assert.equal(server.count('/api/history/all'), 0)
    await page.evaluate(() => {
      window.updates = []
      const target = document.querySelector('[data-id=a] .gauge strong')
      new MutationObserver(() => window.updates.push(performance.now())).observe(target, { childList: true, characterData: true, subtree: true })
    })
    const height = await page.locator('[data-id=b]').evaluate(el => el.offsetHeight)
    const firstTime = Date.now()
    for (let i = 0; i < 34; i++) {
      const samples = [{ ts: firstTime + i, data: { cpu: i } }]
      if (i === 2) samples[0].data.disk_used = 51200
      server.push([{ serverId: 'a', samples }, { serverId: 'b', samples: [{ ts: firstTime + i, metrics: { cpu: 9 } }] }])
      await pause(40)
    }
    await page.waitForFunction(() => document.querySelector('[data-id=a] .gauge strong').textContent === '33%')
    const commits = await page.evaluate(() => window.updates)
    assert.ok(commits.length > 0 && commits.length <= 3, '响应次数 ' + commits.length)
    for (let i = 1; i < commits.length; i++) assert.ok(commits[i] - commits[i - 1] >= 930, '更新过于频繁')
    assert.equal(await node.locator('.gauge strong').nth(2).innerText(), '50%')
    assert.equal(await page.locator('[data-id=b]').evaluate(el => el.offsetHeight), height)
    assert.equal(await page.locator('#online').textContent(), '3')
    await page.locator('#eventLog').click()
    await page.locator('.record').waitFor()
    await page.locator('#back').click()
    await node.waitFor()
    await page.waitForFunction(() => !document.documentElement.dataset.motion)
    await visibility(page, true)
    await until(() => server.sockets.at(-1).closed)
    assert.equal(await node.locator('.gauge strong').first().textContent(), '33%')
    await visibility(page, false)
    await until(() => server.sockets.length === 2 && server.sockets.at(-1).subscribe)
    assert.deepEqual(server.log.slice(-2).map(item => item.path), ['/api/servers', '/api/ws'])
    await node.locator('[data-route=ct]').click()
    await page.locator('.pingTask[data-probe=ct]').waitFor()
    assert.equal(await page.locator('.pingTask[data-probe=cm]').count(), 0)
    assert.ok((await page.locator('.pingTask[data-probe=ct]').textContent()).includes('超时'))
    assert.ok((await page.locator('.pingTask[data-probe=cu]').textContent()).includes('0%'))
    assert.equal(await page.locator('.pingTask[aria-pressed=true]').count(), 1)
    await until(() => server.sockets.length === 3)
    assert.equal(server.sockets.at(-1).scope, 'a')
    await page.locator('[data-chart=resource]').click()
    await page.locator('[data-resource=gpu-0]').waitFor()
    assert.equal(await page.locator('[data-resource=io]').count(), 0)
    assert.equal(await page.locator('.nodeLabels').innerText().then(text => text.includes('IPv6')), false)
    assert.equal(await page.locator('.nodeLabels').innerText().then(text => text.includes('IPv4')), true)
    await page.locator('#chartRanges [data-value="6"]').click()
    await page.locator('.resourceCard').first().waitFor()
    await page.locator('#chartRanges [data-value="6"]').click()
    await page.locator('[data-chart=ping]').click()
    await page.locator('#joinGaps').click()
    await page.locator('#showLoss').click()
    assert.deepEqual(server.log.filter(entry => entry.path === '/api/history/all').map(entry => entry.hours), ['0.167', '6'])
    await visibility(page, true)
    await until(() => server.sockets.at(-1).closed)
    await visibility(page, false)
    await until(() => server.sockets.length === 4)
    assert.deepEqual(server.log.slice(-2).map(item => item.path), ['/api/server', '/api/ws'])
    assert.equal(server.count('/api/history/all'), 2)
    await page.locator('#detailBack').click()
    await node.waitFor()
    assert.equal(server.count('/api/config'), 1)
    assert.equal(server.count('/api/servers'), 2)
    assert.equal(server.count('/api/theme_options'), 0)
    await page.setViewportSize({ width: 360, height: 800 })
    await checkWidth(page)
    await page.locator('#showTable').click()
    await checkWidth(page)
    await page.close()
    console.log('首页、三网、节流、状态、筛选、偏好、历史和可见性检查完成。34 批推送触发 ' + commits.length + ' 次更新。')
  } finally { await server.close() }
}

async function multiSite() {
  const a = await fixture([record('shared', 'Primary', 'JP'), record('alpha', 'Alpha', 'US')])
  const b = await fixture([record('shared', 'Secondary', 'NL'), record('beta', 'Beta', 'GB')])
  a.urls = a.origin + ',' + b.origin
  b.sys.show_three_net_details = false
  b.config.default_language = 'en'
  b.config.preferred_theme = 'light'
  try {
    const page = await open(a.origin + '/#/')
    await until(() => a.sockets[0]?.subscribe && b.sockets[0]?.subscribe)
    assert.deepEqual(a.sockets[0].subscribe.ids, ['shared', 'alpha'])
    assert.deepEqual(b.sockets[0].subscribe.ids, ['shared', 'beta'])
    assert.equal(await page.locator('.nodeCard').count(), 4)
    assert.equal(await page.locator('[data-id=beta] .strip').count(), 0)
    await page.locator('[data-id=shared]').last().locator('.openCard').click()
    await page.locator('#detailName').waitFor()
    assert.ok((await page.locator('#detailName').textContent()).includes('Secondary'))
    assert.equal(await page.locator('html').getAttribute('lang'), 'en')
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light')
    assert.equal(a.count('/api/server'), 0)
    assert.equal(b.count('/api/server'), 1)
    await until(() => a.sockets[0].closed && b.sockets[0].closed && b.sockets.length === 2)
    assert.equal(b.sockets.at(-1).scope, 'shared')
    await page.reload()
    await page.locator('.resourceCard').first().waitFor()
    await until(() => b.sockets.length === 3)
    assert.equal(b.sockets.at(-1).scope, 'shared')
    assert.equal(a.count('/api/config'), 1)
    assert.equal(b.count('/api/config'), 2)
    assert.equal(b.count('/api/servers'), 1)
    assert.equal(b.count('/api/history/all'), 2)
    await page.close()
    console.log('多站、重复节点 ID、分站订阅与详情直达检查完成。')
  } finally { await a.close(); await b.close() }
}

async function timed() {
  const server = await fixture([record('timed', 'Time', 'HK')])
  server.config.frontend_ws_timeout_minutes = 0.02
  try {
    const page = await open(server.origin + '/#/')
    const pauseButton = page.locator('.notice button').last()
    await pauseButton.waitFor()
    await pauseButton.click()
    await until(() => server.sockets[0]?.closed)
    await visibility(page, true)
    await visibility(page, false)
    await pause(400)
    assert.equal(server.sockets.length, 1)
    assert.equal(server.count('/api/servers'), 1)
    await page.locator('.nodeCard .openCard').click()
    await page.locator('.resourceCard').first().waitFor()
    assert.equal(server.count('/api/server'), 1)
    assert.equal(server.count('/api/history/all'), 1)
    assert.equal(server.sockets.length, 1)
    await page.locator('#detailBack').click()
    await page.locator('.nodeCard .openCard').waitFor()
    assert.equal(server.sockets.length, 1)
    await page.locator('.notice .textAction').click()
    await until(() => server.sockets[1]?.subscribe)
    assert.equal(server.count('/api/servers'), 1)
    await page.close()
    console.log('连接超时、拒绝继续、暂停状态下查看详情和手动恢复检查完成。')
  } finally { await server.close() }
}

async function retryChallenge() {
  const server = await fixture([record('one', 'One', 'JP')])
  server.config.turnstile_enabled = true
  server.config.turnstile_site_key = 'test'
  try {
    const page = await open('about:blank')
    await page.addInitScript(() => {
      window.turnstile = {
        render(element, events) {
          const button = document.createElement('button')
          button.textContent = '验证'
          button.onclick = () => events.callback('test')
          element.appendChild(button)
          return 0
        },
        remove() {}
      }
    })
    await page.goto(server.origin)
    await page.locator('dialog.challenge[open]').waitFor()
    await page.keyboard.press('Escape')
    const retry = page.locator('.notice .textAction')
    await retry.waitFor()
    assert.equal(server.count('/api/config'), 1)
    assert.equal(server.count('/api/servers'), 0)
    assert.equal(server.sockets.length, 0)
    server.config.turnstile_verified = 'test'
    await retry.click()
    await page.getByRole('button', { name: '验证', exact: true }).click()
    await until(() => server.sockets[0]?.subscribe)
    assert.equal(server.count('/api/config'), 2)
    assert.equal(server.count('/api/servers'), 1)
    assert.equal(await page.locator('dialog.challenge[open]').count(), 0)
    await page.close()
    console.log('取消验证后停止请求，手动重试只兑换一次凭证。')
  } finally { await server.close() }
}

async function disabledFields() {
  const row = { ...record('quiet', 'Private fields', 'DE'), price: '39.12', currency: 'USD', expire_date: '2031-09-10' }
  const server = await fixture([row])
  Object.assign(server.sys, { show_three_net_details: false, show_tf: false, show_price: false, show_expire: false })
  Object.assign(server.config.theme_options.terminator, { show_globe: false, auto_rotate: false })
  try {
    const page = await open(server.origin)
    await page.locator('.openCard').waitFor()
    await until(() => server.sockets.at(-1)?.subscribe)
    assert.equal(await page.locator('#earth,#trafficStat,.probe,.strip').count(), 0)
    assert.doesNotMatch(await page.locator('.nodeCard').innerText(), /39\.12|到期|剩|累计/)
    await page.locator('#prefs').click()
    await page.locator('[data-switch=show_summary]').click()
    await page.keyboard.press('Escape')
    await page.reload()
    await page.locator('.openCard').waitFor()
    await until(() => server.sockets.length === 2 && server.sockets[1].subscribe)
    assert.equal(await page.locator('#hero').isVisible(), false)
    await page.locator('#prefs').click()
    await page.locator('#resetPrefs').click()
    await page.keyboard.press('Escape')
    await page.locator('#online').waitFor()
    assert.equal(await page.locator('#earth').count(), 0)
    assert.equal(server.count('/api/servers'), 2)
    assert.equal(server.count('/api/config'), 2)
    assert.equal(server.count('/api/theme_options'), 0)
    assert.equal(server.count('/api/history/all'), 0)
    await page.locator('.openCard').click()
    await page.locator('.resourceCard').first().waitFor()
    assert.equal(await page.locator('.billingInfo').count(), 0)
    assert.doesNotMatch(await page.locator('.networkInfo').innerText(), /累计流量|本期流量/)
    await page.locator('[data-chart=ping]').click()
    await page.locator('.pingTask').first().waitFor()
    assert.equal(server.count('/api/history/all'), 1)
    await page.close()
    console.log('站点关闭小图与计费字段、访客自动保存和重置检查完成。')
  } finally { await server.close() }
}

async function checkGlobeDrag(page) {
  const box = await page.locator('#earth').boundingBox()
  const x = box.x + box.width * 0.53
  const y = box.y + box.height * 0.7
  // 通过节点的实际位移检查拖动与自转，避免把贴图重绘误判为恢复旋转。
  const position = () => page.locator('#pins .pin').evaluate(pin => parseFloat(pin.style.left))
  await page.mouse.move(x, y)
  await page.mouse.down()
  const initial = await position()
  await page.mouse.move(x - 40, y, { steps: 5 })
  await pause(180)
  const held = await position()
  assert.ok(Math.abs(held - initial) > 8)
  await pause(900)
  assert.equal(await position(), held)
  await page.mouse.up()
  await pause(300)
  assert.equal(await position(), held)
  await page.waitForFunction(left => parseFloat(document.querySelector('#pins .pin').style.left) !== left, held, { timeout: 1200 })
}

async function globeLoading() {
  const server = await fixture([record('first', 'Tokyo', 'JP')])
  server.config.preferred_theme = 'light'
  server.config.theme_options.terminator.projection = 'map'
  try {
    const page = await open('about:blank')
    const images = []
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (path.endsWith('.jpg')) images.push(path)
    })
    await page.goto(server.origin)
    await page.locator('#space.flat .pin:visible').waitFor()
    await page.locator('#earth[data-ready=preview]').waitFor()
    assert.equal(images.length, 0)
    await page.locator('[data-mode=globe]').click()
    await page.locator('#earth[data-ready=yes]').waitFor()
    assert.equal(images.length, 2)
    assert.ok(images.every(path => !path.includes('nightmap')))
    await checkGlobeDrag(page)
    await page.locator('#themeToggle').click()
    await until(() => images.some(path => path.includes('nightmap')))
    await page.locator('[data-mode=map]').click()
    await page.locator('#space.flat .pin:visible').waitFor()
    await page.locator('[data-mode=globe]').click()
    await page.locator('#space:not(.flat) .pin:visible').waitFor()
    assert.equal(images.length, 3)
    assert.equal(server.count('/api/servers'), 1)
    assert.equal(server.count('/api/config'), 1)
    await page.close()
    console.log('地球拖动期间保持静止，松手后短暂停留再自转，高清贴图按需加载且不重复。')
  } finally { await server.close() }
}

async function appearance() {
  const row = record('long', 'Royal International Data Center · 東京リージョン / 日本東部 001', 'JP')
  const server = await fixture([{ ...row, cpu_info: 'CPU'.repeat(32), traffic_limit: '1MB', price: '12.50', currency: 'USD' },
    record('extra', 'London', 'GB'), record('osaka', 'Osaka', 'JP')])
  server.config.site_title = 'Station • ' + 'Terminator '.repeat(8)
  const locales = [['zh-TW', '節點'], ['en', 'Servers'], ['fr', 'Serveurs'], ['es', 'Servidores'], ['ja', 'サーバー'], ['id', 'Server']]
  try {
    const page = await open(server.origin, 360)
    await page.locator('.nodeCard').first().waitFor()
    await page.locator('#themeToggle').click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light' && !document.documentElement.dataset.motion)
    await page.locator('#themeToggle').click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark' && !document.documentElement.dataset.motion)
    await page.locator('#prefs').click()
    await page.locator('#panel[open]').waitFor()
    await pause(350)
    const top = await page.locator('#panel').evaluate(el => el.getBoundingClientRect().top + window.scrollY)
    await page.evaluate(() => window.scrollTo(0, 220))
    await page.waitForFunction(() => window.scrollY > 150)
    const scrolled = await page.locator('#panel').evaluate(el => el.getBoundingClientRect().top + window.scrollY)
    assert.ok(Math.abs(top - scrolled) < 1)
    await page.keyboard.press('Escape')
    await page.evaluate(() => window.scrollTo(0, 0))
    for (const [locale, heading] of locales) {
      server.config.default_language = locale
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.locator('.nodeCard').first().waitFor()
      assert.equal(await page.locator('html').getAttribute('lang'), locale)
      assert.ok((await page.locator('#nodeTitle').textContent()).startsWith(heading))
      await checkWidth(page)
      await page.locator('#prefs').click()
      await page.locator('#panel[open]').waitFor()
      await checkWidth(page)
      await page.keyboard.press('Escape')
      await page.locator('.openCard').first().click()
      await page.locator('.resourceCard').first().waitFor()
      await checkWidth(page)
      await page.locator('#detailBack').click()
      await page.locator('.nodeCard').first().waitFor()
      await until(() => server.sockets.at(-1)?.scope === 'all' && server.sockets.at(-1).subscribe && !server.sockets.at(-1).closed)
    }
    await page.close()
    console.log('站点语言、深浅切换、长文本、窄屏及设置面板滚动检查完成。')
  } finally { await server.close() }
}

try {
  await dashboard()
  await multiSite()
  await timed()
  await retryChallenge()
  await disabledFields()
  await globeLoading()
  await appearance()
  assert.deepEqual(errors, [])
} finally { await browser.close() }
