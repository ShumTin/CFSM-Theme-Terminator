const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const settle='cubic-bezier(.16,1,.3,1)'
let active:ViewTransition|undefined

// 事件页不截取含地球的全屏快照，以免隐藏画布后重复合成。
export function revealRoute(){
  if(reduced.matches||document.hidden)return
  document.querySelector('main')?.animate([{opacity:.4,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:270,easing:settle})
}

// 由浏览器保留旧画面。切换期间再次操作时，只清理本次过渡的状态。
export function transitionTheme(update:()=>void){
  if(reduced.matches||document.hidden)return update()
  if(!document.startViewTransition){
    update()
    reveal(document.querySelector('main')!)
    return
  }
  const root=document.documentElement
  root.dataset.motion='theme'
  const turn=document.startViewTransition(update)
  active=turn
  // 快速连续切换会跳过上一帧的动画，但页面更新仍然执行。
  turn.ready.catch(()=>{})
  turn.finished.finally(()=>{
    if(active!==turn)return
    active=undefined
    delete root.dataset.motion
  })
}

// 只移动选中项的底色，文字、焦点和点击区域始终留在原处。
export function selectSegment(group:HTMLElement,selected:(item:HTMLButtonElement)=>boolean){
  const before=group.querySelector<HTMLButtonElement>('[aria-pressed=true]')
  const buttons=Array.from(group.querySelectorAll('button'))
  const after=buttons.find(selected)
  if(before&&before===after)return
  const running=before?.getAnimations({subtree:true}).find(a=>a.id==='segment')
  const matrix=before&&running?getComputedStyle(before,'::before').transform:'none'
  const offset=matrix==='none'?null:new DOMMatrixReadOnly(matrix)
  running?.cancel()
  for(const item of buttons){
    const pressed=item===after
    if(item.getAttribute('aria-pressed')!==String(pressed))item.setAttribute('aria-pressed',String(pressed))
  }
  if(!before||!after||reduced.matches||document.readyState==='loading')return
  if(!('pseudoElement' in KeyframeEffect.prototype))return
  if(!before.offsetWidth||!after.offsetWidth)return
  const dx=before.offsetLeft-after.offsetLeft+(offset?.e??0)
  const scale=before.offsetWidth/after.offsetWidth*(offset?.a??1)
  after.animate([{transform:'translateX('+dx+'px) scaleX('+scale+')'},{transform:'none'}],{
    id:'segment',pseudoElement:'::before',duration:320,easing:settle
  })
}

export function reveal(panel:HTMLElement){
  if(reduced.matches||panel.hidden)return
  panel.animate([{opacity:.45},{opacity:1}],{duration:220,easing:settle})
}

export function unfoldSettings(root:HTMLElement){
  if(reduced.matches)return
  const rows=root.querySelectorAll('.prefScroll section>h3,.prefLine,section>.prefToggle,#statsOptions,.routeHeading,#routeOptions')
  let delay=40
  const visible=Array.from(rows).filter(row=>row.getClientRects().length)
  for(const row of visible){
    row.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{
      duration:320,delay,fill:'backwards',easing:settle
    })
    delay=Math.min(delay+18,250)
  }
}

// 总览高度只在偏好改变后重新测量，地球拖动和采样更新不参与布局过渡。
export function prepareOverview(){
  if(reduced.matches||document.body.dataset.tab!=='overview')return
  const hero=document.getElementById('hero')
  const list=document.getElementById('list')
  if(!hero||!list)return
  for(const element of [hero,list]){
    for(const animation of element.getAnimations())if(animation.id==='overview')animation.finish()
  }
  const from=list.getBoundingClientRect().top+scrollY
  const height=hero.offsetHeight
  return ()=>{
    if(!list.isConnected||hero.offsetHeight===height)return
    const shift=from-list.getBoundingClientRect().top-scrollY
    const timing={id:'overview',duration:560,easing:'cubic-bezier(.37,0,.63,1)'}
    list.animate([{transform:'translateY('+shift+'px)'},{transform:'none'}],timing)
    if(shift<0)hero.animate([{clipPath:'inset(0 0 '+(-shift)+'px)'},{clipPath:'inset(0)'}],timing)
  }
}
