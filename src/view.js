import { t } from './language.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { landscape } from './landscape.js'
import { createTower } from './towers.js'
import { createUnit, createHero } from './units.js'
import { Instances } from './instances.js'
import { units, heroKinds } from './campaign.js'

const {min,max,sin,cos,PI}=Math
const clamp=(n,a,b)=>min(b,max(a,n))
const v=new T.Vector3()

function light(scene) {
  const sun=new T.DirectionalLight(0xffedce,2.14)
  sun.position.set(-19,26,12)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-25,right:25,bottom:-23,top:23,near:1,far:74})
  sun.shadow.normalBias=.027
  sun.shadow.bias=-.00026
  sun.shadow.radius=2
  scene.add(sun,new T.HemisphereLight(0xd8ecff,0xd3c2b9,1.63))
  return sun
}

function foundations(pads) {
  const parts=[]
  function part(geometry,hex,y) {
    const g=geometry.index ? geometry.toNonIndexed() : geometry
    g.translate(0,y,0)
    const color=new T.Color(hex), colors=[]
    for(let i=0;i<g.attributes.position.count;i++) colors.push(color.r,color.g,color.b)
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    parts.push(g)
  }
  part(new T.CylinderGeometry(1.13,1.24,.15,18),0x6a563e,.065)
  for(let i=0;i<16;i++){
    const section=new T.CylinderGeometry(1.14,1.2,.19,2,1,false,i*PI/8,.367)
    part(section,[0xc8b48c,0xdbc69d,0xc1ab82,0xdfc79c,0xb7a381][i%5],.14)
  }
  part(new T.CylinderGeometry(.931,.98,.12,32),0x8c704d,.184)
  part(new T.CylinderGeometry(.864,.89,.13,32),0xa5895d,.19)
  const geo=mergeGeometries(parts)
  const obj=new T.InstancedMesh(geo,new T.MeshStandardMaterial({vertexColors:true}),pads.length)
  const matrix=new T.Matrix4()
  for(const {id,x,z} of pads) obj.setMatrixAt(id,matrix.makeTranslation(x,0,z))
  obj.castShadow=obj.receiveShadow=true
  return obj
}

function disposeScenery(group) {
  group.traverse(o=>{
    if(o.isInstancedMesh) o.dispose()
    if(!o.isMesh) return
    o.geometry.dispose()
    o.material.map?.dispose()
    o.material.dispose()
  })
}

export class View {
  constructor() {
    this.canvas=document.querySelector('#world')
    this.canvas.addEventListener('webglcontextcreationerror',()=>{
      document.querySelector('#hud').innerHTML=`<div id="toast" class="plate">${t('Не удалось запустить 3D. Включите аппаратное ускорение в браузере с поддержкой WebGL 2 и обновите страницу.', 'Unable to start 3D. Enable hardware acceleration in a browser with WebGL 2 and reload.')}</div>`
    })
    this.renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.autoUpdate=false
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.scene=new T.Scene()
    this.scene.background=new T.Color(0xc0e2e8)
    this.scene.fog=new T.Fog(0xc9dce6,43,61)
    this.sun=light(this.scene)
    this.area=new T.Mesh(new T.CircleGeometry(1,96),
      new T.MeshBasicMaterial({transparent:true,opacity:.2,depthWrite:false}))
    this.area.rotation.x=-PI/2
    this.scene.add(this.area)
    this.camera=new T.PerspectiveCamera(34,1,.2,160)
    this.center=new T.Vector3()
    this.zoom=1
    this.ctx=document.querySelector('#effects').getContext('2d')
    this.actors=new T.Group()
    this.instances=new Instances()
    this.scene.add(this.actors,this.instances)
    this.models=new Map()
  }

  // Use the same models for the portraits and the map.
  portraits(kinds) {
    const scene=new T.Scene()
    const sun=light(scene)
    sun.castShadow=false
    const cam=new T.OrthographicCamera(-2.2,2.2,3.3,-3.3,.01,50)
    cam.position.set(-4,5.25,10)
    cam.lookAt(0,2.85,0)
    this.renderer.setSize(180,270,false)
    const images={}
    for(const kind of kinds) {
      const model=createTower(kind)
      model.animate(0,.1,0)
      scene.add(model.root)
      this.renderer.render(scene,cam)
      const image=document.createElement('canvas')
      image.width=this.canvas.width
      image.height=this.canvas.height
      image.getContext('2d').drawImage(this.canvas,0,0)
      images[kind]=image
      scene.remove(model.root)
    }
    const closeup=new T.OrthographicCamera(-.413,.413,.413,-.413,.01,50)
    closeup.position.set(-2.8,1.8,10)
    closeup.lookAt(0,.91,0)
    this.renderer.setSize(300,300,false)
    for(const kind of heroKinds) {
      const {root}=createHero(kind)
      scene.add(root)
      this.renderer.render(scene,closeup)
      images[kind]=this.canvas.toDataURL()
      scene.remove(root)
    }
    return images
  }

