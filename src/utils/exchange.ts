import { readLocal, writeLocal } from './config.js'
import { beijingDay } from './format.js'
import { money } from './usage.js'

type Amounts = ReadonlyMap<string, number>
interface Quote { base: 'USD'; quote: string; rate: number; date: string; fetched: number }
export type Rates = Map<string, Quote>

const cacheKey = 'terminator.rates:USD'
const dayMs = 86400000
const maxAgeDays = 7
let cache: { day: number; data: Quote[] } | undefined
let pending: Promise<Rates> | undefined

function parseRates(data: unknown, today: number, fetched = today) {
  const rates: Rates = new Map()
  if (!Array.isArray(data)) return rates
  for (const item of data) {
    if (item?.base !== 'USD' || typeof item.quote !== 'string' || !/^[A-Z]{3}$/.test(item.quote)) continue
    const { quote, date, rate } = item
    if (quote === 'USD' || !Number.isFinite(rate) || rate <= 0) continue
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
    const published = Date.parse(date) / dayMs
    if (!Number.isFinite(published) || published > today || today - published > maxAgeDays) continue
    if (new Date(published * dayMs).toISOString().slice(0, 10) !== date) continue
    // 旧缓存只有整表获取日。合并缺失币种时保留原获取日，不能把旧报价当成今日更新。
    const received = Number.isInteger(item.fetched) && item.fetched <= fetched ? item.fetched : fetched
    rates.set(quote, { base: 'USD', quote, rate, date, fetched: received })
  }
  return rates
}

export function cachedRates(today: number): Rates {
  try {
    const saved = cache ?? JSON.parse(readLocal(cacheKey) || 'null')
    if (Number.isInteger(saved?.day) && saved.day <= today && today - saved.day <= maxAgeDays) {
      return parseRates(saved.data, today, saved.day)
    }
  } catch {}
  return new Map()
}

async function fetchRates() {
  // 固定请求美元基准表，不发送节点、金额、站点凭证或页面路径。
  const response = await fetch('https://api.frankfurter.dev/v2/rates?base=USD', {
    credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
    signal: AbortSignal.timeout(5000)
  })
  if (!response.ok) throw new Error('汇率请求失败')
  const data = await response.json()
  const day = beijingDay()
  const fresh = parseRates(data, day)
  const rates = cachedRates(day)
  if (!fresh.size) return rates
  for (const [code, quote] of fresh) rates.set(code, quote)
  cache = { day, data: [...rates.values()] }
  writeLocal(cacheKey, JSON.stringify(cache))
  return rates
}

export function updateRates() {
  pending ??= fetchRates().catch(() => cachedRates(beijingDay())).finally(() => { pending = undefined })
  return pending
}

export function requiredCurrencies(items: { amounts: Amounts }[]) {
  const codes = new Set<string>()
  for (const { amounts } of items) {
    for (const [code, amount] of amounts) {
      if (amount === 0) continue
      // 两行都要展示，美元是基准币种，无需单独报价。
      codes.add('CNY')
      if (code !== 'USD' && /^[A-Z]{3}$/.test(code)) codes.add(code)
    }
  }
  return [...codes].sort()
}

function currencyTotal(amounts: Amounts, currency: string, rates: Rates) {
  const rate = (code: string) => code === 'USD' ? 1 : rates.get(code)?.rate
  const target = rate(currency)
  let total = 0
  for (const [code, amount] of amounts) {
    if (code === currency || amount === 0) {
      total += amount
      continue
    }
    const source = rate(code)
    // 缺少任一必需汇率时不展示部分总额。
    if (!source || !target) return null
    total += amount * (target / source)
  }
  return Number.isFinite(total) ? money(total, currency) : null
}

export function moneySummary(amounts: Amounts, primary: 'CNY' | 'USD', rates: Rates) {
  // 两种总额都从未舍入的原始金额计算，偏好只决定展示顺序。
  const cny = currencyTotal(amounts, 'CNY', rates)
  const usd = currencyTotal(amounts, 'USD', rates)
  return primary === 'CNY' ? { first: cny, second: usd } : { first: usd, second: cny }
}
