import type {Station} from './types'

export interface RegionView extends Station{
  progress:number
  points:Station[]
}

export function regionCenter(points:Station[]):Station{
  let lat=0,lon=0
  // 日期变更线两侧的相邻城市先换到同一经度区间，避免中心落到地球背面。
  const origin=points[0].lon
  for(const point of points){
    lat+=point.lat
    const delta=point.lon-origin
    lon+=point.lon+(delta>180?-360:delta< -180?360:0)
  }
  lon/=points.length
  return {lat:lat/points.length,lon:lon>180?lon-360:lon< -180?lon+360:lon}
}

// 先按地区保留全部节点，屏幕上的临时聚合只决定哪些地区一起展开。
export function serversByRegion<T extends {location:Station & {code:string}|null}>(cards:T[]){
  const regions=new Map<string,T[]>()
  for(const card of cards){
    if(!card.location)continue
    const {code}=card.location
    const members=regions.get(code)
    if(members)members.push(card)
    else regions.set(code,[card])
  }
  return regions
}
