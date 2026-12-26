<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  src: String,
  alt: { type: String, default: '' },
  fallback: { type: String, required: true }
})
const image = ref()
const failed = ref(false)
watch(() => props.src, () => { failed.value = false })
// WebKit 拦截请求时可能不触发图片的 error 事件。
watch(image, element => {
  if (!element) return
  element.decode().catch(() => {
    if (image.value === element) failed.value = true
  })
})
</script>

<template>
  <img v-if="src && !failed" :key="src" ref="image" :src="src" :alt="alt">
  <Icon v-else :name="fallback" :aria-hidden="!alt" :role="alt ? 'img' : undefined" :aria-label="alt || undefined" />
</template>
