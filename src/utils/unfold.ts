import type {PixelLayer,ShadePixel,View} from './earth'
import type {Station} from './types'
import type {mapFrame} from './worldMap'

const rad=Math.PI/180
const mix=(a:number,b:number,t:number)=>a+(b-a)*t

function ease(from:number,to:number,value:number){
  const t=Math.max(0,Math.min(1,(value-from)/(to-from)))
  return t*t*(3-2*t)
}

function globeAxes(v:View,node:Station){
  const a=node.lat*rad,b=(node.lon-v.lon)*rad,p=v.lat*rad
  const x=Math.sin(b)*Math.cos(a)
  const y=Math.sin(p)*Math.cos(a)*Math.cos(b)-Math.cos(p)*Math.sin(a)
  const depth=Math.sin(p)*Math.sin(a)+Math.cos(p)*Math.cos(a)*Math.cos(b)
  const s=Math.sin(v.tilt),c=Math.cos(v.tilt)
  return {x:x*c-y*s,y:x*s+y*c,depth}
}

export function globePoint(view:View,node:Station){
  const {x,y,depth}=globeAxes(view,node)
  return {x:view.cx+view.r*x,y:view.cy+view.r*y,depth}
}

// 保留原视口的球心和半径，摊开时同步消除倾角。两端保留少量速度，避免叠加缓动后停住。
export function unfoldPose(view:View,progress:number){
  const spread=mix(progress,ease(0,1,progress),.52)
  const tilt=1-ease(0,.32,spread)
  const lon=view.lon-360*Math.round(view.lon/360)
  const sphere={
    ...view,tilt:view.tilt*tilt,lat:view.lat*tilt,lon:lon*(1-ease(0,.87,spread))
  }
  return {sphere,spread}
}

// 纬线由半圆逐渐展开成直线。先露出背面的经度，再将两侧的弧度降至零。
// 标记用正向投影，绘制时按同一弧线反查经度，避免海岸和节点各走一条轨迹。
export function unfoldFrame(view:View,map:ReturnType<typeof mapFrame>,spread:number,anchor?:Station & {x:number,y:number}){
  let cx=mix(view.cx,map.x+map.width/2,spread),dy=0
  const span=90*(1+ease(0,.93,spread))
  const bend=Math.max(.0001,Math.PI/2*(1-ease(.12,1,spread)))
  const arc=Math.sin(bend)
  function parallel(lat:number){
    const {v,half}=map.parallel(lat)
    // 底图以外的两极收拢成圆角，避免南极冰盖在消隐前被视口横切。
    const edge=v<0?v*.1:v>1?1+(v-1)*.1:v
    const polar=1-ease(lat>0?85:57,90,Math.abs(lat))
    const y=mix(view.cy-view.r*Math.sin(lat*rad),map.y+map.height*edge,spread)+dy
    const width=mix(view.r*Math.cos(lat*rad),map.width*half*polar,spread)
    return {lat,y,width,half,v}
  }
  function locate(node:Station){
    // 以当前镜头为临时经纬网，首帧与拖动、缩放后的球面完全重合。
    const point=globeAxes(view,node)
    const row=parallel(Math.asin(Math.max(-1,Math.min(1,-point.y)))/rad)
    const delta=Math.atan2(point.x,point.depth)/rad
    const x=cx+row.width*Math.sin(delta/span*bend)/arc
    const depth=span===180?1:Math.min(1,(span-Math.abs(delta))/5)
    return {x,y:row.y,depth}
  }
  // 地区视图沿用放大后的两端取景，让地区中心随投影一起移动，无需先退回世界全图。
  if(anchor){
    const current=locate(anchor),end=map.locate(anchor)
    cx+=mix(anchor.x,end.x,spread)-current.x
    dy=mix(anchor.y,end.y,spread)-current.y
  }
  // 展开中的纵坐标仍随纬度单调变化，每行只反查一次，像素循环中不调用地图投影。
  function scan(y:number){
    let lo=-90,hi=90
    for(let i=0;i<15;i++){
      const mid=(lo+hi)*.5
      if(parallel(mid).y>y)lo=mid
      else hi=mid
    }
    return parallel((lo+hi)*.5)
  }
  const blend=ease(.32,.92,spread)
  const curve=1-ease(0,.78,spread)
  const air=1-ease(0,.26,spread)
  return {cx,span,bend,arc,parallel,locate,scan,blend,curve,air}
}

