import {MathUtils} from 'three'
import {units} from '../campaign.js'
import {towerTop} from '../tower-models.js'
import {clearance,marchAngle} from '../stand/march.js'

// Look back towards the mountains. Orbit in a half circle so the player
// never sees the unmodelled side of the distant scenery behind the board.
const {sin,cos,min,max,atan2,abs,PI}=Math
const clamp=(x,lo,hi)=>min(hi,max(lo,x))
const radius=4.52

// The village, trees and completed towers already have known footprints.
// Keeping the sight line above those volumes also protects the near plane,
// without raycasting every triangle of a moving canopy.
function elevation(view,a,base){
  const {b,land}=view
  const {x,z}=b.hero
  const s=sin(a),c=cos(a)
  let lift=0
  function screen(u,v,r,top){
    const dx=u-x,dz=v-z
    const front=s*dx+c*dz
    if(front<=0||front>radius+r+.48||top<base)return
    const edge=abs(dx*c-dz*s)-r
    if(edge>.59)return
    const coverage=clamp(min(.59-edge,radius+r+.48-front)/.48,0,1)
    lift=max(lift,atan2(top-base+.38,max(.25,front-r))*coverage)
  }
  for(const p of b.pads)if(p.tower)screen(p.x,p.z,1.22,towerTop(p.tower))
  const [vx,vz]=b.map.village
  screen(vx,vz,2.95,6.35)
  for(const tree of land.woodland)screen(tree.x,tree.z,tree.h*.19,tree.y+tree.h)
  for(let i=1;i<=5;i++){
    const d=i*radius/5
    lift=max(lift,atan2(land.heroY(x+s*d,z+c*d)+.55-base,d))
  }
  return min(1.34,lift)
}

export class Portrait {
  constructor(view){
    this.view=view
  }
  reset(){
    const v=this.view,h=this.subject??v.b.hero
    const soldier=!!this.subject
    const base=soldier?v.land.groundY(h.x,h.z):v.land.heroY(h.x,h.z)
    this.mounted=soldier&&units[h.kind].horse
    this.height=soldier?(this.mounted?1.13:.64):1
    this.sweep=(soldier||v.b.index===2)&&v.land.scene?clearance(v,this.subject,base+this.height,radius):null
    if(soldier&&this.sweep){
      this.yaw=marchAngle(h.yaw,this.mounted,this.sweep)
    }else{
      const side=Math.sign(v.b.map.village[0])
      let best=Infinity
      for(const [i,yaw] of [-28,15,-44,37,0,-59,58,74,-74].entries()){
        const a=yaw*side*PI/180
        const cost=(this.sweep?this.sweep(a):elevation(v,a,base+1))+i*.034
        if(cost<best){
          best=cost
          this.yaw=a
        }
      }
    }
    this.direction=this.yaw<=0?1:-1
    this.pitch=soldier?.103:.075
    this.zoom=1
  }
  pan(dx,dy){
    const sensitivity=2.53/(this.view.w*this.zoom)
    this.yaw=clamp(this.yaw-dx*sensitivity,-1.34,1.34)
    this.pitch=clamp(this.pitch+dy*1.72/(this.view.h*this.zoom),this.subject?-.155:-.069,.94)
  }
  zoomBy(factor){
    this.zoom=clamp(this.zoom*factor,.81,2.68)
  }
  compose(camera){
    const v=this.view,subject=this.subject,aspect=v.w/v.h
    const {x,z}=subject?v.position(subject):v.b.hero
    const base=(subject?v.land.groundY(x,z):v.land.heroY(x,z))+this.height
    const s=sin(this.yaw),c=cos(this.yaw),close=clamp((this.zoom-1)/1.47,0,1)
    const pitch=max(this.pitch,this.sweep?this.sweep(this.yaw):elevation(v,this.yaw,base))
    const offset=(subject?.31:.85)*this.direction*clamp((aspect-.6)/.98,0,1)/this.zoom
    const reach=radius
    const dist=reach*cos(pitch)
    const fov=this.mounted?39+22*clamp((.98-aspect)*1.9,0,1)
      :(subject?27:38)+9*clamp((.9-aspect)*2,0,1)
    camera.position.set(x+s*dist,base+reach*sin(pitch),z+c*dist)
    camera.lookAt(x+c*offset,base+.01+(this.mounted?.46:.32)*close,z-s*offset)
    camera.aspect=aspect
    camera.fov=fov/this.zoom
    camera.updateProjectionMatrix()
    v.scene.fog.near=7
    v.scene.fog.far=72
    return reach
  }
}

