import * as T from 'three'
import { dist } from '../battle.js'
import { meadow,footAt,markerHeight,thickets } from './meadow.js'
import { sprays } from './botany.js'
import { lanterns } from './lanterns.js'
import { joinery } from './joinery.js'
import {WaterGrid} from './water-grid.js'
import { wakes,rapids,spray,foamMaterial } from './rapids.js'
import { escarpment } from '../passes/escarpment.js'
import { branchFlow } from '../passes/basin.js'
import { cascade } from '../passes/cascade.js'
import { passWoods } from '../passes/woods.js'
import { stoneBridge } from '../passes/bridge.js'
import {thaw} from '../stand/thaw.js'
import {timberline} from '../stand/woods.js'
import {beacons} from '../stand/fires.js'
import {slopes} from '../stand/slopes.js'
import {gate,ropeBridge} from '../stand/bridges.js'
import {suspension} from '../stand/suspension.js'
import {standards} from '../stand/standards.js'
import {lookouts} from '../stand/lookouts.js'
import { grove } from './grove.js'
import { outcrops } from './geology.js'
import { createVillage,orchard } from '../village.js'
import { Layer,terrain,roadSections,trackDistance,animateStream,blend,ramp,tint,clamp } from '../terrain.js'

const { sin,cos,abs,min,max,floor,PI }=Math

