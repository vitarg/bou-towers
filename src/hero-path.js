import { roadSections } from './terrain.js'
import { gatehouses } from './stand/bridges.js'
import { villagePlan } from './village-plan.js'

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

export function heroPath({map,index,roads,water},painted) {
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

  const decks = [], towers = []
  for (const [i,path] of roads.entries()) {
    const boards = [...roadSections(path,water.bank)].filter(p=>p.deck)
    decks.push(...boards)
    if (painted && index===2 && i===0) {
      for (const {x,z,yaw} of gatehouses(path,boards[0].s,boards.at(-1).s)) {
        towers.push(box(x,z,.742,.742,yaw))
      }
    }
  }

  function clearance(x,z) {
    let gap = water.bank(x,z)-.35
    if (gap<0) {
      // The deck centres are at most .274 apart. Stay inside both rails.
      for (const p of decks) gap=max(gap,.75-hypot(x-p.x,z-p.z))
    }
    for (const tower of towers) gap=min(gap,tower(x,z))
    const u=(x-vx)*Math.sign(vx), v=z-vz
    if (abs(u)<3.5 && abs(v)<3) {
      for (const building of buildings) gap=min(gap,building(u,v))
    }
    return gap
  }

  // Clip once per command, before the marker and all three running speeds
  // use the goal. The stride is shorter than even the thinnest wall.
  return (from,to)=>{
    const dx=to.x-from.x, dz=to.z-from.z
    const count=Math.ceil(hypot(dx,dz)/.04)
    let gap=clearance(from.x,from.z)
    for (let i=1;i<=count;i++) {
      const t=i/count
      const next=clearance(from.x+dx*t,from.z+dz*t)
      // Switching scenery can widen the river under a stationary hero.
      // Allow steps back out, never steps further into the obstacle.
      if (next<0 && next<=gap) {
        const stop=(i-1)/count
        return {x:from.x+dx*stop,z:from.z+dz*stop}
      }
      gap=next
    }
    return {x:to.x,z:to.z}
  }
}