  load(battle) {
    // A restart only replaces gameplay state. The seeded terrain is identical.
    if(this.b?.map!==battle.map) {
      if(this.land) {
        this.scene.remove(this.land.scene)
        disposeScenery(this.land.scene)
      }
      this.land=landscape(battle)
      this.land.scene.add(foundations(battle.pads))
      this.scene.add(this.land.scene)
    }
    this.b=battle
    this.renderer.shadowMap.needsUpdate=true
    this.actors.clear()
    this.models.clear()
    this.lastTime=null
    this.buildings=[]
    this.allies=[]
    this.fx=[]
    this.reset()
  }

  reset(){
    this.zoom=1
    this.center.set(0,0,-.45)
    this.resize()
  }

  resize(){
    const dpr=min(devicePixelRatio,1.75,Math.sqrt(3340000/(innerWidth*innerHeight)))
    if(this.w===innerWidth && this.h===innerHeight && dpr===this.renderer.getPixelRatio()){
      this.move()
      return
    }
    this.w=innerWidth
    this.h=innerHeight
    this.renderer.setDrawingBufferSize(this.w,this.h,dpr)
    this.canvas.style.width=this.w+'px'
    this.canvas.style.height=this.h+'px'
    this.ctx.canvas.width=this.w*dpr
    this.ctx.canvas.height=this.h*dpr
    this.ctx.canvas.style.width=this.w+'px'
    this.ctx.canvas.style.height=this.h+'px'
    this.ctx.setTransform(dpr,0,0,dpr,0,0)
    this.camera.aspect=this.w/this.h
    this.camera.updateProjectionMatrix()
    this.move()
  }

  move(){
    this.markersDirty=true
    const distance=40.5*max(1,1.575/this.camera.aspect)/this.zoom
    const angle=(46-min(this.zoom-1,2.5)*5)*PI/180
    const limitX=min(18,1.35+(this.zoom-1)*17)
    const limitZ=min(10,1.25+(this.zoom-1)*10)
    this.center.x=clamp(this.center.x,-limitX,limitX)
    this.center.z=clamp(this.center.z,-.45-limitZ,-.45+limitZ)
    this.center.y=clamp((this.zoom-1)*.86,0,2.3)
    this.camera.position.set(0,sin(angle)*distance,cos(angle)*distance).add(this.center)
    this.camera.lookAt(this.center)
    this.camera.updateMatrixWorld()
    this.scene.fog.near=distance+1
    this.scene.fog.far=distance+18/Math.pow(this.zoom,.26)
  }

  ground(x,y,height=this.center.y){
    const from=this.camera.position
    const ray=new T.Vector3(2*x/this.w-1,1-2*y/this.h,0).unproject(this.camera).sub(from)
    return ray.multiplyScalar((height-from.y)/ray.y).add(from)
  }

  mapPoint(x,y) {
    let p=this.ground(x,y,.1)
    // At high zoom the camera pivot is well above the playing surface.
    for(let i=0;i<2;i++) p=this.ground(x,y,this.land.heroY(p.x,p.z))
    return {x:p.x,z:p.z}
  }

  zoomBy(factor,x=this.w/2,y=this.h/2) {
    const point=this.ground(x,y)
    this.zoom=clamp(this.zoom*factor,1,3.8)
    if(this.zoom===1) {this.reset();return}
    this.move()
    this.center.add(point.sub(this.ground(x,y)))
    this.move()
  }

  pan(x,y) {
    this.center.add(this.ground(this.w/2,this.h/2).sub(this.ground(this.w/2+x,this.h/2+y)))
    this.move()
  }

  screen(x,y,z) {
    v.set(x,y,z).project(this.camera)
    return [(v.x+1)*this.w/2,(1-v.y)*this.h/2]
  }

  pick(x,y) {
    let best=Infinity, hit=null
    for(const pad of this.b.pads) {
      const [cx,cy]=this.screen(pad.x,.3,pad.z)
      const r=max(17,this.screen(pad.x+1.23,.3,pad.z)[0]-cx)
      const h=pad.tower ? {archer:4.15,rifle:5.25,cannon:3.4}[pad.tower.kind] : .35
      const [tx,ty]=this.screen(pad.x,h,pad.z)
      const a=clamp((cy-y)/max(cy-ty,1),0,1)
      const d=Math.hypot((cx+(tx-cx)*a-x)/r,(y-cy-(ty-cy)*a)/(.86*r))
      if(d<1.1 && d<best) { hit=pad; best=d }
    }
    return hit
  }

