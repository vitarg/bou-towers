import assert from 'node:assert/strict'
import test from 'node:test'
import {Color,OrthographicCamera,ShaderLib} from 'three'
import {createLandscape} from '../src/aul/landscape.js'
import {underSky} from '../src/aul/atmosphere.js'
import {createSites,height} from '../src/aul/map.js'
import {trackingCamera} from '../src/aul/camera.js'
import {riverFlow} from '../src/aul/river.js'
import {paint} from '../src/argun/surfaces.js'
import {model} from '../src/models.js'

const scene=createLandscape()
const ground=scene.getObjectByName('ground')
const ridges=scene.getObjectByName('ridges')
const grass=scene.getObjectByName('grass')

function compile(mesh){
  const {material}=mesh
  const shader={...ShaderLib[material.isMeshPhysicalMaterial?'physical':'standard'],uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

test('Земля, скалы и трава аула сохраняют три отрисовки и общий атлас рельефа',()=>{
  assert.deepEqual(scene.children,[ground,ridges,grass])
  for(const [mesh,labels] of [[ground,[0,1,2]],[ridges,[-1,0,1,2,3,4,8]],[grass,[-2,-1,0]]]){
    const {position,paintLayer}=mesh.geometry.attributes
    assert.ok(mesh.material.isMeshStandardMaterial)
    assert.equal(mesh.geometry.groups.length,0)
    assert.equal(position.count,paintLayer.count)
    assert.deepEqual(new Set(paintLayer.array),new Set(labels))
    for(let i=0;i<paintLayer.count;i+=3){
      assert.equal(paintLayer.getX(i),paintLayer.getX(i+1))
      assert.equal(paintLayer.getX(i),paintLayer.getX(i+2))
    }
    const {uniforms,fragmentShader}=compile(mesh)
    assert.equal(uniforms.microAtlas,paint.microAtlas)
    assert.equal(uniforms.surfaceWeather,paint.climate)
    assert.match(fragmentShader,/micro\.a/)
    if(mesh!==ridges)assert.equal(uniforms.seconds,paint.breeze)
  }
  assert.ok(ridges.castShadow&&!grass.castShadow&&!ground.castShadow)
})

test('Облака не заменяют рельеф, слой течения и рисунок травы',()=>{
  for(const mesh of createLandscape().children){
    underSky(mesh.material)
    const {fragmentShader,uniforms}=compile(mesh)
    assert.equal(uniforms.cloudLayer,paint.cloudLayer)
    assert.equal(uniforms.field,paint.field)
    assert.equal(uniforms.microAtlas,paint.microAtlas)
    assert.equal(fragmentShader.match(/float cloudCover=/g).length,1)
    if(mesh.name==='ground')assert.ok(uniforms.shore)
    if(mesh.name==='grass')assert.ok(uniforms.filaments)
  }
})

test('У колодца кувшин глиняный, фрукты не получают фактуру корзины',()=>{
  const {paintLayer,color}=ridges.geometry.attributes
  const rgb=new Color()
  let fruit=0,clay=0
  for(let i=0;i<paintLayer.count;i++){
    if(paintLayer.getX(i)===8)clay++
    // The exported model carries a different light gain per facet.
    if(rgb.fromBufferAttribute(color,i).getHex()!==0xc95323)continue
    assert.equal(paintLayer.getX(i),-1)
    fruit++
  }
  assert.ok(fruit>0)
  assert.equal(clay,model('aul-ewer').attributes.position.count)
})

test('В силуэт гор входят только десять дальних уступов, без ближних деревьев и оград',()=>{
  const {ridgeCount}=ridges.geometry.userData
  const {position,paintLayer}=ridges.geometry.attributes
  let count=0
  for(let i=0;i<10;i++)count+=model('peaks-spur-'+i%5).attributes.position.count
  assert.equal(ridgeCount,count)
  assert.ok(count<position.count)
  assert.ok(paintLayer.array.subarray(0,count).every(layer=>layer===2))
})

test('Ближний лесной склон не загибается поверх себя на игровой камере',()=>{
  const {position,normal}=ground.geometry.attributes
  const camera=new OrthographicCamera(),tracking=trackingCamera(camera)
  tracking.wheel(-160)
  tracking.wheel(-160)
  tracking.frame({hero:{x:1,z:5,speed:0,yaw:0},phase:'day',time:0},1.6,0,true)
  const ray=camera.getWorldDirection(camera.position.clone())
  let triangles=0
  for(let i=0;i<position.count;i+=3){
    if(position.getZ(i)<10.3||Math.abs(position.getX(i))>15.4)continue
    assert.ok(normal.getY(i)*ray.y+normal.getZ(i)*ray.z<0)
    triangles++
  }
  assert.ok(triangles>0)
})

test('Струи водопада ударяют на разных глубинах, брызги летят в обе стороны и не долетают до дороги',()=>{
  const {paintLayer,position,strata}=grass.geometry.attributes
  const impacts=[],rates=[],upstream=[]
  for(let i=0;i<position.count&&paintLayer.getX(i)===-2;i++){
    if(strata.getZ(i)>0&&position.getZ(i)<0)upstream.push(strata.getY(i))
    if(strata.getY(i)!==1)continue
    impacts.push(position.getZ(i))
    rates.push(strata.getZ(i))
  }
  assert.ok(Math.max(...impacts)-Math.min(...impacts)>.65)
  assert.ok(Math.max(...rates)-Math.min(...rates)>.1)
  assert.ok(upstream.length>0&&upstream.every(t=>t<0))
  const {update}=scene.userData
  update(0)
  const drops=position.updateRanges[0].count/3
  const initial=position.array.slice(0,drops*3)
  update(.03)
  let left=0,right=0,rising=0,falling=0
  for(let i=0;i<drops;i+=3){
    const dx=position.getX(i)-initial[i*3],dy=position.getY(i)-initial[i*3+1]
    if(Math.abs(dx)>.15)continue // A droplet has restarted its arc.
    if(dx<-.01)left++
    if(dx>.01)right++
    if(dy>.01)rising++
    if(dy<-.01)falling++
    assert.ok(position.getZ(i)<3.9)
  }
  update(0)
  assert.ok(left&&right&&rising&&falling)
})

test('Течение не обрывается на повороте, брод лежит на дороге, а заводь у мельницы ровная',()=>{
  const {position,strata}=ground.geometry.attributes
  let ford=0,pool=0,shore=0
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i),y=position.getY(i)
    const water=strata.getX(i)
    assert.ok(water>=0&&water<=1)
    if(water>0&&water<1)shore++
    if(Math.abs(x+7)<.68&&Math.abs(z-5)<.74){
      ford++
      assert.equal(water,1)
      assert.ok(Math.abs(height(x,z)-y)<1e-6)
    }
    if(Math.abs(x-1)<.8&&Math.abs(z-8.3)<.65){
      pool++
      assert.equal(water,1)
      assert.ok(Math.abs(y+.1)<1e-6)
    }
    if(water>0){
      const j=i%3===2?i-2:i+1
      // Outside the village the grid is coarser. Even the inside of the
      // bend must span less than two edge lengths in current space.
      const edge=Math.hypot(x-position.getX(j),z-position.getZ(j))
      const arc=Math.hypot(strata.getY(i)-strata.getY(j),strata.getZ(i)-strata.getZ(j))
      assert.ok(arc<2*edge)
    }
  }
  assert.ok(ford>0&&pool>0&&shore>0)
  const {uniforms,fragmentShader}=compile(ground)
  assert.equal(uniforms.field,paint.field)
  assert.match(fragmentShader,/material\.ior = mix\(ior,1\.333,cover\)/)
  const ripple=fragmentShader.indexOf('normal=normalize(mix(normal,ripple,cover))')
  assert.ok(ripple>=0&&ripple<fragmentShader.indexOf('#include <lights_fragment_begin>'))
})

