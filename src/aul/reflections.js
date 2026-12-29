import * as T from 'three'

// The tracking camera has pitch and zoom but never rolls or turns sideways.
// Only the two short reaches of the river can see the underside of the mill,
// the underside of a moving horse or a group of soldiers wading in the ford.
const ford=new T.Box3(new T.Vector3(-8.6,-.15,1.3),new T.Vector3(-3.6,.88,9.7))
const millrace=new T.Box3(new T.Vector3(-3.7,-.15,6.85),new T.Vector3(16,.05,9.83))

export class BankReflection {
  constructor(view,landscape){
    this.view=view
    this.landscape=landscape
    this.uniforms=landscape.userData.reflection
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,48)
    this.camera.userData.waterMirror=true
    this.frustum=new T.Frustum()
    this.projection=new T.Matrix4()
    this.clear=new T.Color()
  }

  frame(camera){
    camera.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    if(!this.frustum.intersectsBox(ford)&&!this.frustum.intersectsBox(millrace))return false
    const lens=this.camera,axis=camera.matrixWorld.elements
    // Crop in world space to the wet strip, independently of screen height.
    const left=Math.max(ford.min.x,camera.position.x+camera.left)-.65
    const right=Math.min(millrace.max.x,camera.position.x+camera.right)+.65
    lens.right=(right-left)*.5
    lens.left=-lens.right
    lens.top=4.75*axis[9]+.24
    lens.bottom=-lens.top
    lens.position.set((left+right)*.5,-20*axis[9],5.65+20*axis[10])
    lens.quaternion.set(-camera.quaternion.x,0,0,camera.quaternion.w)
    lens.updateProjectionMatrix()
    lens.updateMatrixWorld()
    // In this parallel projection, depth can be measured directly from
    // the river bed. Clip below the water and keep the nearest surface.
    const m=lens.projectionMatrix.elements,w=lens.matrixWorld.elements
    m[2]=w[1]*.25
    m[6]=w[5]*.25
    m[10]=w[9]*.25
    m[14]=(w[13]+.1)*.25-1
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
    this.uniforms.bankClip.value.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse)
    return true
  }

  render(camera,width,height){
    const {view,uniforms:u,landscape}=this
    const {scene,renderer,renderLevel,sceneryTime}=view
    if(renderLevel===2||view.lowDetail)return this.release()
    const active=u.bankReady.value
    u.bankReady.value=false
    if(!view.sun.shadow.map)return
    const w=Math.min(672,Math.ceil(width*.56)),h=Math.min(224,Math.ceil(height*.31))
    // At a high refresh rate the wave normals still move on every frame.
    // The projected image stays anchored in the world between updates.
    const dt=sceneryTime-this.time
    if(active&&this.battle===view.b&&dt>=0&&dt<(renderLevel?1/30:1/60)-1e-6&&
      this.span===camera.right&&Math.abs(this.center-camera.position.x)<.45&&
      this.target.width===w&&this.target.height===h&&this.pitch===camera.quaternion.x){
      u.bankReady.value=true
      return
    }
    if(!this.frame(camera))return
    const target=this.target??=new T.WebGLRenderTarget(w,h,{
      type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
    })
    target.setSize(w,h)
    const previous=renderer.getRenderTarget(),background=scene.background,visible=landscape.visible
    const alpha=renderer.getClearAlpha(),shadows=renderer.shadowMap
    const {autoUpdate,needsUpdate}=shadows
    renderer.getClearColor(this.clear)
    try{
      // The ground includes the water being shaded. Its bank rocks use
      // the shoreline map, leaving the animated objects to this pass.
      landscape.visible=false
      scene.background=null
      shadows.autoUpdate=shadows.needsUpdate=false
      renderer.setRenderTarget(target)
      renderer.setClearColor(0,0)
      renderer.render(scene,this.camera)
      u.bankImage.value=target.texture
      u.bankReady.value=true
      this.time=sceneryTime
      this.battle=view.b
      this.span=camera.right
      this.center=camera.position.x
      this.pitch=camera.quaternion.x
    }finally{
      renderer.setRenderTarget(previous)
      renderer.setClearColor(this.clear,alpha)
      scene.background=background
      shadows.autoUpdate=autoUpdate
      shadows.needsUpdate=needsUpdate
      landscape.visible=visible
    }
  }

  release(){
    this.uniforms.bankReady.value=false
    this.uniforms.bankImage.value=null
    this.battle=null
    this.target?.dispose()
    this.target=null
  }

  dispose(){this.release()}
}
