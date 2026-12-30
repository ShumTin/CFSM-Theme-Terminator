// 构建时由 Vite 按地区代码注入。
declare const __REGIONS__: Record<string, { latlng: [number, number]; region: string }>

// 验证脚本按需加载，只声明页面使用的接口。
interface TurnstileApi {
  render(element: HTMLElement, options: {
    sitekey: string
    theme: 'dark' | 'light' | 'auto'
    retry: 'never'
    language: string
    callback: (token: string) => void
    'error-callback': () => boolean
    'expired-callback': () => void
  }): string
  remove(widget: string): void
}

interface Window {
  turnstile?: TurnstileApi
}