// The closest obstruction can be the gun's own pennant. Test the line
// of sight to the first metre of travel against the moving cloth.
function behindFlag(hit,angle,pitch){
  const {flag,from,x,z}=hit
  const s=sin(angle),c=cos(angle)
  // The archer's head is a half-metre behind the tip of the arrow.
  // Leave room to see him draw, even when the wind lifts the cloth.
  const bow=hit.kind==='archer'
  const grip=-.64/max(.64,Math.hypot(x-from.x,z-from.z))
  for(const u of bow?[grip,.68*grip,.34*grip,0]:[0,.11,.21]){
    const px=from.x+(x-from.x)*u,pz=from.z+(z-from.z)*u
    const lift=u<0?(u===grip?.21:.06):(hit.y-from.y)*u+4*hit.rise*u*(1-u)
    const margin=bow&&u!==grip?.149:.21
    for(let i=0;i<=4;i++){
      const dx=flag.x-i*.27-px,dz=flag.z+(i?.073:0)-pz
      const d=dx*s+dz*c,side=abs(dx*c-dz*s)
      if(d<.02||side>margin+.12)continue
      const h=from.y+lift+d*Math.tan(pitch)-flag.y
      if(h<.17&&(h> -flag.drop||!i&&side<margin))return true
    }
  }
  return false
}

const clearAt=(check,yaw)=>max(check(yaw),check(yaw-.09),check(yaw+.09))

// Separation of two points projected onto the camera's image plane.
function projectedGap(p,q,a,pitch){
  const dx=p.x-q.x,dz=p.z-q.z
  const depth=dx*sin(a)+dz*cos(a)
  return Math.hypot(dx*cos(a)-dz*sin(a),(p.y-q.y)*cos(pitch)-depth*sin(pitch))
}

// A volley needs its own view. At the speed of a rifle shot there is no
// room for a tracking move. Frame the two barrels together, including on
// a narrow screen, and keep the shooter's framing independent of the hit.
function firingPosition(view,stage,scene){
  const hit=scene.subject,gun=new Portrait(view)
  const shots=scene.effects.filter(f=>f.type==='fire'&&f.site===hit.site&&f.t===hit.launch)
  const first=hit.from,last=shots.at(-1)??first
  const rifle=hit.kind==='rifle'
  const origin=rifle?view.b.pads[hit.site]:first
  const heading=atan2(hit.x-origin.x,hit.z-origin.z)
  const left=shots[0]?.shoulder,right=last.shoulder
  const pair=shots.length===2
  const gripA=pair&&left.clone().lerp(first,.5),gripB=pair&&right.clone().lerp(last,.5)
  // Leave the first metre of both bullet trails in the vertical frame.
  const back=rifle?.08:hit.type==='blast'?.61:.42
  gun.x=(first.x+last.x)*.5-back*sin(heading)
  gun.z=(first.z+last.z)*.5-back*cos(heading)
  gun.y=(first.y+last.y)*.5+(rifle?.19:hit.arrow?.067:-.09)
  gun.span=(rifle?.82:.56)+Math.hypot(first.x-last.x,first.z-last.z)*.5
  gun.sweep=clearance(stage,gun,gun.y,radius+.52)
  let best=Infinity
  for(let i=-16;i<=16;i++){
    const a=i*.081,front=cos(a-heading)
    // On the corners of a square balcony the men stand one behind the
    // other from some angles. Keep enough space between their shoulders.
    const gap=pair?abs((left.x-right.x)*cos(a)-(left.z-right.z)*sin(a)):1
    const lift=max(0,.43-gap)*1.61
    const low=max(.22+lift,pair?.22+.89*(.67-front):.22,clearAt(gun.sweep,a))
    for(let j=0;j<=(pair?4:0);j++){
      const pitch=min(1.34,low+.165*j)
      let score=pitch+.65*lift+.87*abs(front-(pair?.68:.37))+.041*abs(a)
      if(hit.flag&&behindFlag(hit,a,pitch))score+=1
      if(pair){
        // Keep the flashes separate in the image plane, clear of the
        // other gunner's shoulder, even on a steep shot down to the road.
        const hands=min(projectedGap(first,gripB,a,pitch),projectedGap(last,gripA,a,pitch))
        const flash=projectedGap(first,last,a,pitch)
        score+=5*max(0,.37-flash,.24-hands)
      }
      if(score<best){
        best=score
        gun.opening=pitch
        gun.angle=a
      }
    }
  }
  return gun
}

