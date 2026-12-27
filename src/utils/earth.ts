import {geoPath} from 'd3-geo'
import type {GeoPermissibleObjects} from 'd3-geo'
import {feature} from 'topojson-client'
import atlas from 'world-atlas/land-110m.json'
import night from '../assets/8k_earth_nightmap.jpg'
import day from '../assets/2k_earth_daymap.jpg'
import clouds from '../assets/2k_earth_clouds.jpg'
import mapDay from '../assets/map-day.webp'
import mapNight from '../assets/map-night.webp'
import type {Station,Preferences} from './types'
import type {RegionView} from './regionView'
import {channel,createGlobeGL} from './earthGL'
import {fitRegion,mapFrame} from './worldMap'
import {drawUnfold,globePoint,unfoldFrame,unfoldPose} from './unfold'
import type {UnfoldFrame} from './unfold'

const rad = Math.PI/180
export interface PixelLayer {data:Uint8Array,w:number,h:number}
export type SurfaceImage=HTMLImageElement|ImageBitmap
export interface Textures {readonly night:PixelLayer,readonly day:PixelLayer,readonly clouds:PixelLayer}
export interface Atmosphere {layer:HTMLCanvasElement,flare?:HTMLCanvasElement,view:View,theme:Preferences['theme']}
interface Position {x:number,y:number,depth:number}
export interface View {cx:number,cy:number,r:number,tilt:number,lon:number,lat:number,w:number,h:number}
export type ShadePixel=(dst:Uint8ClampedArray,o:number,u:number,v:number,x:number,y:number,z:number)=>void
const maps={dark:{src:mapNight,fill:'#254265'},light:{src:mapDay,fill:'#9ebeb9'}}
export type Projection = 'globe'|'map'
export const initial={lon:100,lat:-10,zoom:1}
const land = feature(atlas as never,atlas.objects.land as never) as GeoPermissibleObjects
function pixels(g:CanvasRenderingContext2D,y:number,w:number):PixelLayer{
  const h=w/2
  return {data:new Uint8Array(g.getImageData(0,y,w,h).data.buffer),w,h}
}
function previewLayers(img:HTMLImageElement):Textures{
  // 首屏图从上到下依次为夜景、日景和云层，使用与高清图相同的球面投影。
  const c=document.createElement('canvas')
  const w=img.naturalWidth
  c.width=w
  c.height=img.naturalHeight
  const g=c.getContext('2d',{willReadFrequently:true})!
  g.drawImage(img,0,0)
  return {night:channel(pixels(g,0,w),0),day:pixels(g,w/2,w),clouds:channel(pixels(g,w,w),0)}
}
async function loadImage(url:string):Promise<SurfaceImage>{
  // 同源贴图在后台解码，避免切换时同步解码整张地图或高清地球。外部静态站沿用图片加载策略。
  if(typeof createImageBitmap==='function'&&new URL(url,document.baseURI).origin===location.origin){
    try{
      const response=await fetch(url)
      if(response.ok)return await createImageBitmap(await response.blob(),{premultiplyAlpha:'premultiply'})
    }catch{
      // 部分浏览器可显示图片，但不能直接从该文件创建位图。
    }
  }
  const img=new Image()
  img.src=url
  await img.decode()
  return img
}
function texture(img:SurfaceImage,max:number):PixelLayer{
  const c=document.createElement('canvas')
  c.width=Math.min(max,img.width)
  c.height=c.width/2
  const g=c.getContext('2d',{willReadFrequently:true})!
  g.drawImage(img,0,0,c.width,c.height)
  return pixels(g,0,c.width)
}
// 地球只保留采样数据，读完即释放高清位图。地图还要直接绘制，保留到视图销毁。
function globeTexture(img:SurfaceImage,max:number){
  const layer=texture(img,max)
  if('close' in img)img.close()
  return layer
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
function sample(layer:PixelLayer,u:number,v:number) {
  return ((layer.h*v)|0)*layer.w+((layer.w*u)|0)
}
// 光晕的指数固定，每帧逐像素计算时复用平方项。
function power11(x:number){
  const square=x*x,fifth=square*square*x
  return fifth*fifth*x
}
function nightSurface({night,day,clouds:cloud}:Textures):ShadePixel{
  const n=night.data,d=day.data,k=cloud.data
  return (dst,o,u,v,x,y,z)=>{
    const ni=sample(night,u,v),di=sample(day,u,v)*4,ci=sample(cloud,u,v)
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
    const di=sample(day,u,v)*4,ci=sample(cloud,u,v)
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
    return scale===density&&view.w===v.w&&view.h===v.h&&cx===v.cx&&cy===v.cy&&r===v.r&&lat===v.lat&&tilt===v.tilt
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
const skies={dark:sky,light:daySky}
const surfaces={dark:nightSurface,light:daySurface}
function skyLayer(view:View,ratio:number,draw:typeof sky){
  const layer=document.createElement('canvas')
  layer.width=Math.ceil(view.w*ratio)
  layer.height=Math.ceil(view.h*ratio)
  const g=layer.getContext('2d',{willReadFrequently:true})!
  g.scale(ratio,ratio)
  draw(g,view)
  return layer
}
export class Planet {
  mode:Projection='globe'
  theme:Preferences['theme']='dark'
  camera={...initial}
  region?:RegionView
  unfold?:number
  private folded?:UnfoldFrame
  private atlas?:{image:SurfaceImage,pixels:PixelLayer}
  private layers?:Textures
  private waitingTextures:(()=>void)[]=[]
  private nightRequested=false
  private canvas=document.createElement('canvas')
  private surface=document.createElement('canvas')
  private gpu:ReturnType<typeof createGlobeGL>=null
  private grid?:ReturnType<typeof projectSurface>
  private map!:ReturnType<typeof mapFrame>
  private mapImages:Partial<Record<Preferences['theme'],SurfaceImage>>={}
  private mapRequests:Partial<Record<Preferences['theme'],Promise<SurfaceImage|undefined>>>={}
  private sky?:Atmosphere
  private view!:View
  private disposed=false
  constructor(private stage:HTMLElement,private positions:()=>void){
    this.canvas.className='earth2d'
    this.surface.addEventListener('webglcontextlost',this.onLost)
    this.surface.addEventListener('webglcontextrestored',this.onRestored)
  }
  get accelerated(){
    return !!this.gpu
  }
  private connect(){
    try{this.gpu=createGlobeGL(this.surface)}
    catch{this.gpu=null}
  }
  private onLost=(event:Event)=>{
    event.preventDefault()
    this.gpu=null
    this.paint()
  }
  private onRestored=()=>{
    this.connect()
    if(this.mode==='globe')this.paint()
  }
  dispose(){
    this.disposed=true
    this.finishUnfold()
    for(const image of Object.values(this.mapImages))if(image&&'close' in image)image.close()
    this.surface.removeEventListener('webglcontextlost',this.onLost)
    this.surface.removeEventListener('webglcontextrestored',this.onRestored)
    this.gpu?.dispose()
    this.gpu=null
  }
  preview(img:HTMLImageElement){
    if(this.layers||!img.naturalWidth)return
    this.layers=previewLayers(img)
    this.stage.dataset.ready='preview'
    if(this.mode==='globe')this.paint()
  }
  private nightTexture(img:SurfaceImage){
    const size=Math.min(this.gpu?.limit??5120,innerWidth<640?2560:5120)
    return channel(globeTexture(img,size),0)
  }
  private async prepareSurface(){
    // 高清图并行下载，先让浏览器把首屏预览提交到屏幕，再创建 WebGL 上下文。
    await new Promise<void>(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
    if(!this.disposed&&!this.gpu)this.connect()
  }
  // 下载可以和切换并行。读取大图像素、替换球面和上传纹理要等最后一帧已经提交。
  private waitForTransition(){
    if(!this.disposed&&this.unfold!=null)return new Promise<void>(resolve=>this.waitingTextures.push(resolve))
  }
  async load(){
    this.nightRequested=this.theme==='dark'||!this.layers
    const [land,cloud,lights]=await Promise.all([
      loadImage(day),loadImage(clouds),this.nightRequested?loadImage(night):null,this.prepareSurface()
    ])
    await this.waitForTransition()
    if(this.disposed)return
    const size=Math.min(this.gpu?.limit??2048,innerWidth<640?1536:2048)
    this.layers={
      day:globeTexture(land,size),
      clouds:channel(globeTexture(cloud,size),0),
      night:lights?this.nightTexture(lights):this.layers!.night
    }
    this.stage.dataset.ready='yes'
    if(this.mode==='globe')this.paint()
  }
  async refineNight(){
    if(this.nightRequested||!this.layers||this.stage.dataset.ready!=='yes')return
    this.nightRequested=true
    try{
      const img=await loadImage(night)
      await this.waitForTransition()
      if(this.disposed)return
      this.layers={...this.layers,night:this.nightTexture(img)}
      if(this.mode==='globe'&&this.theme==='dark')this.paint()
    }catch(error){
      this.nightRequested=false
      throw error
    }
  }
  private layout():View {
    const w=this.stage.clientWidth,h=this.stage.clientHeight
    const {zoom,lon,lat}=this.camera
    const radius=Math.min(w*.434,h*.936)
    const view={cx:w*.51,cy:h*.49+radius*.53*zoom,r:radius*zoom,tilt:-.23,lon,lat,w,h}
    if(this.region){
      // 走较短的经度方向，保留原相机，退出地区后可回到原先的角度和倍率。
      const t=this.region.progress
      const target={...view,cx:0,cy:0,r:1,tilt:0,lon:this.region.lon,lat:this.region.lat-36}
      const {points}=this.region
      if(points.some(point=>globePoint(target,point).depth<.1))target.lat=this.region.lat
      const bounds=fitRegion(points.map(point=>globePoint(target,point)),w,h,h*.68/(14*rad))
      view.lon+=((this.region.lon-lon+540)%360-180)*t
      view.lat+=(target.lat-lat)*t
      view.r+=(bounds.scale-view.r)*t
      view.tilt*=1-t
      view.cx+=(w/2-view.r*bounds.x-view.cx)*t
      view.cy+=(h/2-view.r*bounds.y-view.cy)*t
    }
    return view
  }
  locate(node:Station):Position{
    if(this.folded)return this.folded.locate(node)
    return this.mode==='map'?this.map.locate(node):globePoint(this.view,node)
  }
  get mapTarget(){
    if(this.folded&&this.mode==='map')return this.map
  }
  paint(){
    if(this.disposed||!this.stage.isConnected)return
    const previous=this.view
    this.view=this.layout()
    const {w,h,r,cx,cy}=this.view
    if(!w||!h)return
    if(previous?.r!==r||previous.cx!==cx||previous.cy!==cy){
      this.stage.style.setProperty('--globe-hit',`circle(${r}px at ${cx}px ${cy}px)`)
    }
    this.folded=undefined
    if(this.unfold!=null&&this.layers)this.drawTransition(this.unfold,this.layers)
    else if(this.mode==='map')this.drawMap(this.region)
    else if(this.layers)this.drawGlobe(this.layers)
    else return
    this.positions()
  }
  rotate(seconds:number){
    if(!this.layers||!this.view.w||!this.view.h)return
    this.camera.lon=(this.camera.lon-2*seconds+360)%360
    this.view.lon=this.camera.lon
    this.drawGlobe(this.layers)
  }
  focus(n:Station){
    this.camera={lon:n.lon,lat:n.lat-29,zoom:1}
  }
  private show(canvas:HTMLCanvasElement){
    if(this.stage.firstChild!==canvas)this.stage.replaceChildren(canvas)
  }
  loadMap(){
    const theme=this.theme
    return this.mapRequests[theme]??=loadImage(maps[theme].src).then(image=>{
      if(this.disposed){
        if('close' in image)image.close()
        return
      }
      this.mapImages[theme]=image
      if(this.mode==='map'&&this.theme===theme)this.paint()
      return image
    },()=>{
      // 空闲预加载失败后，用户主动切换时仍可以重新请求。
      this.mapRequests[theme]=undefined
      return undefined
    })
  }
  async prepareUnfold(){
    const image=await this.loadMap()
    if(this.disposed||!image||image!==this.mapImages[this.theme])return false
    // 高清贴图尚未到达时也能用预览图开始合拢。预热只操作离屏画布，不替换正在显示的地图。
    if(!this.gpu&&this.stage.dataset.ready==='preview')this.connect()
    if(this.gpu&&image.width<=this.gpu.limit){
      this.gpu.prepareAtlas(image)
      if(this.layers&&this.mode==='map'&&this.stage.firstChild!==this.surface){
        this.view=this.layout()
        if(this.gpu.upload(this.layers,this.atmosphere(this.density(1710000)))){
          this.gpu.drawMap(this.view,this.map,image)
        }
      }
    }else this.mapPixels(image)
    return true
  }
  private mapPixels(image:SurfaceImage){
    if(this.atlas?.image!==image){
      const width=Math.min(1440,Math.max(1024,Math.round(this.stage.clientWidth/2)*2))
      this.atlas={image,pixels:texture(image,width)}
    }
    return this.atlas.pixels
  }
  finishUnfold(){
    this.unfold=undefined
    this.folded=undefined
    for(const resume of this.waitingTextures.splice(0))setTimeout(resume,0)
  }
  private drawTransition(progress:number,layers:Textures){
    const anchor=this.region&&{...this.region,...globePoint(this.view,this.region)}
    const {sphere,spread}=unfoldPose(this.view,progress)
    this.view=sphere
    if(!spread){
      this.drawGlobe(layers)
      return
    }
    const map=this.map=mapFrame(sphere.w,sphere.h,innerWidth,this.region)
    this.folded=unfoldFrame(sphere,map,spread,anchor)
    const image=this.mapImages[this.theme]!
    if(this.gpu&&image.width<=this.gpu.limit){
      try{
        const sky=this.sky?.theme===this.theme?this.sky:this.atmosphere(this.density(1710000))
        this.gpu.unfold(sphere,layers,sky,this.folded,image)
        this.show(this.surface)
        return
      }catch{
        this.gpu.dispose()
        this.gpu=null
      }
    }
    drawUnfold(this.folded,sphere,surfaces[this.theme](layers),this.mapPixels(image),this.canvas)
    if(this.folded.air>0){
      const sky=this.sky?.theme===this.theme?this.sky:this.atmosphere(this.canvas.width/sphere.w)
      this.addSky(sky,this.folded.air)
    }
    this.show(this.canvas)
  }
  private drawMap(region?:RegionView){
    const v=this.view
    const map=this.map=mapFrame(v.w,v.h,innerWidth,region)
    const image=this.mapImages[this.theme]
    if(this.stage.firstChild===this.surface&&this.gpu&&image&&image.width<=this.gpu.limit){
      try{
        this.gpu.drawMap(v,map,image)
        return
      }catch{
        // 地图仍可直接绘制在二维画布上。
      }
    }
    const ratio=Math.max(1,Math.min(devicePixelRatio,2))
    const width=Math.round(v.w*ratio),height=Math.round(v.h*ratio)
    if(this.canvas.width!==width)this.canvas.width=width
    if(this.canvas.height!==height)this.canvas.height=height
    const g=this.canvas.getContext('2d')!
    g.setTransform(ratio,0,0,ratio,0,0)
    g.clearRect(0,0,v.w,v.h)
    if(image){
      g.imageSmoothingQuality='high'
      g.drawImage(image,map.x,map.y,map.width,map.height)
    }else{
      void this.loadMap()
      // 加载中或加载失败时只填充陆地，海洋始终透出页面背景。
      g.beginPath()
      geoPath(map.projection,g)(land)
      g.fillStyle=maps[this.theme].fill
      g.fill()
    }
    this.show(this.canvas)
  }
  private atmosphere(ratio:number){
    const v=this.view,sky=this.sky
    if(sky&&sky.layer.width===Math.ceil(v.w*ratio)&&sky.layer.height===Math.ceil(v.h*ratio)&&
      sky.view.r===v.r&&sky.view.cx===v.cx&&sky.view.cy===v.cy&&sky.theme===this.theme)return sky
    return this.sky={
      layer:skyLayer(v,ratio,skies[this.theme]),
      flare:this.theme==='dark'?skyLayer(v,ratio,sunrise):undefined,
      view:v,theme:this.theme
    }
  }
  private density(budget:number){
    const {w,h}=this.view
    // 同一渲染器在自转、拖动、静止时使用相同的像素预算。
    return Math.min(devicePixelRatio*1.28,2,Math.sqrt(budget/(w*h)))
  }
  private drawGlobe(layers:Textures){
    const v=this.view
    if(this.gpu){
      const ratio=Math.min(this.density(1710000),this.gpu.limit/Math.max(v.w,v.h))
      try{
        this.show(this.surface)
        this.gpu.draw(v,layers,this.atmosphere(ratio))
        this.grid=undefined
        return
      }catch{
        // 纹理分配失败时立即用同一视角重绘，保留拖动、缩放和定位。
        this.gpu.dispose()
        this.gpu=null
      }
    }
    const ratio=this.density(this.stage.dataset.ready==='preview'?240000:480000)
    const sky=this.atmosphere(ratio)
    if(!this.grid?.matches(v,ratio))this.grid=projectSurface(v,ratio)
    this.grid.draw(v.lon,surfaces[this.theme](layers),this.canvas)
    this.addSky(sky,1)
    this.show(this.canvas)
  }
  private addSky(sky:Atmosphere,opacity:number){
    const g=this.canvas.getContext('2d')!
    g.save()
    g.setTransform(this.canvas.width/sky.layer.width,0,0,this.canvas.height/sky.layer.height,0,0)
    g.globalAlpha=opacity
    g.globalCompositeOperation='destination-over'
    g.drawImage(sky.layer,0,0)
    if(sky.flare){
      g.globalCompositeOperation='screen'
      g.drawImage(sky.flare,0,0)
    }
    g.restore()
  }
}
