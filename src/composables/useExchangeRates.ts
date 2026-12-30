import { computed, shallowRef, watch, type Ref } from 'vue'
import { dailyRates, type RateSnapshot } from '../utils/exchange'

export function useExchangeRates(needed: Ref<boolean>, today: Ref<number>) {
  const snapshot = shallowRef<RateSnapshot>()
  const loading = shallowRef(false)

  watch([needed, today], ([enabled, day], _, onCleanup) => {
    if (!enabled) return
    let timer: number
    let stopped = false
    async function refresh() {
      clearTimeout(timer)
      if (document.hidden || loading.value || day !== today.value || snapshot.value?.day === day) return
      loading.value = true
      const result = await dailyRates(day)
      if (stopped) return
      snapshot.value = result
      loading.value = false
      if (result?.day !== day) timer = window.setTimeout(refresh, 15 * 60000)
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

  const rates = computed(() => snapshot.value?.rates)
  const stale = computed(() => snapshot.value && snapshot.value.day !== today.value)
  return { rates, loading, stale }
}
