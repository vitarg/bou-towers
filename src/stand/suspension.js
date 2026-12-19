import {DynamicDrawUsage,MathUtils} from 'three'
import {units} from '../campaign.js'

const {sin,cos,abs,min,max}=Math
const bend=t=>t<=0||t>=1?0:sin(t*Math.PI)**2

// A single damped mode is enough for this short span. Solve it analytically
// so a paused game, fast-forward and a phone at 25 fps land on the same deck.
export function suspension(timber,detail,deck,span,path){
  const a=path.at(span.from),b=path.at(span.to)
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)
  function load(x,z){
    const u=((x-a.x)*dx+(z-a.z)*dz)/(len*len)
    if(u<=0||u>=1)return 0
    const width=abs((x-a.x)*dz-(z-a.z)*dx)/len
    return bend(u)*(1-MathUtils.smoothstep(width,.98,1.29))
  }
  // Record only the affected stretches of the two batched meshes. Nothing
  // else, including the stone crossing, gets re-uploaded on a hoof strike.
  function range(mesh,start,end){
    const p=mesh.getAttribute('position').setUsage(DynamicDrawUsage)
    const rest=new Float32Array((end-start)/3),weight=new Float32Array(rest.length)
    for(let i=0,k=start;i<rest.length;i++,k+=3){
      rest[i]=p.array[k+1]
      weight[i]=load(p.array[k],p.array[k+2])
    }
    return drop=>{
      for(let i=0;i<rest.length;i++)p.array[start+i*3+1]=rest[i]-drop*weight[i]
      p.clearUpdateRanges()
      p.addUpdateRange(start,end-start)
      p.needsUpdate=true
    }
  }
  const ranges=[range(timber,deck.boards,deck.endBoards),range(detail,deck.ropes,deck.endRopes)]
  let drop=0,speed=0,game,last,shown=0
  function display(value=drop){
    if(value===shown)return
    shown=value
    for(const deform of ranges)deform(value)
  }
  return {
    influence:load,
    get drop(){return drop},
    display,
    height(x,z){return .15-shown*load(x,z)},
    hoof(s){speed+=.47*bend((s-span.from)/(span.to-span.from))},
    update(b,time){
      if(game===b&&time===last)return false
      let weight=.012*load(b.hero.x,b.hero.z)
      for(const p of b.enemies)if(p.path===1)weight+=(units[p.kind].horse?.042:.008)*load(p.x,p.z)
      const target=min(.06,weight),dt=time-last
      let next
      if(game!==b||dt<0||dt>.7){
        next=target
        speed=0
      }else{
        const s=sin(18*dt),c=cos(18*dt),decay=Math.exp(-7*dt)
        const offset=drop-target,u=(speed+7*offset)/18
        next=target+decay*(offset*c+u*s)
        speed=decay*(speed*c-(18*offset+7*u)*s)
        next=min(.079,max(-.016,next))
        if(abs(next-target)<.0001&&abs(speed)<.002){
          next=target
          speed=0
        }
      }
      game=b
      last=time
      if(next===drop)return false
      drop=next
      display()
      return true
    },
  }
}
