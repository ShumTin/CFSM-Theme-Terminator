import {geoNaturalEarth1Raw,geoProjection} from 'd3-geo'
import type {Station} from './types'
import type {RegionView} from './regionView'

// 昼夜底图共用 Natural Earth I 投影。原图 2400×1120，赤道两端各留 28 像素，
// 北纬 85° 和南纬 56.75° 分别落在第 17 和 1098 行。
const rad=Math.PI/180
const east=geoNaturalEarth1Raw(Math.PI,0)[0]
const north=geoNaturalEarth1Raw(0,85*rad)[1]
const south=geoNaturalEarth1Raw(0,-56.75*rad)[1]
const unitX=(1200-28)/2400/east
const unitY=(1098-17)/1120/(north-south)
const equator=17/1120+north*unitY

// 每条纬线在底图中的半宽和纵坐标，供球面展开时按原经纬度读取陆地。
function mapParallel(lat:number){
  const [x,y]=geoNaturalEarth1Raw(Math.PI,lat*rad)
  return {half:x*unitX,v:equator-y*unitY}
}

// 按投影后的范围取景，给边缘的圆点、标签和返回按钮留出空间。
export function fitRegion(points:{x:number,y:number}[],w:number,h:number,limit:number){
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(const {x,y} of points){
    left=Math.min(left,x)
    right=Math.max(right,x)
    top=Math.min(top,y)
    bottom=Math.max(bottom,y)
  }
  const width=w-Math.min(w*.36,260)
  const height=h-Math.min(h*.65,160)
  let scale=limit
  if(right>left)scale=Math.min(scale,width/(right-left))
  if(bottom>top)scale=Math.min(scale,height/(bottom-top))
  return {x:(left+right)/2,y:(top+bottom)/2,scale}
}

export function mapFrame(w:number,h:number,viewport:number,region?:RegionView){
  const mobile=viewport<=760
  const maxWidth=Math.max(1,w-(mobile?24:40))
  let height=Math.max(1,Math.min(h-(mobile?6:26),maxWidth*1120/2400))
  let width=Math.min(maxWidth,height*2400/1120*1.065)
  let x=(w-width)/2-(mobile?0:Math.min(17,(w-width)/8))
  let y=(h-height)/2+(mobile?0:3)
  const sx=width*unitX
  const sy=height*unitY
  const projection=geoProjection((lon,lat)=>{
    const [u,v]=geoNaturalEarth1Raw(lon,lat)
    return [u,v*sy/sx]
  }).scale(sx).translate([x+width/2,y+height*equator])
  if(region){
    // 底图、矢量回退和标记使用同一个缩放中心。
    const points=region.points.map(point=>{
      const [x,y]=projection([point.lon,point.lat])!
      return {x,y}
    })
    const target=fitRegion(points,w,h,Math.min(8,h*.68/(14*rad*sy)))
    const {x:px,y:py}=target
    const t=region.progress,scale=target.scale**t
    x=px+(w/2-px)*t+(x-px)*scale
    y=py+(h/2-py)*t+(y-py)*scale
    width*=scale
    height*=scale
    projection.scale(sx*scale).translate([x+width/2,y+height*equator])
  }
  projection.clipExtent([[x,y],[x+width,y+height]])

  function locate(node:Station){
    const [px,py]=projection([node.lon,node.lat])!
    // 底图裁去了南极大陆，极区节点仍可从地图边缘访问。
    return {x:px,y:Math.max(13,Math.min(h-16,py)),depth:1}
  }
  return {x,y,width,height,projection,locate,parallel:mapParallel}
}
