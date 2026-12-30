import { language, t } from './language.js'
import { millis, number, probe } from './metrics.js'

const offset = 8 * 3600000
const day = 86400000
const byteUnits = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB']
const bitUnits = ['bps', 'Kbps', 'Mbps', 'Gbps', 'Tbps']
const systems = [
  ['ubuntu', 'ubuntu.svg'], ['debian', 'debian.svg'], ['windows', 'windows.svg'],
  ['centos', 'centos.svg'], ['rocky', 'rocky.svg'], ['alpine', 'alpine.webp'],
  ['openwrt', 'openwrt.svg'], ['armbian', 'armbian.png'], ['alibaba', 'alibaba.svg'],
  ['arch', 'arch.svg'], ['oracle', 'oracle.svg'], ['red hat', 'redhat.svg'], ['rhel', 'redhat.svg'],
  ['fedora', 'fedora.svg'], ['macos', 'macos.svg'], ['darwin', 'macos.svg'],
  ['mint', 'mint.svg'], ['kali', 'kail.svg'], ['proxmox', 'proxmox.ico'], ['opencloud', 'opencloud.svg'],
  ['alma', 'alma.svg'], ['nix', 'nix.svg'], ['suse', 'openSUSE.svg'], ['gentoo', 'gentoo.svg'],
  ['synology', 'synology.ico'], ['manjaro', 'manjaro-.svg'], ['istore', 'istore.png']
]

export function osIcon(row) {
  const value = String(row.os || '').toLowerCase()
  const name = systems.find(([key]) => value.includes(key))?.[1] || 'unknown.svg'
  return row.origin + '/os-icons/os-' + name
}

export function cardSystem(row) {
  const os = String(row.os || '').trim()
  const debian = /^Debian(?:\s+GNU\/Linux)?\s*(\d+)\b/i.exec(os)
  const arch = String(row.arch || '').trim()
    .replace(/^(?:x86_64|amd64)$/i, 'amd64')
    .replace(/^(?:aarch64|arm64)$/i, 'arm64')
  return [debian ? 'Debian ' + debian[1] : os, arch].filter(Boolean).join(' · ')
}

export function country(input) {
  let code = String(input || '').trim().toUpperCase()
  if (/^\p{Regional_Indicator}{2}$/u.test(code)) {
    code = Array.from(code, flag => String.fromCharCode(flag.codePointAt(0) - 0x1f1e6 + 65)).join('')
  }
  if (code === 'UK') return 'GB'
  return /^[A-Z]{2}$/.test(code) && !['XX', 'ZZ'].includes(code) ? code : ''
}

const regions = new Map()
export function regionName(input, locale = language.value) {
  const code = country(input)
  if (!code) return t('未知地区', 'Unknown region')
  if (!regions.has(locale)) regions.set(locale, new Intl.DisplayNames([locale], { type: 'region' }))
  return regions.get(locale).of(code)
}

export function decimal(value, digits = 1) {
  const n = number(value)
  return n == null ? '—' : String(Number(n.toFixed(digits)))
}
export function percent(value) {
  return number(value) == null ? '—' : decimal(value) + '%'
}
export function ratio(used, total) {
  return number(used) != null && number(total) > 0 ? Number(used) * 100 / Number(total) : null
}
export function meter(value) {
  return Math.min(100, Math.max(0, number(value) ?? 0)) + '%'
}
export function isMeterHot(value) {
  return number(value) >= 90
}
function scaled(value, units, base) {
  const n = number(value)
  if (n == null || n < 0) return '—'
  const index = Math.min(units.length - 1, Math.max(0, Math.floor(Math.log(n || 1) / Math.log(base) + 1e-10)))
  const size = n / base ** index
  return decimal(size, size < 10 || index >= 4 ? 2 : 1) + ' ' + units[index]
}
export const volume = bytes => scaled(bytes, byteUnits, 1024)
export const megabytes = value => number(value) == null ? '—' : volume(Number(value) * 1048576)
export function capacity(used, total) {
  if (number(total) == null) return megabytes(used)
  const a = megabytes(used)
  const b = megabytes(total)
  return (a.split(' ')[1] === b.split(' ')[1] ? a.split(' ')[0] : a) + ' / ' + b
}
export function speed(value, unit) {
  if (number(value) == null || value < 0) return '—'
  return unit === 'bytes' ? volume(value) + '/s' : scaled(Number(value) * 8, bitUnits, 1000)
}

export function loadValues(input) {
  const parts = Array.isArray(input) ? input : String(input || '').trim().split(/[\s,]+/)
  return [0, 1, 2].map(index => number(parts[index]))
}
export function loadText(input) {
  const values = loadValues(input)
  return values.every(n => n === null) ? '—' : values.map(n => n == null ? '—' : n.toFixed(2)).join(' ')
}

function beijing(timestamp) {
  return new Date(timestamp + offset).toISOString()
}
export function beijingDay(now = Date.now()) {
  return Math.floor((now + offset) / day)
}
export function nextMidnight(now) {
  return (beijingDay(now) + 1) * day - offset
}
export function localTime(timestamp) {
  const time = millis(timestamp)
  return time ? beijing(time).slice(5, 19).replace('-', '/').replace('T', ' ') : '—'
}
export function clockTime(timestamp) { return localTime(timestamp).slice(6, 11) }
export function dayCount(value) { return value + t(' 天', 'd') }
export function uptime(row, now = Date.now()) {
  if (!row.online) return t('离线', 'Offline')
  const boot = millis(row.boot_time)
  if (!boot) return '—'
  const days = Math.floor((now - boot) / day)
  return days < 1 ? '<1' + t(' 天', 'd') : dayCount(days)
}

export function expireDays(row, now = Date.now()) {
  if (row.sys?.show_expire === false) return null
  const date = String(row.expire_date ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}/.test(date)) return null
  const deadline = Date.parse(date.slice(0, 10) + 'T00:00:00+08:00')
  if (!Number.isFinite(deadline)) return null
  return beijingDay(deadline) - beijingDay(now)
}

export function expireText(days) {
  if (days == null || days > 36500) return t('长期', 'No expiry')
  if (days === 0) return t('今天到期', 'Due today')
  if (days < 0) return t('已到期', 'Expired')
  return t('剩 {days}', '{days} left').replace('{days}', dayCount(days))
}

export function nextReset(value, now = Date.now()) {
  const target = number(value)
  if (!Number.isInteger(target) || target < 1 || target > 31) return null
  const date = new Date(now + offset)
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth()
  const today = Date.UTC(year, month, date.getUTCDate())
  function inMonth(m) {
    return Date.UTC(year, m, Math.min(target, new Date(Date.UTC(year, m + 1, 0)).getUTCDate()))
  }
  const reset = inMonth(month) > today ? inMonth(month) : inMonth(month + 1)
  return { days: Math.round((reset - today) / day), date: new Date(reset).toISOString().slice(0, 10) }
}

export function delayLabel(input) {
  const value = probe(input)
  if (value === false) return '—'
  return value === null ? t('超时', 'Timeout') : decimal(value) + ' ms'
}
export function lossLabel(input) {
  const value = probe(input)
  if (value === false) return '—'
  return value === null ? t('超时', 'Timeout') : decimal(value, 2) + '%'
}
export function delayTone(input) {
  const value = probe(input)
  if (value === false) return 'absent'
  if (value === null) return 'timeout'
  return value >= 250 ? 'high' : value >= 100 ? 'mid' : 'low'
}
