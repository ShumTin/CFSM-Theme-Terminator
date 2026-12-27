import { watch, type Ref } from 'vue'

type Outside = (event: MouseEvent) => boolean

// 从弹窗内拖到外面时，浏览器会把 click 派发给按下和松开位置的共同祖先。
function outsideClick(isOutside: Outside, dismiss: () => void) {
  let pointer: number | undefined
  let releasedOutside = false
  function pointerdown(event: PointerEvent) {
    releasedOutside = false
    pointer = event.isPrimary && event.button === 0 && isOutside(event) ? event.pointerId : undefined
  }
  function pointerup(event: PointerEvent) {
    releasedOutside = pointer === event.pointerId && isOutside(event)
    pointer = undefined
  }
  function pointercancel() {
    pointer = undefined
    releasedOutside = false
  }
  function click(event: MouseEvent) {
    // 键盘激活面板外的控件时没有指针事件。
    const allowed = releasedOutside || (event.currentTarget === document && event.detail === 0)
    releasedOutside = false
    if (allowed && isOutside(event)) dismiss()
  }
  return { pointerdown, pointerup, pointercancel, click }
}

function onBackdrop(event: MouseEvent) {
  const dialog = event.currentTarget as HTMLDialogElement
  if (event.target !== dialog) return false
  // 点击遮罩先收起展开的下拉列表，避免同一次点击把对话框也关闭。
  if (CSS.supports('selector(select:open)') && dialog.querySelector('select:open')) return false
  const rect = dialog.getBoundingClientRect()
  return event.clientX < rect.left || event.clientX >= rect.right ||
    event.clientY < rect.top || event.clientY >= rect.bottom
}

export function backdropClick(dismiss: () => void) {
  return outsideClick(onBackdrop, dismiss)
}

export function useOutsideClick(open: Ref<boolean | string>, isOutside: Outside, dismiss: () => void) {
  watch(open, (value, _, onCleanup) => {
    if (!value) return
    const { pointerdown, pointerup, pointercancel, click } = outsideClick(isOutside, dismiss)
    const controller = new AbortController()
    const options = { capture: true, signal: controller.signal }
    document.addEventListener('pointerdown', pointerdown, options)
    document.addEventListener('pointerup', pointerup, options)
    document.addEventListener('pointercancel', pointercancel, options)
    document.addEventListener('click', click, options)
    onCleanup(() => controller.abort())
  })
}
