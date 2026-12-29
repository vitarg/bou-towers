import * as T from 'three'
import {bulletTrail,contact,spentArrow,rise as arcHeight} from './ballistics.js'
import {arrowGeometry,arrowMaterial} from '../arrow.js'
import {model} from '../models.js'
import {Scorches} from './traces.js'
import {Fragments} from './fragments.js'
import {particles,smoke,flash,streak,soil,powder} from './powder.js'

const {min,max,sin,cos,sqrt,PI}=Math
const TAU=2*PI
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')??{matches:false}
const lifespan={text:1,impact:.22,blast:1.12,fire:1,dust:.743,hoof:1.36,step:.3,yard:.3}
// After this instant the same shaft belongs to the persistent road marks.
export const spentLife=2.45
const mix=T.MathUtils.lerp
const axis=new T.Vector3(0,0,1)
const matrix=new T.Matrix4(),rotation=new T.Quaternion(),direction=new T.Vector3()
const a=new T.Vector3(),b=new T.Vector3(),land=new T.Vector3(),normal=new T.Vector3()
const spin=new T.Euler()
const mud=[0x382117,0x71442b,0x523024,0x925c36,0x482d20].map(c=>new T.Color(c))

// The tower and its target provide the same endpoints used by the battle.
// A quadratic arc gives the shaft a tangent even at the very top of its flight.
export function flight(out,start,target,height,t,rise){
  return out.set(mix(start.x,target.x,t),mix(start.y,height,t)+4*rise*t*(1-t),mix(start.z,target.z,t))
}

function projectiles(geometry,material,limit=32){
  const mesh=new T.InstancedMesh(geometry,material,limit)
  mesh.frustumCulled=false
  mesh.count=0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return mesh
}

export class Volley extends T.Group {
  constructor(){
    super()
    this.darts=projectiles(arrowGeometry,arrowMaterial,96)
    this.iron=projectiles(model('gar-cannonball'),new T.MeshLambertMaterial({vertexColors:true}))
    this.scorches=new Scorches()
    this.bits=new Fragments()
    this.haze=particles()
    this.add(this.darts,this.iron,this.bits,this.haze)
  }
  put(kind,x,y,z,r,life,power,warm,salt,u=-8,v=1,w=0){
    const g=this.haze.geometry,i=g.instanceCount
    const {origin,tip,params}=g.attributes
    if(i>=origin.count||power<=.001)return
    if(reduced.matches&&(kind===flash||kind===streak))power*=.31
    origin.setXYZW(i,x,y,z,r)
    tip.setXYZW(i,u,v,w,kind)
    params.setXYZW(i,life,power,warm,salt)
    g.instanceCount++
  }
  shoot(view,shot,time){
    if(shot.tower.kind==='rifle')return
    const {from,target}=shot
    const t=min(1,max(0,(time-shot.time)/shot.flight))
    contact(land,normal,view,shot,view.position(target))
    const height=land.y
    const cannon=!!shot.splash
    const rise=arcHeight(shot,land)
    const batch=cannon?this.iron:this.darts
    flight(a,from,land,height,t,rise)
    flight(b,from,land,height,max(0,t-(cannon?.19:.36)),rise)
    direction.set(land.x-from.x,height-from.y+4*rise*(1-2*t),land.z-from.z).normalize()
    matrix.makeRotationFromQuaternion(rotation.setFromUnitVectors(axis,direction))
    matrix.setPosition(a)
    if(batch.count<batch.instanceMatrix.count)batch.setMatrixAt(batch.count++,matrix)
    this.put(streak,b.x,b.y,b.z,cannon?.093:.041,t,cannon?.57:.66,.81,0,a.x,a.y,a.z)
  }

