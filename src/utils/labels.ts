import type {Planet,Projection} from './earth'
import type {MapPoint} from './mapLinks'
import type {Station,Preferences} from './types'

const limit=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value))
export interface Marker extends Station {
  key:string
  count:number
  name:string
  offline:boolean
  warning:boolean
  matches:boolean
  description:string
  pin:HTMLButtonElement
}
interface Point{x:number,y:number}
type MarkerView=Pick<Planet,'locate'|'region'>
interface Size{w:number,h:number}
interface Box extends Point,Size{}
interface Leader extends Point{dx:number,dy:number}
interface LabelBox extends Leader,Size{}
interface Anchor{dx:number,dy:number,u:number,v:number}
interface Layout extends Size{
  mode:Projection
  labels:Preferences['labels']
  groups:Map<string,string[]>
  locations:MapPoint[]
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
const mapOffsets=[[32,-24],[40,0],...offsets]
function findLabel(label:Box,view:Layout,blocks:Box[],lines:Leader[],side:number){
  const {x,y,w,h}=label
  const q=innerWidth<=760?.48:innerWidth<=950?.7:1
  const candidates=view.mode==='map'?mapOffsets:offsets
  const boxes=candidates.map(([dx,dy])=>({x:x+dx*q-(dx<0?w:0),y:y+dy*q-h/2,w,h,dx:dx*q,dy:dy*q}))
  if(Math.abs(side)===2){
    const dy=Math.sign(side)*Math.max(16,24*q)
    boxes.unshift({x:x-w/2,y:y+dy-(dy<0?h:0),w,h,dx:0,dy})
  }else if(side){
    const dx=side*Math.max(17,28*q)
    boxes.unshift({x:x+dx-(dx<0?w:0),y:y-h/2,w,h,dx,dy:0})
  }
  const avoid=view.labels==='auto'||(view.mode==='map'&&view.labels==='all')
  if(avoid)boxes.push(...extraLabelPositions(label,view))
  const valid=boxes.filter(b=>fits(b,view))
  const fallback=valid[0]||boxes[0]
  if(!avoid)return {box:valid.find(b=>!blocks.some(r=>overlaps(r,b,4)))||fallback}
  // 世界地图可以搜索全图空隙，展开后避免跨过密集的节点连出过长的引线。
  const free=avoidLabels(label,valid,blocks,lines,view.mode==='map'?1:4)??
    (view.mode==='map'&&!side?nearestGap(label,view,blocks):undefined)
  if(!free&&side){
    // 拥挤时把悬停和键盘焦点的标签放到上边缘，避免遮住相邻圆点。
    const left=limit(x-w/2,4,view.w-w-4)
    return {box:{x:left,y:3,w,h,dx:limit(x,left+6,left+w-6)-x,dy:3+h-y},crowded:true}
  }
  return {box:free??fallback,crowded:!free&&view.labels==='auto'}
}
// 从正上方顺时针均分圆周。超过八台时，单圈相邻点会挡住彼此的点击中心。
function regionOffsets(count:number){
  if(count===1)return [{x:0,y:0}]
  const offsets:Point[]=[]
  let rings=1
  while(4*rings*(rings+1)<count)rings++
  for(let ring=1;ring<=rings;ring++){
    const end=Math.round(count*ring*(ring+1)/(rings*(rings+1)))
    const size=end-offsets.length
    for(let i=0;i<size;i++){
      const angle=2*Math.PI*i/size
      offsets.push({x:18*ring*Math.sin(angle),y:-18*ring*Math.cos(angle)})
    }
  }
  return offsets
}

// 两个相邻网格在小屏幕上也可能相撞，只让开被挡住的点，不移动其他城市。
function clearPoint(point:Point,placed:Point[],w:number,h:number){
  const obstacle=({x,y}:Point)=>placed.find(p=>(p.x-x)**2+(p.y-y)**2<13.5**2)
  const other=obstacle(point)
  if(!other)return point
  const direction=Math.atan2(point.y-other.y,point.x-other.x)
  for(let r=14;r<=70;r+=14){
    for(let i=0;i<8;i++){
      const angle=direction+i*Math.PI/4
      const x=point.x+r*Math.cos(angle),y=point.y+r*Math.sin(angle)
      if(x>13&&x<w-13&&y>13&&y<h-16&&!obstacle({x,y}))return {x,y}
    }
  }
  return point
}

export function markerPoints(planet:MarkerView,markers:Marker[],w:number,h:number){
  if(!planet.region)return markers.map(marker=>({...marker,...planet.locate(marker),side:0}))
  const groups=new Map<string,Marker[]>()
  for(const marker of markers){
    const key=Math.round(marker.lat/.2)+','+Math.round(marker.lon/.2)
    const list=groups.get(key)
    if(list)list.push(marker)
    else groups.set(key,[marker])
  }
  const placed:Point[]=[]
  const progress=planet.region.progress
  return [...groups.values()].flatMap(group=>{
    const offsets=regionOffsets(group.length)
    return group.map((marker,i)=>{
      const base=planet.locate(marker)
      const delta=offsets[i]
      const point=clearPoint({x:base.x+delta.x*progress,y:base.y+delta.y*progress},placed,w,h)
      placed.push(point)
      const side=Math.abs(delta.x)>.01?Math.sign(delta.x):Math.sign(delta.y)*2||(point.x<w/2?-1:1)
      return {...marker,...point,depth:base.depth,side}
    })
  })
}
export function placeMarkers(planet:Planet,canvas:HTMLElement,markers:Marker[],labels:Preferences['labels'],focus:string,previous?:Layout):Layout{
  const w=canvas.clientWidth,h=canvas.clientHeight
  const layout:Layout={w,h,mode:planet.mode,labels,groups:new Map(),locations:[],anchors:new Map(),pending:new Map()}
  if(!w||!h)return layout
  const {groups,anchors,pending}=layout
  const last=!planet.region&&planet.mode==='globe'&&previous?.mode==='globe'&&previous.labels===labels&&
    previous.w===w&&previous.h===h?previous:undefined
  const now=performance.now()
  const mobile=innerWidth<=760
  const automatic=labels==='auto'
  const blocks:Box[]=[]
  const lines:Leader[]=[]
  const mergeDistance=mobile?24:automatic?14:19
  // 地图快铺平时，按最终落点确定标签方向。圆点和连线仍跟随当前帧的陆地。
  const target=planet.mapTarget
  const points=markerPoints(target?{region:planet.region,locate:target.locate}:planet,markers,w,h)
  const moving=target&&new Map(markerPoints(planet,markers,w,h).map(point=>[point.key,point]))
  const visible=points.filter(p=>p.depth>.045&&p.x>12&&p.x<w-12&&p.y>12&&p.y<h-15)
  const priority=(p:Marker)=>Number(p.key===focus)*100+Number(p.offline)*10+Number(p.matches)*2+(last?.anchors.has(p.key)?1:0)
  const canvasBox=canvas.getBoundingClientRect()
  for(const element of document.querySelectorAll('#space .modes,#space .regionNav,#tools,#overviewMain')){
    const r=element.getBoundingClientRect()
    if(r.width)blocks.push({x:r.x-canvasBox.x,y:r.y-canvasBox.y,w:r.width,h:r.height})
  }
  // 地球常显模式不因其他标签靠近而换边，仍要给固定控件留出空间。
  const obstacles=labels==='all'?blocks.slice():blocks
  visible.sort((a,b)=>priority(b)-priority(a))
  const hidden=new Set<string>()
  for(const p of visible){
    if(hidden.has(p.key))continue
    const group=[p.key]
    let {offline,warning,count}=p
    const members=new Set(last?.groups.get(p.key))
    let tight=false
    for(const q of visible){
      if(planet.region){
        if(q!==p&&(q.x-p.x)**2+(q.y-p.y)**2<20**2)tight=true
        continue
      }
      if(q===p||hidden.has(q.key)||groups.has(q.key))continue
      // 已合并的点要再分开几像素才拆组，避免在边界反复切换。
      const distance=mergeDistance+(members.has(q.key)?4:0)
      if((q.x-p.x)**2+(q.y-p.y)**2<distance**2){
        hidden.add(q.key)
        group.push(q.key)
        count+=q.count
        offline||=q.offline
        warning||=q.warning
      }
    }
    groups.set(p.key,group)
    // 连线使用最终显示的圆点位置，状态取整组最严重的一项。
    if(planet.mode==='map'){
      const {x,y}=moving?.get(p.key)??p
      const location:MapPoint={x,y,key:p.key,offline,warning}
      if(moving)location.target={x:p.x,y:p.y}
      layout.locations.push(location)
    }
    p.pin.classList.toggle('tight',tight)
    p.pin.classList.toggle('cluster',count>1)
    if(count>1&&p.pin.dataset.count!==String(count))p.pin.dataset.count=String(count)
    else if(count===1&&p.pin.dataset.count)delete p.pin.dataset.count
    const radius=count>1?11:7
    blocks.push({x:p.x-radius,y:p.y-radius,w:2*radius,h:2*radius})
  }
  for(const p of points){
    const show=groups.has(p.key)
    if(p.pin.hidden===show)p.pin.hidden=!show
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
    const {box:b,crowded}=retained?{box:retained}:findLabel(label,layout,blocks,lines,p.side)
    const quiet=(labels==='off'||crowded||(!p.matches&&!planet.region))&&focus!==key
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
    const point=moving?.get(key)??p
    if(pin.style.opacity)pin.style.opacity=''
    pin.style.translate=point.x+'px '+point.y+'px'
    pin.style.setProperty('--x',(13+b.x-x).toFixed(2)+'px')
    pin.style.setProperty('--y',(13+b.y+ht/2-y).toFixed(2)+'px')
    pin.style.setProperty('--len',Math.hypot(b.dx,b.dy).toFixed(2)+'px')
    pin.style.setProperty('--angle',Math.atan2(b.dy,b.dx).toFixed(4)+'rad')
  }
  return layout
}
