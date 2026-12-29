import { arrowLength } from './arrow.js'
import { bulletTrail } from './argun/ballistics.js'

const {min,max,sin,cos,PI,hypot,sqrt}=Math
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')

// Bake the lit upper edges and cooler underside once. One draw per puff,
// including on a phone, without blurring the full overlay for every flash.
function cloud(shade,light,fire=false) {
  const image=document.createElement('canvas')
  image.width=image.height=96
  const c=image.getContext('2d')
  function dab(x,y,r,color) {
    const tint=c.createRadialGradient(x,y,0,x,y,r)
    tint.addColorStop(0,color)
    tint.addColorStop(.56,color+'bb')
    tint.addColorStop(1,color+'00')
    c.fillStyle=tint
    c.fillRect(x-r,y-r,2*r,2*r)
  }
  dab(49,51,45,shade)
  dab(32,59,31,shade)
  dab(68,48,27,shade)
  dab(34,39,31,light)
  dab(57,30,27,light)
  dab(72,49,21,light)
  if(fire){
    dab(42,48,29,'#ffe477')
    dab(40,49,19,'#fffddf')
  }
  return image
}

let smoke,soil,soot,flame
function puff(c,brush,[x,y],r,opacity,aspect=1) {
  if(opacity<.008)return
  c.globalAlpha=opacity
  c.drawImage(brush,x-r,y-r*aspect,2*r,2*r*aspect)
}

function streak(c,[x,y],[u,v],width,color,opacity) {
  const dx=u-x,dy=v-y,k=width/max(1,hypot(dx,dy))
  c.globalAlpha=opacity
  c.fillStyle=color
  c.beginPath()
  c.moveTo(x,y)
  c.lineTo(u+dy*k,v-dx*k)
  c.lineTo(u-dy*k,v+dx*k)
  c.fill()
}

function arrow(c,[x,y],[a,b],unit) {
  const length=max(10,hypot(x-a,y-b)),r=max(1.8,.054*unit)
  c.save()
  c.translate(x,y)
  c.rotate(Math.atan2(y-b,x-a))
  c.fillStyle='#45281b'
  c.fillRect(-length,-.68*r,length-r,1.36*r)
  c.fillStyle='#e7ae65'
  c.fillRect(-length,-.36*r,length-r,.52*r)
  // Match the ivory and red feathers of the shaft on the bowstring.
  streak(c,[-length*.69,0],[-length,-.6*r],.83*r,'#ffecc4',1)
  streak(c,[-length*.69,0],[-length,.6*r],.83*r,'#d04725',1)
  streak(c,[0,0],[-length*.19,0],r,'#38414b',1)
  streak(c,[0,0],[-length*.17,-.46*r],.44*r,'#d2dee1',1)
  c.restore()
}

function projectile(view,shot) {
  const {ctx:c}=view,{from,target,splash}=shot
  const t=min(1,max(0,(view.time-shot.time)/shot.flight))
  const at=view.position(target)
  const end=splash?view.land.groundY(at.x,at.z)+.14:view.targetY(target,at)
  const dx=at.x-from.x,dy=end-from.y,dz=at.z-from.z
  const rise=splash?1:.45
  const x=from.x+dx*t,y=from.y+dy*t+rise*sin(PI*t),z=from.z+dz*t
  const tip=view.screen(x,y,z),unit=view.unit(x,y,z)
  // Project the tangent, not a fraction of the range. On impact the shaft
  // has exactly the slope used by Aftermath for the arrow in the road.
  const slope=dy+PI*rise*cos(PI*t)
  const k=(splash?.46:arrowLength)/max(.01,hypot(dx,slope,dz))
  const tail=view.screen(x-dx*k,y-slope*k,z-dz*k)
  if(!splash)return arrow(c,tip,tail,unit)
  const [u,v]=tip,r=max(3.2,.135*unit)
  streak(c,tail,tip,r*.76,'#41352d',.35)
  c.globalAlpha=1
  const iron=c.createRadialGradient(u-.36*r,v-.48*r,0,u,v,r)
  iron.addColorStop(0,'#e1d4ae')
  iron.addColorStop(.28,'#665d54')
  iron.addColorStop(.83,'#1b191e')
  iron.addColorStop(1,'#624f40')
  c.fillStyle=iron
  c.beginPath()
  c.arc(u,v,r,0,PI*2)
  c.fill()
}

