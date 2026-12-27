import { isRecord, validId } from './config.js'
import { ApiError } from './http.js'

export const hoursOptions = Object.freeze([0.167, 0.5, 1, 6, 12, 24, 48, 96, 168])

function serverId(id) {
  if (!validId(id)) throw new ApiError(0, 'invalidServer')
  return encodeURIComponent(id)
}

export function createApi(http) {
  async function list() {
    const data = await http.request('/api/servers')
    if (!Array.isArray(data?.servers) || !isRecord(data.stats)) throw new ApiError(0, 'invalidResponse')
    return data
  }

  async function server(id) {
    const data = await http.request('/api/server?id=' + serverId(id))
    if (!isRecord(data) || String(data.id) !== id) throw new ApiError(0, 'invalidResponse')
    return data
  }

  async function history(id, hours, signal) {
    if (!hoursOptions.includes(hours)) throw new RangeError('不支持的历史时间范围')
    if (hours > 24 && !http.loggedIn()) throw new ApiError(0, 'loginRequired')
    const path = '/api/history/all?id=' + serverId(id) + '&hours=' + hours
    const data = await http.request(path, { signal })
    if (!Array.isArray(data)) throw new ApiError(0, 'invalidResponse')
    return data
  }

  async function save(merge) {
    if (!http.loggedIn()) throw new ApiError(0, 'loginRequired')
    const current = await http.request('/api/config', { keepalive: true })
    if (current?.authorization === false) throw new ApiError(401, 'loginRequired')
    if (!isRecord(current?.theme_options)) throw new ApiError(0, 'invalidResponse')
    const options = merge(current.theme_options)
    const body = JSON.stringify({ theme_options: options })
    const result = await http.request('/api/theme_options', { method: 'POST', body, keepalive: true })
    if (result?.success !== true) throw new ApiError(0, 'saveFailed')
    return result.theme_options ?? options
  }
  return { config: http.settings, list, server, history, save }
}
