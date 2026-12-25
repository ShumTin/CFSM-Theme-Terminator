import { shallowRef } from 'vue'
import { localeIndex, messages } from './locales.js'

export function languageFor(requested, browser) {
  const code = String(!requested || requested === 'auto' ? browser : requested).toLowerCase()
  if (/^zh-(tw|hk|mo|hant)/.test(code)) return 'zh-TW'
  if (/^(zh|cmn|yue|wuu)/.test(code)) return 'zh'
  const prefix = code.split('-')[0]
  if (prefix === 'in') return 'id'
  return ['en', 'ja', 'id', 'fr', 'es'].includes(prefix) ? prefix : 'en'
}

export const language = shallowRef(languageFor('auto', globalThis.navigator?.language))
export function t(zh, en) {
  const code = language.value
  if (code === 'zh') return zh
  if (code === 'en') return en
  return messages[en]?.[localeIndex[code]] ?? en
}
