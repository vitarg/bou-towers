import * as T from 'three'
import {Layer,tint} from '../terrain.js'

const {sin,cos,abs,PI}=Math

// Plates cling to the quiet edges. A few sheared-off fragments follow
// the fastest water, turning in the bend, clear of the bridge piers.
export function thaw(scene,land,y,rocks){
  const {rx,width,roadDistance}=land
  let seed=38155
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const frost=tint('#e6f9ff',1.14),blue=tint('#5cabb7'),shard=tint('#acdce0')
  function plate(layer,x,z,r,d,h,turn,level){
    const points=[]
    for(let i=0;i<8;i++){
      const a=i*PI/4+rand()*.162
      const u=cos(a)*r*(.73+.47*rand()),v=sin(a)*d*(.66+.49*rand())
      points.push([x+u*cos(turn)+v*sin(turn),z+v*cos(turn)-u*sin(turn)])
    }
    const cap=(p,u)=>[x+(p[0]-x)*u,level+h+(1-u)*.13*h,z+(p[1]-z)*u]
    const base=([a,b])=>[a,level-h*.63,b]
    for(let k=0;k<8;k++){
      const a=points[k],b=points[(k+1)%8]
      const f=cap(a,1),g=cap(b,1),p=cap(a,.77),q=cap(b,.77)
      layer.tri(base(a),f,base(b),blue,shard,blue)
      layer.tri(base(b),f,g,blue,shard,shard)
      layer.quad(f,p,q,g,frost)
      layer.tri(p,[x,level+h*1.12,z],q,shard,frost,shard)
    }
  }
  const bank=new Layer()
  for(let z=-19;z<20;z+=.29+rand()*.41)for(const side of [-1,1]){
    const x=rx(z)+side*(width(z)-.16)
    if(roadDistance(x,z)<1.9||sin(z*1.83+side*2.7)+sin(z*.72+side)>.18)continue
    for(let i=0;i<3;i++){
      const s=.12+rand()*.24
      plate(bank,x+.28*(rand()-.5),z+rand()*.34,s,s*(.63+rand()),.035+.045*rand(),rand()*2,y)
    }
  }
  for(const p of rocks){
    if(roadDistance(p.x,p.z)<1.53||p.r<.36||rand()>.42)continue
    // The lip starts *inside* the same rock that produced the wake.
    // Neighbouring wedges share their edge and cradle a taper at the seam.
    const level=Math.min(p.shoulder,y+.39)
    if(level<y+.126)continue
    let prev
    for(let i=-3;i<=3;i++){
      const u=i/3,z=p.z+u*p.r*.54
      const x=p.x-p.side*p.r*(.99-u*u*.33+rand()*.07)
      const top=level-.048*abs(u)+.034*rand()
      const root=[p.x,p.shoulder,z],cap=[x,top,z],base=[x,top-.052,z]
      if(prev){
        bank.quad(prev.root,root,cap,prev.cap,frost)
        bank.tri(prev.cap,cap,prev.base,frost,frost,shard)
        bank.tri(prev.base,cap,base,shard,frost,shard)
        bank.quad(prev.base,base,root,prev.root,blue)
      }
      prev={root,cap,base}
      if(abs(i)===3){
        bank.tri(root,base,cap,shard)
        continue
      }
      const r=.021+rand()*.022,stem=x+p.side*.038
      const tip=[stem,top-.109-rand()*.241,z]
      const rim=a=>[stem+r*cos(a),top-.023,z+r*sin(a)]
      for(let j=0;j<5;j++)bank.tri(rim(j*PI*.4),tip,rim((j+1)*PI*.4),frost,blue,shard)
    }
  }
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  bank.mesh(scene,mat,false).name='glaze'
  const floe=new Layer()
  plate(floe,0,0,.18,.27,.057,0,0)
  plate(floe,-.096,.284,.063,.071,.043,0,0)
  plate(floe,.163,.144,.04,.063,.035,.43,0)
  const count=21
  const ice=new T.InstancedMesh(floe.geometry(),mat,count)
  ice.instanceMatrix.setUsage(T.DynamicDrawUsage)
  ice.name='drift'
  ice.frustumCulled=false
  ice.receiveShadow=true
  scene.add(ice)
  const m=new T.Matrix4(),size=new T.Vector3()
  let previous
  return time=>{
    if(previous===time)return
    previous=time
    for(let i=0;i<count;i++){
      const z=(41.3+time*1.45+i*(40/count)+.59*sin(i*8.46))%40-20
      const sway=sin(i*4.34+z*.44)
      const x=rx(z)+(.207*sway+.123*cos(i*3.1))*(width(z)-.72)
      const scale=(.57+.38*cos(i*8.44))*(.91+.14*abs(sway))
      const angle=Math.atan((rx(z+.1)-rx(z-.1))*5)+i+sway
      m.makeRotationY(angle).scale(size.setScalar(scale)).setPosition(x,y+.017*sin(time*4.1+i)+.021,z)
      ice.setMatrixAt(i,m)
    }
    ice.instanceMatrix.needsUpdate=true
  }
}
