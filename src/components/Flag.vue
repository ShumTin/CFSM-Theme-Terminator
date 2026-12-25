<script setup>
import { computed } from 'vue'
import { country } from '../utils/format.js'

const props = defineProps({ row: { type: Object, required: true } })
const code = computed(() => country(props.row.region))
</script>

<template>
  <img v-if="code" class="flag" :src="row.origin + '/flags/' + code.toLowerCase() + '.svg'" :alt="code" width="22" height="16">
  <Icon v-else name="Globe" class="flag" />
</template>
