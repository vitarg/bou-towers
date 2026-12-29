import * as T from 'three'
import {arrowGeometry,arrowMaterial} from './arrow.js'
import {guardShieldGeometry,unitMaterials} from './units.js'
import {Layer,tint} from './terrain.js'
import {spentArrow} from './argun/ballistics.js'
import {spentLife} from './argun/volley.js'

const {sin,cos,min,PI}=Math
const limit={arrow:16,shield:4,blast:6}
const spacing={arrow:.32,shield:.63,blast:.82}
const axis=new T.Vector3(0,0,1),point=new T.Vector3(),direction=new T.Vector3()
const angle=new T.Euler(0,0,0,'YXZ'),turn=new T.Quaternion(),size=new T.Vector3(),matrix=new T.Matrix4()

// A shallow dark centre and a broken lip of displaced soil. The short-lived
// soot on the track remains visible around the outside of this same impact.
function crater(){
  const soil=new Layer()
  const ring=Array.from({length:23},(_,i)=>{
    const a=2*PI*i/23
    const r=.385+.035*sin(11*i)+.052*cos(17*i)
    const p=(k,y)=>[k*r*cos(a),y,k*r*sin(a)]
    return [p(.47,.007),p(.69,.043+.032*cos(4*i)),p(.94,.013+.012*sin(8*i)),p(1.22+.15*cos(i),-.01)]
  })
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length]
    const k=1+.22*cos(i*2.7)
    soil.tri([0,.002,0],b[0],a[0],tint(0x241815),tint(0x452a1e,k),tint(0x50321e,k))
    soil.quad(a[0],b[0],b[1],a[1],tint(0x744829,k))
    soil.quad(a[1],b[1],b[2],a[2],tint(0x986135,k))
    soil.quad(a[2],b[2],b[3],a[3],tint(0xc38f58,k))
    // Break the outline with angular clods thrown beyond the rim.
    const s=.024+.017*sin(7*i),r=1.1+.28*cos(i*5)
    soil.box(r*a[2][0],.011,r*a[2][2],s*2,s*1.41,s*1.36,i,tint(i%3?0x93603e:0xd9ad76,k))
  }
  return soil.geometry()
}

// Narrow gouges follow the grain across the road, clear of the rails.
function gouge(){
  const cut=new Layer()
  for(let i=-2;i<=2;i++){
    const z=i*.042,r=.34-.037*i*i,x=.043*sin(i*7)
    const a=[x-r,.009,z],b=[x+r,.009,z],c=[x,.012,z-.026],d=[x,.018,z+.019]
    cut.tri(a,b,c,tint(0x35241d))
    cut.tri(a,d,b,tint(0x513627,1+.28*cos(i*3)))
    cut.tri(a,[x,.009,z+.024],d,tint(0xb58a5b))
  }
  return cut.geometry()
}

function batch(geometry,material,count){
  const mesh=new T.InstancedMesh(geometry,material,count)
  mesh.frustumCulled=mesh.visible=false
  mesh.receiveShadow=true
  mesh.count=0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return mesh
}

