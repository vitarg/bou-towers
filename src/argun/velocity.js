import * as T from 'three'

// Static scenery gets its velocity from depth and the two camera matrices.
// Rasterize only moving pieces. Compare against the actual opaque surface,
// so a rider behind a wall cannot drag the wall along in the next frame.
const vertexShader=/*glsl*/`
  uniform mat4 lastCamera;
  varying vec4 priorClip;
  #ifdef BONES
    attribute vec4 skinIndex,skinWeight;
    uniform mat4 bindPose,fromWorld,toWorld;
    uniform highp sampler2D presentBones,pastBones;
    mat4 joint(highp sampler2D bones,float index){
      int width=textureSize(bones,0).x;
      int i=int(index)*4;
      ivec2 at=ivec2(i%width,i/width);
      return mat4(texelFetch(bones,at,0),texelFetchOffset(bones,at,0,ivec2(1,0)),
        texelFetchOffset(bones,at,0,ivec2(2,0)),texelFetchOffset(bones,at,0,ivec2(3,0)));
    }
    vec4 pose(highp sampler2D bones){
      mat4 m=joint(bones,skinIndex.x)*skinWeight.x;
      if(skinWeight.y>0.)m+=joint(bones,skinIndex.y)*skinWeight.y;
      if(skinWeight.z>0.)m+=joint(bones,skinIndex.z)*skinWeight.z;
      if(skinWeight.w>0.)m+=joint(bones,skinIndex.w)*skinWeight.w;
      return m*bindPose*vec4(position,1.);
    }
  #else
    attribute mat4 fromWorld,toWorld;
  #endif
  void main(){
    #ifdef BONES
      vec4 now=toWorld*pose(presentBones);
      vec4 before=fromWorld*pose(pastBones);
    #else
      vec4 now=toWorld*vec4(position,1.);
      vec4 before=fromWorld*vec4(position,1.);
    #endif
    gl_Position=projectionMatrix*viewMatrix*now;
    priorClip=lastCamera*before;
  }`
const fragmentShader=/*glsl*/`
  uniform sampler2D depth;
  uniform vec2 texel,jitter,planes;
  varying vec4 priorClip;
  void main(){
    float sceneZ=texelFetch(depth,ivec2(gl_FragCoord.xy),0).r;
    if(abs(sceneZ-gl_FragCoord.z)>.000002||priorClip.w<.01)discard;
    vec2 old=.5+.5*priorClip.xy/priorClip.w;
    vec2 now=gl_FragCoord.xy*texel-jitter;
    float oldZ=isOrthographic?mix(planes.x,planes.y,priorClip.z*.5+.5):priorClip.w;
    gl_FragColor=vec4(old-now,oldZ,1.);
  }`

function material(uniforms,skinned=false){
  return new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,
    defines:skinned?{BONES:1}:{},side:T.DoubleSide,depthTest:false,depthWrite:false,
    blending:T.NoBlending,toneMapped:false})
}

// These tiny batches borrow only the source positions and indices. They
// have their own instance buffers, independent of the visible palette.
function batch(source,capacity,shader){
  const g=new T.InstancedBufferGeometry()
  g.setIndex(source.index)
  g.setAttribute('position',source.attributes.position)
  for(const name of ['fromWorld','toWorld']){
    const attr=new T.InstancedBufferAttribute(new Float32Array(16*capacity),16)
    g.setAttribute(name,attr.setUsage(T.DynamicDrawUsage))
  }
  g.instanceCount=0
  const mesh=new T.Mesh(g,shader)
  mesh.frustumCulled=false
  return mesh
}

function freeBatch(mesh){
  const g=mesh.geometry
  // Only release the two instance streams, never the main pass buffers.
  g.deleteAttribute('position')
  g.setIndex(null)
  g.dispose()
}

function skin(source,uniforms){
  const {width,height,data}=source.skeleton.boneTexture.image
  const bones=new T.DataTexture(new Float32Array(data.length),width,height,T.RGBAFormat,T.FloatType)
  const shader=material({...uniforms,bindPose:{value:source.bindMatrix},
    pastBones:{value:bones},presentBones:{value:source.skeleton.boneTexture},
    fromWorld:{value:new T.Matrix4()},toWorld:{value:new T.Matrix4()}},true)
  const mesh=new T.Mesh(source.geometry,shader)
  mesh.frustumCulled=false
  return mesh
}