test('Всплески на броде следуют за конём, пауза и повторный бой не добавляют следов',()=>{
  const game={sites:createSites(),hero:{x:1,z:5,speed:5,yaw:-Math.PI/2}}
  const {flow}=scene.userData
  const {pace,rider,steps,contact}=compile(ground).uniforms
  const spray=compile(grass).uniforms
  assert.equal(spray.pace,pace)
  assert.equal(spray.rider,rider)
  const prints=()=>steps.value.filter(point=>point.z>=0)
  flow(game,2)
  assert.equal(prints().length,0)
  assert.equal(pace.value,0)
  game.hero.x=-6.4
  flow(game,3)
  flow(game,3)
  assert.equal(prints().length,1)
  assert.equal(pace.value,1)
  assert.equal(contact.value.x,height(-6.83,5))
  assert.equal(contact.value.z,-.1)
  game.hero.x=-7.4
  flow(game,3.2)
  assert.deepEqual(prints().map(p=>p.x),[-6.4,-7.4])
  game.hero.speed=0
  flow(game,3.5)
  assert.equal(pace.value,0)
  assert.equal(prints().length,2)
  flow(game,0)
  assert.equal(prints().length,0)
})

test('Воронка и брызги под колесом включаются только у целой построенной мельницы',()=>{
  const game={sites:createSites(),hero:{x:8,z:0,speed:0,yaw:0}}
  const mill=game.sites.find(s=>s.kind==='mill')
  const {wheel}=compile(ground).uniforms
  assert.equal(compile(grass).uniforms.wheel,wheel)
  scene.userData.flow(game,0)
  assert.equal(wheel.value.z,0)
  mill.built=true
  mill.hp=mill.maxHp
  scene.userData.flow(game,1)
  assert.deepEqual(wheel.value.toArray(),[mill.x-.16,mill.z+1.13,1])
  mill.hp=0
  scene.userData.flow(game,2)
  assert.equal(wheel.value.z,0)
})

test('След за камнем поворачивает вместе с руслом, отражение тянется к камере',()=>{
  const {rock,uniforms}=riverFlow(()=>0)
  rock(-7,4,.3,.8)
  rock(1,8,.3,.8)
  const {data,width}=uniforms.shore.value.image
  const sample=(x,z,channel)=>data[2*(Math.floor(z*24)*width+Math.floor((x+10)*24))+channel]
  assert.ok(sample(-7,4.5,1)>sample(-7,3.5,1))
  assert.ok(sample(1.5,8,1)>sample(.5,8,1))
  assert.ok(sample(1,8.65,0)>sample(1,7.35,0))
})
