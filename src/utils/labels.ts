import type {Planet,Projection} from './earth'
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
interface Anchor{dx:number,dy:number,u:number,v:number}
interface Layout extends Size{
  mode:Projection
  labels:Preferences['labels']
  groups:Map<string,string[]>
  anchors:Map<string,Anchor>
  pending:Map<string,number>
}
function overlaps(a:Box,b:Box,gap:number){
  return a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y
}
function fits(box:Box,view:Size){
  return box.x>=3&&box.y>=2&&box.x+box.w<=view.w-4&&box.y+box.h<=view.h-4
}
function anchorAt(point:Point,box:LabelBox):Anchor{
  const {dx,dy}=box
  // 保存引线端点在标签上的比例，延迟读数变宽时仍然贴住原来那一侧。
  return {dx,dy,u:(point.x+dx-box.x)/box.w,v:(point.y+dy-box.y)/box.h}
}
function keepLabel(label:Box,anchor:Anchor,view:Size,blocks:Box[]){
  const {x,y,w,h}=label
  const left=x+anchor.dx-w*anchor.u,top=y+anchor.dy-h*anchor.v
  const box={x:limit(left,3,view.w-w-4),y:limit(top,2,view.h-h-4),w,h}
  // 轻微相撞时只沿较短的方向让开，保留比新标签更小的间距。
  for(const r of blocks){
    if(!overlaps(r,box,2))continue
    const dx=box.x+w/2<r.x+r.w/2?r.x-2-w-box.x:r.x+r.w+2-box.x
    const dy=box.y+h/2<r.y+r.h/2?r.y-2-h-box.y:r.y+r.h+2-box.y
    if(Math.abs(dx)<Math.abs(dy))box.x+=dx
    else box.y+=dy
  }
  const mx=box.x-left,my=box.y-top
  const dx=anchor.dx+mx,dy=anchor.dy+my
  if(Math.hypot(mx,my)>6||Math.hypot(dx,dy)>110||!fits(box,view))return
  if(overlaps(box,{x:x-7,y:y-7,w:14,h:14},1))return
  if(blocks.some(r=>overlaps(r,box,1)))return
  return {...box,dx,dy}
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
function avoidLabels(point:Point,boxes:LabelBox[],blocks:Box[],lines:Leader[],gap:number){
  let close:LabelBox|undefined,fallback:LabelBox|undefined
  for(const box of boxes){
    if(blocks.some(r=>overlaps(r,box,gap)))continue
    fallback??=box
    const leader={x:point.x,y:point.y,dx:box.dx,dy:box.dy}
    if(lines.some(line=>crossesLabel(line,box))||blocks.some(r=>crossesLabel(leader,r)))continue
    if(gap>=4||!blocks.some(r=>overlaps(r,box,4)))return box
    close??=box
  }
  return close??fallback
}

const offsets=[[32,-22],[-32,-22],[34,28],[-34,28],[33,0],[-33,0],[19,55],[-19,55],[20,-55],[-20,-55]]
function findLabel(label:Box,view:Layout,blocks:Box[],lines:Leader[]){
  const {x,y,w,h}=label
  const q=innerWidth<=760?.48:innerWidth<=950?.7:1
  const boxes=offsets.map(([dx,dy])=>({x:x+dx*q-(dx<0?w:0),y:y+dy*q-h/2,w,h,dx:dx*q,dy:dy*q}))
  if(view.labels==='auto')boxes.push(...extraLabelPositions(label,view))
  const valid=boxes.filter(b=>fits(b,view))
  const fallback=valid[0]||boxes[0]
  if(view.labels!=='auto')return {box:valid.find(b=>!blocks.some(r=>overlaps(r,b,4)))||fallback}
  // 静态地图可以搜索全图空隙，旋转的球面只在节点附近找位置。
  const free=avoidLabels(label,valid,blocks,lines,view.mode==='map'?1:4)??
    (view.mode==='map'?nearestGap(label,view,blocks):undefined)
  return {box:free??fallback,crowded:!free}
}
export function placeMarkers(planet:Planet,canvas:HTMLElement,markers:Marker[],labels:Preferences['labels'],focus:string,previous?:Layout):Layout{
  const w=canvas.clientWidth,h=canvas.clientHeight
  const layout:Layout={w,h,mode:planet.mode,labels,groups:new Map(),anchors:new Map(),pending:new Map()}
  if(!w||!h)return layout
  const {groups,anchors,pending}=layout
  const last=planet.mode==='globe'&&previous?.mode==='globe'&&previous.labels===labels&&
    previous.w===w&&previous.h===h?previous:undefined
  const now=performance.now()
  const mobile=innerWidth<=760
  const automatic=labels==='auto'
  const blocks:Box[]=[]
  const lines:Leader[]=[]
  const mergeDistance=mobile?24:automatic?14:19
  const points=markers.map(marker=>({...marker,...planet.locate(marker)}))
  const visible=points.filter(p=>p.depth>.045&&p.x>12&&p.x<w-12&&p.y>12&&p.y<h-15)
  const priority=(p:Marker)=>Number(p.key===focus)*100+Number(p.offline)*10+Number(p.matches)*2+(last?.anchors.has(p.key)?1:0)
  const canvasBox=canvas.getBoundingClientRect()
  for(const element of document.querySelectorAll('#space .modes,#tools,#overviewMain')){
    const r=element.getBoundingClientRect()
    if(r.width)blocks.push({x:r.x-canvasBox.x,y:r.y-canvasBox.y,w:r.width,h:r.height})
  }
  // 常显模式不因其他标签靠近而换边，仍要给固定控件留出空间。
  const obstacles=labels==='all'?blocks.slice():blocks
  visible.sort((a,b)=>priority(b)-priority(a))
  const hidden=new Set<string>()
  for(const p of visible){
    if(hidden.has(p.key))continue
    const group=[p.key]
    const members=new Set(last?.groups.get(p.key))
    for(const q of visible){
      if(q===p||hidden.has(q.key)||groups.has(q.key))continue
      // 已合并的点要再分开几像素才拆组，避免在边界反复切换。
      const distance=mergeDistance+(members.has(q.key)?4:0)
      if((q.x-p.x)**2+(q.y-p.y)**2<distance**2){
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
  for(const {p,size,ht} of sizes){
    const {x,y,pin,key}=p
    const label={x,y,w:size,h:ht}
    const old=last?.anchors.get(key)
    const retained=old&&keepLabel(label,old,layout,obstacles)
    const {box:b,crowded}=retained?{box:retained}:findLabel(label,layout,blocks,lines)
    const quiet=(labels==='off'||crowded||!p.matches)&&focus!==key
    pin.classList.toggle('dim',!p.matches)
    pin.classList.toggle('highlight',focus===key)
    if(!quiet){
      anchors.set(key,anchorAt(p,b))
      // 原位置确实放不下时先只显示圆点，新位置稳定后再展示标签。
      if(automatic&&key!==focus&&last?.groups.has(key)){
        const until=retained?last.pending.get(key):now+240
        if(until&&until>now)pending.set(key,until)
      }
      blocks.push(b)
      lines.push({x,y,dx:b.dx,dy:b.dy})
    }
    pin.classList.toggle('quiet',quiet||pending.has(key))
    pin.style.translate=x+'px '+y+'px'
    pin.style.setProperty('--x',(13+b.x-x).toFixed(2)+'px')
    pin.style.setProperty('--y',(13+b.y+ht/2-y).toFixed(2)+'px')
    pin.style.setProperty('--len',Math.hypot(b.dx,b.dy).toFixed(2)+'px')
    pin.style.setProperty('--angle',Math.atan2(b.dy,b.dx).toFixed(4)+'rad')
  }
  return layout
}
