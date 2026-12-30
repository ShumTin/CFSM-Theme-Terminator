<script setup>
import { useTheme } from '../composables/useTheme.js'
const props = defineProps({ field: { type: String, required: true }, label: { type: String, required: true }, items: Object })
const { options, previewOption } = useTheme()

/** @param {Event} event */
function toggle(event) {
  const input = event.currentTarget
  if (input instanceof HTMLInputElement) previewOption(props.field, input.checked)
}
</script>

<template>
  <div v-if="items" class="prefLine">
    <span>{{ label }}</span>
    <div :id="field" v-segment="options[field]" class="prefOptions" role="group" :aria-label="label">
      <button v-for="(name, key) in items" :key="key" :data-value="key" @click="previewOption(field, key)">{{ name }}</button>
    </div>
  </div>
  <label v-else class="prefToggle">
    {{ label }}
    <input type="checkbox" role="switch" :data-switch="field" :checked="options[field]" @change="toggle">
  </label>
</template>
