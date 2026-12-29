import * as T from 'three'
import {clipLayer} from './visibility.js'

// The pool and the river meet at the same elevation. Only one view of the
// opposite bank is needed, even where both surfaces occupy the same pixel.
export function mirrorUniforms(level){
  return {
    waterLevel:{value:level},mirrorMap:{value:null},
    mirrorClip:{value:new T.Matrix4()},mirrorReady:{value:false},
  }
}

// Unpolarised Fresnel reflectance at an air/fresh-water interface.
export const fresnelGLSL=/* glsl */`
  float waterFresnel(vec3 n,vec3 incident,out float transmitted){
    const float eta=1.333;
    float incidence=clamp(dot(n,-incident),0.,1.);
    transmitted=sqrt(1.-(1.-incidence*incidence)/(eta*eta));
    float s=(incidence-eta*transmitted)/(incidence+eta*transmitted);
    float p=(eta*incidence-transmitted)/(eta*incidence+transmitted);
    return .5*(s*s+p*p);
  }
`

export const waterReflection=/* glsl */`
  ${fresnelGLSL}
  uniform float waterLevel;
  uniform bool mirrorReady;
  uniform sampler2D mirrorMap;
  uniform mat4 mirrorClip;
  vec3 waterLight(vec3 body,vec3 sky,vec3 point,vec3 n,float foam,float depth){
    // The refracted ray also sets the path length through the deeper pools.
    vec3 surface=vec3(point.x,waterLevel,point.z);
    vec3 eyeRay=surface-cameraPosition;
    float transmitted;
    float fresnel=waterFresnel(n,normalize(eyeRay),transmitted);
    if(mirrorReady){
      // The deep, clear channel returns much less light from its bed.
      // Foam and the rough shallows remain bright at the surface.
      float path=depth*(1.-foam)/transmitted;
      vec3 attenuation=exp(-vec3(2.43,1.56,1.43)*path);
      vec3 scatter=vec3(.003,.042,.054)*(.52+.48*smoothstep(.04,.25,body.g));
      body=mix(scatter,body,attenuation);
      // Project a point along the reflected ray. A flat patch maps back
      // to the exact mirror pixel. Ripples bend the image in both axes.
      // Bound the look-ahead near a bank to avoid dragging it downstream.
      float reach=min(length(eyeRay)*.43,1.8)*mix(.19,.62,depth);
      vec3 reflected=surface+reach*reflect(normalize(eyeRay),n);
      vec4 clip=mirrorClip*vec4(reflected,1.);
      vec2 uv=.5+.5*clip.xy/max(.001,clip.w);
      vec2 edge=min(uv,1.-uv);
      float weight=smoothstep(.0,.028,min(edge.x,edge.y));
      sky=mix(sky,texture2D(mirrorMap,uv).rgb,weight);
    }
    return mix(body,sky,fresnel*(1.-foam));
  }
`

// The regular camera clips the ground and distant slopes to its own frame.
// Share the vertex buffers but keep separate indices, including for scenery
// just outside that frame which is still visible in the water.
function mirrorLayer(mesh){
  const source=mesh.geometry,geometry=new T.BufferGeometry()
  geometry.attributes=source.attributes
  geometry.setIndex(source.index?.clone()??null)
  // 47 is one eighth of a terrain row. Avoid wrapping a box from one
  // edge of the map to the other when following a narrow river.
  const clip=clipLayer(geometry,mesh.name==='ground'?47:mesh.name==='rocks'?32:128)
  return {mesh,source,geometry,clip}
}

// A few short sections follow each bend much more closely than one box
// around the whole river. They also work with Argun's unindexed water.
function sections(surface){
  const vertices=surface.geometry.attributes.position
  const point=new T.Vector3(),boxes=[]
  const step=surface.geometry.index?192:1152
  for(let i=0;i<vertices.count;i+=step){
    const box=new T.Box3()
    for(let j=i;j<Math.min(i+step,vertices.count);j++)box.expandByPoint(point.fromBufferAttribute(vertices,j))
    boxes.push(box.expandByScalar(.32))
  }
  return boxes
}