export function valley(battle) {
  const {map, pads, roads, index}=battle
  const scene=new T.Group()
  const [vx,vz]=map.village
  const land=terrain(battle,true)
  const {ground,details,surface,rx,width,bank,roadDistance,padDist,vd,height,ao,rock,range,rnd}=land
  const {stones,columns,stride}=land
  const foot=footAt(ground,columns,stride)

  // A rippled stream and bank stones follow an independent winding spline.
  const waterY=-.69
  const wake=wakes(rx,waterY,index===1?branchFlow:null)
  const rocks=[], posts=[], eddies=[]
  for(let z=-26;z<22;z+=.42) {
    // Skip the old surface jitter so rock and foliage placement stays stable.
    for(let i=0;i<(z===-26?22:32);i++) rnd()
    for(const side of [-1,1]) {
      const x=rx(z)+side*(width(z)+range(-.24,.45))
      const r=range(.18,.67)
      let y=height(x,z)-.11
      if(roadDistance(x,z)<1.07+r) y=min(y,.1-1.28*r)
      const h=rock(x,y,z,r,tint('#626d70',range(.67,1.3)))
      if(y+h>waterY) {
        const stone={x,z,shoulder:y+.49*h,r:r*blend(.64,1,ramp(0,h,y+h-waterY)),side}
        if((z> -9 && z< -3)||(index>0&&z>2&&z<(index===2?10:9)))rocks.push(stone)
        if(y<waterY+.23) eddies.push(stone)
      }
    }
  }

  // Scatter rock shelves in the shallows, leaving the central channel clear.
  const bankSeed=land.seed
  for(let z=-19;z<17;z+=range(2.2,3.8)) {
    const side=sin(z*1.7)>0?1:-1
    const x=rx(z)+side*width(z)*range(.5,.71)
    const r=range(.35,.61)
    if(roadDistance(x,z)<1.55+r) continue
    for(let j=0;j<4;j++) {
      const px=x+(j?range(-.18,.37)*side:0)
      const pz=z+(j?range(-.54,.58):0)
      const size=r*(j?range(.36,.8):1)
      rock(px,waterY-.17*size,pz,size,tint('#535d63',range(.66,1.17)))
      eddies.push({x:px,z:pz,r:size})
    }
  }
  land.seed=bankSeed

  // Store channel coordinate, turbulence and wake deflection per vertex.
  // The fragment shader then only has to animate small surface details.
  function fillRiver(settings) {
    const cross=24,water=new WaterGrid()
    const point=water.strip(cross+1)
    const rows=index===2?380:360
    for(let j=0;j<=rows;j++) {
      const z=j<=360?-26+j*(48/360):22+(j-360)*.75, mid=rx(z), half=width(z)
      const close=eddies.concat(posts).filter(a=>abs(a.z-z)<2.2)
      for(let i=0;i<=cross;i++) {
        const u=(2*i/cross-1)*(1+.38/half)
        const x=mid+half*u
        let rush=0, push=0
        for(const a of close) {
          const r=a.r||.16
          const dz=(z-a.z)/r
          const dx=(x-a.x)/r
          const influence=clamp(1-dx*dx*.42-(dz>0?.104:.85)*dz*dz)
          const flank=Math.abs(Math.abs(dx)-.76-.15*max(dz,0))
          const wake=clamp(1.-flank*flank*1.32-(dz>0?.045:.31)*dz*dz)
          rush=max(rush,influence,.73*wake)
          push+=influence*r*clamp(dx,-1,1)
        }
        const y=waterY+(.005+.029*rush)*sin(11*x+8*z)*cos(14*z-4*x)
        point(x,y,z,u,rush,clamp(push,-.42,.42))
      }
    }
    const mat=rapids(settings,riverTime,lamps,wake,signals)
    // Keep the original shadow bias on the faceted river in Argun.
    water.mesh(scene,mat,'rapids',index===0)
  }
  const riverTime={value:0}
  const foamGeo=new T.BufferGeometry()
  const ribbon=[],edges=[]
  for(let i=0;i<=6;i++){
    const s=i/6,r=Math.sin(PI*s)**.7*.48
    for(const side of [-1,1]){
      ribbon.push((.162*sin(s*4.8)-.037)+.63*r*side,0,s-.5)
      edges.push(side,s)
    }
  }
  const tris=[]
  for(let i=0;i<12;i+=2)tris.push(i,i+2,i+1,i+1,i+2,i+3)
  foamGeo.setAttribute('position',new T.Float32BufferAttribute(ribbon,3))
  foamGeo.setAttribute('uv',new T.Float32BufferAttribute(edges,2))
  foamGeo.setIndex(tris)
  const foam=new T.InstancedMesh(foamGeo,foamMaterial(),350)
  const flow=animateStream({scene,foam,rocks,posts,waterY,riverTime,index},land)

  const cliffs=new Layer()
  if(index===1)escarpment(cliffs,land)
  const {surfaceY,ledge}=outcrops(cliffs,land,index,index===2?slopes:null)
  const woodland=index===2?timberline(land,surfaceY):index===1?passWoods(land,surfaceY):argunWoods(land,pads,surfaceY)
  for(const p of woodland){
    p.y=max(surfaceY(p.x,p.z),foot(p.x,p.z)?.y??height(p.x,p.z))-.054
    ao(p.x,p.z,min(1.62,p.h*.42),.59)
  }

  for(let i=0;i<740;i++){
    const x=range(-24,24),z=range(-14,14)
    if(roadDistance(x,z)<1.27 || padDist(x,z)<1.46 || vd(x,z)<0 || bank(x,z)<.31) continue
    const site=foot(x,z)
    if(!site||site.y>1.91||surfaceY(x,z)>site.y+.02||Math.hypot(site.x,site.z)>1.16)continue
    const y=site.y
    const s=min(range(.084,.257)+Math.pow(rnd(),3)*min(.82,y*.32+.16),padDist(x,z)-1.21,roadDistance(x,z)-1.105)
    const color=tint('#8b8b7b',range(.67,1.31))
    rock(x,y-.39*s,z,s,color)
    ao(x,z,s*1.84,.67)
    if(s>.18){
      for(let j=0;j<2;j++){
        const px=x+s*range(-1.25,1.32),pz=z+s*range(-1.2,1.2)
        const h=foot(px,pz)?.y
        if(h===undefined||padDist(px,pz)<1.38||roadDistance(px,pz)<1.16)continue
        const r=s*range(.19,.42)
        rock(px,h-.33*r,pz,r,color)
      }
    }
  }

  // Continue the road detail stream from the original maps, regardless
  // of how many new trees or flowers have been added to the terrain.
  land.seed=4293717306
  const shoreCount=stones.offset/3
  const road=new Layer(true,true),timber=new Layer(true,true)
  const arch=index?new Layer():null
  const cloth=index===2?standards():null
  const {mill,deck,bridges,approaches,fence}=layRoads(battle,land,posts,{road,timber,arch,cloth})
  const spanLights=mill.fixtures.length
  // Space the lights around both bends. Fence the shared road only once.
  if(index===1){
    const [ridge,ford]=roads
    fence(ridge,11.67,1.34,4,.54)
    fence(ridge,17.4,1.34,3,.69)
    fence(ridge,22.58,-1.34,5,-.51)
    fence(ridge,27.2,-1.34,5,.54)
    fence(ridge,33.42,1.34,4,-.78)
    fence(ridge,39.19,-1.34,4,-.52)
    fence(ford,10.75,1.34,4,-.56)
    fence(ford,14.61,-1.34,4,-.49)
  }else if(index===2){
    for(const spec of [[11.43,-1.34,4,.63],[17.92,1.34,5,.65],[23.05,-1.34,4,.63],
                       [31.66,1.34,4,.66],[37.22,1.34,5,.65]])fence(roads[0],...spec)
    fence(roads[1],6.1,1.34,4,.59)
    fence(roads[1],9.47,-1.34,4,.62)
    fence(roads[1],12.31,1.34,4,.63)
    lookouts(arch,details,land,cloth)
  }else{
    for(const path of roads)for(let d=3.5;d<path.length-3;d+=range(5,9))
      fence(path,d,rnd()<.5?1.33:-1.33)
  }

  const signals=index===2?beacons(scene):null
  const lamps=lanterns(scene,details,mill.fixtures,spanLights)
  const texture=new T.CanvasTexture(surface)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const settings={vertexColors:true,side:T.DoubleSide}
  const landMat=new T.MeshLambertMaterial({...settings,map:texture})
  const solid=new T.MeshLambertMaterial(settings)
  const mapSprays=sprays()
  for(const p of orchard){
    woodland.push({...p,x:vx+p.x*Math.sign(vx),z:vz+p.z,gold:true})
  }
  const bark=new Layer(true,true)
  const plants=grove(scene,bark,woodland,index,mapSprays)
  bark.mesh(scene,solid.clone()).name='trunks'
  const soilMap={index,foot,roadDistance,padDist,vd,bank,surfaceY}
  meadow(plants,mapSprays,soilMap)
  thickets(plants,mapSprays,soilMap,ao,woodland)
  const terrainMesh=ground.mesh(scene,landMat,false)
  terrainMesh.name="ground"
  road.mesh(scene,landMat.clone(),false).name="track"
  const rocksLayer=stones.mesh(scene,solid.clone())
  rocksLayer.name='rocks'
  cliffs.mesh(scene,solid.clone(),index>0).name="crags"
  const framing=timber.mesh(scene,solid.clone())
  framing.name='timber'
  framing.material.shadowSide=T.BackSide
  if(arch)arch.mesh(scene,solid.clone()).name='arch'
  const fine=details.mesh(scene,solid)
  fine.name='joinery'
  const crossing=deck?suspension(framing.geometry,fine.geometry,deck,bridges[1],roads[1]):null
  const wind=cloth?.finish(scene)
  const drift=index===2?thaw(scene,land,waterY,rocks):null
  const stream=time=>{
    flow(time)
    wind?.(time)
    drift?.(time)
  }
  fillRiver(settings)
  const falls=index===1?cascade(scene,waterY,riverTime,wake):null
  spray(scene,riverTime,eddies,posts,rx,width,waterY)
  const village=createVillage(2+index,true,true)
  village.root.scale.x=Math.sign(vx)
  village.root.position.set(vx,0,vz)
  scene.add(village.root)
  const chimneys=village.chimneys.map(p=>p.clone().multiply(village.root.scale).add(village.root.position))
  const groundY=roadHeight(bank,approaches,crossing)
  function setDetail(low) {
    // Drop roadside gravel before rocks that define the river banks. Keep
    // individual flowers, track markings, foundations and tree roots intact.
    rocksLayer.geometry.setDrawRange(0,low?shoreCount:Infinity)
    for(const obj of plants.children){
      const count=obj.geometry.userData.lightCount
      if(count)obj.geometry.setDrawRange(0,low?count:Infinity)
      if(obj.name==='grass')obj.count=floor(obj.instanceMatrix.count*(low?.37:1))
    }
  }
  let activePads=pads
  function heroY(x,z) {
    if (padDist(x,z)<1.19) {
      const pad=activePads.find(p=>(p.x-x)**2+(p.z-z)**2<1.19**2)
      if(pad?.tower) return .26
      if(padDist(x,z)>.88) return .19
    }
    const b=bank(x,z), d=roadDistance(x,z)
    if (d<1.08) return groundY(x,z,b)
    // Keep the surface defined even for pointer hits in the channel.
    const y=max(waterY-.34,height(x,z,b,d)+.04)
    return ledge?max(y,ledge.height(x,z)+.02):y
  }
  const markerY=markerHeight(terrainMesh,land,groundY,waterY,ledge)
  return {scene, lamps, signals, crossing, ledge, woodland, bridges, falls, riverX:rx, waterY, wake, setDetail, setPads:p=>{activePads=p}, setDusk:village.setDusk, stream, chimneys, heroY, groundY, markerY, yard:village.yard}
}

