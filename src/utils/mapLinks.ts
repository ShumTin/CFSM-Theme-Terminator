import type {Station} from './types'
import {number} from './metrics.js'

interface Point{x:number,y:number}
export interface MapPoint extends Point{
  key:string
  offline:boolean
  warning:boolean
  target?:Point
}
interface MapLink{
  key:string
  path:string
  state:'ok'|'warn'|'down'
}

export function hubLocation(value:unknown):Station|undefined{
  if(typeof value!=='string')return
  const parts=value.split(/[,，]/)
  if(parts.length!==2)return
  const [lat,lon]=parts.map(number)
  if(lat==null||lon==null||Math.abs(lat)>90||Math.abs(lon)>180)return
  return {lat,lon}
}

function link(a:MapPoint,b:MapPoint):MapLink{
  // 控制点只往屏幕上方抬，南北向的短线不会向两侧鼓起。
  const lift=Math.hypot(b.x-a.x,b.y-a.y)*.18
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2-lift
  return {
    key:a.key+'/'+b.key,
    path:`M${a.x} ${a.y} Q${x} ${y} ${b.x} ${b.y}`,
    state:a.offline||b.offline?'down':a.warning||b.warning?'warn':'ok'
  }
}

// 展开途中按最终落点选择邻居，绘制仍跟随圆点，避免两条相近的边在收尾时反复换线。
function destination(point:MapPoint){
  return point.target??point
}
function byPosition(a:MapPoint,b:MapPoint){
  const left=destination(a),right=destination(b)
  return left.x-right.x||left.y-right.y
}

export function hubLinks(hub:Point,points:MapPoint[]):MapLink[]{
  const center={...hub,key:'hub',offline:false,warning:false}
  return points.filter(p=>p.x!==hub.x||p.y!==hub.y).sort(byPosition).map(p=>link(center,p))
}

export function nearestLinks(points:MapPoint[]):MapLink[]{
  if(points.length<2)return []
  const [first,...rest]=[...points].sort(byPosition)
  const pending=rest.map(to=>({to,from:first,distance:Infinity}))
  const links:MapLink[]=[]
  let current=first
  // 每次只用新接入的点更新候选边，构建屏幕距离最短的生成树。
  while(pending.length){
    let best=0
    const start=destination(current)
    for(const [i,edge] of pending.entries()){
      const end=destination(edge.to)
      const distance=(end.x-start.x)**2+(end.y-start.y)**2
      if(distance<edge.distance){
        edge.from=current
        edge.distance=distance
      }
      if(edge.distance<pending[best].distance)best=i
    }
    const [next]=pending.splice(best,1)
    links.push(link(next.from,next.to))
    current=next.to
  }
  return links
}
