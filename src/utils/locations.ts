import cities from '../assets/cities.json' with { type: 'json' }
import {isRecord} from './config.js'
import {country} from './format.js'
import {number} from './metrics.js'
import type {Server,Station} from './types'

type City=[lat:number,lon:number,...names:string[]]
export interface Location extends Station {code:string,city?:string,zh?:string}
export interface SavedLocation {cc:string,lat:number,lng:number,city?:string,'zh-Hans'?:string}
type NodeKey={key:string,id:string,name:string,source:number}
type Overrides=Map<string,unknown>
export type LocationChanges=Map<string,SavedLocation|null>
export class InvalidLocations extends Error {}
type LocationFields=Pick<Server,'name'|'tags'|'server_group'> & {public_remark?:string,remark?:string}
const catalog=cities as unknown as Record<string,City[]>
const indexes=new Map<string,Map<string,Location>>()
const ignore=new Set(['server','core','main','private','public','direct','network','speed','digital','alpha','beta',
  'edge','central','north','south','west','east','default','cloud','backup','test','premium','standard'])
const broadNames=new Set(['香港','hongkong','hkg','新加坡','singapore','sin'])

function normalize(name:string){
  return name.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
}

function cityPoint(code:string,[lat,lon,...names]:City):Location{
  return {code,lat,lon,city:names[0],zh:names.find(name=>/^\p{Script=Han}+$/u.test(name))}
}

// 选城与自动定位共用地名和机房缩写。完整命中优先，同级保持城市表顺序。
export function searchCities(code:string,query:string){
  const term=normalize(query).replace(/[^\p{L}\d]/gu,'')
  const cities=catalog[code]??[]
  if(!term)return cities.slice(0,40).map(city=>cityPoint(code,city))
  const exact:City[]=[],prefix:City[]=[],other:City[]=[]
  for(const city of cities){
    const [,,...names]=city
    const keys=names.map(name=>normalize(name).replace(/[^\p{L}\d]/gu,''))
    if(keys.includes(term))exact.push(city)
    else if(keys.some(key=>key.startsWith(term)))prefix.push(city)
    else if(keys.some(key=>key.includes(term)))other.push(city)
  }
  return [...exact,...prefix,...other].slice(0,40).map(city=>cityPoint(code,city))
}

// 只索引当前用到的地区，未知地区只接受无歧义的城市名。
function cityIndex(code:string){
  const saved=indexes.get(code)
  if(saved)return saved
  const index=new Map<string,Location>()
  const ambiguous=new Set<string>()
  for(const cc of code?[code]:Object.keys(catalog)){
    for(const city of catalog[cc]??[]){
      const [,,...names]=city
      const point=cityPoint(cc,city)
      for(const name of names){
        const key=normalize(name).replace(/[^\p{L}\d]/gu,'')
        if(ignore.has(key)||key.length<2)continue
        if(!/\p{Script=Han}/u.test(key)&&key.length<4&&!/^[A-Z][A-Z\d]{1,2}$/.test(name))continue
        if(!code&&/^[a-z]{2}$/.test(key))continue
        const known=index.get(key)
        if(!known)index.set(key,point)
        else if(known.code!==cc)ambiguous.add(key)
      }
    }
  }
  for(const key of ambiguous)index.delete(key)
  indexes.set(code,index)
  return index
}

function findCity(text:string,code:string){
  const words=normalize(text).replace(/(\p{Script=Han}+)/gu,' $1 ').match(/[\p{L}\d]+/gu)?.slice(0,32)
  if(!words)return
  const index=cityIndex(code)
  // 优先完整多词地名。香港、沙田同时出现时保留更具体的沙田。
  let broad:Location|undefined
  for(let length=Math.min(5,words.length);length>0;length--){
    for(let i=0;i<=words.length-length;i++){
      const key=words.slice(i,i+length).join('')
      const point=index.get(key)??index.get(key.replace(/\d+$/,''))
      if(!point)continue
      if(!broadNames.has(key))return point
      broad=point
    }
  }
  // 中文节点名常把国家、城市和线路直接连写。
  for(const word of words){
    if(!/\p{Script=Han}/u.test(word))continue
    for(let size=Math.min(9,word.length-1);size>=2;size--){
      for(let i=word.length-size;i>=0;i--){
        const key=word.slice(i,i+size)
        const point=index.get(key)
        if(!point)continue
        if(!broadNames.has(key))return point
        broad=point
      }
    }
  }
  return broad
}

