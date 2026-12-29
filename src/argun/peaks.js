import * as T from 'three'
import {model} from '../models.js'
import {massif,glacierChute,skyline,sunPath,alpenglow,inversion,snowAir} from '../stand/horizon.js'
import {avalanche} from '../stand/avalanche.js'
import {paint,brush} from './surfaces.js'

// A chain of overlapping spurs, with the pass at the river's head kept open.
// At the normal camera angle only the foothills show. In a low shot there are
// two further ridges, each with a separate silhouette and depth of haze.
const ridges = [
  [[-49,7],[-34,10],[-24,9],[-19,11],[-16,8],[-15,8.5],[-10,3],[-6,1.1],[-1,4],[2,7.2],[4,5.4],[5,6.4],[8,4],[13,7.5],[16,8],[18,10.6],[22,6],[24,9],[29,5],[36,9],[46,6],[56,10]],
  [[-72,11],[-43,7],[-31,12],[-26,8],[-17,9],[-14,7],[-7,6],[-4,7],[-2,5],[6,9],[9,11.4],[11,10.3],[15,11.8],[22,7],[30,12],[39,7],[50,11],[60,8],[74,11]],
  [[-99,14],[-60,9],[-46,14],[-35,9],[-27,13.2],[-16,9.3],[-9,13.8],[-6,12.7],[-3,14.2],[2,11],[6,12],[11,9],[16,11],[23,9.5],[35,14],[48,9],[59,13],[71,9],[85,14],[99,8]]
]

function landscape(index){
  const parts=[]
  let count=0,seed=2178
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  function place(name,matrix,layer,tree=0){
    const geometry=model('peaks-'+name)
    parts.push({geometry,matrix,layer,tree})
    count+=geometry.attributes.position.count
    return geometry
  }

  // The seam at either end of a Blender panel has the same drop and run.
  // Shear the crest between neighbouring pins, keeping that seam intact.
  const root=new T.Vector3(),v=new T.Vector3()
  function range(ridge,layer,side=0){
    const depth=[-22,-38,-65][layer]
    const scale=1+layer*.52
    const turn=new T.Matrix4().makeRotationY(-side*Math.PI/2).setPosition(11*side,0,0)
    let [x,y]=ridge[0],z=depth
    for(const [end,height] of ridge.slice(1)){
      const steps=Math.ceil((end-x)/((side?9:6.7)*scale))
      for(let j=steps;j>0;j--){
        const dx=(end-x)/j,dy=(height-y)/j
        const next=depth+scale*2.7*(rand()-.5)
        const panel=new T.Matrix4().set(
          dx, 0, 0, x,
          dy, 15+layer*5, 0, y,
          next-z, 0, 12+layer*3, z,
          0, 0, 0, 1
        ).premultiply(turn)
        const points=place('spur-'+Math.floor(rand()*5),panel,layer).attributes.position
        x+=dx
        y+=dy
        z=next
        if(layer>1)continue

        // Plant at triangle centres, including the side walls seen on phones.
        // Leave the bare rock above the treeline and gaps between stands.
        const density=dx*(side ? .076 : .139)/scale
        for(let i=0;i<points.count;i+=3){
          if(rand()>density)continue
          root.fromBufferAttribute(points,i)
            .add(v.fromBufferAttribute(points,i+1)).add(v.fromBufferAttribute(points,i+2))
            .multiplyScalar(1/3).applyMatrix4(panel)
          const u=side?root.z:root.x
          if(root.y<.24||root.y>4.1+1.12*Math.sin(.82*u)+.62*Math.sin(2.3*u))continue
          const h=.37+rand()**1.56, w=h*(.77+.39*rand())
          const tree=new T.Matrix4().makeRotationY(-side*Math.PI/2+rand()-.5)
            .scale(v.set(w,h,w)).setPosition(root)
          place('fir-'+Math.floor(rand()*3),tree,layer,1)
        }
      }
    }
  }
  const profile=index===2?skyline:ridges
  profile.forEach((ridge,l)=>range(ridge,l))
  // The phone camera turns west. Carry the skyline around the ends of the
  // valley, leaving two saddles where the roads disappear into the mist.
  if(index)for(const side of [-1,1]){
    range([[-32,9],[-21,10],[-13,6],[-9,5],[-5,2],[1,6],[3,5],[7,2],[10,4],[12,7],[15,5],[21,10],[34,7]],0,side)
    range([[-45,11],[-29,8],[-22,13],[-12,8],[-6,9],[2,14],[6,11],[9,12],[13,9],[16,13],[25,8],[42,12]],1,side)
    range([[-70,10],[-27,17],[-21,15],[-14,19],[-6,14],[-1,16],[5,11],[14,17],[20,12],[25,14],[35,9],[68,16]],2,side)
  }
  let chute
  if(index===2)for(const [name,x,y,z,width,depth,angle] of massif){
    const rock=new T.Matrix4().makeRotationY(angle).scale(v.set(width,y-1.6,depth))
    const shape=place(name,rock.setPosition(x,y,z),3)
    if(name==='horn')chute=glacierChute(shape,rock)
  }

  // One world-space mesh also supplies the silhouette for the reflection map.
  const geo=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(count*3),3)
  const normal=new T.BufferAttribute(new Int16Array(count*3),3,true)
  const color=new T.BufferAttribute(new Uint8Array(count*3),3,true)
  const slope=new T.BufferAttribute(new Uint8Array(count*2),2)
  const normals=new T.Matrix3()
  let k=0
  for(const {geometry,matrix,layer,tree} of parts){
    const src=geometry.attributes
    normals.getNormalMatrix(matrix)
    for(let i=0;i<src.position.count;i++,k++){
      v.fromBufferAttribute(src.position,i).applyMatrix4(matrix)
      position.setXYZ(k,v.x,v.y,v.z)
      v.fromBufferAttribute(src.normal,i).applyNormalMatrix(normals)
      normal.setXYZ(k,v.x,v.y,v.z)
      v.fromBufferAttribute(src.color,i)
      color.setXYZ(k,v.x,v.y,v.z)
      slope.setXY(k,layer,tree)
    }
  }
  geo.setAttribute('position',position).setAttribute('normal',normal)
    .setAttribute('color',color).setAttribute('slope',slope)
  return {geo,chute}
}

