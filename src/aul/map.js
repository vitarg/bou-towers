// Flat terraces joined by a smooth descent. The two ramps level out
// sooner in the courtyard so the keep rests on a single elevation.
export function height(x,z) {
  const landing=1.45*clamp((x-7)/2.8,0,1)
  const slope=clamp((Math.abs(z)-landing)/(4.3-landing),0,1)
  const drop=1.05*slope*slope*(3-2*slope)
  // Both gate frames follow the slight crossfall of their thresholds.
  const gate=.13*clamp((1.1-Math.abs(x+1))/.66,0,1)*clamp((1.7-Math.abs(Math.abs(z)-5))/.7,0,1)
  return 1.05-Math.sign(z)*(drop+gate*(Math.abs(z)-5))
}
export const heroStart = {x:8,z:0}
export const troopStart = {x:9,z:1.6}
export const spawn = {x:-11,z:5}
export const trailX = z => 1.3*(1-(z/4)**2)
export const onTrail = p => Math.abs(p.z)<3.9 && p.x<4

function site(kind,lane,x,z,price,maxHp,r=.8) {
  const built=kind==='home' || kind==='house'
  return {id:lane+'-'+kind,kind,lane,x,z,r,price,maxHp,built,hp:built?maxHp:0}
}

export function purchase(site) {
  site.upgraded=site.built
  site.built=true
  if(site.upgraded && site.kind==='gate') site.maxHp=150
  site.hp=site.maxHp
  site.price=site.kind==='gate' && !site.upgraded ? 3 : 0
  site.lastAttack=-Infinity
}

export function income(site) {
  if(!site.hp) return 0
  if(site.kind==='house') return site.upgraded ? 2 : 1
  return site.kind==='mill' ? 2 : Number(site.kind==='home')
}

export function createSites() {
  return [
    site('gate','pass',-1,-5,2,80,.25),
    site('tower','pass',3,-6.2,4,75),
    site('house','pass',6,-6.2,3,45),
    site('gate','ford',-1,5,2,80,.25),
    site('mill','ford',1,6.2,4,55),
    site('tower','ford',3,6.2,4,75),
    site('house','ford',6,6.2,3,45),
    site('home','yard',11,0,0,160,1.1),
  ]
}

export function nearestSite({sites,hero}) {
  let at=null, radius=1.5
  for (const s of sites) {
    if (!s.price) continue
    // Interact at the roadside, not in the middle of the foundations.
    const distance=Math.hypot(s.x-hero.x,Math.sign(s.z)*5.2-hero.z)
    if (distance<=radius) {at=s;radius=distance}
  }
  return at
}

export function behindGate(a,b,sites) {
  return sites.some(s=>s.kind==='gate' && s.hp && a.z*s.z>0 && b.z*s.z>0 &&
    (a.x<s.x)!==(b.x<s.x))
}

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi))

// Keep even the empty foundations clear. Their edges also guide riders
// along the street when steering against a wall with a thumbstick.
function streetEdge(x) {
  return Math.min(6.7,5.25+Math.max(0,Math.abs(x-3.5)-3))
}
function move(p,x,z) {
  if (p.x===x && p.z===z) {p.speed=0;return}
  p.speed=Math.hypot(x-p.x,z-p.z)*60
  p.yaw=Math.atan2(x-p.x,z-p.z)
  p.x=x
  p.z=z
}

function moveHorse(p,dx,dz) {
  if(onTrail(p)) {dx*=.56;dz*=.56}
  let x=clamp(p.x+dx,-11,9.55)
  let z=clamp(p.z+dz,-streetEdge(x),streetEdge(x))
  if (Math.abs(z)<3.9) {
    const edge=7-Math.abs(z)*.52
    // At either gate, guide the horse towards the narrow mouth of the
    // shortcut without requiring pixel-perfect alignment on a touch stick.
    const entering=Math.abs(x-trailX(z))<=.78
    if (onTrail(p) || entering) {
      // Following the bend needs only a single direction key.
      if (onTrail(p)) x+=trailX(z)-trailX(p.z)
      x=clamp(x,trailX(z)-.78,trailX(z)+.78)
    } else if (p.x<4.95) {
      if(Math.abs(dx)<.35*Math.abs(dz) && Math.abs(p.x)<1.55 && dz*p.z<0)
        x=p.x-Math.sign(p.x)*Math.abs(dz)
      z=Math.sign(p.z)*3.9
    }
    else x=Math.max(x,edge)
  }
  move(p,x,z)
}

export function stopRide(hero) {
  hero.driveX=hero.driveZ=hero.speed=hero.lean=hero.run=0
}

export function ride(hero,dx,dz,distance) {
  // Steer in screen space, before the trail adds its bend and slows the horse.
  // At 60 Hz reach a gallop in seven steps and brake in five.
  const {driveX=0,driveZ=0,yaw=0,speed=0,lean=0}=hero
  const x=dx*distance, z=dz*distance
  const change=Math.hypot(x-driveX,z-driveZ)
  const limit=x||z ? .0125 : .02
  hero.driveX=change>limit ? driveX+(x-driveX)*limit/change : x
  hero.driveZ=change>limit ? driveZ+(z-driveZ)*limit/change : z
  moveHorse(hero,hero.driveX,hero.driveZ)
  if(!hero.speed) return stopRide(hero)

  // Bank into the actual turn, even when a wall diverts the horse.
  const bank=clamp(-Math.sin(hero.yaw-yaw)*.85,-.16,.16)*Math.min(1,speed/3.5)
  hero.lean=lean+(bank-lean)*.35
}

export function troopGoal(hero) {
  if (onTrail(hero)) return {x:0,z:Math.cos(hero.yaw)>0?4.7:-4.7}
  return {x:hero.x,z:hero.z}
}

// The two bends and the courtyard are the only turns available to infantry.
// Go straight to a flag on the same road, including when it moves each tick.
export function travel(actor,goal,distance,mounted=false) {
  if (mounted) stopRide(actor)
  if (mounted && onTrail(actor)) {
    moveHorse(actor,0,(Math.sign(actor.z)||1)*distance)
    return false
  }
  const side=Math.sign(actor.z)
  let x=clamp(goal.x,-11,9.55)
  let z=clamp(goal.z,-streetEdge(x),streetEdge(x))
  if (x<7) {
    const minZ=Math.min(3.9,(7-x)/.52)
    if (Math.abs(z)<minZ) z=(Math.sign(z)||side||1)*minZ
  }
  const here=side*actor.z>=3.89
  const there=Math.abs(z)>=3.89
  const endX=x, endZ=z
  if (here && (!there || side*z<0) && actor.x<5) {
    x=5; z=side*4.5
  } else if (side*z<0 && actor.x<7.5 && x<7.5) {
    x=7.6; z=0
  } else if (there && x<5 && (!here || side*z<0)) {
    x=5; z=Math.sign(z)*4.5
  }
  const dx=x-actor.x, dz=z-actor.z
  const length=Math.hypot(dx,dz)
  const k=length>distance ? distance/length : 1
  move(actor,actor.x+dx*k,actor.z+dz*k)
  return x===endX && z===endZ && length<=distance
}
