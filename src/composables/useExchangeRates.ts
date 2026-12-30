import { shallowRef, watch, type Ref } from 'vue'
import { cachedRates, updateRates, type Rates } from '../utils/exchange'

export function useExchangeRates(currencies: Ref<string[]>, today: Ref<number>) {
  const rates = shallowRef<Rates>(new Map())
  const loading = shallowRef(false)

  // 节点采样会频繁刷新金额，只有所需币种或日期变化时才重建计时器。
  watch([() => currencies.value.join(','), today], ([key, day], _, onCleanup) => {
    if (!key) return
    const required = currencies.value
    rates.value = cachedRates(day)
    let timer: number
    let stopped = false
    const complete = () => required.every(code => rates.value.get(code)?.fetched === day)

    async function refresh() {
      clearTimeout(timer)
      if (document.hidden || loading.value || day !== today.value || complete()) return
      loading.value = true
      const result = await updateRates()
      if (stopped) return
      rates.value = result
      loading.value = false
      if (!complete()) timer = window.setTimeout(refresh, 15 * 60000)
    }
    void refresh()
    document.addEventListener('visibilitychange', refresh)
    onCleanup(() => {
      stopped = true
      loading.value = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    })
  }, { immediate: true })

  return { rates, loading }
}
