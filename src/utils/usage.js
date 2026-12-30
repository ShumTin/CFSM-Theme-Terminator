import { number } from './metrics.js'
import { expireDays, nextReset, ratio } from './format.js'
import { t } from './language.js'

const cycleDays = {
  week: 7, month: 30, thirty_days: 30, quarter: 90, half_year: 180, year: 365,
  two_years: 730, three_years: 1095, four_years: 1460, five_years: 1825
}
const symbols = {
  CNY: '¥', USD: 'US$', HKD: 'HK$', GBP: '£', EUR: '€', JPY: 'JP¥', AUD: 'A$', CAD: 'C$',
  SGD: 'S$', NZD: 'NZ$', CHF: '₣', KRW: '₩', INR: '₹', THB: '฿', VND: '₫', PHP: '₱',
  IDR: 'Rp', MYR: 'RM', TRY: '₺', ILS: '₪', BDT: '৳', PKR: '₨', MNT: '₮', RUB: '₽',
  BRL: 'R$', SEK: 'kr', PLN: 'zł', UAH: '₴', KZT: '₸', ZAR: 'R', NGN: '₦', AED: 'د.إ',
  SAR: '﷼', GTQ: 'Q', MXN: 'Mex$', TWD: 'NT$'
}
const aliases = {
  ...Object.fromEntries(Object.entries(symbols).map(([code, symbol]) => [symbol.toUpperCase(), code])),
  '￥': 'CNY', 'CN¥': 'CNY', RMB: 'CNY', '$': 'USD', '¥JPY': 'JPY', 'CA$': 'CAD'
}

export function cycleLabel(value) {
  const labels = {
    week: t('周付', 'Week'), month: t('月付', 'Month'), thirty_days: t('30 天', '30 days'),
    quarter: t('季付', 'Quarter'), half_year: t('半年付', '6 months'), year: t('年付', 'Year'),
    two_years: t('两年', '2 years'), three_years: t('三年', '3 years'),
    four_years: t('四年', '4 years'), five_years: t('五年', '5 years')
  }
  return labels[value] || value || ''
}

export function money(value, currency) {
  if (number(value) == null) return '—'
  const unit = symbols[currency] ?? (currency ? currency + ' ' : '')
  return unit + value.toFixed(2)
}

export function billing(row, now = Date.now()) {
  const price = number(row.price)
  if (row.sys?.show_price === false || price == null || (price < 0 && price !== -1)) return null
  const raw = String(row.currency || '').trim().toUpperCase()
  const currency = aliases[raw] || raw
  const days = cycleDays[row.billing_cycle || 'month']
  const remaining = expireDays(row, now)
  const free = price === 0 || price === -1
  const cost = free ? 0 : price
  const monthly = days ? cost / days * 30 : null
  const value = remaining == null || !days ? null : remaining > 36500 ? cost : Math.max(0, remaining) * cost / days
  return { free, currency, monthly, value, price: cost }
}

// 按币种合并以减少重复换算，保留完整精度直到总额展示。
export function sumMoney(rows, key) {
  const sums = new Map()
  for (const { bill } of rows) {
    if (!bill || bill.free || bill[key] == null) continue
    const currency = bill.currency
    sums.set(currency, (sums.get(currency) || 0) + bill[key])
  }
  return sums
}

function limitBytes(raw) {
  const match = String(raw || '').trim().match(/^(\d+(?:\.\d+)?)\s*([kmgtp]?)i?b?$/i)
  if (!match || Number(match[1]) <= 0) return null
  const power = match[2] ? 'kmgtp'.indexOf(match[2].toLowerCase()) + 1 : 3
  return Number(match[1]) * 1024 ** power
}
export function traffic(row, now = Date.now()) {
  if (row.sys?.show_tf === false) return null
  const rx = number(row.net_rx_monthly)
  const tx = number(row.net_tx_monthly)
  const limit = limitBytes(row.traffic_limit)
  const kind = row.traffic_calc_type
  let used = null
  if (kind === 'dl') used = rx
  else if (kind === 'ul') used = tx
  else if (rx != null && tx != null) used = kind === 'max' ? Math.max(rx, tx) : rx + tx
  return { rx, tx, used, limit, ratio: ratio(used, limit), reset: nextReset(row.reset_day, now) }
}

export function sumField(rows, key) {
  const values = rows.map(row => number(row[key])).filter(value => value != null)
  return values.length ? values.reduce((sum, value) => sum + value, 0) : null
}