export type UnfoldFrame=ReturnType<typeof unfoldFrame>

// 着色器每行读取四个数，依次为屏幕半宽、纬度、底图半宽和底图纵坐标。
export function unfoldRows(frame:UnfoldFrame,view:View,height:number){
  const lines=new Float32Array(4*height)
  const scale=height/view.h
  const top=Math.max(0,Math.round(frame.parallel(90).y*scale))
  const bottom=Math.min(height,Math.round(frame.parallel(-90).y*scale))
  for(let y=top;y<bottom;y++){
    const row=frame.scan((y+.5)/scale)
    lines[4*y]=row.width/view.w
    lines[4*y+1]=row.lat*rad
    lines[4*y+2]=row.half
    lines[4*y+3]=row.v
  }
  return lines
}

export function drawUnfold(frame:UnfoldFrame,view:View,shade:ShadePixel,atlas:PixelLayer,canvas:HTMLCanvasElement){
  const {cx,span,arc,bend,scan,parallel,blend,curve}=frame
  const scale=Math.min(devicePixelRatio,Math.sqrt(310000/(view.w*view.h)))
  const w=Math.round(view.w*scale),h=Math.round(view.h*scale)
  const image=new ImageData(w,h)
  const dst=image.data,src=atlas.data
  const top=Math.max(0,Math.round(parallel(90).y*scale))
  const bottom=Math.min(h,Math.round(parallel(-90).y*scale))
  const longitude=span/bend
  const ct=Math.cos(view.tilt),st=Math.sin(view.tilt)
  const cp=Math.cos(view.lat*rad),sp=Math.sin(view.lat*rad)
  for(let y=top;y<bottom;y++){
    const row=scan((y+.5)/scale)
    const start=Math.max(0,Math.round((cx-row.width)*scale))
    const end=Math.min(w,Math.round((cx+row.width)*scale))
    const v=.5-row.lat/180,ny=-Math.sin(row.lat*rad)
    const cosine=Math.cos(row.lat*rad),sy=ny*curve,radius=cosine*curve
    const line=Math.floor(row.v*atlas.h)*atlas.w
    const step=1/(scale*row.width)
    for(let x=start;x<end;x++){
      const offset=(x+.5-cx*scale)*step
      const angle=Math.asin(offset*arc)*longitude
      let lon=view.lon+angle
      let lat=v
      if(view.tilt||view.lat){
        const nx=Math.sin(angle*rad)*cosine,nz=Math.cos(angle*rad)*cosine
        const ry=ny*ct-nx*st
        lon=view.lon+Math.atan2(nx*ct+ny*st,nz*cp+ry*sp)/rad
        lat=Math.min(.999999,.5-Math.asin(Math.max(-1,Math.min(1,nz*sp-ry*cp)))/Math.PI)
      }
      if(lon>=180)lon-=360
      if(lon< -180)lon+=360
      const sx=offset*radius
      const index=(y*w+x)*4
      if(blend<1)shade(dst,index,.5+lon/360,lat,sx,sy,Math.sqrt(Math.max(0,1-sx*sx-sy*sy)))
      if(!blend){
        dst[index+3]=255
        continue
      }
      const source=(line+Math.floor((.5+lon/180*row.half)*atlas.w))*4
      // 海洋逐渐透明，陆地保持实色。南极等被底图裁掉的纬线不延伸边缘像素。
      const land=row.v>=0&&row.v<1?blend*src[source+3]/255:0
      const alpha=1-blend+land
      if(land>0){
        const ratio=land/alpha
        dst[index]=mix(dst[index],src[source],ratio)
        dst[index+1]=mix(dst[index+1],src[source+1],ratio)
        dst[index+2]=mix(dst[index+2],src[source+2],ratio)
      }
      dst[index+3]=255*alpha
    }
  }
  if(canvas.width!==w)canvas.width=w
  if(canvas.height!==h)canvas.height=h
  canvas.getContext('2d')!.putImageData(image,0,0)
}
