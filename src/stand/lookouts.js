import {tint} from '../terrain.js'

// In the order in which the warning travels, from the river to the village.
// Height is the level of the hearth, measured from the road.
export const watch=[
  [17.16,-.81,4.23,1.68],
  [15.61,-10.07,3.28,1.13],
  [8.28,-8.92,2.56,1.12],
  [3.41,-9.24,3.07,1.62],
  [-1.11,-9.66,2.81,1.14],
  [-7.06,-9.15,3.27,1.42],
  [-16.97,-1.56,3.02,1.26],
]
const {sin,cos,PI}=Math

// The watchmen stand on the upper face of the capstone, in the same
// coordinates as the gaps between the corner merlons.
export function watchDeck(id){
  const [x,z,y,w]=watch[id]
  const angle=.13+sin(id*4.52)*.32
  const deck=y-w*.22
  return {x,z,y,w,angle,deck,top:deck+w*.049}
}

// Battered stone walls, an overhanging parapet borne on corbels and an
// open iron basket. All seven hearths share the existing stone and oak draws.
export function lookouts(stone,wood,mill,land,cloth){
  const iron=tint('#49382c'),oxide=tint('#955832'),soot=tint('#241c19')
  const log=tint('#623723'),limestone=tint('#e0cb9c'),slate=tint('#7a6a55')
  let seed=8658150
  const roll=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(const id of watch.keys()){
    const {x,z,y,w,angle,deck}=watchDeck(id)
    function box(a,b,c,dx,h,dz,col,turn=0){
      const theta=angle+turn
      stone.box(x+a*cos(theta)+c*sin(theta),b,z+c*cos(theta)-a*sin(theta),dx,h,dz,theta,col)
    }
    const corners=[-1,1].flatMap(a=>[-1,1].map(b=>land.height(x+a*w*.53,z+b*w*.53)))
    const base=Math.min(land.height(x,z),...corners)
    land.ao(x,z,w*1.21,.91)
    const roof=w*.833
    const rows=Math.max(2,Math.ceil((deck-base+.48)/.225))
    const rise=(deck-base+.48)/rows
    box(0,(deck+base-.48)*.5,0,w*.727,deck-base+.48,w*.727,slate)
    for(let i=0;i<rows;i++){
      const span=w*(.78+.249*(1-i/rows))
      const h=deck-(rows-i-.5)*rise
      for(let j=0;j<4;j++){
        const turn=j*PI/2
        const n=(w>1.3?3:2)+i%2
        const cut=span/n
        for(let l=0;l<n;l++){
          const col=tint(roll()<.54?'#ad9270':'#b99f7b',(.8+.34*roll())*(.73+.27*i/rows))
          box((l+.5)*cut-span*.5,h,span*.5-.092+.013*roll(),cut-.009,rise-.009,.18,col,turn)
        }
        if(i===rows-4||i===rows-5)box(.17*w,h,span*.5+.011,.06*w,rise,.013,soot,turn)
      }
    }
    box(0,deck-.12,0,w*.89,.088,w*.89,limestone)
    for(let i=0;i<4;i++){
      const turn=i*PI/2
      for(const f of [-.32,-.13,.13,.32]){
        box(f*roof,deck-.145*w,.408*w,.092*w,.18*w,.11*w,slate,turn)
        box(f*roof,deck-.075*w,.444*w,.108*w,.104*w,.169*w,limestone,turn)
      }
      for(const f of [-.37,.37]){
        box(f*w,deck+.072*w,.448*w,.225*w,.165*w,.125*w,tint('#c3a887'),turn)
        box(f*w,deck+.17*w,.448*w,.234*w,.045*w,.153*w,limestone,turn)
      }
      const theta=angle+turn,nx=x+sin(theta)*.461*w,nz=z+cos(theta)*.461*w
      if(i===0||i===3){
        const edge=k=>[nx+k*cos(theta),deck-.22*w,nz-k*sin(theta)]
        mill.beam(edge(-.309*w),edge(.309*w),.05,.05,log)
        cloth.banner(nx,deck-.206*w,nz,theta,.44*w,Math.min(1.69,w*1.13))
      }
    }
    box(0,deck,0,w*1.042,w*.098,w*1.042,limestone)
    box(0,deck-.066*w,0,w*.962,.063*w,w*.962,slate)
    // An openwork basket with a solid bed of crossed logs. Two offset hoops
    // catch the light even when the viewer is looking down into the fire.
    const point=(a,r,h)=>[x+w*r*cos(a),y+w*h,z+w*r*sin(a)]
    for(let n=0;n<10;n++){
      const a=n*PI/5,b=a+PI/5
      const color=n%2?iron:oxide
      wood.tri(point(a,.238,-.107),[x,y-.109*w,z],point(b,.238,-.107),soot)
      for(const [s,t,r] of [[-.11,-.075,.23],[.034,.067,.296]]){
        wood.quad(point(a,r,s),point(b,r,s),point(b,r+.014,t),point(a,r+.014,t),color)
        wood.quad(point(a,r+.014,t),point(b,r+.014,t),point(b,r-.007,t),point(a,r-.007,t),oxide)
      }
      wood.quad(point(a-.067,.223,-.135),point(a+.067,.223,-.135),
                point(a+.058,.307,.077),point(a-.058,.307,.077),iron)
      if(n%2===0)wood.box(x+cos(a)*w*.159,deck+.081*w,z+sin(a)*w*.159,.058*w,.135*w,.058*w,-a,iron)
    }
    for(let i=0;i<3;i++)for(let j=-1;j<2;j++){
      const a=i*PI*.52+.15,offset=j*w*.115
      wood.box(x+offset*sin(a),y+(.062*i-.079)*w,z+offset*cos(a),w*(.43+.03*roll()),.072*w,.093*w,a,log)
    }
  }
}
