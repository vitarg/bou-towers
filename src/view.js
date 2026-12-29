import * as T from 'three'
import { model } from './models.js'
import { FrameBudget } from './argun/quality.js'
import { markCostume, setMaterialDetail } from './argun/materials.js'
import { clipScenery } from './argun/visibility.js'
import { Panorama } from './argun/panorama.js'
import { frameTitle } from './argun/framing.js'
import { createEagle } from './argun/eagle.js'
import { createFlock } from './argun/sheep.js'
import { createSentries } from './stand/sentries.js'
import { breath } from './stand/breath.js'
import { craft } from './argun/craft.js'
import { landscape } from './landscape.js'
import { groundRing, roadSigns, towerCoverage } from './markers.js'
import { createTower } from './towers.js'
import { towerTop } from './tower-models.js'
import { createUnit, createHero, unitMaterials } from './units.js'
import { dist } from './battle.js'
import { footing, standard, strike, train } from './argun/ballistics.js'
import { Volley } from './argun/volley.js'
import { Reel } from './argun/replay.js'
import { atTick, makeRoom, march } from './argun/columns.js'
import { Instances } from './instances.js'
import { Aftermath } from './aftermath.js'
import { Approach } from './approach.js'
import { units, heroes, heroKinds } from './campaign.js'

const {min,max,sin,cos,PI}=Math
const clamp=(n,a,b)=>min(b,max(a,n))
const v=new T.Vector3()
const ivory=new T.Color(0xffe6a5)
const stoneTint=new T.Color()

// A later hit from a tower has its own timing.
const hitTime=(model,person)=>model.heroHit && model.heroHit.launch===person.hit ? model.heroHit.t : person.hit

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
  function batch(name,y){
    const obj=new T.InstancedMesh(model(name),new T.MeshStandardMaterial({vertexColors:true}),pads.length)
    const matrix=new T.Matrix4()
    for(const {id,x,z} of pads) obj.setMatrixAt(id,matrix.makeTranslation(x,y,z))
    obj.castShadow=obj.receiveShadow=true
    return obj
  }
  // The hover tint only affects the fitted stones around the packed earth.
  const rim=batch('site-stones',.05)
  rim.add(batch('site-earth',0))
  return rim
}

function flagstones(pads) {
  const geo=model('site-stones')
  const dressed=craft(new T.MeshStandardMaterial({vertexColors:true,roughness:.93}),'plinth')
  const obj=new T.InstancedMesh(geo,dressed,pads.length)
  obj.name='build-sites'
  const matrix=new T.Matrix4()
  const footings=new T.InstancedMesh(model('site-plinth'),
    new T.MeshStandardMaterial({vertexColors:true}),pads.length)
  footings.frustumCulled=false
  footings.receiveShadow=true
  obj.add(footings)
  obj.sync=sites=>{
    footings.count=0
    for(const {x,z,tower} of sites) if(tower) footings.setMatrixAt(footings.count++,matrix.makeTranslation(x,.125,z))
    footings.instanceMatrix.needsUpdate=true
    for(const {id,x,z,tower} of sites) obj.setMatrixAt(id,matrix.makeTranslation(x,tower ? .058 : 0,z))
    obj.instanceMatrix.needsUpdate=true
  }
  obj.sync(pads)
  obj.castShadow=obj.receiveShadow=true
  return obj
}

// Shared geometry, materials and maps register their own GPU cleanup
// listeners. Release each only once, without detaching any of the models.
export function releaseScene(scene) {
  const resources=new Set()
  function material(m) {
    resources.add(m)
    if(m.map) resources.add(m.map)
  }
  scene.traverse(o=>{
    if(o.isInstancedMesh || o.isLight) resources.add(o)
    if(o.geometry) resources.add(o.geometry)
    if(o.skeleton?.boneTexture) resources.add(o.skeleton.boneTexture)
    if(Array.isArray(o.material)) o.material.forEach(material)
    else if(o.material) material(o.material)
  })
  for(const item of resources){
    item.dispose()
    if(item.isLight&&item.shadow)item.shadow.map=null
  }
}

