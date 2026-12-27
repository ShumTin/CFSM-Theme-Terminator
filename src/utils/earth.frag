#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D night;
uniform sampler2D day;
uniform sampler2D clouds;
uniform sampler2D sky;
uniform sampler2D flare;
uniform sampler2D atlas;
uniform sampler2D parallels;
uniform vec4 fold;
uniform vec4 atlasBox;
uniform float curvature;
uniform bool daylight;
uniform vec4 sphere;
uniform float airOpacity;
uniform vec4 basis;
uniform float longitude;
in vec2 screen;
out vec4 result;

const float pi=3.141592653589793;

float power11(float x){
  float square=x*x,fifth=square*square*x;
  return fifth*fifth*x;
}

// 与 Canvas 使用同一套日景和夜景光照，输入为 0 到 255 的贴图采样值。
vec3 nightSurface(vec2 p,float z,float n,float d,float k){
  float ndot=dot(vec2(-.62,-.7846),p),sun=max(0.,ndot);
  float twilight=max(0.,ndot-z*.94),edge=1.-z;
  float scatter=edge*edge*(.52+.5*sun),air=power11(edge),beam=power11(sun*sun);
  float light=.15+.76*twilight*twilight;
  float cloud=k*(.075+light*.33+beam*.18),city=max(0.,n-5.)*1.36*(1.-.85*beam);
  return vec3(3,11,24)+d*light*vec3(.43,.85,1.28)+cloud*vec3(.79,1,1.32)+city*vec3(1.48,.92,.37)
    +scatter*vec3(23,90,190)+air*vec3(197,143,128)+beam*vec3(183,49,10);
}

vec3 daySurface(vec2 p,float z,vec3 d,float k){
  float sun=max(0.,-.48*p.x-.54*p.y+.69*z);
  float light=.76+.35*sun,sea=clamp((d.b-d.r-14.)/70.,0.,1.);
  float edge=1.-z,square=edge*edge,fourth=square*square;
  float haze=.07+.64*square,rim=fourth*fourth*edge;
  float cloud=min(1.,k/232.);
  float base=light*(1.-cloud)*(1.-haze),white=255.*cloud*(.88+.12*sun)*(1.-haze);
  return (d*vec3(1.08,1.,.83)+vec3(16,39,54)+sea*vec3(-10,29,50))*base
    +white+haze*vec3(137,198,255)+rim*vec3(103,77,61);
}

vec4 surface(vec2 p,float z,vec2 uv){
  // 跨过经度接缝时按最短距离计算采样范围。
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=round(dx.x);
  dy.x-=round(dy.x);
  vec3 d=textureGrad(day,uv,dx*.78,dy*.78).rgb*255.;
  float k=textureGrad(clouds,uv,dx*.78,dy*.78).r*255.;
  vec3 rgb;
  if(daylight){
    rgb=daySurface(p,z,d,k);
  }else{
    float n=textureGrad(night,uv,dx*.44,dy*.44).r*255.;
    rgb=nightSurface(p,z,n,d.r,k);
  }
  return vec4(clamp(rgb/255.,0.,1.),1.);
}

vec2 sphereUV(vec2 p,float z){
  float x=dot(p,basis.xy),y=p.y*basis.x-p.x*basis.y;
  return vec2(.5+atan(x,z*basis.z+y*basis.w)/(2.*pi)+longitude,
    .5-asin(clamp(z*basis.w-y*basis.z,-1.,1.))/pi);
}

// 在原绘制通道内让半球边缘融入页面，避免切换当帧再创建整块画布的蒙版。
float horizon(){
  float radius=length((screen-vec2(.5,1.))/vec2(.5,1.18));
  float top=min(screen.y/.05,1.);
  float bottom=1.-smoothstep(.64,1.,screen.y);
  return top*bottom*clamp((1.-radius)/.21,0.,1.);
}

vec4 unfold(vec4 light){
  int y=int(screen.y*float(textureSize(parallels,0).x));
  vec4 row=texelFetch(parallels,ivec2(y,0),0);
  float dx=screen.x-fold.x;
  if(row.x<=0.||abs(dx)>row.x)return (light+texture(sky,screen)*airOpacity*(1.-light))*horizon();
  float offset=dx/row.x;
  // 铺平时弧度趋近零，部分显卡的 asin 近零误差会被反算经度的倍率放大。半角公式在这里仍保持精度。
  float s=offset*fold.y;
  float angle=2.*atan(s/(1.+sqrt(max(0.,1.-s*s))))*fold.z;
  vec2 p=vec2(offset*cos(row.y),-sin(row.y))*curvature;
  float z=sqrt(max(0.,1.-dot(p,p)));
  // 从当前相机的临时经纬网逆变换到地球贴图，与球面共用同一取样方向。
  if(fold.w==0.){
    vec2 q=vec2(sin(angle)*cos(row.y),-sin(row.y));
    return (light+surface(p,z,sphereUV(q,cos(angle)*cos(row.y)))*(1.-light))*horizon();
  }
  float lon=longitude+angle/(2.*pi);
  lon-=round(lon);
  // 底图使用预乘透明度，海岸线过渡时不会露出不透明的底色。
  vec2 uv=vec2(.5+lon*2.*row.z,row.w);
  vec4 land=texture(atlas,uv);
  if(row.w<0.||row.w>=1.)land=vec4(0.);
  // 南半球还在视口外时柔化下沿，纬线铺平后恢复完整的不透明陆地。
  land*=1.-smoothstep(.78,1.,screen.y)*smoothstep(0.,.18,fold.y);
  if(fold.w>=1.)return land;
  vec4 earth=surface(p,z,vec2(.5+lon,.5-row.y/pi));
  return mix(earth*horizon(),land,fold.w);
}

void main(){
  if(atlasBox.z>0.){
    result=texture(atlas,(screen-atlasBox.xy)*atlasBox.zw);
    return;
  }
  vec4 light=daylight?vec4(0.):texture(flare,screen)*airOpacity;
  if(fold.y>0.){
    result=unfold(light);
    return;
  }
  vec2 p=(screen-sphere.xy)*sphere.zw;
  float r2=dot(p,p);
  if(r2>=1.){
    result=(light+texture(sky,screen)*(1.-light))*horizon();
    return;
  }
  float z=sqrt(1.-r2);
  result=(light+surface(p,z,sphereUV(p,z))*(1.-light))*horizon();
}