// Keep the span, ramps and footing identical across styles. Classic bakes
// all joinery into the scenery, while Cinema can flex the suspended span.
export function layRoads({index,roads,painted},land,posts,{road,timber=land.details,arch=land.details,cloth}) {
  const {details,bank,rx,width,rock,range,rnd,padDist,vd,height,roadDistance}=land
  const mill=joinery(timber,893701+index)
  let suspended
  const bridges=[]
  const approaches=[]
  const distanceToMain=roads.length>1?trackDistance([roads[0]]):null
  for(const [k,path] of roads.entries()){
    const masonry=index>0&&!k
    if(painted&&index===2&&k)suspended={boards:timber.offset,ropes:details.offset}
    let last, bridge=false
    const boards=[]
    const end=path.length
    for(const {x,z,yaw,s,i,step,deck} of roadSections(path,bank)) {
      const sx=cos(yaw),sz=-sin(yaw)
      const u=range(-.06,.06)
      const offsets=[-1.09+u,-.82+u,-.57,-.39,.39,.57,.82-u,1.09-u]
      const p=offsets.map(w=>{
        const px=x+sx*w, pz=z+sz*w
        // The middle of each lane stays above the other lane's verge.
        const lift=k?clamp((distanceToMain(px,pz)-abs(w))*.012,-.006,.006):0
        return [px,.026+lift+min(1,s/end)*.002,pz,w,s,0]
      })
      if(deck || bridge) {
        // Close both approaches against the last strip of dirt. Dark backing
        // keeps water from showing between planks on the curved ford.
        if(deck!==bridge) {
          const at=deck?s:s-step, sign=deck?1:-1
          const wet=path.at(at), dry=path.at(at-sign*step)
          const overhang=masonry?0:.129
          wet.x-=sign*overhang*sin(wet.yaw)
          wet.z-=sign*overhang*cos(wet.yaw)
          approaches.push({wet,dry,sign})
          const row=deck?last:p
          const edge=w=>[wet.x+w*cos(wet.yaw),.15,wet.z-w*sin(wet.yaw)]
          const lip=[-1.075,-.82,-.57,-.39,.39,.57,.82,1.075].map(edge)
          const edgeLayer=masonry?arch:details
          for(let j=0;j<7;j++)edgeLayer.quad(row[j],row[j+1],lip[j+1],lip[j],tint(masonry?'#ada495':'#915d37'))
          // Support the bevel of the first and last board right up to
          // the lip. On curved exits the plank narrows towards one bank.
          if(!masonry) {
            const end=path.at(at)
            const inset=w=>[end.x+w*cos(end.yaw),.134,end.z-w*sin(end.yaw)]
            const under=w=>[wet.x+w*cos(wet.yaw),.134,wet.z-w*sin(wet.yaw)]
            details.quad(under(-1.064),under(1.064),inset(1.064),inset(-1.064),tint('#58391f'))
          }
          for(const side of [-1,1]){
            const edge0=lip[side<0?0:7],end0=row[side<0?0:7]
            const low=masonry?-1.35:-.15
            edgeLayer.quad(edge0,end0,[end0[0],low,end0[2]],[edge0[0],low,edge0[2]],tint(masonry?'#8f856e':'#624228'))
          }
        } else if(!masonry) {
          const edge=v=>[v[0],.134,v[2]]
          details.quad(edge(last[0]),edge(last[7]),edge(p[7]),edge(p[0]),tint('#55331e'))
        }
      }
      if(deck) {
        rnd()
        boards.push({x,z,sx,sz,s,i})
      } else {
        if(last && !bridge) {
          for(let j=0;j<7;j++){
            const color=tint(['#b2a25f','#ce9e61','#cf9d60','#e0b779','#ce995a','#d5a467','#ada05d'][j],range(.94,1.05))
            road.quad(last[j],last[j+1],p[j+1],p[j],color)
          }
          // On a bend the centre line leaves the water before the verge.
          // Carry the abutment under the unsupported edge of the approach.
          if(painted&&masonry)for(const edge of [0,7]){
            const a=last[edge],b=p[edge]
            if(min(bank(a[0],a[2]),bank(b[0],b[2]))>.94)continue
            arch.quad(a,b,[b[0],-1.35,b[2]],[a[0],-1.35,a[2]],tint('#8f856e'))
          }
        }
        if(k && distanceToMain(x,z)<.16)break
        for(let j=0;j<5;j++) {
          const m=range(-1.07,1.07)
          const px=x+m*sx, pz=z+m*sz
          const verge=abs(m)>.77&&(!distanceToMain||roadDistance(px,pz)>.77)
          const r=range(.018,.075)*(verge ? 1.65 : .69)
          rock(px,.027,pz,r,tint(rnd()<.4?'#a57f4d':'#f2cd96',range(.75,1.14)))
        }
      }
      last=p
      bridge=deck
    }
    const lip=masonry?0:.129
    bridges.push({from:boards[0].s-lip,to:boards.at(-1).s+lip,material:masonry?'stone':'wood'})
    if(masonry) {
      stoneBridge(arch,path,boards[0].s,boards.at(-1).s,mill.fixtures)
      if(cloth)gate(arch,cloth,path,boards[0].s,boards.at(-1).s)
    }else if(index===2){
      ropeBridge(details,mill,boards,posts,land)
      if(suspended){
        suspended.endBoards=timber.offset
        suspended.endRopes=details.offset
      }
    }else mill.span(boards,{bank,posts,rx,width})
  }

  function fence(path,d,side,count=5,step=.66){
    let prev=null
    for(let i=0;i<count;i++) {
      const {x,z,yaw}=path.at(d+i*step,side)
      if(bank(x,z)<.7||padDist(x,z)<(index===1&&painted?1.52:1.58)||vd(x,z)<0||roadDistance(x,z)<1) break
      const y=height(x,z)
      mill.fence({x,y,z,yaw},prev)
      prev={x,y,z}
    }
  }
  return {mill,deck:suspended,bridges,approaches,fence}
}