function muzzle(view,f,age,life,unit) {
  const c=view.ctx,cannon=f.kind==='cannon'
  const scale=cannon?1:f.weapon==='pistol'?.44:.57
  const pitch=f.pitch??f.shot?.pitch??0
  const dx=sin(f.yaw)*cos(pitch),dy=sin(pitch),dz=cos(f.yaw)*cos(pitch)
  const speed=1-(1-life)**4
  const count=view.lowDetail?3:cannon?7:4
  for(let i=0;i<count;i++){
    const roll=.5+.5*sin(f.t+i*1.83),a=i*2.4+f.t
    const d=scale*(.16+(.48+1.45*roll)*speed)
    const side=scale*cos(a)*(.085+.41*sqrt(life))
    const y=f.y+dy*d+scale*(sin(a)*.21*speed+(.5+.44*roll)*life)
    const p=view.screen(f.x+dx*d+dz*side+.31*age,y,f.z+dz*d-dx*side)
    puff(c,smoke,p,unit*scale*(.16+.2*roll+.77*sqrt(life)),.62*min(1,age*14)*(1-life)**1.5)
  }
  const pulse=1-age/(cannon?.155:.103)
  if(pulse>0){
    const power=(1-(1-pulse)**2)*(reduced?.matches?.3:1)
    const [x,y]=view.screen(f.x,f.y,f.z)
    const [u,v]=view.screen(f.x+dx,f.y+dy,f.z+dz)
    const reach=max(6,hypot(u-x,v-y)*scale)*(.92-.3*pulse)
    const size=max(3,unit*scale*.29)
    c.save()
    c.translate(x,y)
    c.rotate(Math.atan2(v-y,u-x))
    puff(c,flame,[.82*reach,-.2*size],.42*reach,power*.71,.39)
    puff(c,flame,[.56*reach,.22*size],.48*reach,power*.86,.52)
    puff(c,flame,[.24*reach,0],size,power)
    c.restore()
  }
  const trail=f.bullet&&bulletTrail(view,f,age)
  if(trail){
    const {tail,tip,opacity}=trail
    const a=view.screen(tail.x,tail.y,tail.z),b=view.screen(tip.x,tip.y,tip.z)
    const power=opacity*(reduced?.matches?.35:1)
    streak(c,a,b,max(1.6,.064*unit),'#ffb747',.55*power)
    streak(c,a,b,max(.87,.026*unit),'#fff8d7',power)
  }
}

// A low skirt of dust follows the ground. Masonry rises in courses when
// building, spills from the parapet on upgrade and falls in on demolition.
function dust(view,f,life,unit) {
  const upgrade=f.action==='upgrade',sell=f.action==='sell',blast=f.type==='blast'
  const count=view.lowDetail?5:10
  for(let i=0;i<count;i++){
    const a=i*2.4+f.t,roll=.5+.5*cos(i*1.84+f.x)
    const delay=f.action==='build'?roll*.42:0
    const t=(life-delay)/(1-delay)
    if(t<=0)continue
    const d=blast?f.range*(.75+.25*roll)*(1-(1-t)**4)
      :sell?.35+(.64+.76*roll)*sqrt(t):.81+(upgrade?.52:.83)*sqrt(t)
    const y=blast?f.y+.14*t:upgrade?max(.32,f.y-2.6*t*t):.3+(sell?.72*(1-t):.36*t)
    const p=view.screen(f.x+d*cos(a),y,f.z+d*sin(a))
    const size=(.32+.25*roll+.51*t)*(sell?1.32:upgrade?.72:1)
    puff(view.ctx,soil,p,unit*size,min(1,t*13)*(1-t)**1.5*(sell?.89:.68),blast?.61:.82)
    if(sell){
      const r=unit*(.028+.058*roll)
      const [x,y]=view.screen(f.x+cos(a)*(1.26-.6*t),max(.31,.52+1.37*roll-3.1*t*t),f.z+sin(a)*(1.26-.6*t))
      const c=view.ctx
      c.save()
      c.translate(x,y)
      c.rotate(a+t*4)
      c.globalAlpha=min(1,(1-t)*2)
      c.fillStyle='#775238'
      c.fillRect(-r,-.56*r,2*r,1.12*r)
      c.fillStyle='#d5ad76'
      c.fillRect(-r,-.56*r,2*r,.42*r)
      c.restore()
    }
  }
}

