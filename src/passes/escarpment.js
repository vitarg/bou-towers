import {tint} from '../terrain.js'
import {axis,reach,elevation} from './basin.js'

const {min,max,sin,cos}=Math

// Beds of jointed slate cut back by the falls. The front edges are staggered
// both across the face and vertically. A thin fractured rim catches the light.
export function escarpment(layer,land){
  const {range,rnd,height,bank,roadDistance,padDist,ao}=land
  land.seed=13786279
  const shale=tint(0x364554),quartz=tint(0x909897),earth=tint(0x77734d)
  const rim=[[-.94,-.44],[-.44,-1],[.69,-.88],[1,-.36],[.88,.5],[.38,.94],[-.41,.97],[-.88,.64]]
  function buttress(x,z,r,d,y,low,lean=0,tilt=0,angle=0) {
    const diff=y-low
    const cap=min(diff*.2,.36,r*.29),drop=range(.34,.72)
    const s=sin(angle),c=cos(angle)
    const shift=range(-.17,.085)*d
    const ring=rim.map(([u,v])=>{
      const a=u*range(.87,1.1),b=v*range(.88,1.08)
      const dx=a*r*c-b*d*s,dz=a*r*s+b*d*c
      const top=y+tilt*a+range(-.34,.4)*cap
      const p=(w,h)=>[x+dx*w+lean*h,low+(top-low)*h,z+dz*w+shift*h]
      return [p(1.06,0),p(range(.95,1.03),drop),p(.97,1-cap/diff),p(range(.57,.91),1)]
    })
    const dye=shale.clone().lerp(quartz,range(.12,.49))
    const bright=dye.clone().lerp(earth,rnd()*.54).multiplyScalar(1.43)
    const deep=dye.clone().multiplyScalar(.36)
    const center=[x+lean,y+.37*cap,z+shift]
    for(const [i,a] of ring.entries()) {
      const b=ring[(i+1)%ring.length]
      const raw=dye.clone().multiplyScalar(range(.52,1.3))
      for(let j=0;j<3;j++){
        const lo=j?raw:deep,hi=j<2?raw:bright
        layer.tri(a[j],a[j+1],b[j],lo,hi,lo)
        layer.tri(b[j],a[j+1],b[j+1],lo,hi,hi)
      }
      layer.tri(a[3],center,b[3],bright)
    }
  }

  // The headstream divides round a tooth, takes one free drop on the left
  // and a second step on the right, then reunites in the plunge pool.
  function ledge(x,z,r,d,y,lean,tilt,angle){
    // The accessible bank ends at z=-8. Keep the tall rock faces behind it,
    // including loose fragments whose centres sit forward of the main ledge.
    const edge=-8.14-1.19*(d+Math.abs(sin(angle))*r)
    buttress(x,min(z,edge),r,d,elevation*y,-1.95,lean,tilt,angle)
  }
  ledge(-2.66,-14.5,2.38,1.8,6.17,.2,.08,.05)
  ledge(-2.56,-17.35,4.15,2.52,10.45,-1.7,-.87,-.37)
  ledge(-3.35,-12.99,.64,.91,6.75,-.22,.54,-.07)
  ledge(-1.17,-13.02,.52,.71,6.45,.11,.4,.32)
  ledge(-2.83,-11.87,2.05,1.87,4.27,.13,-.11,-.03)
  ledge(-.72,-11.02,1.61,1.63,2.03,-.08,-.09,.16)
  ledge(-1.36,-10.72,.45,.77,4.65,.05,-.16,.27)
  ledge(-3.73,-10.18,.56,.52,3.8,.26,.38,-.16)
  ledge(.62,-10.42,.79,.53,2.52,.1,-.27,.16)
  ledge(-1.81,-9.69,.57,.54,1.43,.2,.26,-.24)
  ledge(-3.8,-9.52,.83,.76,1.2,-.26,-.26,.27)
  ledge(-4.49,-10.72,1.07,1.08,3.54,.02,.56,.67)
  ledge(-2.11,-9.17,.43,.58,.35,.17,.03,-.33)
  ledge(-1.3,-9.26,.41,.5,.75,.12,.19,.27)
  ledge(-1.32,-10.75,.71,.86,3.54,.48,-.64,.32)
  ledge(-.75,-10.55,1.04,.99,1.95,-.31,-.42,.41)
  ledge(.18,-9.89,.59,.63,2.51,.1,.4,.12)
  ledge(-2.32,-11.04,.65,.79,4.16,.43,-.1,.18)
  ledge(-2.76,-12.04,.88,.84,4.41,-.49,-.13,.14)
  ledge(-2.61,-10.72,1.07,.59,4.18,-.07,-.04,.02)
  ledge(-.72,-9.61,.64,.27,1.94,.04,.034,.051)
  ledge(-2.36,-16.4,1.75,1.07,8.48,.93,-.42,-.19)
  ledge(-3.76,-13.75,.61,.88,7.65,.36,-.37,.32)
  ledge(-1.28,-13.44,.43,.84,7.21,-.087,.41,-.32)
  const walls=[
    [-6.88,-14.5,2.62,2.63,8.35,-1.52,1.24,.19],
    [-4.84,-13,1.76,1.92,8.95,-.85,.62,.23],
    [-4.77,-11.46,1.48,1.57,5.87,-.74,1.1,.19],
    [-5.62,-9.86,1.28,.58,2.87,-.48,.5,.18],
    [-6.78,-11.22,1.73,1.27,4.14,-1.19,.47,.12],
    [-8.71,-11.32,1.55,1.17,2.2,-.89,-.66,-.1],
    [-.3,-13.02,1.53,1.97,7.4,.89,-.9,-.35],
    [1.52,-12.1,1.39,1.58,5.3,.57,-.54,-.26],
    [2.09,-10.13,1.62,1.65,4.35,1.08,-.93,-.34],
    [4.05,-10.88,1.52,1.27,3.46,.65,.59,-.3],
    [1.84,-8.51,.91,1.03,1.86,.38,-.49,-.38],
    [5.65,-9.57,1.38,1.41,2.43,.48,-.41,.28],
    [2.57,-15.58,2.41,2.31,9.42,.87,-1.28,-.35],
  ]
  for(const [x,z,r,d,y,lean,tilt,angle] of walls) {
    ledge(x,z,r,d,y,lean,tilt,angle)
    for(let i=0;i<15;i++){
      const side=range(-1.06,1.06)
      const px=x+r*side,pz=z+range(.56,1.05)*d
      const scale=range(.11,.47)
      if(bank(px,pz)<.18)continue
      const h=y*range(.21,.91)
      ledge(px,pz,scale*r,scale*d,h,lean*h/y,range(.1,.34)*tilt,angle+range(-.2,.2))
    }
  }
  // Split ledges overhang the pool by only a little. Avoid the water itself.
  for(let i=0;i<43;i++){
    const x=range(-9.85,4.13),z=range(-8.2,-6.62)
    const d=min(bank(x,z),roadDistance(x,z)-1.12,padDist(x,z)-1.22)
    if(d<.09)continue
    const r=min(d,range(.12,.61))
    const y=height(x,z)
    buttress(x,z,r,r*.79,y+range(.53,.98)*r,y-r*1.52,.026,.13*r,range(-1,1))
    ao(x,z,r*1.84,.49)
  }
  for(const side of [-1,1]){
    for(let x=-11.47;x<1.42;x+=range(.21,.48)){
      const z=axis(x)+side*(reach(x)+range(-.28,.21))
      if(side<0&&x> -4&&x<1.1)continue
      const r=range(.13,.5)
      const y=height(x,z)
      buttress(x,z,r,r*.76,max(-.65,y)+r*range(.5,1.06),-1.6,.04,.16*r,range(-1,1))
    }
  }
}