// Choose a low three-quarter view across the incoming fire. Compute the
// clearance once, with the column where it was at the moment of impact.
export class ActionLens extends Portrait {
  constructor(view,replay,still){
    super(view)
    this.replay=replay
    this.still=still
    const {subject,frames}=replay.scene
    this.subject=subject
    this.mounted=units[(subject.person??subject.target).kind].horse
    this.height=this.mounted?1.06:subject.type==='blast'?.824:.674
    const {x,z,t}=subject
    const base=view.land.groundY(x,z)+this.height
    const frame=frames.find(f=>f.time>=t)??frames.at(-1)
    const b={pads:view.b.pads,enemies:[]}
    const stage={b,land:view.land,position:p=>p}
    // Place each obstruction where it was at this instant. Otherwise a
    // following horse blocks the leader's own path a second in the past.
    const arrange=f=>{
      b.enemies.length=0
      const {buffer:a}=f
      for(const [rig,i] of f.rigs){
        const p=rig.person
        if(!p){
          if(rig.ally&&!subject.shooter)
            b.hero={x:a[i],z:a[i+2]}
        }else if(p!==subject.person&&p!==subject.target){
          b.enemies.push({x:a[i],z:a[i+2],kind:p.kind})
        }
      }
    }
    arrange(frame)
    const sweeps=[clearance(stage,subject,base,radius+.42)]
    const shooter=subject.shooter
    if(shooter){
      const mid={x:(shooter.x+x)/2,z:(shooter.z+z)/2}
      sweeps.push(clearance(stage,mid,base,radius+.42))
    }
    if(subject.person){
      // A charge can cover the width of a bridge. Allow for the entire
      // run, keeping one steady camera angle as it passes the railings.
      let X=x,Z=z
      const rig=[...frame.rigs.keys()].find(q=>q.person===subject.person)
      for(let j=frames.length-2;j>=0;j--){
        const f=frames[j]
        if(f.time>t)continue
        if(f.time<replay.scene.start)break
        const i=f.rigs.get(rig)
        const x=f.buffer[i],z=f.buffer[i+2]
        if(Math.hypot(x-X,z-Z)<.68&&f.time>replay.scene.start)continue
        X=x
        Z=z
        arrange(f)
        sweeps.push(clearance(stage,{x,z},f.buffer[i+1]+this.height,radius+.42))
      }
    }
    this.sweep=a=>{
      let angle=-.155
      for(const check of sweeps)angle=max(angle,check(a))
      return angle
    }
    this.offsetX=this.offsetZ=0
    this.launch=this.middle=null
    if(!still&&subject.from&&subject.kind!=='rifle'){
      const m=subject.from
      // The muzzle is on the parapet itself. Keep every other obstacle
      // in the sweep from the gun, including the rest of the battery.
      b.pads=b.pads.filter(p=>p.id!==subject.site)
      this.launch=clearance(stage,m,m.y,radius+.52)
      this.middle=clearance(stage,{x:(m.x+x)/2,z:(m.z+z)/2},(m.y+base)/2+subject.rise*.72,radius+.47)
    }else if(subject.target&&!subject.shooter){
      if(replay.muzzle!==undefined){
        b.pads=b.pads.filter(p=>p.id!==subject.site)
        this.gun=firingPosition(view,stage,replay.scene)
      }
      // A fixed camera needs room for both the approach and the impact.
      const first=frames.find(f=>f.time>=replay.scene.start)
      for(const [rig,i] of first.rigs)if(rig.person===subject.target){
        this.offsetX=(first.buffer[i]-x)*.47
        this.offsetZ=(first.buffer[i+2]-z)*.47
      }
    }
    this.reset()
  }
  get showingGun(){
    // Choosing the shot keeps the crew in view through the reload.
    // Automatic playback cuts to the impact unless motion is reduced.
    return this.gun&&(this.holdGun||!this.still&&this.replay.clock<this.subject.t)
  }
  pan(dx,dy){
    if(!this.showingGun)return super.pan(dx,dy)
    this.gun.zoom=this.zoom
    this.gun.pan(dx,dy)
  }
  // A mast may obscure the drawn bow even at the best angle for the
  // impact. In that case start over the shoulder and arc out on release.
  opening(yaw,firing,swing=0){
    const from=clamp(yaw+swing,-1.34,1.34)
    const rear=max(0,cos(from-firing))
    const lift=this.subject.arrow?.229+.117*rear:.244+.42*rear
    return max(clearAt(this.launch,from),clearAt(this.middle,(from+yaw)*.5),lift)
  }
  reset(){
    const hit=this.subject
    const from=hit.shooter??hit.from
    const heading=hit.yaw??hit.person?.yaw??0
    const firing=from?atan2(from.x-hit.x,from.z-hit.z):heading
    let best=Infinity
    for(let i=-16;i<=16;i++){
      const a=i*.078
      const approach=abs(cos(a-heading)-(this.mounted?.48:.69))
      const narrow=clamp((1.29-this.view.w/this.view.h)*1.13,0,.91)
      const shot=hit.shooter?abs(abs(cos(a-firing))-narrow):abs(cos(a-firing)-(hit.arrow?.glance?.69:0))
      const pitch=max(.13,clearAt(this.sweep,a))
      let cost=pitch+max(0,pitch-1.09)*3+.24*approach+(hit.shooter?.94:from?.34:0)*shot+.041*abs(a)
      if(this.launch){
        const rear=max(0,cos(a-firing))
        const high=this.opening(a,firing)
        cost+=high*.59+rear*.56+abs(high-pitch)*.29
        if(hit.flag&&!hit.arrow&&behindFlag(hit,a-.05,max(high,pitch)))cost+=.93
      }
      if(cost<best){
        this.yaw=a
        best=cost
      }
    }
    this.pitch=this.mounted?.148:.167
    this.zoom=1
    this.swing=0
    if(this.gun){
      this.gun.yaw=this.gun.angle
      this.gun.pitch=this.gun.opening
    }
    if(this.launch&&hit.arrow&&hit.flag){
      best=Infinity
      for(let i=-8;i<=8;i++){
        const swing=i*.078,a=this.yaw+swing
        if(abs(a)>1.25)continue
        const high=this.opening(this.yaw,firing,swing)
        const blocked=behindFlag(hit,a-.044,max(high,clearAt(this.sweep,this.yaw)))
        const cost=high+.51*abs(swing)+.18*abs(cos(a-firing))+(blocked?.93:0)
        if(cost<best){
          this.swing=swing
          best=cost
        }
      }
    }
  }
  compose(camera){
    const {replay:r,subject:hit,view:v}=this
    const aspect=v.w/v.h
    const t=r.time/r.duration
    const arc=this.still?0:(t-.5)*.23
    let a=clamp(this.yaw+arc,-1.34,1.34)
    const {x,z}=hit.person?r.position(hit.person):hit
    const y=v.land.groundY(x,z)+this.height
    const pull=this.still?0:1-t*t*(3-2*t)
    const reach=radius+.41*pull
    let px=x,py=y,pz=z,pitch=max(this.pitch,clearAt(this.sweep,this.yaw)),wide=0
    if(this.launch){
      // Follow the muzzle, the apex, then the contact point in one move.
      // Ease into the dive before the shot and come to rest on its smoke.
      const cannon=hit.type==='blast'
      const flight=hit.t-hit.launch
      const u=MathUtils.smoothstep((hit.t-r.clock)/flight,-.19,1.19)
      const dx=hit.from.x-x,dz=hit.from.z-z
      const lead=cannon?u:u+.48*u*u/max(.48,Math.hypot(dx,dz))
      px+=dx*lead
      pz+=dz*lead
      py+=(hit.from.y-y)*u+(4*hit.rise-(cannon?1.87:.25))*u*(1-u)
      const high=this.opening(this.yaw,atan2(dx,dz),this.swing)
      a=clamp(a+this.swing*MathUtils.smoothstep((hit.t-r.clock)/flight,-.046,1),-1.34,1.34)
      pitch=MathUtils.lerp(pitch,max(high,pitch),MathUtils.smoothstep(u,-.28,1))
      wide=7*u+min(18,max(0,hit.rise-1)*7)*Math.sin(PI*u)
    }
    let fit=0
    const gun=this.showingGun?this.gun:null
    if(gun){
      px=gun.x
      py=gun.y
      pz=gun.z
      const drift=this.still?0:.16*(r.time-r.muzzle)/r.duration
      a=clamp(gun.yaw+drift,-1.34,1.34)
      pitch=max(gun.pitch,clearAt(gun.sweep,a))
      wide=6
      fit=min(85,360/PI*atan2(gun.span,(reach-.85)*aspect))
    }
    if(hit.shooter){
      // A close exchange reads best as a two-shot. On a tall screen,
      // favour the line over the shoulder and allow room for both bodies.
      const dx=hit.shooter.x-x,dz=hit.shooter.z-z
      px+=dx*.5
      pz+=dz*.5
      py=(py+v.land.heroY(hit.shooter.x,hit.shooter.z)+.94)*.5
      const near=reach-.5*abs(dx*sin(a)+dz*cos(a))
      const half=.5*abs(dx*cos(a)-dz*sin(a))+.59
      fit=min(82,360/PI*atan2(half,near*aspect))
    }
    camera.position.set(px+sin(a)*cos(pitch)*reach,py+sin(pitch)*reach,pz+cos(a)*cos(pitch)*reach)
    if(gun)camera.lookAt(px,py,pz)
    else{
      camera.lookAt(px+this.offsetX/this.zoom,py+.084*pull,pz+this.offsetZ/this.zoom)
      wide+=Math.hypot(this.offsetX,this.offsetZ)*13
    }
    camera.aspect=aspect
    camera.near=.12
    const fov=hit.type==='blast'?41:this.mounted?38:29
    camera.fov=max(fit,fov+wide+21*clamp((1.-aspect)*1.78,0,1))/this.zoom
    const age=r.clock-hit.t
    if(!this.still&&hit.type==='blast'&&age>0&&age<.34){
      // One short impulse in the tracking lens. Absolute time makes
      // pausing or seeking land on the exact same horizon.
      const pulse=sin(age*42)*(1-age/.34)**4
      camera.rotateX(.013*pulse)
      camera.rotateZ(.005*pulse*sin(a))
    }
    camera.updateProjectionMatrix()
    v.scene.fog.near=7
    v.scene.fog.far=79
    return reach
  }
}
