import { country } from './format.js'

export interface VisitorNetwork {
  ip: string
  region: string
  city?: string
  organization?: string
}

export function browserName(ua: string) {
  if (/Edg(e|A|iOS)?\//.test(ua)) return 'Edge'
  if (/OPR\/|OPiOS\/|Opera\//.test(ua)) return 'Opera'
  if (/SamsungBrowser\//.test(ua)) return 'Samsung Internet'
  if (/Firefox\/|FxiOS\//.test(ua)) return 'Firefox'
  if (/Chrome\/|CriOS\//.test(ua)) return 'Chrome'
  if (/Safari\//.test(ua)) return 'Safari'
  return '—'
}

export function systemName(ua: string, touchPoints: number) {
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'iPadOS'
  if (/iPhone|iPod/.test(ua)) return 'iOS'
  if (/Android/.test(ua)) return 'Android'
  if (/Windows/.test(ua)) return 'Windows'
  if (/Macintosh/.test(ua)) return 'macOS'
  if (/CrOS/.test(ua)) return 'ChromeOS'
  if (/Linux/.test(ua)) return 'Linux'
  return '—'
}

function visitorIp(ip: unknown) {
  if (typeof ip !== 'string' || !/^[\da-f:.]{2,45}$/i.test(ip)) return ''
  if (ip.includes(':')) return URL.canParse('https://[' + ip + ']') ? ip : ''
  if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) return ''
  return ip.split('.').every(part => Number(part) < 256) ? ip : ''
}

function visitorText(value: unknown) {
  // 城市和运营商可能返回本地文字，优先使用可直接在英文卡片展示的名称。
  return typeof value === 'string' && !/\p{Script=Han}/u.test(value) ? value.trim().slice(0, 128) : ''
}

// 浏览器直接查询自己的出口，不经探针转发，也不携带站点凭证或页面路径。
const request: RequestInit = {
  credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer'
}

async function lookupVisitor(): Promise<VisitorNetwork | null> {
  const response = await fetch('https://api.ip.sb/geoip', {
    ...request, signal: AbortSignal.timeout(3500)
  })
  if (!response.ok) return null
  const data: Record<string, unknown> = await response.json()
  const ip = visitorIp(data?.ip)
  if (!ip) return null
  const asn = typeof data.asn === 'number' && Number.isInteger(data.asn) && data.asn > 0 ? 'AS' + data.asn : ''
  return {
    ip, region: country(visitorText(data.country_code)), city: visitorText(data.city),
    organization: visitorText(data.organization) || visitorText(data.isp) || visitorText(data.asn_organization) || asn
  }
}

async function siteTrace(): Promise<VisitorNetwork | null> {
  const response = await fetch('/cdn-cgi/trace', {
    ...request, mode: 'same-origin', signal: AbortSignal.timeout(2500)
  })
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/plain')) return null
  const trace = await response.text()
  return {
    ip: visitorIp(/^ip=(\S+)$/m.exec(trace)?.[1]),
    region: country(/^loc=([a-z]{2})$/im.exec(trace)?.[1])
  }
}

async function fetchNetwork() {
  const visitor = await lookupVisitor().catch(() => null)
  return visitor ?? siteTrace().catch(() => null)
}

// 同一页面复用访客栏首次显示时的查询，失败也不重试，结果只留在内存中。
let network: Promise<VisitorNetwork | null> | undefined
export function visitorNetwork() {
  return network ??= fetchNetwork()
}