export function roadHeight(bank,approaches,crossing) {
  return function groundY(x,z,b=bank(x,z)) {
    for(const {wet,dry,sign} of approaches) {
      const dx=x-wet.x, dz=z-wet.z
      if(dx*dx+dz*dz>1.3) continue
      const toDeck=-sign*(dx*sin(wet.yaw)+dz*cos(wet.yaw))
      const fromRoad=sign*((x-dry.x)*sin(dry.yaw)+(z-dry.z)*cos(dry.yaw))
      return blend(.04,.15,clamp(fromRoad/(fromRoad+toDeck)))
    }
    return b<.67?(crossing?.height(x,z)??.15):.04
  }
}

function argunWoods(land,pads,surfaceY){
  const {height,bank,roadDistance,padDist,vd,rnd,range}=land
  land.seed=3245863082
  const points=[]
  function plant(x,z,h,deciduous) {
    let y=height(x,z)
    const foot=surfaceY(x,z)
    if(foot>y+.05){
      if(foot>y+1.6 && deciduous)return
      y=foot
      h*=.68
      if(y>4.18) h*=.73
    }
    points.push({x,y:y-.06,z,h,gold:deciduous,rock:foot>y-.1})
  }
  // The gold canopies echo one another across the river and above the aul.
  for(const [x,z,h] of [[-14.15,-8.25,2.95],[8.65,-7.3,3.54],[7.54,-8.15,2.38],
                       [14.57,5.25,3.36],[13.74,6.32,1.89],[-15.72,4.76,1.9]])
    plant(x,z,h,true)
  // A taller pair in each near corner frames the view over the valley.
  for(const [x,z,h] of [[-15.15,10.6,5.04],[-14.28,12,4.2],[15.48,10.25,5.3],[13.88,11.8,4.4]])
    plant(x,z,h,false)
  for(let i=0;i<8500;i++){
    const x=range(-25,25),z=range(-16,16), b=bank(x,z)
    const road=roadDistance(x,z)
    if(road<1.6 || padDist(x,z)<1.9 || vd(x,z)<.34 || b<.62) continue
    const y=height(x,z,b,road)
    if(y>2.65 || z< -12) continue
    const grove=clamp((abs(x)-11)*.19+max(-z-5.3,z-6)*.3+sin(x*1.25+z*.7)*.36)
    if(rnd()>grove*grove*.92+.012) continue
    const h=range(1.48,3.55)*(1-.46*ramp(1.2,3.7,y))*(.62+.38*grove)
    if(road<1.6+h*.54 && roadDistance(x,z-h*.63)<road) continue
    if(points.some(p=>dist(p,{x,z})<.186*(p.h+h))) continue
    if(pads.some(p=>abs(p.x-x)<1.33 && z>p.z && z-p.z<1.12*h+.9)) continue
    plant(x,z,h,rnd()<.095)
  }

  // Compose the first view like a clearing. Keep a middle-distance
  // spruce on the bend and let the bridge have a clear silhouette.
  const woodland=[]
  for(const [x,z,h] of [[-8.74,-8.13,3.54],[-8.18,-10.5,4.35],[-9.26,-7.59,2.38],
    [-5.47,-9.6,3.35],[-4.47,-10.98,2.52],[5.41,-9.37,4.02],[6.23,-10.2,3.34],
    [-17.15,-7.89,3.98],[-12.94,11.3,8.52],[12.98,11.6,8.99],[-8.42,11.95,4.87],
    [10.92,12.69,5.55],[-17.04,3.13,3.24]]) {
    const y=max(height(x,z),surfaceY(x,z))
    if(bank(x,z)<.06 || roadDistance(x,z)<1.17)continue
    woodland.push({x,y:y-.09,z,h,gold:false})
  }
  // Trees in the shelter of the rear buttresses restore the middle distance.
  for(const [x,z,h] of [[-.35,-9.6,2.52],[2.12,-10.65,2.1],[-1.85,-11.67,2.6],[3.76,-9.77,3.55],
    [-13.03,-9.76,3.28],[-16.72,-9.74,2.52],[5.16,-11.6,2.8],[-15.17,-10.65,3.8]]){
    const y=height(x,z)
    if(surfaceY(x,z)<y+.32 && bank(x,z)>.24)woodland.push({x,y,z,h,gold:false})
  }
  const accents=woodland.slice()
  for(const [i,p] of points.entries()) {
    const {x,z,rock,y}=p
    if(i===0) {
      // A gap in the taller canopy lets the dawn sun reach the planks.
      p.x+=.12
      p.z-=.36
    }
    if(i>=6){
      if(z< -8 && x< -13 && x> -17.2 && abs(z+6.05-.78*(x+11.85))<1.38)continue
      if(z>6.36&&abs(x)<10.3&&(z<9.46||abs(x)<6.65))continue
      if(rock&&y>2.42&&cos(x*.5+z)>-.08)continue
      if(accents.some(k=>dist(k,p)<.15*(p.h+k.h)))continue
      if(z>1.3&&p.gold)p.gold=false
      if(z<-5.2&&x>-11&&x<0)p.gold=false
      if(z<-6.8&&x< -12&&p.gold&&y>1.2)p.gold=false
    }
    if(x< -15.8&&z<-2.9&&z>-6.7)continue
    if(bank(p.x,p.z)<.06)continue
    if(rock&&p.h<2.86){
      const on=surfaceY(x,z)
      const lo=min(...[[.16,0],[-.16,0],[0,.16],[0,-.16]].map(([u,v])=>
        max(surfaceY(x+u,z+v),height(x+u,z+v))))
      if(on>lo+.29)continue
    }
    if(!p.gold){
      if(z<-7.5)p.h*=1.24
      if(z>9.3)p.h*=1.08
    }
    woodland.push(p)
  }
  // These trunks sit just beyond the playable area. Their upper boughs
  // frame the river and the opening in the canopy above the bridge.
  for(const [x,z,h,dye,gold] of [
    [-11.69,12.41,7.88,0x16362a,false], [11.81,12.14,8.05,0x113528,false],
    [-7.3,12.46,5.08,0x103427,false], [9.07,12.66,4.87,0x184432,false],
    [-14.56,-8.09,3.61,0xf0971f,true],[-16.98,-9.06,2.54,0xc49136,true],
    [-18.76,-8.31,2.53,0xdb7e23,true],[-12.56,-8.32,2.14,0x245240,false],
    [6.91,-8.73,2.68,0xe8901e,true], [14.37,6.82,2.28,0xff9f22,true],
  ]){
    if(bank(x,z)<.06||roadDistance(x,z)<1.17)continue
    woodland.push({x,z,h,gold,dye})
  }
  return woodland
}
