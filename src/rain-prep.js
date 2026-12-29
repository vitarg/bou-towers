import { MathUtils, Vector3 } from 'three'

const {lerp, smoothstep} = MathUtils
const trips=[
  {from:-2.52, outside:-1.84, inside:-2.65, start:0, lift:1.55, down:3.88},
  {from:-2.65, outside:-1.49, inside:-2.36, start:4.3, lift:6.25, down:8.58},
]

// Keep the two-handed grip of the water carrier, with the jug out of view.
// Both workers face their work and step sideways, even when putting it back.
function worker({root,animate}, y,z) {
  const grip=root.getObjectByName('water-jug'), hands=new Vector3()
  const body=grip.parent.parent
  grip.visible=false
  const legs=root.children.filter(node=>node.name.endsWith('-thigh'))
  return (x,walk,lift,bend=0)=>{
    const phase=x*30
    root.position.set(x,y,z)
    animate(phase,.72*walk,0,lift,bend,false)
    body.position.z=.033*bend
    for (const leg of legs) {
      // Reuse the knee bend. Account for the tilted sole on the planted foot.
      const side=Math.sign(leg.position.x), knee=.5*leg.children[0].rotation.x
      const spread=.22*(1+Math.sin(phase))*walk
      leg.rotation.x=-knee
      leg.rotation.z=side*spread
      leg.position.y=(.248*Math.cos(knee)+.062*Math.sin(knee))*Math.cos(spread)
        +.019*Math.sin(spread)+.035*Math.max(0,side*Math.cos(phase))*walk
    }
    return root.parent.worldToLocal(grip.getWorldPosition(hands))
  }
}

// Nine seconds of work, sampled in either direction. On alarm the chore clock
// stops. Finish the current grip, take what's in hand and retrace the same steps.
export function rainPreparation(resident,sheets,sacks) {
  const wash=worker(resident('laundry'),.605,.15)
  const carry=worker(resident('sack-carrier',true),.037,.8)
  const rest=carry(0,0,-.47,1.1).clone()
  const stack=new Vector3()
  return (progress,retreat)=>{
    const t=9*progress
    const ready=smoothstep(retreat,0,.32), run=smoothstep(retreat,.32,1.72)
    let walking=0
    function step(from,to,start,end) {
      const f=smoothstep(t,start,end)
      walking+=4*f*(1-f)
      return (to-from)*f
    }
    function pace(distance) {
      return lerp(walking,0,ready)+4*run*(1-run)*Math.min(1,Math.abs(distance)*3)
    }

    // Work back along the parapet one sheet at a time. The folded pieces
    // rest on the forearms, leaving the hands free to reach the next one.
    const home=-2.64
    let x=home+step(home,sheets.at(-1).x,0,2.08), reach=0
    for (let i=sheets.length-1;i>=0;i--) {
      const sheet=sheets[i], at=2.46+(sheets.length-1-i)*1.62
      reach+=smoothstep(t,at-.38,at)*(1-smoothstep(t,at+.33,at+.69))
      const fold=smoothstep(t,at,at+.55)
      sheet.fold=fold ? lerp(fold,1,ready) : 0
      x+=step(sheet.x,sheets[i-1]?.x??home,at+.69,at+1.24)
    }
    reach*=1-ready
    stack.copy(wash(lerp(x,home,run),pace(home-x),.744*reach))
    stack.y-=.01+.059*reach
    stack.z=.309

    // Empty the near end first so the next load never crosses another sack.
    const loading=t<trips[1].start?0:1
    const {from,outside,inside,start,lift,down}=trips[loading]
    walking=0
    x=from+step(from,outside,start,lift-.42)+step(outside,inside,lift+.42,down-.42)
    const bend=(1-smoothstep(Math.min(Math.abs(t-lift),Math.abs(t-down)),0,.42))*(1-ready)
    const hands=carry(lerp(x,inside,run),pace(inside-x),lerp(.27,-.47,bend),1.1*bend)
    for(let i=0;i<sacks.length;i++){
      const trip=trips[i], position=sacks[i].position
      if(t>=trip.lift && t<trip.down)position.copy(hands)
      else position.set(t<trip.lift?trip.outside:trip.inside,rest.y,rest.z)
    }
    return stack
  }
}
