<script setup>
import { computed } from 'vue'
import { useMonitor } from '../composables/useMonitor.js'
import { t } from '../utils/language.js'

const props = defineProps({ site: { type: Object, required: true } })
const { sources, resume, retryVerification, active, detail } = useMonitor()
const error = computed(() => ({
  invalidResponse: t('接口返回格式异常', 'Invalid response'),
  notFound: t('节点不存在或不可见', 'Server not found or hidden'),
  loginRequired: t('需要登录', 'Sign-in required'),
  missingSiteKey: t('后台未配置验证公钥', 'Turnstile site key is missing'),
  verificationFailed: t('安全验证失败', 'Verification failed')
})[props.site.error] || t('连接站点失败，请检查接口地址和跨域配置', 'Cannot reach this site. Check the API address and CORS.'))
const loading = computed(() => props.site.loading && !(active.value?.page === 'home' ? props.site.rows : detail.value))
</script>

<template>
  <div v-if="site.error || site.paused || site.connection === 'disconnected' || loading" class="wrap notice" role="status">
    <span v-if="sources.length > 1">{{ site.config?.site_title || site.origin }}</span>
    <template v-if="site.error">
      <Icon name="CircleAlert" />{{ error }}
      <button v-if="site.error === 'verificationFailed'" class="textAction" @click="retryVerification(site)">{{ t('重试', 'Retry') }}</button>
    </template>
    <template v-else-if="site.paused">
      {{ site.prompt ? t('实时连接已达到时限，继续接收更新吗？', 'Connection time limit reached. Continue receiving updates?') : t('实时更新已暂停', 'Updates paused') }}
      <button class="textAction" @click="resume(site)">{{ t('继续', 'Resume') }}</button>
      <button v-if="site.prompt" @click="site.prompt = false">{{ t('暂停', 'Pause') }}</button>
    </template>
    <template v-else-if="site.connection === 'disconnected'">
      {{ t('实时连接已断开', 'Live connection closed') }}
      <button class="textAction" @click="resume(site)">{{ t('重新连接', 'Reconnect') }}</button>
    </template>
    <template v-else><i class="loader"></i>{{ t('正在连接', 'Connecting') }}</template>
  </div>
</template>