export class Aftermath extends T.Group {
  history=[]
  constructor(){
    super()
    const surface=new T.MeshLambertMaterial({vertexColors:true})
    this.arrows=batch(arrowGeometry,arrowMaterial,limit.arrow)
    this.shields=batch(guardShieldGeometry(),unitMaterials[0],limit.shield)
    this.craters=batch(crater(),surface,limit.blast)
    this.gouges=batch(gouge(),surface,limit.blast)
    this.add(this.arrows,this.shields,this.craters,this.gouges)
  }
  clear(){
    this.history.length=0
    for(const mesh of this.children){
      mesh.count=0
      mesh.visible=false
    }
  }
  record(mark){
    const {type,x,z,t}=mark
    let n=1
    // Retired marks can still be in the camera's rewind window. Record
    // when they were covered so a later hit cannot erase an earlier frame.
    for(const m of this.history){
      if(m.type!==type||m.until!==Infinity)continue
      if((x-m.x)**2+(z-m.z)**2<spacing[type]**2||++n>limit[type])m.until=t
    }
    mark.until=Infinity
    this.history.unshift(mark)
    if(this.history.length>128)this.history.splice(this.history.findLastIndex(m=>Number.isFinite(m.until)),1)
  }
  hit(hit){
    const {kind,t,x,y,z,arrow,range,surface,from,target}=hit
    const yaw=hit.yaw??target?.yaw??0
    if(kind==='cannon'&&hit.type==='blast'){
      this.record({type:'blast',x,z,t,yaw,surface,scale:range/1.65})
    }else if(kind==='archer'&&hit.type==='impact'){
      // Copy the coordinates now. A surviving target keeps walking.
      const end=arrow?.end??hit
      const flight=arrow?{x,y,z,arrow}:null
      // The classic arc rises by .45 * sin(PI * u) above its chord.
      const final=flight?null:new T.Vector3(x-from.x,y-from.y-.45*PI,z-from.z).normalize()
      this.record({type:'arrow',x:end.x,z:end.z,t,flight,final,path:target?.path})
    }
  }
  drop(person,t,at=person){
    if(person.kind!=='guard')return
    const {yaw}=at,c=cos(yaw),s=sin(yaw)
    // Include a guard's sidestep in the column before clamping to the deck.
    const offset=(person.offset??0)+(at.x-person.x)*c-(at.z-person.z)*s
    const side=T.MathUtils.clamp(offset+(person.id%2?-.4:.4),-.62,.62)-offset
    const x=at.x+side*c+.24*s,z=at.z-side*s+.24*c
    this.record({type:'shield',x,z,t,yaw:yaw+person.id*2.4})
  }
  wave(time){
    // The reel starts afresh here. Keep every other recent object for
    // one more wave, even if the player waited a long time to start it.
    this.history=this.history.filter(m=>m.until>time)
    let i=0
    for(const mark of this.history){
      if(mark.old||i++%2){
        mark.fade=true
        mark.until=time+.48
      }
      mark.old=true
    }
  }
  update(stage,time){
    const {land}=stage
    const cheap=stage.lowDetail||stage.renderLevel===2||stage.view?.renderLevel===2
    this.shields.material=land.lamps?.palette.get(unitMaterials[0])??unitMaterials[0]
    for(const mesh of this.children)mesh.count=0
    for(const m of this.history){
      const {x,z,type}=m,age=time-m.t
      if(age<0||time>=m.until)continue
      if(type==='arrow'){
        if(!m.flight&&age<.13)continue
        // A trip through Classic can remove the flash from fx early.
        if(m.flight&&age<spentLife&&stage.painted!==false&&stage.fx?.some(f=>f.arrow===m.flight.arrow))continue
      }
      if(type==='shield'&&age<.68)continue // The falling guard still carries it.
      if(type==='blast'&&age<.11)continue
      const y=land.groundY(x,z)
      const deck=m.surface&&stage.painted!==false?m.surface!=='earth':y>.05
      const mesh=type==='arrow'?this.arrows:type==='shield'?this.shields:deck?this.gouges:this.craters
      const count=type==='blast'?this.craters.count+this.gouges.count:mesh.count
      if(count>=limit[type]/(cheap?2:1))continue
      const scale=m.fade?min(1,(m.until-time)/.48):1
      point.set(x,y,z)
      size.setScalar(scale)
      if(type==='arrow'){
        const stone=deck&&(land.bridges?.[m.path]?.material==='stone'||stage.b?.index===1&&m.path===0)
        if(m.flight&&(stage.painted!==false||m.flight.arrow.flat===stone))spentArrow(point,direction,m.flight,age,land)
        else{
          direction.copy(m.flight?.arrow.incoming??m.final)
          if(stone){
            direction.y=-.012
            direction.normalize()
            point.y+=.038
          }else point.addScaledVector(direction,.129)
        }
        turn.setFromUnitVectors(axis,direction)
      }else if(type==='shield'){
        // The boss faces up. The rim and the handle support the shield.
        point.y+=.142*scale
        turn.setFromEuler(angle.set(-PI/2+.38,m.yaw,0))
        size.multiplyScalar(1.2)
      }else{
        const yaw=deck?m.yaw:m.t*2.4
        const dx=.15*sin(yaw),dz=.15*cos(yaw)
        const slope=deck?Math.atan2(land.groundY(x-dx,z-dz)-land.groundY(x+dx,z+dz),.3):0
        turn.setFromEuler(angle.set(slope,yaw,0))
        size.multiplyScalar(m.scale*min(1,(age-.11)*6))
        if(!deck)size.z*=.91+.13*sin(m.t)
      }
      mesh.setMatrixAt(mesh.count++,matrix.compose(point,turn,size))
    }
    for(const mesh of this.children){
      mesh.visible=mesh.count>0
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true
    }
  }
}
