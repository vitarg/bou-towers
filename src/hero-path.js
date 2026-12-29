import { roadSections } from './terrain.js'
import { gatehouses } from './stand/bridges.js'
import { villagePlan } from './village-plan.js'
import { towers } from './campaign.js'

const {abs,cos,sin,hypot,min,max} = Math
const radius = .2

// Signed clearance from a solid footprint, in its own axes.
function box(x,z,width,depth,angle=0) {
  const c=cos(angle), s=sin(angle)
  return (px,pz)=>{
    const dx=px-x, dz=pz-z
    return max(abs(dx*c-dz*s)-width/2,abs(dx*s+dz*c)-depth/2)-radius
  }
}

export function heroPath({map,index,roads,water,pads},painted) {
  const [vx,vz] = map.village
  const plan = villagePlan(painted || index===0)
  const buildings = [box(...plan.tower)]
  for (const [x,,z,angle,w,d] of plan.houses) buildings.push(box(x,z,w+.05,d+.05,angle))
  for (const [x,z,u,v] of [...plan.walls,...plan.parapets]) {
    buildings.push(box((x+u)/2,(z+v)/2,hypot(u-x,v-z),.22,Math.atan2(z-v,u-x)))
  }
  for (const x of plan.posts) buildings.push(box(x,2.337,.278,.302))
  const {well} = plan
  buildings.push((x,z)=>hypot(x-well.x,z-well.z)-well.diameter/2-radius)

  const decks = [], posts = []
  for (const [i,path] of roads.entries()) {
    const boards = [...roadSections(path,water.bank)].filter(p=>p.deck)
    decks.push(...boards)
    // At the ends the rail continues onto dry land. Enter between the posts.
    for (const s of [boards[0].s+.4,boards.at(-1).s-.4]) {
      for (const side of [-1,1]) {
        const {x,z,yaw} = path.at(s,side)
        posts.push(box(x,z,.22,1.15,yaw))
      }
    }
    if (painted && index===2 && i===0) {
      for (const {x,z,yaw} of gatehouses(path,boards[0].s,boards.at(-1).s)) {
        posts.push(box(x,z,.742,.742,yaw))
      }
    }
  }

  function clearance(x,z) {
    let gap = water.bank(x,z)-.35
    if (gap<0) {
      // The deck centres are at most .274 apart. Stay inside both rails.
      for (const p of decks) gap=max(gap,.75-hypot(x-p.x,z-p.z))
    }
    for (const post of posts) gap=min(gap,post(x,z))
    for (const p of pads) if (p.tower) {
      gap=min(gap,max(abs(x-p.x),abs(z-p.z))-towers[p.tower.kind].width/2-radius)
    }
    const u=(x-vx)*Math.sign(vx), v=z-vz
    if (abs(u)<3.5 && abs(v)<3) {
      for (const building of buildings) gap=min(gap,building(u,v))
    }
    return gap
  }

  // The stride is shorter than even the thinnest wall.
  function fraction(from,to) {
    const dx=to.x-from.x, dz=to.z-from.z
    const distance=hypot(dx,dz)
    let gap=clearance(from.x,from.z)
    for (let s=0;s<distance;) {
      // Take longer strides on open ground, then approach an edge closely.
      const end=min(distance,s+max(.04,min(.25,gap*.4)))
      const t=end/distance
      const next=clearance(from.x+dx*t,from.z+dz*t)
      // Switching scenery can widen the river under a stationary hero.
      // Allow steps back out, never steps further into the obstacle.
      if (next<0 && next<=gap) return s/distance
      gap=next
      s=end
    }
    return 1
  }

  return (from,{x,z})=>{
    const goal={x,z}, stop=fraction(from,goal)
    const blocked=clearance(x,z)<0
    if (!blocked && stop===1) return [goal]
    if (!blocked || clearance(from.x,from.z)<0) {
      const path=detour(from,goal,clearance,fraction,blocked)
      if (path) return path
    }
    // A click in water or inside a building still stops at the near edge.
    return [{x:from.x+(x-from.x)*stop,z:from.z+(z-from.z)*stop}]
  }
}

// Search only on a blocked command. Quarter-metre steps fit through the
// village gate. The start and finish keep the exact coordinates of the click.
function detour(from,goal,clearance,fraction,escape) {
  const start={x:from.x,z:from.z,cost:0,gap:clearance(from.x,from.z)}
  const open=new Set([start]), cells=new Map()
  while (open.size) {
    let p
    for (const cell of open) if (!p || cell.rank<p.rank) p=cell
    open.delete(p)
    // A tower may be built over a stationary hero. Walk out to open ground.
    if (escape ? p.gap>=0 : hypot(goal.x-p.x,goal.z-p.z)<.5 && fraction(p,goal)===1) {
      // Remove grid steps where the hero can run in a straight line.
      const path=[escape?{x:p.x,z:p.z}:goal]
      for (;p.prev;p=p.prev) {
        if (fraction(p.prev,path.at(-1))<1) path.push({x:p.x,z:p.z})
      }
      return path.reverse()
    }
    const cx=Math.round(p.x*4), cz=Math.round(p.z*4)
    for (let i=cx-1;i<=cx+1;i++) for (let j=cz-1;j<=cz+1;j++) {
      if (abs(i)>64 || abs(j)>32) continue
      const id=i*65+j, x=i/4, z=j/4
      let next=cells.get(id)
      if (!next) {
        next={x,z,gap:clearance(x,z),cost:Infinity}
        cells.set(id,next)
      }
      if (next.gap<0 && next.gap<=p.gap) continue
      const cost=p.cost+hypot(x-p.x,z-p.z)
      if (cost>=next.cost) continue
      if ((!p.prev || p.gap<.4 || next.gap<.4) && fraction(p,next)<1) continue
      next.prev=p
      next.cost=cost
      next.rank=cost+hypot(goal.x-x,goal.z-z)
      open.add(next)
    }
  }
}
