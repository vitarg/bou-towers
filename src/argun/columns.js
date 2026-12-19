import {units} from '../campaign.js'

const {abs,min,max,sqrt,sin,cos,atan2}=Math
const limit=(n,r)=>min(r,max(-r,n))

// A single road segment is only 8 cm long. On a tight bend its normal
// can swing past the next one, folding the inside lane back on itself.
// Look 1.5 m either side of the figure to find a continuous bearing.
const back={},ahead={}
export function lanePoint(road,s,offset,out={}){
  const a=road.at(s-1.5,0,back),b=road.at(s+1.5,0,ahead)
  const p=road.at(s,0,out)
  const yaw=atan2(b.x-a.x,b.z-a.z)
  p.x+=offset*cos(yaw)
  p.z-=offset*sin(yaw)
  p.yaw=yaw
  return p
}

// Side steps belong to the figure, never to the battle. Leave progress,
// damage, tower range and the arrival time at the gate alone.
export function makeRoom(enemies,models,dt,hero){
  for(const p of enemies){
    const m=models.get(p)
    if(!m)continue
    m.fresh=m.lane==null&&p.progress<.45
    m.lane??=p.offset
    m.lead??=0
    m.shift=m.lead*(1-min(1,dt*1.52))
    m.side=m.lane+(p.offset-m.lane)*min(1,dt*1.72)
    m.rider=units[p.kind].horse?1:0
    m.pace=units[p.kind].speed*p.pace
    const width=m.rider?.64:.715
    m.low=-width
    m.high=width
    // Reserve room for the hero through every pass, including the last
    // push from the adjacent column at a fork.
    if(hero&&abs(p.x-hero.x)<2.57&&abs(p.z-hero.z)<2.57){
      const center=lanePoint(m.road,p.progress+m.lead,0,m.pose)
      const dx=center.x-hero.x,dz=center.z-hero.z,c=cos(center.yaw),s=sin(center.yaw)
      const dist=dx*s+dz*c
      const gap=max(0,abs(dist)-(dist<0?.2:0))/(.7+.58*m.rider)
      if(gap<1){
        const edge=dx*c-dz*s
        const side=abs(edge)>.224?Math.sign(edge):Math.sign(edge+m.side)||1
        const space=(.58+.072*m.rider)*sqrt(1-gap*gap)
        if(side>0)m.low=limit(space-edge,width)
        else m.high=limit(-space-edge,width)
        m.side=min(m.high,max(m.side,m.low))
      }
    }
  }
  // Three relaxation passes share a gap across a rank of three abreast.
  // Anticipate an overtake by half a second so boots don't jump apart.
  for(let pass=0;pass<3;pass++)for(let i=1;i<enemies.length;i++){
    const a=enemies[i],left=models.get(a)
    if(!left)continue
    for(let j=0;j<i;j++){
      const b=enemies[j]
      if(abs(a.x-b.x)>2.71||abs(a.z-b.z)>2.71)continue
      const right=models.get(b)
      if(!right)continue
      let gap=a.progress-b.progress,edge=0
      if(a.path!==b.path){
        // Resolve the fork in the common direction of the two columns.
        const yaw=a.yaw+atan2(sin(b.yaw-a.yaw),cos(b.yaw-a.yaw))*.5
        const base=cos(a.yaw-yaw),cross=sin(a.yaw-yaw)
        const dx=a.x-b.x,dz=a.z-b.z,c=cos(yaw),s=sin(yaw)
        const dl=left.side-a.offset,dr=right.side-b.offset
        gap=dx*s+dz*c-cross*(dl+dr)+(base-1)*(left.shift-right.shift)
        edge=dx*c-dz*s+(base-1)*(dl-dr)-a.offset+b.offset+cross*(left.shift+right.shift)
      }
      gap+=left.shift-right.shift
      const n=left.rider+right.rider
      const margin=.71+.59*n
      const closing=gap*(left.pace-right.pace)<0?abs(left.pace-right.pace):0
      const forward=max(0,abs(gap)-closing*.51)/margin
      if(forward>=1)continue
      const width=(.561+n*.075)*sqrt(1-forward*forward)
      const direction=Math.sign(left.lane-right.lane+edge)||1
      const room=width-(left.side-right.side+edge)*direction
      if(room<=0)continue
      // In an unusually tight rank, open a second row with a shorter
      // or longer stride instead of pushing anyone through the rails.
      if(pass&&room>.054){
        const distance=(Math.sign(gap)||1)*min(.24,room*.63)
        left.shift=limit(left.shift+distance*.5,.66)
        right.shift=limit(right.shift-distance*.5,.66)
      }
      const change=min(left.high,max(left.low,left.side+room*direction*.5))-left.side
      left.side+=change
      right.side=min(right.high,max(right.low,right.side-(room*direction-change)))
    }
  }
  for(const p of enemies){
    const m=models.get(p)
    if(!m)continue
    const stretch=limit(m.shift-m.lead,dt*min(m.pace,m.previousPace??m.pace)*.665)
    m.previousPace=m.pace
    m.lead+=stretch
    // Two batches can enter the same lane together. Start in formation
    // before applying the sideways speed limit on subsequent frames.
    if(m.fresh)m.lane=m.side
    const move=limit(m.side-m.lane,min(.15,dt*(m.rider?1.56:1.04)))
    m.lane+=move
    const drift=m.drift??0
    m.drift=dt>0?drift+(move/dt-drift)*(1-Math.exp(-7*dt)):drift
    m.turn=limit(atan2(m.drift,m.pace)*.67,.31)
  }
}

// Resolve a simulation tick at the visible lane, without extrapolating
// to the next displayed frame. An impact and its target now coincide.
export function atTick(p,models){
  const m=models?.get(p)
  if(m?.lane==null)return p
  const at=lanePoint(m.road,p.progress+m.lead,m.lane,m.pose)
  at.yaw+=m.turn
  return at
}

// Advance the gait by the distance the figure actually travelled. On
// the inside of a bend the same progress takes fewer, shorter steps.
export function march(model,person,extra,time){
  const s=person.progress+(model.lead??0)+extra
  const to=lanePoint(model.road,s,model.lane??person.offset,model.pose)
  to.yaw+=model.turn??0
  const dt=time-(model.lastStep??time)
  if(dt>0){
    const from=model.root.position
    model.vx=(to.x-from.x)/dt
    model.vz=(to.z-from.z)/dt
    model.forward=(s-model.distance)/dt
    const yaw=to.yaw-model.root.rotation.y
    model.spin=atan2(sin(yaw),cos(yaw))/dt
    if(model.fell===undefined)model.step=min(model.pace*1.9,Math.hypot(model.vx,model.vz))
  }else if(model.step==null){
    model.step=model.pace
    model.vx=model.vz=model.forward=model.spin=0
  }
  model.lastStep=time
  model.distance=s
  return to
}
