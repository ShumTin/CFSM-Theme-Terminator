import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { build } from 'vite'
import { messages } from '../src/utils/locales.js'

test('静态构建只有相对资源、标题和站点配置，查询参数只转义一次', async () => {
  // 环境只存在于当前测试的独立进程，构建内容不落盘。
  Object.assign(process.env, {
    API_BASE: 'https://alpha.example.invalid, https://beta.example.invalid',
    TITLE: 'Terminator & "Demo" <Badge>',
    BACKGROUND_IMAGE: 'https://cdn.example.invalid/earth.png?region=cn&scale=2',
    CSP_API: 'https://extra.example.invalid', CSP_STATIC: 'https://cdn.example.invalid'
  })
  const result = await build({ build: { write: false }, logLevel: 'error' })
  const output = result.output
  assert.deepEqual([...new Set(output.map(item => item.fileName.split('/')[0]))].sort(), ['assets', 'index.html'])
  const html = String(output.find(item => item.fileName === 'index.html').source)
  assert.ok(html.indexOf('charset="utf-8"') < 130)
  assert.match(html, /<title>Terminator &amp; &quot;Demo&quot; &lt;Badge&gt;<\/title>/)
  assert.ok(html.includes('name="apiBase" content="https://alpha.example.invalid,https://beta.example.invalid"'))
  assert.ok(html.includes('earth.png?region=cn&amp;scale=2'))
  assert.ok(!html.includes('&amp;amp;'))
  for (const host of ['alpha', 'beta', 'extra']) assert.ok(html.includes('wss://' + host + '.example.invalid'))
  for (const [, path] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    assert.ok(path.startsWith('./assets/'), path)
    assert.ok(output.some(item => item.fileName === path.slice(2)))
  }
  const scripts = output.filter(item => item.type === 'chunk').map(item => item.code).join('\n')
  const routes = [...new Set(scripts.match(/\/api\/[a-z_/]+/g))].sort()
  assert.deepEqual(routes, ['/api/config', '/api/history/all', '/api/server', '/api/servers', '/api/theme_options', '/api/ws'])
  assert.ok(!scripts.includes('set' + 'Interval('))
  assert.ok(scripts.includes('Powered by CF Server Monitor'))
})

test('每条界面文案都有后台支持的语言，源代码没有轮询和外部业务接口', async () => {
  const files = await readdir('src', { recursive: true })
  const allowed = new Set(['utils/http.js', 'composables/useChallenge.js'])
  for (const file of files.filter(path => /\.(vue|js|ts)$/.test(path))) {
    const source = await readFile('src/' + file, 'utf8')
    for (const [, key] of source.matchAll(/\bt\('[^']*', '([^']*)'\)/g)) {
      assert.equal(messages[key]?.length, 5, file + ' ' + key)
      assert.ok(messages[key].every(value => value.trim()), key)
    }
    assert.ok(!source.includes('set' + 'Interval'), file)
    if (!allowed.has(file.replaceAll('\\', '/'))) assert.doesNotMatch(source, /\bfetch\s*\(/, file)
  }
})
