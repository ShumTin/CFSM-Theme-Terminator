import type {Planet} from './earth'
import type {Station,Preferences} from './types'

const limit=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value))
export interface Marker extends Station {
  key:string
  name:string
  offline:boolean
  matches:boolean
  description:string
  pin:HTMLButtonElement
}
interface Point{x:number,y:number}
interface Size{w:number,h:number}
interface Box extends Point,Size{}
interface Leader extends Point{dx:number,dy:number}
interface LabelBox extends Leader,Size{}
function overlaps(a:Box,b:Box,gap:number){
  return a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y
}
function crossesLabel(line:Leader,box:Box){
  const {x,y,dx,dy}=line
  if(x>=box.x&&x<=box.x+box.w&&y>=box.y&&y<=box.y+box.h)return false
  // 在横轴、纵轴和引线法向上检查投影，避免引线穿过其他标签。
  const u=2*(box.x-x)+box.w,v=2*(box.y-y)+box.h
  return Math.abs(u-dx)<Math.abs(dx)+box.w&&Math.abs(v-dy)<Math.abs(dy)+box.h&&
    Math.abs(u*dy-v*dx)<box.w*Math.abs(dy)+box.h*Math.abs(dx)
}
function extraLabelPositions(label:Box,view:Size){
  const {x,y,w,h}=label
  const boxes:LabelBox[]=[]
  // 先在圆点正上方和正下方找空位。靠近边缘时把标签向画布内侧平移。
  for(const step of [0,1,2]){
    const distance=18+step*h
    for(const offset of [0,-.36,.36]){
      const left=limit(x-w/2+w*offset,3,view.w-w-4)
      for(const dy of [-distance,distance]){
        const top=limit(y+dy-(dy<0?h:0),3,view.h-h-4)
        boxes.push({x:left,y:top,w,h,dx:limit(x,left+6,left+w-6)-x,dy:top+(dy<0?h:0)-y})
      }
    }
    for(const dx of [distance,-distance]){
      for(const dy of [0,-h,h,-2*h,2*h]){
        boxes.push({x:x+dx-(dx<0?w:0),y:y+dy-h/2,w,h,dx,dy})
      }
    }
  }
  return boxes
}
function nearestGap(label:Box,view:Size,blocks:Box[]){
  // 常用方位都放不下时，沿画布和障碍物的边缘找最近的空隙。
  const {x,y,w,h}=label
  const lefts=[x-w/2,3,view.w-w-4]
  const tops=[y-h/2,3,view.h-h-4]
  for(const r of blocks){
    lefts.push(r.x-w-2,r.x+r.w+2)
    tops.push(r.y-h-2,r.y+r.h+2)
  }
  let best:LabelBox|undefined,distance=Infinity
  for(const left of lefts){
    if(left<3||left+w>view.w-4)continue
    for(const top of tops){
      if(top<3||top+h>view.h-4)continue
      const d=(left+w/2-x)**2+(top+h/2-y)**2
      if(d>=distance)continue
      const box={x:left,y:top,w,h}
      if(blocks.some(r=>overlaps(r,box,1)))continue
      best={...box,dx:limit(x,left,left+w)-x,dy:limit(y,top,top+h)-y}
      distance=d
    }
  }
  return best
}
function avoidLabels(point:Point,boxes:LabelBox[],blocks:Box[],lines:Leader[]){
  let close:LabelBox|undefined,fallback:LabelBox|undefined
  for(const box of boxes){
    if(blocks.some(r=>overlaps(r,box,1)))continue
    fallback??=box
    const leader={x:point.x,y:point.y,dx:box.dx,dy:box.dy}
    if(lines.some(line=>crossesLabel(line,box))||blocks.some(r=>crossesLabel(leader,r)))continue
    if(!blocks.some(r=>overlaps(r,box,4)))return box
    close??=box
  }
  return close??fallback
}

