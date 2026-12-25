<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { loadTurnstile } from '../composables/useChallenge.js'
import { useTheme } from '../composables/useTheme.js'
import { language, t } from '../utils/language.js'

const props = defineProps({ item: { type: Object, required: true } })
const { color } = useTheme()
const slot = ref()
const dialog = ref()
const failed = ref(false)
let widget
let disposed = false

function clear() {
  if (widget != null) window.turnstile.remove(widget)
  widget = null
}

async function render() {
  failed.value = false
  clear()
  try {
    const api = await loadTurnstile()
    if (disposed) return
    widget = api.render(slot.value, {
      sitekey: props.item.key, theme: color.value, retry: 'never',
      language: language.value === 'zh' ? 'zh-cn' : language.value.toLowerCase(),
      callback: token => { if (!disposed) props.item.complete(token) },
      'error-callback': () => { failed.value = true; return true },
      'expired-callback': () => { failed.value = true }
    })
  } catch { failed.value = true }
}
onMounted(() => {
  dialog.value.showModal()
  void render()
})
onBeforeUnmount(() => { disposed = true; clear() })
</script>

<template>
  <dialog ref="dialog" class="challenge" @cancel.prevent="item.complete('')">
    <strong>{{ t('安全验证', 'Verification') }}</strong>
    <p>{{ item.host }}</p>
    <div ref="slot"></div>
    <div v-if="failed" role="alert">
      {{ t('验证未完成', 'Verification failed') }}
      <button class="textAction" @click="render">{{ t('重试', 'Retry') }}</button>
    </div>
  </dialog>
</template>
