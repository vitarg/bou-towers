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
  return {x,z,y,w,angle,deck,top:deck+w*.052}
}

// Fit each course to the same taper, including the mortar at the corners.
// The front of a stone stands proud of its bed, with a chipped, sunlit lip.
function wall(stone,face,w,foot,deck,slit,roll){
  const rows=Math.max(2,Math.ceil((deck-foot)/.225))
  const at=(u,row,d=0)=>{
    const r=w*(.491-.135*row/rows)
    return face(u*r,foot+(deck-foot)*row/rows,r+d)
  }
  stone.quad(at(-1,0),at(1,0),at(1,rows),at(-1,rows),tint('#635348'))
  for(let i=0;i<rows;i++){
    const opening=slit&&(i===rows-4||i===rows-5)
    const lintel=slit&&i===rows-3
    const n=(w>1.3?3:2)+i%2
    const cuts=opening?[-1,-.101,.101,1]:lintel?[-1,-.39,.39,1]:
      Array.from({length:n+1},(_,k)=>k===0||k===n?2*k/n-1:2*k/n-1+.15*(roll()-.5))
    for(let j=1;j<cuts.length;j++){
      const a=cuts[j-1],b=cuts[j]
      if(opening&&j===2){
        stone.quad(at(a,i,.003),at(b,i,.003),at(b,i+1,.003),at(a,i+1,.003),tint('#261f1d'))
        continue
      }
      const edge=j===1||j===cuts.length-1
      const tone=(.65+.35*i/rows)*(.89+.22*roll())
      const color=lintel&&j===2?'#e7c698':edge&&i%2?'#ceb08a':roll()<.5?'#b79875':'#bfa786'
      const shade=tint(color,tone*.73),warm=tint(color,tone*1.1)
      const d=.011+.012*roll(),chip=.018+.035*roll()
      const p=at(a+.018,i+.038,d),q=at(b-.018,i+.038,d)
      const r=at(b-chip,i+.935,d),s=at(a+.018,i+.956,d)
      stone.tri(p,q,s,shade,shade,warm)
      stone.tri(q,r,s,shade,warm,warm)
      stone.quad(at(a,i),at(b,i),q,p,shade)
      stone.quad(at(b,i),at(b,i+1),r,q,shade)
      stone.quad(at(b,i+1),at(a,i+1),s,r,tint(color,1.3*tone))
      stone.quad(at(a,i+1),at(a,i),p,s,warm)
    }
  }
}

// Battered stone walls, an overhanging parapet borne on corbels and an
// open iron basket. All seven hearths share the existing stone and oak draws.
export function lookouts(stone,wood,mill,land,cloth){
  const iron=tint('#34333a'),steel=tint('#77787a'),oxide=tint('#754936'),soot=tint('#291d1b')
  const log=tint('#784126'),limestone=tint('#e0c599'),slate=tint('#786456')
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
    box(0,deck-.138*w,0,w*.789,.062*w,w*.789,limestone)
    box(0,deck-.066*w,0,w*.934,.084*w,w*.934,slate)
    for(let i=0;i<4;i++){
      const turn=i*PI/2,theta=angle+turn,c=cos(theta),s=sin(theta)
      const face=(u,h,d)=>[x+u*c+d*s,h,z+d*c-u*s]
      const banner=i===0||i===3
      wall(stone,face,w,base-.48,deck,!banner,roll)
      for(const f of [-.271,.271]){
        box(f*w,deck-.151*w,.391*w,.096*w,.19*w,.152*w,slate,turn)
        box(f*w,deck-.097*w,.423*w,.117*w,.104*w,.168*w,limestone,turn)
      }
      if(banner){
        const edge=k=>face(k*w,deck-.206*w,.466*w)
        mill.beam(edge(-.339),edge(.339),.05,.05,log)
        cloth.banner(...edge(0),theta,.44*w,Math.min(1.69,w*1.13))
      }
      // One cap per corner. The paving darkens under the iron grate.
      box(.392*w,deck+.112*w,.392*w,.209*w,.15*w,.209*w,tint('#bc9b76'),turn)
      box(.392*w,deck+.2*w,.392*w,.237*w,.049*w,.237*w,limestone,turn)
      const lip=(side,h,r)=>face(side*r*w,deck+h*w,r*w)
      const a=lip(-1,.035,.515),b=lip(1,.035,.515)
      const p=lip(-1,.052,.496),q=lip(1,.052,.496)
      stone.quad(lip(-1,-.042,.515),lip(1,-.042,.515),b,a,tint('#c8aa82'))
      stone.quad(a,b,q,p,tint('#f1d6a8'))
      stone.tri(p,q,[x,deck+.052*w,z],limestone,limestone,soot)
    }
    // An openwork basket with a solid bed of crossed logs. Two offset hoops
    // catch the light even when the viewer is looking down into the fire.
    const point=(a,r,h)=>[x+w*r*cos(a),y+w*h,z+w*r*sin(a)]
    for(let n=0;n<10;n++){
      const a=n*PI/5,b=a+PI/5
      wood.tri(point(a,.238,-.107),[x,y-.109*w,z],point(b,.238,-.107),soot)
      for(const [s,t,r] of [[-.11,-.075,.23],[.034,.067,.296]]){
        wood.quad(point(a,r,s),point(b,r,s),point(b,r+.014,t),point(a,r+.014,t),iron)
        wood.quad(point(a,r+.014,t),point(b,r+.014,t),point(b,r-.007,t),point(a,r-.007,t),steel)
        wood.quad(point(a,r-.007,t),point(b,r-.007,t),point(b,r-.02,s),point(a,r-.02,s),oxide)
      }
      wood.quad(point(a-.067,.229,-.112),point(a+.067,.229,-.112),
                point(a+.058,.309,.077),point(a-.058,.309,.077),n%3?iron:oxide)
      if(n%2===0)wood.box(x+cos(a)*w*.159,deck+.081*w,z+sin(a)*w*.159,.058*w,.135*w,.058*w,-a,iron)
    }
    for(let i=0;i<3;i++)for(let j=-1;j<2;j++){
      const a=i*PI*.52+.15,offset=j*w*.102
      const r=w*(.195+.023*i+.018*roll()-(j?.05:0))
      const end=k=>[x+offset*sin(a)+k*cos(a),y+(.062*i-.074)*w,z+offset*cos(a)-k*sin(a)]
      mill.beam(end(-r),end(r),.084*w,.064*w,j?log:tint('#93512c'),.22)
    }
  }
}