const offsets=[[32,-22],[-32,-22],[34,28],[-34,28],[33,0],[-33,0],[19,55],[-19,55],[20,-55],[-20,-55]]
export function placeMarkers(planet:Planet,canvas:HTMLCanvasElement,markers:Marker[],labels:Preferences['labels'],focus:string){
  const w=canvas.clientWidth,h=canvas.clientHeight
  const groups=new Map<string,string[]>()
  if(!w||!h)return groups
  const mobile=innerWidth<=760
  const automatic=labels==='auto'
  const blocks:Box[]=[]
  const lines:Leader[]=[]
  const mergeDistance=mobile?24:automatic?14:19
  const points=markers.map(marker=>({...marker,...planet.locate(marker)}))
  const visible=points.filter(p=>p.depth>.045&&p.x>12&&p.x<w-12&&p.y>12&&p.y<h-15)
  const priority=(p:Marker)=>Number(p.key===focus)*100+Number(p.offline)*10+Number(p.matches)
  const canvasBox=canvas.getBoundingClientRect()
  for(const element of document.querySelectorAll('#space .modes,#tools,#overviewMain')){
    const r=element.getBoundingClientRect()
    if(r.width)blocks.push({x:r.x-canvasBox.x,y:r.y-canvasBox.y,w:r.width,h:r.height})
  }
  visible.sort((a,b)=>priority(b)-priority(a))
  const hidden=new Set<string>()
  for(const p of visible){
    if(hidden.has(p.key))continue
    const group=[p.key]
    for(const q of visible){
      if(q!==p&&!hidden.has(q.key)&&!groups.has(q.key)&&Math.hypot(q.x-p.x,q.y-p.y)<mergeDistance){
        hidden.add(q.key)
        group.push(q.key)
      }
    }
    groups.set(p.key,group)
    const radius=group.length>1?11:7
    blocks.push({x:p.x-radius,y:p.y-radius,w:2*radius,h:2*radius})
  }
  for(const p of points){
    const size=groups.get(p.key)?.length
    if(p.pin.hidden===!!size)p.pin.hidden=!size
    if(!size)continue
    p.pin.classList.toggle('cluster',size>1)
    if(size>1&&p.pin.dataset.count!==String(size))p.pin.dataset.count=String(size)
  }
  const active=visible.filter(p=>groups.has(p.key))
  const sizes=active.map(p=>{
    const rect=p.pin.querySelector('.pinlabel')!.getBoundingClientRect()
    return {p,size:rect.width,ht:rect.height}
  })
  const q=mobile?.48:innerWidth<=950?.7:1
  const view={w,h}
  for(const {p,size,ht} of sizes){
    const {x,y,pin,key}=p
    const label={x,y,w:size,h:ht}
    const boxes=offsets.map(([dx,dy])=>({x:x+dx*q-(dx<0?size:0),y:y+dy*q-ht/2,w:size,h:ht,dx:dx*q,dy:dy*q}))
    if(automatic)boxes.push(...extraLabelPositions(label,view))
    const valid=boxes.filter(b=>b.x>=3&&b.y>=2&&b.x+b.w<=w-4&&b.y+b.h<=h-4)
    const free=automatic?avoidLabels(p,valid,blocks,lines)??nearestGap(label,view,blocks):
      valid.find(b=>!blocks.some(r=>overlaps(r,b,4)))
    const b=free||valid[0]||boxes[0]
    const quiet=(labels==='off'||(automatic&&!free)||!p.matches)&&focus!==key
    pin.classList.toggle('quiet',quiet)
    pin.classList.toggle('dim',!p.matches)
    pin.classList.toggle('highlight',focus===key)
    if(!quiet){
      blocks.push(b)
      lines.push({x,y,dx:b.dx,dy:b.dy})
    }
    pin.style.cssText='left:'+x+'px;top:'+y+'px;--x:'+(13+b.x-x)+'px;--y:'+(13+b.y+ht/2-y)+'px;--len:'+Math.hypot(b.dx,b.dy)+'px;--angle:'+Math.atan2(b.dy,b.dx)+'rad'
  }
  return groups
}