export class View {
  constructor(zelimkhan, shalta, options={}) {
    this.options=options
    this.heroes=Object.fromEntries(heroKinds.map(kind=>[kind,createHero(kind,zelimkhan,shalta)]))
    this.canvas=document.querySelector('#world')
    this.hud=document.querySelector('#hud')
    this.renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:true,alpha:true,stencil:true,powerPreference:'high-performance'})
    this.renderer.localClippingEnabled=true
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.autoUpdate=false
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.shadowSize=matchMedia('(pointer:coarse)').matches ? 1024 : 2048
    this.camera=new T.PerspectiveCamera(34,1,.2,240)
    this.center=new T.Vector3()
    this.zoom=1
    this.ctx=document.querySelector('#effects').getContext('2d')
    this.actors=new T.Group()
    this.instances=new Instances()
    this.aftermath=new Aftermath()
    this.models=new Map()

    // Unit parts are shared. Build one set per idle slot before the first wave.
    const pending=Object.keys(units)
    const prepare=()=>{
      if(this.b?.state!=='ready') return
      createUnit(pending.shift())
      if(pending.length) window.requestIdleCallback(prepare)
    }
    window.requestIdleCallback?.(prepare)
  }

  // Use the same towers in the build menu and on the map.
  portraits(kinds) {
    const scene=new T.Scene()
    const sun=light(scene)
    sun.castShadow=false
    const cam=new T.OrthographicCamera(-2.2,2.2,3.3,-3.3,.01,50)
    cam.position.set(-4,5.25,10)
    cam.lookAt(0,2.85,0)
    this.renderer.setSize(288,432,false)
    const images={}
    for(const kind of kinds) {
      const model=createTower(kind,false,0,null,true)
      model.animate(0,kind==='cannon'?.72:.1,0,0,null,.17)
      for(const person of model.crew) person.root.visible=false
      // Keep the flag and barrel clear of the inner edge of the sector.
      if(kind!=='rifle')model.banner.rotation.y=PI
      if(kind==='cannon'){
        model.root.rotation.y=-.18
        model.banner.scale.y=.74
        model.banner.position.y-=.39
      }
      scene.add(model.root)
      this.renderer.render(scene,cam)
      const image=document.createElement('canvas')
      image.width=this.canvas.width
      image.height=this.canvas.height
      image.getContext('2d').drawImage(this.canvas,0,0)
      images[kind]=image
      scene.remove(model.root)
    }
    return images
  }

  // Do this during context loss, while the old renderer still owns the
  // buffers. Three rebuilds them on the next draw. Otherwise the next
  // resize or larger troop batch also tries to free the previous handles.
  releaseContext() {
    releaseScene(this.scene)
    this.film?.dispose()
    this.director?.illuminate.releaseTextures()
  }

  // Changing the scenery leaves the simulation, running animations, camera,
  // pointer targets and selection intact. No battle snapshot or replay needed.
  scenery(painted) {
    const previous=this.scene
    this.director?.dispose()
    this.reel=this.director=this.film=this.volley=null
    this.scene=new T.Scene()
    this.scene.background=new T.Color(0xc0e2e8)
    this.scene.fog=new T.Fog(0xc9dce6,43,61)
    this.sun=light(this.scene)
    this.area=this.signs=null
    this.scene.add(this.actors,this.instances,this.aftermath)
    if(previous) releaseScene(previous)

    this.painted=painted
    this.budget=painted?new FrameBudget():null
    this.canvas.classList.remove('film')
    this.hud.classList.toggle('argun',painted)
    this.camera.far=painted?240:160
    if(this.heroRing)this.heroRing.visible=this.destination.visible=false
    for(const tower of this.buildings??[]) if(tower){
      tower.setPainted(painted)
      tower.dressCrew=true
    }

    this.land=landscape(this.b,!painted)
    this.approach=new Approach(painted,this.b.roads)
    this.scene.add(this.approach.cloud)
    this.land.scene.renderOrder=-2
    this.sites=painted?flagstones(this.b.pads):foundations(this.b.pads)
    this.siteLight=this.b.pads.map(()=>0)
    this.sites.setColorAt(0,stoneTint.setScalar(1))
    this.land.scene.add(this.sites)
    this.scene.add(this.land.scene)
    this.eagle=this.b.index===0?createEagle(this.camera):null
    this.flock=this.b.index===0?createFlock(this.land,painted):null
    this.sentries=this.land.signals?createSentries(this.land):null
    this.breath=painted||this.b.index===2?breath(this.scene):null
    if(this.eagle)this.scene.add(this.eagle.root,this.flock.root)
    if(this.sentries)this.scene.add(this.sentries.root)
    this.sceneryTime=null
    for(const ally of this.allies??[])this.dress(ally)
    if(painted) {
      for(const [i,cloth] of unitMaterials.entries())this.land.lamps.tint(cloth,i/(unitMaterials.length-1))
      this.reel=new Reel()
      this.volley=new Volley()
      this.scene.add(this.volley)
      this.director=new Panorama(this,this.options)
    }else clipScenery(this.scene)
    this.renderer.shadowMap.needsUpdate=true
    this.time=null
    this.resize()
  }

  dress(model) {
    const {lamps}=this.land
    if(!model.clothes){
      model.clothes=[]
      model.root.traverse(o=>{
        if(o.material?.name==='Pigment')markCostume(o.geometry,'Pigment')
        if(o.material?.isMeshStandardMaterial||o.name==='arrow')model.clothes.push([o,o.material])
      })
    }
    for(const [mesh,base] of model.clothes)mesh.material=lamps?.tint(base)??base
  }

  load(battle) {
    const changed=this.b?.map!==battle.map
    this.b=battle
    this.scareAt=this.restDuration=Infinity
    this.restSince=0
    this.sceneryTime=null
    // A restart reuses the terrain, but not the time or the old build sites.
    if(changed) this.scenery(!this.options.classic)
    else {
      this.sites.sync?.(battle.pads)
      this.land.setPads?.(battle.pads)
    }
    this.renderer.shadowMap.needsUpdate=true
    this.actors.clear()
    this.models.clear()
    this.time=null
    this.buildings=[]
    this.heroes.zelimkhan.reset()
    this.allies=[]
    this.fx=[]
    this.reel?.clear()
    this.volley?.scorches.clear()
    this.aftermath?.clear()
    if(!changed)this.resize()
    this.reset()
  }

  reset(){
    this.zoom=1
    this.center.set(0,0,-.45)
    this.move()
  }

  setGraphics(lowDetail,stillScale){
    if(lowDetail!==this.lowDetail)this.renderer.shadowMap.needsUpdate=true
    this.lowDetail=lowDetail
    const level=stillScale || lowDetail ? 0 : this.budget?.level??0
    this.renderLevel=level
    setMaterialDetail(!lowDetail && level!==2)
    this.land?.setDetail?.(lowDetail || level===2)
    // Only the 3D surface scales. Never resample health bars or pointer coordinates.
    const ratio=lowDetail?min(1,this.dpr*.75):this.dpr*[1,.88,.72][level]
    this.renderer.setDrawingBufferSize(this.w,this.h,stillScale??ratio)
    const shadow=this.sun.shadow
    const size=lowDetail || level===2 ? this.shadowSize/2 : level===1 ? this.shadowSize*.75 : this.shadowSize
    if(shadow.mapSize.x!==size){
      shadow.mapSize.set(size,size)
      // The reflection can sample the light before the main pass. Flag the
      // resized depth texture so its first consumer renders the shadow first.
      shadow.map?.setSize(size,size)
      shadow.needsUpdate=true
      this.renderer.shadowMap.needsUpdate=true
    }
    this.hud.classList.toggle('low-detail',lowDetail)
  }

  pace(dt){
    if(this.budget && !this.lowDetail && this.budget.add(dt)){
      this.setGraphics(false)
    }
  }

  resize(){
    this.budget?.reset()
    this.compact=!!getComputedStyle(this.hud).getPropertyValue('--compact')
    this.w=this.hud.clientWidth
    this.h=this.hud.clientHeight
    this.dpr=min(devicePixelRatio,this.compact?1.5:1.75,Math.sqrt((this.compact?1600000:3340000)/(this.w*this.h)))
    this.setGraphics(this.lowDetail)
    this.ctx.canvas.width=this.w*this.dpr
    this.ctx.canvas.height=this.h*this.dpr
    this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0)
    // Fit the roads between the controls, including display cutouts and the home indicator.
    const {left,right,bottom}=document.querySelector('header').getBoundingClientRect()
    const {top}=document.querySelector('#dock').getBoundingClientRect()
    this.mapLeft=left
    this.mapRight=right-(this.compact?0:document.querySelector('#zoom').offsetWidth+6)
    this.mapTop=bottom
    this.mapBottom=top
    this.vertical=this.compact && this.h>this.w*1.1
    this.camera.aspect=this.w/this.h
    if(this.compact){
      const width=right-left, height=max(100,top-bottom)
      // Leave space for the burning ridge above the road. Rotate the
      // margins with the map so the markers stay clear of both controls.
      const ridge=this.painted&&this.b.index===2
      const scale=this.vertical?min(width/19.5,height/(ridge?31.4:29)):min(width/38,height/(ridge?16.65:14.5))
      const lift=ridge?.84*scale:0
      this.distance=this.h/(2*scale*Math.tan(this.camera.fov*PI/360))
      this.camera.setViewOffset(this.w,this.h,(this.w-left-right)/2,(this.h-bottom-top)/2-lift,this.w,this.h)
    } else {
      this.distance=40.5*max(1,1.575/this.camera.aspect)
      this.camera.clearViewOffset()
    }
    this.move()
  }

  move(framingSite=false){
    this.markersDirty=true
    const distance=this.distance/this.zoom
    const angle=((this.vertical?54:46)-min(this.zoom-1,2.5)*5)*PI/180
    const limitX=min(18,1.35+(this.zoom-1)*17)
    const limitZ=min(10,1.25+(this.zoom-1)*10)
    if(!framingSite){
      this.center.x=clamp(this.center.x,-limitX,limitX)
      this.center.z=clamp(this.center.z,-.45-limitZ,-.45+limitZ)
    }
    this.center.y=clamp((this.zoom-1)*.86,0,2.3)
    this.facing=this.vertical ? Math.sign(this.b.map.village[0]) : 0
    this.camera.position.set(this.facing*cos(angle),sin(angle),this.vertical?0:cos(angle)).multiplyScalar(distance).add(this.center)
    this.camera.lookAt(this.center)
    this.camera.updateMatrixWorld()
    this.scene.fog.near=distance+(this.vertical?6:this.painted?1+min(3,(this.zoom-1)*1.45):1)
    this.scene.fog.far=distance+(this.painted?(this.vertical?26:21)+min(6,(this.zoom-1)*3)
      :(this.vertical?24:18)/Math.pow(this.zoom,.26))
    this.scale=this.h*this.camera.projectionMatrix.elements[5]/(2*distance)
    this.hud.classList.toggle('moved',this.zoom>1 || this.center.x!==0 || this.center.z!==-.45)
  }

  ground(x,y,height=this.center.y){
    const from=this.camera.position
    const ray=new T.Vector3(2*x/this.w-1,1-2*y/this.h,0).unproject(this.camera).sub(from)
    return ray.multiplyScalar((height-from.y)/ray.y).add(from)
  }

  mapPoint(x,y) {
    let p=this.ground(x,y,.1)
    // A tall ledge can hide ground several paces behind it. Keep the
    // target on the visible face even when the map has turned by 90°.
    const hit=this.land.ledge?.pick(this.camera.position,p)
    if(hit && hit.y+.04>=this.land.heroY(hit.x,hit.z))return {x:hit.x,z:hit.z}
    // At high zoom the camera pivot is well above the playing surface.
    for(let i=0;i<2;i++){
      const surface=max(this.land.waterY??-Infinity,this.land.heroY(p.x,p.z))
      p=this.ground(x,y,surface)
    }
    return {x:p.x,z:p.z}
  }

  zoomBy(factor,x=this.w/2,y=this.h/2) {
    const point=this.ground(x,y,0)
    this.zoom=clamp(this.zoom*factor,1,3.8)
    if(this.zoom===1) {this.reset();return}
    this.move()
    this.center.add(point.sub(this.ground(x,y,0)))
    this.move()
  }

  pan(x,y) {
    this.center.add(this.ground(this.w/2,this.h/2).sub(this.ground(this.w/2+x,this.h/2+y)))
    this.move()
  }

  findHero() {
    if(!this.b.hero)return
    const {x,z}=this.b.hero
    // At high zoom the camera pivot is above the hero. Aim the centre ray at chest height.
    const eye=this.camera.position
    const offset=(this.center.y-this.land.heroY(x,z)-1)/(eye.y-this.center.y)
    this.center.x=x+(eye.x-this.center.x)*offset
    this.center.z=z+(eye.z-this.center.z)*offset
    this.move()
  }

  screen(x,y,z) {
    v.set(x,y,z).project(this.camera)
    return [(v.x+1)*this.w/2,(1-v.y)*this.h/2]
  }

  // Pixels per world unit perpendicular to the camera, in either orientation.
  unit(x,y,z) {
    const depth=v.set(x,y,z).applyMatrix4(this.camera.matrixWorldInverse).z
    return -this.h*this.camera.projectionMatrix.elements[5]/(2*depth)
  }

  badge(pad,offset) {
    return this.screen(pad.x+this.facing*offset,.3,pad.z+(this.vertical?0:offset))
  }

  // Shift only as far as necessary to keep the ring around its actual site.
  frameSite(pad,radius) {
    const height=this.painted?.1:.26
    const [x,y]=this.screen(pad.x,height,pad.z)
    const v=clamp(y,this.mapTop+radius,this.mapBottom-radius)
    // On small screens the camera controls sit just below the header.
    const rail=this.compact && v-radius<this.mapTop+108 ? (this.vertical?48:92) : 0
    const u=clamp(x,this.mapLeft+radius,this.mapRight-radius-rail)
    if(u!==x || v!==y) {
      this.center.add(new T.Vector3(pad.x,height,pad.z).sub(this.ground(u,v,height)))
      this.move(true)
    }
    return [u,v]
  }

  // Fade each rim independently. Cancel the tint immediately when a menu takes over.
  highlightSite(hover,dt) {
    let changed=false
    for(const pad of this.b.pads){
      const t=this.siteLight[pad.id]
      const next=pad.tower || dt==null ? 0 : clamp(t+(pad===hover?dt/.18:-dt/.24),0,1)
      if(next===t)continue
      this.siteLight[pad.id]=next
      const light=T.MathUtils.smoothstep(next,0,1)
      this.sites.setColorAt(pad.id,stoneTint.setRGB(1+.48*light,1+.54*light,1+.62*light))
      changed=true
    }
    if(changed)this.sites.instanceColor.needsUpdate=true
    return changed
  }

  pick(x,y) {
    let best=Infinity, hit=null
    for(const pad of this.b.pads) {
      const [cx,cy]=this.screen(pad.x,.3,pad.z)
      const r=max(this.compact?22:17,1.23*this.unit(pad.x,.3,pad.z))
      let d
      if(pad.tower) {
        const h=towerTop(pad.tower)
        const [tx,ty]=this.screen(pad.x,h,pad.z)
        const a=clamp((cy-y)/max(cy-ty,1),0,1)
        d=Math.hypot((cx+(tx-cx)*a-x)/r,(y-cy-(ty-cy)*a)/(.86*r))
      } else {
        d=Math.hypot((cx-x)/r,(cy-y)/(.86*r))
      }
      if(d<1.1 && d<best) { hit=pad; best=d }
    }
    return hit
  }

  placeHero(dt=0) {
    const person=this.b.hero, {kind}=person
    let model=this.allies[0]
    if(model?.kind!==kind) {
      if(model) this.actors.remove(model.root)
      model=this.allies[0]=this.heroes[kind]
      model.kind=kind
      this.dress(model)
      model.root.scale.setScalar(1.34)
      this.actors.add(model.root)
      this.actors.add(this.heroRing ??= groundRing(),this.destination ??= groundRing())
      this.renderer.shadowMap.needsUpdate=true
    }
    let {x,z}=person
    if(person.speed && dt>0) {
      // The marker stays on the destination. Only extrapolate to the next turn.
      const next=person.path[0]
      const fraction=min(1,person.speed*dt/dist(person,next))
      x+=(next.x-x)*fraction
      z+=(next.z-z)*fraction
    }
    model.root.position.set(x,this.land.heroY(x,z),z)
    model.root.rotation.y=person.yaw
    return model
  }

  event(name,data) {
    const b=this.b
    if(name==='wave'||name==='lose')this.reel?.clear()
    if(name==='wave'){
      this.aftermath?.wave(b.time)
      this.restDuration=b.wave?b.time-this.restSince:Infinity
    }
    if(name==='clear'||name==='win'){
      this.restSince=b.time
      this.reel?.finish(b.time)
    }
    if(name==='wave'||name==='clear'||name==='win')this.sceneryTime=this.time=null
    if(name==='skill')this.time=null
    if(name==='assist') {
      const {origin,target}=data
      const at=this.painted?atTick(target,this.models):target
      const height=this.targetY(target,at)
      const shooter={x:origin.x,z:origin.z}
      const hit={type:'impact',kind:'hero',x:at.x,y:height,z:at.z,t:b.time,
        target,yaw:at.yaw,shooter,sound:data}
      // Combat turns the hero before the next animation frame.
      const model=this.placeHero()
      const {x,y,z,weapon}=model.fire
        ? model.fire(b.time,new T.Vector3(at.x,height,at.z),origin.speed)
        : model.attack(b.time,dist(origin,target),origin.support>0,origin.speed?at:null)
      data.weapon=weapon
      const yaw=Math.atan2(at.x-x,at.z-z)
      const pitch=Math.atan2(height-y,Math.hypot(at.x-x,at.z-z))
      const flash={type:'fire',kind:'hero',x,y,z,t:b.time,yaw,pitch,weapon,sound:data}
      this.reel?.release(model,b.time)
      if(origin.kind==='zelimkhan'){
        // Damage stays immediate. The visible reaction waits for the bullet.
        flash.bullet={flight:.06,hit}
        data.delay=flash.bullet.flight
        hit.launch=b.time
        hit.t+=flash.bullet.flight
        this.models.get(target).heroHit=hit
      }
      this.fx.push(flash,hit)
      return
    }
    if(name==='spawn') {
      const model=createUnit(data.kind,data.id)
      model.cap=model.meshes.find(m=>m.name===data.kind+'-head')
      if(!model.cap.geometry.boundingBox)model.cap.geometry.computeBoundingBox()
      model.road=b.roads[data.path]
      model.pose={}
      model.root.scale.setScalar(1.09)
      this.models.set(data,model)
    }
    if(['build','upgrade','sell'].includes(name)) {
      if(this.area)this.area.visible=false
      this.reel?.clear()
      this.time=null
      this.renderer.shadowMap.needsUpdate=true
      this.sites?.sync?.(b.pads)
      const prev=this.buildings[data.id]
      if(prev) this.actors.remove(prev.root)
      const dust={type:'dust',id:data.id,x:data.x,z:data.z,y:.3,t:b.time,action:name}
      this.fx=this.fx.filter(fx=>fx.type!=='dust'||fx.id!==data.id)
      if(data.tower){
        const model=createTower(data.tower.kind,data.tower.level===1,data.id,standard(b,data))
        if(this.painted)model.setPainted(true)
        model.dressCrew=this.painted
        model.root.position.set(data.x,.259,data.z)
        model.startConstruction(b.time,data.tower.shots)
        if(name==='upgrade') dust.y=model.root.position.y+model.platform.position.y-.26
        else dust.deck=model.platform.position.y
        this.actors.add(model.root)
        this.buildings[data.id]=model
      } else this.buildings[data.id]=null
      this.fx.push(dust)
    }
    if(name==='kill' || name==='leak') {
      const model=this.models.get(data)
      const t=name==='leak'?b.time:hitTime(model,data)
      if(name==='kill'&&data.kind==='guard')this.aftermath?.drop(data,t,this.painted?atTick(data,this.models):data)
      model.fell=t-(name==='leak'?.64:0)
      this.fx.push({type:'text',x:data.x,z:data.z,y:1.55,t,
        text:name==='leak'?'−'+units[data.kind].damage:'+'+units[data.kind].gold, bad:name==='leak'})
    }
    if(name==='fire'){
      const {pad,tower,target}=data,model=this.buildings[pad.id]
      if(tower.kind==='cannon'&&this.scareAt===Infinity)this.scareAt=b.time
      const {pitch=0,yaw,range}=this.painted?train(model,b,pad,b.time,target,this.models):tower
      const rifle=tower.kind==='rifle'
      const at=rifle&&this.painted?atTick(target,this.models):target
      const aim=rifle?new T.Vector3(at.x,this.targetY(target,at),at.z):null
      const retarget=rifle&&cos(yaw-model.platform.rotation.y)<cos(.04)
      model.animate(b.time,yaw,1,tower.shots,aim,pitch,range)
      this.reel?.release(model,b.time,retarget)
      data.pitch=pitch
      if(this.painted){
        const {x,y,z}=model.banner.getWorldPosition(v)
        data.flag={x,y,z,drop:tower.level?.74:.64}
      }
      // Each rifle makes smoke in its own direction. Only one flash
      // carries the actual shot so a replay cannot double the salvo.
      for(const {muzzle} of rifle?model.crew:[model]){
        const p=muzzle.getWorldPosition(new T.Vector3())
        const f={type:'fire',x:p.x,y:p.y,z:p.z,t:b.time,kind:tower.kind,site:pad.id,yaw}
        if(rifle){
          f.bullet=data
          if(this.painted)f.shoulder=muzzle.parent.getWorldPosition(new T.Vector3())
          const axis=muzzle.getWorldDirection(v)
          f.yaw=Math.atan2(axis.x,axis.z)
          f.pitch=Math.asin(clamp(axis.y,-1,1))
        }
        if(!data.from){
          data.from=p
          f.shot=data
        }
        this.fx.push(f)
      }
    }
    if(name==='impact'&&this.painted){
      const hit=strike(this,data)
      this.fx.push(hit)
      this.aftermath?.hit(hit)
      if(data.splash)this.volley.scorches.add(hit)
      return hit
    }
    if(name==='impact'){
      const {target,from}=data
      const {x,z,yaw}=target
      const kind=data.tower?.kind??'hero'
      const hit={type:data.splash?'blast':'impact',kind,range:data.splash,x,y:this.targetY(target),z,t:b.time,target,from,yaw}
      this.fx.push(hit)
      this.aftermath?.hit(hit)
    }
  }

  targetY(person,{x,z}=person) {
    return this.land.groundY(x,z)+(units[person.kind].horse?1.18:.63)
  }

  position(person) {
    if(person===this.b.hero) return this.allies[0].root.position
    return this.models.get(person)?.root.position ?? person
  }

  footfall(person,model,time,along,across,age){
    const type=units[person.kind].horse?'hoof':'step'
    const {root,step:speed}=model
    if(!this.painted){
      const s=person.progress+units[person.kind].speed*person.pace*(time-this.b.time-age)+root.scale.x*along
      const pan=v.copy(root.position).project(this.camera).x
      this.options.footfall(type,footing(this.land,person.path,s),clamp(pan,-1,1))
      return
    }
    // Keep the landing under the moving foot even on a sharp bend.
    const t=time-age,scale=root.scale.x
    const yaw=root.rotation.y-model.spin*age
    const x=root.position.x-model.vx*age+scale*(along*sin(yaw)+across*cos(yaw))
    const z=root.position.z-model.vz*age+scale*(along*cos(yaw)-across*sin(yaw))
    const s=model.distance-model.forward*age+scale*(along*cos(model.turn)-across*sin(model.turn))
    const surface=footing(this.land,person.path,s)
    const y=this.land.groundY(x,z)
    this.fx.push({type,x,y,z,t,yaw,surface,speed})
    if(type==='hoof'&&surface==='wood')this.land.crossing?.hoof(s)
    const pan=v.set(x,y,z).project(this.camera).x
    this.options.footfall?.(type,surface,clamp(pan,-1,1))
  }

  animate(time){
    const {b}=this
    const dt=time-b.time
    if(this.painted&&this.time!=null&&!b.paused&&!this.director.active){
      for(const f of this.fx)if(f.arrow){
        const {end,air,flat}=f.arrow
        if(this.time<f.t+air&&time>=f.t+air)this.options.landing?.(flat?'skitter':'land',end.x/21)
      }
    }
    this.land.stream(time)
    const yardMoved=this.land.yard?.(time,b,!b.paused && !this.director?.replay && this.options?.yard
      ? f=>{
          if(this.painted)this.fx.push(f)
          this.options.yard(f)
        }
      : undefined)
    const bend=this.land.crossing?.update(b,time)
    if(bend && this.area?.visible)this.area.bend(this.land)
    if(bend && this.signs)this.signs.visible=false
    if(bend && this.heroRing)this.heroRing.visible=this.destination.visible=false
    const person=b.hero
    if(bend || yardMoved || this.models.size || person?.speed) this.renderer.shadowMap.needsUpdate=true
    if(person) {
      const model=this.placeHero(dt)
      model.animate(time,person.speed,max(0,1-(time-person.lastAction)/.3))
    }
    if(this.painted)makeRoom(b.enemies,this.models,this.time==null?0:max(0,time-this.time),b.hero)
    const readyTime=b.state==='ready'?time-this.restSince:-1
    let constructing=false
    for(const pad of b.pads) {
      const t=pad.tower
      if(!t) continue
      const model=this.buildings[pad.id]
      const aim=this.painted?train(model,b,pad,time,null,this.models):t
      const mark=t.kind==='rifle'&&aim.target?.hp>0?atTick(aim.target,this.models):null
      const target=mark&&v.set(mark.x,this.targetY(aim.target,mark),mark.z)
      if(readyTime>=0)this.renderer.shadowMap.needsUpdate=true
      if(model.animate(time,aim.yaw,max(0,1-(time-t.lastShot)/.45),t.shots,target,aim.pitch,aim.range,t.cd,readyTime)){
        constructing=true
        this.renderer.shadowMap.needsUpdate=true
      }else {
        // The last defender uses a temporary clipping plane until the hatch closes.
        if(model.dressCrew){
          for(const defender of model.crew)this.dress(defender)
          model.dressCrew=false
        }
        if(!model.meshes && t.kind!=='archer'){
          // Only batch the finished geometry. Archers keep their mirrored bowstrings.
          this.actors.remove(model.root)
          model.meshes=[]
          model.root.traverse(o=>{if(o.isMesh) model.meshes.push(o)})
        }
      }
      if(model.meshes) this.instances.collect(model)
    }
    for(const [e,m] of this.models) {
      const death=m.fell===undefined ? 0 : max(0,time-m.fell)/.68
      if(death>=1) {
        this.models.delete(e)
        continue
      }
      const speed=units[e.kind].speed*e.pace
      const advance=dt>0&&m.fell===undefined?speed*dt:0
      const {x,z,yaw}=this.painted?march(m,e,advance,time)
        :advance?m.road.at(e.progress+advance,e.offset,m.pose):e
      m.root.position.set(x,this.land.groundY(x,z)-max(0,death-.65),z)
      m.root.rotation.y=yaw
      const pace=this.painted?m.step??speed:speed
      const contact=m.fell===undefined&&!this.director?.active&&!b.paused&&(this.painted||this.options?.footfall)
        ? (along,across,age)=>this.footfall(e,m,time,along,across,age)
        : null
      const floor=this.painted&&death<.65?(along,across)=>{
        const k=m.root.scale.x,c=cos(yaw)*k,s=sin(yaw)*k
        const height=this.land.groundY(x+along*s+across*c,z+along*c-across*s)
        return (height-m.root.position.y)/k
      }:null
      const age=time-hitTime(m,e)
      m.animate(time,pace,age<0?0:max(0,1-age/.19),min(1,death*1.52),contact,floor)
      this.instances.collect(m)
    }
    this.instances.flush(this.land.lamps?.palette)
    this.time=time
    this.constructing=constructing
    if(!constructing)this.reel?.record(this,time)
  }

  markHero(target){
    const {heroRing,destination}=this
    if(this.director?.active){
      heroRing.visible=destination.visible=false
      return
    }
    const hero=this.b.hero, feet=this.position(hero)
    const color=heroes[hero.kind].color
    heroRing.place(this,feet,max(.56,13/this.scale))
    heroRing.material.color.set(hero.support?'#ffe19b':color)
    if(this.painted)heroRing.material.color.lerp(ivory,hero.speed ? .25 : .63)

    const remaining=dist(feet,target)
    if(remaining<=.05){
      destination.visible=false
      return
    }
    if(this.lastGoal!==hero.goal){
      this.lastGoal=hero.goal
      this.goalTime=this.time
    }
    const pulse=target===hero.goal ? max(0,1-(this.time-this.goalTime)/.26)**2 : 0
    destination.place(this,target,max(.3,10/this.scale)*(1+.24*pulse))
    destination.material.color.set(color).lerp(ivory,.23)
    destination.material.opacity=(.82+.18*pulse)*min(1,remaining/.55)
  }

  showBattle(visible){
    this.sceneryTime=null
    this.actors.visible=this.instances.visible=this.sites.visible=visible
    if(this.aftermath)this.aftermath.visible=visible
    if(this.approach)this.approach.cloud.visible=visible
    if(this.volley)this.volley.visible=visible
    if(this.area)this.area.visible=false
    if(this.signs)this.signs.visible=false
    this.renderer.shadowMap.needsUpdate=true
    if(visible){
      this.time=null
      this.move()
    }else this.land.yard?.(0)
  }

  // Scenery follows the displayed frame, including a rewind across the
  // last shot. Only the battle clock advances the simulation.
  animateScenery(time,menu=false){
    if(this.sceneryTime===time)return
    this.sceneryTime=time
    if(this.eagle){
      this.eagle.update(time)
      this.flock.update(time,menu?Infinity:this.scareAt)
      this.renderer.shadowMap.needsUpdate=true
    }
    if(this.sentries){
      const {b,restSince}=this
      const resting=b.state==='ready'||b.state==='won'
      const beforeClear=!menu&&resting&&time<restSince
      const wave=beforeClear&&b.state==='ready'?b.wave-1:b.wave
      const active=!menu&&(beforeClear||!resting)
      const elapsed=active?time-b.started:wave&&!menu?time-restSince:Infinity
      const fireAge=active||(!menu&&b.state==='won')?time-b.started+this.restDuration:elapsed
      this.land.signals.update(wave,time,fireAge)
      this.sentries.update(time,wave,active,elapsed,this.restDuration)
      this.renderer.shadowMap.needsUpdate=true
    }
  }

  renderMenu(time,progress){
    const lens=this.titleLens??=new T.PerspectiveCamera(41,1,.12,240)
    const focus=frameTitle(this,lens,time,progress)
    this.land.stream(time)
    this.animateScenery(time,true)
    this.breath?.(this,time,lens,false)
    if(this.director){
      this.director.focus=focus
      this.director.light(time,true)
      this.film.render(lens)
    }else this.renderer.render(this.scene,lens)
  }

  render(coverage,elapsed=0,destination=this.b.hero?.goal,showSigns=false){
    // After a win the simulation is complete. Let the last shot dissipate
    // and keep the river, flags and villagers moving during the flight.
    const extra=this.director?.onResults?this.director.victoryTime:0
    const time=this.b.time+elapsed+extra
    if(this.time!==time || this.b.hero?.kind!==this.allies[0]?.kind) this.animate(time)
    if(coverage){
      if(!this.area)this.scene.add(this.area=towerCoverage())
      this.area.show(this,coverage)
    }else if(this.area)this.area.visible=false
    if(showSigns){
      if(!this.signs)this.scene.add(this.signs=roadSigns(this.b.roads))
      this.signs.show(this)
    }else if(this.signs)this.signs.visible=false
    if(this.b.hero)this.markHero(destination)
    const stage=this.director?.replay??this
    const clock=stage===this?time:stage.clock
    this.animateScenery(clock)
    this.aftermath?.update(stage,clock)
    this.approach?.update(this,clock)
    const active=this.director?.camera || this.camera
    if(this.volley){
      const scale=active===this.camera?this.scale:this.h*active.projectionMatrix.elements[5]/(2*this.director.focus)
      this.volley.update(stage,clock,scale)
    }
    this.director?.light(clock)
    this.breath?.(stage,clock,active,this.b.index===2||this.options.weather===2)
    const close=this.painted&&((this.director.active&&this.director.closeup)||(active===this.camera&&this.zoom>=1.8&&!this.lowDetail))
    if(stage===this&&this.allies[0]?.equipment?.(close))this.renderer.shadowMap.needsUpdate=true
    if(this.director?.capture)this.director.still(active)
    if(this.film)this.film.render(active)
    else this.renderer.render(this.scene,active)
    this.ctx.clearRect(0,0,this.w,this.h)
  }
}