export class Velocity {
  constructor(uniforms){
    this.uniforms=uniforms
    this.rigid=material(uniforms)
    this.scene=new T.Scene()
    this.scene.background=new T.Color(0)
    this.scene.matrixWorldAutoUpdate=false
    this.target=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter})
    this.batches=new Map()
    this.skins=new Map()
    this.poses=new WeakMap()
    this.slots=new WeakMap()
    this.world=new T.Matrix4()
    this.frame=0
  }

  track(key,world,geometry,continuous){
    let last=this.poses.get(key)
    if(!last){
      last={matrix:new T.Matrix4()}
      this.poses.set(key,last)
    }
    if(continuous&&last.frame===this.frame-1&&!last.matrix.equals(world)){
      let mesh=this.batches.get(geometry)
      const n=mesh?.geometry.instanceCount??0
      if(!mesh||n===mesh.geometry.attributes.toWorld.count){
        const larger=batch(geometry,Math.max(8,2*n),this.rigid)
        if(mesh){
          for(const name of ['fromWorld','toWorld'])
            larger.geometry.attributes[name].array.set(mesh.geometry.attributes[name].array)
          freeBatch(mesh)
        }
        this.batches.set(geometry,mesh=larger)
      }
      const g=mesh.geometry
      mesh.frame=this.frame
      last.matrix.toArray(g.attributes.fromWorld.array,n*16)
      world.toArray(g.attributes.toWorld.array,n*16)
      g.instanceCount=n+1
    }
    last.matrix.copy(world)
    last.frame=this.frame
  }

  collect(object,continuous){
    const {geometry,matrixWorld}=object
    if(object.isSkinnedMesh){
      if(!object.skeleton.boneTexture)return
      let mesh=this.skins.get(object)
      if(!mesh)this.skins.set(object,mesh=skin(object,this.uniforms))
      const u=mesh.material.uniforms
      u.toWorld.value.multiplyMatrices(matrixWorld,object.bindMatrixInverse)
      if(continuous&&mesh.frame===this.frame-1)this.scene.children.push(mesh)
      mesh.frame=this.frame
    }else if(object.isInstancedMesh){
      if(object.instanceMatrix.usage!==T.DynamicDrawUsage)return
      let keys=object.motionKeys??this.slots.get(object)
      if(!keys)this.slots.set(object,keys=[])
      for(let i=0;i<object.count;i++){
        object.getMatrixAt(i,this.world)
        this.track(keys[i]??={},this.world.premultiply(matrixWorld),geometry,continuous)
      }
    }else this.track(object,matrixWorld,geometry,continuous)
  }

  render(view,camera,width,height,continuous){
    this.frame++
    const {renderer}=view
    const list=this.scene.children
    list.length=0
    // One entry per material group. Use the same visible set as the main
    // pass, and assemble each articulated object only once.
    const seen=new Set()
    for(const {object,material} of renderer.renderLists.get(view.scene,0).opaque){
      if(!object.isMesh||!material.depthWrite||material.isShaderMaterial||seen.has(object))continue
      seen.add(object)
      this.collect(object,continuous)
    }
    for(const [source,mesh] of this.batches){
      const {geometry:g}=mesh
      // Geometry used only by a discarded construction or a temporary
      // replay must not keep its GPU buffers for the rest of the map.
      if(this.frame-mesh.frame>120){
        freeBatch(mesh)
        this.batches.delete(source)
        continue
      }
      if(!g.instanceCount)continue
      g.attributes.fromWorld.needsUpdate=g.attributes.toWorld.needsUpdate=true
      list.push(mesh)
    }
    if(list.length){
      this.target.setSize(width,height)
      renderer.setRenderTarget(this.target)
      renderer.render(this.scene,camera)
    }
    for(const mesh of this.batches.values())mesh.geometry.instanceCount=0
    for(const [object,mesh] of this.skins){
      const u=mesh.material.uniforms
      if(mesh.frame!==this.frame){
        u.pastBones.value.dispose()
        mesh.material.dispose()
        this.skins.delete(object)
        continue
      }
      u.fromWorld.value.copy(u.toWorld.value)
      u.pastBones.value.image.data.set(object.skeleton.boneMatrices)
      u.pastBones.value.needsUpdate=true
    }
    return list.length?this.target.texture:null
  }

  dispose(){
    this.target.dispose()
    this.rigid.dispose()
    for(const mesh of this.batches.values())freeBatch(mesh)
    for(const mesh of this.skins.values()){
      mesh.material.uniforms.pastBones.value.dispose()
      mesh.material.dispose()
    }
    this.batches.clear()
    this.skins.clear()
    this.scene.children.length=0
  }
}