export function peaks(scene,index=0) {
  const stand=index===2
  const {geo,chute}=landscape(index)
  const slide=stand&&avalanche(scene,chute)
  // Read the same moving sun that lights the village and towers.
  const sun=scene.children.find(o=>o.isDirectionalLight)
  const uniforms={
    ...paint,phase:{value:0},dusk:{value:0},clock:{value:0},
    solar:{value:sun?.position ?? new T.Vector3(-24,16,-9)},
  }
  const shaderNoise=`
    float hash(vec2 p){
      vec3 a=fract(vec3(p.xyx)*.1031);
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    float grain(vec2 p){
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                 mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
  `
  const mountain=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,vertexColors:true,
    vertexShader:`
      attribute vec2 slope;
      varying vec3 p, n, pigment;
      varying vec2 info;
      void main(){
        p=position;
        n=normal;
        pigment=color;
        info=slope;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 p, n, pigment;
      varying vec2 info;
      uniform vec3 solar;
      uniform vec2 climate;
      uniform float dusk, phase,clock;
      ${brush}
      ${shaderNoise}
      ${stand?inversion:''}
      void main(){
        float layer=info.x;
        vec3 face=normalize(cross(dFdx(p),dFdy(p)));
        vec3 N=normalize(mix(face, normalize(n),.45));
        vec2 st=vec2(p.x-.41*p.y+.24*p.z,p.y+.13*p.x);
        vec3 tint=mottling(st*vec2(.058,.024));
        float shale=grain(st*vec2(4.,.7))*.6+grain(st*vec2(14.,1.4))*.4;
        float ridge=grain(st*vec2(.48,.16));
        float scree=grain(st*vec2(.8,8.5)+ridge*7.);
        float level=p.y+shale*1.1+ridge*2.3+N.y*2.3+1.6*tint.g;
        float snow=smoothstep(12.74,13.89,level+climate.y*3.86)*(1.-info.y);
        float moss=(1.-smoothstep(4.,8.,level))*smoothstep(.15,.83,N.y+ridge*.25);
        vec3 palette=veined(p*.51+.33*tint,N);
        vec3 rock=mix(vec3(.073,.123,.145),vec3(.25,.23,.20),ridge);
        rock=mix(rock,palette*vec3(1.38,1.27,1.25),.46);
        rock=mix(rock,pigment,.24);
        rock=mix(rock,vec3(.086,.144,.069),moss);
        rock=mix(rock,vec3(.81,.928,1.01),snow);
        rock=mix(rock,pigment*(.25+.96*ridge),info.y);
        rock*=.46+.76*shale+.21*scree+tint.g*.39;
        vec3 direction=normalize(solar);
        vec3 top=normalize(vec3(direction.x,direction.y*.95,-direction.z*.23));
        float sun=max(0.,dot(N,top));
        float exposed=smoothstep(1.5,8.34,p.y+ridge*1.4-1.6*layer+tint.r*2.23);
        vec3 shade=mix(vec3(.185,.308,.50),vec3(.071,.083,.194),dusk);
        vec3 light=mix(vec3(2.42,1.28,.57),vec3(2.11,.61,.24),dusk);
        light=mix(light,vec3(1.43,1.28,1.08),smoothstep(.6,.95,direction.y));
        vec3 c=rock*(shade+light*sun*sun*exposed);
        float width=1.+layer*.38;
        vec3 wisps=mottling((vec2(p.x+.28*p.z,p.y+.13*p.x)-vec2(.21*clock,0.))*vec2(.021,.076)/width);
        float bank=1.-smoothstep(.62,6.1,p.y-layer*1.72+wisps.r*3.52+wisps.g*.73);
        float haze=.038+.119*layer+(.176+wisps.r*.25+wisps.g*.12)*bank;
        vec3 fog=mix(vec3(.238,.454,.567),vec3(.222,.15,.28),dusk);
        c=mix(c,fog,haze);
        ${stand?alpenglow:''}
        vec3 horizon=${stand?sunPath:'normalize(vec3(mix(.13,.44,phase),.15+.7*sin(phase*3.14159),-1.))'};
        ${stand?snowAir:''}
        float angle=distance(normalize(p-cameraPosition),horizon);
        float glow=exp(-angle*12.2)*smoothstep(3.,9.,p.y);
        c+=mix(vec3(1.,.55,.18),vec3(.86,.34,.17),dusk)*glow;
        c=mix(c,c*vec3(.299,.47,.671)+fog*.13,climate.x);
        c=mix(c,c*vec3(.52,.61,.726)+fog*.071,climate.y*snow);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }))
  mountain.name='ridges'
  scene.add(mountain)

  // Translucent drifts catch the light between spurs. Depth testing keeps
  // the mist behind the village and out of the playable area.
  const mist=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec2 uv0;
      void main(){ uv0=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader:`
      varying vec2 uv0;
      uniform float clock, dusk;
      uniform sampler2D field;
      uniform float phase;
      ${shaderNoise}
      void main(){
        vec2 p=uv0*vec2(1.48,.27)-vec2(clock*.0024,0.);
        vec3 a=texture2D(field,p).rgb-.5;
        vec3 b=texture2D(field,p*2.52+.051*a.rg+vec2(clock*.0016,clock*.00087)).rgb-.5;
        float f=a.r+.41*b.r+.13*a.g+.15*b.g;
        float roll=.14*a.g+.43*a.r+.151*b.r;
        float m=1.-smoothstep(.0,.46,abs(uv0.y-.45+roll));
        float edge=(1.-smoothstep(.28,.5,abs(uv0.x-.5)))*(1.-smoothstep(.32,.5,abs(uv0.y-.5)));
        float thickness=smoothstep(-.19,.27,f)*m*edge;
        float sunset=smoothstep(.43,.88,phase);
        vec3 fog=mix(vec3(.48,.694,.80),vec3(.47,.329,.451),dusk);
        fog+=vec3(.31,.09,.0)*sunset*(.59+f);
        gl_FragColor=vec4(fog,thickness*.41);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  for(const [x,y,z,w,h] of [[-8,1.32,-14.1,28,5.31],[-2,3.8,-18,57,6.3],[5,4.87,-28,86,8.4],[-12,7.2,-49,130,10.32]]){
    const cloud=new T.Mesh(new T.PlaneGeometry(w,h),mist)
    cloud.position.set(x,y,z)
    cloud.rotation.x=-.54
    cloud.rotation.z=.083*Math.sign(x)
    scene.add(cloud)
  }
  return (time,dusk,phase)=>{
    if(stand)slide(time)
    uniforms.phase.value=phase
    uniforms.clock.value=time
    uniforms.dusk.value=dusk
  }
}
