<script setup>
import { useTheme } from '../composables/useTheme.js'
defineProps({ field: { type: String, required: true }, label: { type: String, required: true }, items: Object })
const { options, setOption } = useTheme()
</script>

<template>
  <div v-if="items" class="prefLine">
    <span>{{ label }}</span>
    <div :id="field" v-segment="options[field]" class="prefOptions" role="group" :aria-label="label">
      <button v-for="(name, key) in items" :key="key" :data-value="key" @click="setOption(field, key, false)">{{ name }}</button>
    </div>
  </div>
  <label v-else class="prefToggle">
    {{ label }}
    <input type="checkbox" role="switch" :data-switch="field" :checked="options[field]" @change="setOption(field, $event.target.checked, false)">
  </label>
</template>