  event(name,data) {
    const b=this.b
    if(name==='skill') this.lastTime=null
    if(name==='assist') {
      const {x,z}=data.origin
      this.fx.push({type:'assist',x,y:this.land.heroY(x,z)+1.08,z,t:b.time,to:data.target})
    }
    if(name==='spawn') {
      const model=createUnit(data.kind,data.id)
      model.root.scale.setScalar(1.09)
      this.models.set(data,model)
    }
    if(['build','upgrade','sell'].includes(name)) {
      this.lastTime=null
      this.renderer.shadowMap.needsUpdate=true
      const prev=this.buildings[data.id]
      if(prev) this.actors.remove(prev.root)
      if(data.tower){
        const model=createTower(data.tower.kind,data.tower.level===1,data.id)
        model.root.position.set(data.x,.259,data.z)
        // The bowstring reverses scale during recoil. InstancedMesh cannot
        // render mirrored transforms, so keep archers on the regular path.
        if(data.tower.kind==='archer') this.actors.add(model.root)
        else {
          model.meshes=[]
          model.root.traverse(o=>{if(o.isMesh) model.meshes.push(o)})
        }
        this.buildings[data.id]=model
      } else this.buildings[data.id]=null
      this.fx.push({type:'dust',...data,y:.3,t:b.time})
    }
    if(name==='kill' || name==='leak') {
      this.models.get(data).fell=b.time-(name==='leak'?.64:0)
      this.fx.push({type:'text',x:data.x,z:data.z,y:1.55,t:b.time,
        text:name==='leak'?'−'+units[data.kind].damage:'+'+units[data.kind].gold, bad:name==='leak'})
    }
    if(name==='fire'){
      const model=this.buildings[data.pad.id]
      model.animate(b.time,data.tower.yaw,1,data.tower.shots)
      const p=model.muzzle.getWorldPosition(new T.Vector3())
      data.from=p
      this.fx.push({type:'fire',x:p.x,y:p.y,z:p.z,t:b.time,kind:data.tower.kind,to:data.target})
    }
    if(name==='impact'){
      const {x,z,kind}=data.target
      this.fx.push({type:data.splash?'blast':'impact',x,y:data.splash?.4:units[kind].horse?1.18:.63,z,t:b.time})
    }
  }

  animate(){
    const {b}=this
    this.land.stream(b.time)
    if(this.models.size || b.hero.speed || this.allies.length!==1+b.hero.posts.length) this.renderer.shadowMap.needsUpdate=true
    const allies=[b.hero,...b.hero.posts]
    while(this.allies.length>allies.length) this.actors.remove(this.allies.pop().root)
    for(const [i,person] of allies.entries()) {
      const kind=person.kind||'sentry'
      let model=this.allies[i]
      if(model?.kind!==kind) {
        if(model) this.actors.remove(model.root)
        model=this.allies[i]=createHero(kind)
        model.kind=kind
        model.root.scale.setScalar(1.34)
        this.actors.add(model.root)
        this.renderer.shadowMap.needsUpdate=true
      }
      model.root.position.set(person.x,this.land.heroY(person.x,person.z),person.z)
      model.root.rotation.y=person.yaw
      model.animate(b.time,person.speed,max(0,1-(b.time-person.lastAction)/.3))
    }
    for(const pad of b.pads) {
      const t=pad.tower
      if(!t) continue
      const model=this.buildings[pad.id]
      model.animate(b.time,t.yaw,max(0,1-(b.time-t.lastShot)/.45),t.shots)
      if(model.meshes) this.instances.collect(model)
    }
    for(const [e,m] of this.models) {
      const death=m.fell===undefined ? 0 : (b.time-m.fell)/.68
      if(death>=1) {
        this.models.delete(e)
        continue
      }
      m.root.position.set(e.x,this.land.groundY(e.x,e.z)-max(0,death-.65),e.z)
      m.root.rotation.y=e.yaw
      m.animate(b.time,units[e.kind].speed*e.pace,max(0,1-(b.time-e.hit)/.19),min(1,death*1.52))
      this.instances.collect(m)
    }
    this.instances.flush()
    this.lastTime=b.time
  }

  render(coverage){
    this.area.visible=!!coverage
    if(coverage){
      const {pad,range,valid}=coverage
      this.area.position.set(pad.x,.2,pad.z)
      this.area.scale.setScalar(range)
      this.area.material.color.set(valid?0x82ffcf:0xff8b67)
    }
    if(this.lastTime!==this.b.time || this.b.hero.kind!==this.allies[0]?.kind) this.animate()
    this.renderer.render(this.scene,this.camera)
    this.ctx.clearRect(0,0,this.w,this.h)
  }
}
