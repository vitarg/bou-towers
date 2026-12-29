import {MathUtils,Vector2,Vector3} from 'three'
import {units} from './campaign.js'
import {particles,powder,smoke,soil} from './argun/powder.js'
import {gust} from './argun/wind.js'

const {sin,cos,min}=Math
const {smoothstep,clamp,lerp}=MathUtils
const source=new Vector3()
const wisps=10

// One warning per column. Sample the wave timetable, not the shrinking
// spawn queue, so seeking to either side of the first rider also works.
export class Approach {
  level=0
  pan=0
  constructor(painted,roads){
    this.cloud=particles(wisps*roads.length)
    this.cloud.name='approaching-riders'
    if(!painted){
      // The shared sky can still hold the previous landscape's night or snow.
      Object.assign(this.cloud.material.uniforms,{
        climate:{value:new Vector2()},dusk:{value:0},sunlight:{value:new Vector3(-.55,.76,.35)}
      })
    }
  }

  update(view,time){
    const {b,camera,director,land,aftermath}=view
    const g=this.cloud.geometry
    this.level=this.pan=g.instanceCount=0
    this.cloud.visible=false
    const replay=director?.replay
    if(b.state!=='active'&&!replay)return
    // At the end of a wave the battle has already selected the next one.
    const wave=b.wave-(b.state==='ready'?1:0)
    for(const {kind,path,count,start} of b.map.waves[wave]){
      if(!units[kind].horse)continue
      const age=time-b.started-start
      if(age< -3.2||age>=1.55)continue
      const road=b.roads[path],gate=road.at(0)
      const strength=min(1,.32+.14*count)
      if(age<0&&!replay){
        const level=strength*(.12+.88*smoothstep(age,-3.2,0))
        const x=source.set(gate.x,land.groundY(gate.x,gate.z),gate.z).project(camera).x
        this.pan+=level*clamp(x,-1,1)
        this.level+=level
      }
      if(age<= -1.85)continue
      const snow=view.painted&&aftermath.weather.at(time)===2
      const wet=snow?0:aftermath.wetness
      const type=snow?powder:wet>.45?smoke:soil
      const {origin,tip,params}=g.attributes
      // Follow the road extension behind the gate. The leading edge drifts
      // into view before the first horse, then gives way to real hoofprints.
      const dx=sin(gate.yaw),dz=cos(gate.yaw)
      const wind=view.painted?.48*gust(time,gate.x,gate.z):0
      // In Classic the cliff closes over the road just behind the gate.
      const startDust=view.painted?-2.7:-.66
      for(let j=0;j<wisps&&g.instanceCount<origin.count;j++){
        const t=(age+1.85-j*.115)/2.35
        if(t<=0||t>=1)continue
        const seed=path*7+start+j*2.39
        const drift=.32*sin(seed+t)+t*.28*cos(seed*2)
        const s=lerp(startDust,1.6,t)-.13*j
        const x=gate.x+dx*s+dz*drift+t*wind,z=gate.z+dz*s-dx*drift+t*wind*.5
        const floor=land.groundY(x,z)
        const r=(.47+.96*t+.14*cos(seed))*(1-.23*wet)
        const rise=(.12+t*(.58+.28*sin(seed)))*(1-.37*wet)
        const opacity=strength*(.55-.23*wet)*sin(Math.PI*t)
        const i=g.instanceCount++
        origin.setXYZW(i,x,floor+rise,z,r)
        tip.setXYZW(i,floor,.74,0,type)
        params.setXYZW(i,t,opacity,.85,seed)
      }
    }
    if(this.level)this.pan/=this.level
    this.level=min(1,this.level)
    if(g.instanceCount){
      this.cloud.visible=true
      for(const attr of ['origin','tip','params'])g.attributes[attr].needsUpdate=true
    }
  }
}
