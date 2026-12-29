import assert from 'node:assert/strict'
import test from 'node:test'
import './load-towers.js'
import {Box3,Group,Vector3} from 'three'
import {gust} from '../src/argun/wind.js'
import {maps} from '../src/campaign.js'
import {standards} from '../src/stand/standards.js'
import {createTower} from '../src/towers.js'
import {createVillage} from '../src/village.js'

test('Порыв проходит со склона через середину поля и стихает перед следующим',()=>{
  assert.equal(gust(1.48,-14,-8),1)
  assert.equal(gust(1.48,0,0),0)
  assert.equal(gust(4,0,0),1)
  assert.equal(gust(4,-14,-8),0)
  assert.equal(gust(4,12,4),0)
  assert.equal(gust(5.96,12,4),1)
  for(let i=-500;i<=500;i++){
    const time=i/30,wind=gust(time,0,0)
    assert.ok(wind>=0&&wind<=1)
    assert.ok(Math.abs(gust(time+13,0,0)-wind)<1e-12)
    assert.ok(Math.abs(gust(time+1.96,12,4)-wind)<1e-12)
    assert.ok(Math.abs(gust(time+.01,0,0)-wind)<.014)
  }
})

test('У знамён на крыше и над мостом край у древка неподвижен, перемотка возвращает те же складки',()=>{
  const tower=createTower('rifle',true)
  tower.animate(.55,0,0)
  tower.setPainted(true)
  for(const time of [.55,4.32,7.4]){
    tower.animate(time,0,0)
    const tie=new Vector3(0,-.67,0).applyQuaternion(tower.banner.quaternion)
    assert.ok(Math.hypot(tie.x,tie.z)<1e-6)
  }
  const scene=new Group(),flags=standards()
  flags.pennon(0,2,0,.861,.362)
  const update=flags.finish(scene)
  const p=scene.getObjectByName('standards').geometry.attributes.position
  const rest=p.array.slice()
  update(4.32)
  const peak=p.array.slice()
  assert.notDeepEqual(peak,rest)
  for(let i=0;i<rest.length;i+=3){
    if(Math.abs(rest[i])<.01)assert.deepEqual(peak.slice(i,i+3),rest.slice(i,i+3))
  }
  update(11)
  assert.notDeepEqual(p.array,peak)
  update(4.32)
  assert.deepEqual(p.array,peak)
})

test('На всех картах бельё закреплено сверху, гнётся во двор и не задевает жителей',()=>{
  for(const [index,map] of maps.entries()){
    const {root,setDusk,yard}=createVillage(index+2,true,true)
    const [x,z]=map.village,side=Math.sign(x)
    root.position.set(x,0,z)
    root.scale.x=side
    const p=root.getObjectByName('aul').geometry.attributes.position
    const rest=p.array.slice()
    const peak=4+.14*(x-2*side)+.07*(z+.388)+.62
    setDusk(0,peak)
    const [{start,count}]=p.updateRanges
    const strip=()=>p.array.slice(start,start+count)
    const lifted=strip(),stamp=p.version
    let pins=0,hems=0
    for(let i=start;i<start+count;i+=3){
      if(rest[i+1]>1.06){
        pins++
        assert.deepEqual(p.array.slice(i,i+3),rest.slice(i,i+3))
      }else if(rest[i+1]<.68){
        hems++
        assert.ok((p.array[i]-rest[i])*side>0)
        assert.ok(p.array[i+1]>rest[i+1]+.03)
        assert.ok(p.array[i+2]>rest[i+2]+.15)
      }
    }
    assert.ok(pins&&hems)
    setDusk(1,peak)
    assert.equal(p.version,stamp)
    const people=['water-carrier','potter'].map(name=>root.getObjectByName(name))
    const cloth=new Box3(),person=new Box3(),point=new Vector3()
    for(let frame=0;frame<=160;frame++){
      const time=frame/10
      yard(time)
      setDusk(0,time)
      root.updateMatrixWorld()
      cloth.makeEmpty()
      for(let i=start;i<start+count;i+=3)cloth.expandByPoint(point.fromArray(p.array,i))
      assert.ok(cloth.min.x> -2.748&&cloth.max.x< -1.237)
      cloth.applyMatrix4(root.matrixWorld)
      for(const actor of people)if(actor.visible){
        assert.ok(!cloth.intersectsBox(person.setFromObject(actor)),actor.name+' at '+time)
      }
    }
    setDusk(0,peak)
    assert.deepEqual(strip(),lifted)
  }
})
