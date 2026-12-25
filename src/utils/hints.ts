// 共用一个浮层。命中区域与色块分开，放大色块时鼠标仍停在原采样位。
export function bindHints(){
  const box=document.getElementById('cardTip')!
  let current:HTMLElement|null=null
  let description:HTMLElement|null=null
  let pending:HTMLElement|null=null
  let opening=0,closing=0
  let lastClose=-Infinity
  function position(anchor:HTMLElement){
    const rect=anchor.getBoundingClientRect()
    const row=anchor.closest('.probe')?.getBoundingClientRect()??rect
    const gap=8,edge=8
    const center=rect.left+(rect.width-box.offsetWidth)/2
    const x=Math.max(edge,Math.min(center,innerWidth-box.offsetWidth-edge))
    const above=row.top-gap-box.offsetHeight
    const y=above>=edge?above:row.bottom+gap
    const pointer=Math.max(10,Math.min(box.offsetWidth-10,rect.left+rect.width/2-x))
    box.dataset.side=above>=edge?'top':'bottom'
    box.style.setProperty('--pointer',pointer+'px')
    box.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
  }
  function cancelOpen(){
    clearTimeout(opening)
    pending=null
  }
  function disconnect(){
    current?.removeAttribute('data-pointed')
    description?.removeAttribute('aria-describedby')
    description=null
    current=null
  }
  function hide(){
    cancelOpen()
    clearTimeout(closing)
    if(!current)return
    lastClose=performance.now()
    disconnect()
    box.hidden=true
  }
  function refresh(){
    if(!current)return
    const text=current.dataset.tip
    if(!text||!current.isConnected||current.closest('[hidden],[inert]')||!current.getClientRects().length)return hide()
    box.className=current.matches('.strip i')?'sampleTip '+current.className:''
    box.textContent=text
    box.hidden=false
    position(current)
  }
  function reveal(anchor:HTMLElement){
    cancelOpen()
    disconnect()
    current=anchor
    current.dataset.pointed=''
    description=anchor.closest('button')??anchor
    description.setAttribute('aria-describedby',box.id)
    refresh()
  }
  function request(anchor:HTMLElement){
    clearTimeout(closing)
    if(current===anchor)return
    if(anchor.matches('.strip i')||current||performance.now()-lastClose<400){
      reveal(anchor)
      return
    }
    if(!pending)opening=window.setTimeout(()=>{if(pending)reveal(pending)},350)
    pending=anchor
  }
  function over(e:PointerEvent){
    if(e.pointerType==='touch'||e.buttons)return
    const target=e.target instanceof Element?e.target.closest<HTMLElement>('[data-tip]'):null
    if(target)return request(target)
    cancelOpen()
    if(!current)return
    clearTimeout(closing)
    closing=window.setTimeout(hide,120)
  }
  document.addEventListener('pointerover',over)
  document.addEventListener('pointerout',e=>{if(!e.relatedTarget)hide()})
  document.addEventListener('focusin',e=>{
    const el=e.target
    if(el instanceof HTMLElement&&el.dataset.tip&&el.matches(':focus-visible'))request(el)
  })
  document.addEventListener('focusout',e=>{
    if(e.target===description||e.target===pending)hide()
  })
  document.addEventListener('pointerdown',hide,true)
  document.addEventListener('keydown',hide,true)
  document.addEventListener('scroll',hide,true)
  window.addEventListener('resize',hide)
  window.addEventListener('blur',hide)
  return {refresh}
}