// On the river camera only a few of the hundreds of trees are in the
// reflected view. Reuse the game's sparse crowns, wind and instance colours.
function crowns(source){
  const geometry=new T.BufferGeometry()
  geometry.attributes=source.geometry.attributes
  geometry.setIndex(source.geometry.index)
  geometry.setDrawRange(0,source.geometry.userData.lightCount)
  const mesh=new T.InstancedMesh(geometry,source.material,source.count)
  mesh.frustumCulled=false
  mesh.receiveShadow=true
  const matrix=new T.Matrix4(),sphere=new T.Sphere(),colour=new T.Color()
  if(!source.geometry.boundingSphere)source.geometry.computeBoundingSphere()
  return {mesh,clip(frustum){
    mesh.material=source.material
    mesh.count=0
    for(let i=0;i<source.count;i++){
      source.getMatrixAt(i,matrix)
      sphere.copy(source.geometry.boundingSphere).applyMatrix4(matrix)
      if(!frustum.intersectsSphere(sphere))continue
      source.getColorAt(i,colour)
      mesh.setColorAt(mesh.count,colour)
      mesh.setMatrixAt(mesh.count++,matrix)
    }
    mesh.visible=mesh.count>0
    if(mesh.visible)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
  }}
}

export class Reflections {
  constructor(view){
    this.view=view
    this.uniforms=view.land.wake.mirror
    this.camera=new T.PerspectiveCamera()
    this.camera.userData.waterMirror=true
    this.frustum=new T.Frustum()
    this.clip=new T.Matrix4()
    this.previous=new T.Matrix4()
    this.corner=new T.Vector4()
    this.plane=new T.Vector4()
    this.hidden=[]
    this.boxes=[]
    this.layers=[]
    this.trees=[]
    this.canopy=new T.Group()
    this.omit=[]
    for(const mesh of [...view.land.scene.children,...view.scene.children]){
      const {name}=mesh
      const water=name==='rapids'||name==='plunge-pool'
      if(water)this.boxes.push(...sections(mesh))
      if(['ground','ridges','rocks','crags'].includes(name))this.layers.push(mirrorLayer(mesh))
      if(name==='trunks')this.trunks=mesh
      if(name==='forest')for(const batch of mesh.children){
        if(batch.name!=='boughs'||!batch.geometry.userData.lightCount)continue
        const tree=crowns(batch)
        this.trees.push(tree)
        this.canopy.add(tree.mesh)
      }
      // Do not pay for individual grass blades, fine branches or droplets
      // in a small, moving reflection. Keep the actual spans and actors.
      if(water||name==='forest'||mesh.isPoints||mesh.material?.transparent||
        mesh===view.volley||mesh===view.aftermath||mesh===view.sites)this.omit.push(mesh)
    }
  }

