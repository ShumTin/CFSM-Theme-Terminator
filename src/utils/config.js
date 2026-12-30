export function readBases(meta = document.querySelector('meta[name="apiBase"]')?.getAttribute('content')) {
  const urls = String(meta || '').split(',').map(value => value.trim()).filter(Boolean)
  if (!urls.length) urls.push(location.origin)
  const origins = urls.map(value => {
    const url = new URL(value)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      !(url.protocol === 'https:' || (local && url.protocol === 'http:'))) {
      throw new Error('apiBase 必须是 HTTPS 源地址，HTTP 只用于本地测试')
    }
    return url.origin
  })
  return [...new Set(origins)]
}

export const adminPath = '/admin#/admin'

export function validId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9._:-]{1,64}$/.test(value) && value !== 'all'
}

/** @returns {value is Record<string, unknown>} */
export const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value)

export function readLocal(key) {
  try { return localStorage.getItem(key) } catch { return null }
}
export function writeLocal(key, value) {
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    return true
  } catch { return false }
}
