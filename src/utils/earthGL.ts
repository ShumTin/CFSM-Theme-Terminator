import fragment from './earth.frag?raw'
import type {Atmosphere,PixelLayer,Textures,View} from './earth'

// WebKit 重设绘图缓冲尺寸后可能只显示透明层，静止时也可能漏掉最后一帧。
// 保留初始缓冲，用归一化坐标将球面和光晕投影到变化后的视口。
const fixedBuffer=navigator.vendor?.startsWith('Apple')??false

// 一个三角形覆盖整个画布，在片元着色器中计算球面，不需要球体网格。
const vertex=`#version 300 es
out vec2 screen;
void main(){
  vec2 p=gl_VertexID==0?vec2(-1,-1):gl_VertexID==1?vec2(3,-1):vec2(-1,3);
  screen=p*vec2(.5,-.5)+.5;
  gl_Position=vec4(p,0,1);
}`

export function channel(layer:PixelLayer,offset:number):PixelLayer{
  const {w,h}=layer
  const data=new Uint8Array(w*h)
  for(let i=0;i<data.length;i++)data[i]=layer.data[4*i+offset]
  return {w,h,data}
}

function link(gl:WebGL2RenderingContext){
  const program=gl.createProgram()
  if(!program)throw new Error('无法创建地球着色程序')
  try{
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
      const shader=gl.createShader(type)
      if(!shader)throw new Error('无法创建地球着色器')
      gl.shaderSource(shader,source)
      gl.compileShader(shader)
      gl.attachShader(program,shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('地球着色程序链接失败')
    return program
  }catch(error){
    gl.deleteProgram(program)
    throw error
  }
}

export function createGlobeGL(canvas:HTMLCanvasElement){
  const gl=canvas.getContext('webgl2',{
    alpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:fixedBuffer
  })
  return gl?renderer(gl,canvas):null
}

function renderer(gl:WebGL2RenderingContext,canvas:HTMLCanvasElement){
  const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
  const program=link(gl)
  gl.useProgram(program)
  const location=(name:string)=>gl.getUniformLocation(program,name)
  const sphere=location('sphere'),basis=location('basis'),longitude=location('longitude'),daylight=location('daylight')
  const textures:WebGLTexture[]=[]
  function dispose(){
    for(const texture of textures)gl.deleteTexture(texture)
    gl.useProgram(null)
    gl.deleteProgram(program)
  }
  function bind(name:string){
    const texture=gl.createTexture()
    if(!texture)throw new Error('地球纹理分配失败')
    const unit=textures.length
    textures.push(texture)
    gl.activeTexture(gl.TEXTURE0+unit)
    gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.uniform1i(location(name),unit)
    return unit
  }
  function terrain(unit:number,layer:PixelLayer){
    const {w,h,data}=layer
    const mono=data.length===w*h
    gl.activeTexture(gl.TEXTURE0+unit)
    gl.texImage2D(gl.TEXTURE_2D,0,mono?gl.R8:gl.RGBA8,w,h,0,mono?gl.RED:gl.RGBA,gl.UNSIGNED_BYTE,data)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
  function overlay(unit:number,source:HTMLCanvasElement){
    gl.activeTexture(gl.TEXTURE0+unit)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  }
  try{
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
    const night=bind('night'),day=bind('day'),clouds=bind('clouds'),sky=bind('sky'),flare=bind('flare')
    const empty={w:1,h:1,data:new Uint8Array(1)}
    let previous:Textures|undefined
    let previousSky:Atmosphere|undefined
    function upload(layers:Textures,air:Atmosphere){
      const light=air.theme==='light'
      const changed=air.theme!==previousSky?.theme
      if(changed||layers.night!==previous?.night)terrain(night,light?empty:layers.night)
      if(layers.clouds!==previous?.clouds)terrain(clouds,layers.clouds)
      // 夜景只用日景的绿色通道，浅色模式才需要完整彩色贴图。
      if(changed||layers.day!==previous?.day)terrain(day,light?layers.day:channel(layers.day,1))
      if(air!==previousSky){
        const {width,height}=air.layer
        if(!previousSky||!fixedBuffer){
          if(width!==canvas.width)canvas.width=width
          if(height!==canvas.height)canvas.height=height
          gl.viewport(0,0,width,height)
        }
        overlay(sky,air.layer)
        if(air.flare)overlay(flare,air.flare)
        else if(changed)terrain(flare,empty)
        gl.uniform1i(daylight,Number(light))
      }
      if(gl.getError()!==gl.NO_ERROR)throw new Error('地球纹理上传失败')
      previous=layers
      previousSky=air
    }
    function draw(view:View,layers:Textures,air:Atmosphere){
      if(air!==previousSky||layers!==previous)upload(layers,air)
      const {cx,cy,r,w,h,tilt,lat,lon}=view
      const a=lat*Math.PI/180
      gl.uniform4f(sphere,cx/w,cy/h,w/r,h/r)
      gl.uniform4f(basis,Math.cos(tilt),Math.sin(tilt),Math.cos(a),Math.sin(a))
      gl.uniform1f(longitude,lon/360)
      gl.drawArrays(gl.TRIANGLES,0,3)
    }
    return {draw,dispose,limit}
  }catch(error){
    dispose()
    throw error
  }
}
