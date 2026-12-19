import {blend,tint} from '../terrain.js'

const {sin,cos}=Math

// Follow the bend at the eastern end of the ridge. Adjacent stones share
// cross sections, so the outside of the turn never opens up between them.
export function stoneBridge(layer,paving,path,start,end,lanterns) {
  const at=(u,w,y)=>{
    const {x,z}=path.at(blend(start,end,(u+1)/2),w)
    return [x,y,z]
  }
  const mortar=tint('#696866')
  const limestone=tint('#c6bcaa')
  const block=(a,b,left,right,y,hue,foot=.134)=>{
    const ring=(inset,h)=>[
      at(a+inset,left+inset,h),at(b-inset,left+inset,h),
      at(b-inset,right-inset,h),at(a+inset,right-inset,h),
    ]
    const base=ring(0,foot), top=ring(.012,y)
    const shade=hue.clone().multiplyScalar(.8)
    paving.tri(top[0],top[1],top[2],shade,hue,hue)
    paving.tri(top[0],top[2],top[3],shade,hue,shade)
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      layer.quad(base[i],base[j],top[j],top[i],hue)
    }
  }
  for(let i=0;i<10;i++) {
    const a=i/5-1, b=(i+1)/5-1
    const joints=i%2 ? [-.91,-.36,.27,.91] : [-.91,-.65,-.04,.59,.91]
    for(let j=1;j<joints.length;j++) {
      block(a,b,joints[j-1],joints[j],.15,tint('#dfdacd',.94+.16*sin(i*7+j*4)))
    }
    for(const side of [-1,1]) {
      const cap=i===0 || i===9
      block(a,b,side-.09,side+.09,cap?.41:.31,cap?limestone:tint('#bfb7a8',.94+.12*cos(i*4)))
      if(!lanterns)continue
      if(cap){
        block(a,b,side-.139,side+.139,.52,limestone,.39)
        block(a-.012,b+.012,side-.173,side+.173,.596,tint('#ddd0b6'),.51)
        if((i===0)===(side>0))lanterns.push(at((a+b)*.5,side,.6))
      }else{
        block(a,b,side-.108,side+.108,.36+.011*sin(i*3),tint('#dfd1b3'),.294)
      }
      // A broken string course and small ashlar blocks above the haunches.
      block(a,b,side-.106,side+.106,.134,tint('#9a917d',.94+.13*sin(i*7)),.044)
      if(i<3||i>6) {
        const rows=i===0||i===9?5:i===1||i===8?3:1
        for(let j=0;j<rows;j++){
          const y=.047-j*.179
          block(a,b,side-.043,side+.073,y,tint('#a39983',.85+.22*cos(i*3+j*5)),y-.181)
        }
      }
    }
  }

  // The vault rises under the level paving. The outer ends of the wedges
  // fan out towards the banks, with a projecting keystone at the crown.
  const inner=(u,w)=>at(u*.82,w,-.16-1.08*u*u)
  const outer=(u,w)=>at(u,w,.1-.94*u*u)
  for(let i=0;i<11;i++) {
    const a=2*i/11-1, b=2*(i+1)/11-1
    layer.quad(inner(a,-1.04),inner(b,-1.04),inner(b,1.04),inner(a,1.04),mortar)
    for(const side of [-1,1]) {
      const w=side*1.04
      layer.quad(inner(a,w),inner(b,w),at(b,w,.136),at(a,w,.136),mortar)
      const face=(a,b,w)=>[inner(a,w),inner(b,w),outer(b,w),outer(a,w)]
      const base=face(a,b,w)
      const front=face(a+.009,b-.009,side*(i===5?1.18:1.13))
      const hue=i===5?tint('#f1d395'):tint('#cfc4af',.84+.23*sin(i*4))
      if(lanterns){
        const edge=face(a+.016,b-.016,side*(i===5?1.204:1.152))
        const rim=hue.clone().multiplyScalar(1.19)
        for(let j=0;j<4;j++) {
          const k=(j+1)%4
          layer.quad(front[j],front[k],edge[k],edge[j],rim)
        }
        layer.quad(...edge,hue)
      }else layer.quad(...front,hue)
      for(let j=0;j<4;j++) {
        const k=(j+1)%4
        layer.quad(base[j],base[k],front[k],front[j],hue)
      }
    }
  }
}
