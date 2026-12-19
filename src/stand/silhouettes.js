import * as T from 'three'
import {Instances} from '../instances.js'

// A broad test in world space. A wall must be in front of the soldier,
// high enough to meet the view ray and no further than a battlement away.
export function sheltered(p,eye,pads){
  const u=eye.x-p.x,v=eye.z-p.z,h=eye.y-p.y
  const d=u*u+v*v
  if(d<1e-8)return false
  for(const pad of pads){
    if(!pad.tower)continue
    const a=pad.x-p.x,b=pad.z-p.z
    const t=(a*u+b*v)/d
    if(t<=0||t>=1)continue
    const reach=pad.tower.kind==='cannon'?3.76:5.22
    if(t*h+p.y>reach+2.35)continue
    if((a-t*u)**2+(b-t*v)**2<4.2)return true
  }
  return false
}

export const etching=/*glsl*/`
  uniform sampler2D silhouettes;
  uniform int concealed;
  vec3 traceFigures(vec3 c){
    if(concealed==0)return c;
    vec2 px=texel*clamp(.00193/texel.y,1.205,2.4);
    float m=texture2D(silhouettes,uv0).r;
    if(m<.01)return c;
    float n=texture2D(silhouettes,uv0+vec2(px.x,0.)).r
        +texture2D(silhouettes,uv0-vec2(px.x,0.)).r
        +texture2D(silhouettes,uv0+vec2(0.,px.y)).r
        +texture2D(silhouettes,uv0-vec2(0.,px.y)).r;
    float rim=m*smoothstep(.01,.46,1.-n*.25);
    float h=dot(gl_FragCoord.xy,vec2(1.,-.58))*clamp(124.*texel.y,.086,.173);
    float stripe=smoothstep(.15,.43,abs(fract(h)-.5));
    vec3 ink=vec3(.148,.082,.07);
    c=mix(c,ink,m*.39);
    c=mix(c,vec3(1.,.616,.343),m*stripe*.294);
    return mix(c,vec3(1.,.814,.556),rim*.808);
  }
`

// A single-channel mask of only the hidden parts of moving models.
// The depth buffer already includes the tower roofs, banners and crew.
export class Silhouettes {
  constructor(uniforms,pads){
    this.batch=new Instances()
    this.scene=new T.Scene()
    this.scene.background=new T.Color(0)
    this.scene.add(this.batch)
    this.mask=new T.WebGLRenderTarget(1,1,{depthBuffer:false,format:T.RedFormat})
    uniforms.silhouettes={value:this.mask.texture}
    this.on=uniforms.concealed={value:0}
    this.bases=pads.map(p=>new T.Vector3(p.x,p.z,0))
    this.scene.overrideMaterial=new T.ShaderMaterial({
      uniforms:{bases:{value:this.bases},depth:uniforms.depth,texel:uniforms.texel,unproject:uniforms.unproject},
      depthTest:false,depthWrite:false,blending:T.NoBlending,
      vertexShader:`
        void main(){
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D depth;
        uniform vec2 texel;
        uniform mat4 unproject;
        uniform vec3 bases[${pads.length}];
        void main(){
          vec2 uv=texel*gl_FragCoord.xy;
          float z=texture2D(depth,uv).r;
          vec4 wall=unproject*vec4(uv*2.-1.,z*2.-1.,1.);
          if(1./gl_FragCoord.w-1./wall.w<.71)discard;
          vec3 point=wall.xyz/wall.w;
          if(point.y<.56)discard;
          // Keep the marks on tower footprints, off the other riders.
          for(int i=0;i<${pads.length};i++){
            vec2 d=point.xz-bases[i].xy;
            if(dot(d,d)<bases[i].z){
              gl_FragColor=vec4(1.);
              return;
            }
          }
          discard;
        }`,
    })
  }
  dispose(){
    this.mask.dispose()
    this.scene.overrideMaterial.dispose()
    for(const o of this.batch.children)o.dispose()
  }
  render(view,w,h,camera){
    this.on.value=0
    if(view.director.active||camera!==view.camera||view.renderLevel===2||view.b.state!=='active')return
    const {b,renderer}=view
    for(const m of view.models.values()){
      if(m.fell===undefined&&sheltered(m.root.position,camera.position,b.pads)){
        this.batch.collect(m)
        this.on.value=1
      }
    }
    if(!this.on.value)return
    for(const p of b.pads)this.bases[p.id].z=p.tower?2.36:0
    this.batch.flush()
    this.mask.setSize(w,h)
    renderer.setRenderTarget(this.mask)
    renderer.render(this.scene,camera)
  }
}