  sparks(f,age){
    const blast=f.type==='blast',glance=f.arrow?.glance
    const scale=blast?min(1.34,f.range/1.49):glance?.46:.31
    const life=age/(blast?.213:.085)
    const pulse=max(.0,1-life)
    const r=scale*((blast?.34:.145)+(blast?.79:.292)*sqrt(life))
    this.put(flash,f.x,f.y+min(.19,age*1.63)*scale,f.z,r,life,pulse*(blast?1.42:.93),1,f.t)
    const n=blast?(this.cheap?16:37):glance?10:4
    for(let i=0;i<n;i++){
      const roll=.5+.5*cos(i*1.14+f.t*.75)
      const angle=i*2.39996+f.t+.65*roll
      const duration=blast?.18+.32*roll:.093+.103*roll
      if(age>=duration)continue
      const speed=(.93+.47*sin(i*8.6+f.t))*scale
      const dy=scale*(.91+.607*sin(i*34+roll))
      const x=cos(angle)*speed,z=sin(angle)*speed
      // Only the last few milliseconds leave a trace. Use the actual
      // trajectory at both ends, including on the way back down.
      const shutter=(i%5===0?.025:.007)+.006*sin(i+angle)
      const prev=max(0,age-shutter)
      const power=1.-age/duration,tail=1.-prev/duration
      const length=.072+1.21*(1.-power*power),k=.072+1.21*(1.-tail*tail)
      const size=scale*(.012+.012*roll)
      const hue=glance?.75+.24*roll:(.158+.38*roll)*power
      this.put(streak,f.x+x*k,f.y+dy*k-prev*prev*10,f.z+z*k,size,life,power*3.1,hue,i,
        f.x+x*length,f.y+dy*length-age*age*10,f.z+z*length)
    }
  }

  blast(view,f,age){
    const scale=f.range*.596
    const floor=f.y-.14,t=age/lifespan.blast
    const heat=max(0,1.-age*3.1)
    const drift=.573*age
    const wood=f.surface==='wood'
    const dust=this.snow?powder:f.surface==='stone'?smoke:soil
    const pressure=1-(1-min(1,age/.59))**3
    const opacity=(1-t)**1.37*min(1,t*17)
    const lift=sqrt(t)
    // The pressure front hugs the ground and only briefly marks the
    // extent of the hit. Break up the ring at the edges of a bridge.
    const n=this.cheap?7:13
    for(let i=0;i<n;i++){
      const angle=2.39996*i+f.t
      const roll=.5+.5*sin(f.t*21.49+i*1.83)
      const radius=scale*(.21+lift*.61+roll*.37)
      const distance=f.range*(.076+.784*pressure)*(.72+roll*.381)
      const x=f.x+cos(angle)*distance+drift*.51, z=f.z+sin(angle)*distance
      const y=floor+scale*(.12+roll*.069+t*.28)
      this.put(dust,x,y,z,radius,t,opacity*(wood?.294:this.rain?.31:.62),.71,f.t+i*.16,floor,.53,.41*heat)
    }
    // A compact darker column rolls up through the warm, low dust.
    for(let i=0;i<(this.cheap?6:11);i++){
      const angle=2.39996*i-f.t
      const roll=.5+.5*cos(i*1.57+f.t*2.)
      const spread=scale*(.082+lift*.91)*(.46+.82*roll)
      const radius=scale*(.173+lift*.69+roll*.21)
      const x=f.x+cos(angle)*spread+drift, z=f.z+sin(angle)*spread
      const y=floor+scale*(.16+(.48+roll*1.36)*lift+.42*t)
      this.put(smoke,x,y,z,radius,t,opacity*(.725-.125*roll),.038+.14*roll,f.t-i*.171,floor,.96,heat*heat*.719)
    }
    this.bits.scatter(view,f,age,this.cheap)
    if(age<.51)this.sparks(f,age)
  }

