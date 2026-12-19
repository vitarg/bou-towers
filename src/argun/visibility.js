import {Box3,BufferAttribute,DynamicDrawUsage,Frustum,Matrix4,Vector3} from 'three'

// The hillside grid, river strips and successive ridges are stored in spatial
// order. Clip consecutive spans, keeping one draw per layer and the original
// triangle order. Only use this for world-space meshes that cast no shadows.
export function clipLayer(geometry,triangles=128,pad=0){
  const vertices=geometry.attributes.position
  const ArrayType=vertices.count>65535?Uint32Array:Uint16Array
  const indices=geometry.index?.array??new ArrayType(vertices.count)
  if(!geometry.index)for(let i=0;i<indices.length;i++)indices[i]=i
  const visible=new BufferAttribute(indices.slice(),1).setUsage(DynamicDrawUsage)
  geometry.setIndex(visible)
  const point=new Vector3(),spans=[]
  for(let i=0;i<indices.length;i+=triangles*3){
    const part=indices.subarray(i,i+triangles*3)
    const box=new Box3()
    for(const j of part)box.expandByPoint(point.fromBufferAttribute(vertices,j))
    spans.push({part,box:box.expandByScalar(pad),shown:true})
  }
  return frustum=>{
    let changed=false
    for(const span of spans){
      const show=frustum.intersectsBox(span.box)
      if(span.shown!==show)changed=true
      span.shown=show
    }
    if(!changed)return
    let count=0
    for(const span of spans)if(span.shown){
      visible.array.set(span.part,count)
      count+=span.part.length
    }
    geometry.setDrawRange(0,count)
    visible.clearUpdateRanges()
    if(count){
      visible.addUpdateRange(0,count)
      visible.needsUpdate=true
    }
  }
}

export function clipScenery(scene){
  const land=clipLayer(scene.getObjectByName('ground').geometry,94)
  const crags=clipLayer(scene.getObjectByName('ridges').geometry,160)
  // Include the maximum displacement of the standing waves.
  const water=clipLayer(scene.getObjectByName('rapids').geometry,144,.18)
  const pool=scene.getObjectByName('plunge-pool')
  const tributary=pool&&clipLayer(pool.geometry,128,.13)
  const frustum=new Frustum(),clip=new Matrix4(),previous=new Matrix4()
  scene.onBeforeRender=(renderer,scene,camera)=>{
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(clip.equals(previous))return
    previous.copy(clip)
    frustum.setFromProjectionMatrix(clip)
    land(frustum)
    crags(frustum)
    water(frustum)
    tributary?.(frustum)
  }
}
