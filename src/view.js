import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FrameBudget } from './argun/quality.js'
import { Panorama } from './argun/panorama.js'
import { craft,stoneCircle } from './argun/craft.js'
import { landscape } from './landscape.js'
import { createTower } from './towers.js'
import { createUnit, createHero, unitMaterials } from './units.js'
import { dist } from './battle.js'
import { Volley } from './argun/volley.js'
import { Instances } from './instances.js'
import { units, heroes, heroKinds } from './campaign.js'

const {min,max,sin,cos,PI}=Math
const clamp=(n,a,b)=>min(b,max(a,n))
const v=new T.Vector3()
const ivory=new T.Color(0xffe6a5)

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

function flagstones(pads) {
  const geo=stoneCircle()
  const dressed=craft(new T.MeshStandardMaterial({vertexColors:true,roughness:.93}),'plinth')
  const obj=new T.InstancedMesh(geo,dressed,pads.length)
  obj.name='build-sites'
  const matrix=new T.Matrix4()
  const footings=new T.InstancedMesh(new T.CylinderGeometry(.972,1.04,.27,20),
    new T.MeshStandardMaterial({color:0x938163}),pads.length)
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

function heroRing(painted) {
  const segments=80, band=segments*6
  const geometry=new T.RingGeometry(painted?.814:.7,1,segments,4)
  geometry.addGroup(0,band,0)
  geometry.addGroup(band,2*band,1)
  geometry.addGroup(3*band,band,0)
  // Draw over uneven terrain but before the boots, without cutting into either.
  const rim=new T.MeshBasicMaterial({color:0x102324,depthTest:false,depthWrite:false,fog:false})
  const ring=new T.Mesh(geometry,[rim,rim.clone()])
  ring.rotation.x=-PI/2
  ring.renderOrder=-1
  return ring
}

function destinationRing() {
  const segments=48
  const geometry=new T.RingGeometry(.68,1,segments,3).rotateX(-PI/2)
  const points=geometry.attributes.position
  const triangles=geometry.index.array.slice()
  const colors=[]
  for(const shade of [.025,1,1,.025]){
    for(let i=0;i<=segments;i++)colors.push(shade,shade,shade)
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})
  const ring=new T.Mesh(geometry,material)
  let goal,start,scale
  ring.update=(view,target)=>{
    const hero=view.b.hero
    const remaining=dist(view.position(hero),target)
    if(view.director?.active || remaining<=.05){
      ring.visible=false
      return
    }
    if(goal!==hero.goal){
      goal=hero.goal
      start=view.time
    }
    const pulse=target===goal ? max(0,1-(view.time-start)/.26)**2 : 0
    const radius=max(.3,10/view.scale)*(1+.24*pulse)
    material.color.set(heroes[hero.kind].color).lerp(ivory,.23)
    material.opacity=(.82+.18*pulse)*min(1,remaining/.55)
    const {x,z}=target
    if(ring.visible && scale===view.scale && ring.scale.x===radius && ring.position.x===x && ring.position.z===z)return
    scale=view.scale
    ring.visible=true
    ring.position.set(x,0,z)
    ring.scale.set(radius,1,radius)
    // Keep the stroke thin at high zoom and both edges clear of water ripples.
    const {markerY}=view.land
    const width=min(.32,4/(scale*radius))
    for(let j=0;j<=segments;j++){
      const angle=2*PI*j/segments
      const u=cos(angle),v=-sin(angle)
      for(let k=0;k<=3;k++){
        const r=1-width*(1-k/3)
        const y=markerY(x+u*r*radius,z+v*r*radius)
        points.setXYZ(k*(segments+1)+j,u*r,y+.035,v*r)
      }
    }
    points.needsUpdate=true
    // Don't stretch the ring down the side of a bridge to the river below.
    const center=markerY(x,z)+.035
    let count=0
    for(let i=0;i<triangles.length;i+=3){
      const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
      const high=max(points.getY(a),points.getY(b),points.getY(c))
      const low=min(points.getY(a),points.getY(b),points.getY(c))
      if(high-low>.2 || high-center>.45 || center-low>.45)continue
      geometry.index.array[count++]=a
      geometry.index.array[count++]=b
      geometry.index.array[count++]=c
    }
    geometry.setDrawRange(0,count)
    geometry.index.needsUpdate=true
    geometry.computeBoundingSphere()
  }
  ring.visible=false
  return ring
}