  muzzle(view,f,age){
    if(f.kind==='archer')return
    const trail=f.bullet&&bulletTrail(view,f,age)
    if(trail){
      const {tail,tip,opacity}=trail
      this.put(streak,tail.x,tail.y,tail.z,this.bulletWidth,age,opacity*2.7,.74,0,tip.x,tip.y,tip.z)
    }
    const cannon=f.kind==='cannon'
    const scale=cannon?1:f.weapon==='pistol'?.38:.56
    const pitch=f.pitch??f.shot?.pitch??0
    const incline=sin(pitch),flat=cos(pitch)
    const dx=sin(f.yaw)*flat,dz=cos(f.yaw)*flat
    const power=1.-age/(cannon?.18:.125)
    const pulse=max(0,power)
    const t=min(1,age/(cannon?.96:.63))
    const speed=1-(1-t)**4
    const n=cannon&&!this.cheap?10:6
    // Black powder exits in the direction of the bore. The first puffs
    // travel fast, then slow, widen and shear off in the valley wind.
    if(t<1)for(let i=0;i<n;i++){
      const a=i*2.39996+f.t
      const r=.5+.5*sin(i*1.84+f.t)
      const distance=scale*(.118+(.56+1.25*r)*speed)
      const curve=scale*(.043+.44*sqrt(t))*cos(a)
      const y=f.y+distance*incline+scale*(.26*sin(a)*sqrt(speed)+(.41+r*.45)*t)
      const radius=scale*(.118+.665*sqrt(t)+.188*r)
      const x=f.x+distance*dx+curve*dz+age*.284,z=f.z+distance*dz-curve*dx
      this.put(smoke,x,y,z,radius,t,(1-t)**1.58*min(1,age*21)*.72,.57+.4*r,f.t+i*.175,-8,1,pulse*.62)
    }
    if(power<=0)return
    if(f.kind==='rifle'){
      this.put(flash,f.x+.114*dx,f.y+.114*incline,f.z+.114*dz,.399,age,power*1.14,1,f.t)
      return
    }
    for(let i=0;i<3;i++){
      const d=(.072+i*.31)*scale*(1.34-power*.49)
      this.put(flash,f.x+d*dx,f.y+incline*d,f.z+d*dz,scale*(.585-i*.072),age,power*(.827-.179*i),1,f.t+.17*i)
    }
  }

  construction(f,age){
    const life=age/lifespan.dust
    const power=(1.-life)*(1.-life)*min(1,life*9)
    const fall=f.action==='upgrade'?min(f.y-.32,3.8*age*age):0
    for(let i=0;i<13;i++){
      const angle=i*2.39996+f.t
      const roll=.5+.5*sin(f.t*21.49+i*1.83)
      const spread=1.07*(.73+life*.86)
      const radius=1.07*(.26+life*.73+roll*.33)
      const x=f.x+cos(angle)*spread+.289*age, z=f.z+sin(angle)*spread
      const y=f.y+.364*life+(roll-.5)*.546-fall
      this.put(smoke,x,y,z,radius,life,power*.59,.39,f.t+i*.16)
    }
  }

  // Wet clods share the solid fragments of a cannon hit. A short arc ends
  // in a flattened spatter just behind the actual point of hoof contact.
  clods(f,age,wet,size,dx,dz,seed){
    const n=this.cheap?2:mud.length
    for(let i=0;i<n&&this.bits.count<this.bits.instanceMatrix.count;i++){
      const angle=i*2.4+seed*6
      const air=.32+.105*sin(angle)
      const t=min(age,air),settled=max(0,(age-air)/.19)
      if(settled>=1)continue
      const wake=t*size*(1.46+.57*cos(angle*3)),side=t*sin(angle+1.3)*1.24
      const h=8.7*t*(air-t)
      const r=(.049+.021*cos(angle))*size*sqrt(wet)*(1-settled)
      a.set(f.x-dx*wake+dz*side,f.y+h+r*(settled?.14:.35),f.z-dz*wake-dx*side)
      rotation.setFromEuler(spin.set(settled?0:12*t,angle,settled?0:9*t))
      b.set(r*1.35,r*(settled?.24:.82),r)
      this.bits.setMatrixAt(this.bits.count,matrix.compose(a,rotation,b))
      this.bits.setColorAt(this.bits.count++,mud[i])
    }
  }
  hoof(f,age,weather){
    const choice=weather?.at(f.t)??(this.rain?1:this.snow?2:0)
    const rain=choice===1,snow=choice===2
    if(f.surface!=='earth'&&!rain&&!snow)return
    const wet=f.surface==='earth'&&!snow?weather?.wetness(f.t)??Number(rain):0
    const t=age/(rain?.31:snow?.78:lifespan.hoof)
    const size=.47+.53*min(1,f.speed/2.1)
    const seed=.5+.5*sin(f.t*21.31+f.x*1.35)
    const dx=sin(f.yaw),dz=cos(f.yaw)
    if(wet>.06&&age<.62)this.clods(f,age,wet,size,dx,dz,seed)
    if(t>=1)return
    const pressure=size*sqrt(t)
    const wake=(.33+.52*seed)*pressure
    const curl=(seed-.5)*.51*pressure
    const x=f.x-dx*wake+dz*curl+.309*age,z=f.z-dz*wake-dx*curl
    const y=f.y+.048+pressure*(.23+.196*seed)
    const radius=size*(.098+(.493+.319*seed)*sqrt(t))
    const opacity=(1-t)**1.13*min(1,t*22)*size*(rain?1:(1-wet)**2)
    const type=rain||snow?powder:soil
    this.put(type,x,y,z,radius,t,opacity*(rain?.284:.74),.54,f.t,f.y,.66)
    if(this.cheap)return
    this.put(type,x+.23*dz*pressure,y-.052,z-.23*dx*pressure,radius*.73,t,
      opacity*(rain?.21:.51),.32,seed,f.y,.56)
    if(rain||snow){
      for(let i=0;i<4;i++){
        const a=i*2.39+seed
        const rise=(rain?2.36:1.75)+.83*cos(a)
        const height=age*(rise-age*11.4)
        if(height<=0)continue
        const u=f.x+age*(sin(a)-dx),w=f.z+age*(cos(a)-dz)
        this.put(streak,u,f.y+height-.045,w,.014,t,(1-t)*1.61,1.,seed,
          u+.021*sin(a),f.y+height,w+.021*cos(a))
      }
    }
  }

