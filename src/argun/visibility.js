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
  const layers=[clipLayer(scene.getObjectByName('ground').geometry,94)]
  // Only the painted maps have a distant skyline and displaced water.
  for(const [name,count,pad] of [['ridges',160,0],['rapids',144,.18],['plunge-pool',128,.13]]){
    const mesh=scene.getObjectByName(name)
    if(mesh)layers.push(clipLayer(mesh.geometry,count,pad))
  }
  const frustum=new Frustum(),clip=new Matrix4(),previous=new Matrix4()
  const guard=new Matrix4().makeScale(.994,.994,1)
  scene.onBeforeRender=(renderer,scene,camera)=>{
    // The mirror has independent draw ranges. TAA moves the sampling grid
    // by less than a pixel, not the camera or the visible terrain.
    if(camera.userData.waterMirror)return
    const stable=camera.userData.stableProjection
    clip.multiplyMatrices(stable??camera.projectionMatrix,camera.matrixWorldInverse)
    if(clip.equals(previous))return
    previous.copy(clip)
    if(stable)clip.premultiply(guard)
    frustum.setFromProjectionMatrix(clip)
    for(const update of layers)update(frustum)
  }
}
