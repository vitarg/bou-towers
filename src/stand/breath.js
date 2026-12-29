import {MathUtils,Vector2,Vector3} from 'three'
import {units} from '../campaign.js'
import {particles,powder} from '../argun/powder.js'
import {gust} from '../argun/wind.js'

const {min,max,sin,cos,exp,floor}=Math
const {smoothstep}=MathUtils
const heroOffset=.18

// The imported hero and the lookouts have head bones. The procedural
// soldiers pivot at the neck. Each horse has one continuous head and neck.
const heads=new WeakMap()
function sources(root){
  if(!heads.has(root)){
    const list=[]
    root.traverse(node=>{
      if(node.name==='head'||node.name.endsWith('-head')||node.name.endsWith('-neck'))list.push(node)
    })
    heads.set(root,list)
  }
  return heads.get(root)
}

export function breath(scene){
  const cloud=particles(192)
  cloud.name='winter-breath'
  cloud.visible=false
  scene.add(cloud)
  const g=cloud.geometry,{origin,tip,params}=g.attributes
  const face=new Vector3(),forward=new Vector3(),travel=new Vector3(),delta=new Vector3()
  const headCentre=new Vector3(),eye=new Vector3(),separation=new Vector3()
  const recent=[]
  let classic=false,actor,kind

  return (stage,time,camera,cold)=>{
    cloud.visible=false
    g.instanceCount=0
    if(!cold)return
    const view=stage.view??stage
    if(view.painted===false&&!classic){
      // The shared sky can still contain the last cinematic light preset.
      classic=true
      Object.assign(cloud.material.uniforms,{
        climate:{value:new Vector2()},dusk:{value:0},sunlight:{value:new Vector3(-.55,.76,.35)}
      })
    }
    const cheap=view.lowDetail||view.renderLevel===2

    // Sample the hero's movement at each release. Sudden turns and stops
    // must not pull the vapour back onto the figure. Six one-second slots
    // cover the entire reel, including breaths begun before the first frame.
    function heroPulse(){
      const {hero}=view.b
      if(actor!==hero||kind!==hero.kind){
        actor=hero
        kind=hero.kind
        recent.length=0
      }
      const slot=floor(time+heroOffset),index=slot%6
      if(recent[index]?.slot===slot)return recent[index]
      const pulse={slot,active:slot%3===0||stage.b.hero.speed>0,samples:[]}
      if(!stage.view)recent[index]=pulse
      return pulse
    }

    function exhale(head,seed,speed=0,root,pulse){
      const horse=head.name.endsWith('-neck')
      const period=pulse?1:horse?1.12:speed?2.03:2.68
      const age=(time+seed)%period
      const life=horse?.84:pulse?.72:.78,delay=horse?.09:.08
      if(age>life+3*delay||g.instanceCount>=origin.count)return
      for(let node=head;node;node=node.parent)if(!node.visible)return
      // One broad plume starts in clear air ahead of the blank surface.
      head.updateWorldMatrix(true,false)
      const m=head.matrixWorld
      face.set(0,horse?.25:.029,horse?.68:.12).applyMatrix4(m)
      forward.setFromMatrixColumn(m,2)
      const scale=forward.length()*(horse?1.43:pulse&&head.isBone?1.36:1)
      forward.normalize()
      headCentre.set(0,horse?.302:.087,horse?.606:.031).applyMatrix4(m)
      eye.subVectors(camera.position,headCentre).normalize()
      const wind=.11+.29*gust(time,face.x,face.z)
      // Firing on the run turns the head, not the direction of travel.
      if(root)travel.set(0,0,1).applyQuaternion(root.quaternion).multiplyScalar(speed)
      for(let j=0;j<4&&g.instanceCount<origin.count;j+=cheap?2:1){
        const dt=age-j*delay,t=dt/life
        if(t<=0||t>=1)continue
        let sample=pulse?.samples[j]
        if(pulse&&!sample&&!stage.view){
          const from=face.clone().addScaledVector(travel,-dt)
          sample=pulse.samples[j]={from,dir:forward.clone(),velocity:travel.clone(),speed}
        }
        const dir=sample?.dir??forward
        const run=min(1,(sample?.speed??speed)/2)
        const salt=seed+j*2.39+(time-age)*.19
        // The jet slows in still air. The runner overtakes it as the
        // trailing edge curls down and around the shoulder.
        const spread=1-exp(-4*t)
        const push=scale*(.055+(.185+.052*cos(salt))*spread)
        const carry=.11*(1-exp(-dt/.11))
        const side=scale*spread*(.065*sin(salt+t)+.256*run)
        const drop=scale*spread*((horse?.164:.047)+run*.123-.19*t*t)
        delta.set(dir.x*push+dir.z*side+wind*dt,
          dir.y*push-drop,dir.z*push-dir.x*side+wind*dt*.5)
        if(sample)delta.add(sample.from).sub(face).addScaledVector(sample.velocity,carry)
        else if(speed)delta.addScaledVector(travel,carry-dt)
        const r=scale*(.087+(.296+.048*sin(salt))*Math.sqrt(t))
        // A head-on view must never turn a little cloud into a facial mark.
        separation.subVectors(face,headCentre).add(delta)
        const gap=max(0,separation.lengthSq()-separation.dot(eye)**2)
        const clear=smoothstep(gap,(.056*scale+.19*r)**2,(.11*scale+.39*r)**2)
        const opacity=clear*(cheap?.36:.225)*smoothstep(t,0,.13)*(1-smoothstep(t,.24,1))
        if(opacity<.003)continue
        const i=g.instanceCount++
        origin.setXYZW(i,face.x+delta.x,face.y+delta.y,face.z+delta.z,r)
        tip.setXYZW(i,-8,.62,0,powder)
        params.setXYZW(i,t,opacity,1,salt)
      }
    }

    function soldier(model,person){
      if(model.fell<=time)return
      const speed=units[person.kind].speed
      for(const head of sources(model.root)){
        const seed=person.id*.713+(head.name.endsWith('-neck')?.57:0)
        exhale(head,seed,speed,model.root)
      }
    }
    function garrison(root){
      let seed=Math.abs(root.position.x+root.position.z*.47)
      for(const head of sources(root))exhale(head,seed+=1.17)
    }
    const ally=stage.allies[0]
    if(ally){
      const pulse=heroPulse()
      if(pulse.active)for(const head of sources(ally.root))exhale(head,heroOffset,stage.b.hero.speed,ally.root,pulse)
    }
    if(stage.view){
      for(const [rig,copy] of stage.copies){
        if(!copy.root.visible||rig.ally||rig.model.fell<=time)continue
        if(rig.person)soldier(copy,rig.person)
        else garrison(copy.root)
      }
    }else{
      for(const [person,model] of stage.models)soldier(model,person)
      for(const tower of stage.buildings)if(tower)garrison(tower.root)
    }
    if(view.sentries)garrison(view.sentries.root)
    if(g.instanceCount){
      cloud.visible=true
      origin.needsUpdate=tip.needsUpdate=params.needsUpdate=true
    }
  }
}
