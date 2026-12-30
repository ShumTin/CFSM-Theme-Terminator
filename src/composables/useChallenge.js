import { shallowRef } from 'vue'
import { ApiError } from '../utils/http.js'

export const challenge = shallowRef(null)
let queue = Promise.resolve()
/** @type {Promise<TurnstileApi> | undefined} */
let script

export function askChallenge(key, origin) {
  const task = queue.then(() => new Promise((resolve, reject) => {
    challenge.value = {
      key, host: new URL(origin).hostname,
      complete(token) {
        challenge.value = null
        if (token) resolve(token)
        else reject(new ApiError(403, 'verificationFailed'))
      }
    }
  }))
  queue = task.catch(() => {})
  return task
}

export function loadTurnstile() {
  if (window.turnstile?.render) return Promise.resolve(window.turnstile)
  return script ??= new Promise((resolve, reject) => {
    const el = document.createElement('script')
    el.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    el.async = true
    el.onload = () => window.turnstile?.render ? resolve(window.turnstile) : reject(new Error('验证组件不可用'))
    el.onerror = () => reject(new Error('验证组件加载失败'))
    document.head.append(el)
  }).catch(error => {
    script = undefined
    throw error
  })
}