  arrow(view,f,age){
    const {air,glance,flat}=f.arrow
    spentArrow(a,direction,f,age,view.land)
    matrix.makeRotationFromQuaternion(rotation.setFromUnitVectors(axis,direction))
    matrix.setPosition(a)
    if(this.darts.count<this.darts.instanceMatrix.count)this.darts.setMatrixAt(this.darts.count++,matrix)
    if(glance&&age<.197)this.sparks(f,age)
    if(age>air&&age-air<.18){
      const t=(age-air)/.18
      this.put(this.snow?powder:flat?smoke:soil,a.x,a.y+.11+t*.108,a.z,.075+.139*t,t,(1-t)*.69,.67,f.t)
    }
  }

  update(view,time,scale=32){
    // Keep a narrow streak legible on the map and thin in a close replay.
    this.bulletWidth=T.MathUtils.clamp(2.1/scale,.016,.105)
    this.scorches.update(time)
    this.cheap=view.lowDetail||view.renderLevel===2||view.view?.renderLevel===2
    this.snow=view.options?.weather===2
    this.rain=view.options?.weather===1
    const g=this.haze.geometry
    this.darts.count=this.iron.count=this.bits.count=g.instanceCount=0
    for(const shot of view.b.shots)this.shoot(view,shot,time)
    let count=0
    for(const f of view.fx){
      const age=(time-f.t)*(f.action==='sell'?2:1)
      if(age>=(f.arrow?spentLife:lifespan[f.type]))continue
      view.fx[count++]=f
      if(age<0)continue
      switch(f.type){
        case 'blast':this.blast(view,f,age);break
        case 'fire':this.muzzle(view,f,age);break
        case 'dust':this.construction(f,age);break
        case 'hoof':this.hoof(f,age,(view.view??view).aftermath?.weather);break
        case 'impact':
          if(f.arrow)this.arrow(view,f,age)
          else this.sparks(f,age)
          break
      }
    }
    view.fx.length=count
    for(const batch of [this.darts,this.iron,this.bits]){
      batch.visible=batch.count>0
      if(!batch.visible)continue
      upload(batch.instanceMatrix,batch.count)
      if(batch.instanceColor)upload(batch.instanceColor,batch.count)
    }
    this.haze.visible=g.instanceCount>0
    if(this.haze.visible)for(const key of ['origin','tip','params'])upload(g.attributes[key],g.instanceCount)
  }
}

function upload(attr,n){
  attr.clearUpdateRanges()
  attr.addUpdateRange(0,attr.itemSize*n)
  attr.needsUpdate=true
}