// Shared geometry, materials and maps register their own GPU cleanup
// listeners. Release each only once, without detaching any of the models.
function releaseScene(scene) {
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
  for(const item of resources) item.dispose()
}

export class View {
  constructor(zelimkhan, shalta, options={}) {
    this.options=options
    this.heroes=Object.fromEntries(heroKinds.map(kind=>[kind,createHero(kind,zelimkhan,shalta)]))
    this.canvas=document.querySelector('#world')
    this.hud=document.querySelector('#hud')
    this.renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
    this.renderer.localClippingEnabled=true
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.autoUpdate=false
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.shadowSize=matchMedia('(pointer:coarse)').matches ? 1024 : 2048
    this.area=new T.Mesh(new T.CircleGeometry(1,96),
      new T.MeshBasicMaterial({transparent:true,opacity:.2,depthWrite:false}))
    this.area.rotation.x=-PI/2
    this.camera=new T.PerspectiveCamera(34,1,.2,240)
    this.center=new T.Vector3()
    this.zoom=1
    this.ctx=document.querySelector('#effects').getContext('2d')
    this.actors=new T.Group()
    this.instances=new Instances()
    this.rings=[]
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
    this.director=this.film=this.volley=null
    this.scene=new T.Scene()
    this.scene.background=new T.Color(0xc0e2e8)
    this.scene.fog=new T.Fog(0xc9dce6,43,61)
    this.sun=light(this.scene)
    this.scene.add(this.area,this.actors,this.instances)
    if(previous) releaseScene(previous)

    this.painted=painted
    this.budget=painted?new FrameBudget():null
    this.canvas.classList.remove('film')
    this.hud.classList.toggle('argun',painted)
    this.camera.far=painted?240:160
    if(this.heroRing) this.actors.remove(this.heroRing)
    this.heroRing=this.rings[+painted]??=heroRing(painted)
    if(this.destination)this.destination.visible=false
    if(this.allies?.length) this.actors.add(this.heroRing)
    this.heroRing.visible=true
    for(const tower of this.buildings??[]) tower?.setPainted(painted)

    this.land=landscape(this.b,!painted)
    this.land.scene.renderOrder=-2
    this.sites=painted?flagstones(this.b.pads):foundations(this.b.pads)
    this.land.scene.add(this.sites)
    this.scene.add(this.land.scene)
    for(const ally of this.allies??[])this.dress(ally)
    if(painted) {
      for(const cloth of unitMaterials)this.land.lamps.tint(cloth)
      this.volley=new Volley()
      this.scene.add(this.volley)
      this.director=new Panorama(this,this.options)
    }
    this.renderer.shadowMap.needsUpdate=true
    this.time=null
    this.resize()
  }

  dress(model) {
    const {lamps}=this.land
    if(!model.clothes){
      model.clothes=[]
      model.root.traverse(o=>{
        if(o.material?.isMeshStandardMaterial)model.clothes.push([o,o.material])
      })
    }
    for(const [mesh,base] of model.clothes)mesh.material=lamps?.tint(base)??base
  }

  load(battle) {
    const changed=this.b?.map!==battle.map
    this.b=battle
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
    if(!changed)this.resize()
    this.reset()
  }

  reset(){
    this.zoom=1
    this.center.set(0,0,-.45)
    this.move()
  }

  setGraphics(lowDetail){
    if(lowDetail!==this.lowDetail)this.renderer.shadowMap.needsUpdate=true
    this.lowDetail=lowDetail
    const level=this.director?.active || lowDetail ? 0 : this.budget?.level??0
    this.renderLevel=level
    this.land?.setDetail?.(lowDetail || level===2)
    // Only the 3D surface scales. Never resample health bars or pointer coordinates.
    const ratio=lowDetail?min(1,this.dpr*.75):this.dpr*[1,.88,.72][level]
    this.renderer.setDrawingBufferSize(this.w,this.h,ratio)
    const shadow=this.sun.shadow
    const size=lowDetail || level===2 ? this.shadowSize/2 : level===1 ? this.shadowSize*.75 : this.shadowSize
    if(shadow.mapSize.x!==size){
      shadow.mapSize.set(size,size)
      shadow.map?.setSize(size,size)
      this.renderer.shadowMap.needsUpdate=true
    }
    this.hud.classList.toggle('low-detail',lowDetail)
  }