function impact(view,f,age,life,unit) {
  const c=view.ctx,blast=f.type==='blast',bow=f.kind==='archer'
  const p=view.screen(f.x,f.y,f.z)
  const scale=blast?f.range/1.65:bow?.19:.27
  if(blast){
    if(life<.63)dust(view,f,life/.63,unit)
    for(let i=0;i<(view.lowDetail?4:8);i++){
      const a=i*2.4+f.t,roll=.5+.5*cos(i*1.61+f.t)
      const d=(.25+.64*roll)*sqrt(life)*scale
      const pos=view.screen(f.x+cos(a)*d+.32*age,f.y+(.6+roll)*sqrt(life)*scale,f.z+sin(a)*d)
      puff(c,soot,pos,unit*scale*(.26+.78*sqrt(life)),.45*min(1,age*9)*(1-life)**1.5)
    }
  }
  const heat=1-age/(blast?.21:.092)
  if(heat>0&&!bow){
    const power=heat*(reduced?.matches?.3:1)
    const r=unit*scale*(blast?1.26-.71*heat:.85)
    if(blast){
      puff(c,flame,[p[0]-.43*r,p[1]-.31*r],.65*r,power*.81)
      puff(c,flame,[p[0]+.43*r,p[1]-.24*r],.57*r,power*.68)
    }
    puff(c,flame,p,r,power)
  }
  if(age>(blast?.46:.19))return
  const count=blast?(view.lowDetail?6:13):bow?2:4
  for(let i=0;i<count;i++){
    const roll=.5+.5*sin(i*1.69+f.t*7),a=i*2.4+f.t
    const t=(age-(blast?.045*roll:0))/((blast?.22:.1)*(1+.7*roll))
    if(t<=0||t>=1)continue
    const point=u=>{
      const d=scale*(.91+.91*roll)*u
      return view.screen(f.x+cos(a)*d,f.y+scale*4*(1.22-roll*.84)*u*(1-u),f.z+sin(a)*d)
    }
    streak(c,point(max(0,t-.082)),point(t),max(.82,unit*scale*.031),bow?'#e4bf87':i%3?'#ffd67d':'#603825',1-t*t)
  }
}

function lifetime(f) {
  if(f.type==='fire')return f.kind==='archer'?0:f.kind==='cannon'?.93:.61
  if(f.type==='dust')return f.action==='sell'?.47:.84
  if(f.type==='impact')return .19
  if(f.type==='text'||f.type==='blast')return 1
  return 0
}

export function classicEffects(view) {
  if(!view.land.chimneys.length&&!view.fx.length&&!view.b.shots.length)return
  const {ctx:c,time}=view
  smoke??=cloud('#998b7e','#fff9ec')
  soil??=cloud('#9e6d44','#ffe1a3')
  soot??=cloud('#302622','#aa8a6e')
  flame??=cloud('#ff4a0f','#ff9f20',true)
  c.save()
  for(const p of view.land.chimneys){
    const count=view.lowDetail?4:7
    const unit=view.unit(p.x,p.y,p.z)
    for(let i=0;i<count;i++){
      const a=(time*.42+i/count+Math.abs(p.x))%1
      const at=view.screen(p.x+.92*a*a+.16*a*sin(a*8-time),p.y+2.01*a,p.z)
      puff(c,smoke,at,unit*(.14+.43*a),.45*(1-a)*min(1,a*16))
    }
  }
  let live=0
  for(const f of view.fx){
    const age=time-f.t
    const duration=lifetime(f)
    if(!duration||age>=duration)continue
    view.fx[live++]=f
    if(age<0||f.type==='text')continue
    const unit=view.unit(f.x,f.y,f.z),life=age/duration
    if(f.type==='fire')muzzle(view,f,age,life,unit)
    else if(f.type==='dust')dust(view,f,life,unit)
    else if(f.type==='blast')impact(view,{...f,y:view.land.groundY(f.x,f.z)+.14},age,life,unit)
    else impact(view,f,age,life,unit)
  }
  view.fx.length=live
  c.globalAlpha=1
  for(const shot of view.b.shots)if(shot.tower.kind!=='rifle')projectile(view,shot)
  c.restore()
}
