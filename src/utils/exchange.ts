import { readLocal, writeLocal } from './config.js'
import { beijingDay } from './format.js'
import { money } from './usage.js'

type Amounts = ReadonlyMap<string, number>
interface Quote { rate: number; date: string }
type Rates = Map<string, Quote>
export interface RateSnapshot { day: number; rates: Rates }

const cacheKey = 'terminator.rates:USD'
const dayMs = 86400000
const maxAgeDays = 7
let snapshot: RateSnapshot | undefined
let pending: Promise<RateSnapshot | undefined> | undefined

function parseRates(data: unknown, today: number): Rates | undefined {
  if (!Array.isArray(data)) return
  const rates: Rates = new Map()
  for (const item of data) {
    if (item?.base !== 'USD' || typeof item.quote !== 'string' || !/^[A-Z]{3}$/.test(item.quote)) continue
    const { quote, date, rate } = item
    if (quote === 'USD' || !Number.isFinite(rate) || rate <= 0) continue
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
    const published = Date.parse(date) / dayMs
    if (!Number.isFinite(published) || published > today || today - published > maxAgeDays) continue
    rates.set(quote, { rate, date })
  }
  if (!rates.size) return
  rates.set('USD', { rate: 1, date: '' })
  return rates
}

function readSnapshot(today: number): RateSnapshot | undefined {
  try {
    const cached = JSON.parse(readLocal(cacheKey) || 'null')
    if (!Number.isInteger(cached?.day) || cached.day > today || today - cached.day > maxAgeDays) return
    const rates = parseRates(cached.data, today)
    if (rates) return { day: cached.day, rates }
  } catch {}
}

async function fetchSnapshot(): Promise<RateSnapshot | undefined> {
  // 固定请求美元基准表，不发送节点、金额、站点凭证或页面路径。
  const response = await fetch('https://api.frankfurter.dev/v2/rates?base=USD', {
    credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
    signal: AbortSignal.timeout(5000)
  })
  if (!response.ok) return
  const data = await response.json()
  const day = beijingDay()
  const rates = parseRates(data, day)
  if (!rates) return
  writeLocal(cacheKey, JSON.stringify({ day, data }))
  return { day, rates }
}

export async function dailyRates(day: number) {
  if (snapshot?.day === day) return snapshot
  const cached = readSnapshot(day)
  if (cached?.day === day) {
    snapshot = cached
    return cached
  }
  pending ??= fetchSnapshot().catch(() => undefined).finally(() => { pending = undefined })
  snapshot = await pending ?? cached
  return snapshot
}

export function needsConversion(amounts: Amounts) {
  // 即使所有节点使用同一种货币，另一行也需要换算。
  for (const amount of amounts.values()) if (amount !== 0) return true
  return false
}

function currencyTotal(amounts: Amounts, currency: string, rates?: Rates) {
  const target = rates?.get(currency)
  let total = 0
  for (const [code, amount] of amounts) {
    if (code === currency || amount === 0) {
      total += amount
      continue
    }
    const source = rates?.get(code)
    // 缺少任一必需汇率时不展示部分总额。
    if (!source || !target) return null
    total += amount * (target.rate / source.rate)
  }
  return Number.isFinite(total) ? money(total, currency) : null
}

function rateHint(amounts: Amounts, rates: Rates) {
  const codes = new Set(['CNY'])
  for (const [code, amount] of amounts) if (amount !== 0) codes.add(code)
  const lines = []
  for (const code of codes) {
    const quote = rates.get(code)
    if (quote?.date) lines.push('1 USD = ' + quote.rate + ' ' + code + ' · ' + quote.date)
  }
  return lines.length ? ['Frankfurter', ...lines].join('\n') : undefined
}

export function moneySummary(amounts: Amounts, primary: 'CNY' | 'USD', rates?: Rates) {
  // 两种总额都从未舍入的原始金额计算，偏好只决定展示顺序。
  const cny = currencyTotal(amounts, 'CNY', rates)
  const usd = currencyTotal(amounts, 'USD', rates)
  const hint = rates && (cny || usd) && needsConversion(amounts) ? rateHint(amounts, rates) : undefined
  return primary === 'CNY' ? { first: cny, second: usd, hint } : { first: usd, second: cny, hint }
}
