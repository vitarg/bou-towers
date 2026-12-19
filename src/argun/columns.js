import {units} from '../campaign.js'

const {abs,min,max,sqrt,sin,cos,atan2}=Math
const limit=(n,r)=>min(r,max(-r,n))

// Side steps belong to the figure, never to the battle. Leave progress,
// damage, tower range and the arrival time at the gate alone.
export function makeRoom(enemies,models,dt,hero){
  for(const p of enemies){
    const m=models.get(p)
    if(!m)continue
    m.lane??=p.offset
    m.lead??=0
    m.shift=m.lead*(1-min(1,dt*1.52))
    m.side=m.lane+(p.offset-m.lane)*min(1,dt*1.72)
    m.rider=units[p.kind].horse?1:0
    m.pace=units[p.kind].speed*p.pace
    m.limit=m.rider?.64:.715
    if(hero&&abs(p.x-hero.x)<2.57&&abs(p.z-hero.z)<2.57){
      const dx=p.x-hero.x,dz=p.z-hero.z,c=cos(p.yaw),s=sin(p.yaw)
      const dist=dx*s+dz*c
      const gap=max(0,abs(dist)-(dist<0?.85:.19))/(.83+.58*m.rider)
      if(gap<1){
        const edge=dx*c-dz*s-p.offset
        const side=abs(edge)>.224?Math.sign(edge):Math.sign(edge+m.side)||1
        const room=(.619+.072*m.rider)*sqrt(1-gap*gap)-(edge+m.side)*side
        if(room>0)m.side=limit(m.side+room*side,m.limit)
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
        left.shift=limit(left.shift+distance*.5,.54)
        right.shift=limit(right.shift-distance*.5,.54)
      }
      const change=limit(left.side+room*direction*.5,left.limit)-left.side
      left.side+=change
      right.side=limit(right.side-(room*direction-change),right.limit)
    }
  }
  for(const p of enemies){
    const m=models.get(p)
    if(!m)continue
    const stretch=limit(m.shift-m.lead,dt*m.pace*.665)
    m.lead+=stretch
    m.step=dt>0?m.pace+stretch/dt:m.pace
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
  const at=m.road.at(p.progress+m.lead,m.lane,m.pose)
  at.yaw+=m.turn
  return at
}
