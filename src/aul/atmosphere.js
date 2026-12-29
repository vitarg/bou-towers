import * as T from 'three'
import { cloudShadow, paint } from '../argun/surfaces.js'
import { smoke } from '../argun/air.js'
import { height } from './map.js'
import { inShallows } from './landscape.js'

// Project the same drifting shadow onto each surface, retaining the
// material's original paint, normals, wetness and moving water.
export function underSky(material){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-aul-clouds'
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    if(!shader.uniforms.field){
      shader.uniforms.field=paint.field
      shader.fragmentShader='uniform sampler2D field;\n'+shader.fragmentShader
    }
    cloudShadow(shader,'cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz')
  }
  return material
}

// Use the valley's cloud texture and chimney plumes, but never advance
// its weather while a campaign is paused behind this game.
export function hillside(scene,landscape){
  for(const mesh of landscape.children)underSky(mesh.material)
  const chimneys=smoke(scene)
  const mist=scene.getObjectByName('chimney-smoke')
  const clock={value:0}, evening={value:0}
  Object.assign(mist.material.uniforms,{seconds:clock,dusk:evening})
  const ember=new T.Color(0xf6b286), blue=new T.Color(0x263967), sky=new T.Color(0xb4dae7)
  scene.fog=new T.Fog(0xb4dae7,43,61)
  scene.background=scene.fog.color
  let vents=-1
  return ({sites,time},light,reduced,low)=>{
    const t=reduced?0:time
    clock.value=t
    evening.value=1-light
    scene.fog.color.lerpColors(blue,sky,light).lerp(ember,3.55*light*(1-light))
    let key=0
    for(const s of sites)if(s.kind==='house')key=key*3+(!s.hp?0:s.upgraded?2:1)
    if(key!==vents){
      vents=key
      const homes=sites.filter(s=>s.kind==='house' && s.hp)
      chimneys({chimneys:homes.map(({x,z,upgraded})=>new T.Vector3(
        x-Math.sign(z)*.37,height(x,z)+(upgraded?2.54:1.6),z-.38))})
    }
    mist.visible=!low && vents>0 && light>.05
  }
}

// A hoof leaves the surface at a real point on the slope. Spray rises
// and falls quickly, fine earth stays low and drifts a little downwind.
export function hoofprints(scene){
  const bits=new T.InstancedMesh(new T.IcosahedronGeometry(.065,0),
    new T.MeshBasicMaterial({transparent:true,opacity:.66,depthWrite:false}),80)
  bits.frustumCulled=false
  bits.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(bits)
  const matrix=new T.Matrix4(), color=new T.Color()
  const steps=[]
  function contact(x,z,age){
    if(steps.length>=16)steps.shift()
    steps.push({x,z,age,water:inShallows(x,z),y:height(x,z)})
  }
  function update(dt,light,hidden){
    if(hidden)steps.length=0
    bits.count=0
    for(let i=steps.length-1;i>=0;i--){
      const step=steps[i]
      const {x,y,z,water,age}=step
      const t=age/(water?.37:.55)
      if(t>=1){
        steps.splice(i,1)
        continue
      }
      step.age+=dt
      color.setHex(water?0xc1f7ff:0xe9bd83).multiplyScalar(.38+.62*light)
      for(let j=0;j<5;j++){
        const a=2.4*j+4*x+z
        const speed=.4+.2*(j%3)
        const size=(1-t)*(water?.76:.5+t*3.1)
        const rise=water?speed*1.72*t*(1-t):.36*speed*t
        matrix.makeScale(size,size*(water?1.56:.68),size)
        matrix.setPosition(x+t*speed*Math.cos(a)+(water?0:t*.42),y+.035+rise,z+t*speed*Math.sin(a))
        bits.setMatrixAt(bits.count,matrix)
        bits.setColorAt(bits.count++,color)
      }
    }
    bits.visible=bits.count>0
    if(bits.visible){
      bits.instanceMatrix.needsUpdate=true
      bits.instanceColor.needsUpdate=true
    }
  }
  return {contact,update,clear(){steps.length=0}}
}