  // Reflect the view about y = waterLevel and flip its vertical image
  // axis to preserve winding. Crop the lens to just the visible surface.
  frame(camera){
    const {corner,frustum,clip,camera:lens}=this
    frustum.setFromProjectionMatrix(clip)
    let left=1,right=-1,bottom=1,top=-1
    for(const box of this.boxes){
      if(!frustum.intersectsBox(box))continue
      for(let i=0;i<8;i++){
        corner.set((i&1?box.max:box.min).x,(i&2?box.max:box.min).y,(i&4?box.max:box.min).z,1).applyMatrix4(clip)
        if(corner.w<=camera.near){
          left=bottom=-1
          right=top=1
          break
        }
        const x=corner.x/corner.w,y=corner.y/corner.w
        left=Math.min(left,x)
        right=Math.max(right,x)
        bottom=Math.min(bottom,y)
        top=Math.max(top,y)
      }
    }
    if(left>=right||bottom>=top)return false
    left=Math.max(-1,left)-.065
    right=Math.min(1,right)+.065
    bottom=Math.max(-1,bottom)-.065
    top=Math.min(1,top)+.065
    const level=this.uniforms.waterLevel.value
    lens.position.copy(camera.position)
    lens.position.y=2*level-camera.position.y
    const q=camera.quaternion
    lens.quaternion.set(-q.x,q.y,-q.z,q.w)
    lens.near=camera.near
    lens.far=camera.far
    lens.updateMatrixWorld()
    const m=lens.projectionMatrix.copy(camera.projectionMatrix).elements
    m[0]*=2/(right-left)
    m[5]*=2/(top-bottom)
    m[8]=(2*m[8]+right+left)/(right-left)
    m[9]=-(2*m[9]+top+bottom)/(top-bottom)

    // Oblique near plane (Lengyel). Transform the water plane by the
    // transpose of the camera's world matrix and keep the farthest corner.
    const w=lens.matrixWorld.elements
    const plane=this.plane.set(w[1],w[5],w[9],w[13]-level)
    corner.set((Math.sign(plane.x)+m[8])/m[0],(Math.sign(plane.y)+m[9])/m[5],-1,1/lens.far)
    const far=plane.dot(corner)
    if(far<=1e-5)return false
    plane.multiplyScalar(2/far)
    m[2]=plane.x
    m[6]=plane.y
    m[10]=plane.z+1
    m[14]=plane.w
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
    frustum.setFromProjectionMatrix(this.uniforms.mirrorClip.value.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse))
    for(const layer of this.layers)layer.clip(frustum)
    return true
  }

  render(camera,width,height){
    const {view,uniforms:u}=this,{renderer,scene,renderLevel:level}=view
    if(view.lowDetail)return this.release()
    const shadows=renderer.shadowMap
    if(camera.position.y<=u.waterLevel.value){
      u.mirrorReady.value=false
      return
    }
    camera.updateMatrixWorld()
    this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const moved=!this.clip.equals(this.previous)
    if(moved||this.inFrame===undefined){
      this.inFrame=this.frame(camera)
      this.previous.copy(this.clip)
    }
    if(!this.inFrame){
      u.mirrorReady.value=false
      return
    }
    const wooded=!level&&camera!==view.camera&&camera.position.y-u.waterLevel.value<9
    if(wooded&&(moved||!this.wooded))for(const tree of this.trees)tree.clip(this.frustum)
    this.wooded=wooded
    const scale=Math.min(level===2?.22:level?.3:wooded?.62:.46,(level?480:wooded?1024:896)/Math.max(width,height))
    const w=Math.ceil(width*scale),h=Math.ceil(height*scale)
    if(!this.target){
      const type=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
      this.target=new T.WebGLRenderTarget(w,h,{type})
    }
    const target=this.target
    // Ripples and wakes keep moving between updates on a wide shot.
    // Never reuse a frame for a still or a replay.
    const phase=view.director?.phase??0,weather=view.options?.weather
    const live=camera===view.camera&&!view.director?.active&&!view.b.paused&&!view.b.ended
    if(live&&!moved&&u.mirrorReady.value&&target.width===w&&target.height===h&&this.skip>0&&
        this.weather===weather&&Math.abs(this.phase-phase)<.006){
      this.skip--
      return
    }
    target.setSize(w,h)
    this.phase=phase
    this.weather=weather
    this.skip=level===2?2:level||view.zoom<1.7?1:0
    const previous=renderer.getRenderTarget()
    const {autoUpdate,needsUpdate}=shadows
    u.mirrorReady.value=false
    try{
      // The title can stay on its very first frame with reduced motion.
      // Initialise the shadow sampler there, then reuse the main shadow map.
      shadows.autoUpdate=false
      const {shadow}=view.sun
      shadows.needsUpdate=shadows.enabled&&(!shadow.map||!!shadow.needsUpdate)
      for(const mesh of this.omit)this.hide(mesh)
      if(wooded)scene.add(this.canopy)
      else this.hide(this.trunks)
      for(const mesh of [view.area,view.signs,view.heroRing,view.destination])this.hide(mesh)
      for(const layer of this.layers)layer.mesh.geometry=layer.geometry
      renderer.setRenderTarget(target)
      renderer.render(scene,this.camera)
      u.mirrorMap.value=target.texture
      u.mirrorReady.value=true
    }finally{
      this.canopy.removeFromParent()
      for(const layer of this.layers)layer.mesh.geometry=layer.source
      for(const mesh of this.hidden)mesh.visible=true
      this.hidden.length=0
      shadows.autoUpdate=autoUpdate
      shadows.needsUpdate=needsUpdate
      renderer.setRenderTarget(previous)
    }
  }

  hide(mesh){
    if(!mesh?.visible)return
    this.hidden.push(mesh)
    mesh.visible=false
  }

  release(){
    this.inFrame=undefined
    this.wooded=false
    this.uniforms.mirrorReady.value=false
    this.uniforms.mirrorMap.value=null
    this.target?.dispose()
    this.target=null
  }

  dispose(){
    this.release()
    for(const layer of this.layers)layer.geometry.dispose()
    for(const tree of this.trees){
      tree.mesh.geometry.dispose()
      tree.mesh.dispose()
    }
  }
}
