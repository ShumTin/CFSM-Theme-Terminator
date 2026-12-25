import {geoNaturalEarth1,geoPath,geoGraticule10} from 'd3-geo'
import type {GeoPermissibleObjects} from 'd3-geo'
import {feature} from 'topojson-client'
import atlas from 'world-atlas/land-110m.json'
import night from '../assets/8k_earth_nightmap.jpg'
import day from '../assets/2k_earth_daymap.jpg'
import clouds from '../assets/2k_earth_clouds.jpg'
import type {Station,Preferences} from './types'

const rad = Math.PI/180
interface PixelLayer {data:Uint8ClampedArray, w:number,h:number}
interface Textures {night:PixelLayer,day:PixelLayer,clouds:PixelLayer}
interface Position {x:number,y:number,depth:number}
interface View {cx:number,cy:number,r:number,tilt:number,lon:number,lat:number,w:number,h:number}
type ShadePixel=(dst:Uint8ClampedArray,o:number,u:number,v:number,x:number,y:number,z:number)=>void
interface MapColors {land:[string,string,string],ocean:string,edge:string,coast:string,grid:string}
const mapColors:Record<Preferences['theme'],MapColors>={
  dark:{land:['#425f85','#233d60','#172538'],ocean:'#0c1827',edge:'#43618b66',coast:'#81a7cd96',grid:'#98bfea2b'},
  light:{land:['#bed4e9','#a2bfdc','#8aaecf'],ocean:'#e2edf9',edge:'#acc6e2',coast:'#769bbf',grid:'#577fa534'}
}
export type Projection = 'globe'|'map'
export const initial={lon:100,lat:-10,zoom:1}
const sphere:GeoPermissibleObjects={type:'Sphere'}
const land = feature(atlas as never,atlas.objects.land as never) as GeoPermissibleObjects
function pixels(g:CanvasRenderingContext2D,y:number,w:number):PixelLayer{
  const h=w/2
  return {data:g.getImageData(0,y,w,h).data,w,h}
}
function previewLayers(img:HTMLImageElement):Textures{
  // 首屏图从上到下依次为夜景、日景和云层，使用与高清图相同的球面投影。
  const c=document.createElement('canvas')
  const w=img.naturalWidth
  c.width=w
  c.height=img.naturalHeight
  const g=c.getContext('2d',{willReadFrequently:true})!
  g.drawImage(img,0,0)
  return {night:pixels(g,0,w),day:pixels(g,w/2,w),clouds:pixels(g,w,w)}
}
async function loadTexture(name:keyof Textures,max:number):Promise<PixelLayer>{
  const img = new Image()
  img.src={night,day,clouds}[name]
  await img.decode()
  const c=document.createElement('canvas')
  c.width=Math.min(max,img.naturalWidth)
  c.height=c.width/2
  const g=c.getContext('2d')!
  g.drawImage(img,0,0,c.width,c.height)
  return pixels(g,0,c.width)
}
function stars(g:CanvasRenderingContext2D,v:View){
  let seed=7421
  function random(){
    seed=(seed*16807)%2147483647
    return seed/2147483647
  }
  for(let i=0;i<v.w*v.h/520;i++){
    const x=random()*v.w,y=random()*v.h,r=random()**6
    g.fillStyle='rgba(203,224,255,'+(.12+random()*.64)+')'
    g.beginPath()
    g.arc(x,y,.29+r*.7,0,Math.PI*2);g.fill()
    if(r>.92) glow(g,x,y,6,[[0,'#bfdcff61'],[1,'#598fff00']])
  }
}
function glow(g:CanvasRenderingContext2D,x:number,y:number,r:number,colors:[number,string][]){
  const grd=g.createRadialGradient(x,y,0,x,y,r)
  colors.forEach(([p,c])=>grd.addColorStop(p,c))
  g.fillStyle=grd
  g.fillRect(x-r,y-r,r*2,r*2)
}
function sky(g:CanvasRenderingContext2D,v:View){
  const {cx,cy,r}=v
  glow(g,cx,cy,r*1.6,[[0.54,'#38599982'],[.63,'#235eba66'],[.76,'#112e6540'],[1,'#09225500']])
  stars(g,v)
  glow(g,cx,cy,r*1.2,[[0,'#0000'],[.82,'#d6f8ff'],[.834,'#7fbfff'],[.838,'#399bffbb'],[.852,'#297aff66'],[.89,'#215bef27'],[1,'#0000']])
}
function daySky(g:CanvasRenderingContext2D,v:View){
  const {cx,cy,r}=v
  glow(g,cx,cy,r*1.35,[[.7,'#689fd95c'],[.74,'#8dcaf694'],[.78,'#a2d0fb50'],[.92,'#b8d9fb24'],[1,'#b8d9fb00']])
  glow(g,cx,cy,r*1.08,[[.9,'#ffffff00'],[.925,'#ffffffed'],[.932,'#fff8'],[1,'#fff0']])
}
function sunrise(g:CanvasRenderingContext2D,v:View){
  const {cx,cy,r}=v
  const a=-.62,b=-Math.sqrt(1-a*a)
  const x=cx+a*r,y=cy+b*r
  g.save()
  g.globalCompositeOperation='screen'
  glow(g,x,y,r*.64,[[0,'#ffa45cbd'],[.3,'#ff723648'],[.65,'#b83b2422'],[1,'#8f160000']])
  glow(g,x,y,r*.19,[[0,'#fffffe'],[.045,'#fff6cf'],[.16,'#ffb55287'],[.49,'#fc631246'],[1,'#fc481000']])
  g.translate(x,y)
  g.rotate(-.22)
  g.scale(1,.013)
  glow(g,0,0,r*.61,[[0,'#ffefcbff'],[.19,'#ffb15e73'],[1,'#ff734700']])
  g.restore()
}
function globePoint(v:View,node:Station):Position {
  const a=node.lat*rad,b=(node.lon-v.lon)*rad,p=v.lat*rad
  const x=Math.sin(b)*Math.cos(a)
  const y=Math.sin(p)*Math.cos(a)*Math.cos(b)-Math.cos(p)*Math.sin(a)
  const depth=Math.sin(p)*Math.sin(a)+Math.cos(p)*Math.cos(a)*Math.cos(b)
  const s=Math.sin(v.tilt),c=Math.cos(v.tilt)
  return {x:v.cx+v.r*(x*c-y*s),y:v.cy+v.r*(x*s+y*c),depth}
}
function sample(layer:PixelLayer,u:number,v:number) {
  return (((layer.h*v)|0)*layer.w+((layer.w*u)|0))*4
}
// 光晕的指数固定，每帧逐像素计算时复用平方项。
function power11(x:number){
  const square=x*x,fifth=square*square*x
  return fifth*fifth*x
}
function nightSurface({night,day,clouds:cloud}:Textures):ShadePixel{
  const n=night.data,d=day.data,k=cloud.data
  return (dst,o,u,v,x,y,z)=>{
    const ni=sample(night,u,v),di=sample(day,u,v),ci=sample(cloud,u,v)
    const ndot=-.62*x-.7846*y
    const sun=Math.max(0,ndot)
    const twilight=Math.max(0,ndot-z*.94)
    const edge=1-z
    const scatter=edge*edge*(.52+.5*sun)
    const air=power11(edge)
    const sunbeam=power11(sun*sun)
    const light=.15+.76*twilight*twilight
    const clouds=k[ci]*(.075+light*.33+sunbeam*.18)
    const city=Math.max(0,n[ni]-5)*1.36*(1-.85*sunbeam)
    const base=d[di+1]*light
    dst[o]=3+base*.43+clouds*.79+city*1.48+scatter*23+air*197+sunbeam*183
    dst[o+1]=11+base*.85+clouds+city*.92+scatter*90+air*143+sunbeam*49
    dst[o+2]=24+base*1.28+clouds*1.32+city*.37+scatter*190+air*128+sunbeam*10
  }
}
function daySurface({day,clouds:cloud}:Textures):ShadePixel{
  const d=day.data,k=cloud.data
  return (dst,o,u,v,x,y,z)=>{
    const di=sample(day,u,v),ci=sample(cloud,u,v)
    const sun=Math.max(0,-.48*x-.54*y+.69*z)
    const light=.76+.35*sun
    // 保留陆地细节，海面取更明亮的蓝色，临近地平线时逐渐融入大气。
    const sea=Math.min(1,Math.max(0,(d[di+2]-d[di]-14)/70))
    const edge=1-z
    const square=edge*edge,fourth=square*square
    const haze=.07+.64*square
    const rim=fourth*fourth*edge
    const clouds=Math.min(1,k[ci]/232)
    const base=light*(1-clouds)*(1-haze)
    const white=255*clouds*(.88+.12*sun)*(1-haze)
    dst[o]=(d[di]*1.08+16-sea*10)*base+white+haze*137+rim*103
    dst[o+1]=(d[di+1]+39+sea*29)*base+white+haze*198+rim*77
    dst[o+2]=(d[di+2]*.83+54+sea*50)*base+white+haze*255+rim*61
  }
}
function projectSurface(view:View,scale:number) {
  const {r,cx,cy,lat,tilt}=view
  const w=Math.ceil(view.w*scale),h=Math.ceil(view.h*scale)
  const pixels=new ImageData(w,h)
  const dst=pixels.data
  // 自转只改变经度，保留每行的球面范围以及每个像素的经纬度、深度。
  const spans=new Int32Array(h*2)
  const coords=new Float32Array(w*h*3)
  const s=Math.sin(lat*rad),c=Math.cos(lat*rad),st=Math.sin(tilt),ct=Math.cos(tilt)
  const inv=1/(r*scale),startX=(0.5/scale-cx)/r
  for(let row=0;row<h;row++){
    const y=(row+.5)*inv-cy/r
    if(Math.abs(y)>=1)continue
    const span=Math.sqrt(1-y*y)
    const from=Math.max(0,Math.ceil((-span-startX)/inv)),to=Math.min(w,Math.ceil((span-startX)/inv))
    spans[2*row]=from
    spans[2*row+1]=to
    for(let col=from;col<to;col++){
      const x=col*inv+startX,z=Math.sqrt(Math.max(0,1-x*x-y*y))
      const u0=x*ct+y*st,v0=y*ct-x*st
      const index=row*w+col
      coords[3*index]=.5+Math.atan2(u0,z*c+v0*s)/(Math.PI*2)
      coords[3*index+1]=Math.min(.999999,.5-Math.asin(Math.max(-1,Math.min(1,z*s-v0*c)))/Math.PI)
      coords[3*index+2]=z
      dst[4*index+3]=255
    }
  }
  function matches(v:View,density:number){
    return scale===density&&view.w===v.w&&view.h===v.h&&r===v.r&&lat===v.lat&&tilt===v.tilt
  }
  function draw(lon:number,shade:ShadePixel,output:HTMLCanvasElement){
    const shift=lon/360
    for(let row=0;row<h;row++){
      const y=(row+.5)*inv-cy/r,to=spans[2*row+1]
      for(let col=spans[2*row];col<to;col++){
        const index=row*w+col
        const u=coords[3*index]+shift
        shade(dst,4*index,u-Math.floor(u),coords[3*index+1],col*inv+startX,y,coords[3*index+2])
      }
    }
    if(output.width!==w)output.width=w
    if(output.height!==h)output.height=h
    output.getContext('2d')!.putImageData(pixels,0,0)
  }
  return {matches,draw}
}
function mapProjection(v:View){
  const pad=Math.min(42,v.w*.06)
  return geoNaturalEarth1().fitExtent([[pad,27],[v.w-pad,v.h-18]],sphere)
}
function world(g:CanvasRenderingContext2D,v:View,colors:MapColors){
  const path=geoPath(mapProjection(v),g)
  const grad=g.createLinearGradient(0,0,0,v.h)
  grad.addColorStop(0,colors.land[0]);grad.addColorStop(.55,colors.land[1]);grad.addColorStop(1,colors.land[2])
  g.beginPath();path(sphere);g.fillStyle=colors.ocean;g.fill()
  g.strokeStyle=colors.edge;g.stroke()
  g.beginPath();path(land);g.fillStyle=grad;g.fill()
  g.lineWidth=.65;g.strokeStyle=colors.coast;g.stroke()
  g.beginPath();path(geoGraticule10());g.lineWidth=.5;g.strokeStyle=colors.grid;g.stroke()
}
const skies={dark:sky,light:daySky}
const surfaces={dark:nightSurface,light:daySurface}
function skyLayer(view:View,theme:Preferences['theme'],ratio:number){
  const layer=document.createElement('canvas')
  layer.width=Math.round(view.w*ratio)
  layer.height=Math.round(view.h*ratio)
  const g=layer.getContext('2d')!
  g.scale(ratio,ratio)
  skies[theme](g,view)
  return {layer,radius:view.r,theme}
}
export class Planet {
  mode:Projection='globe'
  theme:Preferences['theme']='dark'
  camera={...initial}
  private layers?:Textures
  private night?:Promise<PixelLayer>
  private surface=document.createElement('canvas')
  private grid?:ReturnType<typeof projectSurface>
  private sky?:ReturnType<typeof skyLayer>
  private view!:View
  private timer=0
  constructor(private canvas:HTMLCanvasElement,private positions:()=>void){}
  preview(img:HTMLImageElement){
    if(this.layers||!img.naturalWidth)return
    this.layers=previewLayers(img)
    this.canvas.dataset.ready='preview'
    if(this.mode==='globe')this.paint()
  }
  private nightTexture(){
    return this.night??=loadTexture('night',innerWidth<640?2560:5120)
  }
  async load(){
    const nightLayer=this.theme==='light'&&this.layers?this.layers.night:this.nightTexture()
    const [day,clouds,night]=await Promise.all([loadTexture('day',2048),loadTexture('clouds',2048),nightLayer])
    this.layers={night,day,clouds}
    this.canvas.dataset.ready='yes'
    if(this.mode==='globe')this.paint()
  }
  async refineNight(){
    if(this.night||!this.layers||this.canvas.dataset.ready!=='yes')return
    this.layers.night=await this.nightTexture()
    if(this.mode==='globe'&&this.theme==='dark')this.paint()
  }
  private layout():View {
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight
    const {zoom,lon,lat}=this.camera
    const radius=Math.min(w*.434,h*.936)
    return {cx:w*.51,cy:h*.49+radius*.53*zoom,r:radius*zoom,tilt:-.23,lon,lat,w,h}
  }
  locate(node:Station):Position{
    if(this.mode==='globe') return globePoint(this.view,node)
    const [x,y]=mapProjection(this.view)([node.lon,node.lat])!
    return {x,y,depth:1}
  }
  paint(){
    clearTimeout(this.timer)
    const budget=this.canvas.dataset.ready==='preview'?240000:1710000
    this.draw(Math.min(devicePixelRatio*1.28,2,Math.sqrt(budget/Math.max(1,this.canvas.clientWidth*this.canvas.clientHeight))))
  }
  move(){
    this.draw(.52)
    clearTimeout(this.timer)
    this.timer=window.setTimeout(()=>this.paint(),100)
  }
  rotate(seconds:number){
    this.camera.lon=(this.camera.lon-2*seconds+360)%360
    const area=this.canvas.clientWidth*this.canvas.clientHeight
    this.draw(Math.min(devicePixelRatio,1.25,Math.sqrt(240000/Math.max(1,area))))
  }
  focus(n:Station){
    this.camera={lon:n.lon,lat:n.lat-29,zoom:1}
  }
  stop(){
    clearTimeout(this.timer)
  }
  private draw(scale:number){
    this.view=this.layout()
    const v=this.view
    if(!v.w||!v.h)return
    // 贴图未就绪时不单独绘制大气光晕，避免刷新时出现白色球面。
    if(this.mode==='globe'&&!this.layers)return
    const ratio=Math.max(1,Math.min(devicePixelRatio,2))
    const width=Math.round(v.w*ratio),height=Math.round(v.h*ratio)
    if(this.canvas.width!==width)this.canvas.width=width
    if(this.canvas.height!==height)this.canvas.height=height
    const g=this.canvas.getContext('2d')!
    g.setTransform(ratio,0,0,ratio,0,0)
    g.clearRect(0,0,v.w,v.h)
    if(this.mode==='map'){
      g.save()
      world(g,v,mapColors[this.theme])
      g.restore()
    }else {
      // 旋转时星空和大气层位置不变，仅在尺寸、半径或主题变化时重画。
      const sky=this.sky
      if(!sky||sky.layer.width!==width||sky.layer.height!==height||sky.radius!==v.r||sky.theme!==this.theme){
        this.sky=skyLayer(v,this.theme,ratio)
      }
      g.drawImage(this.sky!.layer,0,0,width/ratio,height/ratio)
      if(!this.grid?.matches(v,scale))this.grid=projectSurface(v,scale)
      this.grid.draw(v.lon,surfaces[this.theme](this.layers!),this.surface)
      g.drawImage(this.surface,0,0,this.surface.width/scale,this.surface.height/scale)
      if(this.theme==='dark')sunrise(g,v)
    }
    this.positions()
  }
}
