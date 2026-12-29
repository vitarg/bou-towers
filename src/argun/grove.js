import * as T from 'three'
import { model } from '../models.js'
import { plantMaterial, sprays } from './botany.js'

const {PI,floor}=Math

export function grove(parent,wood,points,index,map=sprays()){
  const forest=new T.Group()
  forest.name='forest'
  const fir=plantMaterial(map,0x457364),birch=plantMaterial(map,0xe8a344)
  const shapes=Array.from({length:8},()=>[])
  let seed=54765+index
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(const p of points) {
    const variant=p.gold?5+floor(rand()*3):floor(rand()*5)
    shapes[variant].push(p)
  }
  for(const [variant,trees] of shapes.entries()){
    if(!trees.length)continue
    const gold=variant>=5
    const key=gold?'woods-birch-'+(variant-5):'woods-cedar-'+variant
    const trunk=model(key+'-bark')
    // Each map controls its own draw range. The first half contains the
    // leader and every branch level, the second fills in the gaps.
    const geo=model(key).clone()
    geo.userData.lightCount=geo.attributes.position.count/2
    const inst=new T.InstancedMesh(geo,gold?birch:fir,trees.length)
    inst.name='boughs'
    const pale=new T.Color(gold?'#ffbd21':'#688149')
    const dark=new T.Color(gold?'#df6d0f':'#163e32')
    for(let i=0;i<trees.length;i++) {
      const {x,y,z,h}=trees[i]
      const mat=new T.Matrix4().makeRotationY(rand()*2*PI)
      const size=h*(.84+rand()*.28)
      mat.scale(new T.Vector3(size,h,size)).setPosition(x,y,z)
      inst.setMatrixAt(i,mat)
      const tint=dark.clone().lerp(pale,gold?.34+.66*rand():.04+rand()**2*.46)
      if(trees[i].dye)tint.setHex(trees[i].dye)
      inst.setColorAt(i,tint.multiplyScalar(.79+.49*rand()))
      wood.stamp(trunk,mat,null,true)
    }
    inst.castShadow=inst.receiveShadow=true
    forest.add(inst)
  }
  parent.add(forest)
  return forest
}
