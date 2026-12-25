export function moveRoute<T>(list:readonly T[],from:number,to:number){
  const next=list.slice()
  const [item]=next.splice(from,1)
  next.splice(to,0,item)
  return next
}
export function sortableRows(list:HTMLElement){
  return Array.from(list.querySelectorAll<HTMLElement>('.routeOption:has(.grip)'))
}
interface RowPosition{x:number,y:number,width:number}
export function rowPosition(row:HTMLElement):RowPosition{
  const b=row.getBoundingClientRect()
  return {x:b.x+b.width/2,y:b.y+b.height/2,width:b.width}
}
export function settleRows(list:HTMLElement,previous:Map<string,RowPosition>){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  // 重绘会替换整组元素，按线路标识接续松手时的位置。
  for(const row of sortableRows(list)){
    const from=previous.get(row.dataset.keyId!)
    if(!from)continue
    const to=rowPosition(row),dx=from.x-to.x,dy=from.y-to.y
    if(!to.width||Math.hypot(dx,dy)<.5&&Math.abs(from.width-to.width)<.5)continue
    const scale=from.width/to.width
    row.animate([{translate:dx+'px '+dy+'px',scale},{translate:'0px 0px',scale:1}],{
      duration:180,easing:'cubic-bezier(.2,.8,.25,1)'
    })
  }
}
export function bindDrag(list:HTMLElement,handle:HTMLElement,index:number,commit:(to:number)=>void){
  // 仅手柄接管拖动，避免松手后的惯性滚动吞掉下一次轻点。
  handle.ontouchstart=event=>{
    if(event.cancelable&&event.touches.length===1)event.preventDefault()
  }
  handle.onpointerdown=event=>{
    if(event.button!==0||!event.isPrimary)return
    event.preventDefault()
    handle.setPointerCapture(event.pointerId)
    const rows=sortableRows(list)
    for(const row of rows)for(const animation of row.getAnimations())animation.cancel()
    const slots=rows.map(row=>({row,...rowPosition(row)}))
    const origin=slots[index]
    const right=Math.max(...slots.map(s=>s.x))
    let target=index
    rows[index].classList.add('dragging')
    handle.onpointermove=e=>{
      const x=Math.max(slots[0].x,Math.min(right,origin.x+e.clientX-event.clientX))
      const y=Math.max(slots[0].y,Math.min(slots[slots.length-1].y,origin.y+e.clientY-event.clientY))
      rows[index].style.translate=(x-origin.x)+'px '+(y-origin.y)+'px'
      const distances=slots.map(s=>(s.x-x)**2+(s.y-y)**2)
      const nearest=distances.indexOf(Math.min(...distances))
      if(nearest===target)return
      target=nearest
      // 只挪动相邻项的视觉位置，拖动途中保留原网格和指针捕获。
      moveRoute(slots,index,target).forEach((start,i)=>{
        if(start===origin)return
        start.row.style.translate=(slots[i].x-start.x)+'px '+(slots[i].y-start.y)+'px'
      })
    }
    function release(){
      rows[index].classList.remove('dragging')
      rows.forEach(row=>row.style.removeProperty('translate'))
      handle.onpointermove=handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=null
    }
    handle.onpointercancel=handle.onlostpointercapture=release
    handle.onpointerup=()=>{
      if(target!==index)commit(target)
      release()
    }
  }
}
