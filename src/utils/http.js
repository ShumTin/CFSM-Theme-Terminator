import { adminPath, isRecord, readLocal, writeLocal } from './config.js'

export class ApiError extends Error {
  constructor(status, code) {
    super(code)
    this.status = status
  }
}

let redirecting = false
function enterAdmin(origin) {
  if (redirecting) return
  redirecting = true
  location.replace(new URL(adminPath, origin).href)
}

// 每个源有自己的凭证、验证任务和配置缓存，禁止把主站凭证广播给其它源。
export function createHttp(origin, index, challenge) {
  const same = origin === location.origin
  const suffix = same ? '' : ':' + origin
  const jwtKey = index === 0 ? 'jwt_token' : 'jwt_token:' + origin
  const verifiedKey = 'turnstile_verified' + suffix
  const jwt = () => readLocal(jwtKey)
  let configPromise
  let config
  let ticket = ''
  let verifying

  function remember(value) {
    ticket = typeof value === 'string' ? value : ''
    writeLocal(verifiedKey, ticket || null)
  }

  async function send(path, init, proof = {}) {
    init.signal?.throwIfAborted()
    /** @type {Record<string, string>} */
    const headers = { Accept: 'application/json', ...proof }
    const token = jwt()
    if (token) headers.Authorization = 'Bearer ' + token
    if (init.body) headers['Content-Type'] = 'application/json'
    const response = await fetch(origin + path, {
      ...init, headers, credentials: 'same-origin', redirect: 'error', cache: 'no-store'
    })
    if (response.status === 401) throw new ApiError(401, 'loginRequired')
    if (response.status === 403) {
      if (config?.turnstile_enabled === true && (!proof['X-Turnstile-Verified'] || ticket === proof['X-Turnstile-Verified'])) remember('')
      throw new ApiError(403, 'verificationFailed')
    }
    if (!response.ok) throw new ApiError(response.status, response.status === 404 ? 'notFound' : 'requestFailed')
    let data
    try { data = await response.json() }
    catch { throw new ApiError(response.status, 'invalidResponse') }
    if (config?.turnstile_enabled === true && data?.turnstile_verified) remember(data.turnstile_verified)
    return data
  }

  async function init() {
    const result = await send('/api/config', {})
    if (!isRecord(result) || typeof result.is_public !== 'boolean') throw new ApiError(0, 'invalidResponse')
    config = result
    if (!config.is_public && !jwt()) throw new ApiError(401, 'loginRequired')
    if (config.turnstile_enabled === true) {
      if (result.turnstile_verified) remember(result.turnstile_verified)
      else ticket = readLocal(verifiedKey) || ''
    }
    return config
  }

  function settings() {
    return configPromise ??= init().catch(error => {
      configPromise = undefined
      throw error
    })
  }

  // 只有首次挑战或原凭证失效允许兑换一次，兑换结果不触发配置重载。
  async function exchange() {
    if (!config.turnstile_site_key) throw new ApiError(0, 'missingSiteKey')
    const proof = await challenge(config.turnstile_site_key, origin)
    const result = await send('/api/config', {}, { 'X-Turnstile-Token': proof })
    if (!result?.turnstile_verified || !ticket) throw new ApiError(403, 'verificationFailed')
    return ticket
  }

  function verified() {
    if (ticket) return Promise.resolve(ticket)
    return verifying ??= exchange().finally(() => { verifying = undefined })
  }

  async function request(path, init = {}) {
    const configuration = await settings()
    init.signal?.throwIfAborted()
    if (configuration.turnstile_enabled !== true) return send(path, init)
    const first = await verified()
    try {
      return await send(path, init, { 'X-Turnstile-Verified': first })
    } catch (error) {
      if (error.status !== 403 || init.signal?.aborted) throw error
      const next = await verified()
      return send(path, init, { 'X-Turnstile-Verified': next })
    }
  }

  // 仅正常浏览时跳转登录。保存前读配置、验证和写入失败都应留在编辑页。
  function handleReadError(error) {
    if (error.status === 401) {
      writeLocal(jwtKey, null)
      enterAdmin(origin)
    }
    throw error
  }

  function socketAddress(scope) {
    const url = new URL('/api/ws', origin)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.searchParams.set('subscribe', scope)
    if (!same && jwt()) url.searchParams.set('token', jwt())
    return url.href
  }

  return {
    settings: () => settings().catch(handleReadError),
    request: (path, init) => request(path, init).catch(handleReadError),
    requestForSave: (path, init) => request(path, { ...init, keepalive: true }),
    socketAddress, loggedIn: () => !!jwt() && config?.authorization !== false
  }
}
