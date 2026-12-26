<script setup>
import { computed } from 'vue'
import { country } from '../utils/format.js'
import AssetIcon from './AssetIcon.vue'

const props = defineProps({ row: { type: Object, required: true } })
const code = computed(() => country(props.row.region))
const src = computed(() => code.value ? props.row.origin + '/flags/' + code.value.toLowerCase() + '.svg' : '')
</script>

<template>
  <AssetIcon class="flag" :src="src" :alt="code" fallback="Globe" width="22" height="16" />
</template>