  pace(dt){
    if(this.budget && !this.lowDetail && !this.director.active && this.budget.add(dt)){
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

  move(){
    this.markersDirty=true
    const distance=this.distance/this.zoom
    const angle=((this.vertical?54:46)-min(this.zoom-1,2.5)*5)*PI/180
    const limitX=min(18,1.35+(this.zoom-1)*17)
    const limitZ=min(10,1.25+(this.zoom-1)*10)
    this.center.x=clamp(this.center.x,-limitX,limitX)
    this.center.z=clamp(this.center.z,-.45-limitZ,-.45+limitZ)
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

  pick(x,y) {
    let best=Infinity, hit=null
    for(const pad of this.b.pads) {
      const [cx,cy]=this.screen(pad.x,.3,pad.z)
      const r=max(this.compact?22:17,1.23*this.unit(pad.x,.3,pad.z))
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
    if(name==='skill') this.time=null
    if(name==='assist') {
      const {x,z}=data.origin
      if(data.origin.kind==='zelimkhan' && !data.origin.speed) {
        this.heroes.zelimkhan.attack(b.time,dist(data.origin,data.target),b.hero.support>0)
      }
      this.fx.push({type:'assist',x,y:this.land.heroY(x,z)+1.08,z,t:b.time,to:data.target})
    }
    if(name==='spawn') {
      const model=createUnit(data.kind,data.id)
      model.pose={}
      model.root.scale.setScalar(1.09)
      this.models.set(data,model)
    }
    if(['build','upgrade','sell'].includes(name)) {
      this.time=null
      this.renderer.shadowMap.needsUpdate=true
      this.sites?.sync?.(b.pads)
      const prev=this.buildings[data.id]
      if(prev) this.actors.remove(prev.root)
      const dust={type:'dust',id:data.id,x:data.x,z:data.z,y:.3,t:b.time,action:name}
      this.fx=this.fx.filter(fx=>fx.type!=='dust'||fx.id!==data.id)
      if(data.tower){
        const model=createTower(data.tower.kind,data.tower.level===1,data.id)
        if(this.painted)model.setPainted(true)
        model.root.position.set(data.x,.259,data.z)
        model.startConstruction(b.time,data.tower.shots)
        if(name==='upgrade') dust.y=model.root.position.y+model.platform.position.y-.26
        this.actors.add(model.root)
        this.buildings[data.id]=model
      } else this.buildings[data.id]=null
      this.fx.push(dust)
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
      const {x,z}=data.target
      this.fx.push({type:data.splash?'blast':'impact',range:data.splash,x,y:this.targetY(data.target),z,t:b.time})
    }
  }

  targetY({x,z,kind}) {
    return this.land.groundY(x,z)+(units[kind].horse?1.18:.63)
  }

  position(person) {
    if(person===this.b.hero) return this.allies[0].root.position
    return this.models.get(person)?.root.position ?? person
  }

  animate(time){
    const {b}=this
    const dt=time-b.time
    this.land.stream(time)
    const yardMoved=this.land.yard?.(time)
    const bend=this.land.crossing?.update(b,time)
    if(bend && this.destination)this.destination.visible=false
    if(bend || yardMoved || this.models.size || b.hero.speed || this.allies.length!==1+b.hero.posts.length) this.renderer.shadowMap.needsUpdate=true
    const allies=[b.hero,...b.hero.posts]
    while(this.allies.length>allies.length) this.actors.remove(this.allies.pop().root)
    for(const [i,person] of allies.entries()) {
      const kind=person.kind||'sentry'
      let model=this.allies[i]
      if(model?.kind!==kind) {
        if(model) this.actors.remove(model.root)
        model=this.allies[i]=this.heroes[kind] ?? createHero('sentry')
        model.kind=kind
        this.dress(model)
        model.root.scale.setScalar(1.34)
        this.actors.add(model.root)
        if(i===0) this.actors.add(this.heroRing ??= heroRing(this.painted),this.destination ??= destinationRing())
        this.renderer.shadowMap.needsUpdate=true
      }
      let {x,z}=person
      if(person.speed && dt>0) {
        const fraction=min(1,person.speed*dt/dist(person,person.goal))
        x+=(person.goal.x-x)*fraction
        z+=(person.goal.z-z)*fraction
      }
      model.root.position.set(x,this.land.heroY(x,z),z)
      model.root.rotation.y=person.yaw
      model.animate(time,person.speed,max(0,1-(time-person.lastAction)/.3))
    }
    for(const pad of b.pads) {
      const t=pad.tower
      if(!t) continue
      const model=this.buildings[pad.id]
      if(model.animate(time,t.yaw,max(0,1-(time-t.lastShot)/.45),t.shots)) this.renderer.shadowMap.needsUpdate=true
      else if(!model.meshes && t.kind!=='archer') {
        // Only batch the finished geometry. Archers keep their mirrored bowstrings.
        this.actors.remove(model.root)
        model.meshes=[]
        model.root.traverse(o=>{if(o.isMesh) model.meshes.push(o)})
      }
      if(model.meshes) this.instances.collect(model)
    }
    for(const [e,m] of this.models) {
      const death=m.fell===undefined ? 0 : (time-m.fell)/.68
      if(death>=1) {
        this.models.delete(e)
        continue
      }
      const speed=units[e.kind].speed*e.pace
      const {x,z,yaw}=dt>0 && m.fell===undefined
        ? b.roads[e.path].at(e.progress+speed*dt,e.offset,m.pose) : e
      m.root.position.set(x,this.land.groundY(x,z)-max(0,death-.65),z)
      m.root.rotation.y=yaw
      const hoof=m.animate(time,speed,max(0,1-(time-e.hit)/.19),min(1,death*1.52))
      if(hoof!==undefined && this.painted && b.index>0 && !this.director.active && !b.paused){
        const span=this.land.bridges[e.path]
        const s=e.progress+speed*dt+hoof*m.root.scale.x
        const sound=s>=span.from&&s<=span.to?span.material:'earth'
        if(sound==='wood')this.land.crossing?.hoof(s)
        const pan=v.set(x,.16,z).project(this.camera).x
        this.options.hoof?.(sound,clamp(pan,-1,1))
      }
      this.instances.collect(m)
    }
    this.instances.flush(this.land.lamps?.palette)
    this.time=time
  }

  render(coverage,elapsed=0,destination=this.b.hero.goal){
    this.area.visible=!!coverage
    if(coverage){
      const {pad,range,valid}=coverage
      this.area.position.set(pad.x,.2,pad.z)
      this.area.scale.setScalar(range)
      this.area.material.color.set(valid?0x82ffcf:0xff8b67)
    }
    // After a win the simulation is complete. Let the last shot dissipate
    // and keep the river, flags and villagers moving during the flight.
    const extra=this.director?.onResults?this.director.victoryTime:0
    const time=this.b.time+elapsed+extra
    if(this.time!==time || this.b.hero.kind!==this.allies[0]?.kind) this.animate(time)
    const hero=this.b.hero
    this.heroRing.position.copy(this.position(hero))
    if(this.painted)this.heroRing.position.y=max(this.land.waterY,this.heroRing.position.y)
    this.heroRing.scale.setScalar(max(.56,13/this.scale))
    this.heroRing.material[1].color.set(hero.support?'#ffe19b':heroes[hero.kind].color)
    if(this.painted)this.heroRing.material[1].color.lerp(ivory,hero.speed ? .25 : .63)
    this.destination.update(this,destination)
    this.volley?.update(this,time)
    this.director?.light(time)
    const active=this.director?.camera || this.camera
    const close=this.painted&&((this.director.active&&this.director.closeup)||(active===this.camera&&this.zoom>=1.8&&!this.lowDetail))
    if(this.allies[0].equipment?.(close))this.renderer.shadowMap.needsUpdate=true
    if(this.director?.capture)this.director.still(active)
    if(this.film)this.film.render(active)
    else this.renderer.render(this.scene,active)
    this.ctx.clearRect(0,0,this.w,this.h)
  }
}