function parseOverrides(value:unknown):Overrides{
  if(value==null||value==='')return new Map()
  try{
    const parsed=typeof value==='string'?JSON.parse(value):value
    if(isRecord(parsed))return new Map(Object.entries(parsed))
  }catch{
    // 读取时允许回退，写入时必须保留无效的原始配置供管理员修正。
  }
  throw new InvalidLocations('位置配置格式无效')
}

export function coordinateOverrides(value:unknown):Overrides{
  try{return parseOverrides(value)}catch{return new Map()}
}

export function locationOverride(row:NodeKey,sites:Overrides[]){
  const primary=sites[0],local=sites[row.source]
  if(primary.has(row.key))return primary.get(row.key)
  if(local.has(row.id))return local.get(row.id)
  return local.get(row.name)??primary.get(row.name)
}

// 同名配置可能供其他机器使用，恢复自动时仅让当前机器跳过继承的位置。
export function updateLocations(raw:unknown,sites:Overrides[],rows:NodeKey[],changes:LocationChanges){
  const primary=parseOverrides(raw)
  const next=[primary,...sites.slice(1)]
  for(const [key,point] of changes){
    const row=rows.find(item=>item.key===key)
    if(!row)throw new Error('节点已不可用')
    const id=sites.length>1||primary.has(row.key)?row.key:row.id
    if(point)primary.set(id,point)
    else{
      primary.delete(id)
      if(locationOverride(row,next)!=null)primary.set(id,null)
    }
  }
  const values=Object.fromEntries(primary)
  return typeof raw==='string'?JSON.stringify(values):values
}

export function savePoint(point:Location):SavedLocation{
  const value:SavedLocation={cc:point.code,lat:point.lat,lng:point.lon}
  if(point.city)value.city=point.city
  if(point.zh)value['zh-Hans']=point.zh
  return value
}

export function manualPoint(code:string,latitude:string,longitude:string){
  const decimal=/^[+-]?(?:\d+\.?\d*|\.\d+)$/
  if(!code||!decimal.test(latitude.trim())||!decimal.test(longitude.trim()))return
  return position(latitude,longitude,code)
}

function position(latValue:unknown,lonValue:unknown,code:string):Location|undefined{
  const lat=number(latValue),lon=number(lonValue)
  if(lat==null||lon==null||Math.abs(lat)>90||Math.abs(lon)>180)return
  return {lat,lon,code:code||'ZZ'}
}

function customPosition(value:unknown,code:string){
  if(Array.isArray(value)&&value.length===2)return position(value[0],value[1],code)
  if(isRecord(value)){
    const item=value as Record<string,unknown>
    const point=position(item.lat,item.lng??item.lon,country(item.cc)||code)
    if(point&&typeof item.city==='string')point.city=item.city
    if(point&&typeof item['zh-Hans']==='string')point.zh=item['zh-Hans']
    return point
  }
  if(typeof value==='string'&&value.trim())return findCity(value,code)??findCity(value,'')
}

const cityTag=/(?:^|[\s,;|])city\s*[:=]\s*([^,;|]+)/i
const locTag=/(?:^|[^a-z\d])loc\s*[:=]\s*([+-]?(?:\d*\.)?\d+)\s*[,，]\s*([+-]?(?:\d*\.)?\d+)(?![a-z\d.])/i

export function serverLocation(row:LocationFields,region:string,override?:unknown):Location|undefined{
  const code=region==='UN'?'':region
  const manual=customPosition(override,code)
  if(manual)return manual
  const fields=[row.name,row.tags,row.server_group,row.public_remark,row.remark]
    .filter((value):value is string=>typeof value==='string'&&!!value.trim())
  for(const field of fields){
    const city=field.match(cityTag)?.[1]
    const point=city&&findCity(city,code)
    if(point)return point
  }
  for(const field of fields){
    const match=field.match(locTag)
    const point=match&&position(match[1],match[2],code)
    if(point)return point
  }
  for(const field of fields){
    const point=findCity(field,code)
    if(point)return point
  }
}
