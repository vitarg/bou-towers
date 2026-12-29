import * as THREE from 'three'
import { Layer, tint } from './terrain.js'
import { roofSmoke } from './argun/air.js'

// Two staggered breaks spread out from the gate. The top stone always
// comes loose before the one supporting it. One course of ten per row.
const order=[1,2,11,0,3,7,12,8,6,4,17,10,9,13,16,5,18,14,19,15]

function crumblingWall(root,material,brick,segment) {
  const [x1,z,x2,,base,height,rows]=segment
  const wall=new THREE.InstancedMesh(brick,material,order.length*3)
  wall.name='gate-wall'
  wall.castShadow=wall.receiveShadow=true
  wall.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  root.add(wall)
  const row=height/rows,width=(x2-x1)/10
  const block=new THREE.Object3D()
  const shade=new THREE.Color()
  const last=[]
  for (let i=0;i<wall.count;i++) wall.setColorAt(i,shade.setScalar(.91+.24*Math.cos(i*2.67)))
  return (time,breaches,hp) => {
    let moved=false
    wall.count=order.length
    for (const [i,id] of order.entries()) {
      const breach=breaches.find(e=>(hp-e.villageHp)*order.length>i*hp)
      const t=breach ? THREE.MathUtils.clamp((time-breach.breachTime)*1.95,0,1) : 0
      const shard=wall.count
      if (t>0) wall.count+=2
      if (last[i]===t) continue
      last[i]=t
      moved=true
      const high=id<10
      const left=id%10 ? .07*Math.sin(id*2.1) : 0
      const right=id%10===9 ? 0 : .07*Math.sin((id+1)*2.1)
      const x=x1+width*(id%10+.5)+(left+right)/2,y=base+height-row*(high?.5:1.5)
      const s=Math.sin(id*8),c=Math.cos(id*6.7)
      block.position.set(x+s*.11*t, y+(.112-y)*t+.19*4*t*(1-t), z+t*((high?.64:.32)+.085*c))
      block.rotation.set(t*(1.46+.33*c),t*s*.98,.022*c+t*.32*s)
      block.scale.set(width+right-left-.007,row-.007,high?.28:.229).multiplyScalar(1-.23*t)
      block.updateMatrix()
      wall.setMatrixAt(i,block.matrix)
      if (t>0) for (let j=0;j<2;j++) {
        block.position.set(x+(j-.5)*t*.39,y*(1-t)+.058*t+.24*4*t*(1-t),z+t*(.49+j*.36+.19*s))
        block.rotation.set(t*4.2,s+j,c+id)
        block.scale.set(.09,.072,.126).multiplyScalar(t*(.82+.25*s))
        block.updateMatrix()
        wall.setMatrixAt(shard+j,block.matrix)
      }
    }
    if (moved) {
      wall.instanceMatrix.needsUpdate=true
      wall.boundingSphere=null
    }
    return moved
  }
}

// Narrow branching seams with one pale edge where the plaster chipped.
function fractures(root,plan) {
  const layer=new Layer()
  const dark=tint(0x392722),lime=tint(0xe3c799)
  function crack(x,y,z,yaw,scale) {
    const point=(u,v)=>[x+scale*u*Math.cos(yaw),y-scale*v,z-scale*u*Math.sin(yaw)]
    function split(points) {
      for (let i=1;i<points.length;i++) {
        const [u,v,w]=points[i-1], [a,b,c]=points[i]
        layer.quad(point(u,v),point(a,b),point(a+c,b),point(u+w,v),dark)
        layer.quad(point(u+w,v),point(a+c,b),point(a+1.4*c,b),point(u+1.4*w,v),lime)
      }
    }
    split([[0,0,.051],[-.045,.16,.04],[.063,.27,.039],[-.018,.38,.032],
      [.018,.46,.028],[-.107,.64,.018],[-.07,.71,.011],[-.133,.83,0]])
    split([[.063,.27,.026],[.163,.28,.014],[.202,.39,.01],[.251,.41,0]])
  }
  crack(plan.posts[1]+.027,.567,2.492,0,.56)
  const [x,y,z,angle,,depth]=plan.houses[2]
  crack(x+(depth/2+.006)*Math.sin(angle),y+1.284,z+(depth/2+.006)*Math.cos(angle),angle,1.19)
  const mesh=layer.mesh(root,new THREE.MeshLambertMaterial({vertexColors:true}),false)
  mesh.name='cracked-plaster'
  return mesh
}

export function villageDamage(root,material,brick,plan,roofs) {
  const wall=crumblingWall(root,material,brick,plan.walls[0])
  const cracks=fractures(root,plan)
  const smoke=roofSmoke(root,roofs.map(r=>r.vent))
  const {ages,seconds}=smoke.material.uniforms
  // Sample the original breach times. Rewinding, changing scenery and
  // restarting the same chapter must all restore the matching silhouette.
  return (time,battle) => {
    const breaches=battle?.leaks??[],hp=battle?.map.hp??1
    cracks.visible=breaches[0]?.breachTime<=time
    const now=battle?.state==='lost' && time>=battle.time ? time+.6 : time
    let moved=wall(now,breaches,hp)
    seconds.value=time
    smoke.visible=false
    for (const [i,{leaf,splinters,side,threshold}] of roofs.entries()) {
      const breach=breaches.find(e=>hp-e.villageHp>=threshold*hp)
      const age=breach ? now-breach.breachTime : -1
      const amount=THREE.MathUtils.smoothstep(age,0,.48)
      ages.value.setComponent(i,age)
      if (age>0) smoke.visible=true
      splinters.visible=amount>0
      const slope=side*(i===0?.45:i===1?.32:.39)*amount
      if (leaf.rotation.z===slope) continue
      leaf.rotation.z=slope
      leaf.scale.x=1-.16*amount
      splinters.scale.setScalar(amount)
      moved=true
    }
    return moved
  }
}
