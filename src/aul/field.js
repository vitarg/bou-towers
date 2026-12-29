import * as T from 'three'
import { height, onTrail, troopGoal } from './map.js'
import { createLandscape } from './landscape.js'
import { createBuildings, roof } from './buildings.js'
import { createPeople } from './people.js'
import { createEffects } from './effects.js'
import { trackingCamera } from './camera.js'
import { hillside, hoofprints } from './atmosphere.js'
import { createVillage } from './village.js'
import { environment } from '../argun/environment.js'
import { Film } from '../argun/film.js'
import { BankReflection } from './reflections.js'
import { paint } from '../argun/surfaces.js'
import { releaseScene } from '../view.js'
import { playFootfall } from './sound.js'

const {clamp,smoothstep}=T.MathUtils
const daySun=new T.Color(0xffe4ac), moon=new T.Color(0x9fc8ff)
const sky=new T.Color(0xe4f2ff), night=new T.Color(0x718fe4)
const stone=new T.Color(0xffccb3), shade=new T.Color(0x986bb4)
const sunset=new T.Color(0xff8a45),twilight=new T.Color(0x97aff5)
const point=(p,h=0)=>new T.Vector3(p.x,height(p.x,p.z)+h,p.z)

export function createField(view,leader,knife,sites,audio){
  const {ctx,renderer}=view
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,95)
  camera.layers.enable(1) // The occlusion hatching is only for the player.
  const tracking=trackingCamera(camera)
  const sun=new T.DirectionalLight()
  sun.position.set(-15,16,6)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-17,right:17,top:15,bottom:-15,near:.5,far:54})
  sun.shadow.mapSize.setScalar(Math.min(view.shadowSize,1536))
  sun.shadow.bias=-.0002
  sun.shadow.normalBias=.025
  const ambient=new T.HemisphereLight()
  const landscape=createLandscape()
  scene.add(sun,ambient,landscape)
  const weather=hillside(scene,landscape)
  const village=createVillage(scene,sites)
  const prints=hoofprints(scene)
  const buildings=createBuildings(scene,sites)
  const wheel=scene.getObjectByName('waterwheel')
  // Keep the number of sources fixed through dusk, destruction and
  // repairs. Their inverse-square falloff reaches walls, water and riders.
  const lamps=buildings.lamps.map(({position,index})=>{
    const lamp=new T.PointLight(0xffaf55,0,3.8,2)
    lamp.position.copy(position)
    if(sites[index].kind==='house')lamp.position.z+=.12
    scene.add(lamp)
    return lamp
  })
  const people=createPeople(scene,leader,knife)
  const effects=createEffects(scene,sun,people)
  const picks=[]
  let shadowTime=-1
  const image={renderer,scene,sun,camera,canvas:view.canvas,distance:40,zoom:1}
  const lightMap={
    sunDirection:{value:sun.position.clone().normalize()},sunTint:{value:sun.color},
    high:{value:ambient.color},low:{value:ambient.groundColor},
  }
  const diffuse=environment(image,lightMap,ambient)
  const film=new Film(image,lightMap.sunDirection)
  film.reflections=new BankReflection(image,landscape)
  // The atlas is shared with the paused valley, but its climate, cloud
  // projection and direction of light belong to the current landscape.
  const local={climate:new T.Vector2(),wetness:0,breeze:0,cloudLayer:new T.Vector4(),
    mountainKey:lightMap.sunDirection.value,sunHeight:0}
  function exchangeLight(){
    for(const name in local){
      const previous=paint[name].value
      paint[name].value=local[name]
      local[name]=previous
    }
  }

  function release(lost=false){
    diffuse.dispose()
    if(lost){
      film.dispose()
      releaseScene(scene)
    }else{
      film.release()
      sun.shadow.map?.dispose()
    }
    sun.shadow.map=null
  }

  const pan=p=>clamp((p.x-camera.position.x)/camera.right,-1,1)
  const impact=(sound,point,heavy)=>audio.play(sound,pan(point),{heavy})

  function draw(game,site,dt,reduced,source=game){
    const {w,h}=view
    const {phase,phaseTime,hero,time}=game
    const light=phase==='dusk'?1-smoothstep(phaseTime,0,2):phase==='dawn'?smoothstep(phaseTime,0,3):
      Number(phase==='day'||phase==='morning')
    const gold=4*light*(1-light)
    sun.position.set(-15,16-8*gold,6-4*gold)
    lightMap.sunDirection.value.copy(sun.position).normalize()
    sun.color.lerpColors(moon,daySun,light).lerp(sunset,gold*.89)
    sun.intensity=1.67+.88*light+.44*gold
    ambient.color.lerpColors(night,sky,light).lerp(twilight,gold*.54)
    ambient.groundColor.lerpColors(shade,stone,light)
    weather(game,light,reduced,view.lowDetail)
    village(game,light,reduced,view.lowDetail)
    landscape.userData.update?.(reduced?0:time)
    const span=tracking.frame(game,w/h,dt,reduced)
    buildings(game,light,site)
    const footprint=(x,z,age)=>{
      prints.contact(x,z,age)
      playFootfall(audio,pan,hero,'hoof',{x,z})
    }
    const step=(x,z)=>playFootfall(audio,pan,hero,'step',{x,z})
    const muzzle=people(game,dt>0?footprint:null,dt>0?step:null)
    prints.update(dt,light,reduced || view.lowDetail)
    effects.update(time,muzzle,light,w/span,reduced,view.lowDetail || view.renderLevel===2,dt>0?impact:null)
    for(let i=0;i<lamps.length;i++){
      const {index}=buildings.lamps[i]
      const {kind,hp}=game.sites[index]
      const power=kind==='house'?1.64:kind==='mill'?3.25:5.25
      lamps[i].intensity=hp>0&&!view.lowDetail?(1-light)*power*(1+.028*Math.sin(6.7*time+i)):0
    }
    if(dt>0&&view.painted)view.pace(dt)
    sun.castShadow=!view.lowDetail
    // Shadows move much less than the camera. Avoid redrawing the entire
    // map in the shadow pass on every high refresh frame.
    const size=Math.min(view.sun.shadow.mapSize.x,[1536,1024,768][view.renderLevel]??1536)
    if(sun.shadow.mapSize.x!==size){
      sun.shadow.mapSize.setScalar(size)
      // Rebuild both attachments together in the main pass. The mirror
      // would otherwise sample the old depth texture before it is resized.
      sun.shadow.map?.dispose()
      sun.shadow.map=null
    }
    if(!sun.shadow.map||time<shadowTime||time-shadowTime>=1/(view.renderLevel?24:60)-1e-6 || dt===0){
      renderer.shadowMap.needsUpdate=true
      shadowTime=time
    }
    image.lowDetail=view.lowDetail||!view.painted
    image.renderLevel=view.renderLevel
    image.b=source
    image.phase=1-light
    image.sceneryTime=time
    landscape.userData.flow(game,image.sceneryTime,wheel)
    diffuse(image.phase,0,1.24+.24*light)
    film.setLook(view.film?.look??0)
    local.sunHeight=image.phase
    local.breeze=reduced?0:image.sceneryTime
    local.cloudLayer.set(sun.position.x/sun.position.y,sun.position.z/sun.position.y,local.breeze,view.lowDetail?0:light*.68)
    exchangeLight()
    try{
      film.render(camera)
    }finally{
      exchangeLight()
    }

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
    const galloping=phase==='night' && hero.run>=1.6 && time-hero.lastCharge>=1.2
    ctx.strokeStyle=galloping?'#ffb83c':'#ffefa3'
    ctx.lineWidth=3
    ctx.stroke()
    if(galloping){
      ctx.save()
      ctx.translate(...at(hero))
      ctx.rotate(Math.atan2(.78*Math.cos(hero.yaw),Math.sin(hero.yaw)))
      ctx.beginPath()
      ctx.moveTo(.76*w/span,-.19*w/span)
      ctx.lineTo(1.02*w/span,0)
      ctx.lineTo(.76*w/span,.19*w/span)
      ctx.stroke()
      ctx.restore()
    }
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
      if (!s.price || phase!=='day' || !game.gold) continue
      if(s.built && s!==site && Math.hypot(s.x-hero.x,s.z-hero.z)>3.6) continue
      const [x,y]=at(s,s.kind==='gate'?2.63:s.z>0?-.29:s.built?2.45:1.69)
      if(x<19||x>w-19||y<18||y>h-15)continue
      const hot=site===s
      if(s.price>game.gold && !hot)continue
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
      ctx.fillStyle=hot?'#30200b':'#fff4cd'
      ctx.font='800 14px "Manrope Variable"'
      ctx.fillText(s.price,x+2,y+5)
    }
    const {target,mark}=game
    if(target)ring(target,target.heavy?.54:.42,'#ffb683')
    picks.length=0
    for(const enemy of game.enemies){
      const [x,y]=at(enemy,enemy.heavy?.81:.61)
      const radius=Math.max(19,w/span*(enemy.heavy?.74:.56))
      picks.push({actor:enemy.actor,x,y,radius})
      if(enemy!==mark)continue
      ctx.strokeStyle=target===mark?'#ffe396':'#eee7c3'
      ctx.lineWidth=2.5
      ctx.beginPath()
      for(const i of [-1,1])for(const j of [-1,1]){
        ctx.moveTo(x+i*radius*.45,y+j*radius)
        ctx.lineTo(x+i*radius,y+j*radius)
        ctx.lineTo(x+i*radius,y+j*radius*.45)
      }
      ctx.stroke()
    }
    // Keep an off-screen column locatable without taking the camera
    // away from the player or hiding an on-screen enemy behind a label.
    for(const lane of ['ford','pass']){
      const lead=game.enemies.find(e=>e.lane===lane)
      if(!lead) continue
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
      const [x,y]=at(a,a===hero?2.45:a.kind?roof(a)+.4:a.heavy?1.87:1.5)
      ctx.fillStyle='#181615db'
      ctx.fillRect(x-16,y-3,32,6)
      ctx.fillStyle=game.enemies.includes(a)?'#ff7557':'#8de6bd'
      ctx.fillRect(x-15,y-2,30*a.hp/a.maxHp,4)
    }
    ctx.restore()
  }
  return {
    reset(){tracking.reset();prints.clear();effects.reset();picks.length=0;shadowTime=-1},
    pan,
    toggle:tracking.toggle,
    wheel:tracking.wheel,
    pick(x,y){
      let found=null,closest=Infinity
      for(const enemy of picks){
        const distance=Math.hypot(x-enemy.x,y-enemy.y)
        if(distance<=enemy.radius && distance<closest){
          closest=distance
          found=enemy.actor
        }
      }
      return found
    },
    strike:effects.strike,
    draw,release
  }
}
