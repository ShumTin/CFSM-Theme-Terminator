import { readFileSync, existsSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import countries from 'world-countries'

const regions = Object.fromEntries(countries.map(({ cca2, latlng, region }) => [cca2, { latlng, region }]))
const split = input => [...new Set((input || '').split(',').map(s => s.trim()).filter(Boolean))]
const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

const credits = `Terminator · 晨昏线
地球日景、夜景和云层贴图来自 Solar System Scope。主题对贴图进行投影、着色和混合，生成地球首帧和海洋透明的昼夜地图。
https://www.solarsystemscope.com/textures/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
世界海岸线数据来自 Natural Earth https://www.naturalearthdata.com/
城市定位数据取自 GeoNames cities500，筛选城市和别名，补充机房常用名称，经纬度保留至小数点后四位。
https://www.geonames.org/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
地区中心点和洲分组取自 mledoze/countries 的 cca2、latlng 和 region 字段，仅用于示意节点所在地区及筛选。
https://github.com/mledoze/countries · ODbL 1.0 https://opendatacommons.org/licenses/odbl/1-0/

卡片、面板与部分交互参考 Glyphscape，历史图表排版参考 LuminaPlus。两者均使用上述 MIT 许可。
Copyright (c) 2026 stqfdyr (monitor-theme-default, which this theme is built on)
Copyright (c) 2026 Ethan2258 & Glyphscape contributors (monitor-theme-Glyphscape)
Copyright (c) 2026 cfsm-theme-glyphscape contributors (CF-Server-Monitor port)
Copyright (c) 2026 Shanyang242
Copyright (c) 2026 volcano-1025`

function origin(input) {
  const url = new URL(input)
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)))) {
    throw new Error('站点地址须为 HTTPS 源，只有本地测试允许 HTTP')
  }
  return url.origin
}

function policy(env) {
  const challenge = 'https://challenges.cloudflare.com'
  const api = split(env.API_BASE).map(origin)
  const connect = [...new Set([...api, ...split(env.CSP_API).map(origin)])]
  const sockets = connect.map(url => url.replace(/^http/, 'ws'))
  const assets = split(env.CSP_STATIC).map(origin)
  const images = [...api, ...assets]
  if (env.BACKGROUND_IMAGE?.startsWith('https://')) images.push(new URL(env.BACKGROUND_IMAGE).origin)
  return [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'",
    "script-src 'self' 'unsafe-inline' " + [challenge, ...assets].join(' '),
    "style-src 'self' 'unsafe-inline' " + assets.join(' '),
    "font-src 'self' " + assets.join(' '),
    "img-src 'self' data: " + [challenge, ...new Set(images)].join(' '),
    "connect-src 'self' " + [challenge, 'https://api.ip.sb', 'https://api.frankfurter.dev', ...connect, ...sockets].join(' '),
    'frame-src ' + challenge
  ].join('; ')
}

function runtime(env) {
  const addresses = split(env.API_BASE).map(origin).join(',')
  const background = String(env.BACKGROUND_IMAGE || '').trim()
  if (background && !/^https:\/\//.test(background) && !/^\.?\/assets\//.test(background)) {
    throw new Error('背景图须使用 HTTPS 或主题 assets 目录的相对路径')
  }
  return {
    name: 'terminator-runtime',
    transformIndexHtml(html) {
      const tags = [
        { tag: 'meta', attrs: { name: 'apiBase', content: addresses }, injectTo: 'head-prepend' },
        { tag: 'meta', attrs: { name: 'backgroundImage', content: background }, injectTo: 'head-prepend' }
      ]
      if (env.API_BASE || env.CSP_API || env.CSP_STATIC) {
        tags.unshift({ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy(env) }, injectTo: 'head-prepend' })
      }
      tags.unshift({ tag: 'meta', attrs: { charset: 'utf-8' }, injectTo: 'head-prepend' })
      // 在 Worker 注入自定义脚本和样式前，只标记主题构建出的入口。
      const template = html.replace('<meta charset="utf-8">', '')
        .replace(/<script type="module"|<link rel="stylesheet"/g, '$& data-terminator-core')
      return { html: template.replace('<title></title>', () => '<title>' + escape(env.TITLE || '') + '</title>'), tags }
    },
    generateBundle() {
      const packages = ['@fontsource-variable/manrope', '@fontsource-variable/space-grotesk', '@fontsource/ibm-plex-mono',
        'vue', '@vue/runtime-core', 'vue-router', 'chart.js', '@kurkle/color', 'lucide', 'd3-geo', 'd3-array', 'internmap',
        'topojson-client', 'world-atlas', 'world-countries']
      const notices = [readFileSync('LICENSE', 'utf8'), credits]
      for (const pkg of packages) {
        const path = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENSE-MIT'].map(file => 'node_modules/' + pkg + '/' + file).find(existsSync)
        if (path) notices.push(pkg + '\n' + readFileSync(path, 'utf8'))
      }
      this.emitFile({ type: 'asset', fileName: 'assets/NOTICE.txt', source: notices.join('\n\n') })
    }
  }
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  return {
    base: './',
    publicDir: false,
    plugins: [vue(), runtime(env)],
    define: { __REGIONS__: JSON.stringify(regions) },
    build: {
      outDir: 'dist',
      assetsInlineLimit: 0,
      rollupOptions: { output: { manualChunks: { charts: ['chart.js'], cities: ['./src/assets/cities.json'] } } }
    }
  }
})
