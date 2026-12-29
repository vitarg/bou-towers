import * as T from 'three'
import { height, onTrail, troopGoal } from './map.js'
import { createLandscape } from './landscape.js'
import { createBuildings, roof } from './buildings.js'
import { createPeople } from './people.js'

const {clamp,smoothstep}=T.MathUtils
const daySun=new T.Color(0xffdfae), moon=new T.Color(0x92beff)
const sky=new T.Color(0xfffbef), night=new T.Color(0x7794ed)
const stone=new T.Color(0xffdaba), shade=new T.Color(0x6a68ba)
const point=(p,h=0)=>new T.Vector3(p.x,height(p.x,p.z)+h,p.z)

export function createField(view,leader,knife,sites){
  const {ctx,renderer}=view
  const scene=new T.Scene()
  scene.background=new T.Color(0xa6cbd0)
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,95)
  const focus=new T.Vector3()
  const sun=new T.DirectionalLight()
  sun.position.set(-14,17,9)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-17,right:17,top:15,bottom:-15,near:.5,far:54})
  sun.shadow.mapSize.setScalar(Math.min(view.shadowSize,1536))
  sun.shadow.bias=-.0002
  sun.shadow.normalBias=.025
  const ambient=new T.HemisphereLight()
  scene.add(sun,ambient,createLandscape())
  const buildings=createBuildings(scene,sites)
  const people=createPeople(scene,leader,knife)
  const shots=[]

  function draw(game,site,dt,reduced){
    const {w,h}=view
    const {phase,phaseTime,hero,time}=game
    const light=phase==='dusk'?1-smoothstep(phaseTime,0,2):phase==='dawn'?smoothstep(phaseTime,0,3):
      Number(phase==='day'||phase==='morning')
    sun.color.lerpColors(moon,daySun,light)
    sun.intensity=1.58+.78*light
    ambient.color.lerpColors(night,sky,light)
    ambient.groundColor.lerpColors(shade,stone,light)
    ambient.intensity=1.37+.28*light
    const span=Math.max(10, Math.min(21*w/h,Math.max(19,14.4*w/h)))
    camera.right=span/2
    camera.left=-camera.right
    camera.top=camera.right*h/w
    camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    const limit=Math.max(4,15.8-span/2)
    const goal=point(hero,.72)
    goal.x=clamp(goal.x,-limit,limit)
    goal.z=clamp(goal.z,-4,4)
    focus.lerp(goal,reduced?1:1-Math.exp(-dt*9))
    camera.position.copy(focus).add(new T.Vector3(0,27,30))
    camera.lookAt(focus)
    buildings(game,light,site)
    const muzzle=people(game)
    sun.castShadow=!view.lowDetail
    renderer.shadowMap.needsUpdate=true
    renderer.render(scene,camera)

    ctx.save()
    ctx.setTransform(view.dpr,0,0,view.dpr,0,0)
    ctx.clearRect(0,0,w,h)
    const project=v=>{
      const {x,y}=v.project(camera)
      return [(x+1)*w/2,(1-y)*h/2]
    }
    const at=(p,h)=>project(point(p,h))
    const ring=(p,r,c)=>{
      ctx.beginPath()
      ctx.ellipse(...at(p),r*w/span,.78*r*w/span,0,0,2*Math.PI)
      ctx.strokeStyle=c
      ctx.lineWidth=2
      ctx.stroke()
    }
    if(site?.kind==='tower') {
      ctx.setLineDash([6,5])
      ring(site,5+site.r,'#fff2b0')
      ctx.setLineDash([])
    }
    // The legible part of the rider ring sits in front of the white horse.
    ctx.beginPath()
    ctx.ellipse(...at(hero),.78*w/span,.58*w/span,0,.15,Math.PI-.15)
    ctx.strokeStyle='#ffefa3'
    ctx.lineWidth=3
    ctx.stroke()
    const guards=game.guards.filter(g=>g.hp)
    const command=game.canCommand()
    if (guards.length && (phase==='day'||phase==='night')){
      const flag=game.following?guards[0]:game.flag
      const [x,y]=at(flag,1.7)
      ctx.strokeStyle='#1c423e'
      ctx.lineWidth=2
      ctx.fillStyle=command?'#feea9a':'#90e9c0'
      ctx.beginPath()
      ctx.moveTo(x-6,y+9)
      ctx.lineTo(x-6,y-9)
      ctx.lineTo(x+10,y-9)
      ctx.lineTo(x+6,y-3)
      ctx.lineTo(x+10,y+2)
      ctx.lineTo(x-6,y+2)
      ctx.fill()
      ctx.stroke()
      if(game.following && onTrail(hero)) {
        const end=troopGoal(hero)
        ctx.beginPath()
        ctx.moveTo(...at(flag))
        for(const p of [{x:5,z:-end.z},{x:8,z:0},{x:5,z:end.z},end]) ctx.lineTo(...at(p))
        ctx.strokeStyle='#fff0ba'
        ctx.setLineDash([4,5])
        ctx.stroke()
        ctx.setLineDash([])
      }
    }
    for (const s of game.sites) {
      if (s.built || phase!=='day') continue
      const [x,y]=at(s,s.kind==='gate'?2.63:s.z>0?-.29:1.69)
      if(x<19||x>w-19)continue
      const hot=site===s
      ctx.fillStyle=hot?'#ffdf91':'#21221fe8'
      ctx.strokeStyle=hot?'#fffbd3':'#d7ad60'
      ctx.lineWidth=1.5
      ctx.beginPath()
      ctx.roundRect(x-19,y-11,38,22,9)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x-7,y,5.4,0,Math.PI*2)
      ctx.fillStyle='#ffbe3d'
      ctx.strokeStyle='#b87321'
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle=hot?'#30200b':s.price>game.gold?'#ff9b80':'#fff4cd'
      ctx.font='800 14px "Manrope Variable"'
      ctx.fillText(s.price,x+2,y+5)
    }
    const target=game.target
    if(target)ring(target,.42,'#ffb683')
    // Keep an off-screen column locatable without taking the camera
    // away from the player or hiding an on-screen enemy behind a label.
    const lead=game.enemies[0]
    if(lead) {
      const [x,y]=at(lead,.7)
      if(x<0 || x>w || y<0 || y>h) {
        ctx.save()
        ctx.translate(clamp(x,22,w-22),clamp(y,Math.min(126,h*.34),h-125))
        ctx.rotate(Math.atan2(y-h/2,x-w/2))
        ctx.fillStyle='#be3926'
        ctx.strokeStyle='#ffdfab'
        ctx.lineWidth=2
        ctx.beginPath()
        ctx.moveTo(15,0)
        ctx.lineTo(-9,-12)
        ctx.lineTo(-5,0)
        ctx.lineTo(-9,12)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      }
    }
    for(const a of [hero,...guards,...game.sites,...game.enemies]){
      if(!a.hp || a.hp===a.maxHp)continue
      const [x,y]=at(a,a===hero?2.45:a.kind?roof[a.kind]+.4:1.5)
      ctx.fillStyle='#181615db'
      ctx.fillRect(x-16,y-3,32,6)
      ctx.fillStyle=game.enemies.includes(a)?'#ff7557':'#8de6bd'
      ctx.fillRect(x-15,y-2,30*a.hp/a.maxHp,4)
    }
    // Keep the muzzle fixed in the world while the camera follows the rider.
    while(shots.length && time-shots[0].time>.44)shots.shift()
    ctx.lineCap='round'
    for(const s of shots){
      const age=time-s.time
      const [x,y]=project(s.hit.clone())
      if(s.type==='shot'){
        s.from??=(s.barrel?.shotPoint??muzzle).clone()
        const [u,v]=project(s.from.clone())
        if(age<.095){
          const tail=smoothstep(age,.012,.095)
          ctx.globalAlpha=1-tail
          ctx.lineWidth=1.6
          ctx.strokeStyle='#ffdf95'
          ctx.beginPath()
          ctx.moveTo(u+(x-u)*tail,v+(y-v)*tail)
          ctx.lineTo(x,y)
          ctx.stroke()
          ctx.fillStyle='#fff4c4'
          ctx.beginPath()
          ctx.arc(u,v,7*(1-tail),0,Math.PI*2)
          ctx.fill()
        }
        // Powder drifts upwards after the flash has died away.
        ctx.globalAlpha=.42*(1-smoothstep(age,.04,.43))
        ctx.fillStyle='#d9dad2'
        ctx.beginPath()
        ctx.arc(u+age*12,v-age*26,3+age*21,0,Math.PI*2)
        ctx.fill()
      }
      const t=(time-s.contact)/.31
      if(t<0 || t>=1)continue
      ctx.globalAlpha=1-t*t
      ctx.strokeStyle='#ffd38a'
      ctx.lineWidth=2-t
      ctx.beginPath()
      for(let i=0;i<5;i++){
        const dx=Math.cos(i*2.4)*(11+i*2), dy=-23+Math.sin(i*2.4)*14
        const a=Math.max(0,t-.16)
        ctx.moveTo(x+a*dx,y+a*(dy+27*a))
        ctx.lineTo(x+t*dx,y+t*(dy+27*t))
      }
      ctx.stroke()
    }
    ctx.restore()
  }
  return {
    reset(hero){focus.copy(point(hero,.72));shots.length=0},
    strike(type,source,target,time){
      const hit=point(target,.8)
      const contact=type==='hit' ? time+.1 : time
      const barrel=source.kind==='tower' ? scene.getObjectByName(source.id).getObjectByName('aul-muzzle').userData : null
      if(barrel)barrel.aim=hit.clone()
      people.hit(target,contact)
      shots.push({type,hit,time,contact,barrel})
    },
    draw
  }
}
